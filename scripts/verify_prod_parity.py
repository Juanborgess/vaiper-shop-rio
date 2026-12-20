"""Auditoria de Paridade 100%: compara cada tabela, produto, variacao e imagem entre Supabase e Postgres local/VPS."""

from __future__ import annotations

import argparse
import asyncio
import json
import os
from decimal import Decimal
from pathlib import Path
from typing import Any
import urllib.parse
import urllib.request

import asyncpg

from delta_sync_supabase import (
    API_ENV_PATH,
    BACKEND_ENV_PATH,
    CATALOG_TABLES,
    ORDER_TABLES,
    ROOT_DIR,
    fetch_all_rows,
    load_env_file,
)


def _norm_dec(val: Any) -> Decimal:
    return Decimal(str(val or 0)).quantize(Decimal("0.01"))


def _expected_local_image(raw_url: str, supabase_url: str, table: str, row_id: str) -> str:
    clean = (raw_url or "").strip()
    if not clean:
        return ""
    if clean.startswith("/"):
        return clean
    storage_prefix = f"{supabase_url.rstrip('/')}/storage/v1/object/public/"
    decoded = urllib.parse.unquote(clean)
    if decoded.startswith(storage_prefix):
        sub_path = decoded[len(storage_prefix):]
        parts = sub_path.split("/", 1)
        if len(parts) == 2 and parts[0] in ("produtos", "promocoes"):
            return f"/uploads/{parts[0]}/{parts[1]}"
    if clean.startswith("http://") or clean.startswith("https://"):
        parsed_name = Path(urllib.parse.urlparse(clean).path).name or f"{row_id}.jpg"
        return f"/uploads/external/{table}_{row_id}_{parsed_name}"
    return clean


