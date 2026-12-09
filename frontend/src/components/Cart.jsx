import React, { useState } from 'react';
import { X, Trash2, ShoppingBag, ArrowRight, ArrowLeft, MapPin, CreditCard, User, Send, Clock, ChevronDown } from 'lucide-react';
import useCartStore from '../store/cartStore';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import toast from 'react-hot-toast';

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
  const [cupomInput, setCupomInput] = useState('');
  const [cupomAtivo, setCupomAtivo] = useState(null); // { codigo, porcentagem_desconto }
  const [cupomLoading, setCupomLoading] = useState(false);
  const [cupomError, setCupomError] = useState('');

  // Estados de Frete e Configurações da Loja
  const [bairrosOrdenados, setBairrosOrdenados] = useState([]);
  const [storeConfig, setStoreConfig] = useState(null);
  const [isStoreOpen, setIsStoreOpen] = useState(true);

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
      const fetchFretes = async () => {
        try {
          const { data } = await api.get('/fretes');
          if (data) setBairrosOrdenados(data);
        } catch (error) {
          console.error('Erro ao buscar fretes:', error);
        }
      };
      const fetchConfig = async () => {
        try {
          const { data } = await api.get('/config');
          if (data) setStoreConfig(data);
        } catch (error) {
          console.error('Erro ao buscar config:', error);
        }
      };
      fetchFretes();
      fetchConfig();
    }
  }, [isOpen]);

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

  // Frete
  const selectedBairroObj = bairrosOrdenados.find(b => b.bairro === formData.bairro);
  const frete = selectedBairroObj ? selectedBairroObj.valor : 0;

  // Cupom
  const valorDesconto = cupomAtivo ? subtotal * (cupomAtivo.porcentagem_desconto / 100) : 0;
  const totalGeral = subtotal - valorDesconto + frete;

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
    if (isMinimumMet) setIsCheckoutMode(true);
  };

  const validateCoupon = async () => {
    if (!cupomInput.trim()) return;
    setCupomLoading(true);
    setCupomError('');
    try {
      const response = await api.get(`/coupons/validate?code=${cupomInput.trim().toUpperCase()}`);
      setCupomAtivo(response.data);
      setCupomInput('');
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
      const serverSubtotal = orderData.subtotal ?? subtotal;
      const serverDesconto = orderData.desconto ?? valorDesconto;
      const serverFrete = orderData.taxa_entrega ?? frete;
      const serverTotal = orderData.total ?? totalGeral;
      const serverAgendado = typeof orderData.is_agendado === 'boolean' ? orderData.is_agendado : !isStoreOpen;

      const itemsText = items.map(item => {
        let txt = `- ${item.quantity}x ${item.nome} - R$ ${((item.valor_final || item.valor) * item.quantity).toFixed(2).replace('.', ',')}`;
        if (item.variacoes_selecionadas && item.variacoes_selecionadas.length > 0) {
          item.variacoes_selecionadas.forEach(v => {
            txt += `\n  [${v.grupo_nome}]`;
            v.opcoes.forEach(o => {
              txt += `\n   • ${o.nome}`;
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
      text += `Subtotal: R$ ${Number(serverSubtotal).toFixed(2).replace('.', ',')}\n`;
      if (serverDesconto > 0 && cupomAtivo) {
        text += `Desconto (${cupomAtivo.codigo}): -R$ ${Number(serverDesconto).toFixed(2).replace('.', ',')}\n`;
      }
      text += `Frete: R$ ${Number(serverFrete).toFixed(2).replace('.', ',')}\n`;
      text += `*TOTAL A PAGAR: R$ ${Number(serverTotal).toFixed(2).replace('.', ',')}*\n\n`;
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
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 md:p-6 space-y-3 sm:space-y-4 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-white/10 [&::-webkit-scrollbar-thumb]:rounded-full">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center min-h-full py-10 text-center text-zinc-500 animate-in fade-in zoom-in duration-500">
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-cyan-neon/20 blur-3xl rounded-full"></div>
              <ShoppingBag size={76} className="relative z-10 text-cyan-neon drop-shadow-[0_0_15px_rgba(0,229,255,0.5)] opacity-80" strokeWidth={1.5} />
            </div>
            <p className="text-xl sm:text-2xl font-display font-black text-white mb-3 tracking-wider uppercase">Vazio por aqui...</p>
            <p className="text-sm text-zinc-400 max-w-[250px] mx-auto mb-8">
              Parece que seu carrinho está muito leve. Que tal adicionar alguns pods?
            </p>
            <button
              onClick={() => { closeAndResetCart(); navigate('/'); }}
              className="bg-cyan-neon text-eerie-black font-bold uppercase tracking-widest text-xs sm:text-sm px-7 py-3.5 rounded-full hover:bg-cyan-400 transition-colors shadow-[0_0_20px_rgba(0,229,255,0.3)] flex items-center gap-2"
            >
              Explorar Catálogo <ArrowRight size={17} />
            </button>
          </div>
        ) : (
          items.map((item, index) => (
            <div key={`${item.cartItemId}-${index}`} className="flex gap-3 sm:gap-4 bg-eerie-black p-3.5 sm:p-4 rounded-2xl border border-white/[0.06]">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-surface-dark rounded-xl flex items-center justify-center p-1.5 shrink-0">
                <img src={item.imagem} alt={item.nome} className="w-full h-full object-contain" />
              </div>
              <div className="flex flex-col flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <h4 className="text-white font-display font-bold text-sm sm:text-base line-clamp-2 leading-tight">{item.nome}</h4>
                    {item.variacoes_selecionadas && item.variacoes_selecionadas.length > 0 ? (
                      <div className="mt-1.5 space-y-0.5">
                        {item.variacoes_selecionadas.map((v, i) => (
                          <div key={i} className="text-[11px] text-zinc-400 leading-snug">
                            <span className="font-semibold text-zinc-300">{v.grupo_nome}:</span>{' '}
                            {v.opcoes.map(o => o.nome).join(', ')}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500 mt-1">{item.categoria}</p>
                    )}
                    {item.observacao && (
                      <p className="text-[11px] text-zinc-500 mt-1 italic truncate">Obs: {item.observacao}</p>
                    )}
                  </div>
                  <button
                    onClick={() => removeItem(item.cartItemId)}
                    className="text-zinc-500 hover:text-red-500 transition-colors p-1.5 -mr-1 -mt-1 shrink-0"
                    aria-label="Remover item"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
                <div className="mt-auto flex items-center justify-between pt-2.5 gap-2">
                  <span className="text-cyan-neon font-black font-mono tabular-nums text-sm sm:text-base">
                    R$ {(item.valor_final || item.valor).toFixed(2).replace('.', ',')}
                  </span>
                  <div className="flex items-center gap-2.5 bg-surface-dark rounded-full px-2.5 py-1 border border-white/10 shrink-0">
                    <button
                      onClick={() => updateQuantity(item.cartItemId, -1)}
                      className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-white text-base font-bold"
                      aria-label="Diminuir quantidade"
                    >
                      -
                    </button>
                    <span className="text-white font-bold font-mono tabular-nums text-xs sm:text-sm min-w-[16px] text-center">{item.quantity}</span>
                    <button
                      onClick={() => updateQuantity(item.cartItemId, 1)}
                      className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-white text-base font-bold"
                      aria-label="Aumentar quantidade"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {items.length > 0 && (
        <div className="p-4 sm:p-5 border-t border-white/10 bg-eerie-black shrink-0 space-y-3.5">
          {/* Progresso do pedido mínimo */}
          <div>
            <div className="flex justify-between items-center mb-1.5 gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Pedido Mínimo</span>
              {hasMinimum ? (
                isMinimumMet ? (
                  <span className="text-xs font-bold text-cyan-neon">Liberado</span>
                ) : (
                  <span className="text-xs font-semibold text-purple-electric">
                    Faltam R$ {amountToMinimum.toFixed(2).replace('.', ',')}
                  </span>
                )
              ) : (
                <span className="text-xs font-bold text-cyan-neon">Sem valor mínimo</span>
              )}
            </div>
            <div className="w-full h-1.5 bg-surface-dark rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${isMinimumMet ? 'bg-cyan-neon' : 'bg-purple-electric'}`}
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
          </div>

          {/* Cupom */}
          <div>
            {cupomAtivo ? (
              <div className="flex justify-between items-center px-3 py-2 rounded-xl bg-cyan-neon/10 border border-cyan-neon/30">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-cyan-neon font-bold text-xs uppercase truncate">Cupom {cupomAtivo.codigo}</span>
                  <span className="text-cyan-neon/80 text-[11px] shrink-0">-{cupomAtivo.porcentagem_desconto}%</span>
                </div>
                <button onClick={removeCoupon} className="text-cyan-neon hover:text-white p-1 shrink-0" aria-label="Remover cupom">
                  <X size={15} />
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={cupomInput}
                  onChange={(e) => setCupomInput(e.target.value)}
                  placeholder="Cupom de desconto"
                  className="flex-1 min-w-0 bg-surface-dark border border-white/10 rounded-xl px-3 py-2 text-white text-xs sm:text-sm focus:border-cyan-neon outline-none"
                />
                <button
                  onClick={validateCoupon}
                  disabled={cupomLoading || !cupomInput.trim()}
                  className="px-3.5 py-2 bg-white/5 border border-white/10 rounded-xl text-white text-xs sm:text-sm font-bold hover:bg-white/10 disabled:opacity-50 transition-colors shrink-0"
                >
                  {cupomLoading ? '...' : 'Aplicar'}
                </button>
              </div>
            )}
            {cupomError && <span className="text-red-400 text-[11px] mt-1 block">{cupomError}</span>}
          </div>

          {/* Total Parcial + Botão */}
          <div className="pt-2 border-t border-white/[0.06] space-y-3">
            <div className="flex justify-between items-baseline">
              <div className="flex flex-col">
                <span className="text-xs text-zinc-400">Total Parcial</span>
                {cupomAtivo && (
                  <span className="text-[11px] text-cyan-neon">Desconto: - R$ {valorDesconto.toFixed(2).replace('.', ',')}</span>
                )}
              </div>
              <span className="text-white font-display font-black font-mono tabular-nums text-xl sm:text-2xl">
                R$ {(subtotal - valorDesconto).toFixed(2).replace('.', ',')}
              </span>
            </div>

            <button
              onClick={handleCheckoutClick}
              disabled={!isMinimumMet}
              className={`w-full py-3.5 px-4 rounded-full font-display font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 text-center transition-all ${
                isMinimumMet
                  ? 'bg-linear-to-r from-cyan-neon to-purple-electric text-white hover:opacity-90 shadow-[0_0_20px_rgba(176,38,255,0.25)]'
                  : 'bg-surface-dark text-zinc-500 cursor-not-allowed border border-white/5'
              }`}
            >
              <span>{isMinimumMet ? 'Preencher Dados da Entrega' : `Mínimo R$ ${minimumOrderValue.toFixed(2).replace('.', ',')}`}</span>
              <ArrowRight size={17} className="shrink-0" />
            </button>
          </div>
        </div>
      )}
    </>
  );

  const renderCheckoutForm = () => (
    <>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 md:p-6 space-y-5 custom-scrollbar">
        <form id="checkout-form" noValidate onSubmit={sendOrderToWhatsApp} className="space-y-5">
          <div className="space-y-3">
            <h3 className="text-cyan-neon font-display font-bold uppercase tracking-wider flex items-center gap-2 text-xs sm:text-sm">
              <User size={16} /> Dados Pessoais
            </h3>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Nome Completo *</label>
              <input
                type="text"
                name="nome"
                value={formData.nome}
                onChange={handleInputChange}
                className="w-full min-w-0 bg-eerie-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                placeholder="Ex: João da Silva"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Telefone (WhatsApp) *</label>
              <input
                type="tel"
                name="telefone"
                value={formData.telefone}
                onChange={handleInputChange}
                className="w-full min-w-0 bg-eerie-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                placeholder="Ex: 21 99999-9999"
              />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-cyan-neon font-display font-bold uppercase tracking-wider flex items-center gap-2 text-xs sm:text-sm">
              <MapPin size={16} /> Endereço de Entrega
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">CEP (Opcional)</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="numeric"
                    name="cep"
                    value={formData.cep}
                    onChange={handleCepChange}
                    maxLength={9}
                    className="w-full min-w-0 bg-eerie-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                    placeholder="00000-000"
                  />
                  {cepLoading && (
                    <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none">
                      <span className="w-4 h-4 border-2 border-cyan-neon border-t-transparent rounded-full animate-spin"></span>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Seu Bairro *</label>
                <div className="relative">
                  <select
                    name="bairro"
                    value={formData.bairro}
                    onChange={handleInputChange}
                    className="w-full min-w-0 bg-eerie-black border border-white/10 rounded-xl pl-3.5 pr-9 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors appearance-none text-sm truncate"
                  >
                    <option value="">Selecione o bairro...</option>
                    {bairrosOrdenados.map(b => (
                      <option key={b.bairro} value={b.bairro}>
                        {b.bairro} (R$ {b.valor.toFixed(2).replace('.', ',')})
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
                </div>
              </div>
            </div>

            {cepHint && (
              <p className="text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-lg">
                {cepHint}
              </p>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Endereço Completo (Rua e Número) *</label>
              <input
                type="text"
                name="endereco"
                value={formData.endereco}
                onChange={handleInputChange}
                className="w-full min-w-0 bg-eerie-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                placeholder="Ex: Rua Mirataia, 123"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Complemento / Referência</label>
              <input
                type="text"
                name="complemento"
                value={formData.complemento}
                onChange={handleInputChange}
                className="w-full min-w-0 bg-eerie-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                placeholder="Ex: Apto 202, Bloco B / Perto do mercado"
              />
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-cyan-neon font-display font-bold uppercase tracking-wider flex items-center gap-2 text-xs sm:text-sm">
              <CreditCard size={16} /> Pagamento
            </h3>

            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Forma de Pagamento *</label>
              <div className="relative">
                <select
                  name="pagamento"
                  value={formData.pagamento}
                  onChange={handleInputChange}
                  className="w-full min-w-0 bg-eerie-black border border-white/10 rounded-xl pl-3.5 pr-9 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors appearance-none text-sm"
                >
                  <option value="">Selecione...</option>
                  <option value="PIX">Pix (Chave via WhatsApp)</option>
                  <option value="CREDITO">Cartão de Crédito (Maquininha)</option>
                  <option value="DEBITO">Cartão de Débito (Maquininha)</option>
                  <option value="DINHEIRO">Dinheiro (Na Entrega)</option>
                </select>
                <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
              </div>
            </div>

            {formData.pagamento === 'DINHEIRO' && (
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Troco para quanto?</label>
                <input
                  type="text"
                  inputMode="decimal"
                  name="troco"
                  value={formData.troco}
                  onChange={handleInputChange}
                  className="w-full min-w-0 bg-eerie-black border border-white/10 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                  placeholder="Ex: 100"
                />
              </div>
            )}
          </div>
        </form>
      </div>

      <div className="p-4 sm:p-5 border-t border-white/10 bg-eerie-black shrink-0 space-y-3">
        <div className="space-y-1 text-xs sm:text-sm">
          <div className="flex justify-between items-center text-zinc-400">
            <span>Subtotal {cupomAtivo ? `(-${cupomAtivo.porcentagem_desconto}%)` : ''} • Frete</span>
            <span className="font-mono tabular-nums">
              R$ {(subtotal - valorDesconto).toFixed(2).replace('.', ',')} + R$ {frete.toFixed(2).replace('.', ',')}
            </span>
          </div>
          <div className="flex justify-between items-center pt-1">
            <span className="text-white font-semibold text-sm sm:text-base">Total a Pagar:</span>
            <span className="text-cyan-neon font-display font-black font-mono tabular-nums text-xl sm:text-2xl">
              R$ {totalGeral.toFixed(2).replace('.', ',')}
            </span>
          </div>
        </div>

        <button
          type="submit"
          form="checkout-form"
          disabled={isSubmitting}
          className={`w-full py-3.5 rounded-full font-display font-bold uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-50 ${
            !isStoreOpen
              ? 'bg-purple-electric text-white hover:bg-purple-600 shadow-[0_0_20px_rgba(188,19,254,0.3)]'
              : 'bg-green-500 text-white hover:bg-green-600 shadow-[0_0_20px_rgba(34,197,94,0.3)]'
          }`}
        >
          {isSubmitting ? 'Processando...' : (!isStoreOpen ? 'Agendar Pedido' : 'Enviar Pedido')} <Send size={17} />
        </button>
      </div>
    </>
  );

  return (
    <>
      <div
        className={`fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={closeAndResetCart}
      />

      <div
        className={`fixed top-0 right-0 h-[100dvh] max-h-[100dvh] w-full sm:w-[440px] md:w-[480px] bg-[#121212] z-[101] shadow-2xl transform transition-transform duration-300 ease-in-out border-l border-white/5 flex flex-col overflow-hidden ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 sm:p-5 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 text-white min-w-0">
            {isCheckoutMode ? (
              <button
                onClick={() => setIsCheckoutMode(false)}
                className="text-zinc-400 hover:text-white transition-colors p-1 -ml-1"
                aria-label="Voltar para sacola"
              >
                <ArrowLeft size={20} />
              </button>
            ) : (
              <ShoppingBag className="text-cyan-neon w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            )}
            <h2 className="font-display font-bold text-base sm:text-xl uppercase tracking-wider truncate">
              {isCheckoutMode ? 'Finalizar Pedido' : 'Sua Sacola'}
            </h2>
          </div>
          <button
            onClick={closeAndResetCart}
            className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            aria-label="Fechar sacola"
          >
            <X size={20} />
          </button>
        </div>

        {!isStoreOpen && storeConfig && !isCheckoutMode && (
          <div className="mx-4 sm:mx-5 mt-3 p-3 bg-purple-electric/15 border border-purple-electric/35 rounded-xl flex gap-2.5 text-xs sm:text-sm text-purple-100 items-start shrink-0">
            <Clock size={18} className="shrink-0 text-purple-electric mt-0.5" />
            <p className="leading-snug">
              <b>A loja está fechada.</b> Seu pedido será agendado para preparo prioritário na abertura.
            </p>
          </div>
        )}

        {isCheckoutMode ? renderCheckoutForm() : renderCartItems()}
      </div>
    </>
  );
};

export default Cart;
