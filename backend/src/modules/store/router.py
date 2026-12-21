from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import AdminUser, ConfiguracaoLoja
from src.modules.auth.security import get_current_admin
from src.modules.store.service import is_store_currently_open
from src.schemas.api import ConfiguracaoLojaIn, ConfiguracaoLojaOut

router = APIRouter(tags=["Store Config"])


def _build_config_out(cfg: ConfiguracaoLoja) -> ConfiguracaoLojaOut:
    return ConfiguracaoLojaOut(
        id=cfg.id,
        banner_primeira_compra_ativo=cfg.banner_primeira_compra_ativo,
        texto_banner=cfg.texto_banner,
        chave_pix=cfg.chave_pix,
        horario_abertura=cfg.horario_abertura,
        horario_fechamento=cfg.horario_fechamento,
        dias_funcionamento=cfg.dias_funcionamento,
        pedido_minimo=float(cfg.pedido_minimo or 0),
        frete_gratis_ativo=bool(cfg.frete_gratis_ativo),
        frete_gratis_minimo=float(cfg.frete_gratis_minimo or 0),
        cashback_ativo=bool(cfg.cashback_ativo),
        cashback_percentual=float(cfg.cashback_percentual or 5),
        cashback_validade_dias=int(cfg.cashback_validade_dias or 20),
        cashback_minimo_pedido=float(cfg.cashback_minimo_pedido or 0),
        meta_pixel_id=cfg.meta_pixel_id,
        google_analytics_id=cfg.google_analytics_id,
        google_review_url_zonasul=cfg.google_review_url_zonasul,
        google_review_url_barra=cfg.google_review_url_barra,
        auto_review_whatsapp_ativo=bool(cfg.auto_review_whatsapp_ativo),
        auto_review_delay_minutes=int(cfg.auto_review_delay_minutes or 45),
        is_store_open=is_store_currently_open(cfg),
    )


@router.get("/api/config", response_model=ConfiguracaoLojaOut)
async def get_public_config(db: AsyncSession = Depends(get_db)) -> ConfiguracaoLojaOut:
    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    if cfg is None:
        cfg = ConfiguracaoLoja(id=1)
        db.add(cfg)
        await db.commit()
        await db.refresh(cfg)
    return _build_config_out(cfg)


@router.put("/api/admin/config", response_model=ConfiguracaoLojaOut)
async def update_admin_config(
    payload: ConfiguracaoLojaIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> ConfiguracaoLojaOut:
    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    if cfg is None:
        cfg = ConfiguracaoLoja(id=1)
        db.add(cfg)

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(cfg, field, value)

    await db.commit()
    await db.refresh(cfg)
    return _build_config_out(cfg)
