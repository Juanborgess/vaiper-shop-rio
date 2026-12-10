from datetime import date, datetime
from decimal import Decimal
import uuid
from sqlalchemy import Date, DateTime, ForeignKey, Integer, Numeric, String, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from src.config.database import Base


class CaixaDiario(Base):
    __tablename__ = "caixas_diarios"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    loja_codigo: Mapped[str] = mapped_column(String(32), default="vaiper", server_default=text("'vaiper'"), index=True)
    status: Mapped[str] = mapped_column(String(16), default="ABERTO", server_default=text("'ABERTO'"), index=True)
    aberto_por: Mapped[str] = mapped_column(String(160), nullable=False)
    aberto_em: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), nullable=False)
    saldo_inicial: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))

    fechado_por: Mapped[str | None] = mapped_column(String(160), nullable=True)
    fechado_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    pedidos_validos: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))
    total_vendas_sistema: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    total_pix_sistema: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    total_credito_sistema: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    total_debito_sistema: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    total_dinheiro_sistema: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    total_taxas_entrega: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    total_suprimentos: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    total_sangrias: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))

    valor_informado_dinheiro: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    valor_informado_pix: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    valor_informado_cartao: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    diferenca_quebra: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    observacoes: Mapped[str | None] = mapped_column(Text, nullable=True)

    movimentacoes: Mapped[list["MovimentacaoCaixa"]] = relationship(
        back_populates="caixa", cascade="all, delete-orphan", order_by="MovimentacaoCaixa.created_at.desc()"
    )


class MovimentacaoCaixa(Base):
    __tablename__ = "movimentacoes_caixa"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    caixa_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("caixas_diarios.id", ondelete="CASCADE"), nullable=False, index=True
    )
    tipo: Mapped[str] = mapped_column(String(20), nullable=False)  # SANGRIA | SUPRIMENTO
    valor: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    motivo: Mapped[str] = mapped_column(String(255), nullable=False)
    criado_por: Mapped[str] = mapped_column(String(160), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    caixa: Mapped["CaixaDiario"] = relationship(back_populates="movimentacoes")


class DespesaFinanceira(Base):
    __tablename__ = "despesas_financeiras"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    loja_codigo: Mapped[str] = mapped_column(String(32), default="vaiper", server_default=text("'vaiper'"), index=True)
    categoria: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    descricao: Mapped[str] = mapped_column(String(255), nullable=False)
    valor: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    data_referencia: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    forma_pagamento: Mapped[str] = mapped_column(String(32), default="PIX", server_default=text("'PIX'"))
    criado_por: Mapped[str] = mapped_column(String(160), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
