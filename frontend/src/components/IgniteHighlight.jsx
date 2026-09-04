import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import supabase from '../supabaseClient';

const IgniteHighlight = () => {
  const sectionRef = useRef(null);
  const carouselRef = useRef(null);
  const [highlightPromo, setHighlightPromo] = useState(null);
  const [linkedProducts, setLinkedProducts] = useState([]);
  const [cardProduct, setCardProduct] = useState(null);
  const [loading, setLoading] = useState(true);

  const scrollLeft = () => {
    if (carouselRef.current) {
      carouselRef.current.scrollBy({ left: -320, behavior: 'smooth' });
    }
  };

  const scrollRight = () => {
    if (carouselRef.current) {
      carouselRef.current.scrollBy({ left: 320, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const fetchPromo = async () => {
      const { data, error } = await supabase
        .from('promocoes')
        .select('*')
        .eq('secao', 'highlight')
        .eq('ativo', true)
        .limit(1)
        .single();
        
      if (data) {
        setHighlightPromo(data);

        // Fetch card product if exists
        if (data.card_tipo === 'product' && data.card_produto_id) {
          const { data: cProd } = await supabase
            .from('produtos')
            .select('*')
            .eq('id', data.card_produto_id)
            .single();
          if (cProd) setCardProduct(cProd);
        }

        if (data.produtos_ids && data.produtos_ids.length > 0) {
          const { data: prodData } = await supabase
            .from('produtos')
            .select('*')
            .in('id', data.produtos_ids);
          
          if (prodData) {
            setLinkedProducts(prodData);
          }
        }
      }
      setLoading(false);
    };
    fetchPromo();
  }, []);


  // Split title if it contains '\n' to apply the gradient style to the second part
  const renderTitle = () => {
    if (!highlightPromo || !highlightPromo.titulo) {
      return (
        <>
          Seleção<br/>
          <span className="text-transparent bg-clip-text bg-linear-to-r from-cyan-neon to-purple-electric">Especial</span>
        </>
      );
    }
    
    const parts = highlightPromo.titulo.split('\\n');
    if (parts.length > 1) {
      return (
        <>
          {parts[0]}<br/>
          <span className="text-transparent bg-clip-text bg-linear-to-r from-cyan-neon to-purple-electric">{parts[1]}</span>
        </>
      );
    }
    
    return highlightPromo.titulo;
  };

  const handleScrollToCatalog = () => {
    const element = document.getElementById('catalogo');
    if (element) {
      const y = element.getBoundingClientRect().top + window.scrollY - 100;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  if (loading || !highlightPromo) return null;

  return (
    <section ref={sectionRef} className="w-full py-24 md:py-32 px-4 md:px-12 bg-[#0A0A0A] flex flex-col-reverse md:flex-row items-center justify-center gap-12 md:gap-24 relative z-20 overflow-hidden border-t border-white/5">
      
      {/* Background Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-cyan-neon/10 rounded-full blur-[150px] pointer-events-none"></div>

      {/* Horizontal Carousel Cards */}
      <div className="w-full md:w-1/2 flex flex-col highlight-content overflow-hidden mt-10 md:mt-0 relative group">
        
        {/* Navigation Arrows (Desktop) */}
        <button onClick={scrollLeft} className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/80 border border-white/20 items-center justify-center text-white hover:bg-cyan-neon hover:text-black hover:border-cyan-neon transition-all opacity-0 group-hover:opacity-100 shadow-xl">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button onClick={scrollRight} className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/80 border border-white/20 items-center justify-center text-white hover:bg-cyan-neon hover:text-black hover:border-cyan-neon transition-all opacity-0 group-hover:opacity-100 shadow-xl">
          <ChevronRight className="w-5 h-5" />
        </button>

        <div ref={carouselRef} className="flex flex-row overflow-x-auto hide-scrollbar snap-x snap-mandatory gap-4 pb-4 w-full px-2">
          
          {/* Card 1 - Dynamic from Promo or Fallback */}
          {highlightPromo?.card_tipo === 'product' && cardProduct ? (
            <div className="shrink-0 snap-center w-[260px] md:w-[300px] aspect-[4/5] relative rounded-2xl bg-[#1E1E1E] border border-cyan-neon p-4 md:p-6 shadow-[0_0_20px_rgba(0,229,255,0.2)] flex flex-col justify-between overflow-hidden cursor-pointer" onClick={() => window.location.href = `/produto/${cardProduct.id}`}>
              <img src={cardProduct.imagem_url || "/images/LANÇAMENTO_COMBO_IGNITE_V-155.png"} alt={cardProduct.nome} className="absolute inset-0 w-full h-full object-contain p-4 z-0" loading="lazy" decoding="async" />
              <div className="relative z-10 flex justify-between items-start">
                <span className="bg-cyan-neon text-black text-[10px] font-bold px-3 py-1 rounded-full uppercase shadow-[0_0_10px_rgba(0,229,255,0.5)]">Estrela</span>
              </div>
              <div className="relative z-10 bg-black/80 p-3 md:p-4 rounded-xl border border-white/10 shadow-lg mt-auto">
                <div className="text-white font-display font-bold text-sm md:text-lg line-clamp-2 md:truncate leading-tight">{cardProduct.nome}</div>
                <div className="text-cyan-neon font-mono text-[10px] md:text-sm mt-1">Veja Mais</div>
              </div>
            </div>
          ) : (
            <div className="shrink-0 snap-center w-[260px] md:w-[300px] aspect-[4/5] relative rounded-2xl bg-[#1E1E1E] border border-cyan-neon p-4 md:p-6 shadow-[0_0_20px_rgba(0,229,255,0.2)] flex flex-col justify-between overflow-hidden">
              <img src={highlightPromo?.imagem_url || "/images/LANÇAMENTO_COMBO_IGNITE_V-155.png"} alt="Destaque" className="absolute inset-0 w-full h-full object-contain p-4 z-0" loading="lazy" decoding="async" />
              <div className="relative z-10 flex justify-between items-start">
                <span className="bg-cyan-neon text-black text-[10px] font-bold px-3 py-1 rounded-full uppercase shadow-[0_0_10px_rgba(0,229,255,0.5)]">Destaque</span>
              </div>
              <div className="relative z-10 bg-black/80 p-3 md:p-4 rounded-xl border border-white/10 shadow-lg mt-auto">
                <div className="text-white font-display font-bold text-sm md:text-lg line-clamp-2 md:truncate leading-tight">{highlightPromo?.card_titulo || 'PRODUTO DESTAQUE'}</div>
                <div className="text-cyan-neon font-mono text-[10px] md:text-sm mt-1">{highlightPromo?.card_subtitulo || 'Veja Mais'}</div>
              </div>
            </div>
          )}

          {/* Linked Products */}
          {linkedProducts.map((prod) => (
            <div key={prod.id} className="shrink-0 snap-center w-[260px] md:w-[300px] aspect-[4/5] relative rounded-2xl bg-[#1E1E1E] border border-white/10 p-4 md:p-6 shadow-2xl flex flex-col justify-between overflow-hidden group/card cursor-pointer" onClick={() => window.location.href = `/produto/${prod.id}`}>
              <img src={prod.imagem_url || "/images/LANÇAMENTO_COMBO_IGNITE_V-155.png"} alt={prod.nome} className="absolute inset-0 w-full h-full object-contain p-4 z-0 transition-transform duration-500 group-hover/card:scale-110" loading="lazy" decoding="async" />
              <div className="relative z-10 flex justify-between items-start">
                <span className="bg-white/10 text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase">{prod.badge || prod.categoria || 'Produto'}</span>
              </div>
              <div className="relative z-10 bg-black/60 p-3 md:p-4 rounded-xl border border-white/5 mt-auto transition-colors group-hover/card:border-cyan-neon/50">
                <div className="text-white font-display font-bold text-sm md:text-base line-clamp-2 md:truncate leading-tight">{prod.nome}</div>
                {prod.puffs && (
                  <div className="text-purple-electric font-mono text-xs mt-1">{prod.puffs} Puffs</div>
                )}
              </div>
            </div>
          ))}

        </div>
      </div>

      {/* Text Content */}
      <div className="w-full md:w-1/2 flex flex-col items-center md:items-start text-center md:text-left highlight-content relative z-10">
        <h2 className="text-5xl md:text-7xl font-black font-display tracking-tighter text-white mb-4 leading-none uppercase">
          {renderTitle()}
        </h2>
        <p className="text-zinc-300 text-base md:text-lg leading-relaxed font-medium max-w-md mb-8 border-l-2 border-cyan-neon pl-4">
          {highlightPromo?.descricao || 'As melhores marcas e lançamentos reunidos em um só lugar. Descubra os produtos que estão em alta na loja.'}
        </p>
        
        {/* Animated Marquee / Infinite Loop Text */}
        <div className="w-full max-w-sm overflow-hidden relative py-4 border-y border-white/10 mb-8">
          <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-[#0A0A0A] to-transparent z-10"></div>
          <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#0A0A0A] to-transparent z-10"></div>
          <div className="flex w-[200%] animate-[marquee_15s_linear_infinite]">
            <div className="flex justify-around w-1/2 text-neutral-500 font-display font-bold uppercase tracking-widest text-xs">
              <span>Original 100%</span>
              <span className="text-purple-electric">•</span>
              <span>Lançamentos</span>
              <span className="text-cyan-neon">•</span>
            </div>
            <div className="flex justify-around w-1/2 text-neutral-500 font-display font-bold uppercase tracking-widest text-xs">
              <span>Original 100%</span>
              <span className="text-purple-electric">•</span>
              <span>Lançamentos</span>
              <span className="text-cyan-neon">•</span>
            </div>
          </div>
          <style>
            {`
              @keyframes marquee {
                0% { transform: translateX(0); }
                100% { transform: translateX(-50%); }
              }
            `}
          </style>
        </div>

        <button onClick={handleScrollToCatalog} className="group relative overflow-hidden inline-flex justify-center items-center py-[2px] px-[2px] rounded-full active:scale-95 transition-all cursor-pointer">
          <span className="absolute inset-0 rounded-full bg-linear-to-r from-cyan-neon to-purple-electric transition-opacity duration-300"></span>
          <span className="flex items-center justify-center w-full h-full bg-[#0A0A0A] text-white group-hover:text-cyan-neon font-bold font-display text-xs md:text-sm uppercase tracking-widest py-3 px-8 rounded-full relative z-10 transition-colors duration-300 gap-2">
            Ver Produtos
            <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </span>
        </button>
      </div>
    </section>
  );
};

export default IgniteHighlight;
