#!/bin/sh
set -e

BACKUP_DIR="${BACKUP_DIR:-/opt/vaiper/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
ENV_FILE="${ENV_FILE:-/opt/vaiper/app/.env.prod}"

if [ -f "$ENV_FILE" ]; then
    set -a
    . "$ENV_FILE"
    set +a
fi

POSTGRES_USER="${POSTGRES_USER:-vaiper_prod}"
POSTGRES_DB="${POSTGRES_DB:-vaiper_shop_rio}"
UPLOADS_VOLUME="${UPLOADS_VOLUME:-$(docker volume ls --format '{{.Name}}' | grep 'vaiper_prod_uploads$' | head -n 1)}"
STAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_DIR="$BACKUP_DIR/$STAMP"

mkdir -p "$TARGET_DIR"

echo "[Backup Vaiper] Gerando dump PostgreSQL em $TARGET_DIR..."
docker exec vaiper_prod_postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$TARGET_DIR/vaiper_db.dump"

if [ -n "$UPLOADS_VOLUME" ]; then
    echo "[Backup Vaiper] Compactando uploads do volume $UPLOADS_VOLUME..."
    docker run --rm \
        -v "$UPLOADS_VOLUME":/uploads:ro \
        -v "$TARGET_DIR":/out \
        alpine:3.20 tar -czf /out/vaiper_uploads.tar.gz -C /uploads .
else
    echo "[WARN] Volume vaiper_prod_uploads nao encontrado para backup de midias."
fi

echo "[Backup Vaiper] Removendo backups com mais de $RETENTION_DAYS dias..."
find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -mtime +"$RETENTION_DAYS" -exec rm -rf {} +

echo "[Backup Vaiper] Concluido com sucesso: $TARGET_DIR"
