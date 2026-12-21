from __future__ import annotations

import asyncio
import base64
from datetime import datetime, timezone
import json
import logging
from typing import Any
import uuid
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from py_vapid import Vapid02
from pywebpush import WebPushException, webpush
import redis.asyncio as aioredis
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.models import AdminUser, CarrinhoAbandonado, ConfiguracaoLoja, PushSubscription
from src.models.push import DEFAULT_PUSH_PREFERENCES

logger = logging.getLogger(__name__)

PUSH_EVENT_LABELS: dict[str, str] = {
    "new_order": "Novos Pedidos e Agendamentos",
    "human_handoff": "IA Chamou Atendente / Cancelamento",
    "pix_receipt": "Comprovante PIX no WhatsApp",
    "whatsapp_alert": "Queda / Desconexão do WhatsApp",
    "cash_register": "Abertura, Fechamento e Quebra de Caixa",
    "abandoned_cart": "Carrinho Abandonado (após 10 min)",
}

_bg_tasks: set[asyncio.Task[Any]] = set()


def _track_task(task: asyncio.Task[Any]) -> None:
    _bg_tasks.add(task)
    task.add_done_callback(_bg_tasks.discard)


def generate_vapid_keypair() -> tuple[str, str]:
    """Gera par EC P-256 compatível com Web Push VAPID (RFC 8292)."""
    private_key = ec.generate_private_key(ec.SECP256R1())
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("utf-8")
    pub_bytes = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.X962,
        format=serialization.PublicFormat.UncompressedPoint,
    )
    public_b64 = base64.urlsafe_b64encode(pub_bytes).rstrip(b"=").decode("ascii")
    return public_b64, private_pem


async def get_or_create_vapid_keys(db: AsyncSession) -> tuple[str, str, str]:
    """Retorna (public_key_b64url, private_key_pem, subject) de .env ou persistido no banco."""
    settings = get_settings()
    if settings.VAPID_PUBLIC_KEY.strip() and settings.VAPID_PRIVATE_KEY.strip():
        return (
            settings.VAPID_PUBLIC_KEY.strip(),
            settings.VAPID_PRIVATE_KEY.strip(),
            settings.VAPID_SUBJECT.strip() or "mailto:contato@vaipershoprio.com.br",
        )

    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    if cfg is None:
        cfg = ConfiguracaoLoja(id=1)
        db.add(cfg)
        await db.flush()

    if not cfg.vapid_public_key or not cfg.vapid_private_key:
        pub, priv = generate_vapid_keypair()
        cfg.vapid_public_key = pub
        cfg.vapid_private_key = priv
        await db.commit()
        await db.refresh(cfg)

    return (
        cfg.vapid_public_key,
        cfg.vapid_private_key,
        settings.VAPID_SUBJECT.strip() or "mailto:contato@vaipershoprio.com.br",
    )


def _send_single_webpush(
    endpoint: str,
    p256dh: str,
    auth: str,
    payload_str: str,
    vapid_private_key: str,
    vapid_subject: str,
) -> tuple[bool, int | None, str | None]:
    try:
        vapid_obj = (
            Vapid02.from_pem(vapid_private_key.encode("utf-8"))
            if "BEGIN " in vapid_private_key
            else Vapid02.from_string(private_key=vapid_private_key)
        )
        webpush(
            subscription_info={
                "endpoint": endpoint,
                "keys": {"p256dh": p256dh, "auth": auth},
            },
            data=payload_str,
            vapid_private_key=vapid_obj,
            vapid_claims={"sub": vapid_subject},
            timeout=8,
        )
        return True, 201, None
    except WebPushException as exc:
        status_code = exc.response.status_code if exc.response is not None else None
        return False, status_code, str(exc)[:300]
    except Exception as exc:
        return False, None, str(exc)[:300]


async def _should_allow_throttled(throttle_key: str | None, ttl_seconds: int) -> bool:
    if not throttle_key or ttl_seconds <= 0:
        return True
    settings = get_settings()
    redis_client = None
    try:
        redis_client = aioredis.from_url(settings.REDIS_URL, socket_connect_timeout=1.5, socket_timeout=1.5)
        acquired = await redis_client.set(f"vaiper:push_throttle:{throttle_key}", "1", ex=ttl_seconds, nx=True)
        return bool(acquired)
    except Exception:
        return True
    finally:
        if redis_client is not None:
            await redis_client.aclose()


