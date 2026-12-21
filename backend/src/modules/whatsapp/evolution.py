from datetime import datetime, timedelta
from typing import Any, Awaitable, Callable
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.settings import Settings, get_settings
from src.models import WhatsAppInstance, WhatsAppSession
from src.modules.orders.events import order_broker
from src.modules.push.service import schedule_push_notification
from src.modules.whatsapp.client import EvolutionClient, evolution_client, normalize_connection_state
from src.modules.whatsapp.schedule import should_bot_respond
from src.modules.whatsapp.shield import (
    anti_echo_tracker,
    extract_real_phone_and_jid,
    extract_text_and_media,
    is_phone_allowed_by_whitelist,
    normalize_phone,
    phones_match,
)

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")
HUMAN_HANDOFF_MINUTES = 120
MAX_HISTORY_MESSAGES = 60

AIResponderCallback = Callable[[WhatsAppInstance, WhatsAppSession, dict[str, Any]], Awaitable[None]]


def _extract_message_items(data_field: Any) -> list[dict[str, Any]]:
    if isinstance(data_field, list):
        return [item for item in data_field if isinstance(item, dict)]
    if isinstance(data_field, dict):
        if isinstance(data_field.get("messages"), list):
            return [item for item in data_field["messages"] if isinstance(item, dict)]
        return [data_field]
    return []


def _append_message_history(
    session: WhatsAppSession,
    *,
    message_id: str | None,
    role: str,
    text: str | None,
    is_audio: bool,
    is_image: bool = False,
    timestamp: datetime,
) -> bool:
    """Adiciona mensagem no historico JSONB com idempotencia pelo message_id. Retorna False se duplicada."""
    history = list(session.messages_history or [])
    if message_id:
        for existing in history:
            if existing.get("message_id") == message_id:
                return False

    fallback_text = "[audio]" if is_audio else ("[imagem]" if is_image else "")
    history.append(
        {
            "message_id": message_id,
            "role": role,
            "text": text or fallback_text,
            "is_audio": is_audio,
            "is_image": is_image,
            "timestamp": timestamp.isoformat(),
        }
    )
    if len(history) > MAX_HISTORY_MESSAGES:
        history = history[-MAX_HISTORY_MESSAGES:]
    session.messages_history = history
    session.last_message_at = timestamp
    return True


async def _find_instance(db: AsyncSession, instance_name: str | None) -> WhatsAppInstance | None:
    if not instance_name:
        return None
    return (
        await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.instance_name == instance_name))
    ).scalar_one_or_none()


