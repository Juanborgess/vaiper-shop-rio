from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import logging
from typing import Any
import uuid
from zoneinfo import ZoneInfo
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.models import ConfiguracaoLoja, Pedido, TaxaFrete, WhatsAppInstance, WhatsAppSession
from src.modules.whatsapp.client import EvolutionClient, evolution_client
from src.modules.whatsapp.shield import (
    _canonical_br_variants,
    is_phone_allowed_by_whitelist,
    normalize_phone,
    phones_match,
)

logger = logging.getLogger(__name__)

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")

DEFAULT_URL_ZONASUL = "https://share.google/gjmeRG8f1OIGYOBAX"
DEFAULT_URL_BARRA = "https://share.google/AtQgGxRt2ijIW0Wns"

BARRA_TOKENS = (
    "barra",
    "recreio",
    "jacarepagu",
    "freguesia",
    "pechincha",
    "anil",
    "taquara",
    "curicica",
    "camorim",
    "vargem",
    "itanhang",
    "joa",
    "joá",
    "pontal",
    "abelardo",
    "salvador allende",
    "salvador alende",
    "gard",
    "rio 2",
    "rio das pedras",
    "oce",
    "aloft",
    "alof",
    "dulcidio",
    "olegario",
    "sulacap",
    "texeira",
    "teixeira",
)

_review_tasks: set[asyncio.Task[Any]] = set()


def _track_task(task: asyncio.Task[Any]) -> None:
    _review_tasks.add(task)
    task.add_done_callback(_review_tasks.discard)


def guess_unit_for_bairro(bairro: str | None) -> str:
    low = (bairro or "").strip().lower()
    if any(tok in low for tok in BARRA_TOKENS):
        return "barra"
    return "zona_sul"


def format_unit_label(unit_key: str) -> str:
    return "Unidade Barra da Tijuca" if unit_key == "barra" else "Unidade Zona Sul (Leblon)"


def resolve_unit_url(unit_key: str, cfg: ConfiguracaoLoja | None) -> str:
    if unit_key == "barra":
        url = (cfg.google_review_url_barra if cfg else None) or DEFAULT_URL_BARRA
        return url.strip() or DEFAULT_URL_BARRA
    url = (cfg.google_review_url_zonasul if cfg else None) or DEFAULT_URL_ZONASUL
    return url.strip() or DEFAULT_URL_ZONASUL


async def resolve_google_review_for_bairro(
    db: AsyncSession,
    bairro: str | None,
    cfg: ConfiguracaoLoja | None = None,
) -> tuple[str, str, str]:
    if cfg is None:
        cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()

    clean_bairro = (bairro or "").strip().lower()
    unit_key: str | None = None
    if clean_bairro:
        taxa = (
            await db.execute(
                select(TaxaFrete).where(func.lower(func.trim(TaxaFrete.bairro)) == clean_bairro).limit(1)
            )
        ).scalar_one_or_none()
        if taxa is not None and getattr(taxa, "unidade_google", None) in ("zona_sul", "barra"):
            unit_key = taxa.unidade_google

    if unit_key is None:
        unit_key = guess_unit_for_bairro(bairro)

    return unit_key, format_unit_label(unit_key), resolve_unit_url(unit_key, cfg)


async def _recent_vaiper_session_variants(
    db: AsyncSession,
    *,
    within_days: int = 7,
    ref_now: datetime | None = None,
) -> set[str]:
    now_ref = ref_now or datetime.now(SAO_PAULO_TZ)
    cutoff = now_ref - timedelta(days=within_days)
    inst = (
        await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper").limit(1))
    ).scalar_one_or_none()
    if inst is None:
        return set()

    sessions = (
        await db.execute(
            select(WhatsAppSession).where(
                WhatsAppSession.instance_id == inst.id,
            )
        )
    ).scalars().all()
    active_variants: set[str] = set()
    for s in sessions:
        ts = s.last_message_at or s.created_at
        if ts is None:
            continue
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=SAO_PAULO_TZ)
        if ts >= cutoff and s.customer_phone:
            active_variants.update(_canonical_br_variants(s.customer_phone))
    return active_variants


