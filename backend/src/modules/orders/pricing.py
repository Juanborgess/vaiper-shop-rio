from dataclasses import dataclass, field
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
import uuid
from zoneinfo import ZoneInfo
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.models import (
    CashbackCarteira,
    ConfiguracaoLoja,
    Cupom,
    ItemPedido,
    Pedido,
    Produto,
    RegraPromocional,
    TaxaFrete,
)

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


def quantize_money(value: Decimal) -> Decimal:
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def normalize_customer_phone(raw: str | None) -> str:
    digits = "".join(ch for ch in (raw or "") if ch.isdigit())
    if len(digits) > 11 and digits.startswith("55"):
        return digits[2:]
    return digits


async def is_first_time_buyer(db: AsyncSession, phone: str | None) -> bool:
    norm = normalize_customer_phone(phone)
    if not norm:
        return True
    rows = (
        await db.execute(
            select(Pedido.cliente_telefone).where(Pedido.status != "CANCELADO")
        )
    ).scalars().all()
    for existing in rows:
        if normalize_customer_phone(existing) == norm:
            return False
    return True


def resolve_and_price_variations(
    product: Produto,
    requested_groups: list[dict[str, Any]],
) -> tuple[Decimal, list[dict[str, Any]]]:
    db_groups = product.variacoes or []
    if not db_groups:
        return Decimal("0.00"), []

    req_by_title: dict[str, list[dict[str, Any]]] = {}
    for req_grp in requested_groups:
        title = (req_grp.get("grupo_nome") or "").strip()
        if title:
            req_by_title[title.lower()] = req_grp.get("opcoes") or []

    addons_total = Decimal("0.00")
    sanitized_groups: list[dict[str, Any]] = []

    for db_grp in db_groups:
        grp_title = str(db_grp.get("titulo") or "").strip()
        min_sel = int(db_grp.get("min") or 0)
        max_sel = int(db_grp.get("max") or 1)
        is_required = bool(db_grp.get("obrigatorio"))
        effective_min = max(1, min_sel) if is_required and min_sel == 0 else min_sel

        raw_options = db_grp.get("opcoes") or []
        active_options = [opt for opt in raw_options if opt.get("ativo", True)]
        opt_by_id = {str(opt.get("id")): opt for opt in active_options if opt.get("id") is not None}
        opt_by_name = {str(opt.get("nome", "")).strip().lower(): opt for opt in active_options}

        chosen_raw = req_by_title.get(grp_title.lower(), [])
        normalized_choices: list[tuple[dict[str, Any], int]] = []
        total_chosen_qty = 0
        for chosen in chosen_raw:
            try:
                qty = int(chosen.get("quantidade") or 1)
            except (TypeError, ValueError) as exc:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Quantidade invalida em '{grp_title}' de '{product.nome}'.",
                ) from exc
            if qty < 1 or qty > 99:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Quantidade fora do limite em '{grp_title}' de '{product.nome}'.",
                )
            normalized_choices.append((chosen, qty))
            total_chosen_qty += qty

        if total_chosen_qty < effective_min:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Selecao obrigatoria incompleta no grupo '{grp_title}' de '{product.nome}'.",
            )
        if total_chosen_qty > max_sel:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Limite maximo excedido no grupo '{grp_title}' de '{product.nome}'.",
            )

        sanitized_opts: list[dict[str, Any]] = []
        for chosen, qty in normalized_choices:
            chosen_id = str(chosen.get("id") or "").strip()
            chosen_name = str(chosen.get("nome") or "").strip().lower()
            db_opt = opt_by_id.get(chosen_id) or opt_by_name.get(chosen_name)
            if db_opt is None:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Opcao '{chosen.get('nome') or chosen_id}' indisponivel em '{product.nome}'.",
                )
            opt_addon = Decimal(str(db_opt.get("adicional") or 0))
            addons_total += opt_addon * qty
            sanitized_opts.append(
                {
                    "id": db_opt.get("id"),
                    "nome": db_opt.get("nome"),
                    "adicional": float(opt_addon),
                    "quantidade": qty,
                }
            )

        if sanitized_opts:
            sanitized_groups.append({"grupo_nome": grp_title, "opcoes": sanitized_opts})

    return quantize_money(addons_total), sanitized_groups


