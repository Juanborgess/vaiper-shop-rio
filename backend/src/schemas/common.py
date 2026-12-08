from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict


class HealthServiceStatus(BaseModel):
    status: str
    detail: str | None = None


class HealthResponse(BaseModel):
    status: str
    timestamp: datetime
    timezone: str
    services: dict[str, HealthServiceStatus]


class MediaUploadResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    filename: str
    url: str
    size_bytes: int
    content_type: str


class WhatsAppInstanceSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: Any
    store_slug: str
    display_name: str
    instance_name: str
    bot_enabled: bool
    operation_mode: str
    order_routing_mode: str
    last_connection_status: str
