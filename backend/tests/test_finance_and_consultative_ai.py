from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
import json
import uuid
from zoneinfo import ZoneInfo
import pytest
from sqlalchemy import delete, select
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.models import AdminUser, CaixaDiario, DespesaFinanceira, MovimentacaoCaixa, Pedido, WhatsAppInstance, WhatsAppSession
from src.modules.ai.tools import AgentToolContext, build_agent_tools
from src.modules.finance.router import (
    CashMovementIn,
    CloseCashRegisterIn,
    ExpenseCreateIn,
    OpenCashRegisterIn,
    add_cash_movement,
    close_cash_register,
    create_expense,
    get_current_cash_register,
    get_finance_dre,
    open_cash_register,
)

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


@pytest.mark.asyncio
async def test_consultative_whatsapp_agent_has_no_order_creation_and_returns_direct_product_url():
    """Garante que o agente WhatsApp nao cria pedidos diretos e retorna o link oficial do produto no site."""
    test_phone = "5521998830001"
    try:
        async with AsyncSessionLocal() as db:
            inst = (await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))).scalar_one()
            sess = WhatsAppSession(
                instance_id=inst.id,
                customer_phone=test_phone,
                customer_name="Cliente Consultivo",
                messages_history=[],
            )
            db.add(sess)
            await db.flush()

            ctx = AgentToolContext(db=db, instance=inst, session=sess, customer_phone=test_phone, settings=get_settings())
            tools = {t.name: t for t in build_agent_tools(ctx)}

            # Nao expoe criacao de pedido pelo WhatsApp
            assert "create_confirmed_order" not in tools
            assert "calculate_order_preview" not in tools
            assert "get_product_details_and_flavors" in tools
            assert "check_delivery_fee" in tools
            assert "search_product_specs_web" in tools

            # Detalhe do produto retorna link direto do site
            det = json.loads(await tools["get_product_details_and_flavors"].ainvoke({"product_id": "IGNITE V155"}))
            assert det["found"] is True
            assert det["checkout_url"].startswith("https://vaipershoprio.com.br/produto/")
    finally:
        async with AsyncSessionLocal() as db:
            await db.execute(delete(WhatsAppSession).where(WhatsAppSession.customer_phone == test_phone))
            await db.commit()


@pytest.mark.asyncio
async def test_finance_cash_register_lifecycle_and_dre():
    """Valida ciclo completo do caixa antifraude (abrir -> sangria -> suprimento -> fechar com quebra/sobra) e DRE."""
    created_caixa_id: uuid.UUID | None = None
    created_expense_id: uuid.UUID | None = None
    fake_admin = AdminUser(id=uuid.uuid4(), name="Jonathan Admin", email="admin@vaipershoprio.com.br", password_hash="x")

    try:
        async with AsyncSessionLocal() as db:
            # Limpa eventual caixa aberto na loja stig de teste
            await db.execute(delete(CaixaDiario).where(CaixaDiario.loja_codigo == "stig", CaixaDiario.status == "ABERTO"))
            await db.commit()

            # 1. Abre caixa com R$ 100,00 de troco
            opened = await open_cash_register(
                OpenCashRegisterIn(loja_codigo="stig", saldo_inicial=100.0),
                db=db,
                admin=fake_admin,
            )
            assert opened["is_open"] is True
            created_caixa_id = uuid.UUID(opened["caixa"]["id"])
            assert opened["caixa"]["dinheiro_esperado_gaveta"] == 100.0

            # 2. Registra Suprimento (+50) e Sangria (-30) -> esperado na gaveta = 120.00
            await add_cash_movement(
                CashMovementIn(loja_codigo="stig", tipo="SUPRIMENTO", valor=50.0, motivo="Troco extra"),
                db=db,
                admin=fake_admin,
            )
            after_mov = await add_cash_movement(
                CashMovementIn(loja_codigo="stig", tipo="SANGRIA", valor=30.0, motivo="Pagamento motoboy"),
                db=db,
                admin=fake_admin,
            )
            assert after_mov["caixa"]["dinheiro_esperado_gaveta"] == 120.0

            # 3. Fecha caixa informando R$ 115,00 (falta de -5.00 detectada automaticamente!)
            closed = await close_cash_register(
                CloseCashRegisterIn(
                    loja_codigo="stig",
                    valor_informado_dinheiro=115.0,
                    valor_informado_pix=0.0,
                    valor_informado_cartao=0.0,
                    observacoes="Teste fechamento",
                ),
                db=db,
                admin=fake_admin,
            )
            assert closed["closed"] is True
            assert closed["caixa"]["diferenca_quebra"] == -5.0

            # 4. Lanca despesa e confere DRE
            today_iso = date.today()
            exp = await create_expense(
                ExpenseCreateIn(
                    loja_codigo="stig",
                    categoria="FORNECEDOR",
                    descricao="Reposicao teste",
                    valor=80.0,
                    data_referencia=today_iso,
                    forma_pagamento="PIX",
                ),
                db=db,
                admin=fake_admin,
            )
            created_expense_id = uuid.UUID(exp["id"])

            dre = await get_finance_dre(
                start_date=today_iso.isoformat(),
                end_date=today_iso.isoformat(),
                loja_codigo="stig",
                db=db,
                _admin=fake_admin,
            )
            assert dre["despesas_total"] >= 80.0
            assert "saldo_liquido" in dre

            cur = await get_current_cash_register(loja_codigo="stig", db=db, _admin=fake_admin)
            assert cur["is_open"] is False
    finally:
        async with AsyncSessionLocal() as db:
            if created_caixa_id:
                await db.execute(delete(MovimentacaoCaixa).where(MovimentacaoCaixa.caixa_id == created_caixa_id))
                await db.execute(delete(CaixaDiario).where(CaixaDiario.id == created_caixa_id))
            if created_expense_id:
                await db.execute(delete(DespesaFinanceira).where(DespesaFinanceira.id == created_expense_id))
            await db.commit()
