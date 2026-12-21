import asyncio
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo
import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from src.config.database import get_db
from src.models import AdminUser, ItemPedido, Motoboy, Pedido
from src.modules.auth.security import get_current_admin
from src.modules.marketing.reviews import (
    resolve_google_review_for_bairro,
    schedule_conditional_review_push,
)
from src.modules.marketing.service import process_cashback_on_status_change
from src.modules.orders.events import order_broker
from src.modules.orders.service import create_validated_order
from src.modules.push.service import schedule_push_notification
from src.modules.whatsapp.notifications import notify_order_status_whatsapp
from src.schemas.api import (
    ItemPedidoOut,
    MotoboyMiniOut,
    OrderCreate,
    OrderCreatedOut,
    PedidoDispatchUpdate,
    PedidoOut,
    PedidoStatusUpdate,
)

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")
router = APIRouter(tags=["Orders & Analytics"])


def _serialize_pedido(
    pedido: Pedido,
    include_items: bool = False,
    *,
    google_unit_label: str | None = None,
    google_review_url: str | None = None,
) -> PedidoOut:
    items_out: list[ItemPedidoOut] = []
    if include_items and pedido.itens:
        for item in pedido.itens:
            items_out.append(
                ItemPedidoOut(
                    id=item.id,
                    pedido_id=item.pedido_id,
                    produto_id=item.produto_id,
                    quantidade=item.quantidade,
                    preco_unitario=float(item.preco_unitario),
                    variacoes=item.variacoes,
                    observacao=item.observacao,
                    produto_nome=item.produto.nome if item.produto else None,
                )
            )
    return PedidoOut(
        id=pedido.id,
        codigo_pedido=pedido.codigo_pedido,
        cliente_nome=pedido.cliente_nome,
        cliente_telefone=pedido.cliente_telefone,
        bairro=pedido.bairro,
        endereco_completo=pedido.endereco_completo,
        metodo_pagamento=pedido.metodo_pagamento,
        subtotal=float(pedido.subtotal) if pedido.subtotal is not None else None,
        taxa_entrega=float(pedido.taxa_entrega) if pedido.taxa_entrega is not None else None,
        desconto=float(pedido.desconto or 0),
        cashback_usado=float(getattr(pedido, "cashback_usado", 0) or 0),
        cashback_gerado=float(getattr(pedido, "cashback_gerado", 0) or 0),
        regra_promo_aplicada=getattr(pedido, "regra_promo_aplicada", None),
        total=float(pedido.total) if pedido.total is not None else None,
        troco_para=float(pedido.troco_para) if pedido.troco_para is not None else None,
        cupom_aplicado=pedido.cupom_aplicado,
        is_agendado=pedido.is_agendado,
        status=pedido.status,
        origem=pedido.origem,
        loja_codigo=pedido.loja_codigo,
        motoboy_id=pedido.motoboy_id,
        motoboys=MotoboyMiniOut.model_validate(pedido.motoboy) if pedido.motoboy else None,
        entregue_em=getattr(pedido, "entregue_em", None),
        avaliacao_status=getattr(pedido, "avaliacao_status", "PENDENTE") or "PENDENTE",
        avaliacao_solicitada_em=getattr(pedido, "avaliacao_solicitada_em", None),
        google_unit_label=google_unit_label,
        google_review_url=google_review_url,
        created_at=pedido.created_at,
        itens=items_out,
    )


@router.post("/api/orders", response_model=OrderCreatedOut, status_code=status.HTTP_201_CREATED)
async def create_public_order(
    payload: OrderCreate,
    db: AsyncSession = Depends(get_db),
) -> OrderCreatedOut:
    pedido = await create_validated_order(db, payload, origem="SITE", loja_codigo="vaiper")
    await order_broker.publish(
        "new_order",
        {
            "id": str(pedido.id),
            "codigo_pedido": pedido.codigo_pedido,
            "total": float(pedido.total or 0),
            "is_agendado": bool(pedido.is_agendado),
            "loja_codigo": pedido.loja_codigo,
            "origem": pedido.origem,
            "status": pedido.status,
        },
    )
    prefixo = "Pedido Agendado" if pedido.is_agendado else "Novo Pedido"
    total_fmt = f"R$ {float(pedido.total or 0):.2f}".replace(".", ",")
    schedule_push_notification(
        event_type="new_order",
        title=f"{prefixo} #{pedido.codigo_pedido:04d}!",
        body=f"{pedido.cliente_nome} • {pedido.bairro} • {total_fmt} ({pedido.metodo_pagamento})",
        url="/admin/orders",
        tag=f"vaiper-order-{pedido.codigo_pedido}",
    )
    return OrderCreatedOut(
        id=pedido.id,
        codigo_pedido=pedido.codigo_pedido,
        subtotal=float(pedido.subtotal or 0),
        desconto=float(pedido.desconto or 0),
        cashback_usado=float(getattr(pedido, "cashback_usado", 0) or 0),
        cashback_gerado=float(getattr(pedido, "cashback_gerado", 0) or 0),
        regra_promo_aplicada=getattr(pedido, "regra_promo_aplicada", None),
        taxa_entrega=float(pedido.taxa_entrega or 0),
        total=float(pedido.total or 0),
        is_agendado=bool(pedido.is_agendado),
        status=pedido.status or "RECEBIDO",
    )


