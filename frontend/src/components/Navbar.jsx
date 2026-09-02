import React from 'react';
import { Link } from 'react-router-dom';
import { Search, ShoppingBag, Menu, MessageCircle } from 'lucide-react';
import useCartStore from '../store/cartStore';

const Navbar = () => {
  const cartItemsCount = useCartStore(state => state.getTotalItems());
  const toggleCart = useCartStore(state => state.toggleCart);

  const handleLogoClick = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <nav className="sticky top-0 z-50 w-full bg-eerie-black/80 backdrop-blur-md border-b border-white/10 transition-all duration-300">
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
              <button className="text-white hover:text-cyan-neon transition-colors">
                <Menu size={28} />
              </button>
            </div>
          </div>

          {/* Visão Desktop */}
          <div className="hidden md:flex justify-between items-center w-full">
            
            <div className="flex items-center gap-10 font-body font-medium text-base lg:text-lg text-gray-300">
              <a href="#" className="hover:text-cyan-neon transition-colors">Início</a>
              <a href="#" className="hover:text-cyan-neon transition-colors">Pods Descartáveis</a>
              <a href="#" className="hover:text-cyan-neon transition-colors">Aparelhos</a>
              <a href="#" className="hover:text-cyan-neon transition-colors">Contato</a>
            </div>

            {/* Logo */}
            <Link to="/" onClick={handleLogoClick} className="flex-shrink-0 flex items-center justify-center absolute left-1/2 transform -translate-x-1/2 transition-transform hover:scale-105 active:scale-95">
              <img src="/images/LOGAMARCA_VAPIER_RIO - Fundo Transparente.png" alt="Vaiper Shop Rio" className="h-14 lg:h-16 w-auto object-contain" />
            </Link>

            {/* Ações / Ícones */}
            <div className="flex items-center gap-8">
              <button className="text-white hover:text-cyan-neon transition-colors">
                <Search size={26} />
              </button>
              <a href="#" className="text-white hover:text-cyan-neon transition-colors flex items-center gap-2">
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
  );
};

export default Navbar;
