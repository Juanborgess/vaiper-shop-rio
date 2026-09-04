import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, ShoppingBag, Menu, X, MessageCircle, Download } from 'lucide-react';
import useCartStore from '../store/cartStore';

const Navbar = () => {
  const cartItemsCount = useCartStore(state => state.getTotalItems());
  const toggleCart = useCartStore(state => state.toggleCart);
  
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    }
  };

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
      window.open('https://wa.me/5521984338537', '_blank');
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
              {deferredPrompt && (
                <button 
                  onClick={handleInstallClick}
                  className="bg-cyan-neon text-eerie-black text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1 hover:scale-105 active:scale-95 transition-all mr-2"
                >
                  <Download size={14} />
                  Baixar App
                </button>
              )}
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
            
            <div className="flex items-center gap-10 font-body font-medium text-base lg:text-lg text-gray-300">
              <a href="#" onClick={(e) => scrollToSection(e, 'top')} className="hover:text-cyan-neon transition-colors">Início</a>
              <a href="#" onClick={(e) => scrollToSection(e, 'catalogo')} className="hover:text-cyan-neon transition-colors">Catálogo</a>
              <a href="#" onClick={(e) => scrollToSection(e, 'whatsapp')} className="hover:text-cyan-neon transition-colors">Contato</a>
            </div>

            {/* Logo */}
            <Link to="/" onClick={handleLogoClick} className="flex-shrink-0 flex items-center justify-center absolute left-1/2 transform -translate-x-1/2 transition-transform hover:scale-105 active:scale-95">
              <img src="/images/LOGAMARCA_VAPIER_RIO - Fundo Transparente.png" alt="Vaiper Shop Rio" className="h-14 lg:h-16 w-auto object-contain" />
            </Link>

            {/* Ações / Ícones */}
            <div className="flex items-center gap-8">
              {deferredPrompt && (
                <button 
                  onClick={handleInstallClick}
                  className="bg-linear-to-r from-cyan-neon to-purple-electric text-black font-bold text-sm px-4 py-2 rounded-full flex items-center gap-2 hover:scale-105 active:scale-95 transition-all shadow-[0_0_15px_rgba(0,229,255,0.3)]"
                >
                  <Download size={18} />
                  Baixar App
                </button>
              )}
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
          <a href="#" onClick={(e) => scrollToSection(e, 'whatsapp')} className="hover:text-cyan-neon transition-colors border-b border-white/10 pb-4 flex items-center gap-3">
            <MessageCircle size={28} /> WhatsApp
          </a>
        </div>
      </div>
    </>
  );
};

export default Navbar;
