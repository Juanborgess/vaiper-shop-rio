from __future__ import annotations

import csv
from datetime import date, datetime, time, timedelta
from decimal import Decimal
import io
from typing import Any, Literal
import uuid
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from src.config.database import get_db
from src.models import AdminUser, CaixaDiario, DespesaFinanceira, Motoboy, MovimentacaoCaixa, Pedido
from src.modules.auth.security import get_current_admin
from src.modules.push.service import schedule_push_notification

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")
router = APIRouter(tags=["Finance & Cash Register"])


class OpenCashRegisterIn(BaseModel):
    saldo_inicial: float = Field(default=0.0, ge=0.0, le=100000.0)
    loja_codigo: Literal["vaiper", "stig"] = "vaiper"
    observacoes: str | None = Field(default=None, max_length=500)


class CashMovementIn(BaseModel):
    tipo: Literal["SANGRIA", "SUPRIMENTO"]
    valor: float = Field(gt=0.0, le=100000.0)
    motivo: str = Field(min_length=2, max_length=255)
    loja_codigo: Literal["vaiper", "stig"] = "vaiper"


class CloseCashRegisterIn(BaseModel):
    loja_codigo: Literal["vaiper", "stig"] = "vaiper"
    valor_informado_dinheiro: float = Field(ge=0.0, le=500000.0)
    valor_informado_pix: float | None = Field(default=None, ge=0.0, le=500000.0)
    valor_informado_cartao: float | None = Field(default=None, ge=0.0, le=500000.0)
    observacoes: str | None = Field(default=None, max_length=500)


class ExpenseCreateIn(BaseModel):
    loja_codigo: Literal["vaiper", "stig"] = "vaiper"
    categoria: Literal["FORNECEDOR", "MOTOBOY", "FIXO", "MARKETING", "EMBALAGEM", "OUTROS"] = "OUTROS"
    descricao: str = Field(min_length=2, max_length=255)
    valor: float = Field(gt=0.0, le=500000.0)
    data_referencia: date
    forma_pagamento: Literal["PIX", "DINHEIRO", "CREDITO", "DEBITO", "TRANSFERENCIA"] = "PIX"


def _parse_date_range(
    start_date: str | None,
    end_date: str | None,
    default_days: int = 30,
) -> tuple[datetime, datetime, date, date]:
    now_sp = datetime.now(SAO_PAULO_TZ)
    today = now_sp.date()
    try:
        d_end = date.fromisoformat(end_date) if end_date else today
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="end_date invalida. Use YYYY-MM-DD.") from exc
    try:
        d_start = date.fromisoformat(start_date) if start_date else (d_end - timedelta(days=default_days - 1))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="start_date invalida. Use YYYY-MM-DD.") from exc

    if d_start > d_end:
        d_start, d_end = d_end, d_start

    dt_start = datetime.combine(d_start, time.min, tzinfo=SAO_PAULO_TZ)
    dt_end = datetime.combine(d_end, time.max, tzinfo=SAO_PAULO_TZ)
    return dt_start, dt_end, d_start, d_end


def _norm_payment(raw: str | None) -> str:
    up = (raw or "").strip().upper()
    if "PIX" in up:
        return "PIX"
    if "CRED" in up or "CRÉD" in up:
        return "CREDITO"
    if "DEB" in up or "DÉB" in up:
        return "DEBITO"
    if "DIN" in up:
        return "DINHEIRO"
    return "OUTROS"


