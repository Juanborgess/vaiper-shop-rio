import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import useCatalogStore from '../store/useCatalogStore';

const IgniteHighlight = () => {
  const navigate = useNavigate();
  const sectionRef = useRef(null);
  const carouselRef = useRef(null);
  const highlightData = useCatalogStore((state) => state.highlightData);
  const loading = useCatalogStore((state) => state.highlightLoading);
  const fetchHighlight = useCatalogStore((state) => state.fetchHighlight);

  const highlightPromo = highlightData?.promo || null;
  const cardProduct = highlightData?.card_product || null;
  const linkedProducts = Array.isArray(highlightData?.linked_products)
    ? highlightData.linked_products
    : [];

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
    fetchHighlight();
  }, [fetchHighlight]);

  const renderTitle = () => {
    if (!highlightPromo || !highlightPromo.titulo) {
      return (
        <>
          Seleção
          <br />
          <span className="text-transparent bg-clip-text bg-linear-to-r from-[var(--store-accent)] to-[var(--store-purple)]">
            Especial
          </span>
        </>
      );
    }

    const parts = highlightPromo.titulo.split('\\n');
    if (parts.length > 1) {
      return (
        <>
          {parts[0]}
          <br />
          <span className="text-transparent bg-clip-text bg-linear-to-r from-[var(--store-accent)] to-[var(--store-purple)]">
            {parts[1]}
          </span>
        </>
      );
    }

    return highlightPromo.titulo;
  };

  const handleScrollToCatalog = () => {
    const element = document.getElementById('catalogo');
    if (element) {
      const y = element.getBoundingClientRect().top + window.scrollY - 90;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  if (loading || !highlightPromo) return null;

  return (
    <section
      ref={sectionRef}
      className="w-full py-12 md:py-20 px-4 md:px-12 bg-[var(--store-bg)] flex flex-col-reverse md:flex-row items-center justify-center gap-8 md:gap-16 relative z-20 overflow-hidden border-t border-[var(--store-border)] transition-colors duration-200"
    >
      {/* Horizontal Carousel Cards */}
      <div className="w-full md:w-1/2 flex flex-col highlight-content overflow-hidden relative group">
        <button
          type="button"
          onClick={scrollLeft}
          aria-label="Anterior"
          className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-[var(--store-surface)] border border-[var(--store-border-strong)] items-center justify-center text-[var(--store-text)] hover:bg-[var(--store-accent)] hover:text-[var(--store-accent-fg)] transition-all opacity-0 group-hover:opacity-100 shadow-lg"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={scrollRight}
          aria-label="Próximo"
          className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-[var(--store-surface)] border border-[var(--store-border-strong)] items-center justify-center text-[var(--store-text)] hover:bg-[var(--store-accent)] hover:text-[var(--store-accent-fg)] transition-all opacity-0 group-hover:opacity-100 shadow-lg"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <div
          ref={carouselRef}
          className="flex flex-row overflow-x-auto hide-scrollbar snap-x snap-mandatory gap-4 pb-2 w-full px-1"
        >
          {/* Card 1 */}
          {highlightPromo?.card_tipo === 'product' && cardProduct ? (
            <div
              className="shrink-0 snap-center w-[220px] sm:w-[250px] md:w-[280px] aspect-[4/5] relative rounded-2xl bg-[var(--store-surface)] border-2 border-[var(--store-accent)] p-3.5 md:p-4 shadow-[var(--store-shadow)] flex flex-col justify-between overflow-hidden cursor-pointer"
              onClick={() => (cardProduct.ativo ? navigate(`/produto/${cardProduct.id}`) : handleScrollToCatalog())}
            >
              <img
                src={cardProduct.imagem_url || '/images/LANÇAMENTO_COMBO_IGNITE_V-155.png'}
                alt={cardProduct.nome}
                className="w-full h-3/5 object-contain mx-auto my-auto z-0"
                loading="lazy"
                decoding="async"
              />
              <div className="absolute top-3 left-3 z-10">
                <span className="bg-[var(--store-accent)] text-[var(--store-accent-fg)] text-[10px] font-black px-2.5 py-1 rounded-full uppercase shadow-sm">
                  Estrela
                </span>
              </div>
              <div className="relative z-10 bg-[var(--store-bg-alt)] p-3 rounded-xl border border-[var(--store-border)] mt-auto">
                <div className="text-[var(--store-text)] font-display font-bold text-xs sm:text-sm line-clamp-2 leading-tight">
                  {cardProduct.nome}
                </div>
                <div className="text-[var(--store-accent)] font-bold text-[11px] mt-1">Ver produto ↗</div>
              </div>
            </div>
          ) : (
            <div className="shrink-0 snap-center w-[220px] sm:w-[250px] md:w-[280px] aspect-[4/5] relative rounded-2xl bg-[var(--store-surface)] border-2 border-[var(--store-accent)] p-3.5 md:p-4 shadow-[var(--store-shadow)] flex flex-col justify-between overflow-hidden">
              <img
                src={highlightPromo?.imagem_url || '/images/LANÇAMENTO_COMBO_IGNITE_V-155.png'}
                alt="Destaque"
                className="w-full h-3/5 object-contain mx-auto my-auto z-0"
                loading="lazy"
                decoding="async"
              />
              <div className="absolute top-3 left-3 z-10">
                <span className="bg-[var(--store-accent)] text-[var(--store-accent-fg)] text-[10px] font-black px-2.5 py-1 rounded-full uppercase shadow-sm">
                  Destaque
                </span>
              </div>
              <div className="relative z-10 bg-[var(--store-bg-alt)] p-3 rounded-xl border border-[var(--store-border)] mt-auto">
                <div className="text-[var(--store-text)] font-display font-bold text-xs sm:text-sm line-clamp-2 leading-tight">
                  {highlightPromo?.card_titulo || 'PRODUTO DESTAQUE'}
                </div>
                <div className="text-[var(--store-accent)] font-bold text-[11px] mt-1">
                  {highlightPromo?.card_subtitulo || 'Veja Mais'}
                </div>
              </div>
            </div>
          )}

          {/* Linked Products */}
          {linkedProducts.map((prod) => (
            <div
              key={prod.id}
              className="shrink-0 snap-center w-[220px] sm:w-[250px] md:w-[280px] aspect-[4/5] relative rounded-2xl bg-[var(--store-surface)] border border-[var(--store-border)] hover:border-[var(--store-accent-border)] p-3.5 md:p-4 shadow-[var(--store-shadow)] flex flex-col justify-between overflow-hidden group/card cursor-pointer transition-colors"
              onClick={() => navigate(`/produto/${prod.id}`)}
            >
              <img
                src={prod.imagem_url || '/images/LANÇAMENTO_COMBO_IGNITE_V-155.png'}
                alt={prod.nome}
                className="w-full h-3/5 object-contain mx-auto my-auto z-0 transition-transform duration-500 group-hover/card:scale-105"
                loading="lazy"
                decoding="async"
              />
              <div className="absolute top-3 left-3 z-10">
                <span className="bg-[var(--store-purple-soft)] text-[var(--store-purple)] border border-[var(--store-purple-border)] text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase">
                  {prod.badge || prod.categoria || 'Produto'}
                </span>
              </div>
              <div className="relative z-10 bg-[var(--store-bg-alt)] p-3 rounded-xl border border-[var(--store-border)] mt-auto">
                <div className="text-[var(--store-text)] font-display font-bold text-xs sm:text-sm line-clamp-2 leading-tight">
                  {prod.nome}
                </div>
                {prod.puffs && (
                  <div className="text-[var(--store-purple)] font-bold text-[11px] mt-1">
                    {prod.puffs} Puffs
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Text Content */}
      <div className="w-full md:w-1/2 flex flex-col items-center md:items-start text-center md:text-left highlight-content relative z-10">
        <h2 className="text-3xl sm:text-5xl md:text-6xl font-black font-display tracking-tighter text-[var(--store-text)] mb-3 md:mb-4 leading-none uppercase">
          {renderTitle()}
        </h2>
        <p className="text-[var(--store-text-secondary)] text-sm md:text-base leading-relaxed font-medium max-w-md mb-6 border-l-2 border-[var(--store-accent)] pl-4 text-left">
          {highlightPromo?.descricao ||
            'As melhores marcas e lançamentos reunidos em um só lugar. Descubra os produtos que estão em alta na loja.'}
        </p>

        <button
          type="button"
          onClick={handleScrollToCatalog}
          className="inline-flex justify-center items-center rounded-full bg-[var(--store-accent)] text-[var(--store-accent-fg)] font-bold font-display text-xs md:text-sm uppercase tracking-widest py-3 px-8 hover:opacity-90 active:scale-95 transition-all gap-2 shadow-md cursor-pointer"
        >
          Ver Produtos
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
          </svg>
        </button>
      </div>
    </section>
  );
};

export default IgniteHighlight;
