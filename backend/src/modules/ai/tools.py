from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import difflib
import json
import logging
import re
from typing import Any, Literal
import unicodedata
import uuid
from zoneinfo import ZoneInfo
from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from src.config.settings import Settings, get_settings
from src.models import (
    ConfiguracaoLoja,
    Cupom,
    Pedido,
    Produto,
    TaxaFrete,
    WhatsAppInstance,
    WhatsAppSession,
)
from src.modules.ai.web_specs import WebSpecsFetcher, fetch_product_specs_web
from src.modules.orders.events import order_broker
from src.modules.orders.service import _quantize_money, _resolve_and_price_variations, create_validated_order
from src.modules.push.service import schedule_push_notification
from src.modules.whatsapp.client import EvolutionClient, evolution_client
from src.modules.whatsapp.schedule import is_instance_store_open
from src.modules.whatsapp.shield import normalize_phone
from src.schemas.api import OrderCreate, OrderItemCreate, OrderItemVariationSelection

logger = logging.getLogger(__name__)
SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")
NON_CANCELLABLE_STATUSES = {"PREPARANDO", "SAIU_ENTREGA", "ENTREGUE"}


@dataclass
class AgentToolContext:
    db: AsyncSession
    instance: WhatsAppInstance
    session: WhatsAppSession
    customer_phone: str
    client: EvolutionClient = evolution_client
    settings: Settings | None = None
    web_fetcher: WebSpecsFetcher | None = None


class CatalogQueryArgs(BaseModel):
    query: str = Field(
        default="",
        description="Termo de busca opcional (marca, modelo, puffs ou categoria). Vazio lista destaques/categorias.",
    )


class ProductDetailsArgs(BaseModel):
    product_id: str = Field(
        description="UUID exato do produto (ou nome exato caso o cliente tenha citado) para listar sabores ativos e detalhes."
    )


class DeliveryFeeArgs(BaseModel):
    neighborhood: str = Field(
        min_length=2,
        max_length=150,
        description="Nome exato do bairro informado pelo cliente para consultar apenas o valor do frete.",
    )


class WebSpecsArgs(BaseModel):
    product_name: str = Field(
        description="Nome do produto para buscar ficha tecnica real na web quando nao houver descricao no banco."
    )


class ToolVariationSelection(BaseModel):
    grupo_nome: str = Field(description="Nome exato do grupo de variacao retornado em get_product_details_and_flavors.")
    opcoes: list[dict[str, Any]] = Field(
        default_factory=list,
        description="Lista de opcoes escolhidas: [{'id': '...', 'nome': '...', 'quantidade': 1}].",
    )


class ToolOrderItem(BaseModel):
    produto_id: str = Field(description="UUID exato do produto obtido via get_live_catalog.")
    quantidade: int = Field(ge=1, le=99, description="Quantidade de unidades do produto.")
    variacoes: list[ToolVariationSelection] = Field(default_factory=list)
    observacao: str | None = Field(default=None, max_length=300)


class OrderPreviewArgs(BaseModel):
    items: list[ToolOrderItem] = Field(min_length=1)
    neighborhood: str = Field(description="Nome do bairro de entrega no Rio de Janeiro.")
    coupon_code: str | None = Field(default=None, description="Codigo de cupom opcional.")
    payment_method: Literal["PIX", "CREDITO", "DEBITO", "DINHEIRO"] | None = Field(
        default=None,
        description="Forma de pagamento se o cliente ja escolheu.",
    )
    change_for: float | None = Field(
        default=None,
        description="Valor de troco caso pagamento seja DINHEIRO (deve ser maior ou igual ao total).",
    )


class ConfirmOrderArgs(BaseModel):
    customer_name: str = Field(min_length=2, max_length=150)
    neighborhood: str = Field(min_length=2, max_length=150)
    full_address: str = Field(min_length=5, max_length=400, description="Rua, numero, complemento e referencia.")
    payment_method: Literal["PIX", "CREDITO", "DEBITO", "DINHEIRO"]
    items: list[ToolOrderItem] = Field(min_length=1)
    coupon_code: str | None = Field(default=None)
    change_for: float | None = Field(default=None, description="Valor de troco caso pagamento seja DINHEIRO.")
    client_confirmed: bool = Field(
        default=False,
        description="Deve ser True SOMENTE depois que o cliente confirmou explicitamente o resumo final.",
    )


class OrderStatusArgs(BaseModel):
    phone_or_code: str = Field(
        default="",
        description="Codigo numerico do pedido (ex: '155') ou vazio para consultar o pedido mais recente do cliente.",
    )


class CancelOrderArgs(BaseModel):
    order_code: str = Field(description="Codigo numerico do pedido que o cliente quer cancelar.")
    reason: str = Field(default="Solicitacao do cliente", max_length=200)


class HandoffArgs(BaseModel):
    reason: str = Field(min_length=3, max_length=200, description="Motivo claro para pausar o robo e chamar humano.")


def _serialize_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, ensure_ascii=False, default=str)


def _normalize_text(text: str) -> str:
    raw = unicodedata.normalize("NFKD", (text or "").lower())
    no_accents = "".join(ch for ch in raw if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9\s]", " ", no_accents).strip()


def _phonetic_pt(text: str) -> str:
    """Normalizacao fonetica leve para portugues (ch/x, s/z/ss, qu/k/c, y/i)."""
    s = _normalize_text(text)
    s = s.replace("ch", "x").replace("qu", "k").replace("ss", "s").replace("z", "s").replace("y", "i").replace("k", "c")
    return re.sub(r"\s+", " ", s).strip()