async def _compute_turn_totals(
    db: AsyncSession,
    caixa: CaixaDiario,
    end_dt: datetime,
) -> dict[str, Any]:
    stmt = select(Pedido).where(
        Pedido.created_at >= caixa.aberto_em,
        Pedido.created_at <= end_dt,
    )
    if caixa.loja_codigo != "all":
        stmt = stmt.where(Pedido.loja_codigo == caixa.loja_codigo)

    pedidos = (await db.execute(stmt)).scalars().all()
    total_vendas = Decimal("0.00")
    total_pix = Decimal("0.00")
    total_credito = Decimal("0.00")
    total_debito = Decimal("0.00")
    total_dinheiro = Decimal("0.00")
    total_taxas = Decimal("0.00")
    validos = 0
    cancelados = 0

    for p in pedidos:
        if p.status == "CANCELADO":
            cancelados += 1
            continue
        val = Decimal(p.total or 0)
        frete = Decimal(p.taxa_entrega or 0)
        total_vendas += val
        total_taxas += frete
        validos += 1
        pm = _norm_payment(p.metodo_pagamento)
        if pm == "PIX":
            total_pix += val
        elif pm == "CREDITO":
            total_credito += val
        elif pm == "DEBITO":
            total_debito += val
        elif pm == "DINHEIRO":
            total_dinheiro += val

    suprimentos = Decimal("0.00")
    sangrias = Decimal("0.00")
    for mov in caixa.movimentacoes or []:
        if mov.tipo == "SUPRIMENTO":
            suprimentos += Decimal(mov.valor or 0)
        elif mov.tipo == "SANGRIA":
            sangrias += Decimal(mov.valor or 0)

    saldo_ini = Decimal(caixa.saldo_inicial or 0)
    dinheiro_esperado = saldo_ini + total_dinheiro + suprimentos - sangrias
    cartao_esperado = total_credito + total_debito

    return {
        "pedidos_validos": validos,
        "pedidos_cancelados": cancelados,
        "total_vendas_sistema": float(total_vendas),
        "total_pix_sistema": float(total_pix),
        "total_credito_sistema": float(total_credito),
        "total_debito_sistema": float(total_debito),
        "total_cartao_sistema": float(cartao_esperado),
        "total_dinheiro_sistema": float(total_dinheiro),
        "total_taxas_entrega": float(total_taxas),
        "total_suprimentos": float(suprimentos),
        "total_sangrias": float(sangrias),
        "dinheiro_esperado_gaveta": float(dinheiro_esperado),
    }


