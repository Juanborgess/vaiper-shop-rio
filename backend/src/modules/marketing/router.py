from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Literal
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.config.database import get_db
from src.models import (
    AdminUser,
    CarrinhoAbandonado,
    CashbackCarteira,
    CashbackMovimentacao,
    Categoria,
    ClienteView,
    ConfiguracaoLoja,
    Pedido,
    Produto,
    RegraPromocional,
    TemplateCrmMarketing,
)
from src.modules.auth.security import get_current_admin
from src.modules.marketing.reviews import (
    list_delivered_review_queue,
)
from src.modules.marketing.service import (
    ensure_default_crm_templates,
    get_active_cashback_balance,
    make_combo_description,
)
from src.modules.orders.pricing import (
    SAO_PAULO_TZ,
    compute_cart_pricing,
    is_rule_currently_active,
    normalize_customer_phone,
)
from src.modules.push.service import schedule_abandoned_cart_push
from src.schemas.api import OrderItemCreate, ProdutoOut

router = APIRouter(tags=["Marketing & Promotions"])


class RegraPromocionalIn(BaseModel):
    titulo: str = Field(min_length=2, max_length=140)
    descricao: str | None = None
    tipo: Literal["PROGRESSIVO_QTD", "LEVE_X_PAGUE_Y", "RELAMPAGO"]
    desconto_percentual: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)
    desconto_valor: Decimal = Field(default=Decimal("0.00"), ge=0)
    qtd_minima: int = Field(default=2, ge=1, le=99)
    pague_qtd: int | None = Field(default=None, ge=1, le=98)
    categoria_id: uuid.UUID | None = None
    produtos_ids: list[str] = Field(default_factory=list)
    dias_semana: list[int] = Field(default_factory=lambda: [0, 1, 2, 3, 4, 5, 6])
    inicio_em: datetime | None = None
    fim_em: datetime | None = None
    badge_texto: str | None = Field(default=None, max_length=40)
    acumular_com_cupom: bool = False
    ativo: bool = True


class ComboItemIn(BaseModel):
    produto_id: uuid.UUID
    quantidade: int = Field(default=1, ge=1, le=20)


class ComboCreateIn(BaseModel):
    nome: str = Field(min_length=2, max_length=150)
    categoria: str = Field(min_length=1, max_length=120)
    preco_combo: Decimal = Field(gt=0)
    badge: str | None = Field(default="COMBO", max_length=40)
    descricao: str | None = None
    imagem_url: str = Field(default="")
    itens: list[ComboItemIn] = Field(min_length=2)


class CartPreviewIn(BaseModel):
    bairro: str | None = None
    cupom_aplicado: str | None = None
    cliente_telefone: str | None = None
    cashback_aplicado: Decimal | None = Field(default=None, ge=0)
    itens: list[OrderItemCreate] = Field(default_factory=list)


class AbandonTrackIn(BaseModel):
    cliente_nome: str | None = Field(default=None, max_length=150)
    cliente_telefone: str = Field(min_length=6, max_length=40)
    subtotal: Decimal = Field(default=Decimal("0.00"), ge=0)
    itens: list[dict[str, Any]] = Field(default_factory=list)


class AbandonedStatusIn(BaseModel):
    status: Literal["PENDENTE", "CHAMADO", "CONVERTIDO", "DESCARTADO"]


class CrmTemplateIn(BaseModel):
    titulo: str = Field(min_length=2, max_length=120)
    segmento: str = Field(min_length=2, max_length=40)
    mensagem_template: str = Field(min_length=5, max_length=2000)
    cupom_codigo: str | None = Field(default=None, max_length=60)
    ativo: bool = True


def _serialize_rule(rule: RegraPromocional) -> dict:
    return {
        "id": str(rule.id),
        "titulo": rule.titulo,
        "descricao": rule.descricao,
        "tipo": rule.tipo,
        "desconto_percentual": float(rule.desconto_percentual or 0),
        "desconto_valor": float(rule.desconto_valor or 0),
        "qtd_minima": rule.qtd_minima,
        "pague_qtd": rule.pague_qtd,
        "categoria_id": str(rule.categoria_id) if rule.categoria_id else None,
        "produtos_ids": rule.produtos_ids or [],
        "dias_semana": rule.dias_semana if rule.dias_semana is not None else [0, 1, 2, 3, 4, 5, 6],
        "inicio_em": rule.inicio_em.isoformat() if rule.inicio_em else None,
        "fim_em": rule.fim_em.isoformat() if rule.fim_em else None,
        "badge_texto": rule.badge_texto,
        "acumular_com_cupom": bool(rule.acumular_com_cupom),
        "ativo": bool(rule.ativo),
        "ativa_agora": is_rule_currently_active(rule),
        "created_at": rule.created_at.isoformat() if rule.created_at else None,
    }


