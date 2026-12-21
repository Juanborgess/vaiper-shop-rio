from src.config.database import Base
from src.models.legacy import (
    Categoria,
    ClienteView,
    ConfiguracaoLoja,
    Cupom,
    ItemPedido,
    Motoboy,
    Pedido,
    Produto,
    Promocao,
    TaxaFrete,
)
from src.models.finance import CaixaDiario, DespesaFinanceira, MovimentacaoCaixa
from src.models.marketing import (
    CarrinhoAbandonado,
    CashbackCarteira,
    CashbackMovimentacao,
    RegraPromocional,
    TemplateCrmMarketing,
)
from src.models.push import PushSubscription
from src.models.whatsapp import AdminUser, WhatsAppInstance, WhatsAppSession

__all__ = [
    "Base",
    "Categoria",
    "Produto",
    "Cupom",
    "Motoboy",
    "TaxaFrete",
    "Promocao",
    "ConfiguracaoLoja",
    "Pedido",
    "ItemPedido",
    "ClienteView",
    "AdminUser",
    "WhatsAppInstance",
    "WhatsAppSession",
    "CaixaDiario",
    "MovimentacaoCaixa",
    "DespesaFinanceira",
    "RegraPromocional",
    "CashbackCarteira",
    "CashbackMovimentacao",
    "CarrinhoAbandonado",
    "TemplateCrmMarketing",
    "PushSubscription",
]
