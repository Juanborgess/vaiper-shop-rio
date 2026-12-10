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


def _cache_key(product_name: str) -> str:
    norm = _WHITESPACE_RE.sub(" ", (product_name or "").strip().lower())
    digest = hashlib.sha256(norm.encode("utf-8")).hexdigest()[:24]
    return f"vaiper:web_specs:{digest}"


def _sanitize_commercial_claims(raw_text: str) -> str:
    """Remove mencoes de preco/moeda da web para evitar contaminacao comercial."""
    cleaned = _PRICE_RE.sub("[preco removido]", raw_text or "")
    cleaned = _WHITESPACE_RE.sub(" ", cleaned).strip()
    return cleaned[:900]


async def _default_web_fetcher(product_name: str) -> str:
    """Busca leve de ficha tecnica na web (DuckDuckGo Instant Answer + HTML lite)."""
    query = f"{product_name} especificacoes bateria nicotina recarregavel usb-c puffs"
    snippets: list[str] = []

    async with httpx.AsyncClient(
        timeout=8.0,
        follow_redirects=True,
        headers={"User-Agent": "Mozilla/5.0 (compatible; VaiperSpecsBot/1.0)"},
    ) as client:
        try:
            resp = await client.get(
                "https://api.duckduckgo.com/",
                params={"q": query, "format": "json", "no_html": 1, "skip_disambig": 1},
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

        if not snippets:
            try:
                html_resp = await client.get(
                    "https://html.duckduckgo.com/html/",
                    params={"q": query},
                )
                if html_resp.status_code == 200 and html_resp.text:
                    matches = re.findall(
                        r'class="result__snippet"[^>]*>(.*?)</a>',
                        html_resp.text,
                        flags=re.IGNORECASE | re.DOTALL,
                    )
                    for match in matches[:3]:
                        text_only = html.unescape(_HTML_TAG_RE.sub(" ", match))
                        text_only = _WHITESPACE_RE.sub(" ", text_only).strip()
                        if text_only:
                            snippets.append(text_only)
            except Exception as exc:
                logger.debug("DuckDuckGo HTML lite indisponivel: %s", exc)

    return " | ".join(snippets)


async def fetch_product_specs_web(
    product_name: str,
    *,
    settings: Settings | None = None,
    fetcher: WebSpecsFetcher | None = None,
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
        active_fetcher = fetcher or _default_web_fetcher
        raw_specs = await active_fetcher(product_name)
    except Exception as exc:
        logger.warning("Falha na busca web de specs para '%s': %s", product_name, exc)
        raw_specs = ""

    sanitized = _sanitize_commercial_claims(raw_specs)
    found = bool(sanitized)

    result = {
        "found": found,
        "cached": False,
        "product_query": product_name,
        "technical_specs": sanitized if found else None,
        "rule_notice": (
            "Use estas informacoes APENAS para duvidas tecnicas (bateria, USB-C, nicotina, tela, modo boost). "
            "PROIBIDO mencionar preco, promocao, estoque ou sabores da web — dados comerciais vem 100% do banco da loja."
            if found
            else (
                "Nao foi encontrada fonte tecnica confiavel na web. "
                "NAO invente especificacoes: informe com honestidade ao cliente que nao tem esse detalhe tecnico "
                "confirmado no momento ou ofereca chamar um atendente."
            )
        ),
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