@router.get("/api/promos/rules-active")
async def list_public_active_promo_rules(db: AsyncSession = Depends(get_db)) -> list[dict]:
    rows = (await db.execute(select(RegraPromocional).where(RegraPromocional.ativo.is_(True)))).scalars().all()
    now_utc = datetime.now(timezone.utc)
    return [_serialize_rule(r) for r in rows if is_rule_currently_active(r, now_utc)]


@router.post("/api/cart/preview")
async def preview_cart(payload: CartPreviewIn, db: AsyncSession = Depends(get_db)) -> dict:
    if not payload.itens:
        bal = await get_active_cashback_balance(db, payload.cliente_telefone or "")
        cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
        return {
            "subtotal": 0.0,
            "taxa_entrega_original": 0.0,
            "taxa_entrega_final": 0.0,
            "frete_gratis_motivo": None,
            "frete_gratis_ativo": bool(cfg.frete_gratis_ativo) if cfg else False,
            "frete_gratis_minimo": float(cfg.frete_gratis_minimo or 0) if cfg else 0.0,
            "desconto_regra": 0.0,
            "regra_promo_titulo": None,
            "desconto_cupom": 0.0,
            "cupom_aplicado": None,
            "desconto_total": 0.0,
            "cashback_disponivel": bal["saldo_disponivel"],
            "cashback_usado": 0.0,
            "cashback_gerado": 0.0,
            "total": 0.0,
        }

    result = await compute_cart_pricing(
        db,
        items_payload=payload.itens,
        bairro=payload.bairro,
        cupom_code=payload.cupom_aplicado,
        cliente_telefone=payload.cliente_telefone,
        cashback_aplicado=payload.cashback_aplicado,
        enforce_minimum_order=False,
    )
    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    return {
        "subtotal": float(result.subtotal),
        "taxa_entrega_original": float(result.taxa_entrega_original),
        "taxa_entrega_final": float(result.taxa_entrega_final),
        "frete_gratis_motivo": result.frete_gratis_motivo,
        "frete_gratis_ativo": bool(cfg.frete_gratis_ativo) if cfg else False,
        "frete_gratis_minimo": float(cfg.frete_gratis_minimo or 0) if cfg else 0.0,
        "desconto_regra": float(result.desconto_regra),
        "regra_promo_titulo": result.regra_promo_titulo,
        "desconto_cupom": float(result.desconto_cupom),
        "cupom_aplicado": result.cupom_aplicado,
        "desconto_total": float(result.desconto_total),
        "cashback_disponivel": float(result.cashback_disponivel),
        "cashback_usado": float(result.cashback_usado),
        "cashback_gerado": float(result.cashback_gerado),
        "total": float(result.total),
    }


@router.get("/api/cashback/balance")
async def get_public_cashback_balance(
    phone: str = Query(..., min_length=6),
    db: AsyncSession = Depends(get_db),
) -> dict:
    return await get_active_cashback_balance(db, phone)


