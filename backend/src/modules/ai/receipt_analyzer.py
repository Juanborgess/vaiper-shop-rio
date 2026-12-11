from __future__ import annotations

from datetime import datetime
import json
import logging
import re
from typing import Any, Awaitable, Callable
from zoneinfo import ZoneInfo
import httpx
from src.config.settings import Settings, get_settings
from src.modules.whatsapp.client import EvolutionClient, evolution_client

logger = logging.getLogger(__name__)
SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")

VisionCaller = Callable[[str, str, str], Awaitable[dict[str, Any]]]

_SCHEDULED_KEYWORDS = (
    "agendado",
    "agendamento",
    "programado",
    "data agendada",
    "pagamento agendado",
    "transferencia agendada",
    "pix agendado",
    "scheduled",
)

_VISION_PROMPT = (
    "Analise esta imagem enviada por um cliente no WhatsApp de uma loja. "
    "Responda EXCLUSIVAMENTE um JSON valido (sem markdown, sem texto fora do JSON) com estas chaves:\n"
    "{\n"
    '  "is_pix_receipt": true ou false,\n'
    '  "is_scheduled": true ou false (true se aparecer AGENDADO, AGENDAMENTO, PROGRAMADO ou data futura),\n'
    '  "status_detected": "CONCLUIDO" | "AGENDADO" | "PENDENTE" | "CANCELADO" | "ILEGIVEL" | "NAO_E_COMPROVANTE",\n'
    '  "amount": numero decimal (ex: 199.00) ou null,\n'
    '  "recipient_name_or_key": string com nome ou chave PIX do destinatario se visivel, ou null,\n'
    '  "transaction_date": string com data/hora se visivel, ou null,\n'
    '  "suspicion_flags": lista de strings com alertas (ex: "comprovante cortado", "fonte inconsistente", "sem codigo autenticacao"),\n'
    '  "image_description": resumo curto em portugues do que aparece na imagem (max 140 chars)\n'
    "}"
)


def _strip_digits(val: str | None) -> str:
    return re.sub(r"\D", "", val or "")


