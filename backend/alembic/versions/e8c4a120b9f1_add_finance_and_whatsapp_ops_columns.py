"""add_finance_and_whatsapp_ops_columns"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "e8c4a120b9f1"
down_revision: Union[str, Sequence[str], None] = "c39e3c0339d7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _table_exists(inspector: sa.Inspector, table_name: str) -> bool:
    return table_name in inspector.get_table_names(schema="public")


def _column_exists(inspector: sa.Inspector, table_name: str, column_name: str) -> bool:
    return any(col["name"] == column_name for col in inspector.get_columns(table_name, schema="public"))


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    wa_columns = [
        ("store_url", sa.Column("store_url", sa.String(length=255), nullable=True)),
        (
            "notify_status_updates",
            sa.Column("notify_status_updates", sa.Boolean(), server_default=sa.text("true"), nullable=False),
        ),
        (
            "followup_enabled",
            sa.Column("followup_enabled", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        ),
        (
            "followup_minutes",
            sa.Column("followup_minutes", sa.Integer(), server_default=sa.text("4"), nullable=False),
        ),
    ]
    for col_name, col_def in wa_columns:
        if not _column_exists(inspector, "whatsapp_instances", col_name):
            op.add_column("whatsapp_instances", col_def)

    if not _table_exists(inspector, "caixas_diarios"):
        op.create_table(
            "caixas_diarios",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("loja_codigo", sa.String(length=32), server_default=sa.text("'vaiper'"), nullable=False),
            sa.Column("status", sa.String(length=16), server_default=sa.text("'ABERTO'"), nullable=False),
            sa.Column("aberto_por", sa.String(length=160), nullable=False),
            sa.Column("aberto_em", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.Column("saldo_inicial", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False),
            sa.Column("fechado_por", sa.String(length=160), nullable=True),
            sa.Column("fechado_em", sa.DateTime(timezone=True), nullable=True),
            sa.Column("pedidos_validos", sa.Integer(), server_default=sa.text("0"), nullable=False),
            sa.Column(
                "total_vendas_sistema", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False
            ),
            sa.Column(
                "total_pix_sistema", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False
            ),
            sa.Column(
                "total_credito_sistema", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False
            ),
            sa.Column(
                "total_debito_sistema", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False
            ),
            sa.Column(
                "total_dinheiro_sistema", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False
            ),
            sa.Column(
                "total_taxas_entrega", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False
            ),
            sa.Column(
                "total_suprimentos", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False
            ),
            sa.Column("total_sangrias", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False),
            sa.Column("valor_informado_dinheiro", sa.Numeric(precision=10, scale=2), nullable=True),
            sa.Column("valor_informado_pix", sa.Numeric(precision=10, scale=2), nullable=True),
            sa.Column("valor_informado_cartao", sa.Numeric(precision=10, scale=2), nullable=True),
            sa.Column(
                "diferenca_quebra", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False
            ),
            sa.Column("observacoes", sa.Text(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(op.f("ix_caixas_diarios_loja_codigo"), "caixas_diarios", ["loja_codigo"], unique=False)
        op.create_index(op.f("ix_caixas_diarios_status"), "caixas_diarios", ["status"], unique=False)

    if not _table_exists(inspector, "movimentacoes_caixa"):
        op.create_table(
            "movimentacoes_caixa",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("caixa_id", sa.UUID(), nullable=False),
            sa.Column("tipo", sa.String(length=20), nullable=False),
            sa.Column("valor", sa.Numeric(precision=10, scale=2), nullable=False),
            sa.Column("motivo", sa.String(length=255), nullable=False),
            sa.Column("criado_por", sa.String(length=160), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.ForeignKeyConstraint(["caixa_id"], ["caixas_diarios.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(op.f("ix_movimentacoes_caixa_caixa_id"), "movimentacoes_caixa", ["caixa_id"], unique=False)

    if not _table_exists(inspector, "despesas_financeiras"):
        op.create_table(
            "despesas_financeiras",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("loja_codigo", sa.String(length=32), server_default=sa.text("'vaiper'"), nullable=False),
            sa.Column("categoria", sa.String(length=40), nullable=False),
            sa.Column("descricao", sa.String(length=255), nullable=False),
            sa.Column("valor", sa.Numeric(precision=10, scale=2), nullable=False),
            sa.Column("data_referencia", sa.Date(), nullable=False),
            sa.Column("forma_pagamento", sa.String(length=32), server_default=sa.text("'PIX'"), nullable=False),
            sa.Column("criado_por", sa.String(length=160), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index(
            op.f("ix_despesas_financeiras_categoria"), "despesas_financeiras", ["categoria"], unique=False
        )
        op.create_index(
            op.f("ix_despesas_financeiras_data_referencia"),
            "despesas_financeiras",
            ["data_referencia"],
            unique=False,
        )
        op.create_index(
            op.f("ix_despesas_financeiras_loja_codigo"), "despesas_financeiras", ["loja_codigo"], unique=False
        )


def downgrade() -> None:
    op.drop_index(op.f("ix_despesas_financeiras_loja_codigo"), table_name="despesas_financeiras")
    op.drop_index(op.f("ix_despesas_financeiras_data_referencia"), table_name="despesas_financeiras")
    op.drop_index(op.f("ix_despesas_financeiras_categoria"), table_name="despesas_financeiras")
    op.drop_table("despesas_financeiras")
    op.drop_index(op.f("ix_movimentacoes_caixa_caixa_id"), table_name="movimentacoes_caixa")
    op.drop_table("movimentacoes_caixa")
    op.drop_index(op.f("ix_caixas_diarios_status"), table_name="caixas_diarios")
    op.drop_index(op.f("ix_caixas_diarios_loja_codigo"), table_name="caixas_diarios")
    op.drop_table("caixas_diarios")
    op.drop_column("whatsapp_instances", "followup_minutes")
    op.drop_column("whatsapp_instances", "followup_enabled")
    op.drop_column("whatsapp_instances", "notify_status_updates")
    op.drop_column("whatsapp_instances", "store_url")
