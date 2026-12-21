from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from src.models import ConfiguracaoLoja, Pedido
from src.modules.marketing.service import consume_cashback_on_order_created, mark_abandoned_carts_converted
from src.modules.orders.pricing import (
    compute_cart_pricing,
    quantize_money,
    resolve_and_price_variations,
)
from src.modules.store.service import is_store_currently_open
from src.schemas.api import OrderCreate

# Preserva aliases internos para modulos/testes legados
_quantize_money = quantize_money
_resolve_and_price_variations = resolve_and_price_variations


async def create_validated_order(
    db: AsyncSession,
    payload: OrderCreate,
    origem: str = "SITE",
    loja_codigo: str = "vaiper",
) -> Pedido:
    cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    pricing = await compute_cart_pricing(
        db,
        items_payload=payload.itens,
        bairro=payload.bairro,
        cupom_code=payload.cupom_aplicado,
        cliente_telefone=payload.cliente_telefone,
        cashback_aplicado=payload.cashback_aplicado,
        enforce_minimum_order=True,
    )

    is_agendado = not is_store_currently_open(cfg)

    pedido = Pedido(
        cliente_nome=payload.cliente_nome.strip(),
        cliente_telefone=payload.cliente_telefone.strip(),
        bairro=pricing.bairro_canonico or payload.bairro.strip(),
        endereco_completo=payload.endereco_completo.strip(),
        metodo_pagamento=payload.metodo_pagamento,
        subtotal=pricing.subtotal,
        taxa_entrega=pricing.taxa_entrega_final,
        desconto=pricing.desconto_total,
        cashback_usado=pricing.cashback_usado,
        cashback_gerado=pricing.cashback_gerado,
        regra_promo_aplicada=pricing.regra_promo_titulo,
        total=pricing.total,
        troco_para=payload.troco_para if payload.metodo_pagamento == "DINHEIRO" else None,
        cupom_aplicado=pricing.cupom_aplicado,
        is_agendado=is_agendado,
        status="RECEBIDO",
        origem=origem,
        loja_codigo=loja_codigo,
    )
    db.add(pedido)
    await db.flush()

    for item_model in pricing.order_items_models:
        item_model.pedido_id = pedido.id
        db.add(item_model)

    if pricing.cupom_obj is not None:
        pricing.cupom_obj.usos_atuais = int(pricing.cupom_obj.usos_atuais or 0) + 1

    await consume_cashback_on_order_created(db, pedido)
    await mark_abandoned_carts_converted(db, payload.cliente_telefone)

    await db.commit()
    await db.refresh(pedido)
    return pedido
