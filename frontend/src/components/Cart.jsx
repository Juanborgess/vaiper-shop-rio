import React, { useState } from 'react';
import { X, Trash2, ShoppingBag, ArrowRight, ArrowLeft, MapPin, CreditCard, User, Send } from 'lucide-react';
import useCartStore from '../store/cartStore';
import { useNavigate } from 'react-router-dom';
import taxasFrete from '../data/taxasFrete.json';

const MINIMUM_ORDER_VALUE = 50.00;
const WHATSAPP_NUMBER = "5521984338537"; // Conforme Roadmap

const Cart = () => {
  const { items, isOpen, closeCart, updateQuantity, removeItem, getSubtotal, clearCart } = useCartStore();
  const navigate = useNavigate();

  // Estados do Checkout
  const [isCheckoutMode, setIsCheckoutMode] = useState(false);
  const [formData, setFormData] = useState({
    nome: '',
    bairro: '',
    endereco: '',
    pagamento: '',
    troco: ''
  });

  const subtotal = getSubtotal();
  const amountToMinimum = Math.max(0, MINIMUM_ORDER_VALUE - subtotal);
  const progressPercentage = Math.min(100, (subtotal / MINIMUM_ORDER_VALUE) * 100);
  const isMinimumMet = subtotal >= MINIMUM_ORDER_VALUE;

  // Frete
  const selectedBairroObj = taxasFrete.find(b => b.bairro === formData.bairro);
  const frete = selectedBairroObj ? selectedBairroObj.valor : 0;
  const totalGeral = subtotal + frete;

  // Ordena os bairros alfabeticamente
  const bairrosOrdenados = [...taxasFrete].sort((a, b) => a.bairro.localeCompare(b.bairro));

  if (!isOpen && items.length === 0) return null;

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const closeAndResetCart = () => {
    setIsCheckoutMode(false);
    closeCart();
  };

  const handleCheckoutClick = () => {
    if (isMinimumMet) setIsCheckoutMode(true);
  };

  const sendOrderToWhatsApp = (e) => {
    e.preventDefault();
    
    let itemsText = items.map(item => `▪ ${item.quantity}x ${item.nome} ${item.variation ? `(${item.variation})` : ''} - R$ ${(item.valor * item.quantity).toFixed(2).replace('.', ',')}`).join('\n');
    
    let text = `📦 *NOVO PEDIDO - VAIPER SHOP RIO*\n\n`;
    text += `*Cliente:* ${formData.nome}\n`;
    text += `*Bairro:* ${formData.bairro} (Frete: R$ ${frete.toFixed(2).replace('.', ',')})\n`;
    text += `*Endereço:* ${formData.endereco}\n\n`;
    text += `*🛒 ITENS DO PEDIDO:*\n${itemsText}\n\n`;
    text += `*💰 RESUMO FINANCEIRO:*\n`;
    text += `Subtotal: R$ ${subtotal.toFixed(2).replace('.', ',')}\n`;
    text += `Frete: R$ ${frete.toFixed(2).replace('.', ',')}\n`;
    text += `*TOTAL A PAGAR: R$ ${totalGeral.toFixed(2).replace('.', ',')}*\n\n`;
    text += `*💳 Forma de Pagamento:* ${formData.pagamento}`;
    if (formData.pagamento === 'Dinheiro' && formData.troco) {
      text += ` (Troco para R$ ${formData.troco})`;
    }

    const encodedText = encodeURIComponent(text);
    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodedText}`;
    
    window.open(url, '_blank');
    clearCart();
    closeAndResetCart();
  };

  const renderCartItems = () => (
    <>
      <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-4 md:space-y-6 custom-scrollbar">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-zinc-500">
            <ShoppingBag size={80} className="mb-6 opacity-20" />
            <p className="text-xl md:text-2xl font-display font-bold text-white mb-3">Sua sacola está vazia</p>
            <p className="text-sm md:text-base">Adicione produtos incríveis para continuar.</p>
            <button 
              onClick={() => { closeAndResetCart(); navigate('/'); }}
              className="mt-8 text-cyan-neon font-bold uppercase tracking-wider text-sm md:text-base hover:underline"
            >
              Continuar Comprando
            </button>
          </div>
        ) : (
          items.map((item, index) => (
            <div key={`${item.id}-${item.variation}-${index}`} className="flex gap-4 md:gap-5 bg-[#121212] p-4 rounded-2xl border border-white/5">
              <div className="w-20 h-20 md:w-24 md:h-24 bg-[#1E1E1E] rounded-xl flex items-center justify-center p-2 shrink-0">
                <img src={item.imagem} alt={item.nome} className="w-full h-full object-contain" />
              </div>
              <div className="flex flex-col flex-1 py-1">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h4 className="text-white font-display font-bold text-base md:text-lg line-clamp-2 leading-tight">{item.nome}</h4>
                    <p className="text-sm md:text-base text-zinc-500 mt-1">{item.variation || item.categoria}</p>
                  </div>
                  <button onClick={() => removeItem(item.id, item.variation)} className="text-zinc-500 hover:text-red-500 transition-colors p-2 -mr-2 -mt-2">
                    <Trash2 size={20} />
                  </button>
                </div>
                <div className="mt-auto flex items-center justify-between pt-3">
                  <span className="text-cyan-neon font-black font-display text-base md:text-lg">
                    R$ {item.valor.toFixed(2).replace('.', ',')}
                  </span>
                  <div className="flex items-center gap-4 bg-[#1E1E1E] rounded-full px-3 py-1.5 md:py-2 border border-white/10">
                    <button onClick={() => updateQuantity(item.id, item.variation, -1)} className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-white text-lg font-medium">-</button>
                    <span className="text-white font-bold text-sm md:text-base w-6 text-center">{item.quantity}</span>
                    <button onClick={() => updateQuantity(item.id, item.variation, 1)} className="w-6 h-6 flex items-center justify-center text-zinc-400 hover:text-white text-lg font-medium">+</button>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {items.length > 0 && (
        <div className="p-5 md:p-6 border-t border-white/10 bg-[#121212] shrink-0">
          <div className="mb-6 md:mb-8">
            <div className="flex justify-between items-end mb-3">
              <span className="text-xs md:text-sm font-bold uppercase tracking-wider text-zinc-400">Progresso do Pedido</span>
              {isMinimumMet ? (
                <span className="text-xs md:text-sm font-bold text-cyan-neon">Pedido Liberado!</span>
              ) : (
                <span className="text-xs md:text-sm font-medium text-purple-electric">Faltam R$ {amountToMinimum.toFixed(2).replace('.', ',')}</span>
              )}
            </div>
            <div className="w-full h-2 md:h-3 bg-[#1E1E1E] rounded-full overflow-hidden">
              <div 
                className={`h-full transition-all duration-500 ${isMinimumMet ? 'bg-cyan-neon shadow-[0_0_15px_rgba(0,229,255,0.5)]' : 'bg-purple-electric'}`}
                style={{ width: `${progressPercentage}%` }}
              />
            </div>
            {!isMinimumMet && (
              <p className="text-xs md:text-sm text-zinc-500 mt-3 text-center">Valor mínimo para entrega: R$ 50,00</p>
            )}
          </div>

          <div className="flex justify-between items-center mb-6 md:mb-8">
            <span className="text-base md:text-lg text-zinc-400 font-medium">Subtotal</span>
            <span className="text-white font-display font-black text-2xl md:text-4xl">
              R$ {subtotal.toFixed(2).replace('.', ',')}
            </span>
          </div>

          <button 
            onClick={handleCheckoutClick}
            disabled={!isMinimumMet}
            className={`w-full h-14 md:h-16 rounded-full font-display font-bold uppercase tracking-widest text-sm md:text-base flex items-center justify-center gap-3 transition-all duration-300 ${
              isMinimumMet 
                ? 'bg-linear-to-r from-cyan-neon to-purple-electric text-white hover:opacity-90 shadow-[0_0_20px_rgba(176,38,255,0.3)]' 
                : 'bg-[#1E1E1E] text-zinc-500 cursor-not-allowed border border-white/5'
            }`}
          >
            {isMinimumMet ? (
              <>Preencher Dados da Entrega <ArrowRight size={20} /></>
            ) : (
              'Valor Mínimo Não Atingido'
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
                className="w-full bg-[#121212] border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
                placeholder="Ex: João da Silva"
              />
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-cyan-neon font-display font-bold uppercase tracking-wider flex items-center gap-2 text-sm md:text-base">
              <MapPin size={18} /> Endereço de Entrega
            </h3>
            
            <div>
              <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Selecione seu Bairro *</label>
              <select 
                required
                name="bairro"
                value={formData.bairro}
                onChange={handleInputChange}
                className="w-full bg-[#121212] border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors appearance-none text-sm md:text-base"
              >
                <option value="">Selecione o bairro...</option>
                {bairrosOrdenados.map(b => (
                  <option key={b.bairro} value={b.bairro}>
                    {b.bairro} (R$ {b.valor.toFixed(2).replace('.', ',')})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Endereço Completo *</label>
              <input 
                required
                type="text" 
                name="endereco"
                value={formData.endereco}
                onChange={handleInputChange}
                className="w-full bg-[#121212] border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
                placeholder="Rua, Número, Complemento"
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
                className="w-full bg-[#121212] border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors appearance-none text-sm md:text-base"
              >
                <option value="">Selecione...</option>
                <option value="Pix Online">Pix (Chave via WhatsApp)</option>
                <option value="Cartão">Cartão (Maquininha na Entrega)</option>
                <option value="Dinheiro">Dinheiro (Na Entrega)</option>
              </select>
            </div>

            {formData.pagamento === 'Dinheiro' && (
              <div>
                <label className="block text-xs md:text-sm font-medium text-zinc-400 mb-1">Troco para quanto?</label>
                <input 
                  type="text" 
                  name="troco"
                  value={formData.troco}
                  onChange={handleInputChange}
                  className="w-full bg-[#121212] border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm md:text-base"
                  placeholder="Ex: 100"
                />
              </div>
            )}
          </div>
        </form>
      </div>

      <div className="p-5 md:p-6 border-t border-white/10 bg-[#121212] shrink-0">
        
        {/* Resumo Final */}
        <div className="space-y-2 mb-6">
          <div className="flex justify-between items-center text-zinc-400 text-sm md:text-base">
            <span>Subtotal:</span>
            <span>R$ {subtotal.toFixed(2).replace('.', ',')}</span>
          </div>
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
          disabled={!formData.bairro || !formData.nome || !formData.endereco || !formData.pagamento}
          className="w-full h-14 md:h-16 rounded-full font-display font-bold uppercase tracking-widest text-sm md:text-base flex items-center justify-center gap-3 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed bg-green-500 text-white hover:bg-green-600 shadow-[0_0_20px_rgba(34,197,94,0.3)]"
        >
          Enviar Pedido <Send size={20} />
        </button>
      </div>
    </>
  );

  return (
    <>
      <div 
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] transition-opacity duration-300 ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={closeAndResetCart}
      />

      <div 
        className={`fixed top-0 right-0 h-full w-full sm:w-[450px] md:w-[500px] bg-[#0A0A0A] border-l border-white/10 z-[101] shadow-2xl flex flex-col transition-transform duration-500 ease-[cubic-bezier(0.25,1,0.5,1)] ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}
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

        {isCheckoutMode ? renderCheckoutForm() : renderCartItems()}

      </div>
    </>
  );
};

export default Cart;