async def list_delivered_review_queue(
    db: AsyncSession,
    *,
    days: int = 7,
    ref_now: datetime | None = None,
) -> dict[str, Any]:
    now_sp = ref_now or datetime.now(SAO_PAULO_TZ)
    cutoff = now_sp - timedelta(days=days)

    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    fretes = (await db.execute(select(TaxaFrete))).scalars().all()
    taxa_map = {
        (f.bairro or "").strip().lower(): (f.unidade_google if f.unidade_google in ("zona_sul", "barra") else guess_unit_for_bairro(f.bairro))
        for f in fretes
    }

    recent_wa_variants = await _recent_vaiper_session_variants(db, within_days=7, ref_now=now_sp)

    orders = (
        await db.execute(
            select(Pedido)
            .where(
                Pedido.loja_codigo == "vaiper",
                Pedido.status == "ENTREGUE",
                func.coalesce(Pedido.entregue_em, Pedido.created_at) >= cutoff,
            )
            .order_by(desc(func.coalesce(Pedido.entregue_em, Pedido.created_at)))
            .limit(120)
        )
    ).scalars().all()

    items: list[dict[str, Any]] = []
    pendentes = 0
    solicitadas = 0
    enviadas_auto = 0
    barra_count = 0
    zonasul_count = 0

    for p in orders:
        b_key = (p.bairro or "").strip().lower()
        unit_key = taxa_map.get(b_key) or guess_unit_for_bairro(p.bairro)
        unit_label = format_unit_label(unit_key)
        review_url = resolve_unit_url(unit_key, cfg)
        status_av = getattr(p, "avaliacao_status", "PENDENTE") or "PENDENTE"

        if status_av == "PENDENTE":
            pendentes += 1
        elif status_av == "SOLICITADA":
            solicitadas += 1
        elif status_av == "ENVIADA_AUTO":
            enviadas_auto += 1

        if unit_key == "barra":
            barra_count += 1
        else:
            zonasul_count += 1

        p_vars = _canonical_br_variants(p.cliente_telefone or "")
        tem_wa = bool(p_vars and (p_vars & recent_wa_variants))

        ent_dt = p.entregue_em or p.created_at
        sol_dt = p.avaliacao_solicitada_em
        items.append(
            {
                "id": str(p.id),
                "codigo_pedido": p.codigo_pedido,
                "cliente_nome": p.cliente_nome,
                "cliente_telefone": p.cliente_telefone,
                "bairro": p.bairro,
                "total": float(p.total or 0),
                "unidade_google": unit_key,
                "google_unit_label": unit_label,
                "google_review_url": review_url,
                "avaliacao_status": status_av,
                "avaliacao_solicitada_em": sol_dt.astimezone(SAO_PAULO_TZ).isoformat() if sol_dt else None,
                "entregue_em": ent_dt.astimezone(SAO_PAULO_TZ).isoformat() if ent_dt else None,
                "tem_conversa_whatsapp": tem_wa,
            }
        )

    return {
        "config": {
            "google_review_url_zonasul": resolve_unit_url("zona_sul", cfg),
            "google_review_url_barra": resolve_unit_url("barra", cfg),
            "auto_review_whatsapp_ativo": bool(cfg.auto_review_whatsapp_ativo) if cfg else False,
            "auto_review_delay_minutes": int(cfg.auto_review_delay_minutes or 45) if cfg else 45,
        },
        "kpis": {
            "total_entregues_7d": len(items),
            "pendentes": pendentes,
            "solicitadas": solicitadas,
            "enviadas_auto": enviadas_auto,
            "barra_count": barra_count,
            "zonasul_count": zonasul_count,
        },
        "items": items,
    }


