import asyncio
from datetime import datetime, timedelta
from typing import Any
import uuid
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified
from src.config.database import get_db
from src.config.settings import get_settings
from src.models import AdminUser, ConfiguracaoLoja, WhatsAppInstance, WhatsAppSession
from src.modules.ai.agent_graph import run_sales_agent
from src.modules.ai.followup import followup_scheduler
from src.modules.ai.responder import (
    handle_incoming_ai_message,
    has_unanswered_recent_user_messages,
    trigger_resume_catchup,
)
from src.modules.ai.tools import AgentToolContext
from src.modules.auth.security import get_current_admin
from src.modules.orders.events import order_broker
from src.modules.whatsapp.client import EvolutionClient, evolution_client
from src.modules.whatsapp.evolution import process_evolution_webhook
from src.modules.whatsapp.schedule import is_instance_store_open, should_bot_respond
from src.modules.whatsapp.watchdog import watchdog
from src.schemas.whatsapp import (
    GlobalPauseRequest,
    SessionPauseRequest,
    SimulatorMessageIn,
    SimulatorMessageOut,
    WhatsAppInstanceOut,
    WhatsAppInstanceUpdate,
    WhatsAppQRCodeOut,
    WhatsAppSessionDetailOut,
    WhatsAppSessionOut,
)

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")
router = APIRouter(tags=["WhatsApp Multi-Store"])


async def _get_instance_by_slug(db: AsyncSession, slug: str) -> WhatsAppInstance:
    inst = (
        await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == slug))
    ).scalar_one_or_none()
    if inst is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Instancia '{slug}' nao encontrada.")
    return inst


async def _serialize_instance(db: AsyncSession, inst: WhatsAppInstance) -> WhatsAppInstanceOut:
    handoffs_count = (
        await db.execute(
            select(func.count(WhatsAppSession.id)).where(
                WhatsAppSession.instance_id == inst.id,
                WhatsAppSession.handoff_active.is_(True),
            )
        )
    ).scalar_one()

    now_sp = datetime.now(SAO_PAULO_TZ)
    store_open = is_instance_store_open(inst, now_sp)
    bot_active, reason = should_bot_respond(inst, now_sp)

    out = WhatsAppInstanceOut.model_validate(inst)
    out.active_handoffs_count = int(handoffs_count or 0)
    out.is_store_open_now = store_open
    out.is_bot_active_now = bot_active
    out.bot_schedule_reason = reason
    return out


