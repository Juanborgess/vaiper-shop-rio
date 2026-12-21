from datetime import datetime, timedelta, timezone
from decimal import Decimal
import uuid
import httpx
import pytest
from sqlalchemy import delete, select
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.main import create_app
from src.models import (
    CarrinhoAbandonado,
    CashbackCarteira,
    CashbackMovimentacao,
    ConfiguracaoLoja,
    Cupom,
    Pedido,
    Produto,
    RegraPromocional,
    TaxaFrete,
)


async def _admin_headers(client: httpx.AsyncClient) -> dict[str, str]:
    settings = get_settings()
    resp = await client.post(
        "/api/auth/login",
        json={"email": settings.ADMIN_SEED_EMAIL, "password": settings.ADMIN_SEED_PASSWORD},
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.mark.asyncio
async def test_coupons_types_first_purchase_and_usage_limit():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    created_orders: list[uuid.UUID] = []
    created_coupons: list[uuid.UUID] = []
    phone_a = f"2199911{uuid.uuid4().hex[:4]}"
    phone_b = f"2199912{uuid.uuid4().hex[:4]}"
    suffix = uuid.uuid4().hex[:6].upper()
    code_fixed = f"BEMVINDO{suffix}"
    code_ship = f"FRETE{suffix}"

    try:
        async with AsyncSessionLocal() as db:
            prod = (
                await db.execute(select(Produto).where(Produto.ativo.is_(True)).order_by(Produto.valor.desc()))
            ).scalars().all()
            target_prod = next((p for p in prod if not p.variacoes and float(p.valor_promocional or p.valor) >= 80), prod[0])
            frete = (await db.execute(select(TaxaFrete).limit(1))).scalar_one()

        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            headers = await _admin_headers(client)

            # 1) Cupom VALOR_FIXO + somente_primeira_compra + valor_minimo
            c1 = await client.post(
                "/api/admin/coupons",
                headers=headers,
                json={
                    "codigo": code_fixed,
                    "tipo_desconto": "VALOR_FIXO",
                    "valor_desconto": 25.0,
                    "valor_minimo_pedido": 50.0,
                    "somente_primeira_compra": True,
                    "ativo": True,
                },
            )
            assert c1.status_code == 201, c1.text
            created_coupons.append(uuid.UUID(c1.json()["id"]))

            # 2) Cupom FRETE_GRATIS com limite_usos = 1
            c2 = await client.post(
                "/api/admin/coupons",
                headers=headers,
                json={
                    "codigo": code_ship,
                    "tipo_desconto": "FRETE_GRATIS",
                    "limite_usos": 1,
                    "ativo": True,
                },
            )
            assert c2.status_code == 201, c2.text
            created_coupons.append(uuid.UUID(c2.json()["id"]))

            # Monta selecao obrigatoria se houver variacoes
            req_vars = []
            for grp in target_prod.variacoes or []:
                active_opts = [o for o in (grp.get("opcoes") or []) if o.get("ativo", True)]
                if (grp.get("obrigatorio") or int(grp.get("min") or 0) > 0) and active_opts:
                    req_vars.append({"grupo_nome": grp["titulo"], "opcoes": [{"id": active_opts[0]["id"], "quantidade": 1}]})

            o1 = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Teste Primeira Compra",
                    "cliente_telefone": phone_a,
                    "bairro": frete.bairro,
                    "endereco_completo": "Rua Teste 100",
                    "metodo_pagamento": "PIX",
                    "cupom_aplicado": code_fixed,
                    "itens": [{"produto_id": str(target_prod.id), "quantidade": 2, "variacoes": req_vars}],
                },
            )
            assert o1.status_code == 201, o1.text
            o1_data = o1.json()
            created_orders.append(uuid.UUID(o1_data["id"]))
            assert o1_data["desconto"] >= 25.0

            # Pedido 2 do MESMO telefone com cupom 1a compra deve falhar
            o2_fail = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Teste Segunda Compra",
                    "cliente_telefone": phone_a,
                    "bairro": frete.bairro,
                    "endereco_completo": "Rua Teste 100",
                    "metodo_pagamento": "PIX",
                    "cupom_aplicado": code_fixed,
                    "itens": [{"produto_id": str(target_prod.id), "quantidade": 2, "variacoes": req_vars}],
                },
            )
            assert o2_fail.status_code == 400
            assert "primeira compra" in o2_fail.json()["detail"].lower()

            # Pedido com FRETE_GRATIS zera taxa_entrega e consome limite_usos=1
            o3 = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Teste Frete Gratis",
                    "cliente_telefone": phone_b,
                    "bairro": frete.bairro,
                    "endereco_completo": "Rua Teste 200",
                    "metodo_pagamento": "PIX",
                    "cupom_aplicado": code_ship,
                    "itens": [{"produto_id": str(target_prod.id), "quantidade": 1, "variacoes": req_vars}],
                },
            )
            assert o3.status_code == 201, o3.text
            created_orders.append(uuid.UUID(o3.json()["id"]))
            assert o3.json()["taxa_entrega"] == 0.0

            # Segundo uso de cupom com limite_usos=1 falha
            o4_fail = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Teste Limite",
                    "cliente_telefone": "21999110003",
                    "bairro": frete.bairro,
                    "endereco_completo": "Rua Teste 300",
                    "metodo_pagamento": "PIX",
                    "cupom_aplicado": code_ship,
                    "itens": [{"produto_id": str(target_prod.id), "quantidade": 1, "variacoes": req_vars}],
                },
            )
            assert o4_fail.status_code == 400
            assert "limite" in o4_fail.json()["detail"].lower()
    finally:
        async with AsyncSessionLocal() as db:
            if created_orders:
                await db.execute(delete(Pedido).where(Pedido.id.in_(created_orders)))
            if created_coupons:
                await db.execute(delete(Cupom).where(Cupom.id.in_(created_coupons)))
            await db.commit()


