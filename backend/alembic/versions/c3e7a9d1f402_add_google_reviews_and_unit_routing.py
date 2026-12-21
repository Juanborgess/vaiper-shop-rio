"""Add Google Business review links, neighborhood unit routing, and post-delivery tracking.

Revision ID: c3e7a9d1f402
Revises: a9c4e1d7b20f
Create Date: 2026-12-21
"""

from alembic import op
import sqlalchemy as sa

revision = "c3e7a9d1f402"
down_revision = "a9c4e1d7b20f"
branch_labels = None
depends_on = None

DEFAULT_ZONA_SUL_URL = "https://share.google/gjmeRG8f1OIGYOBAX"
DEFAULT_BARRA_URL = "https://share.google/AtQgGxRt2ijIW0Wns"

BARRA_TOKENS = (
    "barra",
    "recreio",
    "jardim ocean",
    "jardim oceân",
    "olegario",
    "olegário",
    "pechincha",
    "freguesia",
    "anil",
    "camorim",
    "curicica",
    "gardenia",
    "gardênia",
    "itanhanga",
    "itanhangá",
    "jacarepagu",
    "rio 2",
    "rio das pedras",
    "vargem",
    "joa",
    "joá",
    "pontal",
    "bandeirantes",
    "abelardo bueno",
    "salvador alende",
    "salvador allende",
    "alof palm",
    "dulcidio",
    "sulacap",
    "texeira heizer",
    "teixeira heizer",
    "taquara",
)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    frete_cols = {c["name"] for c in inspector.get_columns("taxas_frete")}
    if "unidade_google" not in frete_cols:
        op.add_column(
            "taxas_frete",
            sa.Column("unidade_google", sa.String(length=24), nullable=False, server_default=sa.text("'zona_sul'")),
        )

    cfg_cols = {c["name"] for c in inspector.get_columns("configuracoes_loja")}
    if "google_review_url_zonasul" not in cfg_cols:
        op.add_column(
            "configuracoes_loja",
            sa.Column(
                "google_review_url_zonasul",
                sa.Text(),
                nullable=True,
                server_default=sa.text(f"'{DEFAULT_ZONA_SUL_URL}'"),
            ),
        )
    if "google_review_url_barra" not in cfg_cols:
        op.add_column(
            "configuracoes_loja",
            sa.Column(
                "google_review_url_barra",
                sa.Text(),
                nullable=True,
                server_default=sa.text(f"'{DEFAULT_BARRA_URL}'"),
            ),
        )
    if "auto_review_whatsapp_ativo" not in cfg_cols:
        op.add_column(
            "configuracoes_loja",
            sa.Column(
                "auto_review_whatsapp_ativo",
                sa.Boolean(),
                nullable=False,
                server_default=sa.text("false"),
            ),
        )
    if "auto_review_delay_minutes" not in cfg_cols:
        op.add_column(
            "configuracoes_loja",
            sa.Column(
                "auto_review_delay_minutes",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("45"),
            ),
        )

    ped_cols = {c["name"] for c in inspector.get_columns("pedidos")}
    if "avaliacao_status" not in ped_cols:
        op.add_column(
            "pedidos",
            sa.Column("avaliacao_status", sa.String(length=24), nullable=False, server_default=sa.text("'PENDENTE'")),
        )
    if "avaliacao_solicitada_em" not in ped_cols:
        op.add_column(
            "pedidos",
            sa.Column("avaliacao_solicitada_em", sa.DateTime(timezone=True), nullable=True),
        )
    if "entregue_em" not in ped_cols:
        op.add_column(
            "pedidos",
            sa.Column("entregue_em", sa.DateTime(timezone=True), nullable=True),
        )

    # Pre-popula links oficiais caso ja exista configuracao
    bind.execute(
        sa.text(
            "UPDATE configuracoes_loja "
            "SET google_review_url_zonasul = COALESCE(NULLIF(google_review_url_zonasul, ''), :zs), "
            "google_review_url_barra = COALESCE(NULLIF(google_review_url_barra, ''), :br)"
        ),
        {"zs": DEFAULT_ZONA_SUL_URL, "br": DEFAULT_BARRA_URL},
    )

    # Classifica automaticamente bairros da Barra / Zona Oeste existentes
    rows = bind.execute(sa.text("SELECT id, bairro FROM taxas_frete")).fetchall()
    for row in rows:
        name_low = str(row.bairro or "").lower()
        unit = "barra" if any(tok in name_low for tok in BARRA_TOKENS) else "zona_sul"
        bind.execute(
            sa.text("UPDATE taxas_frete SET unidade_google = :u WHERE id = :id"),
            {"u": unit, "id": row.id},
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    ped_cols = {c["name"] for c in inspector.get_columns("pedidos")}
    for col in ("entregue_em", "avaliacao_solicitada_em", "avaliacao_status"):
        if col in ped_cols:
            op.drop_column("pedidos", col)

    cfg_cols = {c["name"] for c in inspector.get_columns("configuracoes_loja")}
    for col in (
        "auto_review_delay_minutes",
        "auto_review_whatsapp_ativo",
        "google_review_url_barra",
        "google_review_url_zonasul",
    ):
        if col in cfg_cols:
            op.drop_column("configuracoes_loja", col)

    frete_cols = {c["name"] for c in inspector.get_columns("taxas_frete")}
    if "unidade_google" in frete_cols:
        op.drop_column("taxas_frete", "unidade_google")
