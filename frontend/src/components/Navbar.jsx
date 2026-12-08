import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ShoppingBag, Menu, X, MessageCircle } from 'lucide-react';
import useCartStore from '../store/cartStore';

const Navbar = () => {
  const cartItemsCount = useCartStore(state => state.getTotalItems());
  const toggleCart = useCartStore(state => state.toggleCart);
  
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleLogoClick = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setIsMobileMenuOpen(false);
  };

  const scrollToSection = (e, id) => {
    e.preventDefault();
    setIsMobileMenuOpen(false);
    
    if (id === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (id === 'whatsapp') {
      const waNum = import.meta.env.VITE_STORE_WHATSAPP || '5521967085812';
      window.open(`https://wa.me/${waNum}?text=Ol%C3%A1!%20Vim%20pelo%20site%20da%20Vaiper%20Shop%20e%20gostaria%20de%20fazer%20um%20pedido%20para%20entrega.`, '_blank');
    } else {
      const element = document.getElementById(id);
      if (element) {
        // Offset de 100px para compensar a navbar fixa
        const y = element.getBoundingClientRect().top + window.scrollY - 100;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }
  };

  return (
    <>
      <nav className="sticky top-0 z-50 w-full bg-[#0A0A0A] border-b border-white/10 transition-all duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-20">
          
          {/* Visão Mobile */}
          <div className="md:hidden flex items-center justify-between w-full">
            <Link to="/" onClick={handleLogoClick} className="flex-shrink-0 flex items-center">
              <img src="/images/LOGAMARCA_VAPIER_RIO - Fundo Transparente.png" alt="Vaiper Shop Rio" className="h-12 w-auto object-contain" />
            </Link>
            <div className="flex items-center gap-4">
              <button onClick={toggleCart} className="text-white hover:text-cyan-neon transition-colors relative group">
                <ShoppingBag size={24} className="transition-all group-hover:text-cyan-neon" />
                {cartItemsCount > 0 && (
                  <span className="absolute -top-1 -right-2 bg-cyan-neon text-eerie-black text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {cartItemsCount}
                  </span>
                )}
              </button>
              <button 
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="text-white hover:text-cyan-neon transition-colors z-[110] relative"
              >
                {isMobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
              </button>
            </div>
          </div>

          {/* Visão Desktop */}
          <div className="hidden md:flex justify-between items-center w-full">
            
            <div className="flex items-center gap-6 font-body font-medium text-sm lg:text-base text-gray-300">
              <a href="#" onClick={(e) => scrollToSection(e, 'top')} className="hover:text-cyan-neon transition-colors">Início</a>
              <a href="#" onClick={(e) => scrollToSection(e, 'catalogo')} className="hover:text-cyan-neon transition-colors">Catálogo</a>
              <Link to="/rastreio" className="hover:text-cyan-neon transition-colors flex items-center gap-2 border border-white/10 px-3 py-1.5 rounded-full hover:border-cyan-neon/30">Rastrear</Link>
            </div>

            {/* Logo */}
            <Link to="/" onClick={handleLogoClick} className="flex-shrink-0 flex items-center justify-center absolute left-1/2 transform -translate-x-1/2 transition-transform hover:scale-105 active:scale-95">
              <img src="/images/LOGAMARCA_VAPIER_RIO - Fundo Transparente.png" alt="Vaiper Shop Rio" className="h-14 lg:h-16 w-auto object-contain" />
            </Link>

            {/* Ações / Ícones */}
            <div className="flex items-center gap-8">
              <button onClick={(e) => scrollToSection(e, 'hero')} className="text-white hover:text-cyan-neon transition-colors" title="Buscar">
                <Search size={26} />
              </button>
              <a href="#" onClick={(e) => scrollToSection(e, 'whatsapp')} className="text-white hover:text-cyan-neon transition-colors flex items-center gap-2">
                <MessageCircle size={26} />
                <span className="text-base lg:text-lg font-medium hidden lg:block">WhatsApp</span>
              </a>
              <button onClick={toggleCart} className="text-white hover:text-cyan-neon transition-colors relative group">
                <ShoppingBag size={26} className="transition-all group-hover:text-cyan-neon" />
                {cartItemsCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 bg-cyan-neon text-eerie-black text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {cartItemsCount}
                  </span>
                )}
              </button>
            </div>
          </div>
          </div>
        </div>
      </nav>
      {/* Mobile Menu Drawer */}
      <div 
        className={`md:hidden fixed inset-0 z-40 bg-[#0A0A0A] transform transition-transform duration-300 ease-in-out flex flex-col pt-32 px-6 ${isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <div className="flex flex-col gap-8 text-2xl font-display font-bold text-white">
          <a href="#" onClick={(e) => scrollToSection(e, 'top')} className="hover:text-cyan-neon transition-colors border-b border-white/10 pb-4">Início</a>
          <a href="#" onClick={(e) => scrollToSection(e, 'catalogo')} className="hover:text-cyan-neon transition-colors border-b border-white/10 pb-4">Catálogo</a>
          <Link to="/rastreio" onClick={() => setIsMobileMenuOpen(false)} className="hover:text-cyan-neon transition-colors border-b border-white/10 pb-4">Rastrear Pedido</Link>
          <a href="#" onClick={(e) => scrollToSection(e, 'whatsapp')} className="hover:text-cyan-neon transition-colors border-b border-white/10 pb-4 flex items-center gap-3">
            <MessageCircle size={28} /> WhatsApp
          </a>
        </div>
      </div>
    </>
  );
};

export default Navbar;
