#!/bin/sh
set -e

echo "[Vaiper Backend] Aguardando PostgreSQL ficar disponivel..."
python - <<'PY'
import asyncio, os, sys
from pathlib import Path
import asyncpg

async def bootstrap():
    raw_url = os.environ["DATABASE_URL"].replace("postgresql+asyncpg://", "postgresql://")
    for attempt in range(30):
        try:
            conn = await asyncpg.connect(raw_url)
            schema_file = Path("/app/scripts/local_schema.sql")
            if schema_file.exists():
                await conn.execute(schema_file.read_text(encoding="utf-8"))
            await conn.close()
            print("[Vaiper Backend] Schema base verificado com sucesso.")
            return
        except Exception as exc:
            print(f"[Vaiper Backend] Tentativa {attempt + 1}/30: aguardando Postgres ({exc})")
            await asyncio.sleep(2)
    sys.exit(1)

asyncio.run(bootstrap())
PY

echo "[Vaiper Backend] Executando Alembic upgrade head..."
alembic upgrade head

echo "[Vaiper Backend] Executando seed inicial (admin, lojas e clientes_view)..."
python -m src.config.seed

echo "[Vaiper Backend] Iniciando Uvicorn (1 worker para SSE e Watchdog)..."
exec uvicorn src.main:app \
    --host 0.0.0.0 \
    --port 8000 \
    --workers 1 \
    --proxy-headers \
    --forwarded-allow-ips="*"
