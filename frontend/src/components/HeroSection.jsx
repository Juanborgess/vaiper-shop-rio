import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Zap, ShieldCheck, CreditCard } from 'lucide-react';
import api from '../services/api';
import useSearchStore from '../store/useSearchStore';

const HeroSection = () => {
  const navigate = useNavigate();
  const [activeIndex, setActiveIndex] = useState(0);
  const [heroPromos, setHeroPromos] = useState([]);
  const [localSearch, setLocalSearch] = useState('');
  const setSearchTerm = useSearchStore(state => state.setSearchTerm);
  const heroRef = useRef(null);

  // Fallback images in case the database fetch fails or has no active promos
  const fallbackImages = [
    '/images/banner_desktop_homen.jpg',
    '/images/banner_desktop_mulher.jpg'
  ];

  useEffect(() => {
    const fetchPromos = async () => {
      try {
        const { data } = await api.get('/promos?secao=hero');
        if (Array.isArray(data) && data.length > 0) {
          setHeroPromos(data);
        }
      } catch {
        // Fallback to static hero images
      }
    };
    fetchPromos();
  }, []);

  const desktopImages = heroPromos.length > 0 
    ? heroPromos.map(p => p.imagem_url || fallbackImages[0])
    : fallbackImages;

  const mobileImages = desktopImages; // using same logic for now, object-fit handles cropping

  // Alterna as imagens a cada 5 segundos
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
      const y = element.getBoundingClientRect().top + window.scrollY - 100;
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
      const y = element.getBoundingClientRect().top + window.scrollY - 100;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  return (
    <section id="hero" ref={heroRef} className="hero-section min-h-[100svh] md:min-h-screen w-full flex flex-col justify-end md:justify-between px-4 md:px-5 pt-28 pb-6 md:pt-24 md:pb-8 relative z-10">
      
      {/* FIXED Background layer for Parallax */}
      <div className="absolute md:fixed inset-0 md:inset-auto md:top-0 md:left-0 w-full h-full md:h-[100lvh] -z-10 bg-[#0A0A0A] overflow-hidden">
        
        {/* Desktop Images */}
        <div className="hidden md:block w-full h-full">
          {desktopImages.map((src, idx) => (
            <div 
              key={src}
              className="absolute inset-0 w-full h-full pointer-events-none"
              style={{
                opacity: activeIndex === idx ? 1 : 0,
                transition: 'opacity 1.5s ease-in-out',
                zIndex: activeIndex === idx ? 1 : 0
              }}
            >
              <img 
                src={src} 
                alt="Banner" 
                className="w-full h-full object-cover contrast-125 saturate-110"
                style={{
                  transform: activeIndex === idx ? 'scale(1)' : 'scale(1.05)',
                  transition: 'transform 8s ease-out'
                }}
              />
            </div>
          ))}
        </div>
        
        {/* Mobile Images */}
        <div className="block md:hidden w-full h-full">
          {mobileImages.map((src, idx) => (
            <div 
              key={src}
              className="absolute inset-0 w-full h-full pointer-events-none"
              style={{
                opacity: activeIndex === idx ? 1 : 0,
                transition: 'opacity 1.5s ease-in-out',
                zIndex: activeIndex === idx ? 1 : 0
              }}
            >
              <img 
                src={src} 
                alt="Banner" 
                className="w-full h-full object-cover object-[center_top] contrast-125 saturate-110"
                style={{
                  transform: activeIndex === idx ? 'scale(1)' : 'scale(1.05)',
                  transition: 'transform 8s ease-out'
                }}
              />
            </div>
          ))}
        </div>
        
        {/* Cinematic Dark Overlay - Escurecido para destaque do texto */}
        <div className="absolute inset-0 w-full h-full bg-black/30 z-[1]"></div>
        <div className="absolute inset-0 w-full h-full bg-linear-to-b from-black/80 via-black/60 to-[#0A0A0A] md:bg-linear-to-b md:from-black/80 md:via-black/50 md:to-[#0A0A0A] z-[2]"></div>
      </div>

      <div className="hero-content-layer flex flex-col flex-1 w-full justify-center md:justify-between z-20 relative">
        <div className="flex flex-col items-center justify-center text-center w-full max-w-lg md:max-w-6xl mx-auto md:mt-16">
          
          {/* Badge Superior */}
          <div className="inline-flex items-center gap-2 self-center px-3.5 py-1.5 md:px-5 md:py-2 rounded-full bg-black/40 border border-white/10 text-white text-[9px] md:text-sm font-bold tracking-[0.1em] md:tracking-[0.15em] uppercase mb-4 md:mb-5 backdrop-blur-md shadow-xl">
            <Zap className="w-3.5 h-3.5 md:w-4 md:h-4 text-cyan-neon shrink-0" fill="#00E5FF" />
            <span className="leading-tight">
              Delivery Express RJ
            </span>
          </div>

          {/* Título H2 */}
          <h2 className="text-[2.25rem] sm:text-5xl md:text-6xl lg:text-[4.5rem] font-black font-display text-white text-center leading-[1.2] md:leading-[1.05] tracking-tighter w-full drop-shadow-2xl mb-3 md:mb-6 uppercase">
            {heroPromos.length > 0 ? (
              <span dangerouslySetInnerHTML={{ __html: heroPromos[activeIndex]?.titulo?.replace(/\n/g, '<br/>') || '' }} />
            ) : (
              <>
                Entregas Expressas <br className="hidden md:block"/> 
                em até <span className="text-transparent bg-clip-text bg-linear-to-r from-cyan-neon to-purple-electric">1 Hora</span> no Rio!
              </>
            )}
          </h2>

          {/* Subtítulo */}
          <p className="text-xs md:text-xl text-zinc-300 md:text-gray-200 text-center font-medium leading-relaxed max-w-[280px] sm:max-w-md md:max-w-3xl mx-auto mb-6 md:mb-10 drop-shadow-md">
            {heroPromos.length > 0 
              ? heroPromos[activeIndex]?.descricao 
              : 'Não arrisque. Compre os melhores pods e descartáveis 100% originais sem sair de casa.'}
          </p>

          {/* CTA Principal */}
          <button onClick={handleScrollToCatalog} className="group relative overflow-hidden inline-flex justify-center items-center p-[2px] rounded-full active:scale-95 transition-all w-full md:w-auto">
            <span className="absolute inset-0 rounded-full bg-linear-to-r from-cyan-neon to-purple-electric transition-opacity duration-300 group-hover:opacity-0"></span>
            <span className="flex items-center justify-center w-full h-full bg-linear-to-r from-cyan-neon to-purple-electric group-hover:bg-[#0A0A0A] text-black group-hover:text-white font-black font-display text-xs md:text-lg uppercase tracking-[0.2em] py-3.5 md:py-5 px-8 md:px-12 rounded-full relative z-10 transition-colors duration-300 gap-2">
              Ver Catálogo Completo
            </span>
          </button>

          {/* Pagination Indicator / Traço Sutil */}
          <div className="flex gap-2 mt-8 md:mt-12 justify-center w-full">
            {desktopImages.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Banner ${idx + 1}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-[3px] md:h-1 rounded-full transition-all duration-700 ease-in-out cursor-pointer ${activeIndex === idx ? 'w-8 md:w-12 bg-cyan-neon shadow-[0_0_10px_rgba(0,229,255,0.5)]' : 'w-3 md:w-4 bg-white/20 hover:bg-white/40'}`}
              />
            ))}
          </div>
        </div>

        {/* Barra de Pesquisa e Selos (Transição para Catálogo) */}
        <div className="w-full max-w-lg md:max-w-4xl mx-auto mt-10 md:mt-auto relative z-30">
          
          <div className="w-full relative group mb-4 md:mb-6 shadow-2xl">
            <div className="absolute inset-y-0 left-0 pl-5 md:pl-6 flex items-center pointer-events-none">
              <Search className="h-4 w-4 md:h-6 md:w-6 text-gray-400 group-focus-within:text-cyan-neon transition-colors" />
            </div>
            <input 
              type="text" 
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch();
              }}
              className="w-full bg-[#121212] border border-white/10 rounded-full py-4 pl-12 pr-[100px] md:py-5 md:pl-16 md:pr-36 text-sm md:text-lg text-white placeholder-zinc-500 font-body outline-none focus:border-cyan-neon focus:ring-1 focus:ring-cyan-neon transition-all"
              placeholder="Qual marca você procura?"
            />
            <button onClick={handleSearch} className="absolute top-1/2 -translate-y-1/2 right-2 flex items-center justify-center text-black bg-cyan-neon font-bold font-display uppercase tracking-widest text-[11px] md:text-sm px-4 md:px-8 h-10 md:h-[calc(100%-12px)] rounded-full hover:bg-white transition-colors">
              Buscar
            </button>
          </div>

          <div className="w-full flex justify-center flex-wrap gap-4 md:gap-8 mt-6 md:mt-6 text-center text-[10px] md:text-sm text-zinc-400 font-medium md:font-normal">
            <div className="flex flex-row items-center justify-center gap-1.5 md:gap-2">
              <ShieldCheck className="w-3.5 h-3.5 md:w-5 md:h-5 text-cyan-neon" />
              <span>100% Originais</span>
            </div>
            <div className="flex flex-row items-center justify-center gap-1.5 md:gap-2">
              <Zap className="w-3.5 h-3.5 md:w-5 md:h-5 text-purple-electric" />
              <span>Entrega Expressa</span>
            </div>
            <div className="flex flex-row items-center justify-center gap-1.5 md:gap-2">
              <CreditCard className="w-3.5 h-3.5 md:w-5 md:h-5 text-cyan-neon" />
              <span>Na Entrega ou Pix</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