@pytest.mark.asyncio
async def test_promo_rules_flash_free_ship_and_anti_double_discount():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    created_rules: list[uuid.UUID] = []
    created_coupons: list[uuid.UUID] = []
    created_orders: list[uuid.UUID] = []
    orig_cfg: dict | None = None

    try:
        async with AsyncSessionLocal() as db:
            cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one()
            orig_cfg = {
                "frete_gratis_ativo": cfg.frete_gratis_ativo,
                "frete_gratis_minimo": cfg.frete_gratis_minimo,
            }
            cfg.frete_gratis_ativo = True
            cfg.frete_gratis_minimo = Decimal("100.00")
            await db.commit()

            products = (
                await db.execute(select(Produto).where(Produto.ativo.is_(True)).order_by(Produto.valor.desc()))
            ).scalars().all()
            prod = next((p for p in products if not p.variacoes), products[0])
            frete = (await db.execute(select(TaxaFrete).where(TaxaFrete.valor > 0).limit(1))).scalar_one()

        req_vars = []
        for grp in prod.variacoes or []:
            active_opts = [o for o in (grp.get("opcoes") or []) if o.get("ativo", True)]
            if (grp.get("obrigatorio") or int(grp.get("min") or 0) > 0) and active_opts:
                req_vars.append({"grupo_nome": grp["titulo"], "opcoes": [{"id": active_opts[0]["id"], "quantidade": 1}]})

        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            headers = await _admin_headers(client)

            # Regra Relampago 20% ativa agora para o produto alvo
            now = datetime.now(timezone.utc)
            r1 = await client.post(
                "/api/admin/marketing/rules",
                headers=headers,
                json={
                    "titulo": "Relampago 20% Test",
                    "tipo": "RELAMPAGO",
                    "desconto_percentual": 20.0,
                    "produtos_ids": [str(prod.id)],
                    "inicio_em": (now - timedelta(hours=1)).isoformat(),
                    "fim_em": (now + timedelta(hours=2)).isoformat(),
                    "acumular_com_cupom": False,
                    "ativo": True,
                },
            )
            assert r1.status_code == 201, r1.text
            created_rules.append(uuid.UUID(r1.json()["id"]))

            # Cupom 10% (menor que 20% -> regra ganha sem acumular 30%)
            c1 = await client.post(
                "/api/admin/coupons",
                headers=headers,
                json={"codigo": "MENOR10TEST", "tipo_desconto": "PERCENTUAL", "porcentagem_desconto": 10, "ativo": True},
            )
            assert c1.status_code == 201
            created_coupons.append(uuid.UUID(c1.json()["id"]))

            prev = await client.post(
                "/api/cart/preview",
                json={
                    "bairro": frete.bairro,
                    "cupom_aplicado": "MENOR10TEST",
                    "itens": [{"produto_id": str(prod.id), "quantidade": 2, "variacoes": req_vars}],
                },
            )
            assert prev.status_code == 200, prev.text
            pdata = prev.json()
            assert pdata["regra_promo_titulo"] == "Relampago 20% Test"
            assert pdata["desconto_regra"] > 0
            assert pdata["desconto_cupom"] == 0.0
            assert pdata["taxa_entrega_final"] == 0.0  # frete gratis >= 100
    finally:
        async with AsyncSessionLocal() as db:
            if orig_cfg is not None:
                cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one()
                cfg.frete_gratis_ativo = orig_cfg["frete_gratis_ativo"]
                cfg.frete_gratis_minimo = orig_cfg["frete_gratis_minimo"]
            if created_orders:
                await db.execute(delete(Pedido).where(Pedido.id.in_(created_orders)))
            if created_rules:
                await db.execute(delete(RegraPromocional).where(RegraPromocional.id.in_(created_rules)))
            if created_coupons:
                await db.execute(delete(Cupom).where(Cupom.id.in_(created_coupons)))
            await db.commit()