async def _get_or_create_session(
    db: AsyncSession,
    instance: WhatsAppInstance,
    phone: str,
    push_name: str | None,
) -> WhatsAppSession:
    existing = (
        await db.execute(
            select(WhatsAppSession).where(
                WhatsAppSession.instance_id == instance.id,
                WhatsAppSession.customer_phone == phone,
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        if push_name and not existing.customer_name:
            existing.customer_name = push_name[:120]
        return existing

    created = WhatsAppSession(
        instance_id=instance.id,
        customer_phone=phone,
        customer_name=push_name[:120] if push_name else None,
        messages_history=[],
    )
    db.add(created)
    await db.flush()
    return created


async def process_evolution_webhook(
    payload: dict[str, Any],
    db: AsyncSession,
    *,
    settings: Settings | None = None,
    client: EvolutionClient | None = None,
    watchdog_registry: Any = None,
    ai_responder: AIResponderCallback | None = None,
) -> dict[str, Any]:
    """Processa eventos da Evolution API v2.3.8 com todas as blindagens multi-loja."""
    cfg = settings or get_settings()
    _evo = client or evolution_client
    event_name = str(payload.get("event") or "").strip().upper().replace(".", "_")
    instance_name = str(payload.get("instance") or "").strip()

    instance = await _find_instance(db, instance_name)
    if instance is None:
        return {"processed": False, "reason": "unknown_instance", "instance": instance_name}

    data_raw = payload.get("data") or {}

    if event_name == "CONNECTION_UPDATE":
        data_dict = data_raw if isinstance(data_raw, dict) else {}
        raw_state = data_dict.get("state") or data_dict.get("status")
        new_status = normalize_connection_state(raw_state)
        instance.last_connection_status = new_status
        owner_jid = data_dict.get("ownerJid") or data_dict.get("wuid") or payload.get("sender")
        if owner_jid and "@lid" not in str(owner_jid):
            owner_digits = normalize_phone(str(owner_jid))
            if owner_digits:
                instance.owner_phone = owner_digits
        status_reason = data_dict.get("statusReason")
        if watchdog_registry is not None:
            watchdog_registry.record_connection_event(instance.instance_name, new_status, status_reason)
        await db.commit()
        await order_broker.publish(
            "whatsapp_updated",
            {"store_slug": instance.store_slug, "kind": "connection", "status": new_status},
        )
        if new_status == "disconnected" or str(status_reason) == "401":
            schedule_push_notification(
                event_type="whatsapp_alert",
                title=f"WhatsApp Desconectado ({instance.display_name})",
                body="A conexão caiu. Toque para reconectar ou ler o QR Code no painel.",
                url="/admin/whatsapp",
                tag=f"vaiper-wa-down-{instance.store_slug}",
                throttle_key=f"wa_alert:{instance.store_slug}",
                throttle_seconds=900,
            )
        return {"processed": True, "event": "CONNECTION_UPDATE", "status": new_status}

    if event_name != "MESSAGES_UPSERT":
        return {"processed": True, "event": event_name, "action": "ignored_event"}

    items = _extract_message_items(data_raw)
    if not items:
        return {"processed": False, "reason": "empty_messages"}

    now_sp = datetime.now(SAO_PAULO_TZ)
    results: list[dict[str, Any]] = []

    for msg_data in items:
        key = msg_data.get("key") if isinstance(msg_data.get("key"), dict) else {}
        from_me = bool(key.get("fromMe", False))
        message_id = str(key.get("id") or "").strip() or None
        push_name = msg_data.get("pushName")

        # 1 + 3. Ignora @g.us / status@broadcast e resolve telefone real em @lid
        phone, reply_jid, is_ignored = extract_real_phone_and_jid(key, msg_data)
        if is_ignored or not phone:
            results.append({"action": "ignored_jid_or_group", "remote_jid": key.get("remoteJid")})
            continue

        # 3b. Desembrulha ephemeralMessage / viewOnceMessage e extrai texto ou flag de audio
        parsed = extract_text_and_media(msg_data.get("message"))
        if parsed["is_protocol_only"]:
            results.append({"action": "ignored_protocol_message"})
            continue

        text = parsed["text"]
        is_audio = parsed["is_audio"]
        is_image = bool(parsed.get("is_image", False))

        # 7. Whitelist local estrita ANTES de criar sessao ou chamar IA
        if not is_phone_allowed_by_whitelist(phone, cfg.allowed_test_phones_list):
            results.append({"action": "ignored_not_in_whitelist", "phone": phone})
            continue

        # 2. Loop protection: bloqueia numero proprio da instancia ou numero de notificacao/atendente
        own_candidates = [instance.owner_phone, instance.handoff_phone]
        sender_raw = normalize_phone(payload.get("sender"))
        is_own_number = any(phones_match(phone, own) for own in own_candidates if own)
        if not from_me and is_own_number:
            results.append({"action": "blocked_own_number", "phone": phone})
            continue

        # 4 + 6. Blindagem Anti-Eco fromMe vs Intervencao Humana Real
        if from_me:
            is_echo = await anti_echo_tracker.consume_if_ai_echo(instance.instance_name, phone, text)
            if is_echo:
                results.append({"action": "ignored_ai_echo", "phone": phone})
                continue

            # Intervencao humana real detectada no aparelho/WhatsApp Web -> ativa handoff sem perder historico
            session = await _get_or_create_session(db, instance, phone, push_name)
            _append_message_history(
                session,
                message_id=message_id,
                role="human_agent",
                text=text,
                is_audio=is_audio,
                timestamp=now_sp,
            )
            session.handoff_active = True
            session.handoff_reason = "human_from_me"
            session.handoff_until = now_sp + timedelta(minutes=HUMAN_HANDOFF_MINUTES)
            await db.commit()
            await order_broker.publish(
                "whatsapp_updated",
                {"store_slug": instance.store_slug, "kind": "handoff", "phone": phone},
            )
            results.append({"action": "handoff_activated_by_human", "phone": phone})
            continue

        # Atualiza owner_phone automaticamente se vier no sender da raiz e ainda nao estiver salvo
        if sender_raw and not instance.owner_phone and not phones_match(sender_raw, phone):
            instance.owner_phone = sender_raw

        session = await _get_or_create_session(db, instance, phone, push_name)
        inserted = _append_message_history(
            session,
            message_id=message_id,
            role="user",
            text=text,
            is_audio=is_audio,
            is_image=is_image,
            timestamp=now_sp,
        )
        if not inserted:
            results.append({"action": "ignored_duplicate_message_id", "message_id": message_id})
            continue

        # Se o atendimento humano esta ativo e ainda nao expirou, o robo permanece quieto
        if session.handoff_active:
            if session.handoff_until is None or now_sp < session.handoff_until.astimezone(SAO_PAULO_TZ):
                await db.commit()
                results.append({"action": "skipped_handoff_active", "phone": phone})
                continue
            session.handoff_active = False
            session.handoff_reason = None
            session.handoff_until = None

        bot_active, schedule_reason = should_bot_respond(instance, now_sp)
        await db.commit()
        await order_broker.publish(
            "whatsapp_updated",
            {"store_slug": instance.store_slug, "kind": "message", "phone": phone},
        )

        if not bot_active:
            results.append({"action": "skipped_schedule", "reason": schedule_reason, "phone": phone})
            continue

        if ai_responder is not None:
            await ai_responder(
                instance,
                session,
                {
                    "phone": phone,
                    "reply_jid": reply_jid,
                    "message_id": message_id,
                    "text": text,
                    "is_audio": is_audio,
                    "is_image": is_image,
                    "raw_message": parsed["message"],
                    "raw_event_data": msg_data,
                },
            )
            results.append({"action": "dispatched_to_ai", "phone": phone, "store": instance.store_slug})
        else:
            results.append({"action": "accepted_ready_for_ai", "phone": phone, "store": instance.store_slug})

    return {"processed": True, "event": "MESSAGES_UPSERT", "results": results}