@router.post("/api/webhooks/evolution")
async def receive_evolution_webhook(
    payload: dict[str, Any],
    x_webhook_secret: str | None = Header(default=None, alias="x-webhook-secret"),
    secret: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    settings = get_settings()
    provided = x_webhook_secret or secret or payload.get("apikey")
    if provided != settings.EVOLUTION_WEBHOOK_SECRET:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Webhook secret invalido.")

    return await process_evolution_webhook(
        payload,
        db,
        settings=settings,
        client=evolution_client,
        watchdog_registry=watchdog,
        ai_responder=handle_incoming_ai_message,
    )


@router.get("/api/admin/whatsapp/instances", response_model=list[WhatsAppInstanceOut])
async def list_whatsapp_instances(
    refresh_live: bool = Query(default=True),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[WhatsAppInstanceOut]:
    rows = (await db.execute(select(WhatsAppInstance).order_by(WhatsAppInstance.store_slug.desc()))).scalars().all()
    if refresh_live:
        changed = False
        for inst in rows:
            try:
                live_state, owner_jid = await evolution_client.get_connection_state(inst.instance_name)
                if inst.last_connection_status != live_state:
                    inst.last_connection_status = live_state
                    changed = True
                if owner_jid and "@lid" not in owner_jid:
                    digits = "".join(ch for ch in owner_jid.split("@", 1)[0] if ch.isdigit())
                    if digits and inst.owner_phone != digits:
                        inst.owner_phone = digits
                        changed = True
            except Exception:
                pass
        if changed:
            await db.commit()

    return [await _serialize_instance(db, inst) for inst in rows]


@router.get("/api/admin/whatsapp/{slug}/qrcode", response_model=WhatsAppQRCodeOut)
async def get_whatsapp_qrcode(
    slug: str,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppQRCodeOut:
    inst = await _get_instance_by_slug(db, slug)
    watchdog.clear_manual_flags(inst.instance_name)

    try:
        data = await evolution_client.connect_qrcode(inst.instance_name)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Falha ao comunicar com Evolution API: {exc}",
        ) from exc

    live_state = None
    if isinstance(data.get("instance"), dict):
        live_state = data["instance"].get("state")

    base64_qr = data.get("base64")
    code = data.get("code")
    pairing_code = data.get("pairingCode")

    if live_state == "open" and not base64_qr:
        inst.last_connection_status = "connected"
        await db.commit()
        return WhatsAppQRCodeOut(
            store_slug=inst.store_slug,
            instance_name=inst.instance_name,
            status="connected",
            detail="Instancia ja conectada ao WhatsApp.",
        )

    inst.last_connection_status = "connecting"
    await db.commit()
    return WhatsAppQRCodeOut(
        store_slug=inst.store_slug,
        instance_name=inst.instance_name,
        status="connecting",
        base64=base64_qr,
        code=code,
        pairing_code=pairing_code,
    )


@router.post("/api/admin/whatsapp/{slug}/reconnect", response_model=WhatsAppInstanceOut)
async def reconnect_whatsapp_instance(
    slug: str,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppInstanceOut:
    inst = await _get_instance_by_slug(db, slug)
    watchdog.clear_manual_flags(inst.instance_name)

    try:
        await evolution_client.ensure_instance_and_webhook(inst.instance_name)
        await evolution_client.restart_instance(inst.instance_name)
        live_state, _ = await evolution_client.get_connection_state(inst.instance_name)
        inst.last_connection_status = live_state
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Falha ao reconectar instancia: {exc}",
        ) from exc

    await db.commit()
    await db.refresh(inst)
    await order_broker.publish(
        "whatsapp_updated",
        {"store_slug": inst.store_slug, "kind": "connection", "status": inst.last_connection_status},
    )
    return await _serialize_instance(db, inst)


@router.post("/api/admin/whatsapp/{slug}/logout", response_model=WhatsAppInstanceOut)
async def logout_whatsapp_instance(
    slug: str,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppInstanceOut:
    inst = await _get_instance_by_slug(db, slug)
    watchdog.mark_manual_disconnect(inst.instance_name)
    try:
        await evolution_client.logout_instance(inst.instance_name)
    except Exception:
        pass
    inst.last_connection_status = "disconnected"
    inst.owner_phone = None
    await db.commit()
    await db.refresh(inst)
    await order_broker.publish(
        "whatsapp_updated",
        {"store_slug": inst.store_slug, "kind": "connection", "status": "disconnected"},
    )
    return await _serialize_instance(db, inst)


@router.put("/api/admin/whatsapp/{slug}/settings", response_model=WhatsAppInstanceOut)
async def update_whatsapp_settings(
    slug: str,
    payload: WhatsAppInstanceUpdate,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppInstanceOut:
    inst = await _get_instance_by_slug(db, slug)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(inst, field, value)

    # Para Vaiper, mantemos horario/dias de funcionamento da loja sincronizados com ConfiguracaoLoja
    if inst.store_slug == "vaiper" and any(k in updates for k in ("open_days", "open_time", "close_time", "pix_key")):
        cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
        if cfg is not None:
            if "open_days" in updates:
                cfg.dias_funcionamento = inst.open_days
            if "open_time" in updates:
                cfg.horario_abertura = inst.open_time
            if "close_time" in updates:
                cfg.horario_fechamento = inst.close_time
            if "pix_key" in updates and inst.pix_key:
                cfg.chave_pix = inst.pix_key

    inst.updated_at = datetime.now(SAO_PAULO_TZ)
    await db.commit()
    await db.refresh(inst)
    return await _serialize_instance(db, inst)


@router.post("/api/admin/whatsapp/{slug}/toggle-global-pause", response_model=WhatsAppInstanceOut)
async def toggle_whatsapp_global_pause(
    slug: str,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppInstanceOut:
    inst = await _get_instance_by_slug(db, slug)
    inst.global_paused = not inst.global_paused
    inst.global_paused_until = None
    inst.updated_at = datetime.now(SAO_PAULO_TZ)
    await db.commit()
    await db.refresh(inst)
    await order_broker.publish(
        "whatsapp_updated",
        {"store_slug": inst.store_slug, "kind": "global_pause", "global_paused": inst.global_paused},
    )
    return await _serialize_instance(db, inst)


@router.post("/api/admin/whatsapp/{slug}/global-pause", response_model=WhatsAppInstanceOut)
async def set_whatsapp_global_pause(
    slug: str,
    payload: GlobalPauseRequest,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppInstanceOut:
    """Controla pausa global temporizada (30m, 1h, indeterminado) ou religa imediatamente."""
    inst = await _get_instance_by_slug(db, slug)
    now_sp = datetime.now(SAO_PAULO_TZ)
    if payload.resume:
        inst.global_paused = False
        inst.global_paused_until = None
    else:
        inst.global_paused = True
        inst.global_paused_until = (now_sp + timedelta(minutes=payload.minutes)) if payload.minutes else None
    inst.updated_at = now_sp
    await db.commit()
    await db.refresh(inst)
    await order_broker.publish(
        "whatsapp_updated",
        {
            "store_slug": inst.store_slug,
            "kind": "global_pause",
            "global_paused": inst.global_paused,
            "global_paused_until": inst.global_paused_until.isoformat() if inst.global_paused_until else None,
        },
    )
    return await _serialize_instance(db, inst)


@router.get("/api/admin/whatsapp/{slug}/sessions", response_model=list[WhatsAppSessionOut])
async def list_whatsapp_sessions(
    slug: str,
    only_handoff: bool = Query(default=False),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[WhatsAppSessionOut]:
    inst = await _get_instance_by_slug(db, slug)
    stmt = select(WhatsAppSession).where(WhatsAppSession.instance_id == inst.id)
    if only_handoff:
        stmt = stmt.where(WhatsAppSession.handoff_active.is_(True))
    stmt = stmt.order_by(WhatsAppSession.last_message_at.desc().nullslast()).limit(50)
    rows = (await db.execute(stmt)).scalars().all()

    out: list[WhatsAppSessionOut] = []
    for row in rows:
        hist = row.messages_history or []
        last_text = hist[-1].get("text") if hist else None
        out.append(
            WhatsAppSessionOut(
                id=row.id,
                instance_id=row.instance_id,
                customer_phone=row.customer_phone,
                customer_name=row.customer_name,
                handoff_active=row.handoff_active,
                handoff_until=row.handoff_until,
                handoff_reason=row.handoff_reason,
                last_message_at=row.last_message_at,
                messages_count=len(hist),
                last_preview=(last_text[:80] if last_text else None),
            )
        )
    return out


@router.get("/api/admin/whatsapp/{slug}/sessions/{session_id}", response_model=WhatsAppSessionDetailOut)
async def get_whatsapp_session_detail(
    slug: str,
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppSessionDetailOut:
    """Monitoramento silencioso: retorna historico completo SEM ativar handoff nem pausar o robo."""
    inst = await _get_instance_by_slug(db, slug)
    row = (
        await db.execute(
            select(WhatsAppSession).where(
                WhatsAppSession.id == session_id,
                WhatsAppSession.instance_id == inst.id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessao nao encontrada.")

    hist = list(row.messages_history or [])
    last_text = hist[-1].get("text") if hist else None
    return WhatsAppSessionDetailOut(
        id=row.id,
        instance_id=row.instance_id,
        customer_phone=row.customer_phone,
        customer_name=row.customer_name,
        handoff_active=row.handoff_active,
        handoff_until=row.handoff_until,
        handoff_reason=row.handoff_reason,
        last_message_at=row.last_message_at,
        messages_count=len(hist),
        last_preview=(last_text[:80] if last_text else None),
        messages_history=hist,
    )


@router.post("/api/admin/whatsapp/{slug}/sessions/{session_id}/pause", response_model=WhatsAppSessionOut)
async def pause_whatsapp_session(
    slug: str,
    session_id: uuid.UUID,
    payload: SessionPauseRequest | None = None,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppSessionOut:
    inst = await _get_instance_by_slug(db, slug)
    row = (
        await db.execute(
            select(WhatsAppSession).where(
                WhatsAppSession.id == session_id,
                WhatsAppSession.instance_id == inst.id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessao nao encontrada.")

    req = payload or SessionPauseRequest()
    now_sp = datetime.now(SAO_PAULO_TZ)
    row.handoff_active = True
    row.handoff_reason = req.reason
    row.handoff_until = now_sp + timedelta(minutes=req.minutes)
    followup_scheduler.cancel(inst.instance_name, row.customer_phone)
    await db.commit()
    await db.refresh(row)
    await order_broker.publish(
        "whatsapp_updated",
        {"store_slug": inst.store_slug, "kind": "handoff", "phone": row.customer_phone},
    )
    hist = row.messages_history or []
    return WhatsAppSessionOut(
        id=row.id,
        instance_id=row.instance_id,
        customer_phone=row.customer_phone,
        customer_name=row.customer_name,
        handoff_active=row.handoff_active,
        handoff_until=row.handoff_until,
        handoff_reason=row.handoff_reason,
        last_message_at=row.last_message_at,
        messages_count=len(hist),
        last_preview=(hist[-1].get("text")[:80] if hist else None),
    )


@router.post("/api/admin/whatsapp/{slug}/sessions/{session_id}/resume", response_model=WhatsAppSessionOut)
async def resume_whatsapp_session(
    slug: str,
    session_id: uuid.UUID,
    auto_reply: bool = Query(default=True),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppSessionOut:
    inst = await _get_instance_by_slug(db, slug)
    row = (
        await db.execute(
            select(WhatsAppSession).where(
                WhatsAppSession.id == session_id,
                WhatsAppSession.instance_id == inst.id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessao nao encontrada.")

    row.handoff_active = False
    row.handoff_until = None
    row.handoff_reason = None
    await db.commit()
    await db.refresh(row)
    await order_broker.publish(
        "whatsapp_updated",
        {"store_slug": inst.store_slug, "kind": "resume", "phone": row.customer_phone},
    )

    hist = row.messages_history or []
    pending_recent = has_unanswered_recent_user_messages(hist, max_age_minutes=45)
    catchup_scheduled = False
    if auto_reply and pending_recent:
        bot_active, _ = should_bot_respond(inst)
        if bot_active:
            asyncio.create_task(trigger_resume_catchup(inst.instance_name, row.customer_phone, max_age_minutes=45))
            catchup_scheduled = True

    return WhatsAppSessionOut(
        id=row.id,
        instance_id=row.instance_id,
        customer_phone=row.customer_phone,
        customer_name=row.customer_name,
        handoff_active=row.handoff_active,
        handoff_until=row.handoff_until,
        handoff_reason=row.handoff_reason,
        last_message_at=row.last_message_at,
        messages_count=len(hist),
        last_preview=(hist[-1].get("text")[:80] if hist else None),
        catchup_scheduled=catchup_scheduled,
    )


@router.post("/api/admin/whatsapp/{slug}/sessions/{session_id}/reset", response_model=WhatsAppSessionOut)
async def reset_whatsapp_session(
    slug: str,
    session_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> WhatsAppSessionOut:
    inst = await _get_instance_by_slug(db, slug)
    row = (
        await db.execute(
            select(WhatsAppSession).where(
                WhatsAppSession.id == session_id,
                WhatsAppSession.instance_id == inst.id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sessao nao encontrada.")

    row.messages_history = []
    row.handoff_active = False
    row.handoff_until = None
    row.handoff_reason = None
    flag_modified(row, "messages_history")
    followup_scheduler.cancel(inst.instance_name, row.customer_phone)
    await db.commit()
    await db.refresh(row)
    await order_broker.publish(
        "whatsapp_updated",
        {"store_slug": inst.store_slug, "kind": "reset", "phone": row.customer_phone},
    )
    return WhatsAppSessionOut(
        id=row.id,
        instance_id=row.instance_id,
        customer_phone=row.customer_phone,
        customer_name=row.customer_name,
        handoff_active=False,
        handoff_until=None,
        handoff_reason=None,
        last_message_at=row.last_message_at,
        messages_count=0,
        last_preview=None,
    )


class _SimulatorNoOpEvolutionClient(EvolutionClient):
    """Cliente silencioso para o Simulador Interno: nunca dispara mensagens reais na Evolution API."""

    async def send_text(self, *args: Any, **kwargs: Any) -> dict[str, Any]:
        return {"simulated": True}

    async def send_presence(self, *args: Any, **kwargs: Any) -> None:
        return None


@router.post("/api/admin/ai/simulator/message", response_model=SimulatorMessageOut)
async def simulate_ai_conversation(
    payload: SimulatorMessageIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> SimulatorMessageOut:
    """Simulador interno de lapidacao conectado direto no LangGraph sem enviar mensagens reais no WhatsApp."""
    inst = await _get_instance_by_slug(db, payload.store_slug)
    now_sp = datetime.now(SAO_PAULO_TZ)

    # Cria copia em memoria da instancia se houver override de tom/prompt para teste ao vivo
    sim_instance = WhatsAppInstance(
        id=inst.id,
        store_slug=inst.store_slug,
        display_name=inst.display_name,
        instance_name=inst.instance_name,
        bot_enabled=True,
        operation_mode=inst.operation_mode,
        open_days=inst.open_days,
        open_time=inst.open_time,
        close_time=inst.close_time,
        bot_days=inst.bot_days,
        bot_start_time=inst.bot_start_time,
        bot_end_time=inst.bot_end_time,
        pix_key=inst.pix_key,
        store_url=inst.store_url,
        system_prompt=(
            payload.custom_prompt_override if payload.custom_prompt_override is not None else inst.system_prompt
        ),
        tone_style=payload.tone_style_override or inst.tone_style,
        offline_message=inst.offline_message,
        handoff_phone=None,
        order_routing_mode=inst.order_routing_mode,
    )

    history = [
        {
            "role": str(item.get("role") or "user"),
            "text": str(item.get("text") or "").strip(),
            "timestamp": str(item.get("timestamp") or now_sp.isoformat()),
        }
        for item in (payload.history or [])
        if isinstance(item, dict) and str(item.get("text") or "").strip()
    ]
    user_entry = {
        "role": "user",
        "text": payload.message.strip(),
        "timestamp": now_sp.isoformat(),
    }
    history.append(user_entry)

    sim_session = WhatsAppSession(
        id=uuid.uuid4(),
        instance_id=inst.id,
        customer_phone="5521900000000",
        customer_name=payload.customer_name,
        messages_history=history,
    )

    store_open_override = (not payload.simulate_closed) if payload.simulate_closed is not None else None
    effective_open = is_instance_store_open(inst, now_sp) if store_open_override is None else store_open_override

    ctx = AgentToolContext(
        db=db,
        instance=sim_instance,
        session=sim_session,
        customer_phone="5521900000000",
        client=_SimulatorNoOpEvolutionClient(),
        settings=get_settings(),
    )

    try:
        reply_text = await run_sales_agent(
            ctx,
            settings=get_settings(),
            latest_user_text=payload.message.strip(),
            store_open_override=store_open_override,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Falha ao executar simulador de IA: {exc}",
        ) from exc

    history.append(
        {
            "role": "assistant",
            "text": reply_text,
            "timestamp": datetime.now(SAO_PAULO_TZ).isoformat(),
        }
    )

    return SimulatorMessageOut(
        reply=reply_text,
        store_slug=inst.store_slug,
        store_display_name=inst.display_name,
        simulated_store_open=effective_open,
        history=history[-40:],
    )