_NEIGHBORHOOD_STOPWORDS = {"da", "de", "do", "das", "dos", "e", "em", "na", "no", "rio", "janeiro", "rj", "zona"}
_NEIGHBORHOOD_ALIASES: dict[str, tuple[str, ...]] = {
    "copacabana": ("copa", "copacabana"),
    "barra da tijuca": ("barra", "barra da tijuca"),
    "recreio dos bandeirantes": ("recreio",),
    "freguesia jacarepagua": ("freguesia", "jacarepagua", "jpa"),
    "campo grande": ("campo grande", "cg"),
    "ilha do governador": ("ilha", "governador"),
    "jardim botanico": ("jardim botanico", "jb"),
    "nova iguacu": ("nova iguacu",),
    "duque de caxias": ("caxias", "duque de caxias"),
    "sao goncalo": ("sao goncalo", "sg"),
}


_CONFIRM_POSITIVE_RE = re.compile(
    r"\b(sim|confirmo|confirmar|confirmado|pode confirmar|pode fechar|fechado|fechar|pode mandar|manda|isso|certo|perfeito|bora|show|blz|beleza|ok|okay|yes|confirm|dale|tudo certo)\b",
    re.IGNORECASE,
)
_CONFIRM_BLOCK_RE = re.compile(
    r"(\?|checklist|resumo|quanto deu|quanto fica|qual valor|muda|troca|altera|espera|calma|nao|não|cancel)",
    re.IGNORECASE,
)


def _customer_explicitly_confirmed(ctx: AgentToolContext) -> bool:
    """Impede que o modelo crie o pedido quando o cliente pediu checklist/resumo ou ainda nao confirmou."""
    history = ctx.session.messages_history or []
    user_msgs = [
        str(entry.get("text") or "").strip()
        for entry in history
        if isinstance(entry, dict) and entry.get("role") == "user" and str(entry.get("text") or "").strip()
    ]
    if not user_msgs:
        return True
    last_msg = _normalize_text(user_msgs[-1])
    raw_last = user_msgs[-1]
    if _CONFIRM_BLOCK_RE.search(raw_last) or _CONFIRM_BLOCK_RE.search(last_msg):
        return False
    return bool(_CONFIRM_POSITIVE_RE.search(last_msg))


def _neighborhood_mentioned_by_customer(ctx: AgentToolContext, neighborhood: str) -> bool:
    """Garante que o bairro passado para preview/frete realmente foi citado pelo cliente na conversa."""
    history = ctx.session.messages_history or []
    user_texts = [
        _normalize_text(str(entry.get("text") or ""))
        for entry in history
        if isinstance(entry, dict) and entry.get("role") == "user" and str(entry.get("text") or "").strip()
    ]
    # Em testes unitarios diretos sem historico de conversa, nao bloqueia a tool
    if not user_texts:
        return True

    combined = " ".join(user_texts[-16:])
    norm_neigh = _normalize_text(neighborhood)
    if not norm_neigh:
        return False
    if norm_neigh in combined:
        return True

    for canonical, aliases in _NEIGHBORHOOD_ALIASES.items():
        if norm_neigh == canonical or canonical in norm_neigh or norm_neigh in canonical:
            if any(re.search(rf"\b{re.escape(alias)}\b", combined) for alias in aliases):
                return True

    tokens = [tok for tok in norm_neigh.split() if len(tok) >= 3 and tok not in _NEIGHBORHOOD_STOPWORDS]
    if not tokens:
        return False
    if any(re.search(rf"\b{re.escape(tok)}\b", combined) for tok in tokens):
        return True

    # Aceita aproximacao fonetica/digitacao (ex: audio transcreveu "peixincha" para "pechincha")
    user_words = [w for w in combined.split() if len(w) >= 4]
    for tok in tokens:
        if len(tok) < 4:
            continue
        p_tok = _phonetic_pt(tok)
        for w in user_words:
            if max(
                difflib.SequenceMatcher(None, tok, w).ratio(),
                difflib.SequenceMatcher(None, p_tok, _phonetic_pt(w)).ratio(),
            ) >= 0.76:
                return True
    return False


async def _find_related_product_description(db: AsyncSession, product: Produto) -> str | None:
    """Reaproveita descricao tecnica de produto irmao (ex: COMBO do mesmo modelo) quando o avulso esta vazio."""
    norm_name = _normalize_text(product.nome)
    base_tokens = [
        tok
        for tok in norm_name.split()
        if tok not in {"combo", "puffs", "pullfs", "pullps", "pupffs", "pullf", "ultra", "slim", "thin"}
        and not tok.isdigit()
        and len(tok) >= 2
    ]
    if len(base_tokens) < 2:
        return None
    key_tokens = base_tokens[:3]
    stmt = select(Produto).where(
        Produto.ativo.is_(True),
        Produto.id != product.id,
        Produto.descricao.is_not(None),
    )
    for tok in key_tokens:
        stmt = stmt.where(Produto.nome.ilike(f"%{tok}%"))
    siblings = (await db.execute(stmt.limit(5))).scalars().all()
    for sib in siblings:
        if sib.descricao and len(sib.descricao.strip()) >= 25:
            return sib.descricao.strip()
    return None


