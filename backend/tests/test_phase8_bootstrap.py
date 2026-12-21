from pathlib import Path
import uuid
import httpx
from alembic.config import Config
from alembic.script import ScriptDirectory
from src.config.settings import get_settings
from src.main import create_app


ROOT_DIR = Path(__file__).resolve().parents[2]


def test_alembic_single_head_includes_finance_and_whatsapp_ops():
    cfg = Config(str(ROOT_DIR / "backend" / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT_DIR / "backend" / "alembic"))
    script = ScriptDirectory.from_config(cfg)
    heads = script.get_heads()
    assert heads == ["c3e7a9d1f402"]


def test_production_infra_files_enforce_sse_pwa_and_single_worker():
    entrypoint = (ROOT_DIR / "backend" / "docker-entrypoint.sh").read_text(encoding="utf-8")
    assert "--workers 1" in entrypoint
    assert "alembic upgrade head" in entrypoint
    assert "src.config.seed" in entrypoint

    caddyfile = (ROOT_DIR / "Caddyfile").read_text(encoding="utf-8")
    assert "flush_interval -1" in caddyfile
    assert "/api/admin/orders/stream*" in caddyfile
    assert "www.vaipershoprio.com.br" in caddyfile
    assert "protocols h1 h2" in caddyfile
    assert "@static_assets" in caddyfile
    assert "/version.json" in caddyfile

    vite_cfg = (ROOT_DIR / "frontend" / "vite.config.js").read_text(encoding="utf-8")
    assert "injectManifest" in vite_cfg
    assert "navigateFallbackDenylist" in vite_cfg
    assert "version.json" in vite_cfg
    assert "'**/*.{js,css,html,ico,png,svg}'" not in vite_cfg
    assert not (ROOT_DIR / "frontend" / "public" / "sw.js").exists()

    sw_src = (ROOT_DIR / "frontend" / "src" / "sw.js").read_text(encoding="utf-8")
    assert "registerRoute" not in sw_src
    assert "precacheAndRoute" not in sw_src
    assert "self.skipWaiting()" in sw_src
    assert "self.clients.claim()" in sw_src
    assert "self.caches" in sw_src
    assert ".keys()" in sw_src
    assert "__WB_MANIFEST" in sw_src
    assert "addEventListener('push'" in sw_src or 'addEventListener("push"' in sw_src
    assert "addEventListener('notificationclick'" in sw_src or 'addEventListener("notificationclick"' in sw_src

    env_prod_example = (ROOT_DIR / ".env.prod.example").read_text(encoding="utf-8")
    assert "APP_ENV=production" in env_prod_example
    assert "WHATSAPP_TEST_ALLOWED_PHONES=\n" in env_prod_example
    assert "AI_PROVIDER=openai" in env_prod_example


async def test_admin_users_crud_and_self_lockout_guard():
    settings = get_settings()
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        unauth = await client.get("/api/admin/users")
        assert unauth.status_code == 401

        login = await client.post(
            "/api/auth/login",
            json={"email": settings.ADMIN_SEED_EMAIL, "password": settings.ADMIN_SEED_PASSWORD},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]
        me_id = login.json()["user"]["id"]
        headers = {"Authorization": f"Bearer {token}"}

        self_disable = await client.patch(
            f"/api/admin/users/{me_id}",
            json={"is_active": False},
            headers=headers,
        )
        assert self_disable.status_code == 400

        temp_email = f"operador.{uuid.uuid4().hex[:8]}@vaipershoprio.com.br"
        created = await client.post(
            "/api/admin/users",
            json={
                "name": "Operador Teste",
                "email": temp_email,
                "password": "SenhaTeste123",
                "role": "OPERADOR",
            },
            headers=headers,
        )
        assert created.status_code == 201
        created_id = created.json()["id"]

        dup = await client.post(
            "/api/admin/users",
            json={
                "name": "Duplicado",
                "email": temp_email.upper(),
                "password": "SenhaTeste123",
            },
            headers=headers,
        )
        assert dup.status_code == 409

        op_login = await client.post(
            "/api/auth/login",
            json={"email": temp_email, "password": "SenhaTeste123"},
        )
        assert op_login.status_code == 200

        updated = await client.patch(
            f"/api/admin/users/{created_id}",
            json={"password": "NovaSenha456", "is_active": False},
            headers=headers,
        )
        assert updated.status_code == 200
        assert updated.json()["is_active"] is False

        blocked_login = await client.post(
            "/api/auth/login",
            json={"email": temp_email, "password": "NovaSenha456"},
        )
        assert blocked_login.status_code == 401

        deleted = await client.delete(f"/api/admin/users/{created_id}", headers=headers)
        assert deleted.status_code == 200
