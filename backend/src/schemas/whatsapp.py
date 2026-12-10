from datetime import datetime, time
from typing import Any, Literal
import uuid
from pydantic import BaseModel, ConfigDict, Field, field_validator


OperationMode = Literal["OUT_OF_HOURS", "CUSTOM_SCHEDULE", "ALWAYS_ON"]
ToneStyle = Literal["CARIOCA_AGIL", "CONSULTIVO", "DIRETO"]
OrderRoutingMode = Literal["MAIN_PANEL", "SEPARATE_TAB_AND_WHATSAPP"]


class WhatsAppInstanceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    store_slug: str
    display_name: str
    instance_name: str
    bot_enabled: bool
    operation_mode: str
    open_days: list[int]
    open_time: time
    close_time: time
    bot_days: list[int]
    bot_start_time: time
    bot_end_time: time
    pix_key: str | None = None
    store_url: str | None = None
    system_prompt: str
    tone_style: str
    offline_message: str
    handoff_phone: str | None = None
    owner_phone: str | None = None
    order_routing_mode: str
    last_connection_status: str
    global_paused: bool
    global_paused_until: datetime | None = None
    notify_status_updates: bool = True
    followup_enabled: bool = False
    followup_minutes: int = 4
    created_at: datetime
    updated_at: datetime
    active_handoffs_count: int = 0
    is_store_open_now: bool = False
    is_bot_active_now: bool = False
    bot_schedule_reason: str = ""


class WhatsAppInstanceUpdate(BaseModel):
    bot_enabled: bool | None = None
    operation_mode: OperationMode | None = None
    open_days: list[int] | None = None
    open_time: time | None = None
    close_time: time | None = None
    bot_days: list[int] | None = None
    bot_start_time: time | None = None
    bot_end_time: time | None = None
    pix_key: str | None = None
    store_url: str | None = None
    system_prompt: str | None = None
    tone_style: ToneStyle | None = None
    offline_message: str | None = None
    handoff_phone: str | None = None
    order_routing_mode: OrderRoutingMode | None = None
    notify_status_updates: bool | None = None
    followup_enabled: bool | None = None
    followup_minutes: int | None = Field(default=None, ge=1, le=30)

    @field_validator("open_days", "bot_days")
    @classmethod
    def validate_days(cls, value: list[int] | None) -> list[int] | None:
        if value is None:
            return None
        cleaned = sorted({int(d) for d in value})
        if any(d < 0 or d > 6 for d in cleaned):
            raise ValueError("Dias devem estar entre 0 (Dom) e 6 (Sab).")
        return cleaned


class WhatsAppQRCodeOut(BaseModel):
    store_slug: str
    instance_name: str
    status: str
    base64: str | None = None
    code: str | None = None
    pairing_code: str | None = None
    detail: str | None = None


class WhatsAppSessionOut(BaseModel):
    id: uuid.UUID
    instance_id: uuid.UUID
    customer_phone: str
    customer_name: str | None = None
    handoff_active: bool
    handoff_until: datetime | None = None
    handoff_reason: str | None = None
    last_message_at: datetime | None = None
    messages_count: int = 0
    last_preview: str | None = None
    catchup_scheduled: bool = False


class WhatsAppSessionDetailOut(WhatsAppSessionOut):
    messages_history: list[dict[str, Any]] = Field(default_factory=list)


class GlobalPauseRequest(BaseModel):
    minutes: int | None = Field(default=None, ge=1, le=1440)
    resume: bool = False


class SessionPauseRequest(BaseModel):
    minutes: int = Field(default=120, ge=5, le=1440)
    reason: str = Field(default="manual_admin_pause", max_length=200)


class SimulatorMessageIn(BaseModel):
    store_slug: Literal["vaiper", "stig"] = "vaiper"
    message: str = Field(min_length=1, max_length=2000)
    history: list[dict[str, Any]] = Field(default_factory=list)
    simulate_closed: bool | None = None
    tone_style_override: ToneStyle | None = None
    custom_prompt_override: str | None = None
    customer_name: str = Field(default="Cliente Teste", max_length=120)


class SimulatorMessageOut(BaseModel):
    reply: str
    store_slug: str
    store_display_name: str
    simulated_store_open: bool
    history: list[dict[str, Any]] = Field(default_factory=list)
