import uuid
from datetime import datetime, time
from decimal import Decimal
from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Numeric, String, Text, Time, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from src.config.database import Base


class Categoria(Base):
    __tablename__ = "categorias"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    nome: Mapped[str] = mapped_column(String, nullable=False)
    ordem: Mapped[int | None] = mapped_column(Integer, default=0, server_default=text("0"), nullable=True)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    produtos: Mapped[list["Produto"]] = relationship(back_populates="categoria_rel")


class Produto(Base):
    __tablename__ = "produtos"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    nome: Mapped[str] = mapped_column(String, nullable=False)
    descricao: Mapped[str | None] = mapped_column(Text, nullable=True)
    valor: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    valor_promocional: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    categoria: Mapped[str] = mapped_column(String, nullable=False)
    categoria_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("categorias.id", ondelete="SET NULL"), nullable=True
    )
    badge: Mapped[str | None] = mapped_column(String, nullable=True)
    imagem_url: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    puffs: Mapped[int | None] = mapped_column(Integer, nullable=True)
    ordem: Mapped[int | None] = mapped_column(Integer, default=0, server_default=text("0"), nullable=True)
    especificacoes: Mapped[dict | None] = mapped_column(JSONB, default=dict, server_default=text("'{}'::jsonb"), nullable=True)
    variacoes: Mapped[list | None] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=True)
    ativo: Mapped[bool | None] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=True)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    categoria_rel: Mapped["Categoria | None"] = relationship(back_populates="produtos")


class Cupom(Base):
    __tablename__ = "cupons"
    __table_args__ = (
        CheckConstraint("porcentagem_desconto >= 0 AND porcentagem_desconto <= 100", name="cupons_porcentagem_check"),
        CheckConstraint(
            "tipo_desconto IN ('PERCENTUAL', 'VALOR_FIXO', 'FRETE_GRATIS')",
            name="cupons_tipo_desconto_check",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    codigo: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    porcentagem_desconto: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    tipo_desconto: Mapped[str] = mapped_column(
        String(20), nullable=False, default="PERCENTUAL", server_default=text("'PERCENTUAL'")
    )
    valor_desconto: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00"), server_default=text("0")
    )
    valor_minimo_pedido: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("0.00"), server_default=text("0")
    )
    limite_usos: Mapped[int | None] = mapped_column(Integer, nullable=True)
    usos_atuais: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    somente_primeira_compra: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("false")
    )
    ativo: Mapped[bool | None] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=True)
    validade: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class Motoboy(Base):
    __tablename__ = "motoboys"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    nome: Mapped[str] = mapped_column(String, nullable=False)
    telefone: Mapped[str] = mapped_column(String, nullable=False)
    ativo: Mapped[bool | None] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=True)

    pedidos: Mapped[list["Pedido"]] = relationship(back_populates="motoboy")


class TaxaFrete(Base):
    __tablename__ = "taxas_frete"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    bairro: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    valor: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    unidade_google: Mapped[str] = mapped_column(
        String(24), nullable=False, default="zona_sul", server_default=text("'zona_sul'")
    )
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=text("now()"))


class Promocao(Base):
    __tablename__ = "promocoes"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    titulo: Mapped[str | None] = mapped_column(String, nullable=True)
    descricao: Mapped[str | None] = mapped_column(Text, nullable=True)
    link_destino: Mapped[str | None] = mapped_column(String, nullable=True)
    secao: Mapped[str | None] = mapped_column(String, nullable=True)
    imagem_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    produtos_ids: Mapped[list | None] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=True)
    ativo: Mapped[bool | None] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=True)
    card_tipo: Mapped[str | None] = mapped_column(String, default="custom", server_default=text("'custom'"))
    card_produto_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("produtos.id", ondelete="SET NULL"), nullable=True
    )
    card_titulo: Mapped[str | None] = mapped_column(String, nullable=True)
    card_subtitulo: Mapped[str | None] = mapped_column(String, nullable=True)
    ordem: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=text("now()"))


