from pathlib import Path
from alembic.config import Config
from alembic.script import ScriptDirectory


ROOT_DIR = Path(__file__).resolve().parents[2]


def test_alembic_single_head_includes_finance_and_whatsapp_ops():
    cfg = Config(str(ROOT_DIR / "backend" / "alembic.ini"))
    cfg.set_main_option("script_location", str(ROOT_DIR / "backend" / "alembic"))
    script = ScriptDirectory.from_config(cfg)
    heads = script.get_heads()
    assert heads == ["e8c4a120b9f1"]


def test_production_infra_files_enforce_sse_pwa_and_single_worker():
    entrypoint = (ROOT_DIR / "backend" / "docker-entrypoint.sh").read_text(encoding="utf-8")
    assert "--workers 1" in entrypoint
    assert "alembic upgrade head" in entrypoint
    assert "src.config.seed" in entrypoint

    caddyfile = (ROOT_DIR / "Caddyfile").read_text(encoding="utf-8")
    assert "flush_interval -1" in caddyfile
    assert "/api/admin/orders/stream*" in caddyfile
    assert "www.vaipershoprio.com.br" in caddyfile

    vite_cfg = (ROOT_DIR / "frontend" / "vite.config.js").read_text(encoding="utf-8")
    assert "navigateFallbackDenylist" in vite_cfg
    assert "NetworkOnly" in vite_cfg
    assert not (ROOT_DIR / "frontend" / "public" / "sw.js").exists()

    env_prod_example = (ROOT_DIR / ".env.prod.example").read_text(encoding="utf-8")
    assert "APP_ENV=production" in env_prod_example
    assert "WHATSAPP_TEST_ALLOWED_PHONES=\n" in env_prod_example
    assert "AI_PROVIDER=openai" in env_prod_example
