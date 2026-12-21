from datetime import datetime, time
from decimal import Decimal
from typing import Any, Literal
import uuid
from pydantic import BaseModel, ConfigDict, Field


class AdminUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    email: str
    role: str
    is_active: bool
    created_at: datetime | None = None


class AdminUserCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=6, max_length=128)
    role: Literal["ADMIN", "OPERADOR"] = "ADMIN"


class AdminUserUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    password: str | None = Field(default=None, min_length=6, max_length=128)
    role: Literal["ADMIN", "OPERADOR"] | None = None
    is_active: bool | None = None


class LoginRequest(BaseModel):
    email: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: AdminUserOut


class CategoriaBase(BaseModel):
    nome: str = Field(min_length=1, max_length=120)
    ordem: int = 0


class CategoriaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nome: str
    ordem: int | None = 0
    produtos_count: int = 0
    created_at: datetime | None = None


class ReorderItem(BaseModel):
    id: uuid.UUID
    ordem: int
    categoria: str | None = None
    categoria_id: uuid.UUID | None = None


class ProdutoIn(BaseModel):
    nome: str = Field(min_length=1, max_length=200)
    descricao: str | None = None
    valor: Decimal = Field(gt=0)
    valor_promocional: Decimal | None = Field(default=None, gt=0)
    categoria: str = Field(min_length=1)
    categoria_id: uuid.UUID | None = None
    badge: str | None = None
    imagem_url: str = ""
    puffs: int | None = Field(default=None, ge=0)
    ordem: int = 0
    especificacoes: dict[str, Any] = Field(default_factory=dict)
    variacoes: list[dict[str, Any]] = Field(default_factory=list)
    ativo: bool = True


class ProdutoUpdate(BaseModel):
    nome: str | None = Field(default=None, min_length=1, max_length=200)
    descricao: str | None = None
    valor: Decimal | None = Field(default=None, gt=0)
    valor_promocional: Decimal | None = None
    categoria: str | None = None
    categoria_id: uuid.UUID | None = None
    badge: str | None = None
    imagem_url: str | None = None
    puffs: int | None = None
    ordem: int | None = None
    especificacoes: dict[str, Any] | None = None
    variacoes: list[dict[str, Any]] | None = None
    ativo: bool | None = None


class ProdutoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nome: str
    descricao: str | None = None
    valor: float
    valor_promocional: float | None = None
    categoria: str
    categoria_id: uuid.UUID | None = None
    badge: str | None = None
    imagem_url: str
    puffs: int | None = None
    ordem: int | None = 0
    especificacoes: dict[str, Any] | None = None
    variacoes: list[dict[str, Any]] | None = None
    ativo: bool | None = True
    created_at: datetime | None = None


class TaxaFreteIn(BaseModel):
    bairro: str = Field(min_length=1, max_length=150)
    valor: Decimal = Field(ge=0)
    unidade_google: str = Field(default="zona_sul", pattern="^(zona_sul|barra)$")


class TaxaFreteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    bairro: str
    valor: float
    unidade_google: str = "zona_sul"
    created_at: datetime | None = None


class CupomIn(BaseModel):
    codigo: str = Field(min_length=1, max_length=60)
    porcentagem_desconto: int = Field(default=0, ge=0, le=100)
    tipo_desconto: Literal["PERCENTUAL", "VALOR_FIXO", "FRETE_GRATIS"] = "PERCENTUAL"
    valor_desconto: Decimal = Field(default=Decimal("0.00"), ge=0)
    valor_minimo_pedido: Decimal = Field(default=Decimal("0.00"), ge=0)
    limite_usos: int | None = Field(default=None, ge=1)
    somente_primeira_compra: bool = False
    ativo: bool = True
    validade: datetime | None = None


class CupomOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    codigo: str
    porcentagem_desconto: int = 0
    tipo_desconto: str = "PERCENTUAL"
    valor_desconto: float = 0.0
    valor_minimo_pedido: float = 0.0
    limite_usos: int | None = None
    usos_atuais: int = 0
    somente_primeira_compra: bool = False
    ativo: bool | None = True
    validade: datetime | None = None


class CupomValidateOut(BaseModel):
    codigo: str
    porcentagem_desconto: int = 0
    tipo_desconto: str = "PERCENTUAL"
    valor_desconto: float = 0.0
    valor_minimo_pedido: float = 0.0
    somente_primeira_compra: bool = False


class MotoboyIn(BaseModel):
    nome: str = Field(min_length=1, max_length=120)
    telefone: str = Field(default="", max_length=40)
    ativo: bool = True


class MotoboyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    nome: str
    telefone: str
    ativo: bool | None = True


class MotoboyMiniOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nome: str
    telefone: str


class PromocaoIn(BaseModel):
    titulo: str | None = None
    descricao: str | None = None
    link_destino: str | None = "#catalogo"
    secao: str | None = "highlight"
    imagem_url: str | None = None
    produtos_ids: list[str] = Field(default_factory=list)
    ativo: bool = True
    card_tipo: str | None = "custom"
    card_produto_id: uuid.UUID | None = None
    card_titulo: str | None = None
    card_subtitulo: str | None = None
    ordem: int = 0


class PromocaoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    titulo: str | None = None
    descricao: str | None = None
    link_destino: str | None = None
    secao: str | None = None
    imagem_url: str | None = None
    produtos_ids: list[Any] | None = None
    ativo: bool | None = True
    card_tipo: str | None = None
    card_produto_id: uuid.UUID | None = None
    card_titulo: str | None = None
    card_subtitulo: str | None = None
    ordem: int = 0
    created_at: datetime | None = None


class ConfiguracaoLojaIn(BaseModel):
    banner_primeira_compra_ativo: bool | None = None
    texto_banner: str | None = None
    chave_pix: str | None = None
    horario_abertura: time | None = None
    horario_fechamento: time | None = None
    dias_funcionamento: list[int] | None = None
    pedido_minimo: Decimal | None = Field(default=None, ge=0)
    frete_gratis_ativo: bool | None = None
    frete_gratis_minimo: Decimal | None = Field(default=None, ge=0)
    cashback_ativo: bool | None = None
    cashback_percentual: Decimal | None = Field(default=None, ge=0, le=100)
    cashback_validade_dias: int | None = Field(default=None, ge=1, le=365)
    cashback_minimo_pedido: Decimal | None = Field(default=None, ge=0)
    meta_pixel_id: str | None = None
    google_analytics_id: str | None = None
    google_review_url_zonasul: str | None = None
    google_review_url_barra: str | None = None
    auto_review_whatsapp_ativo: bool | None = False
    auto_review_delay_minutes: int | None = Field(default=45, ge=5, le=240)


class ConfiguracaoLojaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    banner_primeira_compra_ativo: bool | None = True
    texto_banner: str | None = None
    chave_pix: str | None = None
    horario_abertura: time | None = None
    horario_fechamento: time | None = None
    dias_funcionamento: list[int] | None = None
    pedido_minimo: float | None = 0.0
    frete_gratis_ativo: bool = False
    frete_gratis_minimo: float = 0.0
    cashback_ativo: bool = False
    cashback_percentual: float = 5.0
    cashback_validade_dias: int = 20
    cashback_minimo_pedido: float = 0.0
    meta_pixel_id: str | None = None
    google_analytics_id: str | None = None
    google_review_url_zonasul: str | None = None
    google_review_url_barra: str | None = None
    auto_review_whatsapp_ativo: bool = False
    auto_review_delay_minutes: int = 45
    is_store_open: bool = True


class OrderItemVariationSelection(BaseModel):
    grupo_nome: str
    opcoes: list[dict[str, Any]] = Field(default_factory=list)


class OrderItemCreate(BaseModel):
    produto_id: uuid.UUID
    quantidade: int = Field(ge=1, le=99)
    variacoes: list[OrderItemVariationSelection] = Field(default_factory=list)
    observacao: str | None = None


class OrderCreate(BaseModel):
    cliente_nome: str = Field(min_length=2, max_length=150)
    cliente_telefone: str = Field(min_length=6, max_length=40)
    bairro: str = Field(min_length=1, max_length=150)
    endereco_completo: str = Field(min_length=3, max_length=500)
    metodo_pagamento: Literal["PIX", "DEBITO", "CREDITO", "DINHEIRO"]
    cupom_aplicado: str | None = None
    cashback_aplicado: Decimal | None = Field(default=None, ge=0)
    troco_para: Decimal | None = Field(default=None, gt=0)
    itens: list[OrderItemCreate] = Field(min_length=1)


class OrderCreatedOut(BaseModel):
    id: uuid.UUID
    codigo_pedido: int
    subtotal: float
    desconto: float
    cashback_usado: float = 0.0
    cashback_gerado: float = 0.0
    regra_promo_aplicada: str | None = None
    taxa_entrega: float
    total: float
    is_agendado: bool
    status: str


class ItemPedidoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    pedido_id: uuid.UUID
    produto_id: uuid.UUID
    quantidade: int
    preco_unitario: float
    variacoes: list[Any] | None = None
    observacao: str | None = None
    produto_nome: str | None = None


class PedidoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    codigo_pedido: int
    cliente_nome: str
    cliente_telefone: str
    bairro: str
    endereco_completo: str
    metodo_pagamento: str | None = None
    subtotal: float | None = None
    taxa_entrega: float | None = None
    desconto: float = 0.0
    cashback_usado: float = 0.0
    cashback_gerado: float = 0.0
    regra_promo_aplicada: str | None = None
    total: float | None = None
    troco_para: float | None = None
    cupom_aplicado: str | None = None
    is_agendado: bool | None = False
    status: str | None = "RECEBIDO"
    origem: str = "SITE"
    loja_codigo: str = "vaiper"
    motoboy_id: uuid.UUID | None = None
    motoboys: MotoboyMiniOut | None = None
    entregue_em: datetime | None = None
    avaliacao_status: str = "PENDENTE"
    avaliacao_solicitada_em: datetime | None = None
    google_unit_label: str | None = None
    google_review_url: str | None = None
    created_at: datetime | None = None
    itens: list[ItemPedidoOut] = Field(default_factory=list)


class PedidoStatusUpdate(BaseModel):
    status: Literal["RECEBIDO", "PREPARANDO", "SAIU_ENTREGA", "ENTREGUE", "CANCELADO"]


class PedidoDispatchUpdate(BaseModel):
    motoboy_id: uuid.UUID | None = None


class ClienteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    telefone: str
    nome: str | None = None
    total_pedidos: int | None = 0
    total_gasto: float | None = 0.0
    ultimo_pedido: datetime | None = None
