import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
API_ENV_PATH = ROOT_DIR / "api" / ".env"
BACKUPS_DIR = ROOT_DIR / "backups"
DATA_DIR = BACKUPS_DIR / "data"
MEDIA_DIR = BACKUPS_DIR / "media"

TABLES_TO_EXPORT = [
    "categorias",
    "produtos",
    "cupons",
    "motoboys",
    "taxas_frete",
    "promocoes",
    "configuracoes_loja",
    "pedidos",
    "itens_pedido",
    "clientes_view",
]

STORAGE_BUCKETS = ["produtos", "promocoes"]


def load_env_file(path: Path) -> dict[str, str]:
    env_vars: dict[str, str] = {}
    if not path.exists():
        return env_vars
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        env_vars[key.strip()] = val.strip().strip('"').strip("'")
    return env_vars


def api_request(url: str, headers: dict[str, str], method: str = "GET", body: bytes | None = None) -> tuple[bytes, dict]:
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return resp.read(), dict(resp.headers)


def fetch_all_rows(base_url: str, service_key: str, table: str) -> tuple[list[dict], int | None, str | None]:
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Prefer": "count=exact",
        "Accept": "application/json",
    }
    all_rows: list[dict] = []
    page_size = 1000
    offset = 0
    total_count: int | None = None

    while True:
        url = f"{base_url}/rest/v1/{urllib.parse.quote(table)}?select=*&limit={page_size}&offset={offset}"
        try:
            raw, resp_headers = api_request(url, headers)
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="replace")
            return [], None, f"HTTP {exc.code}: {err_body}"
        except Exception as exc:
            return [], None, str(exc)

        if total_count is None:
            content_range = resp_headers.get("Content-Range") or resp_headers.get("content-range")
            if content_range and "/" in content_range:
                total_part = content_range.split("/")[-1].strip()
                if total_part.isdigit():
                    total_count = int(total_part)

        rows = json.loads(raw.decode("utf-8"))
        if not rows:
            break
        all_rows.extend(rows)
        if len(rows) < page_size:
            break
        offset += page_size

    return all_rows, total_count, None


def list_bucket_files(base_url: str, service_key: str, bucket: str, prefix: str = "") -> list[str]:
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
    }
    collected: list[str] = []
    offset = 0
    limit = 100

    while True:
        payload = json.dumps({"prefix": prefix, "limit": limit, "offset": offset}).encode("utf-8")
        url = f"{base_url}/storage/v1/object/list/{urllib.parse.quote(bucket)}"
        try:
            raw, _ = api_request(url, headers, method="POST", body=payload)
        except Exception as exc:
            print(f"[WARN] Falha ao listar bucket '{bucket}' (prefix='{prefix}'): {exc}")
            break

        items = json.loads(raw.decode("utf-8"))
        if not items:
            break

        for item in items:
            name = item.get("name")
            if not name:
                continue
            full_path = f"{prefix}{name}" if prefix else name
            if item.get("id") is None:
                collected.extend(list_bucket_files(base_url, service_key, bucket, f"{full_path}/"))
            else:
                collected.append(full_path)

        if len(items) < limit:
            break
        offset += limit

    return collected


def download_storage_object(base_url: str, service_key: str, bucket: str, obj_path: str, dest: Path) -> bool:
    dest.parent.mkdir(parents=True, exist_ok=True)
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
    }
    encoded_path = "/".join(urllib.parse.quote(part) for part in obj_path.split("/"))
    url = f"{base_url}/storage/v1/object/{urllib.parse.quote(bucket)}/{encoded_path}"
    try:
        raw, _ = api_request(url, headers)
        dest.write_bytes(raw)
        return True
    except Exception as exc:
        print(f"[ERROR] Falha ao baixar {bucket}/{obj_path}: {exc}")
        return False


def download_direct_url(url: str, dest: Path) -> bool:
    dest.parent.mkdir(parents=True, exist_ok=True)
    try:
        raw, _ = api_request(url, {"User-Agent": "VaiperSnapshot/1.0"})
        dest.write_bytes(raw)
        return True
    except Exception as exc:
        print(f"[ERROR] Falha ao baixar URL direta {url}: {exc}")
        return False


