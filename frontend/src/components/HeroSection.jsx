import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Zap, ShieldCheck, CreditCard } from 'lucide-react';
import useSearchStore from '../store/useSearchStore';
import useCatalogStore from '../store/useCatalogStore';

const HeroSection = () => {
  const navigate = useNavigate();
  const [activeIndex, setActiveIndex] = useState(0);
  const heroPromos = useCatalogStore((state) => state.heroPromos);
  const fetchHeroPromos = useCatalogStore((state) => state.fetchHeroPromos);
  const [localSearch, setLocalSearch] = useState('');
  const setSearchTerm = useSearchStore((state) => state.setSearchTerm);
  const heroRef = useRef(null);

  const fallbackImages = [
    '/images/banner_desktop_homen.jpg',
    '/images/banner_desktop_mulher.jpg',
  ];

  useEffect(() => {
    fetchHeroPromos();
  }, [fetchHeroPromos]);

  const desktopImages =
    heroPromos.length > 0
      ? heroPromos.map((p) => p.imagem_url || fallbackImages[0])
      : fallbackImages;

  const mobileImages = desktopImages;

  useEffect(() => {
    const interval = setInterval(() => {
      setActiveIndex((prev) => (prev === desktopImages.length - 1 ? 0 : prev + 1));
    }, 5000);
    return () => clearInterval(interval);
  }, [desktopImages.length]);

  const handleSearch = () => {
    if (localSearch.trim() !== '') {
      setSearchTerm(localSearch);
    }
    const element = document.getElementById('catalogo');
    if (element) {
      const y = element.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  const handleScrollToCatalog = () => {
    const activePromo = heroPromos[activeIndex];
    const dest = String(activePromo?.link_destino || '#catalogo').trim();

    if (dest.startsWith('http://') || dest.startsWith('https://')) {
      window.open(dest, '_blank', 'noopener,noreferrer');
      return;
    }
    if (dest.startsWith('/')) {
      navigate(dest);
      return;
    }

    const targetId = dest.startsWith('#') ? dest.slice(1) : 'catalogo';
    const element = document.getElementById(targetId || 'catalogo') || document.getElementById('catalogo');
    if (element) {
      const y = element.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  return (
    <section
      id="hero"
      ref={heroRef}
      className="hero-section min-h-[54svh] sm:min-h-[68vh] md:min-h-[76vh] w-full flex flex-col justify-between px-4 md:px-5 pt-8 pb-7 md:pt-14 md:pb-10 relative z-10 overflow-hidden bg-[#0A0A0A]"
    >
      {/* Background fotografico contido na dobra (nao vaza atrás das seções claras abaixo) */}
      <div className="absolute inset-0 w-full h-full -z-10 bg-[#0A0A0A] overflow-hidden">
        <div className="hidden md:block w-full h-full">
          {desktopImages.map((src, idx) => (
            <div
              key={src}
              className="absolute inset-0 w-full h-full pointer-events-none"
              style={{
                opacity: activeIndex === idx ? 1 : 0,
                transition: 'opacity 1.2s ease-in-out',
                zIndex: activeIndex === idx ? 1 : 0,
              }}
            >
              <img
                src={src}
                alt="Banner Vaiper Shop Rio"
                fetchPriority={idx === 0 ? 'high' : 'low'}
                decoding="async"
                className="w-full h-full object-cover contrast-115 saturate-110"
              />
            </div>
          ))}
        </div>

        <div className="block md:hidden w-full h-full">
          {mobileImages.map((src, idx) => (
            <div
              key={src}
              className="absolute inset-0 w-full h-full pointer-events-none"
              style={{
                opacity: activeIndex === idx ? 1 : 0,
                transition: 'opacity 1.2s ease-in-out',
                zIndex: activeIndex === idx ? 1 : 0,
              }}
            >
              <img
                src={src}
                alt="Banner Vaiper Shop Rio"
                fetchPriority={idx === 0 ? 'high' : 'low'}
                decoding="async"
                className="w-full h-full object-cover object-[center_top] contrast-115 saturate-110"
              />
            </div>
          ))}
        </div>

        {/* Scrim escuro sobre foto para garantir contraste perfeito da tipografia branca */}
        <div className="absolute inset-0 w-full h-full bg-black/40 z-[1]" />
        <div className="absolute inset-0 w-full h-full bg-linear-to-b from-black/75 via-black/45 to-black/85 z-[2]" />
      </div>

      <div className="hero-content-layer flex flex-col flex-1 w-full justify-between z-20 relative gap-6">
        <div className="flex flex-col items-center justify-center text-center w-full max-w-lg md:max-w-5xl mx-auto my-auto pt-2 md:pt-6">
          <div className="inline-flex items-center gap-2 self-center px-3.5 py-1.5 md:px-5 md:py-2 rounded-full bg-black/50 border border-white/15 text-white text-[10px] md:text-xs font-bold tracking-[0.12em] uppercase mb-3.5 md:mb-5 backdrop-blur-md shadow-lg">
            <Zap className="w-3.5 h-3.5 md:w-4 md:h-4 text-cyan-neon shrink-0" fill="#00E5FF" />
            <span className="leading-tight">Delivery Express RJ</span>
          </div>

          <h2 className="text-[1.85rem] sm:text-5xl md:text-6xl font-black font-display text-white text-center leading-[1.12] tracking-tighter w-full drop-shadow-2xl mb-3 md:mb-5 uppercase">
            {heroPromos.length > 0 ? (
              <span
                dangerouslySetInnerHTML={{
                  __html: heroPromos[activeIndex]?.titulo?.replace(/\n/g, '<br/>') || '',
                }}
              />
            ) : (
              <>
                Entregas Expressas <br className="hidden md:block" />
                em até{' '}
                <span className="text-transparent bg-clip-text bg-linear-to-r from-cyan-neon to-purple-electric">
                  1 Hora
                </span>{' '}
                no Rio!
              </>
            )}
          </h2>

          <p className="text-xs sm:text-sm md:text-lg text-zinc-200 text-center font-medium leading-relaxed max-w-[300px] sm:max-w-md md:max-w-2xl mx-auto mb-5 md:mb-7 drop-shadow-md">
            {heroPromos.length > 0
              ? heroPromos[activeIndex]?.descricao
              : 'Pods, Vapes e Tabacaria 100% originais com entrega rápida na Zona Sul e Barra.'}
          </p>

          <button
            type="button"
            onClick={handleScrollToCatalog}
            className="group relative overflow-hidden inline-flex justify-center items-center p-[2px] rounded-full active:scale-95 transition-all w-full sm:w-auto cursor-pointer"
          >
            <span className="flex items-center justify-center w-full h-full bg-linear-to-r from-cyan-neon to-purple-electric text-black font-black font-display text-xs md:text-base uppercase tracking-[0.18em] py-3.5 md:py-4 px-8 md:px-12 rounded-full relative z-10 hover:opacity-95 transition-opacity gap-2 shadow-xl">
              Ver Catálogo Completo
            </span>
          </button>

          {desktopImages.length > 1 && (
            <div className="flex gap-2 mt-5 md:mt-7 justify-center w-full">
              {desktopImages.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Banner ${idx + 1}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`h-1 rounded-full transition-all duration-500 cursor-pointer ${
                    activeIndex === idx
                      ? 'w-8 md:w-10 bg-cyan-neon shadow-[0_0_10px_rgba(0,229,255,0.6)]'
                      : 'w-3 md:w-4 bg-white/30 hover:bg-white/50'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Busca rápida e selos de confiança */}
        <div className="w-full max-w-lg md:max-w-3xl mx-auto relative z-30">
          <div className="w-full relative group mb-3.5 shadow-2xl">
            <div className="absolute inset-y-0 left-0 pl-4 md:pl-5 flex items-center pointer-events-none">
              <Search className="h-4 w-4 md:h-5 md:w-5 text-[var(--store-text-muted)] group-focus-within:text-[var(--store-accent)] transition-colors" />
            </div>
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              className="w-full bg-[var(--store-surface)] border border-[var(--store-border-strong)] rounded-full py-3.5 pl-11 pr-[98px] md:py-4 md:pl-14 md:pr-32 text-sm md:text-base text-[var(--store-text)] placeholder:text-[var(--store-text-muted)] font-body outline-none focus:border-[var(--store-accent)] transition-all"
              placeholder="Qual marca ou sabor você procura?"
            />
            <button
              type="button"
              onClick={handleSearch}
              className="absolute top-1/2 -translate-y-1/2 right-1.5 flex items-center justify-center bg-[var(--store-accent)] text-[var(--store-accent-fg)] font-bold font-display uppercase tracking-wider text-[11px] md:text-xs px-4 md:px-6 h-9 md:h-[calc(100%-10px)] rounded-full hover:opacity-90 transition-opacity cursor-pointer"
            >
              Buscar
            </button>
          </div>

          <div className="w-full flex justify-center flex-wrap gap-3.5 md:gap-7 text-center text-[11px] md:text-xs text-zinc-200 font-semibold">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 md:w-4 md:h-4 text-cyan-neon" />
              <span>100% Originais</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 md:w-4 md:h-4 text-purple-400" />
              <span>Entrega Expressa</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 md:w-4 md:h-4 text-cyan-neon" />
              <span>Na Entrega ou Pix</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