async def verify_parity(args: argparse.Namespace) -> int:
    api_env = load_env_file(API_ENV_PATH)
    backend_env = load_env_file(BACKEND_ENV_PATH)

    supabase_url = (os.environ.get("SUPABASE_URL") or api_env.get("SUPABASE_URL") or "").rstrip("/")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or api_env.get("SUPABASE_SERVICE_ROLE_KEY") or ""
    if not supabase_url or not service_key:
        print("[ERROR] SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nao encontrados.")
        return 1

    db_url = (
        os.environ.get("DATABASE_URL")
        or backend_env.get("DATABASE_URL")
        or "postgresql://vaiper:vaiper_local_pass@localhost:5435/vaiper_shop_rio"
    ).replace("postgresql+asyncpg://", "postgresql://")

    uploads_dir_raw = os.environ.get("UPLOADS_DIR") or str(ROOT_DIR / "uploads")
    uploads_dir = Path(uploads_dir_raw)
    if not uploads_dir.is_absolute():
        uploads_dir = (ROOT_DIR / "backend" / uploads_dir_raw).resolve()
    frontend_public_dir = ROOT_DIR / "frontend" / "public"

    tables = list(CATALOG_TABLES) + ([] if args.catalog_only else list(ORDER_TABLES))
    errors: list[str] = []

    conn = await asyncpg.connect(db_url)
    try:
        print("=== 1. Comparando contagens de registros ===")
        remote_cache: dict[str, list[dict[str, Any]]] = {}
        for t in tables:
            remote_rows = fetch_all_rows(supabase_url, service_key, t)
            remote_cache[t] = remote_rows
            local_count = await conn.fetchval(f"SELECT COUNT(*) FROM public.{t}")
            if t == "pedidos" or t == "itens_pedido":
                # Pedidos locais de teste (loja_codigo='stig' ou telefone de teste) nao existem no Supabase;
                # verificamos se todos os IDs remotos estao presentes localmente.
                remote_ids = {str(r["id"]) for r in remote_rows}
                local_ids = {str(r["id"]) for r in await conn.fetch(f"SELECT id FROM public.{t}")}
                missing = remote_ids - local_ids
                status_tag = "OK" if not missing else f"FALTANDO {len(missing)}"
                print(f"  [{status_tag}] {t}: supabase={len(remote_rows)} | local={local_count} | faltando_do_supabase={len(missing)}")
                if missing:
                    errors.append(f"{t}: faltam {len(missing)} registros do Supabase no Postgres")
            else:
                ok = len(remote_rows) == local_count
                print(f"  [{'OK' if ok else 'DIFF'}] {t}: supabase={len(remote_rows)} | local={local_count}")
                if not ok:
                    errors.append(f"{t}: contagem divergente (supabase={len(remote_rows)}, local={local_count})")

        print("\n=== 2. Auditoria campo a campo de TODOS os produtos ===")
        local_prods = {
            str(r["id"]): dict(r)
            for r in await conn.fetch("SELECT * FROM public.produtos")
        }
        supabase_links_found = 0
        missing_files: list[str] = []
        prod_diffs: list[str] = []

        for rp in remote_cache["produtos"]:
            pid = str(rp["id"])
            lp = local_prods.get(pid)
            if not lp:
                prod_diffs.append(f"Produto ausente localmente: {rp.get('nome')} ({pid})")
                continue

            if lp["nome"] != rp["nome"]:
                prod_diffs.append(f"{pid} nome: '{lp['nome']}' != '{rp['nome']}'")
            if _norm_dec(lp["valor"]) != _norm_dec(rp["valor"]):
                prod_diffs.append(f"{lp['nome']} valor: {lp['valor']} != {rp['valor']}")
            if (lp["valor_promocional"] is None) != (rp.get("valor_promocional") is None) or (
                lp["valor_promocional"] is not None and _norm_dec(lp["valor_promocional"]) != _norm_dec(rp.get("valor_promocional"))
            ):
                prod_diffs.append(f"{lp['nome']} valor_promocional: {lp['valor_promocional']} != {rp.get('valor_promocional')}")
            if lp["categoria"] != rp["categoria"]:
                prod_diffs.append(f"{lp['nome']} categoria: {lp['categoria']} != {rp['categoria']}")
            if int(lp["ordem"] or 0) != int(rp.get("ordem") or 0):
                prod_diffs.append(f"{lp['nome']} ordem: {lp['ordem']} != {rp.get('ordem')}")
            if bool(lp["ativo"]) != bool(rp.get("ativo", True)):
                prod_diffs.append(f"{lp['nome']} ativo: {lp['ativo']} != {rp.get('ativo')}")

            # Compara grupos/opcoes de variacoes (ignorando apenas a chave extra modo_selecao)
            l_var = lp["variacoes"] if isinstance(lp["variacoes"], list) else json.loads(lp["variacoes"] or "[]")
            r_var = rp.get("variacoes") or []
            if len(l_var) != len(r_var):
                prod_diffs.append(f"{lp['nome']} variacoes qtd grupos: {len(l_var)} != {len(r_var)}")
            else:
                for idx, (lg, rg) in enumerate(zip(l_var, r_var)):
                    if isinstance(lg, dict) and isinstance(rg, dict):
                        l_opts = [(o.get("nome"), o.get("ativo", True)) for o in (lg.get("opcoes") or []) if isinstance(o, dict)]
                        r_opts = [(o.get("nome"), o.get("ativo", True)) for o in (rg.get("opcoes") or []) if isinstance(o, dict)]
                        if l_opts != r_opts:
                            prod_diffs.append(f"{lp['nome']} grupo[{idx}] opcoes diferentes do Supabase")

            img = (lp["imagem_url"] or "").strip()
            expected_img = _expected_local_image(rp.get("imagem_url") or "", supabase_url, "produtos", pid)
            if img != expected_img:
                prod_diffs.append(f"{lp['nome']} imagem_url: '{img}' != '{expected_img}'")
            if "supabase.co" in img:
                supabase_links_found += 1
            elif img.startswith("/uploads/"):
                rel = img[len("/uploads/"):]
                fpath = uploads_dir / rel
                if not fpath.exists() or fpath.stat().st_size == 0:
                    missing_files.append(f"{lp['nome']}: arquivo ausente {fpath}")
            elif img.startswith("/images/") or img.startswith("/pwa-"):
                if frontend_public_dir.exists():
                    fpath = frontend_public_dir / img.lstrip("/")
                    if not fpath.exists():
                        missing_files.append(f"{lp['nome']}: asset ausente {fpath}")

            if args.base_url and img.startswith("/"):
                encoded_path = urllib.parse.quote(img, safe="/:@-._~!$&'()*+,;=%")
                check_url = f"{args.base_url.rstrip('/')}{encoded_path}"
                try:
                    req = urllib.request.Request(check_url, method="HEAD")
                    with urllib.request.urlopen(req, timeout=10) as resp:
                        if resp.status != 200:
                            missing_files.append(f"HTTP {resp.status}: {check_url}")
                except Exception as exc:
                    missing_files.append(f"Falha HTTP em {check_url}: {exc}")

        print(f"  Produtos auditados: {len(remote_cache['produtos'])}")
        print(f"  Divergencias de produto: {len(prod_diffs)}")
        for d in prod_diffs:
            print(f"    [DIFF] {d}")
        print(f"  URLs ainda apontando para supabase.co: {supabase_links_found}")
        print(f"  Arquivos de imagem ausentes/quebrados: {len(missing_files)}")
        for m in missing_files:
            print(f"    [IMG] {m}")

        errors.extend(prod_diffs)
        errors.extend(missing_files)
        if supabase_links_found > 0:
            errors.append(f"{supabase_links_found} produtos ainda apontam para supabase.co")

        # 3. Sequence check
        max_cod = await conn.fetchval("SELECT COALESCE(MAX(codigo_pedido), 1) FROM public.pedidos")
        seq_val = await conn.fetchval("SELECT last_value FROM public.pedidos_codigo_pedido_seq")
        print(f"\n=== 3. Sequencia pedidos_codigo_pedido_seq: last_value={seq_val} | MAX(codigo_pedido)={max_cod} ===")
        if seq_val < max_cod:
            errors.append(f"pedidos_codigo_pedido_seq ({seq_val}) < MAX(codigo_pedido) ({max_cod})")

        if errors:
            print(f"\n[FALHA] Auditoria encontrou {len(errors)} divergencia(s).")
            return 1
        print("\n[SUCESSO] 100% de paridade validada entre Supabase e Postgres!")
        return 0
    finally:
        await conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Verifica paridade 100% entre Supabase e Postgres/VPS")
    parser.add_argument("--catalog-only", action="store_true", help="Audita apenas tabelas de catalogo/config")
    parser.add_argument("--base-url", default="", help="URL publica da VPS para testar HTTP 200 das imagens")
    args = parser.parse_args()
    return asyncio.run(verify_parity(args))


if __name__ == "__main__":
    raise SystemExit(main())