def _serialize_caixa(caixa: CaixaDiario, live_totals: dict[str, Any] | None = None) -> dict[str, Any]:
    saldo_ini = float(caixa.saldo_inicial or 0)
    dinheiro_sis = float(caixa.total_dinheiro_sistema or 0)
    supr = float(caixa.total_suprimentos or 0)
    sang = float(caixa.total_sangrias or 0)
    dinheiro_esp = saldo_ini + dinheiro_sis + supr - sang

    base = {
        "id": str(caixa.id),
        "loja_codigo": caixa.loja_codigo,
        "status": caixa.status,
        "aberto_por": caixa.aberto_por,
        "aberto_em": caixa.aberto_em.isoformat() if caixa.aberto_em else None,
        "saldo_inicial": saldo_ini,
        "fechado_por": caixa.fechado_por,
        "fechado_em": caixa.fechado_em.isoformat() if caixa.fechado_em else None,
        "pedidos_validos": int(caixa.pedidos_validos or 0),
        "total_vendas_sistema": float(caixa.total_vendas_sistema or 0),
        "total_pix_sistema": float(caixa.total_pix_sistema or 0),
        "total_credito_sistema": float(caixa.total_credito_sistema or 0),
        "total_debito_sistema": float(caixa.total_debito_sistema or 0),
        "total_cartao_sistema": float((caixa.total_credito_sistema or 0) + (caixa.total_debito_sistema or 0)),
        "total_dinheiro_sistema": dinheiro_sis,
        "total_taxas_entrega": float(caixa.total_taxas_entrega or 0),
        "total_suprimentos": supr,
        "total_sangrias": sang,
        "dinheiro_esperado_gaveta": dinheiro_esp,
        "valor_informado_dinheiro": (
            float(caixa.valor_informado_dinheiro) if caixa.valor_informado_dinheiro is not None else None
        ),
        "valor_informado_pix": (
            float(caixa.valor_informado_pix) if caixa.valor_informado_pix is not None else None
        ),
        "valor_informado_cartao": (
            float(caixa.valor_informado_cartao) if caixa.valor_informado_cartao is not None else None
        ),
        "diferenca_quebra": float(caixa.diferenca_quebra or 0),
        "observacoes": caixa.observacoes,
        "movimentacoes": [
            {
                "id": str(m.id),
                "tipo": m.tipo,
                "valor": float(m.valor or 0),
                "motivo": m.motivo,
                "criado_por": m.criado_por,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in (caixa.movimentacoes or [])
        ],
    }
    if live_totals:
        base.update(live_totals)
    return base


@router.get("/api/admin/finance/cash-register/current")
async def get_current_cash_register(
    loja_codigo: str = Query(default="vaiper"),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    caixa = (
        await db.execute(
            select(CaixaDiario)
            .options(selectinload(CaixaDiario.movimentacoes))
            .where(CaixaDiario.loja_codigo == loja_codigo, CaixaDiario.status == "ABERTO")
            .order_by(CaixaDiario.aberto_em.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if caixa is None:
        return {"is_open": False, "caixa": None}

    live_totals = await _compute_turn_totals(db, caixa, datetime.now(SAO_PAULO_TZ))
    return {"is_open": True, "caixa": _serialize_caixa(caixa, live_totals)}


@router.post("/api/admin/finance/cash-register/open", status_code=status.HTTP_201_CREATED)
async def open_cash_register(
    payload: OpenCashRegisterIn,
    db: AsyncSession = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    existing = (
        await db.execute(
            select(CaixaDiario).where(
                CaixaDiario.loja_codigo == payload.loja_codigo,
                CaixaDiario.status == "ABERTO",
            )
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ja existe um caixa aberto para esta loja. Feche-o antes de abrir um novo.",
        )

    caixa = CaixaDiario(
        loja_codigo=payload.loja_codigo,
        status="ABERTO",
        aberto_por=admin.name or admin.email,
        aberto_em=datetime.now(SAO_PAULO_TZ),
        saldo_inicial=Decimal(str(round(payload.saldo_inicial, 2))),
        observacoes=(payload.observacoes or "").strip() or None,
    )
    db.add(caixa)
    await db.commit()
    refreshed = (
        await db.execute(
            select(CaixaDiario)
            .options(selectinload(CaixaDiario.movimentacoes))
            .where(CaixaDiario.id == caixa.id)
            .execution_options(populate_existing=True)
        )
    ).scalar_one()
    live_totals = await _compute_turn_totals(db, refreshed, datetime.now(SAO_PAULO_TZ))
    loja_label = "Stig Vape" if payload.loja_codigo == "stig" else "Vaiper Shop"
    operador = getattr(admin, "nome", None) or getattr(admin, "name", None) or admin.email
    saldo_fmt = f"R$ {float(caixa.saldo_inicial or 0):.2f}".replace(".", ",")
    schedule_push_notification(
        event_type="cash_register",
        title=f"Caixa Aberto — {loja_label}",
        body=f"Operador: {operador} • Saldo inicial: {saldo_fmt}",
        url="/admin/financeiro",
        tag=f"vaiper-cash-open-{payload.loja_codigo}",
    )
    return {"is_open": True, "caixa": _serialize_caixa(refreshed, live_totals)}


@router.post("/api/admin/finance/cash-register/movement", status_code=status.HTTP_201_CREATED)
async def add_cash_movement(
    payload: CashMovementIn,
    db: AsyncSession = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    caixa = (
        await db.execute(
            select(CaixaDiario)
            .options(selectinload(CaixaDiario.movimentacoes))
            .where(CaixaDiario.loja_codigo == payload.loja_codigo, CaixaDiario.status == "ABERTO")
            .execution_options(populate_existing=True)
            .limit(1)
        )
    ).scalar_one_or_none()
    if caixa is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nenhum caixa aberto. Abra o caixa antes de registrar sangria ou suprimento.",
        )

    mov = MovimentacaoCaixa(
        caixa_id=caixa.id,
        tipo=payload.tipo,
        valor=Decimal(str(round(payload.valor, 2))),
        motivo=payload.motivo.strip(),
        criado_por=admin.name or admin.email,
    )
    db.add(mov)
    await db.commit()

    refreshed = (
        await db.execute(
            select(CaixaDiario)
            .options(selectinload(CaixaDiario.movimentacoes))
            .where(CaixaDiario.id == caixa.id)
            .execution_options(populate_existing=True)
        )
    ).scalar_one()
    live_totals = await _compute_turn_totals(db, refreshed, datetime.now(SAO_PAULO_TZ))
    loja_label = "Stig Vape" if payload.loja_codigo == "stig" else "Vaiper Shop"
    operador = getattr(admin, "nome", None) or getattr(admin, "name", None) or admin.email
    saldo_fmt = f"R$ {float(caixa.saldo_inicial or 0):.2f}".replace(".", ",")
    schedule_push_notification(
        event_type="cash_register",
        title=f"Caixa Aberto — {loja_label}",
        body=f"Operador: {operador} • Saldo inicial: {saldo_fmt}",
        url="/admin/financeiro",
        tag=f"vaiper-cash-open-{payload.loja_codigo}",
    )
    return {"is_open": True, "caixa": _serialize_caixa(refreshed, live_totals)}


@router.post("/api/admin/finance/cash-register/close")
async def close_cash_register(
    payload: CloseCashRegisterIn,
    db: AsyncSession = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    caixa = (
        await db.execute(
            select(CaixaDiario)
            .options(selectinload(CaixaDiario.movimentacoes))
            .where(CaixaDiario.loja_codigo == payload.loja_codigo, CaixaDiario.status == "ABERTO")
            .execution_options(populate_existing=True)
            .limit(1)
        )
    ).scalar_one_or_none()
    if caixa is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nao ha caixa aberto para fechar.")

    now_sp = datetime.now(SAO_PAULO_TZ)
    totals = await _compute_turn_totals(db, caixa, now_sp)

    caixa.status = "FECHADO"
    caixa.fechado_por = admin.name or admin.email
    caixa.fechado_em = now_sp
    caixa.pedidos_validos = int(totals["pedidos_validos"])
    caixa.total_vendas_sistema = Decimal(str(round(totals["total_vendas_sistema"], 2)))
    caixa.total_pix_sistema = Decimal(str(round(totals["total_pix_sistema"], 2)))
    caixa.total_credito_sistema = Decimal(str(round(totals["total_credito_sistema"], 2)))
    caixa.total_debito_sistema = Decimal(str(round(totals["total_debito_sistema"], 2)))
    caixa.total_dinheiro_sistema = Decimal(str(round(totals["total_dinheiro_sistema"], 2)))
    caixa.total_taxas_entrega = Decimal(str(round(totals["total_taxas_entrega"], 2)))
    caixa.total_suprimentos = Decimal(str(round(totals["total_suprimentos"], 2)))
    caixa.total_sangrias = Decimal(str(round(totals["total_sangrias"], 2)))

    inf_din = Decimal(str(round(payload.valor_informado_dinheiro, 2)))
    inf_pix = (
        Decimal(str(round(payload.valor_informado_pix, 2)))
        if payload.valor_informado_pix is not None
        else caixa.total_pix_sistema
    )
    inf_car = (
        Decimal(str(round(payload.valor_informado_cartao, 2)))
        if payload.valor_informado_cartao is not None
        else (caixa.total_credito_sistema + caixa.total_debito_sistema)
    )
    caixa.valor_informado_dinheiro = inf_din
    caixa.valor_informado_pix = inf_pix
    caixa.valor_informado_cartao = inf_car

    esperado_total = (
        Decimal(str(round(totals["dinheiro_esperado_gaveta"], 2)))
        + caixa.total_pix_sistema
        + caixa.total_credito_sistema
        + caixa.total_debito_sistema
    )
    informado_total = inf_din + inf_pix + inf_car
    caixa.diferenca_quebra = informado_total - esperado_total
    if payload.observacoes:
        caixa.observacoes = payload.observacoes.strip()

    await db.commit()
    await db.refresh(caixa)
    loja_label = "Stig Vape" if payload.loja_codigo == "stig" else "Vaiper Shop"
    vendas_fmt = f"R$ {float(caixa.total_vendas_sistema or 0):.2f}".replace(".", ",")
    quebra_fmt = f"R$ {float(caixa.diferenca_quebra or 0):.2f}".replace(".", ",")
    schedule_push_notification(
        event_type="cash_register",
        title=f"Caixa Fechado — {loja_label}",
        body=f"Vendas: {vendas_fmt} • Pedidos: {caixa.pedidos_validos} • Diferença: {quebra_fmt}",
        url="/admin/financeiro",
        tag=f"vaiper-cash-close-{payload.loja_codigo}",
    )
    return {"closed": True, "caixa": _serialize_caixa(caixa)}


@router.get("/api/admin/finance/cash-register/history")
async def list_cash_register_history(
    loja_codigo: str = Query(default="vaiper"),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[dict[str, Any]]:
    stmt = (
        select(CaixaDiario)
        .options(selectinload(CaixaDiario.movimentacoes))
        .where(CaixaDiario.status == "FECHADO")
        .order_by(CaixaDiario.fechado_em.desc())
        .limit(60)
    )
    if loja_codigo != "all":
        stmt = stmt.where(CaixaDiario.loja_codigo == loja_codigo)
    if start_date or end_date:
        dt_start, dt_end, _, _ = _parse_date_range(start_date, end_date, default_days=30)
        stmt = stmt.where(CaixaDiario.fechado_em >= dt_start, CaixaDiario.fechado_em <= dt_end)

    rows = (await db.execute(stmt)).scalars().all()
    return [_serialize_caixa(row) for row in rows]


@router.get("/api/admin/finance/motoboys-payout")
async def get_motoboys_payout(
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    loja_codigo: str = Query(default="vaiper"),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    dt_start, dt_end, d_start, d_end = _parse_date_range(start_date, end_date, default_days=7)
    stmt = (
        select(Pedido)
        .options(selectinload(Pedido.motoboy))
        .where(
            Pedido.created_at >= dt_start,
            Pedido.created_at <= dt_end,
            Pedido.status != "CANCELADO",
        )
    )
    if loja_codigo != "all":
        stmt = stmt.where(Pedido.loja_codigo == loja_codigo)

    pedidos = (await db.execute(stmt)).scalars().all()
    payout_map: dict[str, dict[str, Any]] = {}
    unassigned_count = 0
    unassigned_fees = Decimal("0.00")

    for p in pedidos:
        fee = Decimal(p.taxa_entrega or 0)
        if p.motoboy_id is None or p.motoboy is None:
            unassigned_count += 1
            unassigned_fees += fee
            continue
        mid = str(p.motoboy_id)
        if mid not in payout_map:
            payout_map[mid] = {
                "motoboy_id": mid,
                "nome": p.motoboy.nome,
                "telefone": p.motoboy.telefone,
                "entregas": 0,
                "total_taxas": 0.0,
                "valor_pedidos": 0.0,
            }
        payout_map[mid]["entregas"] += 1
        payout_map[mid]["total_taxas"] = round(payout_map[mid]["total_taxas"] + float(fee), 2)
        payout_map[mid]["valor_pedidos"] = round(payout_map[mid]["valor_pedidos"] + float(p.total or 0), 2)

    motoboys_list = sorted(payout_map.values(), key=lambda x: x["total_taxas"], reverse=True)
    return {
        "start_date": d_start.isoformat(),
        "end_date": d_end.isoformat(),
        "total_repasse": round(sum(m["total_taxas"] for m in motoboys_list), 2),
        "total_entregas_vinculadas": sum(m["entregas"] for m in motoboys_list),
        "sem_motoboy_qtd": unassigned_count,
        "sem_motoboy_taxas": float(unassigned_fees),
        "motoboys": motoboys_list,
    }


@router.get("/api/admin/finance/expenses")
async def list_expenses(
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    loja_codigo: str = Query(default="vaiper"),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> list[dict[str, Any]]:
    _, _, d_start, d_end = _parse_date_range(start_date, end_date, default_days=30)
    stmt = (
        select(DespesaFinanceira)
        .where(
            DespesaFinanceira.data_referencia >= d_start,
            DespesaFinanceira.data_referencia <= d_end,
        )
        .order_by(DespesaFinanceira.data_referencia.desc(), DespesaFinanceira.created_at.desc())
    )
    if loja_codigo != "all":
        stmt = stmt.where(DespesaFinanceira.loja_codigo == loja_codigo)
    rows = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": str(r.id),
            "loja_codigo": r.loja_codigo,
            "categoria": r.categoria,
            "descricao": r.descricao,
            "valor": float(r.valor or 0),
            "data_referencia": r.data_referencia.isoformat(),
            "forma_pagamento": r.forma_pagamento,
            "criado_por": r.criado_por,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/api/admin/finance/expenses", status_code=status.HTTP_201_CREATED)
async def create_expense(
    payload: ExpenseCreateIn,
    db: AsyncSession = Depends(get_db),
    admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    row = DespesaFinanceira(
        loja_codigo=payload.loja_codigo,
        categoria=payload.categoria,
        descricao=payload.descricao.strip(),
        valor=Decimal(str(round(payload.valor, 2))),
        data_referencia=payload.data_referencia,
        forma_pagamento=payload.forma_pagamento,
        criado_por=admin.name or admin.email,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return {
        "id": str(row.id),
        "loja_codigo": row.loja_codigo,
        "categoria": row.categoria,
        "descricao": row.descricao,
        "valor": float(row.valor or 0),
        "data_referencia": row.data_referencia.isoformat(),
        "forma_pagamento": row.forma_pagamento,
        "criado_por": row.criado_por,
    }


@router.delete("/api/admin/finance/expenses/{expense_id}")
async def delete_expense(
    expense_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, bool]:
    row = (await db.execute(select(DespesaFinanceira).where(DespesaFinanceira.id == expense_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Despesa nao encontrada.")
    await db.delete(row)
    await db.commit()
    return {"success": True}


@router.get("/api/admin/finance/dre")
async def get_finance_dre(
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    loja_codigo: str = Query(default="vaiper"),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> dict[str, Any]:
    dt_start, dt_end, d_start, d_end = _parse_date_range(start_date, end_date, default_days=30)

    p_stmt = select(Pedido).where(Pedido.created_at >= dt_start, Pedido.created_at <= dt_end)
    if loja_codigo != "all":
        p_stmt = p_stmt.where(Pedido.loja_codigo == loja_codigo)
    pedidos = (await db.execute(p_stmt)).scalars().all()

    fat_bruto = Decimal("0.00")
    descontos = Decimal("0.00")
    repasse_frete = Decimal("0.00")
    total_pedidos = 0
    payment_mix = {"PIX": 0.0, "CREDITO": 0.0, "DEBITO": 0.0, "DINHEIRO": 0.0, "OUTROS": 0.0}

    for p in pedidos:
        if p.status == "CANCELADO":
            continue
        val = Decimal(p.total or 0)
        fat_bruto += val
        descontos += Decimal(p.desconto or 0)
        repasse_frete += Decimal(p.taxa_entrega or 0)
        total_pedidos += 1
        pm = _norm_payment(p.metodo_pagamento)
        payment_mix[pm] = round(payment_mix[pm] + float(val), 2)

    e_stmt = select(DespesaFinanceira).where(
        DespesaFinanceira.data_referencia >= d_start,
        DespesaFinanceira.data_referencia <= d_end,
    )
    if loja_codigo != "all":
        e_stmt = e_stmt.where(DespesaFinanceira.loja_codigo == loja_codigo)
    despesas = (await db.execute(e_stmt)).scalars().all()

    despesas_total = Decimal("0.00")
    by_cat: dict[str, float] = {}
    for d in despesas:
        v = Decimal(d.valor or 0)
        despesas_total += v
        by_cat[d.categoria] = round(by_cat.get(d.categoria, 0.0) + float(v), 2)

    receita_produtos = fat_bruto - repasse_frete
    saldo_liquido = receita_produtos - despesas_total

    return {
        "start_date": d_start.isoformat(),
        "end_date": d_end.isoformat(),
        "loja_codigo": loja_codigo,
        "total_pedidos": total_pedidos,
        "ticket_medio": round(float(fat_bruto / total_pedidos), 2) if total_pedidos > 0 else 0.0,
        "faturamento_bruto": float(fat_bruto),
        "receita_produtos": float(receita_produtos),
        "repasse_entregas": float(repasse_frete),
        "descontos_cupons": float(descontos),
        "despesas_total": float(despesas_total),
        "saldo_liquido": float(saldo_liquido),
        "despesas_por_categoria": [
            {"categoria": k, "valor": v} for k, v in sorted(by_cat.items(), key=lambda x: x[1], reverse=True)
        ],
        "mix_pagamentos": [
            {"metodo": k, "valor": v} for k, v in payment_mix.items() if v > 0
        ],
    }


@router.get("/api/admin/finance/export-csv")
async def export_finance_csv(
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    loja_codigo: str = Query(default="vaiper"),
    db: AsyncSession = Depends(get_db),
    _admin: AdminUser = Depends(get_current_admin),
) -> StreamingResponse:
    dt_start, dt_end, d_start, d_end = _parse_date_range(start_date, end_date, default_days=30)
    p_stmt = select(Pedido).where(Pedido.created_at >= dt_start, Pedido.created_at <= dt_end).order_by(Pedido.created_at.desc())
    if loja_codigo != "all":
        p_stmt = p_stmt.where(Pedido.loja_codigo == loja_codigo)
    pedidos = (await db.execute(p_stmt)).scalars().all()

    e_stmt = select(DespesaFinanceira).where(
        DespesaFinanceira.data_referencia >= d_start,
        DespesaFinanceira.data_referencia <= d_end,
    ).order_by(DespesaFinanceira.data_referencia.desc())
    if loja_codigo != "all":
        e_stmt = e_stmt.where(DespesaFinanceira.loja_codigo == loja_codigo)
    despesas = (await db.execute(e_stmt)).scalars().all()

    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";")
    writer.writerow(["TIPO", "DATA", "REFERENCIA", "CATEGORIA_OU_PAGAMENTO", "STATUS", "VALOR_BRUTO", "FRETE", "LIQUIDO"])
    for p in pedidos:
        dt_str = p.created_at.astimezone(SAO_PAULO_TZ).strftime("%d/%m/%Y %H:%M") if p.created_at else ""
        val = float(p.total or 0)
        frete = float(p.taxa_entrega or 0)
        writer.writerow(["VENDA", dt_str, f"Pedido #{p.codigo_pedido} - {p.cliente_nome}", p.metodo_pagamento or "", p.status or "", f"{val:.2f}", f"{frete:.2f}", f"{max(0.0, val - frete):.2f}"])
    for d in despesas:
        writer.writerow(["DESPESA", d.data_referencia.strftime("%d/%m/%Y"), d.descricao, d.categoria, d.forma_pagamento, f"-{float(d.valor or 0):.2f}", "0.00", f"-{float(d.valor or 0):.2f}"])

    filename = f"financeiro_{loja_codigo}_{d_start.isoformat()}_{d_end.isoformat()}.csv"
    return StreamingResponse(
        iter(["\ufeff" + buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