def is_rule_currently_active(rule: RegraPromocional, now_utc: datetime | None = None) -> bool:
    if not rule.ativo:
        return False
    now_ref = now_utc or datetime.now(timezone.utc)
    now_sp = now_ref.astimezone(SAO_PAULO_TZ)

    # JS weekday convention used across store_schedule: Sunday=0 .. Saturday=6
    js_weekday = (now_sp.weekday() + 1) % 7
    allowed_days = rule.dias_semana if rule.dias_semana is not None else [0, 1, 2, 3, 4, 5, 6]
    if allowed_days and js_weekday not in [int(d) for d in allowed_days]:
        return False

    if rule.inicio_em is not None:
        start_dt = rule.inicio_em if rule.inicio_em.tzinfo else rule.inicio_em.replace(tzinfo=timezone.utc)
        if now_ref < start_dt:
            return False
    if rule.fim_em is not None:
        end_dt = rule.fim_em if rule.fim_em.tzinfo else rule.fim_em.replace(tzinfo=timezone.utc)
        if now_ref > end_dt:
            return False
    return True


def _rule_eligible_units(
    rule: RegraPromocional,
    priced_items: list[tuple[Produto, int, Decimal]],
) -> tuple[int, Decimal, list[Decimal]]:
    target_ids = {str(x) for x in (rule.produtos_ids or [])}
    total_qty = 0
    total_sub = Decimal("0.00")
    unit_prices: list[Decimal] = []

    for prod, qty, unit_price in priced_items:
        matches_cat = rule.categoria_id is not None and prod.categoria_id == rule.categoria_id
        matches_prod = bool(target_ids) and str(prod.id) in target_ids
        is_global = rule.categoria_id is None and not target_ids
        if is_global or matches_cat or matches_prod:
            total_qty += qty
            total_sub += unit_price * qty
            unit_prices.extend([unit_price] * qty)
    return total_qty, total_sub, unit_prices


def compute_rule_discount(
    rule: RegraPromocional,
    priced_items: list[tuple[Produto, int, Decimal]],
) -> Decimal:
    total_qty, total_sub, unit_prices = _rule_eligible_units(rule, priced_items)
    if total_qty <= 0 or total_sub <= Decimal("0.00"):
        return Decimal("0.00")

    if rule.tipo == "PROGRESSIVO_QTD":
        if total_qty < max(1, int(rule.qtd_minima or 1)):
            return Decimal("0.00")
        pct = Decimal(rule.desconto_percentual or 0)
        val = Decimal(rule.desconto_valor or 0)
        disc = (total_sub * pct / Decimal("100")) if pct > 0 else val
        return quantize_money(min(total_sub, max(Decimal("0.00"), disc)))

    if rule.tipo == "LEVE_X_PAGUE_Y":
        leve = max(2, int(rule.qtd_minima or 2))
        pague = max(1, int(rule.pague_qtd or (leve - 1)))
        if pague >= leve or total_qty < leve:
            return Decimal("0.00")
        bundles = total_qty // leve
        free_units = bundles * (leve - pague)
        sorted_units = sorted(unit_prices)
        discount = sum(sorted_units[:free_units], Decimal("0.00"))
        return quantize_money(min(total_sub, discount))

    if rule.tipo == "RELAMPAGO":
        pct = Decimal(rule.desconto_percentual or 0)
        val = Decimal(rule.desconto_valor or 0)
        disc = (total_sub * pct / Decimal("100")) if pct > 0 else val
        return quantize_money(min(total_sub, max(Decimal("0.00"), disc)))

    return Decimal("0.00")


async def validate_coupon_entity(
    db: AsyncSession,
    code: str,
    subtotal: Decimal | None = None,
    phone: str | None = None,
    for_update: bool = False,
) -> Cupom:
    code_norm = code.strip().upper()
    stmt = select(Cupom).where(Cupom.codigo == code_norm, Cupom.ativo.is_(True))
    if for_update:
        stmt = stmt.with_for_update()
    cupom = (await db.execute(stmt)).scalar_one_or_none()
    if cupom is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cupom invalido ou inativo.")

    if cupom.validade is not None:
        valid_until = cupom.validade if cupom.validade.tzinfo else cupom.validade.replace(tzinfo=timezone.utc)
        if valid_until < datetime.now(timezone.utc):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cupom expirado.")

    if cupom.limite_usos is not None and int(cupom.usos_atuais or 0) >= int(cupom.limite_usos):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Limite de usos deste cupom esgotado.")

    min_val = Decimal(cupom.valor_minimo_pedido or 0)
    if subtotal is not None and min_val > 0 and subtotal < min_val:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cupom valido apenas para pedidos a partir de R$ {min_val:.2f}.",
        )

    if cupom.somente_primeira_compra and phone:
        first_buy = await is_first_time_buyer(db, phone)
        if not first_buy:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cupom exclusivo para primeira compra.",
            )

    return cupom


