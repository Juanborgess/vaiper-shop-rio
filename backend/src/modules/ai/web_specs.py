from __future__ import annotations

import hashlib
import html
import json
import logging
import re
from typing import Any, Awaitable, Callable
import httpx
from redis.asyncio import Redis
from src.config.settings import Settings, get_settings

logger = logging.getLogger(__name__)

SPEC_CACHE_TTL_SECONDS = 60 * 60 * 24 * 7  # 7 dias
_MEMORY_SPEC_CACHE: dict[str, dict[str, Any]] = {}

WebSpecsFetcher = Callable[[str], Awaitable[str]]

_PRICE_RE = re.compile(r"(?:R\$|\$|US\$|BRL)\s?\d+[\d.,]*", re.IGNORECASE)
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_WHITESPACE_RE = re.compile(r"\s+")
_NOISE_TOKENS_RE = re.compile(
    r"\b(?:combo|pullfs|pullps|pupffs|pullf|unidades?)\b|/[^/]*$",
    re.IGNORECASE,
)
_BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)


def _clean_product_query(product_name: str) -> str:
    """Remove emojis, typos de cadastro e sufixos que atrapalham buscadores."""
    ascii_ish = re.sub(r"[^\w\s.\-]", " ", product_name or "")
    cleaned = _NOISE_TOKENS_RE.sub(" ", ascii_ish)
    cleaned = _WHITESPACE_RE.sub(" ", cleaned).strip()
    return cleaned or (product_name or "").strip()


def _cache_key(product_name: str) -> str:
    norm = _WHITESPACE_RE.sub(" ", _clean_product_query(product_name).lower())
    digest = hashlib.sha256(norm.encode("utf-8")).hexdigest()[:24]
    return f"vaiper:web_specs:v2:{digest}"


def _sanitize_commercial_claims(raw_text: str) -> str:
    """Remove mencoes de preco/moeda da web para evitar contaminacao comercial."""
    cleaned = _PRICE_RE.sub("[preco removido]", raw_text or "")
    cleaned = _WHITESPACE_RE.sub(" ", cleaned).strip()
    return cleaned[:900]


def _extract_html_snippets(html_body: str, patterns: list[str], limit: int = 4) -> list[str]:
    snippets: list[str] = []
    for pat in patterns:
        matches = re.findall(pat, html_body, flags=re.IGNORECASE | re.DOTALL)
        for match in matches:
            text_only = html.unescape(_HTML_TAG_RE.sub(" ", match))
            text_only = _WHITESPACE_RE.sub(" ", text_only).strip()
            if len(text_only) >= 25 and text_only not in snippets:
                snippets.append(text_only)
            if len(snippets) >= limit:
                return snippets
    return snippets