class ConfiguracaoLoja(Base):
    __tablename__ = "configuracoes_loja"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    banner_primeira_compra_ativo: Mapped[bool | None] = mapped_column(Boolean, default=True, server_default=text("true"), nullable=True)
    texto_banner: Mapped[str | None] = mapped_column(
        String, default="Ganhe 10% OFF na sua primeira compra!", server_default=text("'Ganhe 10% OFF na sua primeira compra!'")
    )
    chave_pix: Mapped[str | None] = mapped_column(String, default="21967085812", server_default=text("'21967085812'"))
    horario_abertura: Mapped[time | None] = mapped_column(Time, default=time(11, 0), server_default=text("'11:00:00'"))
    horario_fechamento: Mapped[time | None] = mapped_column(Time, default=time(23, 0), server_default=text("'23:00:00'"))
    dias_funcionamento: Mapped[list | None] = mapped_column(JSONB, default=lambda: [0, 1, 2, 3, 4, 5, 6], server_default=text("'[0, 1, 2, 3, 4, 5, 6]'::jsonb"), nullable=True)
    pedido_minimo: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"), nullable=True)
    frete_gratis_ativo: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    frete_gratis_minimo: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"), nullable=False)
    cashback_ativo: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    cashback_percentual: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("5.00"), server_default=text("5"), nullable=False)
    cashback_validade_dias: Mapped[int] = mapped_column(Integer, default=20, server_default=text("20"), nullable=False)
    cashback_minimo_pedido: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"), nullable=False)
    meta_pixel_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    google_analytics_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    vapid_public_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    vapid_private_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    google_review_url_zonasul: Mapped[str | None] = mapped_column(
        Text,
        default="https://share.google/gjmeRG8f1OIGYOBAX",
        server_default=text("'https://share.google/gjmeRG8f1OIGYOBAX'"),
        nullable=True,
    )
    google_review_url_barra: Mapped[str | None] = mapped_column(
        Text,
        default="https://share.google/AtQgGxRt2ijIW0Wns",
        server_default=text("'https://share.google/AtQgGxRt2ijIW0Wns'"),
        nullable=True,
    )
    auto_review_whatsapp_ativo: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=text("false"), nullable=False
    )
    auto_review_delay_minutes: Mapped[int] = mapped_column(
        Integer, default=45, server_default=text("45"), nullable=False
    )


class Pedido(Base):
    __tablename__ = "pedidos"
    __table_args__ = (
        CheckConstraint("metodo_pagamento IN ('PIX', 'DEBITO', 'CREDITO', 'DINHEIRO')", name="pedidos_metodo_pagamento_check"),
        CheckConstraint("status IN ('RECEBIDO', 'PREPARANDO', 'SAIU_ENTREGA', 'ENTREGUE', 'CANCELADO')", name="pedidos_status_check"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    codigo_pedido: Mapped[int] = mapped_column(
        Integer,
        unique=True,
        server_default=text("nextval('pedidos_codigo_pedido_seq'::regclass)"),
    )
    cliente_nome: Mapped[str] = mapped_column(String, nullable=False)
    cliente_telefone: Mapped[str] = mapped_column(String, nullable=False)
    bairro: Mapped[str] = mapped_column(String, nullable=False)
    endereco_completo: Mapped[str] = mapped_column(Text, nullable=False)
    metodo_pagamento: Mapped[str | None] = mapped_column(String, nullable=True)
    subtotal: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    taxa_entrega: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    total: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    cupom_aplicado: Mapped[str | None] = mapped_column(String, nullable=True)
    is_agendado: Mapped[bool | None] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=True)
    status: Mapped[str | None] = mapped_column(String, default="RECEBIDO", server_default=text("'RECEBIDO'"), nullable=True)
    motoboy_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("motoboys.id", ondelete="SET NULL"), nullable=True
    )
    origem: Mapped[str] = mapped_column(String(32), default="SITE", server_default=text("'SITE'"))
    loja_codigo: Mapped[str] = mapped_column(String(32), default="vaiper", server_default=text("'vaiper'"))
    desconto: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"))
    cashback_usado: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"), nullable=False)
    cashback_gerado: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), server_default=text("0"), nullable=False)
    regra_promo_aplicada: Mapped[str | None] = mapped_column(String(120), nullable=True)
    troco_para: Mapped[Decimal | None] = mapped_column(Numeric(10, 2), nullable=True)
    avaliacao_status: Mapped[str] = mapped_column(
        String(24), default="PENDENTE", server_default=text("'PENDENTE'"), nullable=False
    )
    avaliacao_solicitada_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    entregue_em: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    motoboy: Mapped["Motoboy | None"] = relationship(back_populates="pedidos")
    itens: Mapped[list["ItemPedido"]] = relationship(back_populates="pedido", cascade="all, delete-orphan")


class ItemPedido(Base):
    __tablename__ = "itens_pedido"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    pedido_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("pedidos.id", ondelete="CASCADE"), nullable=False
    )
    produto_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("produtos.id"), nullable=False
    )
    quantidade: Mapped[int] = mapped_column(Integer, nullable=False)
    preco_unitario: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    variacoes: Mapped[list | None] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=True)
    observacao: Mapped[str | None] = mapped_column(Text, nullable=True)

    pedido: Mapped["Pedido"] = relationship(back_populates="itens")
    produto: Mapped["Produto"] = relationship()


class ClienteView(Base):
    __tablename__ = "clientes_view"
    __table_args__ = {"info": {"is_view": True}}

    telefone: Mapped[str] = mapped_column(String, primary_key=True)
    nome: Mapped[str | None] = mapped_column(Text)
    total_pedidos: Mapped[int | None] = mapped_column(Integer)
    total_gasto: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    ultimo_pedido: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
