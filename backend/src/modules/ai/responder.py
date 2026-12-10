from __future__ import annotations

from datetime import datetime
import logging
from typing import Any
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.orm.attributes import flag_modified
from src.config.database import AsyncSessionLocal
from src.config.settings import Settings, get_settings
from src.models import WhatsAppInstance, WhatsAppSession
from src.modules.ai.agent_graph import run_sales_agent
from src.modules.ai.audio_processor import download_and_transcribe_whatsapp_audio
from src.modules.ai.debounce import debounce_buffer
from src.modules.ai.tools import AgentToolContext
from src.modules.orders.events import order_broker
from src.modules.whatsapp.client import EvolutionClient, evolution_client
from src.modules.whatsapp.evolution import MAX_HISTORY_MESSAGES
from src.modules.whatsapp.schedule import should_bot_respond

logger = logging.getLogger(__name__)
SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


async def _process_batched_turn(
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

        # Revalida handoff e horario apos janela de debounce (humano pode ter assumido durante os 4.5s)
        if session.handoff_active:
            if session.handoff_until is None or now_sp < session.handoff_until.astimezone(SAO_PAULO_TZ):
                return

        bot_active, _reason = should_bot_respond(instance, now_sp)
        if not bot_active:
            return

        # Transcreve eventuais audios pendentes do lote e atualiza o historico da sessao
        combined_texts: list[str] = []
        history = list(session.messages_history or [])
        history_changed = False

        for item in batch_items:
            text = str(item.get("text") or "").strip()
            if item.get("is_audio") and not text and item.get("raw_event_data"):
                transcribed = await download_and_transcribe_whatsapp_audio(
                    instance_name,
                    item["raw_event_data"],
                    client=evo,
                    settings=cfg,
                )
                if transcribed:
                    text = transcribed
                    mid = item.get("message_id")
                    for h in reversed(history):
                        if isinstance(h, dict) and mid and h.get("message_id") == mid:
                            h["text"] = f"[Audio] {transcribed}"
                            history_changed = True
                            break
                else:
                    text = "[Cliente enviou um audio que nao foi possivel transcrever]"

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


async def handle_incoming_ai_message(
    instance: WhatsAppInstance,
    session: WhatsAppSession,
    ctx_payload: dict[str, Any],
) -> None:
    """Callback assincrono plugado no webhook da Evolution com debounce de 4.5s."""
    cfg = get_settings()
    phone = str(ctx_payload.get("phone") or session.customer_phone)
    await debounce_buffer.enqueue(
        instance.instance_name,
        phone,
        ctx_payload,
        _process_batched_turn,
        delay_override=cfg.AI_DEBOUNCE_SECONDS,
    )
