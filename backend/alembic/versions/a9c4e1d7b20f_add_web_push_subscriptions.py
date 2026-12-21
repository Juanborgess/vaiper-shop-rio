"""Add Web Push subscriptions table and persistent VAPID keys in store config.

Revision ID: a9c4e1d7b20f
Revises: f4d2e9b8a10c
Create Date: 2026-12-21
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "a9c4e1d7b20f"
down_revision = "f4d2e9b8a10c"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    cfg_cols = {c["name"] for c in inspector.get_columns("configuracoes_loja")}
    if "vapid_public_key" not in cfg_cols:
        op.add_column("configuracoes_loja", sa.Column("vapid_public_key", sa.Text(), nullable=True))
    if "vapid_private_key" not in cfg_cols:
        op.add_column("configuracoes_loja", sa.Column("vapid_private_key", sa.Text(), nullable=True))

    if not inspector.has_table("push_subscriptions"):
        op.create_table(
            "push_subscriptions",
            sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
            sa.Column(
                "admin_user_id",
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey("admin_users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("endpoint", sa.Text(), nullable=False, unique=True),
            sa.Column("p256dh", sa.Text(), nullable=False),
            sa.Column("auth", sa.Text(), nullable=False),
            sa.Column("user_agent", sa.Text(), nullable=True),
            sa.Column("device_label", sa.String(length=120), nullable=True),
            sa.Column("os_family", sa.String(length=32), nullable=False, server_default=sa.text("'web'")),
            sa.Column(
                "preferences",
                postgresql.JSONB(astext_type=sa.Text()),
                nullable=False,
                server_default=sa.text(
                    '\'{"new_order": true, "human_handoff": true, "pix_receipt": true, '
                    '"whatsapp_alert": true, "cash_register": true, "abandoned_cart": true}\'::jsonb'
                ),
            ),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("last_success_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("last_error", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()")),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()")),
        )
        op.create_index("ix_push_subscriptions_admin_user_id", "push_subscriptions", ["admin_user_id"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if inspector.has_table("push_subscriptions"):
        op.drop_index("ix_push_subscriptions_admin_user_id", table_name="push_subscriptions")
        op.drop_table("push_subscriptions")

    cfg_cols = {c["name"] for c in inspector.get_columns("configuracoes_loja")}
    if "vapid_private_key" in cfg_cols:
        op.drop_column("configuracoes_loja", "vapid_private_key")
    if "vapid_public_key" in cfg_cols:
        op.drop_column("configuracoes_loja", "vapid_public_key")
