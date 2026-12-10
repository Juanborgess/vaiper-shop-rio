import uuid
from datetime import datetime, time
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, Time, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from src.config.database import Base


class AdminUser(Base):
    __tablename__ = "admin_users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="ADMIN", server_default=text("'ADMIN'"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))


class WhatsAppInstance(Base):
    __tablename__ = "whatsapp_instances"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    store_slug: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    instance_name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    bot_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    operation_mode: Mapped[str] = mapped_column(
        String(32), default="OUT_OF_HOURS", server_default=text("'OUT_OF_HOURS'")
    )
    open_days: Mapped[list] = mapped_column(
        JSONB, default=lambda: [0, 1, 2, 3, 4, 5, 6], server_default=text("'[0, 1, 2, 3, 4, 5, 6]'::jsonb")
    )
    open_time: Mapped[time] = mapped_column(Time, default=time(11, 0), server_default=text("'11:00:00'"))
    close_time: Mapped[time] = mapped_column(Time, default=time(23, 0), server_default=text("'23:00:00'"))
    bot_days: Mapped[list] = mapped_column(
        JSONB, default=lambda: [0, 1, 2, 3, 4, 5, 6], server_default=text("'[0, 1, 2, 3, 4, 5, 6]'::jsonb")
    )
    bot_start_time: Mapped[time] = mapped_column(Time, default=time(23, 0), server_default=text("'23:00:00'"))
    bot_end_time: Mapped[time] = mapped_column(Time, default=time(11, 0), server_default=text("'11:00:00'"))
    owner_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    pix_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    store_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    system_prompt: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    tone_style: Mapped[str] = mapped_column(String(32), default="CARIOCA_AGIL", server_default=text("'CARIOCA_AGIL'"))
    offline_message: Mapped[str] = mapped_column(Text, default="", server_default=text("''"))
    handoff_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    order_routing_mode: Mapped[str] = mapped_column(
        String(40), default="MAIN_PANEL", server_default=text("'MAIN_PANEL'")
    )
    last_connection_status: Mapped[str] = mapped_column(
        String(32), default="disconnected", server_default=text("'disconnected'")
    )
    global_paused: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    global_paused_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    notify_status_updates: Mapped[bool] = mapped_column(Boolean, default=True, server_default=text("true"))
    followup_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    followup_minutes: Mapped[int] = mapped_column(Integer, default=4, server_default=text("4"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    sessions: Mapped[list["WhatsAppSession"]] = relationship(back_populates="instance", cascade="all, delete-orphan")


class WhatsAppSession(Base):
    __tablename__ = "whatsapp_sessions"
    __table_args__ = (
        UniqueConstraint("instance_id", "customer_phone", name="uq_whatsapp_session_instance_phone"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    instance_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("whatsapp_instances.id", ondelete="CASCADE"), nullable=False
    )
    customer_phone: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    customer_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    handoff_active: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"))
    handoff_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    handoff_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    messages_history: Mapped[list] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"))
    last_message_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    instance: Mapped["WhatsAppInstance"] = relationship(back_populates="sessions")