def _parse_json_object(raw_text: str) -> dict[str, Any]:
    text = (raw_text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            return parsed
    except Exception:
        pass
    match = re.search(r"\{.*\}", text, flags=re.DOTALL)
    if match:
        try:
            parsed = json.loads(match.group(0))
            if isinstance(parsed, dict):
                return parsed
        except Exception:
            pass
    return {}


async def _default_vision_caller(
    image_b64: str,
    mime_type: str,
    prompt: str,
    *,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Chama endpoint de visao: OpenAI GPT-4o-mini (producao), Gemini Vision (gratuito) ou Groq."""
    cfg = settings or get_settings()
    provider = (cfg.AI_PROVIDER or "groq").strip().lower()
    clean_b64 = image_b64.split(",", 1)[-1].strip()
    clean_mime = mime_type or "image/jpeg"

    # 1. OpenAI Vision (prioritario quando AI_PROVIDER=openai ou chave OpenAI configurada)
    if (provider == "openai" and cfg.OPENAI_API_KEY) or (not cfg.GEMINI_API_KEY and cfg.OPENAI_API_KEY):
        endpoint = "https://api.openai.com/v1/chat/completions"
        api_key = cfg.OPENAI_API_KEY
        model = cfg.AI_MODEL_OPENAI
        return await _call_openai_compat_vision(endpoint, api_key, model, clean_b64, clean_mime, prompt)

    # 2. Google Gemini Vision (free tier com visao nativa)
    if cfg.GEMINI_API_KEY:
        model = cfg.AI_MODEL_GEMINI or "gemini-2.5-flash-lite"
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": clean_mime, "data": clean_b64}},
                    ]
                }
            ],
            "generationConfig": {"temperature": 0.0, "maxOutputTokens": 450},
        }
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, params={"key": cfg.GEMINI_API_KEY}, json=payload)
            resp.raise_for_status()
            data = resp.json()
        candidates = data.get("candidates") or []
        content = ""
        if candidates and isinstance(candidates[0], dict):
            parts = ((candidates[0].get("content") or {}).get("parts")) or []
            content = "\n".join(str(p.get("text") or "") for p in parts if isinstance(p, dict))
        return _parse_json_object(content)

    # 3. Fallback Groq (caso a conta tenha modelo de visao habilitado)
    if cfg.GROQ_API_KEY:
        endpoint = "https://api.groq.com/openai/v1/chat/completions"
        return await _call_openai_compat_vision(
            endpoint, cfg.GROQ_API_KEY, cfg.AI_VISION_MODEL_GROQ, clean_b64, clean_mime, prompt
        )

    raise RuntimeError("Nenhuma chave de API com visao (OPENAI_API_KEY, GEMINI_API_KEY ou GROQ_API_KEY) configurada.")


async def _call_openai_compat_vision(
    endpoint: str,
    api_key: str,
    model: str,
    clean_b64: str,
    clean_mime: str,
    prompt: str,
) -> dict[str, Any]:
    data_url = f"data:{clean_mime};base64,{clean_b64}"
    payload = {
        "model": model,
        "temperature": 0.0,
        "max_tokens": 400,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": data_url}},
                ],
            }
        ],
    }

    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            endpoint,
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json=payload,
        )
        resp.raise_for_status()
        data = resp.json()

    choices = data.get("choices") or []
    content = ""
    if choices and isinstance(choices[0], dict):
        content = str((choices[0].get("message") or {}).get("content") or "")
    return _parse_json_object(content)


def _parse_br_date(date_str: str | None) -> datetime | None:
    if not date_str:
        return None
    m = re.search(r"(\d{2})/(\d{2})/(\d{4})", date_str)
    if not m:
        return None
    try:
        day, month, year = int(m.group(1)), int(m.group(2)), int(m.group(3))
        return datetime(year, month, day, tzinfo=SAO_PAULO_TZ)
    except ValueError:
        return None


def evaluate_pix_receipt_data(
    extracted: dict[str, Any],
    *,
    expected_amount: float | None = None,
    expected_pix_key: str | None = None,
    expected_store_name: str | None = None,
) -> dict[str, Any]:
    """Aplica regras deterministicas de seguranca sobre a leitura de visao do comprovante PIX."""
    if not extracted:
        return {
            "verdict": "ILEGIVEL",
            "is_pix_receipt": False,
            "reason": "Nao foi possivel ler a imagem com clareza.",
            "summary_for_agent": (
                "[Imagem recebida: nao foi possivel ler com clareza. Se for comprovante PIX, peca uma foto mais nitida.]"
            ),
        }

    is_receipt = bool(extracted.get("is_pix_receipt"))
    status_det = str(extracted.get("status_detected") or "").strip().upper()
    desc = str(extracted.get("image_description") or "").strip()
    flags = [str(f).strip() for f in (extracted.get("suspicion_flags") or []) if str(f).strip()]
    recipient = str(extracted.get("recipient_name_or_key") or "").strip() or None
    tx_date = str(extracted.get("transaction_date") or "").strip() or None

    raw_amount = extracted.get("amount")
    amount: float | None = None
    if raw_amount is not None:
        try:
            amount = round(float(str(raw_amount).replace("R$", "").replace(",", ".").strip()), 2)
        except Exception:
            amount = None

    blob_lower = f"{status_det} {desc} {' '.join(flags)}".lower()
    is_scheduled = bool(extracted.get("is_scheduled")) or status_det == "AGENDADO" or any(
        kw in blob_lower for kw in _SCHEDULED_KEYWORDS
    )

    if not is_receipt or status_det == "NAO_E_COMPROVANTE":
        return {
            "verdict": "NAO_E_COMPROVANTE",
            "is_pix_receipt": False,
            "image_description": desc,
            "summary_for_agent": f"[Imagem recebida (nao e comprovante PIX): {desc or 'imagem enviada pelo cliente'}]",
        }

    if is_scheduled:
        return {
            "verdict": "REJEITADO_AGENDADO",
            "is_pix_receipt": True,
            "is_scheduled": True,
            "amount": amount,
            "recipient": recipient,
            "reason": "Comprovante indica PIX AGENDADO/PROGRAMADO, nao concluido.",
            "summary_for_agent": (
                "[Comprovante PIX analisado: VEREDITO=REJEITADO_AGENDADO. "
                "O comprovante mostra pagamento AGENDADO/PROGRAMADO e NAO efetivado. "
                "Recuse educadamente e explique que PIX agendado nao confirma pagamento.]"
            ),
        }

    if status_det in {"PENDENTE", "CANCELADO", "ILEGIVEL"}:
        return {
            "verdict": "REJEITADO_INVALIDO",
            "is_pix_receipt": True,
            "status_detected": status_det,
            "reason": f"Comprovante com status '{status_det}'.",
            "summary_for_agent": (
                f"[Comprovante PIX analisado: VEREDITO=REJEITADO_INVALIDO (status: {status_det}). "
                "NAO confirme pagamento; peca um comprovante concluido e legivel.]"
            ),
        }

    if expected_amount is not None and amount is not None and abs(amount - float(expected_amount)) > 0.05:
        return {
            "verdict": "VALOR_DIVERGENTE",
            "is_pix_receipt": True,
            "amount": amount,
            "expected_amount": float(expected_amount),
            "reason": f"Valor no comprovante (R$ {amount:.2f}) difere do pedido (R$ {expected_amount:.2f}).",
            "summary_for_agent": (
                f"[Comprovante PIX analisado: VEREDITO=VALOR_DIVERGENTE. "
                f"Valor lido R$ {amount:.2f} vs esperado R$ {expected_amount:.2f}. "
                "Avise o cliente da diferenca e NAO confirme pagamento.]"
            ),
        }

    if expected_pix_key and recipient:
        exp_digits = _strip_digits(expected_pix_key)
        rec_digits = _strip_digits(recipient)
        if len(exp_digits) >= 8 and len(rec_digits) >= 8 and exp_digits[-8:] != rec_digits[-8:]:
            return {
                "verdict": "DESTINATARIO_DIVERGENTE",
                "is_pix_receipt": True,
                "amount": amount,
                "recipient": recipient,
                "reason": "Chave/destinatario do comprovante nao corresponde a chave PIX da loja.",
                "summary_for_agent": (
                    "[Comprovante PIX analisado: VEREDITO=DESTINATARIO_DIVERGENTE. "
                    f"Destinatario lido '{recipient}' diverge da chave da loja. "
                    "Avise o cliente e NAO confirme pagamento.]"
                ),
            }

    # Verifica comprovante com data antiga (> 2 dias) ou data futura (agendado disfarcado)
    parsed_dt = _parse_br_date(tx_date)
    if parsed_dt is not None:
        today_sp = datetime.now(SAO_PAULO_TZ).replace(hour=0, minute=0, second=0, microsecond=0)
        delta_days = (today_sp - parsed_dt).days
        if delta_days < 0:
            return {
                "verdict": "REJEITADO_AGENDADO",
                "is_pix_receipt": True,
                "is_scheduled": True,
                "amount": amount,
                "recipient": recipient,
                "transaction_date": tx_date,
                "reason": f"Comprovante com data futura ({tx_date}).",
                "summary_for_agent": (
                    f"[Comprovante PIX analisado: VEREDITO=REJEITADO_AGENDADO. "
                    f"A data do comprovante ({tx_date}) e futura. Recuse educadamente e NAO confirme pagamento.]"
                ),
            }
        if delta_days > 2:
            return {
                "verdict": "COMPROVANTE_ANTIGO",
                "is_pix_receipt": True,
                "amount": amount,
                "recipient": recipient,
                "transaction_date": tx_date,
                "reason": f"Comprovante antigo ({tx_date}, ha {delta_days} dias).",
                "summary_for_agent": (
                    f"[Comprovante PIX analisado: VEREDITO=COMPROVANTE_ANTIGO. "
                    f"Hoje e {today_sp.strftime('%d/%m/%Y')} e este comprovante e de {delta_days} dias atras (data: {tx_date}, destinatario: {recipient or 'nao informado'}, valor: R$ {amount or 0:.2f}). "
                    "Recuse educadamente explicando que o comprovante e de outra data anterior e peca o comprovante do PIX feito hoje para a loja.]"
                ),
            }

    # Alerta se o destinatario for claramente outra empresa (ex: Academia, Escola, Mercado, etc.)
    if recipient and expected_store_name:
        rec_low = recipient.lower()
        store_tokens = [t for t in re.sub(r"[^a-z0-9\s]", " ", expected_store_name.lower()).split() if len(t) >= 4]
        other_biz_markers = ("academia", "escola", "colegio", "mercado", "supermercado", "farmacia", "drogaria", "clinica", "igreja", "prefeitura", "uber", "ifood", "netflix", "spotify")
        if any(m in rec_low for m in other_biz_markers) and not any(t in rec_low for t in store_tokens):
            return {
                "verdict": "DESTINATARIO_DIVERGENTE",
                "is_pix_receipt": True,
                "amount": amount,
                "recipient": recipient,
                "reason": f"Destinatario '{recipient}' nao corresponde a loja {expected_store_name}.",
                "summary_for_agent": (
                    f"[Comprovante PIX analisado: VEREDITO=DESTINATARIO_DIVERGENTE. "
                    f"O destinatario do comprovante e '{recipient}', que nao corresponde a loja {expected_store_name}. "
                    "Recuse educadamente e NAO confirme pagamento.]"
                ),
            }

    if flags:
        return {
            "verdict": "SUSPEITO_CONFERIR",
            "is_pix_receipt": True,
            "amount": amount,
            "recipient": recipient,
            "flags": flags,
            "reason": f"Sinais de alerta no comprovante: {', '.join(flags)}.",
            "summary_for_agent": (
                f"[Comprovante PIX analisado: VEREDITO=SUSPEITO_CONFERIR ({', '.join(flags)}). "
                "Informe educadamente que o comprovante precisa ser conferido pela equipe no extrato antes de liberar.]"
            ),
        }

    amount_txt = f"R$ {amount:.2f}" if amount is not None else "valor nao legivel"
    return {
        "verdict": "RECEBIDO_CONFERIR_EXTRATO",
        "is_pix_receipt": True,
        "amount": amount,
        "recipient": recipient,
        "transaction_date": tx_date,
        "summary_for_agent": (
            f"[Comprovante PIX analisado: VEREDITO=RECEBIDO_CONFERIR_EXTRATO | "
            f"Valor: {amount_txt} | Destinatario: {recipient or 'nao informado'} | Data: {tx_date or 'nao informada'}. "
            "Agradeca o envio e informe que a equipe valida no extrato bancario antes do despacho.]"
        ),
    }


async def download_and_analyze_whatsapp_image(
    instance_name: str,
    raw_event_data: dict[str, Any],
    *,
    expected_amount: float | None = None,
    expected_pix_key: str | None = None,
    expected_store_name: str | None = None,
    client: EvolutionClient | None = None,
    settings: Settings | None = None,
    vision_caller: VisionCaller | None = None,
) -> dict[str, Any]:
    """Baixa imagem recebida na Evolution API e executa triagem anti-fraude de comprovante PIX."""
    evo = client or evolution_client
    cfg = settings or get_settings()

    media = await evo.download_media_base64(instance_name, raw_event_data)
    b64_data: str | None = None
    mime_raw: str = "image/jpeg"
    if isinstance(media, tuple) and len(media) >= 1:
        b64_data = str(media[0]) if media[0] else None
        if len(media) >= 2 and media[1]:
            mime_raw = str(media[1])
    elif isinstance(media, dict):
        b64_data = str(media.get("base64")) if media.get("base64") else None
        if media.get("mimetype"):
            mime_raw = str(media["mimetype"])

    if not b64_data:
        return {
            "verdict": "ILEGIVEL",
            "is_pix_receipt": False,
            "summary_for_agent": (
                "[Imagem recebida, mas nao foi possivel baixar o arquivo. "
                "Se for comprovante PIX, peca para reenviar a imagem.]"
            ),
        }

    mime = mime_raw.split(";")[0].strip().lower()
    raw_msg = (raw_event_data.get("message") or {}) if isinstance(raw_event_data, dict) else {}
    if isinstance(raw_msg.get("documentMessage"), dict) or "pdf" in mime:
        mime = "application/pdf"
    elif not mime.startswith("image/"):
        mime = "image/jpeg"
    try:
        if vision_caller is not None:
            extracted = await vision_caller(b64_data, mime, _VISION_PROMPT)
        else:
            extracted = await _default_vision_caller(b64_data, mime, _VISION_PROMPT, settings=cfg)
    except Exception as exc:
        logger.warning("Falha na analise de imagem/comprovante PIX (%s): %s", instance_name, exc)
        return {
            "verdict": "ILEGIVEL",
            "is_pix_receipt": False,
            "summary_for_agent": (
                "[Imagem recebida: falha temporaria ao analisar. "
                "Se for comprovante PIX, informe que a equipe vai conferir manualmente no extrato.]"
            ),
        }

    return evaluate_pix_receipt_data(
        extracted,
        expected_amount=expected_amount,
        expected_pix_key=expected_pix_key,
        expected_store_name=expected_store_name,
    )