def main() -> int:
    env = load_env_file(API_ENV_PATH)
    base_url = os.environ.get("SUPABASE_URL") or env.get("SUPABASE_URL", "").rstrip("/")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or env.get("SUPABASE_SERVICE_ROLE_KEY", "")

    if not base_url or not service_key:
        print("[ERROR] SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nao encontrados em api/.env ou ambiente.")
        return 1

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)

    manifest: dict = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "supabase_url": base_url,
        "tables": {},
        "buckets": {},
        "url_rewrite_map": {},
        "warnings": [],
    }

    print("=== 1. Exportando tabelas e views do Supabase ===")
    exported_data: dict[str, list[dict]] = {}
    for table in TABLES_TO_EXPORT:
        rows, total_count, err = fetch_all_rows(base_url, service_key, table)
        if err:
            print(f"[WARN] Tabela '{table}': {err}")
            manifest["warnings"].append({"table": table, "error": err})
            continue

        out_file = DATA_DIR / f"{table}.json"
        out_file.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
        exported_data[table] = rows
        columns = sorted({k for row in rows for k in row.keys()}) if rows else []
        manifest["tables"][table] = {
            "rows_exported": len(rows),
            "supabase_exact_count": total_count,
            "columns": columns,
        }
        print(f"  [OK] {table}: {len(rows)} registros (exact_count={total_count})")

    print("\n=== 2. Baixando imagens dos buckets do Supabase Storage ===")
    downloaded_urls: set[str] = set()
    for bucket in STORAGE_BUCKETS:
        files = list_bucket_files(base_url, service_key, bucket)
        bucket_dir = MEDIA_DIR / bucket
        ok_count = 0
        fail_count = 0
        for obj_path in files:
            dest = bucket_dir / obj_path
            if download_storage_object(base_url, service_key, bucket, obj_path, dest):
                ok_count += 1
                public_url = f"{base_url}/storage/v1/object/public/{bucket}/{obj_path}"
                local_rel = f"/uploads/{bucket}/{obj_path}"
                manifest["url_rewrite_map"][public_url] = local_rel
                downloaded_urls.add(public_url)
            else:
                fail_count += 1
        manifest["buckets"][bucket] = {
            "files_listed": len(files),
            "downloaded": ok_count,
            "failed": fail_count,
        }
        print(f"  [OK] Bucket '{bucket}': {ok_count}/{len(files)} baixados (falhas={fail_count})")

    print("\n=== 3. Conferindo URLs referenciadas em produtos e promocoes ===")
    extra_dir = MEDIA_DIR / "external"
    for table in ("produtos", "promocoes"):
        for row in exported_data.get(table, []):
            img_url = (row.get("imagem_url") or "").strip()
            if not img_url:
                continue
            if img_url.startswith("/images/") or img_url.startswith("/pwa-"):
                local_public = ROOT_DIR / "frontend" / "public" / img_url.lstrip("/")
                if not local_public.exists():
                    manifest["warnings"].append({
                        "table": table,
                        "id": row.get("id"),
                        "warning": f"Asset local ausente em frontend/public: {img_url}",
                    })
                continue
            decoded_url = urllib.parse.unquote(img_url)
            if img_url in manifest["url_rewrite_map"] or decoded_url in manifest["url_rewrite_map"]:
                if img_url not in manifest["url_rewrite_map"] and decoded_url in manifest["url_rewrite_map"]:
                    manifest["url_rewrite_map"][img_url] = manifest["url_rewrite_map"][decoded_url]
                continue

            if img_url.startswith("http"):
                filename = Path(urllib.parse.urlparse(img_url).path).name or f"{row.get('id')}.bin"
                dest = extra_dir / f"{table}_{row.get('id')}_{filename}"
                if download_direct_url(img_url, dest):
                    manifest["url_rewrite_map"][img_url] = f"/uploads/external/{dest.name}"
                else:
                    manifest["warnings"].append({
                        "table": table,
                        "id": row.get("id"),
                        "warning": f"Falha ao baixar URL externa: {img_url}",
                    })

    manifest_path = BACKUPS_DIR / "snapshot_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSnapshot concluido. Manifesto salvo em: {manifest_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
