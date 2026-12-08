from contextlib import asynccontextmanager
from datetime import datetime
from zoneinfo import ZoneInfo
import httpx
import redis.asyncio as aioredis
from fastapi import FastAPI, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from src.config.database import AsyncSessionLocal, engine
from src.config.settings import get_settings
from src.modules.media.router import router as media_router
from src.schemas.common import HealthResponse, HealthServiceStatus

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    uploads_path = settings.resolved_uploads_path
    uploads_path.mkdir(parents=True, exist_ok=True)
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    uploads_path = settings.resolved_uploads_path
    uploads_path.mkdir(parents=True, exist_ok=True)
    application.mount("/uploads", StaticFiles(directory=str(uploads_path)), name="uploads")

    application.include_router(media_router)

    @application.get("/api/health", response_model=HealthResponse, tags=["Health"])
    async def health_check() -> JSONResponse:
        services: dict[str, HealthServiceStatus] = {}
        overall_ok = True

        try:
            async with AsyncSessionLocal() as session:
                await session.execute(text("SELECT 1"))
            services["postgres"] = HealthServiceStatus(status="online")
        except Exception as exc:
            overall_ok = False
            services["postgres"] = HealthServiceStatus(status="offline", detail=str(exc))

        redis_client = None
        try:
            redis_client = aioredis.from_url(settings.REDIS_URL, socket_connect_timeout=2, socket_timeout=2)
            await redis_client.ping()
            services["redis"] = HealthServiceStatus(status="online")
        except Exception as exc:
            overall_ok = False
            services["redis"] = HealthServiceStatus(status="offline", detail=str(exc))
        finally:
            if redis_client is not None:
                await redis_client.aclose()

        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{settings.EVOLUTION_SERVER_URL.rstrip('/')}/")
                if resp.status_code < 500:
                    services["evolution_api"] = HealthServiceStatus(status="online")
                else:
                    overall_ok = False
                    services["evolution_api"] = HealthServiceStatus(
                        status="degraded", detail=f"HTTP {resp.status_code}"
                    )
        except Exception as exc:
            overall_ok = False
            services["evolution_api"] = HealthServiceStatus(status="offline", detail=str(exc))

        payload = HealthResponse(
            status="online" if overall_ok else "degraded",
            timestamp=datetime.now(SAO_PAULO_TZ),
            timezone="America/Sao_Paulo",
            services=services,
        )
        http_status = status.HTTP_200_OK if overall_ok else status.HTTP_503_SERVICE_UNAVAILABLE
        return JSONResponse(status_code=http_status, content=payload.model_dump(mode="json"))

    return application


app = create_app()
