from datetime import datetime, time
from decimal import Decimal
import json
import uuid
import httpx
import pytest
from sqlalchemy import select, text
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.main import create_app
from src.middlewares.rate_limit import limiter
from src.models import Categoria, ConfiguracaoLoja, Motoboy, Produto, TaxaFrete
from src.modules.orders.events import order_broker
from src.modules.store.service import SAO_PAULO_TZ, is_store_currently_open


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    limiter._storage.reset()
    yield
    limiter._storage.reset()


async def _get_admin_headers(client: httpx.AsyncClient) -> dict[str, str]:
    settings = get_settings()
    resp = await client.post(
        "/api/auth/login",
        json={"email": settings.ADMIN_SEED_EMAIL, "password": settings.ADMIN_SEED_PASSWORD},
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_store_open_hours_js_weekday_mapping():
    cfg = ConfiguracaoLoja(
        id=1,
        dias_funcionamento=[0, 1, 2, 3, 4, 5, 6],
        horario_abertura=time(11, 0),
        horario_fechamento=time(23, 0),
    )
    # 2026-12-06 is Sunday (JS day 0)
    sunday_open = datetime(2026, 12, 6, 15, 0, tzinfo=SAO_PAULO_TZ)
    sunday_closed = datetime(2026, 12, 6, 23, 30, tzinfo=SAO_PAULO_TZ)
    assert is_store_currently_open(cfg, sunday_open) is True
    assert is_store_currently_open(cfg, sunday_closed) is False

    # Exclude Sunday (0)
    cfg_no_sun = ConfiguracaoLoja(
        id=1,
        dias_funcionamento=[1, 2, 3, 4, 5, 6],
        horario_abertura=time(11, 0),
        horario_fechamento=time(23, 0),
    )
    assert is_store_currently_open(cfg_no_sun, sunday_open) is False


async def test_pentest_admin_routes_require_valid_jwt():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    protected_gets = [
        "/api/auth/me",
        "/api/admin/products",
        "/api/admin/categories",
        "/api/admin/orders",
        "/api/admin/analytics/summary",
        "/api/admin/motoboys",
        "/api/admin/coupons",
        "/api/admin/promos",
        "/api/admin/customers",
    ]

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        for path in protected_gets:
            resp = await client.get(path)
            assert resp.status_code == 401, f"Expected 401 on {path}, got {resp.status_code}"

            bad_resp = await client.get(path, headers={"Authorization": "Bearer forged.jwt.token"})
            assert bad_resp.status_code == 401, f"Expected 401 on tampered JWT for {path}"


async def test_pentest_login_brute_force_rate_limit():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        for _ in range(5):
            resp = await client.post(
                "/api/auth/login",
                json={"email": "admin@vaipershoprio.com.br", "password": "wrong_password"},
            )
            assert resp.status_code == 401

        blocked = await client.post(
            "/api/auth/login",
            json={"email": "admin@vaipershoprio.com.br", "password": "wrong_password"},
        )
        assert blocked.status_code == 429


async def test_public_storefront_endpoints_and_coupon_validation():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        prods = await client.get("/api/products")
        assert prods.status_code == 200
        assert len(prods.json()) >= 101

        cats = await client.get("/api/categories")
        assert cats.status_code == 200
        assert len(cats.json()) >= 22

        fretes = await client.get("/api/fretes")
        assert fretes.status_code == 200
        assert len(fretes.json()) == 66

        cfg = await client.get("/api/config")
        assert cfg.status_code == 200
        assert "is_store_open" in cfg.json()

        cupom_ok = await client.get("/api/coupons/validate?code=primeiracompra")
        assert cupom_ok.status_code == 200
        assert cupom_ok.json()["porcentagem_desconto"] == 10

        cupom_bad = await client.get("/api/coupons/validate?code=NAOEXISTE")
        assert cupom_bad.status_code == 404


async def test_pentest_price_tampering_and_order_lifecycle(monkeypatch):
    async with AsyncSessionLocal() as session:
        inactive_prod = (
            await session.execute(select(Produto).where(Produto.ativo.is_(False)).limit(1))
        ).scalar_one()
        active_with_vars = (
            await session.execute(
                select(Produto).where(
                    Produto.ativo.is_(True),
                    text("jsonb_array_length(variacoes) > 0"),
                ).limit(1)
            )
        ).scalar_one()
        cheap_active = (
            await session.execute(
                select(Produto).where(
                    Produto.ativo.is_(True),
                    Produto.valor < 25,
                    text("jsonb_array_length(variacoes) = 0"),
                ).limit(1)
            )
        ).scalar_one()
        frete_leblon = (
            await session.execute(select(TaxaFrete).where(TaxaFrete.bairro.ilike("Leblon")).limit(1))
        ).scalar_one()

    # Build valid selections for active_with_vars
    valid_selections = []
    for grp in active_with_vars.variacoes or []:
        active_opts = [o for o in (grp.get("opcoes") or []) if o.get("ativo", True)]
        if active_opts and (grp.get("obrigatorio") or int(grp.get("min") or 0) > 0):
            count_needed = max(1, int(grp.get("min") or 1))
            valid_selections.append(
                {
                    "grupo_nome": grp["titulo"],
                    "opcoes": [{"id": o["id"], "nome": o["nome"], "adicional": 9999} for o in active_opts[:count_needed]],
                }
            )

    app = create_app()
    transport = httpx.ASGITransport(app=app)
    created_order_id: str | None = None
    sse_queue = order_broker.subscribe()

    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            headers = await _get_admin_headers(client)

            # 1. Inactive product rejected
            r_inactive = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Teste Hacker",
                    "cliente_telefone": "21999990000",
                    "bairro": frete_leblon.bairro,
                    "endereco_completo": "Rua Teste, 1",
                    "metodo_pagamento": "PIX",
                    "itens": [{"produto_id": str(inactive_prod.id), "quantidade": 1}],
                },
            )
            assert r_inactive.status_code == 400

            # 2. Invalid neighborhood rejected
            r_bad_bairro = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Teste Hacker",
                    "cliente_telefone": "21999990000",
                    "bairro": "Bairro Ficticio 999",
                    "endereco_completo": "Rua Teste, 1",
                    "metodo_pagamento": "PIX",
                    "itens": [{"produto_id": str(active_with_vars.id), "quantidade": 1, "variacoes": valid_selections}],
                },
            )
            assert r_bad_bairro.status_code == 400

            # 3. Below pedido_minimo (30.00) rejected
            r_below_min = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Teste Minimo",
                    "cliente_telefone": "21999990000",
                    "bairro": frete_leblon.bairro,
                    "endereco_completo": "Rua Teste, 1",
                    "metodo_pagamento": "PIX",
                    "itens": [{"produto_id": str(cheap_active.id), "quantidade": 1}],
                },
            )
            assert r_below_min.status_code == 400

            # 4. Missing required variations rejected
            if valid_selections:
                r_missing_var = await client.post(
                    "/api/orders",
                    json={
                        "cliente_nome": "Teste Var",
                        "cliente_telefone": "21999990000",
                        "bairro": frete_leblon.bairro,
                        "endereco_completo": "Rua Teste, 1",
                        "metodo_pagamento": "PIX",
                        "itens": [{"produto_id": str(active_with_vars.id), "quantidade": 1, "variacoes": []}],
                    },
                )
                assert r_missing_var.status_code == 400

            # 5. Valid order while store is simulated closed -> forces real DB prices & is_agendado=True
            monkeypatch.setattr("src.modules.orders.service.is_store_currently_open", lambda _cfg: False)
            r_ok = await client.post(
                "/api/orders",
                json={
                    "cliente_nome": "Cliente Valido",
                    "cliente_telefone": "21967122042",
                    "bairro": frete_leblon.bairro,
                    "endereco_completo": "Av San Martin, 100",
                    "metodo_pagamento": "DINHEIRO",
                    "troco_para": 500,
                    "cupom_aplicado": "PRIMEIRACOMPRA",
                    "itens": [
                        {
                            "produto_id": str(active_with_vars.id),
                            "quantidade": 1,
                            "variacoes": valid_selections,
                            "observacao": "Sem gelo",
                        }
                    ],
                },
            )
            assert r_ok.status_code == 201, r_ok.text
            order_data = r_ok.json()
            created_order_id = order_data["id"]

            expected_base = float(active_with_vars.valor_promocional or active_with_vars.valor)
            assert order_data["subtotal"] >= expected_base
            assert order_data["desconto"] == round(order_data["subtotal"] * 0.10, 2)
            assert order_data["taxa_entrega"] == float(frete_leblon.valor)
            assert order_data["total"] == round(order_data["subtotal"] - order_data["desconto"] + order_data["taxa_entrega"], 2)
            assert order_data["is_agendado"] is True

            # Verify SSE broadcast fired immediately
            sse_raw = sse_queue.get_nowait()
            sse_evt = json.loads(sse_raw)
            assert sse_evt["type"] == "new_order"
            assert sse_evt["data"]["codigo_pedido"] == order_data["codigo_pedido"]

            # Verify public tracking
            track_resp = await client.get(f"/api/track/{order_data['codigo_pedido']}")
            assert track_resp.status_code == 200
            assert track_resp.json()["troco_para"] == 500.0

            # Verify admin order detail & status update
            detail_resp = await client.get(f"/api/admin/orders/{created_order_id}", headers=headers)
            assert detail_resp.status_code == 200
            assert len(detail_resp.json()["itens"]) == 1

            status_resp = await client.patch(
                f"/api/admin/orders/{created_order_id}/status",
                headers=headers,
                json={"status": "PREPARANDO"},
            )
            assert status_resp.status_code == 200
            assert status_resp.json()["status"] == "PREPARANDO"
    finally:
        order_broker.unsubscribe(sse_queue)
        if created_order_id:
            async with AsyncSessionLocal() as session:
                await session.execute(text("DELETE FROM pedidos WHERE id = :oid"), {"oid": uuid.UUID(created_order_id)})
                await session.execute(
                    text(
                        "SELECT setval(pg_get_serial_sequence('public.pedidos', 'codigo_pedido'), "
                        "COALESCE((SELECT MAX(codigo_pedido) FROM public.pedidos), 1), true)"
                    )
                )
                await session.commit()


