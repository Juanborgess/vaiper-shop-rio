from functools import lru_cache
from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
ROOT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Vaiper Shop Rio API"
    APP_ENV: str = "development"
    DEBUG: bool = True

    DATABASE_URL: str = "postgresql+asyncpg://vaiper:vaiper_local_pass@localhost:5435/vaiper_shop_rio"
    REDIS_URL: str = "redis://localhost:6382/0"

    EVOLUTION_SERVER_URL: str = "http://localhost:8086"
    EVOLUTION_API_KEY: str = "vaiper_local_evo_key_change_me"
    EVOLUTION_WEBHOOK_SECRET: str = "vaiper_webhook_secret_change_me"
    APP_PUBLIC_WEBHOOK_URL: str = "http://host.docker.internal:8000/api/webhooks/evolution"
    WATCHDOG_INTERVAL_SECONDS: int = 20
    WATCHDOG_STUCK_SECONDS: int = 45

    JWT_SECRET_KEY: str = "vaiper_dev_jwt_secret_key_change_in_production_2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 1440

    ADMIN_SEED_NAME: str = "Admin Vaiper"
    ADMIN_SEED_EMAIL: str = "admin@vaipershoprio.com.br"
    ADMIN_SEED_PASSWORD: str = "Vaiper@2026"

    UPLOADS_DIR: str = str(ROOT_DIR / "uploads")
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    AI_PROVIDER: str = "groq"
    GROQ_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    GEMINI_API_KEY: str = ""
    AI_MODEL_GROQ: str = "openai/gpt-oss-120b"
    AI_VISION_MODEL_GROQ: str = "meta-llama/llama-4-scout-17b-16e-instruct"
    AI_MODEL_OPENAI: str = "gpt-4o-mini"
    AI_MODEL_GEMINI: str = "gemini-2.5-flash"
    AI_WHISPER_MODEL_GROQ: str = "whisper-large-v3-turbo"
    AI_WHISPER_MODEL_OPENAI: str = "gpt-4o-mini-transcribe"
    TAVILY_API_KEY: str = ""
    AI_DEBOUNCE_SECONDS: float = 2.2
    AI_HISTORY_LIMIT: int = 30
    STORE_PUBLIC_URL: str = "https://vaipershoprio.com.br"
    WHATSAPP_TEST_ALLOWED_PHONES: str = "5521967122042"
    VAPID_PUBLIC_KEY: str = ""
    VAPID_PRIVATE_KEY: str = ""
    VAPID_SUBJECT: str = "mailto:contato@vaipershoprio.com.br"

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def ensure_asyncpg_driver(cls, value: str) -> str:
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+asyncpg://", 1)
        return value

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def resolved_uploads_path(self) -> Path:
        raw_path = Path(self.UPLOADS_DIR)
        if raw_path.is_absolute():
            return raw_path
        return (BACKEND_DIR / raw_path).resolve()

    @property
    def allowed_test_phones_list(self) -> list[str]:
        return [p.strip() for p in self.WHATSAPP_TEST_ALLOWED_PHONES.split(",") if p.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
