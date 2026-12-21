from unittest.mock import patch
import httpx
from sqlalchemy import select
from src.config.database import AsyncSessionLocal
from src.config.settings import get_settings
from src.main import create_app
from src.models import CarrinhoAbandonado, PushSubscription
from src.modules.push.service import (
    _abandoned_cart_check_worker,
    get_or_create_vapid_keys,
    send_push_to_admins,
)


async def _auth_headers(client: httpx.AsyncClient) -> dict[str, str]:
    settings = get_settings()
    resp = await client.post(
        "/api/auth/login",
        json={"email": settings.ADMIN_SEED_EMAIL, "password": settings.ADMIN_SEED_PASSWORD},
    )
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


async def test_push_auth_guards_and_persistent_vapid_keys():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        assert (await client.get("/api/admin/push/vapid-public-key")).status_code == 401
        assert (await client.get("/api/admin/push/subscriptions")).status_code == 401
        assert (await client.post("/api/admin/push/test")).status_code == 401

        headers = await _auth_headers(client)
        r1 = await client.get("/api/admin/push/vapid-public-key", headers=headers)
        r2 = await client.get("/api/admin/push/vapid-public-key", headers=headers)
        assert r1.status_code == 200
        assert r2.status_code == 200
        pub1 = r1.json()["public_key"]
        pub2 = r2.json()["public_key"]
        assert len(pub1) > 40
        assert pub1 == pub2

    async with AsyncSessionLocal() as db:
        pub_db, priv_db, subj = await get_or_create_vapid_keys(db)
        assert pub_db == pub1
        assert "BEGIN PRIVATE KEY" in priv_db
        assert subj.startswith("mailto:")


async def test_push_subscription_lifecycle_preferences_and_410_pruning():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    fake_endpoint = "https://fcm.googleapis.com/fcm/send/test-device-001"
    dead_endpoint = "https://web.push.apple.com/dead-device-410"

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        headers = await _auth_headers(client)

        sub_resp = await client.post(
            "/api/admin/push/subscribe",
            headers=headers,
            json={
                "endpoint": fake_endpoint,
                "keys": {"p256dh": "BTestKeyP256dhABCDEF1234567890", "auth": "AuthSecret123"},
                "device_label": "iPhone Jonathan",
                "os_family": "ios",
            },
        )
        assert sub_resp.status_code == 200
        sub_data = sub_resp.json()
        sub_id = sub_data["id"]
        assert sub_data["preferences"]["new_order"] is True
        assert sub_data["preferences"]["cash_register"] is True

        # Desliga cash_register neste dispositivo
        patch_resp = await client.patch(
            f"/api/admin/push/subscriptions/{sub_id}",
            headers=headers,
            json={"preferences": {"cash_register": False}},
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["preferences"]["cash_register"] is False
        assert patch_resp.json()["preferences"]["new_order"] is True

        # Inscreve segundo endpoint que vai simular 410 Gone
        sub2 = await client.post(
            "/api/admin/push/subscribe",
            headers=headers,
            json={
                "endpoint": dead_endpoint,
                "keys": {"p256dh": "BTestKeyP256dhDeadEndpoint123", "auth": "AuthSecret999"},
                "device_label": "Mac Antigo",
                "os_family": "macos",
            },
        )
        assert sub2.status_code == 200

        with patch("src.modules.push.service._send_single_webpush") as mock_send:
            def side_effect(ep, *_args, **_kwargs):
                if ep == dead_endpoint:
                    return False, 410, "410 Gone"
                return True, 201, None

            mock_send.side_effect = side_effect

            # 1) Evento opt-out: cash_register deve ignorar device 1 e podar device 2 (410)
            res_cash = await send_push_to_admins(
                event_type="cash_register",
                title="Caixa Aberto",
                body="Saldo R$ 100",
                url="/admin/financeiro",
            )
            assert res_cash["sent"] == 0
            assert res_cash["pruned"] == 1

            # 2) Evento system_test no endpoint ativo: entrega real simulada
            test_resp = await client.post(
                "/api/admin/push/test",
                headers=headers,
                json={"endpoint": fake_endpoint},
            )
            assert test_resp.status_code == 200
            assert test_resp.json()["sent"] == 1
            assert mock_send.call_count >= 2

        # Confirma que dead_endpoint foi removido do banco
        subs_list = (await client.get("/api/admin/push/subscriptions", headers=headers)).json()
        endpoints = [s["endpoint"] for s in subs_list]
        assert fake_endpoint in endpoints
        assert dead_endpoint not in endpoints

        # Limpeza do teste
        del_resp = await client.delete(f"/api/admin/push/subscriptions/{sub_id}", headers=headers)
        assert del_resp.status_code == 200


async def test_push_real_vapid_signing_and_abandoned_cart_worker():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    endpoint = "https://updates.push.services.mozilla.com/wpush/v2/test-real-vapid"

    # Par X25519/P256 valido para testar criptografia real do pywebpush.webpush até a camada HTTP
    import base64
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives import serialization
    import os

    client_key = ec.generate_private_key(ec.SECP256R1())
    client_pub = base64.urlsafe_b64encode(
        client_key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    ).rstrip(b"=").decode("ascii")
    client_auth = base64.urlsafe_b64encode(os.urandom(16)).rstrip(b"=").decode("ascii")

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        headers = await _auth_headers(client)
        sub_resp = await client.post(
            "/api/admin/push/subscribe",
            headers=headers,
            json={
                "endpoint": endpoint,
                "keys": {"p256dh": client_pub, "auth": client_auth},
                "device_label": "Chrome Linux",
                "os_family": "linux",
            },
        )
        assert sub_resp.status_code == 200
        sub_id = sub_resp.json()["id"]

        # Testa encriptacao + assinatura JWT VAPID reais dentro do pywebpush (mockando apenas requests.post)
        class FakeResp:
            status_code = 201
            text = ""
            headers = {}

        with patch("pywebpush.requests.post", return_value=FakeResp()) as mock_http_post:
            res = await client.post("/api/admin/push/test", headers=headers, json={"endpoint": endpoint})
            assert res.status_code == 200
            assert res.json()["sent"] == 1
            assert mock_http_post.called
            call_kwargs = mock_http_post.call_args
            req_headers = call_kwargs.kwargs.get("headers") or {}
            assert "Authorization" in req_headers
            assert "vapid t=" in req_headers["Authorization"]

        # Testa worker de carrinho abandonado: dispara apenas se ainda PENDENTE
        async with AsyncSessionLocal() as db:
            ab = CarrinhoAbandonado(
                telefone="5521988887777",
                cliente_nome="Cliente Teste Abandonado",
                itens=[{"nome": "Ignite V155", "quantidade": 1}],
                subtotal=120,
                status="PENDENTE",
            )
            db.add(ab)
            await db.commit()
            await db.refresh(ab)
            ab_id = ab.id

        with patch("pywebpush.requests.post", return_value=FakeResp()) as mock_http_ab:
            await _abandoned_cart_check_worker(ab_id, "Cliente Teste Abandonado", "5521988887777", 120.0, 0)
            assert mock_http_ab.called

        async with AsyncSessionLocal() as db:
            row = (await db.execute(select(CarrinhoAbandonado).where(CarrinhoAbandonado.id == ab_id))).scalar_one_or_none()
            if row:
                await db.delete(row)
                await db.commit()

        await client.delete(f"/api/admin/push/subscriptions/{sub_id}", headers=headers)
