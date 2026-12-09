from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from src.models import ConfiguracaoLoja, Cupom, ItemPedido, Pedido, Produto, TaxaFrete
from src.modules.store.service import is_store_currently_open
from src.schemas.api import OrderCreate


def _quantize_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _resolve_and_price_variations(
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
            sanitized_groups.append(
                {
                    "grupo_nome": grp_title,
                    "opcoes": sanitized_opts,
                }
            )

    return _quantize_money(addons_total), sanitized_groups


async def create_validated_order(
    db: AsyncSession,
    payload: OrderCreate,
    origem: str = "SITE",
    loja_codigo: str = "vaiper",
) -> Pedido:
    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()

    frete_row = (
        await db.execute(
            select(TaxaFrete).where(func.lower(TaxaFrete.bairro) == payload.bairro.strip().lower())
        )
    ).scalar_one_or_none()
    if frete_row is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Bairro '{payload.bairro}' nao encontrado na tabela de entregas.",
        )

    product_ids = list({item.produto_id for item in payload.itens})
    products = (
        await db.execute(select(Produto).where(Produto.id.in_(product_ids), Produto.ativo.is_(True)))
    ).scalars().all()
    product_map = {p.id: p for p in products}

    subtotal = Decimal("0.00")
    order_items_models: list[ItemPedido] = []

    for item in payload.itens:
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
        req_variations = [v.model_dump() for v in item.variacoes]
        addons_price, sanitized_variations = _resolve_and_price_variations(product, req_variations)
        unit_price = _quantize_money(Decimal(base_price) + addons_price)
        subtotal += unit_price * item.quantidade

        order_items_models.append(
            ItemPedido(
                produto_id=product.id,
                quantidade=item.quantidade,
                preco_unitario=unit_price,
                variacoes=sanitized_variations,
                observacao=item.observacao.strip() if item.observacao else None,
            )
        )

    subtotal = _quantize_money(subtotal)
    min_order = Decimal(cfg.pedido_minimo or 0) if cfg else Decimal("0.00")
    if min_order > 0 and subtotal < min_order:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Pedido abaixo do valor minimo de R$ {min_order:.2f}.",
        )

    desconto = Decimal("0.00")
    coupon_code_applied: str | None = None
    if payload.cupom_aplicado and payload.cupom_aplicado.strip():
        code_norm = payload.cupom_aplicado.strip().upper()
        cupom = (
            await db.execute(select(Cupom).where(Cupom.codigo == code_norm, Cupom.ativo.is_(True)))
        ).scalar_one_or_none()
        if cupom is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cupom invalido.")
        if cupom.validade is not None:
            valid_until = cupom.validade
            if valid_until.tzinfo is None:
                valid_until = valid_until.replace(tzinfo=timezone.utc)
            if valid_until < datetime.now(timezone.utc):
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cupom expirado.")
        desconto = _quantize_money(subtotal * Decimal(cupom.porcentagem_desconto) / Decimal(100))
        coupon_code_applied = cupom.codigo

    taxa_entrega = _quantize_money(Decimal(frete_row.valor))
    total = _quantize_money(max(Decimal("0.00"), subtotal - desconto) + taxa_entrega)
    is_agendado = not is_store_currently_open(cfg)

    pedido = Pedido(
        cliente_nome=payload.cliente_nome.strip(),
        cliente_telefone=payload.cliente_telefone.strip(),
        bairro=frete_row.bairro,
        endereco_completo=payload.endereco_completo.strip(),
        metodo_pagamento=payload.metodo_pagamento,
        subtotal=subtotal,
        taxa_entrega=taxa_entrega,
        desconto=desconto,
        total=total,
        troco_para=payload.troco_para if payload.metodo_pagamento == "DINHEIRO" else None,
        cupom_aplicado=coupon_code_applied,
        is_agendado=is_agendado,
        status="RECEBIDO",
        origem=origem,
        loja_codigo=loja_codigo,
    )
    db.add(pedido)
    await db.flush()

    for item_model in order_items_models:
        item_model.pedido_id = pedido.id
        db.add(item_model)

    await db.commit()
    await db.refresh(pedido)
    return pedido