@router.post("/api/cart/abandon-track")
async def track_abandoned_cart(payload: AbandonTrackIn, db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    norm_phone = normalize_customer_phone(payload.cliente_telefone)
    if len(norm_phone) < 8 or not payload.itens:
        return {"tracked": False}

    existing = (
        await db.execute(
            select(CarrinhoAbandonado)
            .where(
                CarrinhoAbandonado.telefone == norm_phone,
                CarrinhoAbandonado.status == "PENDENTE",
            )
            .order_by(CarrinhoAbandonado.created_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    now_utc = datetime.now(timezone.utc)
    if existing is not None:
        existing.cliente_nome = (payload.cliente_nome or existing.cliente_nome or "").strip() or None
        existing.itens = payload.itens[:20]
        existing.subtotal = payload.subtotal
        existing.updated_at = now_utc
        await db.commit()
        return {"tracked": True, "id": str(existing.id)}

    created = CarrinhoAbandonado(
        telefone=norm_phone,
        cliente_nome=(payload.cliente_nome or "").strip() or None,
        itens=payload.itens[:20],
        subtotal=payload.subtotal,
        status="PENDENTE",
    )
    db.add(created)
    await db.commit()
    await db.refresh(created)
    schedule_abandoned_cart_push(
        created.id,
        created.cliente_nome,
        norm_phone,
        float(created.subtotal or 0),
    )
    return {"tracked": True, "id": str(created.id)}


# ---------------- Admin Marketing Routes ---------------- #


@router.get("/api/admin/marketing/rules")
async def list_admin_promo_rules(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[dict]:
    rows = (await db.execute(select(RegraPromocional).order_by(RegraPromocional.created_at.desc()))).scalars().all()
    return [_serialize_rule(r) for r in rows]


@router.post("/api/admin/marketing/rules", status_code=status.HTTP_201_CREATED)
async def create_admin_promo_rule(
    payload: RegraPromocionalIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    if payload.tipo == "LEVE_X_PAGUE_Y":
        pague = int(payload.pague_qtd or 0)
        if pague <= 0 or pague >= payload.qtd_minima:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Em Leve X Pague Y, 'Pague' deve ser menor que 'Leve' (ex: Leve 3 Pague 2).",
            )
    rule = RegraPromocional(**payload.model_dump())
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return _serialize_rule(rule)


@router.put("/api/admin/marketing/rules/{rule_id}")
async def update_admin_promo_rule(
    rule_id: uuid.UUID,
    payload: RegraPromocionalIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    rule = (await db.execute(select(RegraPromocional).where(RegraPromocional.id == rule_id))).scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Regra nao encontrada.")
    for field, value in payload.model_dump().items():
        setattr(rule, field, value)
    await db.commit()
    await db.refresh(rule)
    return _serialize_rule(rule)


@router.delete("/api/admin/marketing/rules/{rule_id}")
async def delete_admin_promo_rule(
    rule_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    rule = (await db.execute(select(RegraPromocional).where(RegraPromocional.id == rule_id))).scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Regra nao encontrada.")
    await db.delete(rule)
    await db.commit()
    return {"success": True}


@router.post("/api/admin/marketing/combos", response_model=ProdutoOut, status_code=status.HTTP_201_CREATED)
async def create_admin_combo_product(
    payload: ComboCreateIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> ProdutoOut:
    item_ids = [item.produto_id for item in payload.itens]
    products = (await db.execute(select(Produto).where(Produto.id.in_(item_ids)))).scalars().all()
    by_id = {p.id: p for p in products}

    resolved_items: list[tuple[Produto, int]] = []
    regular_sum = Decimal("0.00")
    variacoes_combo: list[dict[str, Any]] = []

    for item in payload.itens:
        prod = by_id.get(item.produto_id)
        if prod is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Produto {item.produto_id} nao encontrado.")
        unit = prod.valor_promocional if prod.valor_promocional and prod.valor_promocional > 0 else prod.valor
        regular_sum += Decimal(unit) * item.quantidade
        resolved_items.append((prod, item.quantidade))

        # Preserva sabores ativos caso os itens tenham variacao, permitindo escolha opcional no checkout
        first_group = (prod.variacoes or [None])[0]
        if isinstance(first_group, dict):
            active_opts = [opt for opt in (first_group.get("opcoes") or []) if opt.get("ativo", True)]
            if active_opts:
                variacoes_combo.append(
                    {
                        "id": f"combo_{prod.id}",
                        "titulo": f"Sabor / Opcao: {prod.nome}",
                        "obrigatorio": True,
                        "min": item.quantidade,
                        "max": item.quantidade,
                        "modo_selecao": "combo",
                        "opcoes": [
                            {"id": o.get("id"), "nome": o.get("nome"), "adicional": 0, "ativo": True}
                            for o in active_opts
                        ],
                    }
                )

    cat_name = payload.categoria.strip()
    cat_obj = (await db.execute(select(Categoria).where(Categoria.nome == cat_name))).scalar_one_or_none()
    if cat_obj is None:
        cat_obj = Categoria(nome=cat_name, ordem=0)
        db.add(cat_obj)
        await db.flush()

    desc_text = (payload.descricao or "").strip() or make_combo_description(resolved_items)
    img_url = payload.imagem_url.strip() or (resolved_items[0][0].imagem_url if resolved_items else "")

    valor_cheio = regular_sum if regular_sum > payload.preco_combo else payload.preco_combo
    valor_promo = payload.preco_combo if regular_sum > payload.preco_combo else None

    combo_prod = Produto(
        nome=payload.nome.strip(),
        descricao=desc_text,
        valor=valor_cheio,
        valor_promocional=valor_promo,
        categoria=cat_obj.nome,
        categoria_id=cat_obj.id,
        badge=(payload.badge or "COMBO").strip() or None,
        imagem_url=img_url,
        variacoes=variacoes_combo,
        ativo=True,
    )
    db.add(combo_prod)
    await db.commit()
    await db.refresh(combo_prod)
    return ProdutoOut.model_validate(combo_prod)


@router.get("/api/admin/marketing/cashback")
async def get_admin_cashback_overview(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    wallets = (
        await db.execute(select(CashbackCarteira).order_by(desc(CashbackCarteira.saldo_atual), desc(CashbackCarteira.updated_at)).limit(100))
    ).scalars().all()
    movs = (
        await db.execute(select(CashbackMovimentacao).order_by(desc(CashbackMovimentacao.created_at)).limit(40))
    ).scalars().all()

    now_utc = datetime.now(timezone.utc)
    total_ativo = Decimal("0.00")
    wallet_list = []
    for w in wallets:
        exp = w.expira_em
        expired = bool(exp is not None and (exp if exp.tzinfo else exp.replace(tzinfo=timezone.utc)) < now_utc)
        if not expired and Decimal(w.saldo_atual or 0) > 0:
            total_ativo += Decimal(w.saldo_atual)
        wallet_list.append(
            {
                "telefone": w.telefone,
                "cliente_nome": w.cliente_nome,
                "saldo_atual": float(w.saldo_atual or 0),
                "expira_em": w.expira_em.isoformat() if w.expira_em else None,
                "expirado": expired,
                "updated_at": w.updated_at.isoformat() if w.updated_at else None,
            }
        )

    return {
        "config": {
            "cashback_ativo": bool(cfg.cashback_ativo) if cfg else False,
            "cashback_percentual": float(cfg.cashback_percentual or 5) if cfg else 5.0,
            "cashback_validade_dias": int(cfg.cashback_validade_dias or 20) if cfg else 20,
            "cashback_minimo_pedido": float(cfg.cashback_minimo_pedido or 0) if cfg else 0.0,
        },
        "total_saldo_ativo": float(total_ativo),
        "carteiras": wallet_list,
        "movimentacoes": [
            {
                "id": str(m.id),
                "telefone": m.telefone,
                "tipo": m.tipo,
                "valor": float(m.valor),
                "descricao": m.descricao,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in movs
        ],
    }


@router.get("/api/admin/marketing/crm/segments")
async def get_admin_crm_segments(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    now_utc = datetime.now(timezone.utc)
    cutoff_30 = now_utc - timedelta(days=30)
    cutoff_60 = now_utc - timedelta(days=60)

    customers = (await db.execute(select(ClienteView).order_by(desc(ClienteView.ultimo_pedido)))).scalars().all()
    abandoned = (
        await db.execute(
            select(CarrinhoAbandonado)
            .where(CarrinhoAbandonado.status.in_(["PENDENTE", "CHAMADO"]))
            .order_by(desc(CarrinhoAbandonado.updated_at))
            .limit(80)
        )
    ).scalars().all()

    inativos_30d: list[dict] = []
    inativos_60d: list[dict] = []
    vips: list[dict] = []
    primeira_compra: list[dict] = []

    for c in customers:
        total_ped = int(c.total_pedidos or 0)
        total_gasto = float(c.total_gasto or 0)
        ult = c.ultimo_pedido
        if ult and ult.tzinfo is None:
            ult = ult.replace(tzinfo=timezone.utc)
        entry = {
            "telefone": c.telefone,
            "nome": c.nome or "Cliente",
            "total_pedidos": total_ped,
            "total_gasto": total_gasto,
            "ultimo_pedido": ult.astimezone(SAO_PAULO_TZ).isoformat() if ult else None,
            "dias_sem_comprar": max(0, (now_utc - ult).days) if ult else None,
        }
        if ult and ult < cutoff_60:
            inativos_60d.append(entry)
        elif ult and ult < cutoff_30:
            inativos_30d.append(entry)
        if total_ped >= 3 or total_gasto >= 400.0:
            vips.append(entry)
        if total_ped == 1:
            primeira_compra.append(entry)

    vips.sort(key=lambda x: x["total_gasto"], reverse=True)

    templates = await ensure_default_crm_templates(db)

    return {
        "counts": {
            "abandonados": len(abandoned),
            "inativos_30d": len(inativos_30d),
            "inativos_60d": len(inativos_60d),
            "vips": len(vips),
            "primeira_compra": len(primeira_compra),
        },
        "segments": {
            "abandonados": [
                {
                    "id": str(a.id),
                    "telefone": a.telefone,
                    "nome": a.cliente_nome or "Cliente",
                    "subtotal": float(a.subtotal or 0),
                    "itens": a.itens or [],
                    "status": a.status,
                    "chamado_em": a.chamado_em.astimezone(SAO_PAULO_TZ).isoformat() if a.chamado_em else None,
                    "created_at": a.created_at.astimezone(SAO_PAULO_TZ).isoformat() if a.created_at else None,
                    "updated_at": a.updated_at.astimezone(SAO_PAULO_TZ).isoformat() if a.updated_at else None,
                }
                for a in abandoned
            ],
            "inativos_30d": inativos_30d[:100],
            "inativos_60d": inativos_60d[:100],
            "vips": vips[:100],
            "primeira_compra": primeira_compra[:100],
        },
        "templates": templates,
    }


@router.patch("/api/admin/marketing/abandoned/{abandoned_id}/status")
async def update_abandoned_cart_status(
    abandoned_id: uuid.UUID,
    payload: AbandonedStatusIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    row = (await db.execute(select(CarrinhoAbandonado).where(CarrinhoAbandonado.id == abandoned_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registro nao encontrado.")
    row.status = payload.status
    if payload.status == "CHAMADO":
        row.chamado_em = datetime.now(timezone.utc)
    row.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return {"id": str(row.id), "status": row.status}


@router.get("/api/admin/marketing/templates")
async def list_crm_templates(
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[dict]:
    return await ensure_default_crm_templates(db)


@router.post("/api/admin/marketing/templates", status_code=status.HTTP_201_CREATED)
async def create_crm_template(
    payload: CrmTemplateIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    row = TemplateCrmMarketing(**payload.model_dump())
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return {
        "id": str(row.id),
        "titulo": row.titulo,
        "segmento": row.segmento,
        "mensagem_template": row.mensagem_template,
        "cupom_codigo": row.cupom_codigo,
        "ativo": row.ativo,
    }


@router.delete("/api/admin/marketing/templates/{template_id}")
async def delete_crm_template(
    template_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    row = (await db.execute(select(TemplateCrmMarketing).where(TemplateCrmMarketing.id == template_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template nao encontrado.")
    await db.delete(row)
    await db.commit()
    return {"success": True}


class ReviewStatusPatchIn(BaseModel):
    status: Literal["PENDENTE", "SOLICITADA", "DESCARTADA"]


@router.get("/api/admin/marketing/reviews")
async def get_google_reviews_queue(
    days: int = Query(default=7, ge=1, le=60),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    return await list_delivered_review_queue(db, days=days)


@router.patch("/api/admin/marketing/reviews/{order_id}/status")
async def update_order_review_status(
    order_id: uuid.UUID,
    payload: ReviewStatusPatchIn,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    pedido = (await db.execute(select(Pedido).where(Pedido.id == order_id))).scalar_one_or_none()
    if pedido is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado.")
    pedido.avaliacao_status = payload.status
    if payload.status == "SOLICITADA":
        pedido.avaliacao_solicitada_em = datetime.now(SAO_PAULO_TZ)
    elif payload.status == "PENDENTE":
        pedido.avaliacao_solicitada_em = None
    await db.commit()
    return {
        "id": str(pedido.id),
        "avaliacao_status": pedido.avaliacao_status,
        "avaliacao_solicitada_em": (
            pedido.avaliacao_solicitada_em.astimezone(SAO_PAULO_TZ).isoformat()
            if pedido.avaliacao_solicitada_em
            else None
        ),
    }
