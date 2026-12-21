from __future__ import annotations

import asyncio
from datetime import datetime
import logging
from typing import Any
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.orm.attributes import flag_modified
from src.config.database import AsyncSessionLocal
from src.config.settings import Settings, get_settings
from src.models import ConfiguracaoLoja, Pedido, WhatsAppInstance, WhatsAppSession
from src.modules.ai.agent_graph import run_sales_agent
from src.modules.ai.audio_processor import download_and_transcribe_whatsapp_audio
from src.modules.ai.debounce import debounce_buffer
from src.modules.ai.followup import followup_scheduler
from src.modules.ai.receipt_analyzer import download_and_analyze_whatsapp_image
from src.modules.ai.tools import AgentToolContext
from src.modules.orders.events import order_broker
from src.modules.push.service import schedule_push_notification
from src.modules.whatsapp.client import EvolutionClient, evolution_client
from src.modules.whatsapp.evolution import MAX_HISTORY_MESSAGES
from src.modules.whatsapp.schedule import should_bot_respond
from src.modules.whatsapp.shield import normalize_phone

logger = logging.getLogger(__name__)
SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")

# Lock por (instance_name, phone): clientes diferentes rodam 100% em paralelo,
# mas o mesmo cliente nunca recebe duas respostas atropeladas.
_SESSION_LOCKS: dict[tuple[str, str], asyncio.Lock] = {}


def _get_session_lock(instance_name: str, phone: str) -> asyncio.Lock:
    key = (instance_name, phone)
    lock = _SESSION_LOCKS.get(key)
    if lock is None:
        lock = asyncio.Lock()
        _SESSION_LOCKS[key] = lock
    return lock


