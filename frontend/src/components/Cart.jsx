import React, { useState } from 'react';
import { X, Trash2, ShoppingBag, ArrowRight, ArrowLeft, MapPin, CreditCard, User, Send, Clock } from 'lucide-react';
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
  };

  const handleCepChange = async (e) => {
    let value = e.target.value.replace(/\D/g, '');
    
    // Mask CEP: 00000-000
    let masked = value;
    if (value.length > 5) {
      masked = value.replace(/^(\d{5})(\d)/, '$1-$2');
    }
    
    setFormData(prev => ({ ...prev, cep: masked }));

    if (value.length === 8) {
      setCepLoading(true);
      try {
        const response = await fetch(`https://viacep.com.br/ws/${value}/json/`);
        const data = await response.json();
        
        if (!data.erro) {
          // Attempt to match Bairro
          const matchedBairro = bairrosOrdenados.find(b => b.bairro.toLowerCase() === (data.bairro || '').toLowerCase());
          
          setFormData(prev => ({
            ...prev,
            endereco: data.logradouro || prev.endereco,
            bairro: matchedBairro ? matchedBairro.bairro : prev.bairro
          }));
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
    toast('Cupom removido.', { icon: '🗑️' });
  };

  const sendOrderToWhatsApp = async (e) => {
    e.preventDefault();
    if (!isMinimumMet) {
      toast.error(`O valor mínimo para compras é de R$ ${minimumOrderValue.toFixed(2).replace('.', ',')}`);
      return;
    }
    setIsSubmitting(true);
    
    try {
      const parsedTroco = formData.pagamento === 'DINHEIRO' && formData.troco
        ? parseFloat(String(formData.troco).replace(',', '.'))
        : null;

      // 1. Dispara POST para API salvar o pedido (valores finais recalculados no servidor)
      const payload = {
        cliente_nome: formData.nome,
        cliente_telefone: formData.telefone || "Não informado",
        bairro: formData.bairro,
        endereco_completo: `${formData.endereco}${formData.complemento ? ' - ' + formData.complemento : ''} (CEP: ${formData.cep})`,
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

      // 2. Monta mensagem pro WhatsApp
      let itemsText = items.map(item => {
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
      
      let text = '';
      if (serverAgendado) {
          text = `*PEDIDO AGENDADO #${codigoPedido} - VAIPER SHOP RIO*\n(Para quando a loja abrir)\n\n`;
      } else {
          text = `*NOVO PEDIDO #${codigoPedido} - VAIPER SHOP RIO*\n\n`;
      }
      text += `*Cliente:* ${formData.nome}\n`;
      text += `*Bairro:* ${formData.bairro} (Frete: R$ ${Number(serverFrete).toFixed(2).replace('.', ',')})\n`;
      text += `*Endereco:* ${formData.endereco}${formData.complemento ? ' - ' + formData.complemento : ''} (CEP: ${formData.cep})\n\n`;
      text += `*ITENS DO PEDIDO:*\n${itemsText}\n\n`;
      text += `*RESUMO FINANCEIRO:*\n`;
      text += `Subtotal: R$ ${Number(serverSubtotal).toFixed(2).replace('.', ',')}\n`;
      if (serverDesconto > 0) {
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
      
      clearCart();
      closeAndResetCart();
      
      // Salva a URL do WhatsApp para redirecionar na próxima tela sem abrir aba em branco (bug de celular)
      sessionStorage.setItem('wa_redirect', url);
      navigate(`/rastreio?codigo=${codigoPedido}`);
    } catch (error) {
      console.error("Erro ao fechar pedido:", error);
      toast.error(error.response?.data?.detail || "Houve um erro ao processar seu pedido. Tente novamente.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderCartItems = () => (
    <>
      <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-4 md:space-y-6 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-white/10 [&::-webkit-scrollbar-thumb]:rounded-full">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-[100dvh] text-center text-zinc-500 animate-in fade-in zoom-in duration-500">
            <div className="relative mb-8">
              <div className="absolute inset-0 bg-cyan-neon/20 blur-3xl rounded-full"></div>
              <ShoppingBag size={100} className="relative z-10 text-cyan-neon drop-shadow-[0_0_15px_rgba(0,229,255,0.5)] opacity-80" strokeWidth={1.5} />
            </div>
            <p className="text-2xl md:text-3xl font-display font-black text-white mb-4 tracking-wider uppercase">Vazio por aqui...</p>
            <p className="text-sm md:text-base text-zinc-400 max-w-[250px] mx-auto mb-10">
              Parece que seu carrinho está muito leve. Que tal adicionar alguns pods?
            </p>
            <button 
              onClick={() => { closeAndResetCart(); navigate('/'); }}
              className="bg-cyan-neon text-eerie-black font-bold uppercase tracking-widest text-sm md:text-base px-8 py-4 rounded-full hover:bg-cyan-400 transition-colors shadow-[0_0_20px_rgba(0,229,255,0.3)] hover:shadow-[0_0_30px_rgba(0,229,255,0.5)] flex items-center gap-2"
            >
              Explorar Catálogo <ArrowRight size={18} />
            </button>
          </div>
        ) : (
          items.map((item, index) => (
            <div key={`${item.cartItemId}-${index}`} className="flex gap-4 md:gap-5 bg-eerie-black p-4 rounded-2xl border border-white/5">
              <div className="w-20 h-20 md:w-24 md:h-24 bg-surface-dark rounded-xl flex items-center justify-center p-2 shrink-0">
                <img src={item.imagem} alt={item.nome} className="w-full h-full object-contain" />
              </div>
              <div className="flex flex-col flex-1 py-1">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h4 className="text-white font-display font-bold text-base md:text-lg line-clamp-2 leading-tight">{item.nome}</h4>
                    {item.variacoes_selecionadas && item.variacoes_selecionadas.length > 0 ? (
                      <div className="mt-2 space-y-1">
                        {item.variacoes_selecionadas.map((v, i) => (
                          <div key={i} className="text-xs text-zinc-400">
                            <span className="font-semibold text-zinc-300">{v.grupo_nome}:</span>{' '}
                            {v.opcoes.map(o => o.nome).join(', ')}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm md:text-base text-zinc-500 mt-1">{item.categoria}</p>
                    )}
                    {item.observacao && (
                      <p className="text-xs text-zinc-500 mt-1 italic">Obs: {item.observacao}</p>
                    )}
                  </div>
                  <button onClick={() => removeItem(item.cartItemId)} className="text-zinc-500 hover:text-red-500 transition-colors p-2 -mr-2 -mt-2 shrink-0">
                    <Trash2 size={20} />
                  </button>
                </div>
                <div className="mt-auto flex flex-col sm:flex-row sm:items-center justify-between pt-3 gap-3 sm:gap-2">
                  <span className="text-cyan-neon font-black font-display text-base md:text-lg shrink-0">
                    R$ {(item.valor_final || item.valor).toFixed(2).replace('.', ',')}
                  </span>
                  <div className="flex items-center gap-4 bg-surface-dark rounded-full px-3 py-1 md:py-1.5 border border-white/10 shrink-0 self-start sm:self-auto">
                    <button onClick={() => updateQuantity(item.cartItemId, -1)} className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-white text-lg font-medium">-</button>
                    <span className="text-white font-bold text-sm md:text-base w-6 text-center">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.cartItemId, 1)} className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-white text-lg font-medium">+</button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {items.length > 0 && (
        <div className="p-5 md:p-6 border-t border-white/10 bg-eerie-black shrink-0">
          <div className="mb-6 md:mb-8">
            <div className="flex justify-between items-end mb-3">
              <span className="text-xs md:text-sm font-bold uppercase tracking-wider text-zinc-400">Progresso do Pedido</span>
              {hasMinimum ? (
                isMinimumMet ? (
                  <span className="text-xs md:text-sm font-bold text-cyan-neon">Pedido Liberado!</span>
                ) : (
                  <span className="text-xs md:text-sm font-medium text-purple-electric">Faltam R$ {amountToMinimum.toFixed(2).replace('.', ',')}</span>
                )
              ) : (
                <span className="text-xs md:text-sm font-bold text-cyan-neon">✨ Sem valor mínimo!</span>
              )}
            </div>
            <div className="w-full h-2 md:h-3 bg-surface-dark rounded-full overflow-hidden">
              <div 
                className={`h-full transition-all duration-500 ${isMinimumMet ? 'bg-cyan-neon shadow-[0_0_15px_rgba(0,229,255,0.5)]' : 'bg-purple-electric'}`}
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
            {hasMinimum && !isMinimumMet && (
              <p className="text-xs md:text-sm text-zinc-500 mt-3 text-center">
                Valor mínimo para entrega: R$ {minimumOrderValue.toFixed(2).replace('.', ',')}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 mb-6 md:mb-8 border-t border-white/5 pt-4">
            <div className="flex justify-between items-center text-sm md:text-base text-zinc-400 font-medium">
              <span>Subtotal Itens</span>
              <span>R$ {subtotal.toFixed(2).replace('.', ',')}</span>
            </div>
            
            {/* Bloco de Cupom de Desconto */}
            <div className="mt-2 flex flex-col gap-2">
              {cupomAtivo ? (
                <div className="flex justify-between items-center p-3 rounded-lg bg-cyan-neon/10 border border-cyan-neon/30">
                  <div className="flex flex-col">
                    <span className="text-cyan-neon font-bold text-sm uppercase">Cupom: {cupomAtivo.codigo}</span>
                    <span className="text-cyan-neon/70 text-xs">-{cupomAtivo.porcentagem_desconto}% de desconto</span>
                  </div>
                  <button onClick={removeCoupon} className="text-cyan-neon hover:text-white p-1">
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input 
                    type="text" 
                    value={cupomInput}
                    onChange={(e) => setCupomInput(e.target.value)}
                    placeholder="Código de desconto"
                    className="flex-1 bg-surface-dark border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:border-cyan-neon outline-none"
                  />
                  <button 
                    onClick={validateCoupon}
                    disabled={cupomLoading || !cupomInput.trim()}
                    className="px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm font-bold hover:bg-white/10 disabled:opacity-50 transition-colors"
                  >
                    {cupomLoading ? '...' : 'Aplicar'}
                  </button>
                </div>
              )}
              {cupomError && <span className="text-red-500 text-xs mt-1">{cupomError}</span>}
            </div>

            {cupomAtivo && (
              <div className="flex justify-between items-center text-sm md:text-base text-cyan-neon font-medium mt-1">
                <span>Desconto</span>
                <span>- R$ {valorDesconto.toFixed(2).replace('.', ',')}</span>
              </div>
            )}
            
            <div className="flex justify-between items-center mt-2 pt-2 border-t border-white/5">
              <span className="text-base md:text-lg text-white font-bold">Total Parcial</span>
              <span className="text-white font-display font-black text-xl md:text-3xl">
                R$ {(subtotal - valorDesconto).toFixed(2).replace('.', ',')}
              </span>
            </div>
          </div>

          <button 
            onClick={handleCheckoutClick}
            disabled={!isMinimumMet}
            className={`w-full min-h-[56px] py-4 px-2 rounded-full font-display font-bold uppercase tracking-widest text-[11px] xs:text-xs sm:text-sm md:text-base flex items-center justify-center gap-2 text-center transition-all duration-300 ${
              isMinimumMet 
                ? 'bg-linear-to-r from-cyan-neon to-purple-electric text-white hover:opacity-90 shadow-[0_0_20px_rgba(176,38,255,0.3)]' 
                : 'bg-surface-dark text-zinc-500 cursor-not-allowed border border-white/5'
            }`}
          >
            {isMinimumMet ? (
              <span className="flex items-center justify-center gap-2 flex-wrap">Preencher Dados da Entrega <ArrowRight size={18} className="shrink-0" /></span>
            ) : (
              <span className="flex items-center justify-center gap-2 flex-wrap">Valor Mínimo não Atingido <ArrowRight size={18} className="shrink-0" /></span>
            )}
          </button>
        </div>
      )}
    </>
  );

  const renderCheckoutForm = () => (
    <>
      <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-5 custom-scrollbar">
        <form id="checkout-form" onSubmit={sendOrderToWhatsApp} className="space-y-6">
          
          <div className="space-y-4">
            <h3 className="text-cyan-neon font-display font-bold uppercase tracking-wider flex items-center gap-2 text-sm md:text-base">
              <User size={18} /> Dados Pessoais
            </h3>
            <div>
              <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Nome Completo *</label>
              <input 
                required
                type="text" 
                name="nome"
                value={formData.nome}
                onChange={handleInputChange}
                className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
                placeholder="Ex: João da Silva"
              />
            </div>
            <div>
              <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Telefone (WhatsApp) *</label>
              <input 
                required
                type="tel" 
                name="telefone"
                value={formData.telefone}
                onChange={handleInputChange}
                className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
                placeholder="Ex: 21 99999-9999"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-cyan-neon font-display font-bold uppercase tracking-wider flex items-center gap-2 text-sm md:text-base">
              <MapPin size={18} /> Endereço de Entrega
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">CEP *</label>
                <div className="relative">
                  <input 
                    required
                    type="text" 
                    name="cep"
                    value={formData.cep}
                    onChange={handleCepChange}
                    maxLength="9"
                    className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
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
                <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Selecione seu Bairro *</label>
                <select 
                  required
                  name="bairro"
                  value={formData.bairro}
                  onChange={handleInputChange}
                  className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors appearance-none text-sm md:text-base"
                >
                  <option value="">Selecione o bairro...</option>
                  {bairrosOrdenados.map(b => (
                    <option key={b.bairro} value={b.bairro}>
                      {b.bairro} (R$ {b.valor.toFixed(2).replace('.', ',')})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Endereço Completo (Rua e Níºmero) *</label>
              <input 
                required
                type="text" 
                name="endereco"
                value={formData.endereco}
                onChange={handleInputChange}
                className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
                placeholder="Ex: Rua Mirataia, 123"
              />
            </div>

            <div>
              <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Complemento / Referíªncia</label>
              <input 
                type="text" 
                name="complemento"
                value={formData.complemento}
                onChange={handleInputChange}
                className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
                placeholder="Ex: Apto 202, Bloco B / Perto do mercado"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-cyan-neon font-display font-bold uppercase tracking-wider flex items-center gap-2 text-sm md:text-base">
              <CreditCard size={18} /> Pagamento
            </h3>
            
            <div>
              <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Forma de Pagamento *</label>
              <select 
                required
                name="pagamento"
                value={formData.pagamento}
                onChange={handleInputChange}
                className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors appearance-none text-sm md:text-base"
              >
                <option value="">Selecione...</option>
                <option value="PIX">Pix (Chave via WhatsApp)</option>
                <option value="CREDITO">Cartão de Crédito (Maquininha)</option>
                <option value="DEBITO">Cartão de Débito (Maquininha)</option>
                <option value="DINHEIRO">Dinheiro (Na Entrega)</option>
              </select>
            </div>

            {formData.pagamento === 'DINHEIRO' && (
              <div>
                <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Troco para quanto?</label>
                <input 
                  type="text" 
                  name="troco"
                  value={formData.troco}
                  onChange={handleInputChange}
                  className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
                  placeholder="Ex: 100"
                />
              </div>
            )}
          </div>
        </form>
      </div>

      <div className="p-5 md:p-6 border-t border-white/10 bg-eerie-black shrink-0">
        
        {/* Resumo Final */}
        <div className="space-y-2 mb-6">
          <div className="flex justify-between items-center text-zinc-400 text-sm md:text-base">
            <span>Subtotal:</span>
            <span>R$ {subtotal.toFixed(2).replace('.', ',')}</span>
          </div>
          {cupomAtivo && (
            <div className="flex justify-between items-center text-cyan-neon text-sm md:text-base">
              <span>Desconto ({cupomAtivo.porcentagem_desconto}%):</span>
              <span>- R$ {valorDesconto.toFixed(2).replace('.', ',')}</span>
            </div>
          )}
          <div className="flex justify-between items-center text-zinc-400 text-sm md:text-base">
            <span>Frete:</span>
            <span>R$ {frete.toFixed(2).replace('.', ',')}</span>
          </div>
          <div className="flex justify-between items-center pt-2 border-t border-white/5">
            <span className="text-white font-medium text-lg md:text-xl">Total a Pagar:</span>
            <span className="text-cyan-neon font-display font-black text-2xl md:text-3xl">
              R$ {totalGeral.toFixed(2).replace('.', ',')}
            </span>
          </div>
        </div>

        <button 
          type="submit"
          form="checkout-form"
          disabled={!formData.bairro || !formData.nome || !formData.telefone || !formData.endereco || !formData.pagamento || isSubmitting}
          className={`w-full h-14 md:h-16 rounded-full font-display font-bold uppercase tracking-widest text-sm md:text-base flex items-center justify-center gap-3 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed ${!isStoreOpen ? 'bg-purple-electric text-white hover:bg-purple-600 shadow-[0_0_20px_rgba(188,19,254,0.3)]' : 'bg-green-500 text-white hover:bg-green-600 shadow-[0_0_20px_rgba(34,197,94,0.3)]'}`}
        >
          {isSubmitting ? 'Processando...' : (!isStoreOpen ? 'Agendar Pedido' : 'Enviar Pedido')} <Send size={20} />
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
        className={`fixed top-0 right-0 h-[100dvh] w-full sm:w-[450px] md:w-[500px] bg-[#121212] z-[101] shadow-2xl transform transition-transform duration-300 ease-in-out border-l border-white/5 flex flex-col ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 md:p-6 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 md:gap-4 text-white">
            {isCheckoutMode ? (
              <button onClick={() => setIsCheckoutMode(false)} className="text-zinc-400 hover:text-white transition-colors p-1">
                <ArrowLeft size={24} />
              </button>
            ) : (
              <ShoppingBag className="text-cyan-neon w-6 h-6 md:w-8 md:h-8" />
            )}
            <h2 className="font-display font-bold text-lg md:text-2xl uppercase tracking-widest">
              {isCheckoutMode ? 'Finalizar Pedido' : 'Sua Sacola'}
            </h2>
          </div>
          <button 
            onClick={closeAndResetCart}
            className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-white/5 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {!isStoreOpen && storeConfig && !isCheckoutMode && (
          <div className="mx-5 md:mx-6 mt-4 p-4 bg-purple-electric/20 border border-purple-electric/40 rounded-xl flex gap-3 text-sm md:text-base text-purple-100 items-start shrink-0">
            <Clock size={24} className="shrink-0 text-purple-electric mt-0.5" />
            <p><b>A loja está fechada.</b> Seu pedido será agendado para ser preparado assim que a loja abrir.</p>
          </div>
        )}

        {isCheckoutMode ? renderCheckoutForm() : renderCartItems()}

      </div>
    </>
  );
};

export default Cart;
