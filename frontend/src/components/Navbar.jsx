import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Search, ShoppingBag, Menu, X, MessageCircle, Sun, Moon } from 'lucide-react';
import useCartStore from '../store/cartStore';
import useStoreTheme from '../store/useStoreTheme';

const Navbar = () => {
  const cartItemsCount = useCartStore((state) => state.getTotalItems());
  const toggleCart = useCartStore((state) => state.toggleCart);
  const theme = useStoreTheme((state) => state.theme);
  const toggleTheme = useStoreTheme((state) => state.toggleTheme);

  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const isDark = theme === 'dark';

  const handleLogoClick = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setIsMobileMenuOpen(false);
  };

  const scrollToSection = (e, id) => {
    e.preventDefault();
    setIsMobileMenuOpen(false);

    if (id === 'top') {
      if (location.pathname !== '/') {
        navigate('/');
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (id === 'whatsapp') {
      const waNum = import.meta.env.VITE_STORE_WHATSAPP || '5521967085812';
      window.open(
        `https://wa.me/${waNum}?text=Ol%C3%A1!%20Vim%20pelo%20site%20da%20Vaiper%20Shop%20e%20gostaria%20de%20fazer%20um%20pedido%20para%20entrega.`,
        '_blank',
        'noopener,noreferrer'
      );
      return;
    }

    const performScroll = () => {
      const target = document.getElementById(id) || document.getElementById('catalogo');
      if (target) {
        const y = target.getBoundingClientRect().top + window.scrollY - 96;
        window.scrollTo({ top: y, behavior: 'smooth' });
        if (id === 'catalogo-busca') {
          setTimeout(() => {
            const input = document.getElementById('catalogo-busca-input');
            if (input) input.focus({ preventScroll: true });
          }, 420);
        }
      }
    };

    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(performScroll, 220);
    } else {
      performScroll();
    }
  };

  return (
    <>
      <nav className="sticky top-[env(safe-area-inset-top)] z-50 w-full bg-[var(--store-surface)] md:bg-[var(--store-surface)]/95 md:backdrop-blur-md border-b border-[var(--store-border)] shadow-sm transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16 md:h-20">
            {/* Visão Mobile */}
            <div className="md:hidden flex items-center justify-between w-full gap-2">
              <Link
                to="/"
                onClick={handleLogoClick}
                className={`flex-shrink-0 flex items-center rounded-xl transition-colors ${
                  isDark ? '' : 'bg-[#0F172A] px-2.5 py-1 shadow-sm'
                }`}
              >
                <img
                  src="/images/LOGAMARCA_VAPIER_RIO - Fundo Transparente.png"
                  alt="Vaiper Shop Rio"
                  className="h-9 w-auto object-contain"
                />
              </Link>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
                  title={isDark ? 'Modo Claro' : 'Modo Escuro'}
                  className="w-10 h-10 rounded-xl bg-[var(--store-bg-alt)] border border-[var(--store-border)] text-[var(--store-text)] hover:border-[var(--store-accent-border)] flex items-center justify-center transition-colors"
                >
                  {isDark ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
                </button>

                <button
                  type="button"
                  onClick={toggleCart}
                  aria-label="Abrir sacola"
                  className="w-10 h-10 rounded-xl bg-[var(--store-bg-alt)] border border-[var(--store-border)] text-[var(--store-text)] hover:border-[var(--store-accent-border)] flex items-center justify-center transition-colors relative"
                >
                  <ShoppingBag size={20} />
                  {cartItemsCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 bg-[var(--store-accent)] text-[var(--store-accent-fg)] text-[10px] font-black px-1.5 py-0.5 rounded-full shadow-sm">
                      {cartItemsCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                  aria-label={isMobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
                  className="w-10 h-10 rounded-xl bg-[var(--store-bg-alt)] border border-[var(--store-border)] text-[var(--store-text)] flex items-center justify-center transition-colors z-[110] relative"
                >
                  {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
                </button>
              </div>
            </div>

            {/* Visão Desktop */}
            <div className="hidden md:flex justify-between items-center w-full relative">
              <div className="flex items-center gap-6 font-body font-semibold text-sm lg:text-base text-[var(--store-text-secondary)]">
                <a href="#top" onClick={(e) => scrollToSection(e, 'top')} className="hover:text-[var(--store-accent)] transition-colors">
                  Início
                </a>
                <a href="#catalogo" onClick={(e) => scrollToSection(e, 'catalogo')} className="hover:text-[var(--store-accent)] transition-colors">
                  Catálogo
                </a>
                <Link
                  to="/rastreio"
                  className="hover:text-[var(--store-accent)] transition-colors flex items-center gap-2 border border-[var(--store-border-strong)] px-3.5 py-1.5 rounded-full hover:border-[var(--store-accent-border)]"
                >
                  Rastrear
                </Link>
              </div>

              {/* Logo centralizada */}
              <Link
                to="/"
                onClick={handleLogoClick}
                className={`flex-shrink-0 flex items-center justify-center absolute left-1/2 transform -translate-x-1/2 transition-transform hover:scale-105 active:scale-95 rounded-xl ${
                  isDark ? '' : 'bg-[#0F172A] px-3 py-1.5 shadow-md'
                }`}
              >
                <img
                  src="/images/LOGAMARCA_VAPIER_RIO - Fundo Transparente.png"
                  alt="Vaiper Shop Rio"
                  className={isDark ? 'h-14 lg:h-16 w-auto object-contain' : 'h-10 lg:h-11 w-auto object-contain'}
                />
              </Link>

              {/* Ações Desktop */}
              <div className="flex items-center gap-3 lg:gap-4">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[var(--store-bg-alt)] border border-[var(--store-border)] text-[var(--store-text)] hover:border-[var(--store-accent-border)] text-xs font-bold transition-colors cursor-pointer"
                >
                  {isDark ? <Sun size={15} className="text-amber-400" /> : <Moon size={15} className="text-[var(--store-purple)]" />}
                  <span className="hidden lg:inline">{isDark ? 'Modo Claro' : 'Modo Escuro'}</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => scrollToSection(e, 'catalogo-busca')}
                  className="p-2 text-[var(--store-text)] hover:text-[var(--store-accent)] transition-colors cursor-pointer"
                  title="Buscar produto"
                  aria-label="Buscar produto"
                >
                  <Search size={22} />
                </button>

                <a
                  href="#whatsapp"
                  onClick={(e) => scrollToSection(e, 'whatsapp')}
                  className="p-2 text-[var(--store-text)] hover:text-[var(--store-accent)] transition-colors flex items-center gap-1.5"
                >
                  <MessageCircle size={22} />
                  <span className="text-sm font-semibold hidden lg:block">WhatsApp</span>
                </a>

                <button
                  type="button"
                  onClick={toggleCart}
                  className="p-2 text-[var(--store-text)] hover:text-[var(--store-accent)] transition-colors relative group cursor-pointer"
                  aria-label="Abrir sacola"
                >
                  <ShoppingBag size={24} className="transition-all group-hover:text-[var(--store-accent)]" />
                  {cartItemsCount > 0 && (
                    <span className="absolute -top-0.5 -right-1 bg-[var(--store-accent)] text-[var(--store-accent-fg)] text-[10px] font-black px-1.5 py-0.5 rounded-full">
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
        className={`md:hidden fixed inset-0 z-40 bg-[var(--store-surface)] text-[var(--store-text)] transform transition-transform duration-300 ease-in-out flex flex-col pt-[calc(6rem+env(safe-area-inset-top))] px-6 pb-[max(2rem,env(safe-area-inset-bottom))] overflow-y-auto ${
          isMobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex flex-col gap-5 text-xl font-display font-bold">
          <a
            href="#top"
            onClick={(e) => scrollToSection(e, 'top')}
            className="hover:text-[var(--store-accent)] transition-colors border-b border-[var(--store-border)] pb-4"
          >
            Início
          </a>
          <a
            href="#catalogo"
            onClick={(e) => scrollToSection(e, 'catalogo')}
            className="hover:text-[var(--store-accent)] transition-colors border-b border-[var(--store-border)] pb-4"
          >
            Catálogo Completo
          </a>
          <Link
            to="/rastreio"
            onClick={() => setIsMobileMenuOpen(false)}
            className="hover:text-[var(--store-accent)] transition-colors border-b border-[var(--store-border)] pb-4"
          >
            Rastrear Pedido
          </Link>
          <a
            href="#whatsapp"
            onClick={(e) => scrollToSection(e, 'whatsapp')}
            className="hover:text-[var(--store-accent)] transition-colors border-b border-[var(--store-border)] pb-4 flex items-center gap-3"
          >
            <MessageCircle size={24} className="text-emerald-500" /> Atendimento WhatsApp
          </a>

          <button
            type="button"
            onClick={() => {
              toggleTheme();
              setIsMobileMenuOpen(false);
            }}
            className="mt-2 flex items-center justify-between px-4 py-3.5 rounded-2xl bg-[var(--store-bg-alt)] border border-[var(--store-border)] text-base font-bold"
          >
            <span>Aparência do Site</span>
            <span className="inline-flex items-center gap-2 text-[var(--store-accent)]">
              {isDark ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} />}
              {isDark ? 'Modo Claro' : 'Modo Escuro'}
            </span>
          </button>
        </div>
      </div>
    </>
  );
};

export default Navbar;
