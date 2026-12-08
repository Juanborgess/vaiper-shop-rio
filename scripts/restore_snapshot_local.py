import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKUPS_DIR = ROOT_DIR / "backups"
DATA_DIR = BACKUPS_DIR / "data"
MEDIA_SRC_DIR = BACKUPS_DIR / "media"
UPLOADS_DIR = ROOT_DIR / "uploads"
SCHEMA_PATH = ROOT_DIR / "scripts" / "local_schema.sql"
MANIFEST_PATH = BACKUPS_DIR / "snapshot_manifest.json"

CONTAINER_NAME = "vaiper_local_postgres"
DB_USER = "vaiper"
DB_NAME = "vaiper_shop_rio"


def sql_literal(val) -> str:
    if val is None:
        return "NULL"
    if isinstance(val, bool):
        return "TRUE" if val else "FALSE"
    if isinstance(val, (int, float)):
        return str(val)
    if isinstance(val, (dict, list)):
        dumped = json.dumps(val, ensure_ascii=False).replace("'", "''")
        return f"'{dumped}'::jsonb"
    escaped = str(val).replace("'", "''")
    return f"'{escaped}'"


def run_psql(sql_text: str) -> None:
    proc = subprocess.run(
        ["docker", "exec", "-i", CONTAINER_NAME, "psql", "-v", "ON_ERROR_STOP=1", "-U", DB_USER, "-d", DB_NAME],
        input=sql_text.encode("utf-8"),
        capture_output=True,
    )
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr.decode("utf-8", errors="replace"))


def build_insert_sql(table: str, rows: list[dict], conflict_col: str = "id") -> str:
    if not rows:
        return ""
    cols = list(rows[0].keys())
    col_list = ", ".join(cols)
    statements: list[str] = []
    for row in rows:
        vals = ", ".join(sql_literal(row.get(c)) for c in cols)
        statements.append(
            f"INSERT INTO public.{table} ({col_list}) VALUES ({vals}) ON CONFLICT ({conflict_col}) DO NOTHING;"
        )
    return "\n".join(statements)


def main() -> int:
    if not MANIFEST_PATH.exists():
        print("[ERROR] snapshot_manifest.json nao encontrado.")
        return 1

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    url_map: dict[str, str] = manifest.get("url_rewrite_map", {})

    print("=== 1. Copiando imagens baixadas para uploads/ ===")
    if MEDIA_SRC_DIR.exists():
        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        copied = 0
        for src_file in MEDIA_SRC_DIR.rglob("*"):
            if src_file.is_file():
                rel = src_file.relative_to(MEDIA_SRC_DIR)
                dest = UPLOADS_DIR / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src_file, dest)
                copied += 1
        print(f"  [OK] {copied} arquivos copiados para uploads/")

    print("=== 2. Aplicando schema local no PostgreSQL Docker ===")
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    run_psql(schema_sql)
    print("  [OK] Schema aplicado.")

    print("=== 3. Restaurando dados do snapshot (com rewrite de imagem_url) ===")
    insert_order = [
        "categorias",
        "produtos",
        "cupons",
        "motoboys",
        "taxas_frete",
        "promocoes",
        "configuracoes_loja",
        "pedidos",
        "itens_pedido",
    ]

    sql_chunks: list[str] = ["BEGIN;"]
    for table in insert_order:
        json_file = DATA_DIR / f"{table}.json"
        if not json_file.exists():
            continue
        rows = json.loads(json_file.read_text(encoding="utf-8"))
        if table in ("produtos", "promocoes"):
            for row in rows:
                img = row.get("imagem_url")
                if img and img in url_map:
                    row["imagem_url"] = url_map[img]
        sql_chunks.append(build_insert_sql(table, rows))
        print(f"  [PREP] {table}: {len(rows)} registros")

    sql_chunks.append(
        "SELECT setval(pg_get_serial_sequence('public.pedidos', 'codigo_pedido'), "
        "COALESCE((SELECT MAX(codigo_pedido) FROM public.pedidos), 1), true);"
    )
    sql_chunks.append("COMMIT;")

    run_psql("\n".join(sql_chunks))
    print("  [OK] Dados restaurados no PostgreSQL local.")

    print("=== 4. Validando contagens no PostgreSQL local ===")
    check_sql = "\n".join(
        f"SELECT '{t}' AS tabela, COUNT(*) AS total FROM public.{t};"
        for t in (*insert_order, "clientes_view")
    )
    proc = subprocess.run(
        ["docker", "exec", "-i", CONTAINER_NAME, "psql", "-U", DB_USER, "-d", DB_NAME, "-t", "-A"],
        input=check_sql.encode("utf-8"),
        capture_output=True,
    )
    print(proc.stdout.decode("utf-8", errors="replace").strip())
    return 0


if __name__ == "__main__":
    sys.exit(main())