@router.get("/api/track/{codigo}", response_model=PedidoOut)
async def track_order(codigo: str, db: AsyncSession = Depends(get_db)) -> PedidoOut:
    clean = codigo.strip()
    if not clean.isdigit():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado.")

    code_num = int(clean)
    pedido = (
        await db.execute(
            select(Pedido)
            .options(selectinload(Pedido.motoboy))
            .where(Pedido.codigo_pedido == code_num)
        )
    ).scalar_one_or_none()
    if pedido is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado.")
    _, unit_label, review_url = await resolve_google_review_for_bairro(db, pedido.bairro)
    return _serialize_pedido(
        pedido,
        google_unit_label=unit_label,
        google_review_url=review_url,
    )


@router.get("/api/admin/orders/stream")
async def stream_admin_orders(
    request: Request,
    _admin: AdminUser = Depends(get_current_admin),
) -> StreamingResponse:
    queue = order_broker.subscribe()

    async def event_generator():
        try:
            yield 'data: {"type":"connected"}\n\n'
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield f"data: {msg}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            order_broker.unsubscribe(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/api/admin/orders", response_model=list[PedidoOut])
async def list_admin_orders(
    filter_mode: str = Query(default="pendentes"),
    custom_date: str | None = Query(default=None),
    loja_codigo: str = Query(default="vaiper"),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[PedidoOut]:
    stmt = (
        select(Pedido)
        .options(selectinload(Pedido.motoboy))
        .order_by(Pedido.created_at.desc())
    )

    if loja_codigo != "all":
        stmt = stmt.where(Pedido.loja_codigo == loja_codigo)

    now_sp = datetime.now(SAO_PAULO_TZ)
    start_of_day = now_sp.replace(hour=0, minute=0, second=0, microsecond=0)

    if filter_mode == "pendentes":
        stmt = stmt.where(
            or_(
                Pedido.created_at >= start_of_day,
                Pedido.status.in_(["RECEBIDO", "PREPARANDO", "SAIU_ENTREGA"]),
            )
        )
    elif filter_mode == "concluidos_hoje":
        stmt = stmt.where(
            and_(
                Pedido.created_at >= start_of_day,
                Pedido.status.in_(["ENTREGUE", "CANCELADO"]),
            )
        )
    elif filter_mode == "custom" and custom_date:
        try:
            parsed = datetime.strptime(custom_date, "%Y-%m-%d").replace(tzinfo=SAO_PAULO_TZ)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Data invalida.") from exc
        end_of_day = parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
        stmt = stmt.where(and_(Pedido.created_at >= parsed, Pedido.created_at <= end_of_day))
    elif filter_mode == "historico":
        stmt = stmt.limit(300)

    rows = (await db.execute(stmt)).scalars().all()
    return [_serialize_pedido(row) for row in rows]


@router.get("/api/admin/orders/{order_id}", response_model=PedidoOut)
async def get_admin_order_details(
    order_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> PedidoOut:
    pedido = (
        await db.execute(
            select(Pedido)
            .options(
                selectinload(Pedido.motoboy),
                selectinload(Pedido.itens).selectinload(ItemPedido.produto),
            )
            .where(Pedido.id == order_id)
        )
    ).scalar_one_or_none()
    if pedido is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado.")
    return _serialize_pedido(pedido, include_items=True)


@router.patch("/api/admin/orders/{order_id}/status", response_model=PedidoOut)
async def update_admin_order_status(
    order_id: uuid.UUID,
    payload: PedidoStatusUpdate,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> PedidoOut:
    pedido = (
        await db.execute(
            select(Pedido).options(selectinload(Pedido.motoboy)).where(Pedido.id == order_id)
        )
    ).scalar_one_or_none()
    if pedido is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado.")

    prev_status = pedido.status
    pedido.status = payload.status
    if payload.status == "ENTREGUE" and prev_status != "ENTREGUE":
        pedido.entregue_em = datetime.now(SAO_PAULO_TZ)
    await process_cashback_on_status_change(db, pedido, prev_status, payload.status)
    await db.commit()
    await db.refresh(pedido)
    await order_broker.publish(
        "order_updated",
        {"id": str(pedido.id), "codigo_pedido": pedido.codigo_pedido, "status": pedido.status},
    )
    if prev_status != pedido.status and pedido.status in ("PREPARANDO", "SAIU_ENTREGA"):
        await notify_order_status_whatsapp(db, pedido)
    if prev_status != "ENTREGUE" and pedido.status == "ENTREGUE":
        schedule_conditional_review_push(pedido.id)
    return _serialize_pedido(pedido)


@router.patch("/api/admin/orders/{order_id}/dispatch", response_model=PedidoOut)
async def dispatch_admin_order(
    order_id: uuid.UUID,
    payload: PedidoDispatchUpdate,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> PedidoOut:
    pedido = (
        await db.execute(
            select(Pedido).options(selectinload(Pedido.motoboy)).where(Pedido.id == order_id)
        )
    ).scalar_one_or_none()
    if pedido is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado.")

    if payload.motoboy_id is not None:
        mb = (await db.execute(select(Motoboy).where(Motoboy.id == payload.motoboy_id))).scalar_one_or_none()
        if mb is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Motoboy nao encontrado.")
        pedido.motoboy_id = payload.motoboy_id
        pedido.status = "SAIU_ENTREGA"
    else:
        pedido.motoboy_id = None

    await db.commit()
    refreshed = (
        await db.execute(
            select(Pedido).options(selectinload(Pedido.motoboy)).where(Pedido.id == order_id)
        )
    ).scalar_one()
    await order_broker.publish(
        "order_updated",
        {
            "id": str(refreshed.id),
            "codigo_pedido": refreshed.codigo_pedido,
            "status": refreshed.status,
            "motoboy_id": str(refreshed.motoboy_id) if refreshed.motoboy_id else None,
        },
    )
    if payload.motoboy_id is not None and refreshed.status == "SAIU_ENTREGA":
        await notify_order_status_whatsapp(db, refreshed)
    return _serialize_pedido(refreshed)


@router.delete("/api/admin/orders/{order_id}")
async def delete_admin_order(
    order_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    pedido = (await db.execute(select(Pedido).where(Pedido.id == order_id))).scalar_one_or_none()
    if pedido is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pedido nao encontrado.")
    await db.delete(pedido)
    await db.commit()
    return {"success": True}


@router.get("/api/admin/analytics/summary")
async def get_admin_analytics_summary(
    period: str = Query(default="7"),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    loja_codigo: str = Query(default="vaiper"),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict:
    now_sp = datetime.now(SAO_PAULO_TZ)
    today_sp = now_sp.date()

    if start_date or end_date:
        try:
            d_end = date.fromisoformat(end_date) if end_date else today_sp
            d_start = date.fromisoformat(start_date) if start_date else d_end
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Datas invalidas. Use YYYY-MM-DD.") from exc
        if d_start > d_end:
            d_start, d_end = d_end, d_start
        dt_start = datetime.combine(d_start, time.min, tzinfo=SAO_PAULO_TZ)
        dt_end = datetime.combine(d_end, time.max, tzinfo=SAO_PAULO_TZ)
    else:
        if period == "hoje":
            d_start = today_sp
            d_end = today_sp
        elif period == "ontem":
            d_start = today_sp - timedelta(days=1)
            d_end = d_start
        elif period == "mes":
            d_start = today_sp.replace(day=1)
            d_end = today_sp
        elif period == "mes_passado":
            first_this = today_sp.replace(day=1)
            d_end = first_this - timedelta(days=1)
            d_start = d_end.replace(day=1)
        elif period == "tudo":
            d_start = date(2024, 1, 1)
            d_end = today_sp
        else:
            days = int(period) if period.isdigit() else 7
            d_end = today_sp
            d_start = today_sp - timedelta(days=max(0, days - 1))
        dt_start = datetime.combine(d_start, time.min, tzinfo=SAO_PAULO_TZ)
        dt_end = datetime.combine(d_end, time.max, tzinfo=SAO_PAULO_TZ)

    span_days = (d_end - d_start).days + 1
    granularity = "hour" if span_days == 1 else ("month" if span_days > 65 else "day")

    stmt = (
        select(Pedido)
        .options(selectinload(Pedido.itens).selectinload(ItemPedido.produto))
        .where(Pedido.created_at >= dt_start, Pedido.created_at <= dt_end)
    )
    if loja_codigo != "all":
        stmt = stmt.where(Pedido.loja_codigo == loja_codigo)

    pedidos = (await db.execute(stmt)).scalars().all()

    fat_total = Decimal("0.00")
    ped_validos = 0
    fat_produtos = Decimal("0.00")
    fat_frete = Decimal("0.00")
    canc_qtd = 0
    canc_valor = Decimal("0.00")
    agend_qtd = 0
    agend_valor = Decimal("0.00")

    chart_map: dict[str, dict] = {}
    if granularity == "hour":
        for h in range(24):
            key = f"{h:02d}:00"
            chart_map[key] = {"name": key, "faturamento": 0.0, "pedidos": 0}
    elif granularity == "day":
        for offset in range(span_days):
            d = d_start + timedelta(days=offset)
            key = d.strftime("%d/%m")
            chart_map[key] = {"name": key, "faturamento": 0.0, "pedidos": 0}

    product_map: dict[str, dict] = {}
    neighborhood_map: dict[str, dict] = {}
    payment_totals = {"PIX": 0.0, "CREDITO": 0.0, "DEBITO": 0.0, "DINHEIRO": 0.0, "OUTROS": 0.0}

    for p in pedidos:
        valor = Decimal(p.total or 0)
        frete = Decimal(p.taxa_entrega or 0)
        if p.status == "CANCELADO":
            canc_qtd += 1
            canc_valor += valor
            continue

        fat_total += valor
        fat_frete += frete
        fat_produtos += max(Decimal("0.00"), valor - frete)
        ped_validos += 1

        if p.is_agendado:
            agend_qtd += 1
            agend_valor += valor

        pm_raw = (p.metodo_pagamento or "").upper()
        if "PIX" in pm_raw:
            payment_totals["PIX"] = round(payment_totals["PIX"] + float(valor), 2)
        elif "CRED" in pm_raw or "CRÉD" in pm_raw:
            payment_totals["CREDITO"] = round(payment_totals["CREDITO"] + float(valor), 2)
        elif "DEB" in pm_raw or "DÉB" in pm_raw:
            payment_totals["DEBITO"] = round(payment_totals["DEBITO"] + float(valor), 2)
        elif "DIN" in pm_raw:
            payment_totals["DINHEIRO"] = round(payment_totals["DINHEIRO"] + float(valor), 2)
        else:
            payment_totals["OUTROS"] = round(payment_totals["OUTROS"] + float(valor), 2)

        bairro_name = (p.bairro or "Nao informado").strip()
        if bairro_name not in neighborhood_map:
            neighborhood_map[bairro_name] = {"name": bairro_name, "pedidos": 0, "valor": 0.0}
        neighborhood_map[bairro_name]["pedidos"] += 1
        neighborhood_map[bairro_name]["valor"] = round(neighborhood_map[bairro_name]["valor"] + float(valor), 2)

        if p.created_at:
            dt_sp = p.created_at.astimezone(SAO_PAULO_TZ)
            if granularity == "hour":
                c_key = dt_sp.strftime("%H:00")
            elif granularity == "month":
                c_key = dt_sp.strftime("%m/%Y")
            else:
                c_key = dt_sp.strftime("%d/%m")
            if c_key not in chart_map:
                chart_map[c_key] = {"name": c_key, "faturamento": 0.0, "pedidos": 0}
            chart_map[c_key]["faturamento"] = round(chart_map[c_key]["faturamento"] + float(valor), 2)
            chart_map[c_key]["pedidos"] += 1

        for item in p.itens or []:
            pid = str(item.produto_id)
            pname = item.produto.nome if item.produto else "Produto Desconhecido"
            if pid not in product_map:
                product_map[pid] = {"id": pid, "name": pname, "qty": 0}
            product_map[pid]["qty"] += int(item.quantidade or 1)

    top_products = sorted(product_map.values(), key=lambda x: x["qty"], reverse=True)[:5]
    top_neighborhoods = sorted(neighborhood_map.values(), key=lambda x: x["pedidos"], reverse=True)[:5]
    payment_mix = [{"name": k, "value": v} for k, v in payment_totals.items() if v > 0]

    return {
        "start_date": d_start.isoformat(),
        "end_date": d_end.isoformat(),
        "faturamento_total": float(fat_total),
        "ticket_medio": float(fat_total / ped_validos) if ped_validos > 0 else 0.0,
        "pedidos_validos": ped_validos,
        "faturamento_produtos": float(fat_produtos),
        "faturamento_frete": float(fat_frete),
        "cancelados_qtd": canc_qtd,
        "cancelados_valor": float(canc_valor),
        "agendados_qtd": agend_qtd,
        "agendados_valor": float(agend_valor),
        "chartData": list(chart_map.values()),
        "topProducts": top_products,
        "topNeighborhoods": top_neighborhoods,
        "paymentMix": payment_mix,
    }
