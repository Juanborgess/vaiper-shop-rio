import uuid
from datetime import datetime
from decimal import Decimal
from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column
from src.config.database import Base


class RegraPromocional(Base):
    __tablename__ = "regras_promocionais"
    __table_args__ = (
        CheckConstraint(
            "tipo IN ('PROGRESSIVO_QTD', 'LEVE_X_PAGUE_Y', 'RELAMPAGO')",
            name="regras_promocionais_tipo_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    titulo: Mapped[str] = mapped_column(String(140), nullable=False)
    descricao: Mapped[str | None] = mapped_column(Text, nullable=True)
    tipo: Mapped[str] = mapped_column(String(32), nullable=False)
    desconto_percentual: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), nullable=False, default=Decimal("0.00"), server_default=text("0")
    )
    desconto_valor: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00"), server_default=text("0")
    )
    qtd_minima: Mapped[int] = mapped_column(Integer, nullable=False, default=2, server_default=text("2"))
    pague_qtd: Mapped[int | None] = mapped_column(Integer, nullable=True)
    categoria_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categorias.id", ondelete="SET NULL"), nullable=True
    )
    produtos_ids: Mapped[list] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    dias_semana: Mapped[list] = mapped_column(
        JSONB, default=lambda: [0, 1, 2, 3, 4, 5, 6], server_default=text("'[0, 1, 2, 3, 4, 5, 6]'::jsonb"), nullable=False
    )
    inicio_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    fim_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    badge_texto: Mapped[str | None] = mapped_column(String(40), nullable=True)
    acumular_com_cupom: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("false"))
    ativo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), nullable=False)


class CashbackCarteira(Base):
    __tablename__ = "cashback_carteiras"

    telefone: Mapped[str] = mapped_column(String(32), primary_key=True)
    cliente_nome: Mapped[str | None] = mapped_column(String(150), nullable=True)
    saldo_atual: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00"), server_default=text("0")
    )
    expira_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), nullable=False)


class CashbackMovimentacao(Base):
    __tablename__ = "cashback_movimentacoes"
    __table_args__ = (
        CheckConstraint(
            "tipo IN ('CREDITO', 'DEBITO', 'ESTORNO', 'EXPIRACAO')",
            name="cashback_movimentacoes_tipo_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    telefone: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    pedido_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("pedidos.id", ondelete="SET NULL"), nullable=True
    )
    tipo: Mapped[str] = mapped_column(String(20), nullable=False)
    valor: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    descricao: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), nullable=False)


class CarrinhoAbandonado(Base):
    __tablename__ = "carrinhos_abandonados"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDENTE', 'CHAMADO', 'CONVERTIDO', 'DESCARTADO')",
            name="carrinhos_abandonados_status_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    telefone: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    cliente_nome: Mapped[str | None] = mapped_column(String(150), nullable=True)
    itens: Mapped[list] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    subtotal: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00"), server_default=text("0")
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDENTE", server_default=text("'PENDENTE'"))
    chamado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), nullable=False)


class TemplateCrmMarketing(Base):
    __tablename__ = "templates_crm_marketing"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    titulo: Mapped[str] = mapped_column(String(120), nullable=False)
    segmento: Mapped[str] = mapped_column(String(40), nullable=False, default="inativos_30d", server_default=text("'inativos_30d'"))
    mensagem_template: Mapped[str] = mapped_column(Text, nullable=False)
    cupom_codigo: Mapped[str | None] = mapped_column(String(60), nullable=True)
    ativo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), nullable=False)