async def send_push_to_admins(
    *,
    event_type: str,
    title: str,
    body: str,
    url: str = "/admin/orders",
    tag: str | None = None,
    extra_data: dict[str, Any] | None = None,
    target_endpoint: str | None = None,
    throttle_key: str | None = None,
    throttle_seconds: int = 0,
    db: AsyncSession | None = None,
) -> dict[str, int]:
    """Envia Web Push para dispositivos admin ativos respeitando preferências e removendo endpoints mortos."""
    if not await _should_allow_throttled(throttle_key, throttle_seconds):
        return {"sent": 0, "failed": 0, "pruned": 0, "throttled": 1}

    owns_session = db is None
    session = AsyncSessionLocal() if owns_session else db
    try:
        _, priv_key, subject = await get_or_create_vapid_keys(session)

        stmt = (
            select(PushSubscription)
            .join(AdminUser, AdminUser.id == PushSubscription.admin_user_id)
            .where(
                PushSubscription.is_active.is_(True),
                AdminUser.is_active.is_(True),
            )
        )
        if target_endpoint:
            stmt = stmt.where(PushSubscription.endpoint == target_endpoint)

        subs = (await session.execute(stmt)).scalars().all()
        if not subs:
            return {"sent": 0, "failed": 0, "pruned": 0, "throttled": 0}

        eligible: list[PushSubscription] = []
        for sub in subs:
            prefs = sub.preferences if isinstance(sub.preferences, dict) else dict(DEFAULT_PUSH_PREFERENCES)
            if event_type != "system_test" and not prefs.get(event_type, True):
                continue
            eligible.append(sub)

        if not eligible:
            return {"sent": 0, "failed": 0, "pruned": 0, "throttled": 0}

        payload_str = json.dumps(
            {
                "title": title,
                "body": body,
                "url": url,
                "tag": tag or f"vaiper-{event_type}",
                "event_type": event_type,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                **(extra_data or {}),
            },
            ensure_ascii=False,
        )

        sem = asyncio.Semaphore(8)

        async def _dispatch(sub_obj: PushSubscription):
            async with sem:
                return sub_obj, await asyncio.to_thread(
                    _send_single_webpush,
                    sub_obj.endpoint,
                    sub_obj.p256dh,
                    sub_obj.auth,
                    payload_str,
                    priv_key,
                    subject,
                )

        results = await asyncio.gather(*[_dispatch(s) for s in eligible])

        sent = 0
        failed = 0
        prune_ids: list[uuid.UUID] = []
        now_utc = datetime.now(timezone.utc)

        for sub_obj, (ok, status_code, err_msg) in results:
            if ok:
                sent += 1
                sub_obj.last_success_at = now_utc
                sub_obj.last_error = None
            elif status_code in (404, 410):
                prune_ids.append(sub_obj.id)
            else:
                failed += 1
                sub_obj.last_error = err_msg

        if prune_ids:
            await session.execute(delete(PushSubscription).where(PushSubscription.id.in_(prune_ids)))

        await session.commit()
        return {"sent": sent, "failed": failed, "pruned": len(prune_ids), "throttled": 0}
    except Exception as exc:
        logger.warning("Erro ao enviar Web Push (%s): %s", event_type, exc)
        return {"sent": 0, "failed": 0, "pruned": 0, "throttled": 0}
    finally:
        if owns_session:
            await session.close()


def schedule_push_notification(
    *,
    event_type: str,
    title: str,
    body: str,
    url: str = "/admin/orders",
    tag: str | None = None,
    extra_data: dict[str, Any] | None = None,
    throttle_key: str | None = None,
    throttle_seconds: int = 0,
) -> None:
    """Agenda envio Web Push sem bloquear a resposta HTTP atual."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    task = loop.create_task(
        send_push_to_admins(
            event_type=event_type,
            title=title,
            body=body,
            url=url,
            tag=tag,
            extra_data=extra_data,
            throttle_key=throttle_key,
            throttle_seconds=throttle_seconds,
        )
    )
    _track_task(task)


async def _abandoned_cart_check_worker(
    abandoned_id: uuid.UUID,
    customer_name: str | None,
    customer_phone: str,
    subtotal: float,
    delay_seconds: int,
) -> None:
    try:
        if delay_seconds > 0:
            await asyncio.sleep(delay_seconds)
        async with AsyncSessionLocal() as db:
            row = (
                await db.execute(select(CarrinhoAbandonado).where(CarrinhoAbandonado.id == abandoned_id))
            ).scalar_one_or_none()
            if row is None or row.status != "PENDENTE":
                return
            nome = (row.cliente_nome or customer_name or "Cliente").strip()
            valor_fmt = f"R$ {float(row.subtotal or subtotal):.2f}".replace(".", ",")
        await send_push_to_admins(
            event_type="abandoned_cart",
            title=f"Carrinho Abandonado ({valor_fmt})",
            body=f"{nome} ({customer_phone}) iniciou o checkout mas não finalizou. Chame no CRM!",
            url="/admin/promos?tab=crm",
            tag=f"vaiper-abandoned-{abandoned_id}",
            throttle_key=f"abandoned:{customer_phone}",
            throttle_seconds=1800,
        )
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        logger.warning("Erro no worker de carrinho abandonado %s: %s", abandoned_id, exc)


def schedule_abandoned_cart_push(
    abandoned_id: uuid.UUID,
    customer_name: str | None,
    customer_phone: str,
    subtotal: float,
    delay_seconds: int = 600,
) -> None:
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    task = loop.create_task(
        _abandoned_cart_check_worker(abandoned_id, customer_name, customer_phone, subtotal, delay_seconds)
    )
    _track_task(task)