async def _find_recent_pix_order(
    db: Any,
    store_slug: str,
    phone: str,
) -> Pedido | None:
    digits = normalize_phone(phone)
    last8 = digits[-8:] if len(digits) >= 8 else digits
    if not last8:
        return None
    return (
        await db.execute(
            select(Pedido)
            .where(
                Pedido.loja_codigo == store_slug,
                Pedido.cliente_telefone.ilike(f"%{last8}%"),
                Pedido.metodo_pagamento == "PIX",
                Pedido.status.in_(("PENDENTE", "PREPARANDO")),
            )
            .order_by(Pedido.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()


async def _process_batched_turn(
    instance_name: str,
    phone: str,
    batch_items: list[dict[str, Any]],
    *,
    client: EvolutionClient | None = None,
    settings: Settings | None = None,
) -> None:
    lock = _get_session_lock(instance_name, phone)
    async with lock:
        await _process_batched_turn_locked(
            instance_name,
            phone,
            batch_items,
            client=client,
            settings=settings,
        )


async def _process_batched_turn_locked(
    instance_name: str,
    phone: str,
    batch_items: list[dict[str, Any]],
    *,
    client: EvolutionClient | None = None,
    settings: Settings | None = None,
) -> None:
    cfg = settings or get_settings()
    evo = client or evolution_client
    reply_jid = next((item.get("reply_jid") for item in reversed(batch_items) if item.get("reply_jid")), None)

    async with AsyncSessionLocal() as db:
        instance = (
            await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.instance_name == instance_name))
        ).scalar_one_or_none()
        if instance is None:
            return

        session = (
            await db.execute(
                select(WhatsAppSession).where(
                    WhatsAppSession.instance_id == instance.id,
                    WhatsAppSession.customer_phone == phone,
                )
            )
        ).scalar_one_or_none()
        if session is None:
            return

        now_sp = datetime.now(SAO_PAULO_TZ)

        # Revalida handoff e horario apos janela de debounce (humano pode ter assumido)
        if session.handoff_active:
            if session.handoff_until is None or now_sp < session.handoff_until.astimezone(SAO_PAULO_TZ):
                return

        bot_active, _reason = should_bot_respond(instance, now_sp)
        if not bot_active:
            return

        # Transcreve audios e analisa imagens/comprovantes PIX do lote
        combined_texts: list[str] = []
        history = list(session.messages_history or [])
        history_changed = False

        store_cfg: ConfiguracaoLoja | None = None
        recent_pix_order: Pedido | None = None
        has_images = any(item.get("is_image") and item.get("raw_event_data") for item in batch_items)
        if has_images:
            store_cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
            recent_pix_order = await _find_recent_pix_order(db, instance.store_slug, phone)

        expected_pix_key = (
            instance.pix_key or (store_cfg.chave_pix if store_cfg else "") or None
        ) if has_images else None
        expected_amount = float(recent_pix_order.total) if recent_pix_order and recent_pix_order.total else None

        for item in batch_items:
            text = str(item.get("text") or "").strip()
            mid = item.get("message_id")

            if item.get("is_audio") and not text and item.get("raw_event_data"):
                transcribed = await download_and_transcribe_whatsapp_audio(
                    instance_name,
                    item["raw_event_data"],
                    client=evo,
                    settings=cfg,
                )
                if transcribed:
                    text = transcribed
                    for h in reversed(history):
                        if isinstance(h, dict) and mid and h.get("message_id") == mid:
                            h["text"] = f"[Audio] {transcribed}"
                            history_changed = True
                            break
                else:
                    text = "[Cliente enviou um audio que nao foi possivel transcrever]"

            if item.get("is_image") and item.get("raw_event_data"):
                receipt_res = await download_and_analyze_whatsapp_image(
                    instance_name,
                    item["raw_event_data"],
                    expected_amount=expected_amount,
                    expected_pix_key=expected_pix_key,
                    expected_store_name=instance.display_name,
                    client=evo,
                    settings=cfg,
                )
                img_summary = str(receipt_res.get("summary_for_agent") or "").strip()
                verdict = str(receipt_res.get("verdict") or "")
                if verdict and verdict != "NAO_E_COMPROVANTE":
                    suspeito = verdict != "VALIDO"
                    schedule_push_notification(
                        event_type="pix_receipt",
                        title=f"{'PIX Suspeito' if suspeito else 'Comprovante PIX'} ({instance.display_name})",
                        body=f"{session.customer_name or phone} enviou imagem/PDF ({verdict}). Confira na conversa.",
                        url="/admin/conversas",
                        tag=f"vaiper-pix-{instance.store_slug}-{phone}",
                    )
                if img_summary:
                    text = f"{text}\n{img_summary}".strip() if text else img_summary
                    for h in reversed(history):
                        if isinstance(h, dict) and mid and h.get("message_id") == mid:
                            h["text"] = text
                            history_changed = True
                            break

            if text:
                combined_texts.append(text)

        if history_changed:
            session.messages_history = history[-MAX_HISTORY_MESSAGES:]
            flag_modified(session, "messages_history")
            await db.commit()

        merged_user_text = "\n".join(combined_texts).strip()
        if not merged_user_text:
            return

        ctx = AgentToolContext(
            db=db,
            instance=instance,
            session=session,
            customer_phone=phone,
            client=evo,
            settings=cfg,
        )

        try:
            reply_text = await run_sales_agent(ctx, settings=cfg, latest_user_text=merged_user_text)
        except Exception as exc:
            logger.exception("Falha no agente LangGraph (%s / %s): %s", instance_name, phone, exc)
            return

        if not reply_text:
            return

        try:
            await evo.send_text(
                instance_name,
                phone,
                reply_text,
                reply_jid=reply_jid,
                show_typing=True,
            )
        except Exception as exc:
            logger.exception("Falha ao enviar resposta da IA na Evolution (%s / %s): %s", instance_name, phone, exc)
            return

        updated_history = list(session.messages_history or [])
        updated_history.append(
            {
                "role": "assistant",
                "text": reply_text,
                "is_audio": False,
                "timestamp": datetime.now(SAO_PAULO_TZ).isoformat(),
                "message_id": None,
            }
        )
        session.messages_history = updated_history[-MAX_HISTORY_MESSAGES:]
        session.last_message_at = datetime.now(SAO_PAULO_TZ)
        flag_modified(session, "messages_history")
        await db.commit()

        await order_broker.publish(
            "whatsapp_updated",
            {"store_slug": instance.store_slug, "kind": "assistant_reply", "phone": phone},
        )

        # Agenda follow-up leve se habilitado na instancia e o pedido ainda nao foi fechado
        if instance.followup_enabled:
            low_reply = reply_text.lower()
            is_closed_order = any(
                marker in low_reply for marker in ("numero do pedido", "pedido #", "pedido confirmado", "rastreio")
            )
            if is_closed_order:
                followup_scheduler.cancel(instance_name, phone)
            else:
                delay_sec = max(60, int(instance.followup_minutes or 4) * 60)
                followup_scheduler.schedule(
                    instance_name,
                    phone,
                    delay_seconds=float(delay_sec),
                    reply_jid=reply_jid,
                    client=evo,
                )


def has_unanswered_recent_user_messages(
    history: list[dict[str, Any]] | None,
    *,
    max_age_minutes: int = 45,
    now: datetime | None = None,
) -> list[dict[str, Any]]:
    """Retorna mensagens recentes do cliente enviadas apos a ultima resposta da loja/robo (dentro de max_age_minutes)."""
    hist = history or []
    if not hist:
        return []
    pending: list[dict[str, Any]] = []
    for entry in reversed(hist):
        if not isinstance(entry, dict):
            continue
        role = entry.get("role")
        if role in ("assistant", "human_agent"):
            break
        if role == "user":
            pending.append(entry)
    if not pending:
        return []
    pending.reverse()

    ref_now = now or datetime.now(SAO_PAULO_TZ)
    recent: list[dict[str, Any]] = []
    for entry in pending:
        ts_raw = entry.get("timestamp")
        if not ts_raw:
            recent.append(entry)
            continue
        try:
            dt = datetime.fromisoformat(str(ts_raw))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=SAO_PAULO_TZ)
            age_min = (ref_now - dt.astimezone(SAO_PAULO_TZ)).total_seconds() / 60.0
            if age_min <= max_age_minutes:
                recent.append(entry)
        except Exception:
            recent.append(entry)
    return recent


