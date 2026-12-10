from __future__ import annotations

import logging
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.settings import get_settings
from src.models import Pedido, WhatsAppInstance
from src.modules.whatsapp.client import EvolutionClient, evolution_client
from src.modules.whatsapp.shield import is_phone_allowed_by_whitelist, normalize_phone

logger = logging.getLogger(__name__)

NOTIFIABLE_STATUSES = {"PREPARANDO", "SAIU_ENTREGA"}


def build_status_notification_text(pedido: Pedido, store_display_name: str) -> str | None:
    nome = (pedido.cliente_nome or "").strip().split()[0] if pedido.cliente_nome else ""
    saudacao = f"Opa {nome}! " if nome else "Opa! "
    code = pedido.codigo_pedido

    if pedido.status == "PREPARANDO":
        return f"{saudacao}Seu pedido #{code} ja entrou em preparo aqui na {store_display_name}."

    if pedido.status == "SAIU_ENTREGA":
        motoboy_name = pedido.motoboy.nome.strip() if pedido.motoboy and pedido.motoboy.nome else None
        if motoboy_name:
            return (
                f"{saudacao}Seu pedido #{code} acabou de sair para entrega com o motoboy {motoboy_name}! "
                "Fique de olho no celular."
            )
        return f"{saudacao}Seu pedido #{code} acabou de sair para entrega! Fique de olho no celular."

    return None


async def notify_order_status_whatsapp(
    db: AsyncSession,
    pedido: Pedido,
    *,
    client: EvolutionClient | None = None,
    bypass_connection_check: bool = False,
) -> dict[str, object]:
    """Envia notificacao curta no WhatsApp quando pedido da Vaiper entra em PREPARANDO ou SAIU_ENTREGA."""
    if pedido.status not in NOTIFIABLE_STATUSES:
        return {"sent": False, "reason": "status_not_notifiable"}

    if (pedido.loja_codigo or "vaiper") != "vaiper":
        return {"sent": False, "reason": "non_vaiper_order"}

    phone = normalize_phone(pedido.cliente_telefone)
    if not phone:
        return {"sent": False, "reason": "missing_phone"}

    cfg = get_settings()
    if not is_phone_allowed_by_whitelist(phone, cfg.allowed_test_phones_list):
        return {"sent": False, "reason": "blocked_by_whitelist"}

    inst = (
        await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))
    ).scalar_one_or_none()
    if inst is None:
        return {"sent": False, "reason": "instance_not_found"}

    if not inst.notify_status_updates:
        return {"sent": False, "reason": "notifications_disabled"}

    if not bypass_connection_check and inst.last_connection_status not in ("open", "connected"):
        return {"sent": False, "reason": "instance_disconnected"}

    text_msg = build_status_notification_text(pedido, inst.display_name)
    if not text_msg:
        return {"sent": False, "reason": "empty_message"}

    evo = client or evolution_client
    try:
        await evo.send_text(inst.instance_name, phone, text_msg, show_typing=False)
        return {"sent": True, "phone": phone, "status": pedido.status, "text": text_msg}
    except Exception as exc:
        logger.warning("Falha ao enviar notificacao de status do pedido #%s: %s", pedido.codigo_pedido, exc)
        return {"sent": False, "reason": f"send_error: {exc}"}
