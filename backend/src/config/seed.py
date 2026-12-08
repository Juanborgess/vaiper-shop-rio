import asyncio
from datetime import time
import bcrypt
from sqlalchemy import select, text
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.models import AdminUser, ConfiguracaoLoja, WhatsAppInstance


def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


async def run_seed() -> None:
    settings = get_settings()

    async with AsyncSessionLocal() as session:
        existing_admin = (
            await session.execute(select(AdminUser).where(AdminUser.email == settings.ADMIN_SEED_EMAIL))
        ).scalar_one_or_none()

        if existing_admin is None:
            session.add(
                AdminUser(
                    name=settings.ADMIN_SEED_NAME,
                    email=settings.ADMIN_SEED_EMAIL,
                    password_hash=hash_password(settings.ADMIN_SEED_PASSWORD),
                    role="ADMIN",
                    is_active=True,
                )
            )

        store_cfg = (
            await session.execute(select(ConfiguracaoLoja).limit(1))
        ).scalar_one_or_none()
        default_pix = store_cfg.chave_pix if store_cfg and store_cfg.chave_pix else "21967085812"
        default_open = store_cfg.horario_abertura if store_cfg and store_cfg.horario_abertura else time(11, 0)
        default_close = store_cfg.horario_fechamento if store_cfg and store_cfg.horario_fechamento else time(23, 0)
        default_days = store_cfg.dias_funcionamento if store_cfg and store_cfg.dias_funcionamento else [0, 1, 2, 3, 4, 5, 6]

        instances_seed = [
            {
                "store_slug": "vaiper",
                "display_name": "Vaiper Shop Rio",
                "instance_name": "vaiper-shop-rio",
                "bot_enabled": False,
                "operation_mode": "OUT_OF_HOURS",
                "open_days": default_days,
                "open_time": default_open,
                "close_time": default_close,
                "pix_key": default_pix,
                "tone_style": "CARIOCA_AGIL",
                "system_prompt": (
                    "Voce e o atendente da Vaiper Shop Rio, loja especializada em pods descartaveis, "
                    "vapes e tabacaria no Rio de Janeiro. Seja agil, educado, natural e objetivo."
                ),
                "offline_message": (
                    "Ola! No momento a Vaiper Shop Rio esta fechada, mas posso tirar suas duvidas, "
                    "calcular seu frete e deixar seu pedido agendado com prioridade para a abertura!"
                ),
                "order_routing_mode": "MAIN_PANEL",
            },
            {
                "store_slug": "stig",
                "display_name": "Stig Vape",
                "instance_name": "stig-vape-rio",
                "bot_enabled": False,
                "operation_mode": "OUT_OF_HOURS",
                "open_days": default_days,
                "open_time": default_open,
                "close_time": default_close,
                "pix_key": default_pix,
                "tone_style": "CARIOCA_AGIL",
                "system_prompt": (
                    "Voce e o atendente da Stig Vape, loja de pods descartaveis, vapes e tabacaria no Rio de Janeiro. "
                    "Atenda com naturalidade, agilidade e clareza."
                ),
                "offline_message": (
                    "Ola! No momento a Stig Vape esta fechada, mas posso conferir os sabores disponiveis, "
                    "calcular o frete e organizar seu pedido para assim que a loja abrir!"
                ),
                "order_routing_mode": "SEPARATE_TAB_AND_WHATSAPP",
            },
        ]

        for item in instances_seed:
            existing_inst = (
                await session.execute(
                    select(WhatsAppInstance).where(WhatsAppInstance.store_slug == item["store_slug"])
                )
            ).scalar_one_or_none()
            if existing_inst is None:
                session.add(WhatsAppInstance(**item))

        await session.execute(
            text(
                """
                CREATE OR REPLACE VIEW public.clientes_view AS
                SELECT
                    cliente_telefone AS telefone,
                    MAX(cliente_nome) AS nome,
                    COUNT(*)::INT AS total_pedidos,
                    COALESCE(SUM(total), 0)::NUMERIC(10,2) AS total_gasto,
                    MAX(created_at) AS ultimo_pedido
                FROM public.pedidos
                WHERE status <> 'CANCELADO'
                  AND (loja_codigo IS NULL OR loja_codigo = 'vaiper')
                GROUP BY cliente_telefone;
                """
            )
        )

        await session.commit()


if __name__ == "__main__":
    asyncio.run(run_seed())
