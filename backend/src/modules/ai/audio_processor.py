from __future__ import annotations

import base64
import logging
from typing import Any
import httpx
from src.config.settings import Settings, get_settings
from src.modules.whatsapp.client import EvolutionClient, evolution_client

logger = logging.getLogger(__name__)

VAPE_PHONETIC_PROMPT = (
    "Transcricao em portugues do Brasil de atendimento de tabacaria e pods descartaveis no Rio de Janeiro. "
    "Termos frequentes: Vaiper Shop Rio, Stig Vape, Ignite, V55, V80, V155, V200, V250, V300, V400, V500, V-Nano, "
    "Elfbar, BC Turbo, TE 30000, GH 23000, Ice King, Duke, Black Sheep, Maskking, Flavor X, Nic Salt, BLVK, "
    "Nasty Juice, Nicotine Pouches, Zyn, Pablo, Velo, Nyx, G-Pulse, Coil, Refil, Koko, Xros Nano, Puffs, "
    "Grape Ice, Menthol, Watermelon Ice, Strawberry Ice, Kiwi, Banana, Miami Mint, Blue Razz Ice, Peach Mango, "
    "Pix, Cartao de Credito, Debito, Dinheiro, Troco, Leblon, Ipanema, Copacabana, Botafogo, Barra da Tijuca, "
    "Recreio dos Bandeirantes, Tijuca, Jacarepagua, Freguesia, Taquara, Pechincha, Centro, Flamengo, Laranjeiras."
)


def _guess_extension(mimetype: str) -> str:
    lower = (mimetype or "").lower()
    if "mp4" in lower or "m4a" in lower:
        return "m4a"
    if "mpeg" in lower or "mp3" in lower:
        return "mp3"
    if "wav" in lower:
        return "wav"
    if "webm" in lower:
        return "webm"
    return "ogg"


async def transcribe_audio_bytes(
    audio_bytes: bytes,
    mimetype: str = "audio/ogg",
    *,
    settings: Settings | None = None,
) -> str:
    """Transcreve audio via Whisper (Groq ou OpenAI) usando prompt fonetico do nicho."""
    if not audio_bytes:
        return ""

    cfg = settings or get_settings()
    provider = (cfg.AI_PROVIDER or "groq").strip().lower()
    ext = _guess_extension(mimetype)
    filename = f"whatsapp_audio.{ext}"

    if provider == "openai" and cfg.OPENAI_API_KEY:
        endpoint = "https://api.openai.com/v1/audio/transcriptions"
        headers = {"Authorization": f"Bearer {cfg.OPENAI_API_KEY}"}
        model_name = cfg.AI_WHISPER_MODEL_OPENAI
    elif cfg.GROQ_API_KEY:
        endpoint = "https://api.groq.com/openai/v1/audio/transcriptions"
        headers = {"Authorization": f"Bearer {cfg.GROQ_API_KEY}"}
        model_name = cfg.AI_WHISPER_MODEL_GROQ
    elif cfg.OPENAI_API_KEY:
        endpoint = "https://api.openai.com/v1/audio/transcriptions"
        headers = {"Authorization": f"Bearer {cfg.OPENAI_API_KEY}"}
        model_name = cfg.AI_WHISPER_MODEL_OPENAI
    else:
        raise RuntimeError("Nenhuma chave configurada para transcricao Whisper (GROQ_API_KEY ou OPENAI_API_KEY).")

    data = {
        "model": model_name,
        "language": "pt",
        "prompt": VAPE_PHONETIC_PROMPT,
        "response_format": "json",
    }
    files = {"file": (filename, audio_bytes, mimetype or "audio/ogg")}

    async with httpx.AsyncClient(timeout=35.0) as client:
        resp = await client.post(endpoint, headers=headers, data=data, files=files)
        resp.raise_for_status()
        payload = resp.json()
        return str(payload.get("text") or "").strip()


async def download_and_transcribe_whatsapp_audio(
    instance_name: str,
    raw_event_data: dict[str, Any],
    *,
    client: EvolutionClient | None = None,
    settings: Settings | None = None,
) -> str:
    """Baixa o audio recebido na Evolution API v2.3.8 e devolve o texto transcrito."""
    evo = client or evolution_client
    try:
        b64_data, mimetype = await evo.download_media_base64(instance_name, raw_event_data)
        if not b64_data:
            return ""
        if "," in b64_data and b64_data.startswith("data:"):
            b64_data = b64_data.split(",", 1)[1]
        audio_bytes = base64.b64decode(b64_data)
        return await transcribe_audio_bytes(audio_bytes, mimetype=mimetype, settings=settings)
    except Exception as exc:
        logger.warning("Falha ao baixar/transcrever audio da instancia %s: %s", instance_name, exc)
        return ""
