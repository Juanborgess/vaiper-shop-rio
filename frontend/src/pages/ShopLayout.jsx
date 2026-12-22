import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { ShoppingBag, ArrowRight } from 'lucide-react';
import Topbar from '../components/Topbar';
import Navbar from '../components/Navbar';
import Cart from '../components/Cart';
import Footer from '../components/Footer';
import { initMarketingTrackers } from '../utils/tracking';
import useStoreTheme from '../store/useStoreTheme';
import useCartStore from '../store/cartStore';
import useCatalogStore from '../store/useCatalogStore';

const ShopLayout = () => {
  const theme = useStoreTheme((state) => state.theme);
  const itemsCount = useCartStore((state) => state.getTotalItems());
  const subtotal = useCartStore((state) => state.getSubtotal());
  const isCartOpen = useCartStore((state) => state.isOpen);
  const openCart = useCartStore((state) => state.openCart);
  const fetchConfig = useCatalogStore((state) => state.fetchConfig);

  useEffect(() => {
    fetchConfig().then((data) => {
      if (data) initMarketingTrackers(data);
    });
  }, [fetchConfig]);

  return (
    <div
      data-store-theme={theme}
      className="store-theme-scope min-h-screen bg-[var(--store-bg)] text-[var(--store-text)] font-inter flex flex-col transition-colors duration-200"
    >
      <Cart />
      <div aria-hidden="true" className="sticky top-0 z-[110] h-[env(safe-area-inset-top)] w-full bg-[#0A0A0A] shrink-0" />
      <Topbar />
      <Navbar />
      <main className="grow">
        <Outlet />
      </main>
      <div className={itemsCount > 0 ? 'pb-20 md:pb-0' : ''}>
        <Footer />
      </div>

      {/* Barra flutuante da sacola no celular (Thumb Zone) */}
      {itemsCount > 0 && !isCartOpen && (
        <div className="md:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.75rem,env(safe-area-inset-left))] right-[max(0.75rem,env(safe-area-inset-right))] z-40">
          <button
            type="button"
            onClick={openCart}
            className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-[var(--store-accent)] text-[var(--store-accent-fg)] shadow-[0_12px_30px_rgba(0,0,0,0.28)] active:scale-[0.98] transition-transform"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                <ShoppingBag size={18} />
              </div>
              <div className="text-left min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider opacity-85 leading-none">
                  {itemsCount} {itemsCount === 1 ? 'item na sacola' : 'itens na sacola'}
                </p>
                <p className="text-sm font-black font-mono tabular-nums mt-0.5">
                  R$ {subtotal.toFixed(2).replace('.', ',')}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 font-display font-black uppercase text-xs tracking-wider shrink-0">
              Ver Sacola <ArrowRight size={15} />
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

export default ShopLayout;
