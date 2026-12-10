from datetime import datetime
from typing import Any
import uuid
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.config.settings import get_settings
from src.models import AdminUser, ConfiguracaoLoja, WhatsAppInstance, WhatsAppSession
from src.modules.ai.responder import handle_incoming_ai_message
from src.modules.auth.security import get_current_admin
from src.modules.orders.events import order_broker
from src.modules.whatsapp.client import evolution_client
from src.modules.whatsapp.evolution import process_evolution_webhook
from src.modules.whatsapp.schedule import is_instance_store_open, should_bot_respond
from src.modules.whatsapp.watchdog import watchdog
from src.schemas.whatsapp import WhatsAppInstanceOut, WhatsAppInstanceUpdate, WhatsAppQRCodeOut, WhatsAppSessionOut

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


@router.post("/api/admin/whatsapp/{slug}/sessions/{session_id}/resume", response_model=WhatsAppSessionOut)
async def resume_whatsapp_session(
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
