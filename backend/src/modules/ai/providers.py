from __future__ import annotations

from typing import Any
from src.config.settings import Settings, get_settings


def build_chat_model(
    settings: Settings | None = None,
    *,
    temperature: float = 0.25,
) -> Any:
    """Constroi o cliente ChatModel compativel com LangGraph conforme AI_PROVIDER."""
    cfg = settings or get_settings()
    provider = (cfg.AI_PROVIDER or "groq").strip().lower()

    if provider == "groq":
        if not cfg.GROQ_API_KEY:
            raise RuntimeError("GROQ_API_KEY nao configurada.")
        from langchain_groq import ChatGroq

        groq_kwargs: dict[str, Any] = {
            "api_key": cfg.GROQ_API_KEY,
            "model": cfg.AI_MODEL_GROQ,
            "temperature": temperature,
            "max_retries": 2,
        }
        if cfg.AI_MODEL_GROQ.startswith("openai/gpt-oss"):
            groq_kwargs["reasoning_effort"] = "low"
        return ChatGroq(**groq_kwargs)

    if provider == "openai":
        if not cfg.OPENAI_API_KEY:
            raise RuntimeError("OPENAI_API_KEY nao configurada.")
        from langchain_openai import ChatOpenAI

        return ChatOpenAI(
            api_key=cfg.OPENAI_API_KEY,
            model=cfg.AI_MODEL_OPENAI,
            temperature=temperature,
            max_retries=2,
        )

    if provider == "gemini":
        if not cfg.GEMINI_API_KEY:
            raise RuntimeError("GEMINI_API_KEY nao configurada.")
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            google_api_key=cfg.GEMINI_API_KEY,
            model=cfg.AI_MODEL_GEMINI,
            temperature=temperature,
            max_retries=2,
        )

    raise ValueError(f"AI_PROVIDER invalido: '{provider}'. Use groq, openai ou gemini.")