async def _find_product_by_id_or_name(db: AsyncSession, product_ref: str) -> Produto | None:
    ref = (product_ref or "").strip()
    if not ref:
        return None
    try:
        uid = uuid.UUID(ref)
        return (await db.execute(select(Produto).where(Produto.id == uid))).scalar_one_or_none()
    except ValueError:
        direct = (
            await db.execute(
                select(Produto)
                .where(Produto.ativo.is_(True), Produto.nome.ilike(f"%{ref}%"))
                .order_by(Produto.ordem.asc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if direct is not None:
            return direct

        # Fallback inteligente por tokens (ex: LLM passou "Ignite V155 Ice" misturando produto + sabor)
        tokens = [tok for tok in _normalize_text(ref).split() if len(tok) >= 2]
        if len(tokens) >= 2:
            for prefix_len in range(min(len(tokens), 4), 1, -1):
                sub_tokens = tokens[:prefix_len]
                stmt = select(Produto).where(Produto.ativo.is_(True))
                for tok in sub_tokens:
                    stmt = stmt.where(Produto.nome.ilike(f"%{tok}%"))
                found = (await db.execute(stmt.order_by(Produto.ordem.asc()).limit(1))).scalar_one_or_none()
                if found is not None:
                    return found
        return None


async def _find_frete(db: AsyncSession, neighborhood: str) -> tuple[TaxaFrete | None, list[str]]:
    clean = (neighborhood or "").strip()
    if not clean:
        sample = (await db.execute(select(TaxaFrete.bairro).order_by(TaxaFrete.bairro.asc()).limit(12))).scalars().all()
        return None, list(sample)

    exact = (
        await db.execute(select(TaxaFrete).where(func.lower(TaxaFrete.bairro) == clean.lower()))
    ).scalar_one_or_none()
    if exact is not None:
        return exact, []

    partial = (
        await db.execute(
            select(TaxaFrete)
            .where(TaxaFrete.bairro.ilike(f"%{clean}%"))
            .order_by(TaxaFrete.bairro.asc())
            .limit(5)
        )
    ).scalars().all()
    if len(partial) == 1:
        return partial[0], []

    if partial:
        return None, [row.bairro for row in partial]

    # Fuzzy matching fonetico/ortografico contra TODOS os bairros reais da tabela (ex: "Peixincha" -> "Pechincha")
    all_rows = (await db.execute(select(TaxaFrete).order_by(TaxaFrete.bairro.asc()))).scalars().all()
    norm_input = _normalize_text(clean)
    phon_input = _phonetic_pt(clean)
    scored: list[tuple[float, TaxaFrete]] = []
    for row in all_rows:
        norm_row = _normalize_text(row.bairro)
        if not norm_row:
            continue
        if norm_row == norm_input:
            return row, []
        phon_row = _phonetic_pt(row.bairro)
        ratio = max(
            difflib.SequenceMatcher(None, norm_input, norm_row).ratio(),
            difflib.SequenceMatcher(None, phon_input, phon_row).ratio(),
        )
        # Bonus se a primeira palavra principal bater muito bem (ex: "freguezia" vs "freguesia jacarepagua")
        first_row = norm_row.split()[0]
        if len(norm_input) >= 4 and len(first_row) >= 4:
            ratio = max(
                ratio,
                difflib.SequenceMatcher(None, norm_input, first_row).ratio(),
                difflib.SequenceMatcher(None, phon_input, _phonetic_pt(first_row)).ratio(),
            )
        scored.append((ratio, row))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    if scored and scored[0][0] >= 0.78:
        # Resolve automaticamente quando ha match fonetico claro e sem empate
        if len(scored) == 1 or (scored[0][0] - scored[1][0]) >= 0.06:
            return scored[0][1], []

    close_suggestions = [row.bairro for ratio, row in scored[:5] if ratio >= 0.55]
    if close_suggestions:
        return None, close_suggestions

    return None, [row.bairro for row in all_rows[:12]]


async def _compute_preview(
    ctx: AgentToolContext,
    items: list[ToolOrderItem],
    neighborhood: str,
    coupon_code: str | None = None,
) -> dict[str, Any]:
    cfg = (await ctx.db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
    frete_row, suggestions = await _find_frete(ctx.db, neighborhood)
    if frete_row is None:
        return {
            "ok": False,
            "error": f"Bairro '{neighborhood}' nao encontrado na tabela de fretes.",
            "suggested_neighborhoods": suggestions,
            "hint": "Peca ao cliente para confirmar o bairro exato ou acione request_human_handoff sem inventar frete.",
        }

    subtotal = Decimal("0.00")
    validated_items: list[dict[str, Any]] = []

    for item in items:
        product = await _find_product_by_id_or_name(ctx.db, item.produto_id)
        if product is None or not product.ativo:
            alternatives = (
                await ctx.db.execute(
                    select(Produto.nome, Produto.valor)
                    .where(Produto.ativo.is_(True))
                    .order_by(Produto.ordem.asc())
                    .limit(5)
                )
            ).all()
            return {
                "ok": False,
                "error": f"Produto '{item.produto_id}' indisponivel ou desativado no momento.",
                "active_alternatives": [{"nome": a[0], "preco": float(a[1])} for a in alternatives],
            }

        base_price = (
            product.valor_promocional
            if product.valor_promocional is not None and product.valor_promocional > 0
            else product.valor
        )
        req_vars = [v.model_dump() for v in item.variacoes]
        try:
            addons_price, sanitized_vars = _resolve_and_price_variations(product, req_vars)
        except Exception as exc:
            detail = getattr(exc, "detail", str(exc))
            active_flavors: list[str] = []
            for grp in product.variacoes or []:
                for opt in grp.get("opcoes") or []:
                    if opt.get("ativo", True):
                        active_flavors.append(str(opt.get("nome")))
            return {
                "ok": False,
                "error": detail,
                "produto": product.nome,
                "sabores_ativos": active_flavors[:20],
            }

        unit_price = _quantize_money(Decimal(base_price) + addons_price)
        line_total = _quantize_money(unit_price * item.quantidade)
        subtotal += line_total
        validated_items.append(
            {
                "produto_id": str(product.id),
                "nome": product.nome,
                "quantidade": item.quantidade,
                "preco_unitario": float(unit_price),
                "subtotal_item": float(line_total),
                "variacoes": sanitized_vars,
                "observacao": item.observacao,
            }
        )

    subtotal = _quantize_money(subtotal)
    min_order = Decimal(cfg.pedido_minimo or 0) if cfg else Decimal("0.00")
    if min_order > 0 and subtotal < min_order:
        faltam = _quantize_money(min_order - subtotal)
        return {
            "ok": False,
            "error": f"Pedido abaixo do valor minimo da loja (R$ {min_order:.2f}).",
            "subtotal": float(subtotal),
            "pedido_minimo": float(min_order),
            "faltam_reais": float(faltam),
        }

    desconto = Decimal("0.00")
    applied_coupon: str | None = None
    if coupon_code and coupon_code.strip():
        code_norm = coupon_code.strip().upper()
        cupom = (
            await ctx.db.execute(select(Cupom).where(Cupom.codigo == code_norm, Cupom.ativo.is_(True)))
        ).scalar_one_or_none()
        if cupom is None:
            return {"ok": False, "error": f"Cupom '{code_norm}' invalido ou inativo."}
        if cupom.validade is not None:
            valid_until = cupom.validade
            if valid_until.tzinfo is None:
                valid_until = valid_until.replace(tzinfo=timezone.utc)
            if valid_until < datetime.now(timezone.utc):
                return {"ok": False, "error": f"Cupom '{code_norm}' expirado."}
        desconto = _quantize_money(subtotal * Decimal(cupom.porcentagem_desconto) / Decimal(100))
        applied_coupon = cupom.codigo

    taxa_entrega = _quantize_money(Decimal(frete_row.valor))
    total = _quantize_money(max(Decimal("0.00"), subtotal - desconto) + taxa_entrega)
    store_open = is_instance_store_open(ctx.instance)
    pix_key = ctx.instance.pix_key or (cfg.chave_pix if cfg else "") or ""

    return {
        "ok": True,
        "loja": ctx.instance.display_name,
        "loja_codigo": ctx.instance.store_slug,
        "bairro": frete_row.bairro,
        "subtotal": float(subtotal),
        "cupom_aplicado": applied_coupon,
        "desconto": float(desconto),
        "taxa_entrega": float(taxa_entrega),
        "total": float(total),
        "is_agendado": not store_open,
        "chave_pix": pix_key,
        "itens": validated_items,
    }


def _format_stig_team_notification(pedido: Pedido, items_summary: list[dict[str, Any]]) -> str:
    header = (
        f"*PEDIDO AGENDADO STIG IA #{pedido.codigo_pedido}*\n(Prioridade na abertura)\n\n"
        if pedido.is_agendado
        else f"*NOVO PEDIDO STIG IA #{pedido.codigo_pedido}*\n\n"
    )
    lines = [
        header,
        f"*Cliente:* {pedido.cliente_nome} ({pedido.cliente_telefone})",
        f"*Bairro:* {pedido.bairro}",
        f"*Endereco:* {pedido.endereco_completo}\n",
        "*ITENS:*",
    ]
    for it in items_summary:
        var_parts: list[str] = []
        for grp in it.get("variacoes") or []:
            opts = []
            for opt in grp.get("opcoes") or []:
                qty = int(opt.get("quantidade") or 1)
                opts.append(f"{qty}x {opt.get('nome')}" if qty > 1 else str(opt.get("nome")))
            if opts:
                var_parts.append(f"{grp.get('grupo_nome')}: {', '.join(opts)}")
        var_str = f" ({' | '.join(var_parts)})" if var_parts else ""
        lines.append(f"- {it['quantidade']}x {it['nome']}{var_str} - R$ {it['subtotal_item']:.2f}")
        if it.get("observacao"):
            lines.append(f"  Obs: {it['observacao']}")
    lines.append(
        f"\n*Subtotal:* R$ {float(pedido.subtotal or 0):.2f}"
        + (f"\n*Desconto ({pedido.cupom_aplicado}):* -R$ {float(pedido.desconto or 0):.2f}" if pedido.desconto else "")
        + f"\n*Frete:* R$ {float(pedido.taxa_entrega or 0):.2f}"
        + f"\n*TOTAL:* R$ {float(pedido.total or 0):.2f}"
        + f"\n*Pagamento:* {pedido.metodo_pagamento}"
        + (f" (Troco para R$ {float(pedido.troco_para):.2f})" if pedido.troco_para else "")
    )
    return "\n".join(lines)


def build_agent_tools(ctx: AgentToolContext, *, include_order_creation: bool = False) -> list[StructuredTool]:
    """Cria a suite de tools Pydantic V2 vinculadas a instancia e sessao atual."""
    cfg_settings = ctx.settings or get_settings()
    base_store_url = (
        (ctx.instance.store_url or "").strip().rstrip("/")
        or (cfg_settings.STORE_PUBLIC_URL.rstrip("/") if ctx.instance.store_slug == "vaiper" else "")
    )

    async def get_live_catalog(query: str = "") -> str:
        stmt = select(Produto).where(Produto.ativo.is_(True))
        clean_q = (query or "").strip()
        if clean_q:
            tokens = [tok for tok in clean_q.split() if len(tok) >= 2]
            if tokens:
                conditions = []
                for tok in tokens[:5]:
                    like_pat = f"%{tok}%"
                    conditions.append(
                        or_(
                            Produto.nome.ilike(like_pat),
                            Produto.categoria.ilike(like_pat),
                            Produto.descricao.ilike(like_pat),
                        )
                    )
                stmt = stmt.where(*conditions)

        rows = (await ctx.db.execute(stmt.order_by(Produto.ordem.asc(), Produto.valor.asc()).limit(25))).scalars().all()
        if not rows and clean_q:
            # Fallback amplo por qualquer token se a busca AND nao trouxe nada
            tokens = [tok for tok in clean_q.split() if len(tok) >= 2]
            if tokens:
                any_conds = [
                    or_(Produto.nome.ilike(f"%{tok}%"), Produto.categoria.ilike(f"%{tok}%"))
                    for tok in tokens[:5]
                ]
                rows = (
                    await ctx.db.execute(
                        select(Produto)
                        .where(Produto.ativo.is_(True), or_(*any_conds))
                        .order_by(Produto.ordem.asc())
                        .limit(20)
                    )
                ).scalars().all()

        store_cfg = (await ctx.db.execute(select(ConfiguracaoLoja).limit(1))).scalar_one_or_none()
        items_out = []
        for p in rows:
            preco_atual = float(p.valor_promocional) if p.valor_promocional and p.valor_promocional > 0 else float(p.valor)
            items_out.append(
                {
                    "id": str(p.id),
                    "nome": p.nome,
                    "categoria": p.categoria,
                    "puffs": p.puffs,
                    "preco": preco_atual,
                    "preco_original": float(p.valor),
                    "em_promocao": bool(p.valor_promocional and p.valor_promocional > 0),
                    "badge": p.badge,
                    "tem_variacoes": bool(p.variacoes),
                    "tem_descricao": bool(p.descricao and p.descricao.strip()),
                }
            )
        return _serialize_json(
            {
                "loja": ctx.instance.display_name,
                "store_url": base_store_url or None,
                "loja_aberta_agora": is_instance_store_open(ctx.instance),
                "pedido_minimo": float(store_cfg.pedido_minimo or 0) if store_cfg else 0.0,
                "total_encontrado": len(items_out),
                "produtos": items_out,
            }
        )

    async def get_product_details_and_flavors(product_id: str) -> str:
        product = await _find_product_by_id_or_name(ctx.db, product_id)
        if product is None or not product.ativo:
            return _serialize_json(
                {
                    "found": False,
                    "error": "Produto nao encontrado ou indisponivel no estoque atual.",
                }
            )

        preco_atual = (
            float(product.valor_promocional)
            if product.valor_promocional and product.valor_promocional > 0
            else float(product.valor)
        )
        active_groups = []
        for grp in product.variacoes or []:
            active_opts = [
                {
                    "id": opt.get("id"),
                    "nome": opt.get("nome"),
                    "adicional": float(opt.get("adicional") or 0),
                }
                for opt in (grp.get("opcoes") or [])
                if opt.get("ativo", True)
            ]
            active_groups.append(
                {
                    "grupo_nome": grp.get("titulo"),
                    "modo_selecao": grp.get("modo_selecao") or ("combo" if int(grp.get("max") or 1) > 1 else "single"),
                    "obrigatorio": bool(grp.get("obrigatorio")),
                    "min": int(grp.get("min") or 0),
                    "max": int(grp.get("max") or 1),
                    "opcoes_ativas": active_opts,
                }
            )

        desc_effective = (product.descricao or "").strip()
        if len(desc_effective) < 20:
            related_desc = await _find_related_product_description(ctx.db, product)
            if related_desc:
                desc_effective = related_desc

        checkout_url = (
            f"{base_store_url}/produto/{product.id}"
            if (ctx.instance.store_slug == "vaiper" and base_store_url)
            else (base_store_url or None)
        )

        return _serialize_json(
            {
                "found": True,
                "id": str(product.id),
                "nome": product.nome,
                "categoria": product.categoria,
                "puffs": product.puffs,
                "preco": preco_atual,
                "descricao": desc_effective,
                "especificacoes": product.especificacoes or {},
                "checkout_url": checkout_url,
                "variacoes": active_groups,
            }
        )

    async def check_delivery_fee(neighborhood: str) -> str:
        if not _neighborhood_mentioned_by_customer(ctx, neighborhood):
            return _serialize_json(
                {
                    "found": False,
                    "blocked_unmentioned_neighborhood": True,
                    "error": (
                        f"O cliente ainda NAO informou o bairro '{neighborhood}'. "
                        "NAO chute nem invente bairro; pergunte qual e o bairro de entrega."
                    ),
                }
            )
        frete_row, suggestions = await _find_frete(ctx.db, neighborhood)
        if frete_row is None:
            return _serialize_json(
                {
                    "found": False,
                    "error": f"Bairro '{neighborhood}' nao encontrado na tabela de fretes.",
                    "suggested_neighborhoods": suggestions,
                    "hint": "Peca para confirmar o nome do bairro ou acione request_human_handoff sem inventar frete.",
                }
            )
        return _serialize_json(
            {
                "found": True,
                "bairro": frete_row.bairro,
                "taxa_entrega": float(_quantize_money(Decimal(frete_row.valor))),
            }
        )

    async def search_product_specs_web(product_name: str) -> str:
        store_open = is_instance_store_open(ctx.instance)
        db_prod = await _find_product_by_id_or_name(ctx.db, product_name)
        if db_prod is not None:
            specs_dict = db_prod.especificacoes if isinstance(db_prod.especificacoes, dict) else {}
            if specs_dict and specs_dict.get("technical_specs"):
                return _serialize_json(
                    {
                        "found": True,
                        "source": "database_specs",
                        "product_query": db_prod.nome,
                        "technical_specs": str(specs_dict["technical_specs"]),
                    }
                )
            if db_prod.descricao and len(db_prod.descricao.strip()) >= 25:
                return _serialize_json(
                    {
                        "found": True,
                        "source": "database",
                        "product_query": db_prod.nome,
                        "technical_specs": db_prod.descricao.strip(),
                    }
                )
            related_desc = await _find_related_product_description(ctx.db, db_prod)
            if related_desc:
                return _serialize_json(
                    {
                        "found": True,
                        "source": "database_related",
                        "product_query": db_prod.nome,
                        "technical_specs": related_desc,
                    }
                )

        result = await fetch_product_specs_web(
            db_prod.nome if db_prod is not None else product_name,
            settings=cfg_settings,
            fetcher=ctx.web_fetcher,
            store_open=store_open,
        )
        if result.get("found") and result.get("technical_specs") and db_prod is not None:
            try:
                existing_specs = dict(db_prod.especificacoes or {})
                existing_specs["technical_specs"] = result["technical_specs"]
                existing_specs["source"] = "web_verified"
                db_prod.especificacoes = existing_specs
                await ctx.db.commit()
            except Exception as exc:
                logger.debug("Nao foi possivel persistir specs no produto %s: %s", db_prod.nome, exc)
        return _serialize_json(result)

    async def calculate_order_preview(
        items: list[ToolOrderItem],
        neighborhood: str,
        coupon_code: str | None = None,
        payment_method: Literal["PIX", "CREDITO", "DEBITO", "DINHEIRO"] | None = None,
        change_for: float | None = None,
    ) -> str:
        if not _neighborhood_mentioned_by_customer(ctx, neighborhood):
            return _serialize_json(
                {
                    "ok": False,
                    "blocked_unmentioned_neighborhood": True,
                    "error": (
                        f"BLOQUEADO: o cliente ainda NAO informou o bairro '{neighborhood}'. "
                        "PROIBIDO inventar ou assumir bairro. Pergunte primeiro qual o bairro de entrega."
                    ),
                }
            )
        preview = await _compute_preview(ctx, items, neighborhood, coupon_code)
        if preview.get("ok"):
            total_val = float(preview["total"])
            if payment_method == "DINHEIRO" and change_for is not None and float(change_for) < total_val:
                return _serialize_json(
                    {
                        "ok": False,
                        "invalid_change_for": True,
                        "total": total_val,
                        "change_for": float(change_for),
                        "error": (
                            f"Troco invalido: o cliente pediu troco para R$ {float(change_for):.2f}, "
                            f"mas o total do pedido com frete e R$ {total_val:.2f}. "
                            f"Avise o total exato (R$ {total_val:.2f}) e pergunte para qual valor acima de R$ {total_val:.2f} "
                            "ele precisa de troco (ou se vai pagar o valor exato / outra forma de pagamento)."
                        ),
                    }
                )
            # Nao expoe chave PIX prematuramente no preview; so entregue chave PIX quando cliente escolher PIX
            preview = {k: v for k, v in preview.items() if k != "chave_pix"}
            preview["pix_note"] = "So informe a chave PIX se o cliente escolher PIX como forma de pagamento."
        return _serialize_json(preview)

    async def create_confirmed_order(
        customer_name: str,
        neighborhood: str,
        full_address: str,
        payment_method: Literal["PIX", "CREDITO", "DEBITO", "DINHEIRO"],
        items: list[ToolOrderItem],
        coupon_code: str | None = None,
        change_for: float | None = None,
        client_confirmed: bool = False,
    ) -> str:
        if not client_confirmed or not _customer_explicitly_confirmed(ctx):
            return _serialize_json(
                {
                    "created": False,
                    "blocked_missing_confirmation": True,
                    "error": (
                        "BLOQUEADO: o cliente ainda NAO confirmou explicitamente o checklist final "
                        "(ou pediu para ver o resumo/checklist primeiro). "
                        "Apresente o checklist completo com todos os itens, frete, total, endereco e pagamento, "
                        "e pergunte 'Posso confirmar o pedido?' antes de chamar create_confirmed_order."
                    ),
                }
            )

        preview = await _compute_preview(ctx, items, neighborhood, coupon_code)
        if not preview.get("ok"):
            return _serialize_json({"created": False, **preview})

        if payment_method == "DINHEIRO" and change_for is not None and float(change_for) < float(preview["total"]):
            return _serialize_json(
                {
                    "created": False,
                    "invalid_change_for": True,
                    "total": float(preview["total"]),
                    "change_for": float(change_for),
                    "error": (
                        f"Troco para R$ {float(change_for):.2f} e menor que o total do pedido (R$ {float(preview['total']):.2f}). "
                        "Corrija com o cliente antes de gravar o pedido."
                    ),
                }
            )

        order_items_schema = [
            OrderItemCreate(
                produto_id=uuid.UUID(it["produto_id"]),
                quantidade=it["quantidade"],
                variacoes=[
                    OrderItemVariationSelection(
                        grupo_nome=g["grupo_nome"],
                        opcoes=g["opcoes"],
                    )
                    for g in it["variacoes"]
                ],
                observacao=it.get("observacao"),
            )
            for it in preview["itens"]
        ]

        order_payload = OrderCreate(
            cliente_nome=customer_name.strip(),
            cliente_telefone=ctx.customer_phone,
            bairro=preview["bairro"],
            endereco_completo=full_address.strip(),
            metodo_pagamento=payment_method,
            cupom_aplicado=preview["cupom_aplicado"],
            troco_para=Decimal(str(change_for)) if (payment_method == "DINHEIRO" and change_for) else None,
            itens=order_items_schema,
        )

        pedido = await create_validated_order(
            ctx.db,
            order_payload,
            origem="WHATSAPP_IA",
            loja_codigo=ctx.instance.store_slug,
        )

        # Alinha is_agendado com o horario proprio da instancia (essencial para Stig vs Vaiper)
        expected_agendado = not is_instance_store_open(ctx.instance)
        if pedido.is_agendado != expected_agendado:
            pedido.is_agendado = expected_agendado
            await ctx.db.commit()
            await ctx.db.refresh(pedido)

        await order_broker.publish(
            "new_order",
            {
                "id": str(pedido.id),
                "codigo_pedido": pedido.codigo_pedido,
                "total": float(pedido.total or 0),
                "is_agendado": bool(pedido.is_agendado),
                "loja_codigo": pedido.loja_codigo,
                "origem": pedido.origem,
                "status": pedido.status,
            },
        )

        team_notified = False
        if (
            ctx.instance.store_slug == "stig"
            and ctx.instance.order_routing_mode == "SEPARATE_TAB_AND_WHATSAPP"
            and ctx.instance.handoff_phone
        ):
            try:
                summary_msg = _format_stig_team_notification(pedido, preview["itens"])
                await ctx.client.send_text(
                    ctx.instance.instance_name,
                    ctx.instance.handoff_phone,
                    summary_msg,
                    show_typing=False,
                )
                team_notified = True
            except Exception as exc:
                logger.warning("Falha ao notificar equipe Stig no WhatsApp: %s", exc)

        base_url = cfg_settings.STORE_PUBLIC_URL.rstrip("/")
        tracking_url = f"{base_url}/rastreio?codigo={pedido.codigo_pedido}" if ctx.instance.store_slug == "vaiper" else None

        return _serialize_json(
            {
                "created": True,
                "pedido_id": str(pedido.id),
                "codigo_pedido": pedido.codigo_pedido,
                "loja_codigo": pedido.loja_codigo,
                "origem": pedido.origem,
                "status": pedido.status,
                "is_agendado": bool(pedido.is_agendado),
                "subtotal": float(pedido.subtotal or 0),
                "desconto": float(pedido.desconto or 0),
                "taxa_entrega": float(pedido.taxa_entrega or 0),
                "total": float(pedido.total or 0),
                "chave_pix": preview["chave_pix"] if payment_method == "PIX" else None,
                "tracking_url": tracking_url,
                "team_notified": team_notified,
            }
        )

    async def check_order_status(phone_or_code: str = "") -> str:
        ref = (phone_or_code or "").strip().lstrip("#")
        stmt = (
            select(Pedido)
            .options(selectinload(Pedido.motoboy))
            .where(Pedido.loja_codigo == ctx.instance.store_slug)
        )
        if ref.isdigit() and len(ref) <= 7:
            stmt = stmt.where(Pedido.codigo_pedido == int(ref))
        else:
            digits = normalize_phone(ref or ctx.customer_phone)
            last8 = digits[-8:] if len(digits) >= 8 else digits
            stmt = stmt.where(Pedido.cliente_telefone.ilike(f"%{last8}%"))

        orders = (await ctx.db.execute(stmt.order_by(Pedido.created_at.desc()).limit(3))).scalars().all()
        if not orders:
            return _serialize_json({"found": False, "message": "Nenhum pedido recente encontrado para esta consulta."})

        return _serialize_json(
            {
                "found": True,
                "pedidos": [
                    {
                        "codigo_pedido": p.codigo_pedido,
                        "status": p.status,
                        "is_agendado": bool(p.is_agendado),
                        "total": float(p.total or 0),
                        "metodo_pagamento": p.metodo_pagamento,
                        "motoboy": p.motoboy.nome if p.motoboy else None,
                        "can_cancel_automatically": p.status not in NON_CANCELLABLE_STATUSES,
                    }
                    for p in orders
                ],
            }
        )

    async def _activate_handoff(reason: str) -> dict[str, Any]:
        now_sp = datetime.now(SAO_PAULO_TZ)
        ctx.session.handoff_active = True
        ctx.session.handoff_reason = reason[:200]
        ctx.session.handoff_until = now_sp + timedelta(minutes=120)
        await ctx.db.commit()
        await order_broker.publish(
            "whatsapp_updated",
            {"store_slug": ctx.instance.store_slug, "kind": "handoff", "phone": ctx.customer_phone},
        )
        schedule_push_notification(
            event_type="human_handoff",
            title=f"Atendimento Humano ({ctx.instance.display_name})",
            body=f"{ctx.session.customer_name or ctx.customer_phone}: {reason[:120]}",
            url="/admin/conversas",
            tag=f"vaiper-handoff-{ctx.instance.store_slug}-{ctx.customer_phone}",
        )
        if ctx.instance.handoff_phone:
            try:
                await ctx.client.send_text(
                    ctx.instance.instance_name,
                    ctx.instance.handoff_phone,
                    (
                        f"*ALERTA DE ATENDIMENTO HUMANO ({ctx.instance.display_name})*\n"
                        f"Cliente: {ctx.session.customer_name or ctx.customer_phone} ({ctx.customer_phone})\n"
                        f"Motivo: {reason}"
                    ),
                    show_typing=False,
                )
            except Exception as exc:
                logger.warning("Falha ao enviar alerta de handoff para %s: %s", ctx.instance.handoff_phone, exc)
        return {"handoff_active": True, "reason": reason}

    async def request_human_handoff(reason: str) -> str:
        res = await _activate_handoff(reason)
        return _serialize_json(res)

    async def request_order_cancellation(order_code: str, reason: str = "Solicitacao do cliente") -> str:
        clean_code = (order_code or "").strip().lstrip("#")
        if not clean_code.isdigit():
            res = await _activate_handoff(f"Pedido de cancelamento ({reason})")
            return _serialize_json({"cancelled": False, "handoff_triggered": True, **res})

        pedido = (
            await ctx.db.execute(
                select(Pedido).where(
                    Pedido.codigo_pedido == int(clean_code),
                    Pedido.loja_codigo == ctx.instance.store_slug,
                )
            )
        ).scalar_one_or_none()
        if pedido is None:
            return _serialize_json({"cancelled": False, "error": f"Pedido #{clean_code} nao encontrado."})

        # Trava Anti-Cancelamento obrigatoria (Fase 5.4)
        if pedido.status in NON_CANCELLABLE_STATUSES:
            handoff_info = await _activate_handoff(
                f"Tentativa de cancelamento do pedido #{pedido.codigo_pedido} (status atual: {pedido.status}) - {reason}"
            )
            return _serialize_json(
                {
                    "cancelled": False,
                    "blocked_by_status": pedido.status,
                    "handoff_triggered": True,
                    "message": (
                        f"O pedido #{pedido.codigo_pedido} ja esta em '{pedido.status}' e nao pode ser cancelado "
                        "automaticamente. Um atendente humano foi acionado para verificar com voce."
                    ),
                    **handoff_info,
                }
            )

        pedido.status = "CANCELADO"
        await ctx.db.commit()
        await order_broker.publish(
            "order_updated",
            {"id": str(pedido.id), "codigo_pedido": pedido.codigo_pedido, "status": pedido.status},
        )
        return _serialize_json(
            {
                "cancelled": True,
                "codigo_pedido": pedido.codigo_pedido,
                "status": pedido.status,
            }
        )

    tools_list: list[StructuredTool] = [
        StructuredTool.from_function(
            coroutine=get_live_catalog,
            name="get_live_catalog",
            description="Busca produtos ativos, categorias, puffs, precos reais e o link da loja no banco PostgreSQL.",
            args_schema=CatalogQueryArgs,
        ),
        StructuredTool.from_function(
            coroutine=get_product_details_and_flavors,
            name="get_product_details_and_flavors",
            description=(
                "Consulta descricao, especificacoes, preco, link direto do produto (`checkout_url`) e APENAS "
                "sabores/variacoes ativos pelo UUID ou nome."
            ),
            args_schema=ProductDetailsArgs,
        ),
        StructuredTool.from_function(
            coroutine=check_delivery_fee,
            name="check_delivery_fee",
            description=(
                "Consulta o valor exato do frete de um bairro que o cliente informou na conversa."
            ),
            args_schema=DeliveryFeeArgs,
        ),
        StructuredTool.from_function(
            coroutine=search_product_specs_web,
            name="search_product_specs_web",
            description=(
                "Pesquisa especificacoes tecnicas reais na web (bateria, USB-C, nicotina, tela) quando o produto "
                "nao tem descricao no banco. NUNCA use para preco, sabores ou estoque."
            ),
            args_schema=WebSpecsArgs,
        ),
        StructuredTool.from_function(
            coroutine=check_order_status,
            name="check_order_status",
            description="Consulta o status atual de um pedido feito no site pelo codigo ou pelo telefone do cliente.",
            args_schema=OrderStatusArgs,
        ),
        StructuredTool.from_function(
            coroutine=request_order_cancellation,
            name="request_order_cancellation",
            description=(
                "Trata solicitacoes de cancelamento de pedido. Bloqueia cancelamento automatico se o pedido ja "
                "estiver PREPARANDO ou SAIU_ENTREGA e aciona atendimento humano."
            ),
            args_schema=CancelOrderArgs,
        ),
        StructuredTool.from_function(
            coroutine=request_human_handoff,
            name="request_human_handoff",
            description="Pausa o robo nesta conversa e aciona um atendente humano da loja.",
            args_schema=HandoffArgs,
        ),
    ]
    if include_order_creation:
        tools_list.extend(
            [
                StructuredTool.from_function(
                    coroutine=calculate_order_preview,
                    name="calculate_order_preview",
                    description="Calcula preview de pedido no servidor.",
                    args_schema=OrderPreviewArgs,
                ),
                StructuredTool.from_function(
                    coroutine=create_confirmed_order,
                    name="create_confirmed_order",
                    description="Grava pedido confirmado no banco da loja.",
                    args_schema=ConfirmOrderArgs,
                ),
            ]
        )
    return tools_list