async def test_integrity_protections_and_analytics():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        headers = await _get_admin_headers(client)

        async with AsyncSessionLocal() as session:
            cat_with_prod = (
                await session.execute(
                    select(Categoria)
                    .join(Produto, Produto.categoria_id == Categoria.id)
                    .limit(1)
                )
            ).scalar_one()
            mb_with_order = (
                await session.execute(
                    select(Motoboy)
                    .where(Motoboy.id.in_(text("SELECT motoboy_id FROM pedidos WHERE motoboy_id IS NOT NULL")))
                    .limit(1)
                )
            ).scalar_one_or_none()

        del_cat = await client.delete(f"/api/admin/categories/{cat_with_prod.id}", headers=headers)
        assert del_cat.status_code == 400

        if mb_with_order:
            del_mb = await client.delete(f"/api/admin/motoboys/{mb_with_order.id}", headers=headers)
            assert del_mb.status_code == 409

        analytics = await client.get("/api/admin/analytics/summary?period=30", headers=headers)
        assert analytics.status_code == 200
        body = analytics.json()
        assert body["faturamento_total"] >= 0
        assert isinstance(body["chartData"], list)
        assert isinstance(body["topProducts"], list)


def test_variation_combo_repeat_quantities_and_anti_tampering():
    from types import SimpleNamespace
    from decimal import Decimal
    from fastapi import HTTPException
    from src.modules.orders.service import _resolve_and_price_variations

    fake_product = SimpleNamespace(
        nome="COMBO 3 PODS",
        variacoes=[
            {
                "id": "g1",
                "titulo": "SABORES",
                "obrigatorio": True,
                "min": 1,
                "max": 3,
                "modo_selecao": "combo",
                "opcoes": [
                    {"id": "o1", "nome": "Grape Ice", "adicional": 5.0, "ativo": True},
                    {"id": "o2", "nome": "Menthol", "adicional": 0.0, "ativo": True},
                ],
            }
        ],
    )

    addons, sanitized = _resolve_and_price_variations(
        fake_product,
        [
            {
                "grupo_nome": "SABORES",
                "opcoes": [
                    {"id": "o1", "nome": "Grape Ice", "quantidade": 2},
                    {"id": "o2", "nome": "Menthol", "quantidade": 1},
                ],
            }
        ],
    )
    assert addons == Decimal("10.00")
    assert sanitized[0]["opcoes"][0]["quantidade"] == 2
    assert sanitized[0]["opcoes"][1]["quantidade"] == 1

    # Exceder max (2 + 2 = 4 > 3) deve retornar HTTP 400
    with pytest.raises(HTTPException) as exc_info:
        _resolve_and_price_variations(
            fake_product,
            [
                {
                    "grupo_nome": "SABORES",
                    "opcoes": [
                        {"id": "o1", "nome": "Grape Ice", "quantidade": 2},
                        {"id": "o2", "nome": "Menthol", "quantidade": 2},
                    ],
                }
            ],
        )
    assert exc_info.value.status_code == 400
