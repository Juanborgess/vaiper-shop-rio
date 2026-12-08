import json
import sys
import urllib.parse
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKUPS_DIR = ROOT_DIR / "backups"
DATA_DIR = BACKUPS_DIR / "data"
MEDIA_DIR = BACKUPS_DIR / "media"
MANIFEST_PATH = BACKUPS_DIR / "snapshot_manifest.json"

IMAGE_MAGIC_PREFIXES = (
    b"\xff\xd8\xff",      # JPEG
    b"\x89PNG\r\n\x1a\n", # PNG
    b"RIFF",              # WEBP (RIFF....WEBP)
    b"GIF8",              # GIF
    b"<svg",              # SVG
)


def is_valid_image_file(path: Path) -> tuple[bool, str]:
    if not path.exists():
        return False, "arquivo inexistente"
    size = path.stat().st_size
    if size == 0:
        return False, "arquivo vazio (0 bytes)"
    head = path.read_bytes()[:16]
    if head.startswith(b"RIFF") and b"WEBP" not in head:
        return False, "cabecalho RIFF nao e WEBP"
    if any(head.startswith(sig) for sig in IMAGE_MAGIC_PREFIXES) or b"<svg" in head.lower():
        return True, f"ok ({size} bytes)"
    return False, f"assinatura desconhecida: {head[:8]!r}"


def main() -> int:
    if not MANIFEST_PATH.exists():
        print("[FAIL] snapshot_manifest.json nao encontrado. Rode export_supabase_snapshot.py primeiro.")
        return 1

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    errors: list[str] = []

    print("=== 1. Validando paridade de contagem das tabelas ===")
    for table, info in manifest.get("tables", {}).items():
        json_path = DATA_DIR / f"{table}.json"
        if not json_path.exists():
            errors.append(f"Arquivo JSON ausente: {json_path}")
            continue
        rows = json.loads(json_path.read_text(encoding="utf-8"))
        exact = info.get("supabase_exact_count")
        if exact is not None and len(rows) != exact:
            errors.append(f"Divergencia em {table}: exportado={len(rows)} vs supabase={exact}")
        else:
            print(f"  [OK] {table}: {len(rows)} registros conferidos")

    print("\n=== 2. Validando integridade das imagens baixadas ===")
    checked_files = 0
    for local_rel in set(manifest.get("url_rewrite_map", {}).values()):
        rel_sub = local_rel.removeprefix("/uploads/")
        file_path = MEDIA_DIR / rel_sub
        ok, detail = is_valid_image_file(file_path)
        checked_files += 1
        if not ok:
            errors.append(f"Imagem invalida ({local_rel}): {detail}")
    print(f"  [OK] {checked_files} imagens unicas verificadas por magic bytes")

    print("\n=== 3. Validando JSONB variacoes e integridade de produtos/pedidos ===")
    produtos_path = DATA_DIR / "produtos.json"
    if produtos_path.exists():
        produtos = json.loads(produtos_path.read_text(encoding="utf-8"))
        for prod in produtos:
            variacoes = prod.get("variacoes")
            if variacoes is not None and not isinstance(variacoes, list):
                errors.append(f"Produto {prod.get('id')} ({prod.get('nome')}) com variacoes nao-lista: {type(variacoes).__name__}")
            img = (prod.get("imagem_url") or "").strip()
            if img.startswith("/images/"):
                pub_file = ROOT_DIR / "frontend" / "public" / urllib.parse.unquote(img.lstrip("/"))
                ok, detail = is_valid_image_file(pub_file)
                if not ok:
                    errors.append(f"Asset local de produto invalido ({img}): {detail}")
        print(f"  [OK] {len(produtos)} produtos validados (variacoes JSONB + referencias de imagem)")

    pedidos_path = DATA_DIR / "pedidos.json"
    if pedidos_path.exists():
        pedidos = json.loads(pedidos_path.read_text(encoding="utf-8"))
        metodos = sorted({p.get("metodo_pagamento") for p in pedidos if p.get("metodo_pagamento")})
        status_list = sorted({p.get("status") for p in pedidos if p.get("status")})
        print(f"  [OK] {len(pedidos)} pedidos historicos | metodos={metodos} | status={status_list}")

    for warn in manifest.get("warnings", []):
        print(f"  [WARN] {warn}")

    if errors:
        print("\n[FAIL] Erros encontrados:")
        for err in errors:
            print(f"  - {err}")
        return 1

    print("\n[PASS] Snapshot 100% integro e validado!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
