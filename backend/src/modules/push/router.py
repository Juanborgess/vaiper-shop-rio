from __future__ import annotations

from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import AdminUser, PushSubscription
from src.models.push import DEFAULT_PUSH_PREFERENCES
from src.modules.auth.security import get_current_admin
from src.modules.push.service import get_or_create_vapid_keys, send_push_to_admins

router = APIRouter(tags=["Web Push Notifications"])


class PushKeysIn(BaseModel):
    p256dh: str = Field(min_length=10, max_length=500)
    auth: str = Field(min_length=5, max_length=200)


class PushSubscribeIn(BaseModel):
    endpoint: str = Field(min_length=15, max_length=2000)
    keys: PushKeysIn
    device_label: str | None = Field(default=None, max_length=120)
    os_family: str = Field(default="web", max_length=32)
    preferences: dict[str, bool] | None = None


class PushUnsubscribeIn(BaseModel):
    endpoint: str = Field(min_length=15, max_length=2000)


class PushSubscriptionPatchIn(BaseModel):
    device_label: str | None = Field(default=None, max_length=120)
    is_active: bool | None = None
    preferences: dict[str, bool] | None = None


class PushTestIn(BaseModel):
    endpoint: str | None = Field(default=None, max_length=2000)


def _normalize_prefs(raw: dict[str, bool] | None, base: dict[str, bool] | None = None) -> dict[str, bool]:
    merged = dict(base or DEFAULT_PUSH_PREFERENCES)
    if isinstance(raw, dict):
        for key in DEFAULT_PUSH_PREFERENCES:
            if key in raw:
                merged[key] = bool(raw[key])
    return merged


def _serialize_sub(sub: PushSubscription, admin_name: str | None = None) -> dict:
    return {
        "id": str(sub.id),
        "admin_user_id": str(sub.admin_user_id),
        "admin_name": admin_name,
        "endpoint": sub.endpoint,
        "device_label": sub.device_label or "Dispositivo Admin",
        "os_family": sub.os_family,
        "preferences": _normalize_prefs(sub.preferences),
        "is_active": bool(sub.is_active),
        "last_success_at": sub.last_success_at.isoformat() if sub.last_success_at else None,
        "last_error": sub.last_error,
        "created_at": sub.created_at.isoformat() if sub.created_at else None,
    }


@router.get("/api/admin/push/vapid-public-key")
async def get_vapid_public_key(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, str]:
    pub, _, _ = await get_or_create_vapid_keys(db)
    return {"public_key": pub}


@router.get("/api/admin/push/subscriptions")
async def list_push_subscriptions(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[dict]:
    rows = (
        await db.execute(
            select(PushSubscription, AdminUser.name)
            .join(AdminUser, AdminUser.id == PushSubscription.admin_user_id)
            .order_by(desc(PushSubscription.updated_at))
        )
    ).all()
    return [_serialize_sub(sub, admin_name) for sub, admin_name in rows]


@router.post("/api/admin/push/subscribe")
async def subscribe_push_device(
    payload: PushSubscribeIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> dict:
    ua = request.headers.get("user-agent", "")[:500]
    existing = (
        await db.execute(select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint))
    ).scalar_one_or_none()

    now_utc = datetime.now(timezone.utc)
    if existing is not None:
        existing.admin_user_id = admin.id
        existing.p256dh = payload.keys.p256dh
        existing.auth = payload.keys.auth
        existing.user_agent = ua or existing.user_agent
        if payload.device_label:
            existing.device_label = payload.device_label.strip()
        existing.os_family = payload.os_family.strip() or existing.os_family
        if payload.preferences is not None:
            existing.preferences = _normalize_prefs(payload.preferences, existing.preferences)
        existing.is_active = True
        existing.last_error = None
        existing.updated_at = now_utc
        await db.commit()
        await db.refresh(existing)
        return _serialize_sub(existing, admin.name)

    created = PushSubscription(
        admin_user_id=admin.id,
        endpoint=payload.endpoint,
        p256dh=payload.keys.p256dh,
        auth=payload.keys.auth,
        user_agent=ua or None,
        device_label=(payload.device_label or f"{admin.name} ({payload.os_family})").strip()[:120],
        os_family=payload.os_family.strip()[:32] or "web",
        preferences=_normalize_prefs(payload.preferences),
        is_active=True,
    )
    db.add(created)
    await db.commit()
    await db.refresh(created)
    return _serialize_sub(created, admin.name)


@router.patch("/api/admin/push/subscriptions/{sub_id}")
async def update_push_subscription(
    sub_id: uuid.UUID,
    payload: PushSubscriptionPatchIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    row = (await db.execute(select(PushSubscription).where(PushSubscription.id == sub_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo nao encontrado.")

    if payload.device_label is not None:
        row.device_label = payload.device_label.strip()[:120] or row.device_label
    if payload.is_active is not None:
        row.is_active = bool(payload.is_active)
    if payload.preferences is not None:
        row.preferences = _normalize_prefs(payload.preferences, row.preferences)
    row.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(row)
    return _serialize_sub(row)


@router.delete("/api/admin/push/subscriptions/{sub_id}")
async def delete_push_subscription_by_id(
    sub_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    row = (await db.execute(select(PushSubscription).where(PushSubscription.id == sub_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dispositivo nao encontrado.")
    await db.delete(row)
    await db.commit()
    return {"success": True}


@router.post("/api/admin/push/unsubscribe")
async def unsubscribe_push_device(
    payload: PushUnsubscribeIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    row = (
        await db.execute(select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint))
    ).scalar_one_or_none()
    if row is not None:
        await db.delete(row)
        await db.commit()
    return {"success": True}


@router.post("/api/admin/push/test")
async def send_test_push(
    payload: PushTestIn | None = None,
    db: AsyncSession = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> dict[str, int]:
    return await send_push_to_admins(
        event_type="system_test",
        title="Teste de Notificação — Vaiper Admin",
        body=f"Tudo certo, {admin.name}! Seus alertas em segundo plano estão funcionando.",
        url="/admin/orders",
        tag="vaiper-push-test",
        target_endpoint=payload.endpoint if payload and payload.endpoint else None,
        db=db,
    )
