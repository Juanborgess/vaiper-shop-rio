import io
from pathlib import Path
import httpx
from PIL import Image
from sqlalchemy import func, select
from src.config.database import AsyncSessionLocal
from src.config.seed import run_seed
from src.config.settings import get_settings
from src.main import create_app
from src.models import (
    AdminUser,
    Categoria,
    ClienteView,
    ConfiguracaoLoja,
    Cupom,
    ItemPedido,
    Motoboy,
    Pedido,
    Produto,
    Promocao,
    TaxaFrete,
    WhatsAppInstance,
)


async def test_migrated_tables_parity_and_idempotent_seed():
    await run_seed()
    await run_seed()

    async with AsyncSessionLocal() as session:
        counts = {
            "categorias": await session.scalar(select(func.count()).select_from(Categoria)),
            "produtos": await session.scalar(select(func.count()).select_from(Produto)),
            "cupons": await session.scalar(select(func.count()).select_from(Cupom)),
            "motoboys": await session.scalar(select(func.count()).select_from(Motoboy)),
            "taxas_frete": await session.scalar(select(func.count()).select_from(TaxaFrete)),
            "promocoes": await session.scalar(select(func.count()).select_from(Promocao)),
            "configuracoes_loja": await session.scalar(select(func.count()).select_from(ConfiguracaoLoja)),
            "pedidos": await session.scalar(select(func.count()).select_from(Pedido)),
            "itens_pedido": await session.scalar(select(func.count()).select_from(ItemPedido)),
            "clientes_view": await session.scalar(select(func.count()).select_from(ClienteView)),
            "admin_users": await session.scalar(select(func.count()).select_from(AdminUser)),
            "whatsapp_instances": await session.scalar(select(func.count()).select_from(WhatsAppInstance)),
        }

        assert counts["categorias"] == 22
        assert counts["produtos"] == 113
        assert counts["cupons"] == 1
        assert counts["motoboys"] == 5
        assert counts["taxas_frete"] == 66
        assert counts["promocoes"] == 1
        assert counts["configuracoes_loja"] == 1
        assert counts["pedidos"] == 79
        assert counts["itens_pedido"] == 90
        assert counts["clientes_view"] == 65
        assert counts["admin_users"] == 1
        assert counts["whatsapp_instances"] == 2

        instances = (await session.execute(select(WhatsAppInstance))).scalars().all()
        slugs = {inst.store_slug for inst in instances}
        assert slugs == {"vaiper", "stig"}


async def test_health_endpoint_online():
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/api/health")
        body = resp.json()
        assert resp.status_code == 200, f"Health payload: {body}"
        assert body["status"] == "online"
        assert body["timezone"] == "America/Sao_Paulo"
        assert body["services"]["postgres"]["status"] == "online"
        assert body["services"]["redis"]["status"] == "online"
        assert body["services"]["evolution_api"]["status"] == "online"


async def test_health_endpoint_detects_degraded_service(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "REDIS_URL", "redis://localhost:59999/0")
    app = create_app()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/api/health")
        assert resp.status_code == 503
        body = resp.json()
        assert body["status"] == "degraded"
        assert body["services"]["redis"]["status"] == "offline"


async def test_media_upload_magic_bytes_and_webp_conversion():
    app = create_app()
    settings = get_settings()
    created_file: Path | None = None
    transport = httpx.ASGITransport(app=app)

    try:
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            unauth = await client.post(
                "/api/media/upload",
                files={"file": ("test.png", b"\x89PNG\r\n\x1a\n123", "image/png")},
            )
            assert unauth.status_code == 401

            login_resp = await client.post(
                "/api/auth/login",
                json={"email": settings.ADMIN_SEED_EMAIL, "password": settings.ADMIN_SEED_PASSWORD},
            )
            assert login_resp.status_code == 200
            token = login_resp.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            fake_jpg = await client.post(
                "/api/media/upload",
                headers=headers,
                files={"file": ("virus.jpg", b"MZ\x90\x00not_a_real_image", "image/jpeg")},
            )
            assert fake_jpg.status_code == 400

            empty_file = await client.post(
                "/api/media/upload",
                headers=headers,
                files={"file": ("empty.png", b"", "image/png")},
            )
            assert empty_file.status_code == 400

            oversized = await client.post(
                "/api/media/upload",
                headers=headers,
                files={"file": ("big.png", b"\x89PNG\r\n\x1a\n" + (b"0" * (5 * 1024 * 1024 + 1)), "image/png")},
            )
            assert oversized.status_code == 413

            buf = io.BytesIO()
            Image.new("RGB", (1200, 1200), color=(0, 229, 255)).save(buf, format="PNG")
            buf.seek(0)

            valid_resp = await client.post(
                "/api/media/upload?bucket=produtos",
                headers=headers,
                files={"file": ("test_pod.png", buf.getvalue(), "image/png")},
            )
            assert valid_resp.status_code == 201
            data = valid_resp.json()
            assert data["content_type"] == "image/webp"
            assert data["url"].startswith("/uploads/produtos/")
            assert data["url"].endswith(".webp")

            created_file = settings.resolved_uploads_path / "produtos" / data["filename"]
            assert created_file.exists()

            static_resp = await client.get(data["url"])
            assert static_resp.status_code == 200
            assert static_resp.content[:4] == b"RIFF"
    finally:
        if created_file and created_file.exists():
            created_file.unlink()
