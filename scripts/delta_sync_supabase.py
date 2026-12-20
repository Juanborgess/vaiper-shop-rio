"""Delta Sync Zero-Loss: sincroniza catalogo, midias e pedidos do Supabase para Postgres local/VPS.

Modo de uso:
    python scripts/delta_sync_supabase.py              # Sincroniza tudo (catalogo + configuracoes + pedidos)
    python scripts/delta_sync_supabase.py --catalog-only  # Sincroniza apenas categorias, produtos, promocoes, cupons, fretes, motoboys e config
    python scripts/delta_sync_supabase.py --dry-run       # Compara diferencas sem alterar o banco local
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from typing import Any
import uuid

import asyncpg

ROOT_DIR = Path(__file__).resolve().parent.parent
API_ENV_PATH = ROOT_DIR / "api" / ".env"
BACKEND_ENV_PATH = ROOT_DIR / "backend" / ".env"

CATALOG_TABLES = [
    "categorias",
    "produtos",
    "cupons",
    "motoboys",
    "taxas_frete",
    "promocoes",
    "configuracoes_loja",
]
ORDER_TABLES = ["pedidos", "itens_pedido"]
SINGLE_KEYWORDS = ("coil", "refil", "aluminio", "alumínio", "carregador", "cabo", "bateria", "seda")

IMAGE_MAGIC_PREFIXES = (
    b"\xff\xd8\xff",
    b"\x89PNG\r\n\x1a\n",
    b"RIFF",
    b"GIF8",
)


def load_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw_line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        values[key.strip()] = val.strip().strip('"').strip("'")
    return values


def api_request(url: str, headers: dict[str, str], timeout: int = 30) -> tuple[bytes, dict[str, str]]:
    req = urllib.request.Request(url, headers=headers, method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read(), dict(resp.headers)


def fetch_all_rows(base_url: str, service_key: str, table: str) -> list[dict[str, Any]]:
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Accept": "application/json",
    }
    rows: list[dict[str, Any]] = []
    page_size = 1000
    offset = 0
    while True:
        req_headers = {**headers, "Range": f"{offset}-{offset + page_size - 1}"}
        url = f"{base_url}/rest/v1/{urllib.parse.quote(table)}?select=*"
        raw, _ = api_request(url, req_headers)
        batch = json.loads(raw.decode("utf-8"))
        if not batch:
            break
        rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return rows


def is_valid_image_bytes(raw: bytes) -> bool:
    head = raw[:16]
    if head.startswith(b"RIFF") and b"WEBP" not in head:
        return False
    return any(head.startswith(p) for p in IMAGE_MAGIC_PREFIXES)


def resolve_and_download_image(
    img_url: str,
    *,
    table: str,
    row_id: str,
    supabase_url: str,
    service_key: str,
    uploads_dir: Path,
    frontend_public_dir: Path,
    dry_run: bool,
) -> tuple[str, str]:
    """Garante que imagem externa/Supabase esteja salva localmente e retorna (local_url, status)."""
    clean = (img_url or "").strip()
    if not clean:
        return "", "empty"

    if clean.startswith("/images/") or clean.startswith("/pwa-"):
        target = frontend_public_dir / clean.lstrip("/")
        return clean, "local_public_ok" if target.exists() else "local_public_missing"

    if clean.startswith("/uploads/"):
        rel = clean[len("/uploads/"):]
        target = uploads_dir / rel
        return clean, "local_upload_ok" if target.exists() else "local_upload_missing"

    storage_prefix = f"{supabase_url.rstrip('/')}/storage/v1/object/public/"
    decoded = urllib.parse.unquote(clean)
    if decoded.startswith(storage_prefix):
        sub_path = decoded[len(storage_prefix):]
        parts = sub_path.split("/", 1)
        if len(parts) == 2:
            bucket, obj_path = parts
            if bucket in ("produtos", "promocoes"):
                local_rel = f"/uploads/{bucket}/{obj_path}"
                dest = uploads_dir / bucket / obj_path
                if dest.exists() and dest.stat().st_size > 0:
                    return local_rel, "cached"
                if dry_run:
                    return local_rel, "would_download"
                encoded_obj = "/".join(urllib.parse.quote(p) for p in obj_path.split("/"))
                priv_url = f"{supabase_url.rstrip('/')}/storage/v1/object/{urllib.parse.quote(bucket)}/{encoded_obj}"
                raw, _ = api_request(
                    priv_url,
                    {"apikey": service_key, "Authorization": f"Bearer {service_key}"},
                )
                if not is_valid_image_bytes(raw):
                    raise ValueError(f"Imagem invalida recebida de {priv_url}")
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(raw)
                return local_rel, "downloaded"

    if clean.startswith("http://") or clean.startswith("https://"):
        parsed_name = Path(urllib.parse.urlparse(clean).path).name or f"{row_id}.jpg"
        safe_name = f"{table}_{row_id}_{parsed_name}"
        local_rel = f"/uploads/external/{safe_name}"
        dest = uploads_dir / "external" / safe_name
        if dest.exists() and dest.stat().st_size > 0:
            return local_rel, "cached"
        if dry_run:
            return local_rel, "would_download"
        raw, _ = api_request(clean, {"User-Agent": "VaiperDeltaSync/1.0"})
        if not is_valid_image_bytes(raw):
            raise ValueError(f"URL externa nao e imagem valida: {clean}")
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(raw)
        return local_rel, "downloaded"

    return clean, "unchanged"


def merge_variacoes_mode(
    prod_name: str,
    remote_variacoes: Any,
    existing_variacoes: Any,
) -> list[Any]:
    if not isinstance(remote_variacoes, list):
        return []

    existing_modes_by_id: dict[str, str] = {}
    existing_modes_by_name: dict[str, str] = {}
    if isinstance(existing_variacoes, list):
        for grp in existing_variacoes:
            if isinstance(grp, dict) and grp.get("modo_selecao") in ("single", "combo", "multi_unit"):
                if grp.get("id"):
                    existing_modes_by_id[str(grp["id"])] = grp["modo_selecao"]
                if grp.get("nome"):
                    existing_modes_by_name[str(grp["nome"]).strip().lower()] = grp["modo_selecao"]

    name_lower = (prod_name or "").lower()
    is_single_product = any(kw in name_lower for kw in SINGLE_KEYWORDS)

    merged: list[Any] = []
    for grp in remote_variacoes:
        if not isinstance(grp, dict):
            merged.append(grp)
            continue
        grp_copy = dict(grp)
        if grp_copy.get("modo_selecao") not in ("single", "combo", "multi_unit"):
            preserved = existing_modes_by_id.get(str(grp_copy.get("id") or "")) or existing_modes_by_name.get(
                str(grp_copy.get("nome") or "").strip().lower()
            )
            if preserved:
                grp_copy["modo_selecao"] = preserved
            else:
                active_opts = [
                    o for o in (grp_copy.get("opcoes") or []) if isinstance(o, dict) and o.get("ativo", True)
                ]
                max_val = int(grp_copy.get("max") or 1)
                if max_val > 1:
                    grp_copy["modo_selecao"] = "combo"
                elif not is_single_product and len(active_opts) >= 2:
                    grp_copy["modo_selecao"] = "multi_unit"
                else:
                    grp_copy["modo_selecao"] = "single"
        merged.append(grp_copy)
    return merged


def parse_dt(value: Any) -> datetime | None:
    if value is None or isinstance(value, datetime):
        return value
    raw = str(value).strip()
    if not raw:
        return None
    return datetime.fromisoformat(raw.replace("Z", "+00:00"))


def parse_time(value: Any) -> Any:
    if value is None:
        return None
    from datetime import time as dt_time
    if isinstance(value, dt_time):
        return value
    parts = [int(p) for p in str(value).split(":")]
    return dt_time(parts[0], parts[1], parts[2] if len(parts) > 2 else 0)


def parse_uuid(value: Any) -> uuid.UUID | None:
    if value is None:
        return None
    if isinstance(value, uuid.UUID):
        return value
    return uuid.UUID(str(value))


def parse_decimal(value: Any) -> Decimal | None:
    if value is None:
        return None
    return Decimal(str(value))


async def run_delta_sync(args: argparse.Namespace) -> int:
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

    tables_to_sync = list(CATALOG_TABLES)
    if not args.catalog_only:
        tables_to_sync.extend(ORDER_TABLES)

    print(f"=== Delta Sync Supabase -> Postgres ({'DRY-RUN' if args.dry_run else 'APLICANDO'}) ===")
    remote_data: dict[str, list[dict[str, Any]]] = {}
    for table in tables_to_sync:
        rows = fetch_all_rows(supabase_url, service_key, table)
        remote_data[table] = rows
        print(f"  [SUPABASE] {table}: {len(rows)} registros")

    conn = await asyncpg.connect(db_url)
    try:
        existing_prods = await conn.fetch("SELECT id, variacoes, imagem_url FROM public.produtos")
        existing_prod_map = {str(r["id"]): dict(r) for r in existing_prods}

        downloaded_images = 0
        would_download_images = 0
        new_products: list[str] = []
        updated_product_images: list[str] = []

        # 1. Resolve images before transaction
        for table in ("produtos", "promocoes"):
            for row in remote_data.get(table, []):
                orig_url = (row.get("imagem_url") or "").strip()
                resolved_url, img_status = resolve_and_download_image(
                    orig_url,
                    table=table,
                    row_id=str(row["id"]),
                    supabase_url=supabase_url,
                    service_key=service_key,
                    uploads_dir=uploads_dir,
                    frontend_public_dir=frontend_public_dir,
                    dry_run=args.dry_run,
                )
                row["_resolved_imagem_url"] = resolved_url
                if img_status == "downloaded":
                    downloaded_images += 1
                elif img_status == "would_download":
                    would_download_images += 1
                if table == "produtos":
                    prev = existing_prod_map.get(str(row["id"]))
                    if prev is None:
                        new_products.append(f"{row.get('nome')} ({img_status}: {resolved_url or 'sem foto'})")
                    elif (prev.get("imagem_url") or "") != resolved_url:
                        updated_product_images.append(f"{row.get('nome')}: {prev.get('imagem_url')} -> {resolved_url}")

        print(
            f"  [MIDIA] Novas imagens baixadas: {downloaded_images} | A baixar: {would_download_images} | "
            f"Produtos novos: {len(new_products)} | Fotos divergentes encontradas: {len(updated_product_images)}"
        )
        for new_line in new_products:
            print(f"    [NOVO] {new_line}")
        for diff_line in updated_product_images:
            print(f"    [FOTO] {diff_line}")

        if args.dry_run:
            print("[DRY-RUN] Nenhuma alteracao aplicada no banco.")
            return 0

        async with conn.transaction():
            if "categorias" in remote_data:
                for r in remote_data["categorias"]:
                    await conn.execute(
                        """
                        INSERT INTO public.categorias (id, nome, ordem, created_at)
                        VALUES ($1, $2, $3, COALESCE($4, now()))
                        ON CONFLICT (id) DO UPDATE SET
                            nome = EXCLUDED.nome,
                            ordem = EXCLUDED.ordem
                        """,
                        parse_uuid(r["id"]),
                        r["nome"],
                        int(r.get("ordem") or 0),
                        parse_dt(r.get("created_at")),
                    )

            if "produtos" in remote_data:
                for r in remote_data["produtos"]:
                    prev_var = existing_prod_map.get(str(r["id"]), {}).get("variacoes")
                    if isinstance(prev_var, str):
                        prev_var = json.loads(prev_var)
                    merged_var = merge_variacoes_mode(r["nome"], r.get("variacoes"), prev_var)
                    await conn.execute(
                        """
                        INSERT INTO public.produtos (
                            id, nome, descricao, valor, valor_promocional, categoria, categoria_id,
                            badge, imagem_url, puffs, ordem, especificacoes, variacoes, ativo, created_at
                        )
                        VALUES (
                            $1, $2, $3, $4, $5, $6, $7,
                            $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14, COALESCE($15, now())
                        )
                        ON CONFLICT (id) DO UPDATE SET
                            nome = EXCLUDED.nome,
                            descricao = EXCLUDED.descricao,
                            valor = EXCLUDED.valor,
                            valor_promocional = EXCLUDED.valor_promocional,
                            categoria = EXCLUDED.categoria,
                            categoria_id = EXCLUDED.categoria_id,
                            badge = EXCLUDED.badge,
                            imagem_url = EXCLUDED.imagem_url,
                            puffs = EXCLUDED.puffs,
                            ordem = EXCLUDED.ordem,
                            especificacoes = EXCLUDED.especificacoes,
                            variacoes = EXCLUDED.variacoes,
                            ativo = EXCLUDED.ativo
                        """,
                        parse_uuid(r["id"]),
                        r["nome"],
                        r.get("descricao"),
                        parse_decimal(r["valor"]),
                        parse_decimal(r.get("valor_promocional")),
                        r["categoria"],
                        parse_uuid(r.get("categoria_id")),
                        r.get("badge"),
                        r.get("_resolved_imagem_url", ""),
                        r.get("puffs"),
                        int(r.get("ordem") or 0),
                        json.dumps(r.get("especificacoes") or {}, ensure_ascii=False),
                        json.dumps(merged_var, ensure_ascii=False),
                        bool(r.get("ativo", True)),
                        parse_dt(r.get("created_at")),
                    )

            if "cupons" in remote_data:
                for r in remote_data["cupons"]:
                    await conn.execute(
                        """
                        INSERT INTO public.cupons (id, codigo, porcentagem_desconto, ativo, validade)
                        VALUES ($1, $2, $3, $4, $5)
                        ON CONFLICT (id) DO UPDATE SET
                            codigo = EXCLUDED.codigo,
                            porcentagem_desconto = EXCLUDED.porcentagem_desconto,
                            ativo = EXCLUDED.ativo,
                            validade = EXCLUDED.validade
                        """,
                        parse_uuid(r["id"]),
                        r["codigo"],
                        int(r["porcentagem_desconto"]),
                        bool(r.get("ativo", True)),
                        parse_dt(r.get("validade")),
                    )

            if "motoboys" in remote_data:
                for r in remote_data["motoboys"]:
                    await conn.execute(
                        """
                        INSERT INTO public.motoboys (id, nome, telefone, ativo)
                        VALUES ($1, $2, $3, $4)
                        ON CONFLICT (id) DO UPDATE SET
                            nome = EXCLUDED.nome,
                            telefone = EXCLUDED.telefone,
                            ativo = EXCLUDED.ativo
                        """,
                        parse_uuid(r["id"]),
                        r["nome"],
                        r["telefone"],
                        bool(r.get("ativo", True)),
                    )

            if "taxas_frete" in remote_data:
                for r in remote_data["taxas_frete"]:
                    await conn.execute(
                        """
                        INSERT INTO public.taxas_frete (id, bairro, valor, created_at)
                        VALUES ($1, $2, $3, COALESCE($4, now()))
                        ON CONFLICT (id) DO UPDATE SET
                            bairro = EXCLUDED.bairro,
                            valor = EXCLUDED.valor
                        """,
                        parse_uuid(r["id"]),
                        r["bairro"],
                        parse_decimal(r["valor"]),
                        parse_dt(r.get("created_at")),
                    )

            if "promocoes" in remote_data:
                for r in remote_data["promocoes"]:
                    await conn.execute(
                        """
                        INSERT INTO public.promocoes (
                            id, titulo, descricao, link_destino, secao, imagem_url, produtos_ids,
                            ativo, card_tipo, card_produto_id, card_titulo, card_subtitulo, created_at
                        )
                        VALUES (
                            $1, $2, $3, $4, $5, $6, $7::jsonb,
                            $8, $9, $10, $11, $12, COALESCE($13, now())
                        )
                        ON CONFLICT (id) DO UPDATE SET
                            titulo = EXCLUDED.titulo,
                            descricao = EXCLUDED.descricao,
                            link_destino = EXCLUDED.link_destino,
                            secao = EXCLUDED.secao,
                            imagem_url = EXCLUDED.imagem_url,
                            produtos_ids = EXCLUDED.produtos_ids,
                            ativo = EXCLUDED.ativo,
                            card_tipo = EXCLUDED.card_tipo,
                            card_produto_id = EXCLUDED.card_produto_id,
                            card_titulo = EXCLUDED.card_titulo,
                            card_subtitulo = EXCLUDED.card_subtitulo
                        """,
                        parse_uuid(r["id"]),
                        r.get("titulo"),
                        r.get("descricao"),
                        r.get("link_destino"),
                        r.get("secao"),
                        r.get("_resolved_imagem_url"),
                        json.dumps(r.get("produtos_ids") or [], ensure_ascii=False),
                        bool(r.get("ativo", True)),
                        r.get("card_tipo") or "custom",
                        parse_uuid(r.get("card_produto_id")),
                        r.get("card_titulo"),
                        r.get("card_subtitulo"),
                        parse_dt(r.get("created_at")),
                    )

            if "configuracoes_loja" in remote_data:
                for r in remote_data["configuracoes_loja"]:
                    await conn.execute(
                        """
                        INSERT INTO public.configuracoes_loja (
                            id, banner_primeira_compra_ativo, texto_banner, chave_pix,
                            horario_abertura, horario_fechamento, dias_funcionamento, pedido_minimo
                        )
                        VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)
                        ON CONFLICT (id) DO UPDATE SET
                            banner_primeira_compra_ativo = EXCLUDED.banner_primeira_compra_ativo,
                            texto_banner = EXCLUDED.texto_banner,
                            chave_pix = EXCLUDED.chave_pix,
                            horario_abertura = EXCLUDED.horario_abertura,
                            horario_fechamento = EXCLUDED.horario_fechamento,
                            dias_funcionamento = EXCLUDED.dias_funcionamento,
                            pedido_minimo = EXCLUDED.pedido_minimo
                        """,
                        int(r.get("id") or 1),
                        bool(r.get("banner_primeira_compra_ativo", True)),
                        r.get("texto_banner") or "Ganhe 10% OFF na sua primeira compra!",
                        r.get("chave_pix") or "21967085812",
                        parse_time(r.get("horario_abertura") or "11:00:00"),
                        parse_time(r.get("horario_fechamento") or "23:00:00"),
                        json.dumps(r.get("dias_funcionamento") or [0, 1, 2, 3, 4, 5, 6]),
                        parse_decimal(r.get("pedido_minimo") or 0),
                    )

            if not args.catalog_only and "pedidos" in remote_data:
                for r in remote_data["pedidos"]:
                    await conn.execute(
                        """
                        INSERT INTO public.pedidos (
                            id, codigo_pedido, cliente_nome, cliente_telefone, bairro,
                            endereco_completo, metodo_pagamento, subtotal, taxa_entrega, total,
                            cupom_aplicado, is_agendado, status, motoboy_id, created_at,
                            origem, loja_codigo, desconto, troco_para
                        )
                        VALUES (
                            $1, $2, $3, $4, $5,
                            $6, $7, $8, $9, $10,
                            $11, $12, $13, $14, COALESCE($15, now()),
                            'SITE', 'vaiper', 0, NULL
                        )
                        ON CONFLICT (id) DO UPDATE SET
                            codigo_pedido = EXCLUDED.codigo_pedido,
                            cliente_nome = EXCLUDED.cliente_nome,
                            cliente_telefone = EXCLUDED.cliente_telefone,
                            bairro = EXCLUDED.bairro,
                            endereco_completo = EXCLUDED.endereco_completo,
                            metodo_pagamento = EXCLUDED.metodo_pagamento,
                            subtotal = EXCLUDED.subtotal,
                            taxa_entrega = EXCLUDED.taxa_entrega,
                            total = EXCLUDED.total,
                            cupom_aplicado = EXCLUDED.cupom_aplicado,
                            is_agendado = EXCLUDED.is_agendado,
                            status = EXCLUDED.status,
                            motoboy_id = EXCLUDED.motoboy_id
                        """,
                        parse_uuid(r["id"]),
                        int(r["codigo_pedido"]),
                        r["cliente_nome"],
                        r["cliente_telefone"],
                        r["bairro"],
                        r["endereco_completo"],
                        r["metodo_pagamento"],
                        parse_decimal(r.get("subtotal")),
                        parse_decimal(r.get("taxa_entrega")),
                        parse_decimal(r.get("total")),
                        r.get("cupom_aplicado"),
                        bool(r.get("is_agendado", False)),
                        r.get("status") or "RECEBIDO",
                        parse_uuid(r.get("motoboy_id")),
                        parse_dt(r.get("created_at")),
                    )

            if not args.catalog_only and "itens_pedido" in remote_data:
                for r in remote_data["itens_pedido"]:
                    await conn.execute(
                        """
                        INSERT INTO public.itens_pedido (
                            id, pedido_id, produto_id, quantidade, preco_unitario, variacoes, observacao
                        )
                        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
                        ON CONFLICT (id) DO UPDATE SET
                            pedido_id = EXCLUDED.pedido_id,
                            produto_id = EXCLUDED.produto_id,
                            quantidade = EXCLUDED.quantidade,
                            preco_unitario = EXCLUDED.preco_unitario,
                            variacoes = EXCLUDED.variacoes,
                            observacao = EXCLUDED.observacao
                        """,
                        parse_uuid(r["id"]),
                        parse_uuid(r["pedido_id"]),
                        parse_uuid(r["produto_id"]),
                        int(r["quantidade"]),
                        parse_decimal(r["preco_unitario"]),
                        json.dumps(r.get("variacoes") or [], ensure_ascii=False),
                        r.get("observacao"),
                    )

            await conn.execute(
                "SELECT setval(pg_get_serial_sequence('public.pedidos', 'codigo_pedido'), "
                "COALESCE((SELECT MAX(codigo_pedido) FROM public.pedidos), 1), true);"
            )

        print("=== Delta Sync aplicado com sucesso! ===")
        return 0
    finally:
        await conn.close()


def main() -> int:
    parser = argparse.ArgumentParser(description="Delta Sync Zero-Loss Supabase -> Postgres")
    parser.add_argument("--catalog-only", action="store_true", help="Sincroniza apenas catalogo e configuracoes")
    parser.add_argument("--dry-run", action="store_true", help="Nao grava no banco nem baixa arquivos")
    args = parser.parse_args()
    return asyncio.run(run_delta_sync(args))


if __name__ == "__main__":
    raise SystemExit(main())