def compute_coupon_discount(cupom: Cupom, subtotal: Decimal, delivery_fee: Decimal) -> tuple[Decimal, bool]:
    tipo = (cupom.tipo_desconto or "PERCENTUAL").upper()
    if tipo == "FRETE_GRATIS":
        return Decimal("0.00"), True
    if tipo == "VALOR_FIXO":
        val = Decimal(cupom.valor_desconto or 0)
        return quantize_money(min(subtotal, max(Decimal("0.00"), val))), False
    pct = Decimal(cupom.porcentagem_desconto or 0)
    return quantize_money(min(subtotal, subtotal * pct / Decimal("100"))), False


@dataclass
class CartPricingResult:
    subtotal: Decimal
    bairro_canonico: str | None
    taxa_entrega_original: Decimal
    taxa_entrega_final: Decimal
    frete_gratis_motivo: str | None
    desconto_regra: Decimal
    regra_promo_titulo: str | None
    desconto_cupom: Decimal
    cupom_aplicado: str | None
    cupom_obj: Cupom | None
    desconto_total: Decimal
    cashback_disponivel: Decimal
    cashback_usado: Decimal
    cashback_gerado: Decimal
    total: Decimal
    order_items_models: list[ItemPedido] = field(default_factory=list)


async def compute_cart_pricing(
    db: AsyncSession,
    *,
    items_payload: list[Any],
    bairro: str | None,
    cupom_code: str | None = None,
    cliente_telefone: str | None = None,
    cashback_aplicado: Decimal | None = None,
    enforce_minimum_order: bool = True,
) -> CartPricingResult:
    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()

    taxa_entrega_original = Decimal("0.00")
    bairro_canonico: str | None = None
    if bairro and bairro.strip():
        frete_row = (
            await db.execute(select(TaxaFrete).where(func.lower(TaxaFrete.bairro) == bairro.strip().lower()))
        ).scalar_one_or_none()
        if frete_row is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Bairro '{bairro}' nao encontrado na tabela de entregas.",
            )
        taxa_entrega_original = quantize_money(Decimal(frete_row.valor))
        bairro_canonico = frete_row.bairro

    product_ids = list({item.produto_id for item in items_payload})
    products = (
        await db.execute(select(Produto).where(Produto.id.in_(product_ids), Produto.ativo.is_(True)))
    ).scalars().all()
    product_map = {p.id: p for p in products}

    subtotal = Decimal("0.00")
    priced_items: list[tuple[Produto, int, Decimal]] = []
    order_items_models: list[ItemPedido] = []

    for item in items_payload:
        product = product_map.get(item.produto_id)
        if product is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Produto {item.produto_id} indisponivel ou inativo.",
            )
        base_price = (
            product.valor_promocional
            if product.valor_promocional is not None and product.valor_promocional > 0
            else product.valor
        )
        req_variations = [v.model_dump() if hasattr(v, "model_dump") else v for v in (item.variacoes or [])]
        addons_price, sanitized_variations = resolve_and_price_variations(product, req_variations)
        unit_price = quantize_money(Decimal(base_price) + addons_price)
        qty = int(item.quantidade)
        subtotal += unit_price * qty
        priced_items.append((product, qty, unit_price))

        order_items_models.append(
            ItemPedido(
                produto_id=product.id,
                quantidade=qty,
                preco_unitario=unit_price,
                variacoes=sanitized_variations,
                observacao=item.observacao.strip() if getattr(item, "observacao", None) else None,
            )
        )

    subtotal = quantize_money(subtotal)
    min_order = Decimal(cfg.pedido_minimo or 0) if cfg else Decimal("0.00")
    if enforce_minimum_order and min_order > 0 and subtotal < min_order:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Pedido abaixo do valor minimo de R$ {min_order:.2f}.",
        )

    # 1) Best active automatic promotional rule
    now_utc = datetime.now(timezone.utc)
    active_rules = (
        await db.execute(select(RegraPromocional).where(RegraPromocional.ativo.is_(True)))
    ).scalars().all()
    best_rule: RegraPromocional | None = None
    best_rule_disc = Decimal("0.00")
    for rule in active_rules:
        if not is_rule_currently_active(rule, now_utc):
            continue
        disc = compute_rule_discount(rule, priced_items)
        if disc > best_rule_disc:
            best_rule_disc = disc
            best_rule = rule

    # 2) Coupon evaluation
    cupom_obj: Cupom | None = None
    coupon_disc = Decimal("0.00")
    coupon_free_ship = False
    if cupom_code and cupom_code.strip():
        cupom_obj = await validate_coupon_entity(
            db,
            cupom_code,
            subtotal=subtotal,
            phone=cliente_telefone,
            for_update=enforce_minimum_order,
        )
        coupon_disc, coupon_free_ship = compute_coupon_discount(cupom_obj, subtotal, taxa_entrega_original)

    # 3) Anti-double-discount rule:
    #    - FRETE_GRATIS coupon can accompany product rule
    #    - Cashback always combines
    #    - Item rule + percentage/fixed coupon do NOT stack unless rule.acumular_com_cupom=True;
    #      otherwise applies whichever benefits the customer more.
    desconto_regra = best_rule_disc
    desconto_cupom = coupon_disc
    regra_titulo = best_rule.titulo if best_rule and best_rule_disc > 0 else None
    cupom_codigo_aplicado = cupom_obj.codigo if cupom_obj else None

    if best_rule_disc > 0 and coupon_disc > 0 and not (best_rule and best_rule.acumular_com_cupom):
        if coupon_disc >= best_rule_disc:
            desconto_regra = Decimal("0.00")
            regra_titulo = None
        else:
            desconto_cupom = Decimal("0.00")
            if not coupon_free_ship:
                cupom_obj = None
                cupom_codigo_aplicado = None

    desconto_total = quantize_money(min(subtotal, desconto_regra + desconto_cupom))

    # 4) Free shipping threshold or FRETE_GRATIS coupon
    taxa_entrega_final = taxa_entrega_original
    frete_gratis_motivo: str | None = None
    if taxa_entrega_original > 0:
        if cfg and cfg.frete_gratis_ativo and subtotal >= Decimal(cfg.frete_gratis_minimo or 0):
            taxa_entrega_final = Decimal("0.00")
            frete_gratis_motivo = f"Frete Gratis acima de R$ {Decimal(cfg.frete_gratis_minimo or 0):.2f}"
        elif coupon_free_ship:
            taxa_entrega_final = Decimal("0.00")
            frete_gratis_motivo = f"Cupom {cupom_codigo_aplicado}"

    # 5) Cashback wallet validation & generation preview
    cashback_disponivel = Decimal("0.00")
    cashback_usado = Decimal("0.00")
    norm_phone = normalize_customer_phone(cliente_telefone)
    if norm_phone:
        wallet = (
            await db.execute(select(CashbackCarteira).where(CashbackCarteira.telefone == norm_phone))
        ).scalar_one_or_none()
        if wallet and wallet.saldo_atual > 0:
            exp = wallet.expira_em
            not_expired = exp is None or (exp if exp.tzinfo else exp.replace(tzinfo=timezone.utc)) >= now_utc
            if not_expired:
                cashback_disponivel = quantize_money(Decimal(wallet.saldo_atual))

    if cashback_aplicado and cashback_aplicado > 0:
        remaining_after_disc = max(Decimal("0.00"), subtotal - desconto_total)
        cashback_usado = quantize_money(min(Decimal(cashback_aplicado), cashback_disponivel, remaining_after_disc))

    cashback_gerado = Decimal("0.00")
    if cfg and cfg.cashback_ativo and Decimal(cfg.cashback_percentual or 0) > 0:
        min_cb = Decimal(cfg.cashback_minimo_pedido or 0)
        if subtotal >= min_cb:
            eligible_base = max(Decimal("0.00"), subtotal - desconto_total - cashback_usado)
            cashback_gerado = quantize_money(eligible_base * Decimal(cfg.cashback_percentual) / Decimal("100"))

    total = quantize_money(max(Decimal("0.00"), subtotal - desconto_total - cashback_usado) + taxa_entrega_final)

    return CartPricingResult(
        subtotal=subtotal,
        bairro_canonico=bairro_canonico,
        taxa_entrega_original=taxa_entrega_original,
        taxa_entrega_final=taxa_entrega_final,
        frete_gratis_motivo=frete_gratis_motivo,
        desconto_regra=desconto_regra,
        regra_promo_titulo=regra_titulo,
        desconto_cupom=desconto_cupom,
        cupom_aplicado=cupom_codigo_aplicado,
        cupom_obj=cupom_obj,
        desconto_total=desconto_total,
        cashback_disponivel=cashback_disponivel,
        cashback_usado=cashback_usado,
        cashback_gerado=cashback_gerado,
        total=total,
        order_items_models=order_items_models,
    )