async def trigger_resume_catchup(
    instance_name: str,
    phone: str,
    *,
    max_age_minutes: int = 45,
    client: EvolutionClient | None = None,
    settings: Settings | None = None,
    chat_model: Any | None = None,
) -> bool:
    """Ao retomar o robo apos handoff, responde automaticamente mensagens recentes pendentes do cliente (< 45 min)."""
    lock = _get_session_lock(instance_name, phone)
    async with lock:
        cfg = settings or get_settings()
        evo = client or evolution_client
        async with AsyncSessionLocal() as db:
            instance = (
                await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.instance_name == instance_name))
            ).scalar_one_or_none()
            if instance is None:
                return False

            session = (
                await db.execute(
                    select(WhatsAppSession).where(
                        WhatsAppSession.instance_id == instance.id,
                        WhatsAppSession.customer_phone == phone,
                    )
                )
            ).scalar_one_or_none()
            if session is None or session.handoff_active:
                return False

            now_sp = datetime.now(SAO_PAULO_TZ)
            bot_active, _ = should_bot_respond(instance, now_sp)
            if not bot_active:
                return False

            pending_msgs = has_unanswered_recent_user_messages(
                session.messages_history,
                max_age_minutes=max_age_minutes,
                now=now_sp,
            )
            if not pending_msgs:
                return False

            merged_pending = "\n".join(str(m.get("text") or "").strip() for m in pending_msgs if m.get("text")).strip()
            if not merged_pending:
                return False

            ctx = AgentToolContext(
                db=db,
                instance=instance,
                session=session,
                customer_phone=phone,
                client=evo,
                settings=cfg,
            )
            try:
                reply_text = await run_sales_agent(
                    ctx,
                    chat_model=chat_model,
                    settings=cfg,
                    latest_user_text=merged_pending,
                )
            except Exception as exc:
                logger.exception("Falha no auto-resume catchup (%s / %s): %s", instance_name, phone, exc)
                return False

            if not reply_text:
                return False

            try:
                await evo.send_text(instance_name, phone, reply_text, show_typing=True)
            except Exception as exc:
                logger.exception("Falha ao enviar auto-resume (%s / %s): %s", instance_name, phone, exc)
                return False

            updated_history = list(session.messages_history or [])
            updated_history.append(
                {
                    "role": "assistant",
                    "text": reply_text,
                    "is_audio": False,
                    "is_resume_catchup": True,
                    "timestamp": datetime.now(SAO_PAULO_TZ).isoformat(),
                    "message_id": None,
                }
            )
            session.messages_history = updated_history[-MAX_HISTORY_MESSAGES:]
            session.last_message_at = datetime.now(SAO_PAULO_TZ)
            flag_modified(session, "messages_history")
            await db.commit()

            await order_broker.publish(
                "whatsapp_updated",
                {"store_slug": instance.store_slug, "kind": "resume_catchup", "phone": phone},
            )
            return True


async def handle_incoming_ai_message(
    instance: WhatsAppInstance,
    session: WhatsAppSession,
    ctx_payload: dict[str, Any],
) -> None:
    """Callback assincrono plugado no webhook da Evolution com debounce configuravel."""
    cfg = get_settings()
    phone = str(ctx_payload.get("phone") or session.customer_phone)
    # Cancela qualquer follow-up pendente assim que o cliente responder
    followup_scheduler.cancel(instance.instance_name, phone)
    await debounce_buffer.enqueue(
        instance.instance_name,
        phone,
        ctx_payload,
        _process_batched_turn,
        delay_override=cfg.AI_DEBOUNCE_SECONDS,
    )
