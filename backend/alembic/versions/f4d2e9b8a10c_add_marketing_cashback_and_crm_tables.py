"""add_marketing_cashback_and_crm_tables"""

from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "f4d2e9b8a10c"
down_revision: Union[str, Sequence[str], None] = "e8c4a120b9f1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _table_exists(inspector: sa.Inspector, table_name: str) -> bool:
    return table_name in inspector.get_table_names(schema="public")


def _column_exists(inspector: sa.Inspector, table_name: str, column_name: str) -> bool:
    return any(col["name"] == column_name for col in inspector.get_columns(table_name, schema="public"))


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    # 1) cupons upgrade (drop any legacy check constraint on cupons safely regardless of auto-generated name)
    op.execute(
        """
        DO $$
        DECLARE r RECORD;
        BEGIN
            FOR r IN (
                SELECT c.conname
                FROM pg_constraint c
                JOIN pg_class t ON c.conrelid = t.oid
                WHERE t.relname = 'cupons' AND c.contype = 'c'
            ) LOOP
                EXECUTE format('ALTER TABLE cupons DROP CONSTRAINT IF EXISTS %I', r.conname);
            END LOOP;
        END $$;
        """
    )
    cupons_cols = [
        ("tipo_desconto", sa.Column("tipo_desconto", sa.String(length=20), server_default=sa.text("'PERCENTUAL'"), nullable=False)),
        ("valor_desconto", sa.Column("valor_desconto", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False)),
        ("valor_minimo_pedido", sa.Column("valor_minimo_pedido", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False)),
        ("limite_usos", sa.Column("limite_usos", sa.Integer(), nullable=True)),
        ("usos_atuais", sa.Column("usos_atuais", sa.Integer(), server_default=sa.text("0"), nullable=False)),
        ("somente_primeira_compra", sa.Column("somente_primeira_compra", sa.Boolean(), server_default=sa.text("false"), nullable=False)),
    ]
    for col_name, col_def in cupons_cols:
        if not _column_exists(inspector, "cupons", col_name):
            op.add_column("cupons", col_def)
    op.create_check_constraint("cupons_porcentagem_check", "cupons", "porcentagem_desconto >= 0 AND porcentagem_desconto <= 100")
    op.create_check_constraint(
        "cupons_tipo_desconto_check",
        "cupons",
        "tipo_desconto IN ('PERCENTUAL', 'VALOR_FIXO', 'FRETE_GRATIS')",
    )

    # 2) promocoes upgrade
    if not _column_exists(inspector, "promocoes", "ordem"):
        op.add_column("promocoes", sa.Column("ordem", sa.Integer(), server_default=sa.text("0"), nullable=False))

    # 3) configuracoes_loja upgrade
    cfg_cols = [
        ("frete_gratis_ativo", sa.Column("frete_gratis_ativo", sa.Boolean(), server_default=sa.text("false"), nullable=False)),
        ("frete_gratis_minimo", sa.Column("frete_gratis_minimo", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False)),
        ("cashback_ativo", sa.Column("cashback_ativo", sa.Boolean(), server_default=sa.text("false"), nullable=False)),
        ("cashback_percentual", sa.Column("cashback_percentual", sa.Numeric(precision=5, scale=2), server_default=sa.text("5"), nullable=False)),
        ("cashback_validade_dias", sa.Column("cashback_validade_dias", sa.Integer(), server_default=sa.text("20"), nullable=False)),
        ("cashback_minimo_pedido", sa.Column("cashback_minimo_pedido", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False)),
        ("meta_pixel_id", sa.Column("meta_pixel_id", sa.String(length=64), nullable=True)),
        ("google_analytics_id", sa.Column("google_analytics_id", sa.String(length=64), nullable=True)),
    ]
    for col_name, col_def in cfg_cols:
        if not _column_exists(inspector, "configuracoes_loja", col_name):
            op.add_column("configuracoes_loja", col_def)

    # 4) pedidos upgrade
    pedido_cols = [
        ("cashback_usado", sa.Column("cashback_usado", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False)),
        ("cashback_gerado", sa.Column("cashback_gerado", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False)),
        ("regra_promo_aplicada", sa.Column("regra_promo_aplicada", sa.String(length=120), nullable=True)),
    ]
    for col_name, col_def in pedido_cols:
        if not _column_exists(inspector, "pedidos", col_name):
            op.add_column("pedidos", col_def)

    # 5) regras_promocionais
    if not _table_exists(inspector, "regras_promocionais"):
        op.create_table(
            "regras_promocionais",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("titulo", sa.String(length=140), nullable=False),
            sa.Column("descricao", sa.Text(), nullable=True),
            sa.Column("tipo", sa.String(length=32), nullable=False),
            sa.Column("desconto_percentual", sa.Numeric(precision=5, scale=2), server_default=sa.text("0"), nullable=False),
            sa.Column("desconto_valor", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False),
            sa.Column("qtd_minima", sa.Integer(), server_default=sa.text("2"), nullable=False),
            sa.Column("pague_qtd", sa.Integer(), nullable=True),
            sa.Column("categoria_id", sa.UUID(), nullable=True),
            sa.Column("produtos_ids", sa.dialects.postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
            sa.Column("dias_semana", sa.dialects.postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[0, 1, 2, 3, 4, 5, 6]'::jsonb"), nullable=False),
            sa.Column("inicio_em", sa.DateTime(timezone=True), nullable=True),
            sa.Column("fim_em", sa.DateTime(timezone=True), nullable=True),
            sa.Column("badge_texto", sa.String(length=40), nullable=True),
            sa.Column("acumular_com_cupom", sa.Boolean(), server_default=sa.text("false"), nullable=False),
            sa.Column("ativo", sa.Boolean(), server_default=sa.text("true"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.ForeignKeyConstraint(["categoria_id"], ["categorias.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
            sa.CheckConstraint("tipo IN ('PROGRESSIVO_QTD', 'LEVE_X_PAGUE_Y', 'RELAMPAGO')", name="regras_promocionais_tipo_check"),
        )

    # 6) cashback_carteiras & cashback_movimentacoes
    if not _table_exists(inspector, "cashback_carteiras"):
        op.create_table(
            "cashback_carteiras",
            sa.Column("telefone", sa.String(length=32), nullable=False),
            sa.Column("cliente_nome", sa.String(length=150), nullable=True),
            sa.Column("saldo_atual", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False),
            sa.Column("expira_em", sa.DateTime(timezone=True), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.PrimaryKeyConstraint("telefone"),
        )

    if not _table_exists(inspector, "cashback_movimentacoes"):
        op.create_table(
            "cashback_movimentacoes",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("telefone", sa.String(length=32), nullable=False),
            sa.Column("pedido_id", sa.UUID(), nullable=True),
            sa.Column("tipo", sa.String(length=20), nullable=False),
            sa.Column("valor", sa.Numeric(precision=10, scale=2), nullable=False),
            sa.Column("descricao", sa.String(length=255), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.ForeignKeyConstraint(["pedido_id"], ["pedidos.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
            sa.CheckConstraint("tipo IN ('CREDITO', 'DEBITO', 'ESTORNO', 'EXPIRACAO')", name="cashback_movimentacoes_tipo_check"),
        )
        op.create_index(op.f("ix_cashback_movimentacoes_telefone"), "cashback_movimentacoes", ["telefone"], unique=False)

    # 7) carrinhos_abandonados & templates_crm_marketing
    if not _table_exists(inspector, "carrinhos_abandonados"):
        op.create_table(
            "carrinhos_abandonados",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("telefone", sa.String(length=32), nullable=False),
            sa.Column("cliente_nome", sa.String(length=150), nullable=True),
            sa.Column("itens", sa.dialects.postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
            sa.Column("subtotal", sa.Numeric(precision=10, scale=2), server_default=sa.text("0"), nullable=False),
            sa.Column("status", sa.String(length=20), server_default=sa.text("'PENDENTE'"), nullable=False),
            sa.Column("chamado_em", sa.DateTime(timezone=True), nullable=True),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.PrimaryKeyConstraint("id"),
            sa.CheckConstraint("status IN ('PENDENTE', 'CHAMADO', 'CONVERTIDO', 'DESCARTADO')", name="carrinhos_abandonados_status_check"),
        )
        op.create_index(op.f("ix_carrinhos_abandonados_telefone"), "carrinhos_abandonados", ["telefone"], unique=False)

    if not _table_exists(inspector, "templates_crm_marketing"):
        op.create_table(
            "templates_crm_marketing",
            sa.Column("id", sa.UUID(), nullable=False),
            sa.Column("titulo", sa.String(length=120), nullable=False),
            sa.Column("segmento", sa.String(length=40), server_default=sa.text("'inativos_30d'"), nullable=False),
            sa.Column("mensagem_template", sa.Text(), nullable=False),
            sa.Column("cupom_codigo", sa.String(length=60), nullable=True),
            sa.Column("ativo", sa.Boolean(), server_default=sa.text("true"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
            sa.PrimaryKeyConstraint("id"),
        )


def downgrade() -> None:
    op.drop_table("templates_crm_marketing")
    op.drop_index(op.f("ix_carrinhos_abandonados_telefone"), table_name="carrinhos_abandonados")
    op.drop_table("carrinhos_abandonados")
    op.drop_index(op.f("ix_cashback_movimentacoes_telefone"), table_name="cashback_movimentacoes")
    op.drop_table("cashback_movimentacoes")
    op.drop_table("cashback_carteiras")
    op.drop_table("regras_promocionais")
    for col_name in ("regra_promo_aplicada", "cashback_gerado", "cashback_usado"):
        op.drop_column("pedidos", col_name)
    for col_name in (
        "google_analytics_id",
        "meta_pixel_id",
        "cashback_minimo_pedido",
        "cashback_validade_dias",
        "cashback_percentual",
        "cashback_ativo",
        "frete_gratis_minimo",
        "frete_gratis_ativo",
    ):
        op.drop_column("configuracoes_loja", col_name)
    op.drop_column("promocoes", "ordem")
    op.execute("ALTER TABLE cupons DROP CONSTRAINT IF EXISTS cupons_tipo_desconto_check")
    op.execute("ALTER TABLE cupons DROP CONSTRAINT IF EXISTS cupons_porcentagem_check")
    for col_name in (
        "somente_primeira_compra",
        "usos_atuais",
        "limite_usos",
        "valor_minimo_pedido",
        "valor_desconto",
        "tipo_desconto",
    ):
        op.drop_column("cupons", col_name)
    op.create_check_constraint("cupons_porcentagem_check", "cupons", "porcentagem_desconto >= 1 AND porcentagem_desconto <= 100")