async def _default_web_fetcher(product_name: str, *, settings: Settings | None = None) -> str:
    """Busca resiliente de ficha tecnica na web (Tavily opcional -> DuckDuckGo Lite -> Bing -> DDG Instant)."""
    cfg = settings or get_settings()
    clean_name = _clean_product_query(product_name)
    query_en = f"{clean_name} disposable vape specs battery USB-C rechargeable nicotine puffs"
    query_pt = f"{clean_name} especificacoes bateria recarregavel usb-c nicotina puffs"
    snippets: list[str] = []

    async with httpx.AsyncClient(
        timeout=8.0,
        follow_redirects=True,
        headers={
            "User-Agent": _BROWSER_UA,
            "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
        },
    ) as client:
        # 1. Tavily Search API (opcional quando configurada no .env)
        if cfg.TAVILY_API_KEY:
            try:
                tavily_resp = await client.post(
                    "https://api.tavily.com/search",
                    json={
                        "api_key": cfg.TAVILY_API_KEY,
                        "query": query_en,
                        "max_results": 3,
                        "include_answer": True,
                    },
                )
                if tavily_resp.status_code == 200:
                    tdata = tavily_resp.json()
                    if tdata.get("answer"):
                        snippets.append(str(tdata["answer"]).strip())
                    for res in (tdata.get("results") or [])[:3]:
                        content = str(res.get("content") or "").strip()
                        if content:
                            snippets.append(content)
            except Exception as exc:
                logger.debug("Tavily search indisponivel: %s", exc)

        # 2. DuckDuckGo Lite (HTML compacto, muito menos bloqueio)
        if not snippets:
            for q in (query_en, query_pt):
                try:
                    lite_resp = await client.post(
                        "https://lite.duckduckgo.com/lite/",
                        data={"q": q},
                    )
                    if lite_resp.status_code == 200 and lite_resp.text:
                        found_lite = _extract_html_snippets(
                            lite_resp.text,
                            [r'class="result-snippet"[^>]*>(.*?)</td>'],
                            limit=3,
                        )
                        if found_lite:
                            snippets.extend(found_lite)
                            break
                except Exception as exc:
                    logger.debug("DuckDuckGo Lite indisponivel: %s", exc)

        # 3. Bing HTML fallback
        if not snippets:
            try:
                bing_resp = await client.get(
                    "https://www.bing.com/search",
                    params={"q": query_en},
                )
                if bing_resp.status_code == 200 and bing_resp.text:
                    found_bing = _extract_html_snippets(
                        bing_resp.text,
                        [
                            r'<div class="b_caption"[^>]*>.*?<p[^>]*>(.*?)</p>',
                            r'<p class="b_lineclamp[^"]*"[^>]*>(.*?)</p>',
                        ],
                        limit=3,
                    )
                    snippets.extend(found_bing)
            except Exception as exc:
                logger.debug("Bing HTML indisponivel: %s", exc)

        # 4. DuckDuckGo Instant Answer fallback
        if not snippets:
            try:
                resp = await client.get(
                    "https://api.duckduckgo.com/",
                    params={"q": query_pt, "format": "json", "no_html": 1, "skip_disambig": 1},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    abstract = str(data.get("AbstractText") or "").strip()
                    if abstract:
                        snippets.append(abstract)
                    for topic in (data.get("RelatedTopics") or [])[:3]:
                        if isinstance(topic, dict) and topic.get("Text"):
                            snippets.append(str(topic["Text"]).strip())
            except Exception as exc:
                logger.debug("DuckDuckGo Instant Answer indisponivel: %s", exc)

    return " | ".join(snippets)


async def fetch_product_specs_web(
    product_name: str,
    *,
    settings: Settings | None = None,
    fetcher: WebSpecsFetcher | None = None,
    store_open: bool = True,
) -> dict[str, Any]:
    """Consulta ficha tecnica real com cache Redis + fallback em memoria."""
    cfg = settings or get_settings()
    key = _cache_key(product_name)

    # 1. Tenta cache Redis
    redis_client: Redis | None = None
    try:
        redis_client = Redis.from_url(cfg.REDIS_URL, decode_responses=True, socket_connect_timeout=1.5)
        cached_raw = await redis_client.get(key)
        if cached_raw:
            cached_obj = json.loads(cached_raw)
            cached_obj["cached"] = True
            return cached_obj
    except Exception:
        redis_client = None

    if key in _MEMORY_SPEC_CACHE:
        cached_mem = dict(_MEMORY_SPEC_CACHE[key])
        cached_mem["cached"] = True
        return cached_mem

    # 2. Busca na web
    raw_specs = ""
    try:
        if fetcher is not None:
            raw_specs = await fetcher(product_name)
        else:
            raw_specs = await _default_web_fetcher(product_name, settings=cfg)
    except Exception as exc:
        logger.warning("Falha na busca web de specs para '%s': %s", product_name, exc)
        raw_specs = ""

    sanitized = _sanitize_commercial_claims(raw_specs)
    found = bool(sanitized)

    if found:
        notice = (
            "Use estas informacoes APENAS para duvidas tecnicas (bateria, USB-C, nicotina, tela, modo boost). "
            "PROIBIDO mencionar preco, promocao, estoque ou sabores da web — dados comerciais vem 100% do banco da loja."
        )
    elif not store_open:
        notice = (
            "Nao foi encontrada fonte tecnica confiavel na web e a LOJA ESTA FECHADA agora. "
            "NAO invente especificacoes e NAO ofereca chamar atendente humano imediato de madrugada. "
            "Informe com honestidade que nao tem esse detalhe tecnico confirmado no momento e ofereca "
            "agendar o pedido SEM pagamento antecipado (pagamento na entrega ou somente apos a equipe confirmar na abertura), "
            "ou mostrar outro modelo."
        )
    else:
        notice = (
            "Nao foi encontrada fonte tecnica confiavel na web. "
            "NAO invente especificacoes: informe com honestidade ao cliente que nao tem esse detalhe tecnico "
            "confirmado no momento e pergunte se prefere seguir com o pedido, ver outro modelo ou confirmar com a equipe."
        )

    result = {
        "found": found,
        "cached": False,
        "product_query": product_name,
        "technical_specs": sanitized if found else None,
        "rule_notice": notice,
    }

    if found:
        _MEMORY_SPEC_CACHE[key] = dict(result)
        if redis_client is not None:
            try:
                await redis_client.set(key, json.dumps(result, ensure_ascii=False), ex=SPEC_CACHE_TTL_SECONDS)
            except Exception:
                pass

    if redis_client is not None:
        try:
            await redis_client.aclose()
        except Exception:
            pass

    return result