async def evaluate_and_send_auto_review(
    db: AsyncSession,
    pedido_id: uuid.UUID,
    *,
    client: EvolutionClient | None = None,
    bypass_hours_check: bool = False,
    bypass_connection_check: bool = False,
    ref_now: datetime | None = None,
) -> dict[str, Any]:
    """Trava quádrupla anti-ban para envio automático pós-entrega de pedido."""
    now_sp = ref_now or datetime.now(SAO_PAULO_TZ)

    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    if cfg is None or not bool(cfg.auto_review_whatsapp_ativo):
        return {"sent": False, "reason": "auto_review_disabled"}

    pedido = (await db.execute(select(Pedido).where(Pedido.id == pedido_id))).scalar_one_or_none()
    if pedido is None:
        return {"sent": False, "reason": "order_not_found"}

    if (pedido.loja_codigo or "vaiper") != "vaiper":
        return {"sent": False, "reason": "non_vaiper_order"}

    if pedido.status != "ENTREGUE":
        return {"sent": False, "reason": "not_delivered"}

    if (pedido.avaliacao_status or "PENDENTE") != "PENDENTE":
        return {"sent": False, "reason": "already_processed"}

    phone = normalize_phone(pedido.cliente_telefone)
    if not phone:
        return {"sent": False, "reason": "missing_phone"}

    settings = get_settings()
    if not is_phone_allowed_by_whitelist(phone, settings.allowed_test_phones_list):
        return {"sent": False, "reason": "blocked_by_whitelist"}

    if not bypass_hours_check and not (11 <= now_sp.hour < 23):
        return {"sent": False, "reason": "outside_business_hours"}

    # Trava 2: Só envia automaticamente para quem já conversou no WhatsApp nos últimos 7 dias (evita cold-message)
    recent_variants = await _recent_vaiper_session_variants(db, within_days=7, ref_now=now_sp)
    phone_vars = _canonical_br_variants(phone)
    if not phone_vars or not (phone_vars & recent_variants):
        return {"sent": False, "reason": "no_recent_whatsapp_session"}

    # Trava 3: Cooldown de 60 dias para o mesmo número não receber pedidos repetidos de avaliação
    cutoff_60d = now_sp - timedelta(days=60)
    prior_candidates = (
        await db.execute(
            select(Pedido).where(
                Pedido.id != pedido.id,
                Pedido.avaliacao_status.in_(("SOLICITADA", "ENVIADA_AUTO")),
                func.coalesce(Pedido.avaliacao_solicitada_em, Pedido.created_at) >= cutoff_60d,
            )
        )
    ).scalars().all()
    if any(phones_match(other.cliente_telefone, phone) for other in prior_candidates):
        return {"sent": False, "reason": "cooldown_60_days"}

    inst = (
        await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper").limit(1))
    ).scalar_one_or_none()
    if inst is None:
        return {"sent": False, "reason": "instance_not_found"}

    if not bypass_connection_check and inst.last_connection_status not in ("open", "connected"):
        return {"sent": False, "reason": "instance_disconnected"}

    _, unit_label, review_url = await resolve_google_review_for_bairro(db, pedido.bairro, cfg)
    first_name = (pedido.cliente_nome or "").strip().split()[0] if pedido.cliente_nome else "cliente"
    msg = (
        f"Opa {first_name}, tudo certo? Vi que seu pedido #{pedido.codigo_pedido:04d} acabou de ser entregue! "
        f"Se curtiu o atendimento da {unit_label}, pode deixar 5 estrelas pra gente no Google? "
        f"Leva 10 segundos e fortalece demais a loja: {review_url}"
    )

    send_phone = f"55{phone}" if len(phone) in (10, 11) and not phone.startswith("55") else phone
    evo = client or evolution_client
    try:
        await evo.send_text(inst.instance_name, send_phone, msg, show_typing=False)
        pedido.avaliacao_status = "ENVIADA_AUTO"
        pedido.avaliacao_solicitada_em = now_sp
        await db.commit()
        return {
            "sent": True,
            "phone": send_phone,
            "unit_label": unit_label,
            "review_url": review_url,
        }
    except Exception as exc:
        logger.warning("Falha ao enviar auto-review pedido #%s: %s", pedido.codigo_pedido, exc)
        return {"sent": False, "reason": f"send_error: {exc}"}


def schedule_conditional_review_push(pedido_id: uuid.UUID, delay_seconds: int | None = None) -> None:
    """Agenda verificação pós-entrega após o prazo configurado (somente se auto_review_whatsapp_ativo estiver ligado)."""
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return

    async def _runner() -> None:
        try:
            async with AsyncSessionLocal() as db:
                cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
                if cfg is None or not bool(cfg.auto_review_whatsapp_ativo):
                    return
                wait_sec = delay_seconds if delay_seconds is not None else max(300, int(cfg.auto_review_delay_minutes or 45) * 60)
            await asyncio.sleep(wait_sec)
            async with AsyncSessionLocal() as db:
                await evaluate_and_send_auto_review(db, pedido_id)
        except Exception as exc:
            logger.debug("Auto-review task skipped/failed: %s", exc)

    _track_task(loop.create_task(_runner()))