@pytest.mark.asyncio
async def test_cashback_credit_on_delivered_use_and_cancel_reversal():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    phone = "21998887766"
    created_orders: list[uuid.UUID] = []
    orig_cfg: dict | None = None

    try:
        async with AsyncSessionLocal() as db:
            cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one()
            orig_cfg = {
                "cashback_ativo": cfg.cashback_ativo,
                "cashback_percentual": cfg.cashback_percentual,
                "cashback_validade_dias": cfg.cashback_validade_dias,
                "cashback_minimo_pedido": cfg.cashback_minimo_pedido,
            }
            cfg.cashback_ativo = True
            cfg.cashback_percentual = Decimal("10.00")
            cfg.cashback_validade_dias = 20
            cfg.cashback_minimo_pedido = Decimal("0.00")
            await db.commit()

            products = (
                await db.execute(select(Produto).where(Produto.ativo.is_(True)).order_by(Produto.valor.desc()))
            ).scalars().all()
            prod = next((p for p in products if not p.variacoes), products[0])
            frete = (await db.execute(select(TaxaFrete).limit(1))).scalar_one()

        req_vars = []
        for grp in prod.variacoes or []:
            active_opts = [o for o in (grp.get("opcoes") or []) if o.get("ativo", True)]
            if (grp.get("obrigatorio") or int(grp.get("min") or 0) > 0) and active_opts:
                req_vars.append({"grupo_nome": grp["titulo"], "opcoes": [{"id": active_opts[0]["id"], "quantidade": 1}]})

        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            headers = await _admin_headers(client)

            # Pedido 1 criado (RECEBIDO) -> cashback ainda NAO entra na carteira
            o1 = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Cliente Cashback",
                    "cliente_telefone": phone,
                    "bairro": frete.bairro,
                    "endereco_completo": "Rua CB 10",
                    "metodo_pagamento": "PIX",
                    "itens": [{"produto_id": str(prod.id), "quantidade": 1, "variacoes": req_vars}],
                },
            )
            assert o1.status_code == 201
            o1_id = o1.json()["id"]
            created_orders.append(uuid.UUID(o1_id))
            expected_credit = o1.json()["cashback_gerado"]
            assert expected_credit > 0

            bal_before = await client.get(f"/api/cashback/balance?phone={phone}")
            assert bal_before.json()["saldo_disponivel"] == 0.0

            # Marca como ENTREGUE -> credita cashback
            st1 = await client.patch(
                f"/api/admin/orders/{o1_id}/status",
                headers=headers,
                json={"status": "ENTREGUE"},
            )
            assert st1.status_code == 200

            bal_after = await client.get(f"/api/cashback/balance?phone={phone}")
            assert bal_after.json()["saldo_disponivel"] == pytest.approx(expected_credit, abs=0.02)

            # Pedido 2 resgata cashback
            o2 = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Cliente Cashback",
                    "cliente_telefone": phone,
                    "bairro": frete.bairro,
                    "endereco_completo": "Rua CB 10",
                    "metodo_pagamento": "PIX",
                    "cashback_aplicado": expected_credit,
                    "itens": [{"produto_id": str(prod.id), "quantidade": 1, "variacoes": req_vars}],
                },
            )
            assert o2.status_code == 201
            o2_id = o2.json()["id"]
            created_orders.append(uuid.UUID(o2_id))
            assert o2.json()["cashback_usado"] == pytest.approx(expected_credit, abs=0.02)

            bal_empty = await client.get(f"/api/cashback/balance?phone={phone}")
            assert bal_empty.json()["saldo_disponivel"] == 0.0

            # Cancela Pedido 2 -> estorna saldo de volta
            st2 = await client.patch(
                f"/api/admin/orders/{o2_id}/status",
                headers=headers,
                json={"status": "CANCELADO"},
            )
            assert st2.status_code == 200

            bal_refund = await client.get(f"/api/cashback/balance?phone={phone}")
            assert bal_refund.json()["saldo_disponivel"] == pytest.approx(expected_credit, abs=0.02)
    finally:
        async with AsyncSessionLocal() as db:
            if orig_cfg is not None:
                cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one()
                cfg.cashback_ativo = orig_cfg["cashback_ativo"]
                cfg.cashback_percentual = orig_cfg["cashback_percentual"]
                cfg.cashback_validade_dias = orig_cfg["cashback_validade_dias"]
                cfg.cashback_minimo_pedido = orig_cfg["cashback_minimo_pedido"]
            await db.execute(delete(CashbackMovimentacao).where(CashbackMovimentacao.telefone == phone))
            await db.execute(delete(CashbackCarteira).where(CashbackCarteira.telefone == phone))
            if created_orders:
                await db.execute(delete(Pedido).where(Pedido.id.in_(created_orders)))
            await db.commit()


