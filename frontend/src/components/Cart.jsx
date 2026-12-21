import React, { useState } from 'react';
import { X, Trash2, ShoppingBag, ArrowRight, ArrowLeft, MapPin, CreditCard, User, Send, Clock, ChevronDown, Tag, Truck, Wallet, Sparkles } from 'lucide-react';
import useCartStore from '../store/cartStore';
import useCatalogStore from '../store/useCatalogStore';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import toast from 'react-hot-toast';
import { trackEvent } from '../utils/tracking';

const WHATSAPP_NUMBER = import.meta.env.VITE_STORE_WHATSAPP || "5521967085812";
const STORE_URL = (import.meta.env.VITE_STORE_URL || "https://vaipershoprio.com.br").replace(/\/$/, "");

const Cart = () => {
  const { items, isOpen, closeCart, updateQuantity, removeItem, getSubtotal, clearCart } = useCartStore();
  const navigate = useNavigate();

  // Estados do Checkout
  const [isCheckoutMode, setIsCheckoutMode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    nome: '',
    telefone: '',
    cep: '',
    bairro: '',
    endereco: '',
    complemento: '',
    pagamento: '',
    troco: ''
  });
  const [cepLoading, setCepLoading] = useState(false);
  const [cepHint, setCepHint] = useState('');

  // Estados de Cupom
  const [showCouponBox, setShowCouponBox] = useState(false);
  const [cupomInput, setCupomInput] = useState('');
  const [cupomAtivo, setCupomAtivo] = useState(null); // { codigo, porcentagem_desconto }
  const [cupomLoading, setCupomLoading] = useState(false);
  const [cupomError, setCupomError] = useState('');

  // Estados de Frete e Configurações da Loja (compartilhados em cache)
  const bairrosOrdenados = useCatalogStore((state) => state.fretes);
  const storeConfig = useCatalogStore((state) => state.config);
  const fetchFretes = useCatalogStore((state) => state.fetchFretes);
  const fetchConfig = useCatalogStore((state) => state.fetchConfig);
  const [isStoreOpen, setIsStoreOpen] = useState(true);
  const [useCashback, setUseCashback] = useState(false);
  const [cartPreview, setCartPreview] = useState(null);

  // Cálculos Financeiros e Pedido Mínimo Dinâmico
  const subtotal = getSubtotal();
  const minimumOrderValue = storeConfig && storeConfig.pedido_minimo !== undefined && storeConfig.pedido_minimo !== null
    ? Math.max(0, Number(storeConfig.pedido_minimo))
    : 0;
  const hasMinimum = minimumOrderValue > 0;
  const isMinimumMet = !hasMinimum || subtotal >= minimumOrderValue;
  const amountToMinimum = hasMinimum ? Math.max(0, minimumOrderValue - subtotal) : 0;
  const progressPercentage = hasMinimum ? Math.min(100, (subtotal / minimumOrderValue) * 100) : 100;

  React.useEffect(() => {
    if (isOpen) {
      fetchFretes();
      fetchConfig();
    }
  }, [isOpen, fetchFretes, fetchConfig]);

  React.useEffect(() => {
    if (storeConfig) {
      if (typeof storeConfig.is_store_open === 'boolean') {
        setIsStoreOpen(storeConfig.is_store_open);
        return;
      }
      const now = new Date();
      const currentDay = now.getDay();
      const currentTimeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const isOpenDay = (storeConfig.dias_funcionamento || []).includes(currentDay);
      let isOpenTime = false;
      if (storeConfig.horario_abertura && storeConfig.horario_fechamento) {
        const abre = storeConfig.horario_abertura.substring(0, 5);
        const fecha = storeConfig.horario_fechamento.substring(0, 5);
        isOpenTime = abre <= fecha ? (currentTimeStr >= abre && currentTimeStr <= fecha) : (currentTimeStr >= abre || currentTimeStr <= fecha);
      }
      setIsStoreOpen(isOpenDay && isOpenTime);
    }
  }, [storeConfig, isOpen]);

  // Prévia em tempo real no servidor (regras automáticas, frete grátis, cupom e cashback)
  React.useEffect(() => {
    if (!isOpen || items.length === 0) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const availableCashback = cartPreview?.cashback_disponivel ?? 0;
        const { data } = await api.post('/cart/preview', {
          bairro: formData.bairro || null,
          cupom_aplicado: cupomAtivo ? cupomAtivo.codigo : null,
          cliente_telefone: formData.telefone.trim() || null,
          cashback_aplicado: useCashback ? (availableCashback > 0 ? availableCashback : 99999) : 0,
          itens: items.map((item) => ({
            produto_id: item.id,
            quantidade: item.quantity,
            variacoes: item.variacoes_selecionadas || [],
            observacao: item.observacao || null,
          })),
        });
        if (!cancelled && data) {
          setCartPreview(data);
        }
      } catch {
        // Fallback client-side numbers remain intact on transient failure
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, items, formData.bairro, formData.telefone, cupomAtivo, useCashback, cartPreview?.cashback_disponivel]);

  // Registro silencioso de carrinho abandonado quando o cliente digita WhatsApp no checkout
  React.useEffect(() => {
    if (!isCheckoutMode || items.length === 0) return undefined;
    const digits = formData.telefone.replace(/\D/g, '');
    if (digits.length < 8) return undefined;

    const timer = setTimeout(() => {
      const trackedItems = items.map((i) => {
        const sabores = Array.isArray(i.variacoes_selecionadas)
          ? i.variacoes_selecionadas
              .flatMap((v) =>
                (v.opcoes || []).map((o) =>
                  Number(o.quantidade || 1) > 1 ? `${o.quantidade}x ${o.nome}` : o.nome
                )
              )
              .filter(Boolean)
              .join(', ')
          : '';
        return {
          produto_id: i.id,
          nome: i.nome,
          quantidade: i.quantity,
          preco: i.valor_final || i.valor,
          ...(sabores ? { sabores } : {}),
          ...(i.observacao ? { observacao: i.observacao } : {}),
        };
      });

      if (formData.bairro || formData.pagamento || formData.endereco.trim()) {
        trackedItems.push({
          _is_checkout_meta: true,
          bairro: formData.bairro || null,
          pagamento: formData.pagamento || null,
          endereco: formData.endereco.trim() || null,
        });
      }

      api
        .post('/cart/abandon-track', {
          cliente_nome: formData.nome.trim() || null,
          cliente_telefone: formData.telefone.trim(),
          subtotal,
          itens: trackedItems,
        })
        .catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    isCheckoutMode,
    formData.nome,
    formData.telefone,
    formData.bairro,
    formData.pagamento,
    formData.endereco,
    items,
    subtotal,
  ]);

  // Frete & Totais (sincronizados com /cart/preview quando disponível)
  const selectedBairroObj = bairrosOrdenados.find(b => b.bairro === formData.bairro);
  const baseFrete = selectedBairroObj ? selectedBairroObj.valor : 0;
  const freteGratisAtivo = Boolean(storeConfig?.frete_gratis_ativo) && Number(storeConfig?.frete_gratis_minimo || 0) > 0;
  const freteGratisMinimo = Number(storeConfig?.frete_gratis_minimo || 0);
  const freteGratisProgresso = freteGratisAtivo && freteGratisMinimo > 0
    ? Math.min(100, (subtotal / freteGratisMinimo) * 100)
    : 0;
  const faltamFreteGratis = freteGratisAtivo ? Math.max(0, freteGratisMinimo - subtotal) : 0;

  const formatCouponBadge = (cup) => {
    if (!cup) return '';
    if (cup.tipo_desconto === 'FRETE_GRATIS') return 'FRETE GRÁTIS';
    if (cup.tipo_desconto === 'VALOR_FIXO') return `-R$ ${Number(cup.valor_desconto || 0).toFixed(2).replace('.', ',')}`;
    return `-${cup.porcentagem_desconto || 0}%`;
  };

  const clientCouponDiscount = cupomAtivo
    ? cupomAtivo.tipo_desconto === 'VALOR_FIXO'
      ? Math.min(subtotal, Number(cupomAtivo.valor_desconto || 0))
      : cupomAtivo.tipo_desconto === 'FRETE_GRATIS'
        ? 0
        : subtotal * ((cupomAtivo.porcentagem_desconto || 0) / 100)
    : 0;

  const serverSubtotal = cartPreview ? Number(cartPreview.subtotal) : subtotal;
  const descontoRegra = cartPreview ? Number(cartPreview.desconto_regra || 0) : 0;
  const descontoCupom = cartPreview ? Number(cartPreview.desconto_cupom || 0) : clientCouponDiscount;
  const valorDesconto = cartPreview ? Number(cartPreview.desconto_total || 0) : clientCouponDiscount;
  const cashbackDisponivel = cartPreview ? Number(cartPreview.cashback_disponivel || 0) : 0;
  const cashbackUsado = cartPreview ? Number(cartPreview.cashback_usado || 0) : 0;
  const cashbackGerado = cartPreview ? Number(cartPreview.cashback_gerado || 0) : 0;
  const frete = cartPreview
    ? Number(cartPreview.taxa_entrega_final ?? baseFrete)
    : (freteGratisAtivo && subtotal >= freteGratisMinimo) || cupomAtivo?.tipo_desconto === 'FRETE_GRATIS'
      ? 0
      : baseFrete;
  const totalGeral = cartPreview
    ? Number(cartPreview.total)
    : Math.max(0, subtotal - valorDesconto + frete);

  if (!isOpen && items.length === 0) return null;

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (name === 'bairro' && value) {
      setCepHint('');
    }
  };

  const handleCepChange = async (e) => {
    const value = e.target.value.replace(/\D/g, '');

    let masked = value;
    if (value.length > 5) {
      masked = value.replace(/^(\d{5})(\d)/, '$1-$2');
    }

    setFormData(prev => ({ ...prev, cep: masked }));
    setCepHint('');

    if (value.length === 8) {
      setCepLoading(true);
      try {
        const response = await fetch(`https://viacep.com.br/ws/${value}/json/`);
        const data = await response.json();

        if (!data.erro) {
          const normalizedViaCepBairro = (data.bairro || '').toLowerCase().trim();
          const matchedBairro = bairrosOrdenados.find((b) => {
            const nameLower = b.bairro.toLowerCase().trim();
            return nameLower === normalizedViaCepBairro || normalizedViaCepBairro.includes(nameLower);
          });

          setFormData(prev => ({
            ...prev,
            endereco: data.logradouro || prev.endereco,
            bairro: matchedBairro ? matchedBairro.bairro : prev.bairro
          }));

          if (!matchedBairro && data.bairro) {
            setCepHint(`CEP de "${data.bairro}". Selecione seu bairro na lista ao lado.`);
          }
        } else {
          setCepHint('CEP não encontrado. Preencha seu endereço e bairro normalmente.');
        }
      } catch (error) {
        console.error("Erro ao buscar CEP:", error);
      } finally {
        setCepLoading(false);
      }
    }
  };

  const closeAndResetCart = () => {
    setIsCheckoutMode(false);
    closeCart();
  };

  const handleCheckoutClick = () => {
    if (isMinimumMet) {
      setIsCheckoutMode(true);
      trackEvent('InitiateCheckout', {
        value: Number(serverSubtotal || subtotal),
        currency: 'BRL',
        num_items: items.reduce((acc, i) => acc + i.quantity, 0),
      });
    }
  };

  const validateCoupon = async () => {
    if (!cupomInput.trim()) return;
    setCupomLoading(true);
    setCupomError('');
    try {
      const response = await api.get('/coupons/validate', {
        params: {
          code: cupomInput.trim().toUpperCase(),
          subtotal,
          phone: formData.telefone.trim() || undefined,
        },
      });
      setCupomAtivo(response.data);
      setCupomInput('');
      setShowCouponBox(false);
      toast.success('Cupom aplicado com sucesso!');
    } catch (error) {
      const errMsg = error.response?.data?.detail || error.response?.data?.error || 'Cupom inválido';
      setCupomError(errMsg);
      toast.error(errMsg);
    } finally {
      setCupomLoading(false);
    }
  };

  const removeCoupon = () => {
    setCupomAtivo(null);
    setCupomError('');
    toast('Cupom removido.');
  };

  const sendOrderToWhatsApp = async (e) => {
    e.preventDefault();
    if (!isMinimumMet) {
      toast.error(`O valor mínimo para compras é de R$ ${minimumOrderValue.toFixed(2).replace('.', ',')}`);
      return;
    }

    const missingFields = [];
    if (!formData.nome.trim()) missingFields.push('Nome completo');
    if (!formData.telefone.trim()) missingFields.push('Telefone (WhatsApp)');
    if (!formData.bairro.trim()) missingFields.push('Bairro de entrega');
    if (!formData.endereco.trim()) missingFields.push('Endereço completo');
    if (!formData.pagamento.trim()) missingFields.push('Forma de pagamento');

    if (missingFields.length > 0) {
      toast.error(`Preencha: ${missingFields[0]}`);
      return;
    }

    setIsSubmitting(true);

    try {
      const parsedTroco = formData.pagamento === 'DINHEIRO' && formData.troco
        ? parseFloat(String(formData.troco).replace(',', '.'))
        : null;

      const cepSuffix = formData.cep.trim() ? ` (CEP: ${formData.cep.trim()})` : '';
      const complementoPart = formData.complemento.trim() ? ` - ${formData.complemento.trim()}` : '';

      const payload = {
        cliente_nome: formData.nome.trim(),
        cliente_telefone: formData.telefone.trim(),
        bairro: formData.bairro,
        endereco_completo: `${formData.endereco.trim()}${complementoPart}${cepSuffix}`,
        metodo_pagamento: formData.pagamento,
        cupom_aplicado: cupomAtivo ? cupomAtivo.codigo : null,
        cashback_aplicado: useCashback && cashbackDisponivel > 0 ? cashbackUsado || cashbackDisponivel : null,
        troco_para: parsedTroco && !Number.isNaN(parsedTroco) && parsedTroco > 0 ? parsedTroco : null,
        itens: items.map(item => ({
          produto_id: item.id,
          quantidade: item.quantity,
          variacoes: item.variacoes_selecionadas || [],
          observacao: item.observacao || null
        }))
      };

      const { data: orderData } = await api.post('/orders', payload);
      const codigoPedido = orderData.codigo_pedido || "000";
      const finalSubtotal = orderData.subtotal ?? serverSubtotal;
      const serverDesconto = orderData.desconto ?? valorDesconto;
      const serverCashbackUsado = orderData.cashback_usado ?? cashbackUsado;
      const serverCashbackGerado = orderData.cashback_gerado ?? cashbackGerado;
      const serverRegraPromo = orderData.regra_promo_aplicada || cartPreview?.regra_promo_titulo || null;
      const serverFrete = orderData.taxa_entrega ?? frete;
      const serverTotal = orderData.total ?? totalGeral;
      const serverAgendado = typeof orderData.is_agendado === 'boolean' ? orderData.is_agendado : !isStoreOpen;

      trackEvent('Purchase', {
        value: Number(serverTotal),
        currency: 'BRL',
        transaction_id: String(codigoPedido),
      });

      const itemsText = items.map(item => {
        let txt = `- ${item.quantity}x ${item.nome} - R$ ${((item.valor_final || item.valor) * item.quantity).toFixed(2).replace('.', ',')}`;
        if (item.variacoes_selecionadas && item.variacoes_selecionadas.length > 0) {
          item.variacoes_selecionadas.forEach(v => {
            txt += `\n  [${v.grupo_nome}]`;
            v.opcoes.forEach(o => {
              const qtyPrefix = Number(o.quantidade || 1) > 1 ? `${o.quantidade}x ` : '';
              txt += `\n   • ${qtyPrefix}${o.nome}`;
            });
          });
        }
        if (item.observacao) {
          txt += `\n  Obs: ${item.observacao}`;
        }
        return txt;
      }).join('\n\n');

      let text = serverAgendado
        ? `*PEDIDO AGENDADO #${codigoPedido} - VAIPER SHOP RIO*\n(Para quando a loja abrir)\n\n`
        : `*NOVO PEDIDO #${codigoPedido} - VAIPER SHOP RIO*\n\n`;

      text += `*Cliente:* ${formData.nome.trim()}\n`;
      text += `*Bairro:* ${formData.bairro} (Frete: R$ ${Number(serverFrete).toFixed(2).replace('.', ',')})\n`;
      text += `*Endereco:* ${formData.endereco.trim()}${complementoPart}${cepSuffix}\n\n`;
      text += `*ITENS DO PEDIDO:*\n${itemsText}\n\n`;
      text += `*RESUMO FINANCEIRO:*\n`;
      text += `Subtotal: R$ ${Number(finalSubtotal).toFixed(2).replace('.', ',')}\n`;
      if (serverDesconto > 0) {
        const label = serverRegraPromo || cupomAtivo?.codigo || 'Promoção';
        text += `Desconto (${label}): -R$ ${Number(serverDesconto).toFixed(2).replace('.', ',')}\n`;
      }
      if (serverCashbackUsado > 0) {
        text += `Cashback Resgatado: -R$ ${Number(serverCashbackUsado).toFixed(2).replace('.', ',')}\n`;
      }
      text += `Frete: R$ ${Number(serverFrete).toFixed(2).replace('.', ',')}\n`;
      text += `*TOTAL A PAGAR: R$ ${Number(serverTotal).toFixed(2).replace('.', ',')}*\n`;
      if (serverCashbackGerado > 0) {
        text += `_Você acumula R$ ${Number(serverCashbackGerado).toFixed(2).replace('.', ',')} de cashback após a entrega!_\n`;
      }
      text += `\n`;
      text += `*Forma de Pagamento:* ${formData.pagamento}`;
      if (formData.pagamento === 'DINHEIRO' && formData.troco) {
        text += ` (Troco para R$ ${formData.troco})\n\n`;
      } else if (formData.pagamento === 'PIX' && storeConfig?.chave_pix) {
        text += `\n*Chave Pix da Loja:* ${storeConfig.chave_pix}\n\n`;
      } else {
        text += `\n\n`;
      }
      text += `*Link de Rastreio do Pedido:*\n${STORE_URL}/rastreio?codigo=${codigoPedido}`;

      const encodedText = encodeURIComponent(text);
      const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodedText}`;

      const initialOrder = {
        id: orderData.id,
        codigo_pedido: orderData.codigo_pedido,
        status: orderData.status || (serverAgendado ? 'AGENDADO' : 'RECEBIDO'),
        is_agendado: serverAgendado,
        created_at: new Date().toISOString(),
        motoboys: null,
      };

      clearCart();
      closeAndResetCart();

      sessionStorage.setItem('wa_redirect', url);
      navigate(`/rastreio?codigo=${codigoPedido}`, { state: { initialOrder } });
    } catch (error) {
      console.error("Erro ao fechar pedido:", error);
      toast.error(error.response?.data?.detail || "Houve um erro ao processar seu pedido. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderCartItems = () => (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-[var(--store-border-strong)] [&::-webkit-scrollbar-thumb]:rounded-full">
        {!isStoreOpen && storeConfig && items.length > 0 && (
          <div className="p-2.5 bg-[var(--store-purple-soft)] border border-[var(--store-purple-border)] rounded-xl flex gap-2 text-xs text-[var(--store-text)] items-center">
            <Clock size={15} className="shrink-0 text-[var(--store-purple)]" />
            <p className="leading-snug">
              <b>Loja fechada.</b> Pedido será agendado para a abertura.
            </p>
          </div>
        )}

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-full py-10 text-center text-[var(--store-text-muted)] animate-in fade-in zoom-in duration-500">
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-[var(--store-accent-soft)] blur-3xl rounded-full"></div>
              <ShoppingBag size={76} className="relative z-10 text-[var(--store-accent)] opacity-85" strokeWidth={1.5} />
            </div>
            <p className="text-xl sm:text-2xl font-display font-black text-[var(--store-text)] mb-3 tracking-wider uppercase">Vazio por aqui...</p>
            <p className="text-sm text-[var(--store-text-secondary)] max-w-[250px] mx-auto mb-8">
              Parece que seu carrinho está muito leve. Que tal adicionar alguns pods?
            </p>
            <button
              onClick={() => { closeAndResetCart(); navigate('/'); }}
              className="bg-[var(--store-accent)] text-[var(--store-accent-fg)] font-bold uppercase tracking-widest text-xs sm:text-sm px-7 py-3.5 rounded-full hover:opacity-90 transition-opacity shadow-md flex items-center gap-2"
            >
              Explorar Catálogo <ArrowRight size={17} />
            </button>
          </div>
        ) : (
          <>
            {items.map((item, index) => (
              <div key={`${item.cartItemId}-${index}`} className="flex gap-3 bg-[var(--store-bg-alt)] p-3 sm:p-3.5 rounded-2xl border border-[var(--store-border)]">
                <div className="w-16 h-16 bg-[var(--store-surface)] border border-[var(--store-border)] rounded-xl flex items-center justify-center p-1.5 shrink-0">
                  <img src={item.imagem} alt={item.nome} className="w-full h-full object-contain" />
                </div>
                <div className="flex flex-col flex-1 min-w-0">
                  <div className="flex justify-between items-start gap-2">
                    <div className="min-w-0">
                      <h4 className="text-[var(--store-text)] font-display font-bold text-sm line-clamp-2 leading-tight">{item.nome}</h4>
                      {item.variacoes_selecionadas && item.variacoes_selecionadas.length > 0 ? (
                        <div className="mt-1 space-y-0.5">
                          {item.variacoes_selecionadas.map((v, i) => (
                            <div key={i} className="text-[11px] text-[var(--store-text-secondary)] leading-snug">
                              <span className="font-semibold text-[var(--store-text)]">{v.grupo_nome}:</span>{' '}
                              {v.opcoes.map(o => (Number(o.quantidade || 1) > 1 ? `${o.quantidade}x ${o.nome}` : o.nome)).join(', ')}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--store-text-muted)] mt-0.5">{item.categoria}</p>
                      )}
                      {item.observacao && (
                        <p className="text-[11px] text-[var(--store-text-secondary)] mt-0.5 italic line-clamp-2 break-words">Obs: {item.observacao}</p>
                      )}
                    </div>
                    <button
                      onClick={() => removeItem(item.cartItemId)}
                      className="text-[var(--store-text-muted)] hover:text-red-500 transition-colors p-1 -mr-1 -mt-1 shrink-0"
                      aria-label="Remover item"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-2 gap-2">
                    <span className="text-[var(--store-accent)] font-black font-mono tabular-nums text-sm sm:text-base">
                      R$ {(item.valor_final || item.valor).toFixed(2).replace('.', ',')}
                    </span>
                    <div className="flex items-center gap-2 bg-[var(--store-surface)] rounded-full px-2.5 py-0.5 border border-[var(--store-border-strong)] shrink-0">
                      <button
                        onClick={() => updateQuantity(item.cartItemId, -1)}
                        className="w-6 h-6 flex items-center justify-center text-[var(--store-text-secondary)] hover:text-[var(--store-text)] text-base font-bold"
                        aria-label="Diminuir quantidade"
                      >
                        -
                      </button>
                      <span className="text-[var(--store-text)] font-bold font-mono tabular-nums text-xs sm:text-sm min-w-[14px] text-center">{item.quantity}</span>
                      <button
                        onClick={() => updateQuantity(item.cartItemId, 1)}
                        className="w-6 h-6 flex items-center justify-center text-[var(--store-text-secondary)] hover:text-[var(--store-text)] text-base font-bold"
                        aria-label="Aumentar quantidade"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Cupom dentro da área rolável para deixar o rodapé enxuto */}
            <div className="pt-1">
              {cupomAtivo ? (
                <div className="flex justify-between items-center px-3 py-2 rounded-xl bg-[var(--store-accent-soft)] border border-[var(--store-accent-border)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Tag size={14} className="text-[var(--store-accent)] shrink-0" />
                    <span className="text-[var(--store-accent)] font-bold text-xs uppercase truncate">Cupom {cupomAtivo.codigo}</span>
                    <span className="text-[var(--store-text-secondary)] text-[11px] shrink-0">{formatCouponBadge(cupomAtivo)}</span>
                  </div>
                  <button onClick={removeCoupon} className="text-[var(--store-accent)] hover:opacity-75 p-1 shrink-0" aria-label="Remover cupom">
                    <X size={15} />
                  </button>
                </div>
              ) : showCouponBox ? (
                <div className="bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl p-2.5 space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={cupomInput}
                      onChange={(e) => setCupomInput(e.target.value)}
                      placeholder="Digite o código do cupom"
                      className="flex-1 min-w-0 bg-[var(--store-surface)] border border-[var(--store-border-strong)] rounded-lg px-3 py-1.5 text-[var(--store-text)] text-xs sm:text-sm focus:border-[var(--store-accent)] outline-none"
                    />
                    <button
                      onClick={validateCoupon}
                      disabled={cupomLoading || !cupomInput.trim()}
                      className="px-3 py-1.5 bg-[var(--store-accent)] text-[var(--store-accent-fg)] rounded-lg text-xs font-bold uppercase hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
                    >
                      {cupomLoading ? '...' : 'Aplicar'}
                    </button>
                  </div>
                  {cupomError && <span className="text-red-500 text-[11px] block">{cupomError}</span>}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCouponBox(true)}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-[var(--store-border-strong)] text-xs font-semibold text-[var(--store-text-secondary)] hover:text-[var(--store-accent)] hover:border-[var(--store-accent-border)] transition-colors"
                >
                  <Tag size={13} />
                  Adicionar cupom de desconto
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {items.length > 0 && (
        <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-t border-[var(--store-border)] bg-[var(--store-surface)] shrink-0 space-y-2.5">
          {freteGratisAtivo && (
            <div>
              <div className="flex justify-between items-center mb-1 gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--store-emerald)] flex items-center gap-1">
                  <Truck size={12} /> Frete Grátis
                </span>
                {faltamFreteGratis === 0 ? (
                  <span className="text-[11px] font-bold text-[var(--store-emerald)]">Frete Grátis desbloqueado!</span>
                ) : (
                  <span className="text-[11px] font-semibold text-[var(--store-text-secondary)]">
                    Faltam <b className="text-[var(--store-emerald)]">R$ {faltamFreteGratis.toFixed(2).replace('.', ',')}</b>
                  </span>
                )}
              </div>
              <div className="w-full h-1.5 bg-[var(--store-bg-alt)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--store-emerald)] transition-all duration-500"
                  style={{ width: `${freteGratisProgresso}%` }}
                />
              </div>
            </div>
          )}

          {hasMinimum && (
            <div>
              <div className="flex justify-between items-center mb-1 gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--store-text-muted)]">Pedido Mínimo</span>
                {isMinimumMet ? (
                  <span className="text-[11px] font-bold text-[var(--store-accent)]">Liberado</span>
                ) : (
                  <span className="text-[11px] font-semibold text-[var(--store-purple)]">
                    Faltam R$ {amountToMinimum.toFixed(2).replace('.', ',')}
                  </span>
                )}
              </div>
              <div className="w-full h-1 bg-[var(--store-bg-alt)] rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${isMinimumMet ? 'bg-[var(--store-accent)]' : 'bg-[var(--store-purple)]'}`}
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-between items-baseline">
            <div className="flex flex-col">
              <span className="text-xs text-[var(--store-text-secondary)]">Total Parcial ({items.reduce((acc, i) => acc + i.quantity, 0)} {items.reduce((acc, i) => acc + i.quantity, 0) === 1 ? 'item' : 'itens'})</span>
              {descontoRegra > 0 && cartPreview?.regra_promo_titulo && (
                <span className="text-[11px] text-[var(--store-emerald)] flex items-center gap-1">
                  <Sparkles size={11} /> {cartPreview.regra_promo_titulo}: - R$ {descontoRegra.toFixed(2).replace('.', ',')}
                </span>
              )}
              {descontoCupom > 0 && cupomAtivo && (
                <span className="text-[11px] text-[var(--store-accent)]">Cupom ({cupomAtivo.codigo}): - R$ {descontoCupom.toFixed(2).replace('.', ',')}</span>
              )}
            </div>
            <span className="text-[var(--store-text)] font-display font-black font-mono tabular-nums text-lg sm:text-xl">
              R$ {Math.max(0, serverSubtotal - valorDesconto).toFixed(2).replace('.', ',')}
            </span>
          </div>

          <button
            key="cart-go-checkout-btn"
            type="button"
            onClick={handleCheckoutClick}
            disabled={!isMinimumMet}
            className={`w-full py-3 px-4 rounded-full font-display font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 text-center transition-all ${
              isMinimumMet
                ? 'bg-linear-to-r from-[#0891B2] to-[#7E22CE] text-white hover:opacity-95 shadow-md'
                : 'bg-[var(--store-bg-alt)] text-[var(--store-text-muted)] cursor-not-allowed border border-[var(--store-border)]'
            }`}
          >
            <span>{isMinimumMet ? 'Preencher Dados da Entrega' : `Mínimo R$ ${minimumOrderValue.toFixed(2).replace('.', ',')}`}</span>
            <ArrowRight size={16} className="shrink-0" />
          </button>
        </div>
      )}
    </>
  );

  const renderCheckoutForm = () => (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 custom-scrollbar">
        <form id="checkout-form" noValidate onSubmit={sendOrderToWhatsApp} className="space-y-4">
          <div className="space-y-2.5">
            <h3 className="text-[var(--store-accent)] font-display font-bold uppercase tracking-wider flex items-center gap-2 text-xs sm:text-sm">
              <User size={15} /> Dados Pessoais
            </h3>
            <div>
              <label className="block text-xs font-medium text-[var(--store-text-secondary)] mb-1">Nome Completo *</label>
              <input
                type="text"
                name="nome"
                value={formData.nome}
                onChange={handleInputChange}
                className="w-full min-w-0 bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl px-3.5 py-2.5 text-[var(--store-text)] focus:outline-none focus:border-[var(--store-accent)] transition-colors text-sm"
                placeholder="Ex: João da Silva"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--store-text-secondary)] mb-1">Telefone (WhatsApp) *</label>
              <input
                type="tel"
                name="telefone"
                value={formData.telefone}
                onChange={handleInputChange}
                className="w-full min-w-0 bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl px-3.5 py-2.5 text-[var(--store-text)] focus:outline-none focus:border-[var(--store-accent)] transition-colors text-sm"
                placeholder="Ex: 21 99999-9999"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[var(--store-accent)] font-display font-bold uppercase tracking-wider flex items-center gap-2 text-xs sm:text-sm">
              <MapPin size={15} /> Endereço de Entrega
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium text-[var(--store-text-secondary)] mb-1">CEP (Opcional)</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    name="cep"
                    value={formData.cep}
                    onChange={handleCepChange}
                    maxLength={9}
                    className="w-full min-w-0 bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl px-3.5 py-2.5 text-[var(--store-text)] focus:outline-none focus:border-[var(--store-accent)] transition-colors text-sm"
                    placeholder="00000-000"
                  />
                  {cepLoading && (
                    <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                      <span className="w-4 h-4 border-2 border-[var(--store-accent)] border-t-transparent rounded-full animate-spin"></span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--store-text-secondary)] mb-1">Seu Bairro *</label>
                <div className="relative">
                  <select
                    name="bairro"
                    value={formData.bairro}
                    onChange={handleInputChange}
                    className="w-full min-w-0 bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl pl-3.5 pr-9 py-2.5 text-[var(--store-text)] focus:outline-none focus:border-[var(--store-accent)] transition-colors appearance-none text-sm truncate"
                  >
                    <option value="">Selecione o bairro...</option>
                    {bairrosOrdenados.map(b => (
                      <option key={b.bairro} value={b.bairro}>
                        {b.bairro} (R$ {b.valor.toFixed(2).replace('.', ',')})
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--store-text-muted)] pointer-events-none" />
                </div>
              </div>
            </div>

            {cepHint && (
              <p className="text-[11px] text-[var(--store-amber)] bg-[var(--store-amber-soft)] border border-[var(--store-amber-border)] px-3 py-1.5 rounded-lg">
                {cepHint}
              </p>
            )}

            <div>
              <label className="block text-xs font-medium text-[var(--store-text-secondary)] mb-1">Endereço Completo (Rua e Número) *</label>
              <input
                type="text"
                name="endereco"
                value={formData.endereco}
                onChange={handleInputChange}
                className="w-full min-w-0 bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl px-3.5 py-2.5 text-[var(--store-text)] focus:outline-none focus:border-[var(--store-accent)] transition-colors text-sm"
                placeholder="Ex: Rua Mirataia, 123"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--store-text-secondary)] mb-1">Complemento / Referência</label>
              <input
                type="text"
                name="complemento"
                value={formData.complemento}
                onChange={handleInputChange}
                className="w-full min-w-0 bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl px-3.5 py-2.5 text-[var(--store-text)] focus:outline-none focus:border-[var(--store-accent)] transition-colors text-sm"
                placeholder="Ex: Apto 202, Bloco B / Perto do mercado"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-[var(--store-accent)] font-display font-bold uppercase tracking-wider flex items-center gap-2 text-xs sm:text-sm">
              <CreditCard size={15} /> Pagamento
            </h3>

            <div>
              <label className="block text-xs font-medium text-[var(--store-text-secondary)] mb-1">Forma de Pagamento *</label>
              <div className="relative">
                <select
                  name="pagamento"
                  value={formData.pagamento}
                  onChange={handleInputChange}
                  className="w-full min-w-0 bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl pl-3.5 pr-9 py-2.5 text-[var(--store-text)] focus:outline-none focus:border-[var(--store-accent)] transition-colors appearance-none text-sm"
                >
                  <option value="">Selecione...</option>
                  <option value="PIX">Pix (Chave via WhatsApp)</option>
                  <option value="CREDITO">Cartão de Crédito (Maquininha)</option>
                  <option value="DEBITO">Cartão de Débito (Maquininha)</option>
                  <option value="DINHEIRO">Dinheiro (Na Entrega)</option>
                </select>
                <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--store-text-muted)] pointer-events-none" />
              </div>
            </div>

            {formData.pagamento === 'DINHEIRO' && (
              <div>
                <label className="block text-xs font-medium text-[var(--store-text-secondary)] mb-1">Troco para quanto?</label>
                <input
                  type="text"
                  inputMode="decimal"
                  name="troco"
                  value={formData.troco}
                  onChange={handleInputChange}
                  className="w-full min-w-0 bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl px-3.5 py-2.5 text-[var(--store-text)] focus:outline-none focus:border-[var(--store-accent)] transition-colors text-sm"
                  placeholder="Ex: 100"
                />
              </div>
            )}

            {/* Cashback Disponível para o WhatsApp digitado */}
            {cashbackDisponivel > 0 && (
              <div className="p-3 rounded-xl bg-[var(--store-emerald-soft)] border border-[var(--store-emerald-border)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--store-emerald)] flex items-center gap-1.5">
                    <Wallet size={14} /> Cashback Disponível: R$ {cashbackDisponivel.toFixed(2).replace('.', ',')}
                  </div>
                  <div className="text-[11px] text-[var(--store-text-secondary)]">Ative para abater do total agora.</div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={useCashback}
                    onChange={(e) => setUseCashback(e.target.checked)}
                  />
                  <div className="w-10 h-5 bg-[var(--store-border-strong)] rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>
            )}

            {/* Atalho rápido de cupom no checkout */}
            <div className="pt-1">
              {cupomAtivo ? (
                <div className="flex justify-between items-center px-3 py-2 rounded-xl bg-[var(--store-accent-soft)] border border-[var(--store-accent-border)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Tag size={14} className="text-[var(--store-accent)] shrink-0" />
                    <span className="text-[var(--store-accent)] font-bold text-xs uppercase truncate">Cupom {cupomAtivo.codigo}</span>
                    <span className="text-[var(--store-text-secondary)] text-[11px] shrink-0">{formatCouponBadge(cupomAtivo)}</span>
                  </div>
                  <button type="button" onClick={removeCoupon} className="text-[var(--store-accent)] hover:opacity-75 p-1 shrink-0" aria-label="Remover cupom">
                    <X size={15} />
                  </button>
                </div>
              ) : showCouponBox ? (
                <div className="bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] rounded-xl p-2.5 space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={cupomInput}
                      onChange={(e) => setCupomInput(e.target.value)}
                      placeholder="Digite o código do cupom"
                      className="flex-1 min-w-0 bg-[var(--store-surface)] border border-[var(--store-border-strong)] rounded-lg px-3 py-1.5 text-[var(--store-text)] text-xs sm:text-sm focus:border-[var(--store-accent)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={validateCoupon}
                      disabled={cupomLoading || !cupomInput.trim()}
                      className="px-3 py-1.5 bg-[var(--store-accent)] text-[var(--store-accent-fg)] rounded-lg text-xs font-bold uppercase hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
                    >
                      {cupomLoading ? '...' : 'Aplicar'}
                    </button>
                  </div>
                  {cupomError && <span className="text-red-500 text-[11px] block">{cupomError}</span>}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCouponBox(true)}
                  className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl border border-dashed border-[var(--store-border-strong)] text-xs font-semibold text-[var(--store-text-secondary)] hover:text-[var(--store-accent)] hover:border-[var(--store-accent-border)] transition-colors"
                >
                  <Tag size={13} />
                  Tem cupom de desconto?
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-t border-[var(--store-border)] bg-[var(--store-surface)] shrink-0 space-y-2">
        {cashbackGerado > 0 && (
          <div className="text-[11px] text-[var(--store-emerald)] font-semibold flex items-center justify-between">
            <span>Cashback ao receber:</span>
            <span>+ R$ {cashbackGerado.toFixed(2).replace('.', ',')}</span>
          </div>
        )}
        <div className="flex justify-between items-center text-xs text-[var(--store-text-secondary)]">
          <span>
            Produtos{valorDesconto > 0 ? ` (-R$ ${valorDesconto.toFixed(2).replace('.', ',')})` : ''}
            {cashbackUsado > 0 ? ` (-Cashback R$ ${cashbackUsado.toFixed(2).replace('.', ',')})` : ''}
            {' '}• Frete
          </span>
          <span className="font-mono tabular-nums">
            R$ {Math.max(0, serverSubtotal - valorDesconto - cashbackUsado).toFixed(2).replace('.', ',')} + {frete === 0 && cartPreview?.frete_gratis_motivo ? 'GRÁTIS' : `R$ ${frete.toFixed(2).replace('.', ',')}`}
          </span>
        </div>
        <div className="flex justify-between items-baseline">
          <span className="text-[var(--store-text)] font-semibold text-sm">Total a Pagar:</span>
          <span className="text-[var(--store-accent)] font-display font-black font-mono tabular-nums text-lg sm:text-xl">
            R$ {totalGeral.toFixed(2).replace('.', ',')}
          </span>
        </div>

        <button
          key="checkout-submit-btn"
          type="submit"
          form="checkout-form"
          disabled={isSubmitting}
          className={`w-full py-3 rounded-full font-display font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 ${
            !isStoreOpen
              ? 'bg-[var(--store-purple)] text-white hover:opacity-90 shadow-md'
              : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-md'
          }`}
        >
          {isSubmitting ? 'Processando...' : (!isStoreOpen ? 'Agendar Pedido' : 'Enviar Pedido')} <Send size={16} />
        </button>
      </div>
    </>
  );

  return (
    <>
      <div
        className={`fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={closeAndResetCart}
      />

      <div
        className={`fixed top-0 right-0 h-[100dvh] max-h-[100dvh] w-full sm:w-[440px] md:w-[460px] bg-[var(--store-surface)] text-[var(--store-text)] z-[101] shadow-2xl transform transition-transform duration-300 ease-in-out border-l border-[var(--store-border)] flex flex-col overflow-hidden ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header Compacto */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-5 sm:py-3.5 border-b border-[var(--store-border)] shrink-0">
          <div className="flex items-center gap-2.5 text-[var(--store-text)] min-w-0">
            {isCheckoutMode ? (
              <button
                onClick={() => setIsCheckoutMode(false)}
                className="text-[var(--store-text-secondary)] hover:text-[var(--store-text)] transition-colors p-1 -ml-1"
                aria-label="Voltar para sacola"
              >
                <ArrowLeft size={19} />
              </button>
            ) : (
              <ShoppingBag className="text-[var(--store-accent)] w-5 h-5 shrink-0" />
            )}
            <h2 className="font-display font-bold text-base sm:text-lg uppercase tracking-wider truncate">
              {isCheckoutMode ? 'Finalizar Pedido' : 'Sua Sacola'}
            </h2>
          </div>
          <button
            onClick={closeAndResetCart}
            className="w-8 h-8 rounded-full bg-[var(--store-bg-alt)] flex items-center justify-center text-[var(--store-text-secondary)] hover:text-[var(--store-text)] border border-[var(--store-border)] transition-colors shrink-0"
            aria-label="Fechar sacola"
          >
            <X size={18} />
          </button>
        </div>

        {isCheckoutMode ? renderCheckoutForm() : renderCartItems()}
      </div>
    </>
  );
};

export default Cart;
