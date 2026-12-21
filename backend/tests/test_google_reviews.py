from datetime import datetime, timedelta
from decimal import Decimal
import uuid
from zoneinfo import ZoneInfo
import httpx
import pytest
from sqlalchemy import delete, select
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.main import create_app
from src.models import ConfiguracaoLoja, Pedido, TaxaFrete, WhatsAppInstance, WhatsAppSession
from src.modules.marketing.reviews import (
    DEFAULT_URL_BARRA,
    DEFAULT_URL_ZONASUL,
    evaluate_and_send_auto_review,
)

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


class _DummyEvolutionClient:
    def __init__(self) -> None:
        self.sent_messages: list[tuple[str, str, str]] = []

    async def send_text(self, instance_name: str, phone: str, text: str, show_typing: bool = False) -> dict:
        self.sent_messages.append((instance_name, phone, text))
        return {"status": "ok"}


async def _admin_headers(client: httpx.AsyncClient) -> dict[str, str]:
    settings = get_settings()
    resp = await client.post(
        "/api/auth/login",
        json={"email": settings.ADMIN_SEED_EMAIL, "password": settings.ADMIN_SEED_PASSWORD},
    )
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.mark.asyncio
async def test_google_reviews_routing_queue_and_antiban_locks(monkeypatch):
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    suffix = uuid.uuid4().hex[:6].upper()
    bairro_barra = f"Barra Teste {suffix}"
    bairro_zs = f"Leblon Teste {suffix}"
    phone_cold = f"2198811{int(uuid.uuid4().hex[:6], 16) % 10000:04d}"
    phone_warm = f"2198822{int(uuid.uuid4().hex[:6], 16) % 10000:04d}"

    created_fretes: list[uuid.UUID] = []
    created_orders: list[uuid.UUID] = []
    created_sessions: list[uuid.UUID] = []
    orig_cfg: dict | None = None

    # Allow synthetic test phones through whitelist guard during unit test
    monkeypatch.setenv("WHATSAPP_TEST_ALLOWED_PHONES", f"55{phone_cold},55{phone_warm}")
    get_settings.cache_clear()

    try:
        async with AsyncSessionLocal() as db:
            cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one()
            orig_cfg = {
                "google_review_url_zonasul": cfg.google_review_url_zonasul,
                "google_review_url_barra": cfg.google_review_url_barra,
                "auto_review_whatsapp_ativo": cfg.auto_review_whatsapp_ativo,
                "auto_review_delay_minutes": cfg.auto_review_delay_minutes,
            }
            cfg.google_review_url_zonasul = DEFAULT_URL_ZONASUL
            cfg.google_review_url_barra = DEFAULT_URL_BARRA
            cfg.auto_review_whatsapp_ativo = False
            await db.commit()

        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            unauth = await client.get("/api/admin/marketing/reviews")
            assert unauth.status_code == 401

            headers = await _admin_headers(client)

            f_barra = await client.post(
                "/api/admin/fretes",
                headers=headers,
                json={"bairro": bairro_barra, "valor": 15.0, "unidade_google": "barra"},
            )
            assert f_barra.status_code == 201, f_barra.text
            assert f_barra.json()["unidade_google"] == "barra"
            created_fretes.append(uuid.UUID(f_barra.json()["id"]))

            f_zs = await client.post(
                "/api/admin/fretes",
                headers=headers,
                json={"bairro": bairro_zs, "valor": 10.0, "unidade_google": "zona_sul"},
            )
            assert f_zs.status_code == 201, f_zs.text
            assert f_zs.json()["unidade_google"] == "zona_sul"
            created_fretes.append(uuid.UUID(f_zs.json()["id"]))

            # Cria pedidos diretos para testar entrega, rastreio e fila sem poluir regras promocionais
            async with AsyncSessionLocal() as db:
                o_cold = Pedido(
                    cliente_nome="Cliente Frio Site",
                    cliente_telefone=phone_cold,
                    bairro=bairro_barra,
                    endereco_completo="Av das Americas 100",
                    metodo_pagamento="PIX",
                    subtotal=Decimal("100.00"),
                    taxa_entrega=Decimal("15.00"),
                    total=Decimal("115.00"),
                    status="SAIU_ENTREGA",
                    origem="SITE",
                    loja_codigo="vaiper",
                )
                o_warm = Pedido(
                    cliente_nome="Cliente WhatsApp",
                    cliente_telefone=phone_warm,
                    bairro=bairro_zs,
                    endereco_completo="Rua Ataulfo de Paiva 200",
                    metodo_pagamento="PIX",
                    subtotal=Decimal("120.00"),
                    taxa_entrega=Decimal("10.00"),
                    total=Decimal("130.00"),
                    status="ENTREGUE",
                    entregue_em=datetime.now(SAO_PAULO_TZ),
                    origem="WHATSAPP_AI",
                    loja_codigo="vaiper",
                )
                o_repeat = Pedido(
                    cliente_nome="Cliente WhatsApp Repetido",
                    cliente_telefone=phone_warm,
                    bairro=bairro_barra,
                    endereco_completo="Av Armando Lombardi 300",
                    metodo_pagamento="PIX",
                    subtotal=Decimal("90.00"),
                    taxa_entrega=Decimal("15.00"),
                    total=Decimal("105.00"),
                    status="ENTREGUE",
                    entregue_em=datetime.now(SAO_PAULO_TZ),
                    origem="WHATSAPP_AI",
                    loja_codigo="vaiper",
                )
                db.add_all([o_cold, o_warm, o_repeat])
                await db.commit()
                await db.refresh(o_cold)
                await db.refresh(o_warm)
                await db.refresh(o_repeat)
                created_orders.extend([o_cold.id, o_warm.id, o_repeat.id])

                inst = (
                    await db.execute(select(WhatsAppInstance).where(WhatsAppInstance.store_slug == "vaiper"))
                ).scalar_one()
                sess = WhatsAppSession(
                    instance_id=inst.id,
                    customer_phone=f"55{phone_warm}",
                    customer_name="Cliente WhatsApp",
                    last_message_at=datetime.now(SAO_PAULO_TZ) - timedelta(hours=1),
                )
                db.add(sess)
                await db.commit()
                await db.refresh(sess)
                created_sessions.append(sess.id)

            # Transicao para ENTREGUE via endpoint admin preenche entregue_em e roteia URL no rastreio
            patch_ent = await client.patch(
                f"/api/admin/orders/{o_cold.id}/status",
                headers=headers,
                json={"status": "ENTREGUE"},
            )
            assert patch_ent.status_code == 200, patch_ent.text
            assert patch_ent.json()["entregue_em"] is not None

            trk_cold = await client.get(f"/api/track/{o_cold.codigo_pedido}")
            assert trk_cold.status_code == 200
            assert trk_cold.json()["google_unit_label"] == "Unidade Barra da Tijuca"
            assert trk_cold.json()["google_review_url"] == DEFAULT_URL_BARRA

            trk_warm = await client.get(f"/api/track/{o_warm.codigo_pedido}")
            assert trk_warm.status_code == 200
            assert trk_warm.json()["google_unit_label"] == "Unidade Zona Sul (Leblon)"
            assert trk_warm.json()["google_review_url"] == DEFAULT_URL_ZONASUL

            # Fila no painel administrativo
            q_resp = await client.get("/api/admin/marketing/reviews", headers=headers)
            assert q_resp.status_code == 200
            q_items = {row["id"]: row for row in q_resp.json()["items"]}
            assert str(o_cold.id) in q_items
            assert q_items[str(o_cold.id)]["tem_conversa_whatsapp"] is False
            assert q_items[str(o_cold.id)]["unidade_google"] == "barra"
            assert str(o_warm.id) in q_items
            assert q_items[str(o_warm.id)]["tem_conversa_whatsapp"] is True
            assert q_items[str(o_warm.id)]["unidade_google"] == "zona_sul"

            # Patch status manual na fila
            st_resp = await client.patch(
                f"/api/admin/marketing/reviews/{o_cold.id}/status",
                headers=headers,
                json={"status": "DESCARTADA"},
            )
            assert st_resp.status_code == 200
            assert st_resp.json()["avaliacao_status"] == "DESCARTADA"
            await client.patch(
                f"/api/admin/marketing/reviews/{o_cold.id}/status",
                headers=headers,
                json={"status": "PENDENTE"},
            )

        # Testes das 4 travas anti-ban do disparo automatico
        dummy = _DummyEvolutionClient()
        daytime_sp = datetime(2026, 12, 21, 15, 0, tzinfo=SAO_PAULO_TZ)
        night_sp = datetime(2026, 12, 21, 3, 0, tzinfo=SAO_PAULO_TZ)

        async with AsyncSessionLocal() as db:
            # Trava 1: desligado por padrao
            r1 = await evaluate_and_send_auto_review(
                db, o_warm.id, client=dummy, bypass_connection_check=True, ref_now=daytime_sp
            )
            assert r1 == {"sent": False, "reason": "auto_review_disabled"}

            # Liga opt-in temporariamente
            cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one()
            cfg.auto_review_whatsapp_ativo = True
            await db.commit()

            # Trava 2: pedido do site sem sessao no WhatsApp eh bloqueado
            r2 = await evaluate_and_send_auto_review(
                db, o_cold.id, client=dummy, bypass_connection_check=True, ref_now=daytime_sp
            )
            assert r2 == {"sent": False, "reason": "no_recent_whatsapp_session"}

            # Trava 4: fora do horario comercial (madrugada) eh bloqueado
            r3 = await evaluate_and_send_auto_review(
                db, o_warm.id, client=dummy, bypass_connection_check=True, ref_now=night_sp
            )
            assert r3 == {"sent": False, "reason": "outside_business_hours"}

            # Passa todas as travas quando opt-in ligado + conversa recente + horario 11h-23h
            r4 = await evaluate_and_send_auto_review(
                db, o_warm.id, client=dummy, bypass_connection_check=True, ref_now=daytime_sp
            )
            assert r4["sent"] is True
            assert r4["review_url"] == DEFAULT_URL_ZONASUL
            assert len(dummy.sent_messages) == 1
            assert DEFAULT_URL_ZONASUL in dummy.sent_messages[0][2]

            # Trava 3: cooldown de 60 dias bloqueia segundo pedido do mesmo numero
            r5 = await evaluate_and_send_auto_review(
                db, o_repeat.id, client=dummy, bypass_connection_check=True, ref_now=daytime_sp
            )
            assert r5 == {"sent": False, "reason": "cooldown_60_days"}
            assert len(dummy.sent_messages) == 1
    finally:
        async with AsyncSessionLocal() as db:
            if orig_cfg is not None:
                cfg = (await db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
                if cfg:
                    cfg.google_review_url_zonasul = orig_cfg["google_review_url_zonasul"]
                    cfg.google_review_url_barra = orig_cfg["google_review_url_barra"]
                    cfg.auto_review_whatsapp_ativo = orig_cfg["auto_review_whatsapp_ativo"]
                    cfg.auto_review_delay_minutes = orig_cfg["auto_review_delay_minutes"]
            if created_orders:
                await db.execute(delete(Pedido).where(Pedido.id.in_(created_orders)))
            if created_sessions:
                await db.execute(delete(WhatsAppSession).where(WhatsAppSession.id.in_(created_sessions)))
            if created_fretes:
                await db.execute(delete(TaxaFrete).where(TaxaFrete.id.in_(created_fretes)))
            await db.commit()
        get_settings.cache_clear()