@pytest.mark.asyncio
async def test_combo_builder_and_crm_assisted_recovery():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    created_combo: uuid.UUID | None = None
    created_order: uuid.UUID | None = None
    phone = "21997776655"

    try:
        async with AsyncSessionLocal() as db:
            prods = (
                await db.execute(select(Produto).where(Produto.ativo.is_(True)).limit(2))
            ).scalars().all()
            assert len(prods) >= 2
            frete = (await db.execute(select(TaxaFrete).limit(1))).scalar_one()

        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            headers = await _admin_headers(client)

            # 1) Cria combo rapido com 2 produtos reais
            combo_resp = await client.post(
                "/api/admin/marketing/combos",
                headers=headers,
                json={
                    "nome": "Combo Duplo Teste",
                    "categoria": prods[0].categoria,
                    "preco_combo": 199.90,
                    "itens": [
                        {"produto_id": str(prods[0].id), "quantidade": 1},
                        {"produto_id": str(prods[1].id), "quantidade": 1},
                    ],
                },
            )
            assert combo_resp.status_code == 201, combo_resp.text
            created_combo = uuid.UUID(combo_resp.json()["id"])

            # 2) Rastreia carrinho abandonado -> lista no CRM -> marca CHAMADO -> fecha pedido e auto-converte
            track = await client.post(
                "/api/cart/abandon-track",
                json={
                    "cliente_nome": "Lead Carrinho",
                    "cliente_telefone": phone,
                    "subtotal": 199.90,
                    "itens": [{"nome": "Combo Duplo Teste", "quantidade": 1}],
                },
            )
            assert track.status_code == 200
            ab_id = track.json()["id"]

            crm = await client.get("/api/admin/marketing/crm/segments", headers=headers)
            assert crm.status_code == 200
            assert any(item["id"] == ab_id for item in crm.json()["segments"]["abandonados"])

            mark = await client.patch(
                f"/api/admin/marketing/abandoned/{ab_id}/status",
                headers=headers,
                json={"status": "CHAMADO"},
            )
            assert mark.status_code == 200
            assert mark.json()["status"] == "CHAMADO"

            # Converte fechando pedido no combo criado (preenchendo selecoes se houver)
            combo_vars = []
            for grp in combo_resp.json().get("variacoes") or []:
                opts = grp.get("opcoes") or []
                if opts:
                    combo_vars.append({"grupo_nome": grp["titulo"], "opcoes": [{"id": opts[0]["id"], "quantidade": 1}]})

            order_resp = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Lead Carrinho",
                    "cliente_telefone": phone,
                    "bairro": frete.bairro,
                    "endereco_completo": "Rua CRM 50",
                    "metodo_pagamento": "PIX",
                    "itens": [{"produto_id": str(created_combo), "quantidade": 1, "variacoes": combo_vars}],
                },
            )
            assert order_resp.status_code == 201, order_resp.text
            created_order = uuid.UUID(order_resp.json()["id"])

            async with AsyncSessionLocal() as db:
                ab_row = (
                    await db.execute(select(CarrinhoAbandonado).where(CarrinhoAbandonado.id == uuid.UUID(ab_id)))
                ).scalar_one()
                assert ab_row.status == "CONVERTIDO"
    finally:
        async with AsyncSessionLocal() as db:
            await db.execute(delete(CarrinhoAbandonado).where(CarrinhoAbandonado.telefone == phone))
            if created_order:
                await db.execute(delete(Pedido).where(Pedido.id == created_order))
            if created_combo:
                await db.execute(delete(Produto).where(Produto.id == created_combo))
            await db.commit()
