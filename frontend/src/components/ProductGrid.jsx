import { useState, useMemo, useEffect, useRef } from 'react';
import { LayoutGrid, Search, X, Sparkles } from 'lucide-react';
import ProductCard from './ProductCard';
import useSearchStore from '../store/useSearchStore';
import useCatalogStore from '../store/useCatalogStore';

const findMatchingRule = (product, rules) => {
  if (!Array.isArray(rules) || rules.length === 0) return null;
  for (const r of rules) {
    const prodList = Array.isArray(r.produtos_ids) ? r.produtos_ids.map(String) : [];
    if (prodList.length > 0) {
      if (prodList.includes(String(product.id))) return r;
      continue;
    }
    if (r.categoria_id) {
      if (String(product.categoria_id || '') === String(r.categoria_id)) return r;
      continue;
    }
    return r;
  }
  return null;
};

const ProductGrid = () => {
  const [activeCategory, setActiveCategory] = useState('');
  const [isCategorySheetOpen, setIsCategorySheetOpen] = useState(false);
  const productsData = useCatalogStore((state) => state.products);
  const categoriesData = useCatalogStore((state) => state.categories);
  const activeRules = useCatalogStore((state) => state.rules);
  const loading = useCatalogStore((state) => state.catalogLoading);
  const fetchCatalog = useCatalogStore((state) => state.fetchCatalog);
  const searchTerm = useSearchStore((state) => state.searchTerm);
  const setSearchTerm = useSearchStore((state) => state.setSearchTerm);
  const clearSearch = useSearchStore((state) => state.clearSearch);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const { categories, groupedProducts } = useMemo(() => {
    const groups = {};

    const filteredProducts = productsData.filter((p) => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return (
        p.nome.toLowerCase().includes(term) ||
        (p.categoria && p.categoria.toLowerCase().includes(term))
      );
    });

    filteredProducts.forEach((p) => {
      const cat = p.categoria || 'Sem Categoria';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(p);
    });

    const activeCats = Object.keys(groups);
    const sortedCats = activeCats.sort((a, b) => {
      const catA = categoriesData.find((c) => c.nome === a);
      const catB = categoriesData.find((c) => c.nome === b);
      const orderA = catA && catA.ordem !== undefined ? catA.ordem : 999;
      const orderB = catB && catB.ordem !== undefined ? catB.ordem : 999;
      return orderA - orderB;
    });

    sortedCats.forEach((cat) => {
      groups[cat].sort((a, b) => {
        const orderA = a.ordem !== undefined ? a.ordem : 999;
        const orderB = b.ordem !== undefined ? b.ordem : 999;
        if (orderA !== orderB) return orderA - orderB;
        return a.nome.localeCompare(b.nome);
      });
    });

    return {
      categories: sortedCats,
      groupedProducts: groups,
    };
  }, [productsData, categoriesData, searchTerm]);

  const displayedCategory = categories.includes(activeCategory)
    ? activeCategory
    : (categories[0] || '');

  // Scroll Spy para destacar a categoria atual na barra horizontal
  useEffect(() => {
    if (categories.length === 0) return undefined;
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 185;
      let currentActive = categories[0];

      for (const category of categories) {
        const element = document.getElementById(`category-${category}`);
        if (element) {
          const elementY = element.getBoundingClientRect().top + window.scrollY;
          if (elementY <= scrollPosition) {
            currentActive = category;
          }
        }
      }
      setActiveCategory(currentActive);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [categories]);

  const navRef = useRef(null);
  useEffect(() => {
    if (navRef.current && displayedCategory) {
      const activeBtn = navRef.current.querySelector(
        `button[data-category="${displayedCategory.replace(/"/g, '\\"')}"]`
      );
      if (activeBtn) {
        const container = navRef.current;
        const scrollLeft =
          activeBtn.offsetLeft - container.offsetWidth / 2 + activeBtn.offsetWidth / 2;
        container.scrollTo({ left: scrollLeft, behavior: 'smooth' });
      }
    }
  }, [displayedCategory]);

  const handleScrollTo = (category) => {
    setActiveCategory(category);
    setIsCategorySheetOpen(false);
    const el = document.getElementById(`category-${category}`);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 148;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  return (
    <section
      id="catalogo"
      className="w-full bg-[var(--store-bg)] relative z-20 pb-16 transition-colors duration-200"
    >
      {/* Barra fixa de Categorias em Pílulas + Índice Rápido */}
      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] md:top-[calc(5rem+env(safe-area-inset-top))] z-40 bg-[var(--store-surface)] md:bg-[var(--store-surface)]/95 md:backdrop-blur-md border-b border-[var(--store-border)] py-3 w-full shadow-sm transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-10 flex items-center gap-2.5">
          {categories.length > 0 && (
            <button
              type="button"
              onClick={() => setIsCategorySheetOpen((prev) => !prev)}
              aria-expanded={isCategorySheetOpen}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-full bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] text-[var(--store-text)] hover:border-[var(--store-accent-border)] text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors"
            >
              <LayoutGrid size={14} className="text-[var(--store-accent)]" />
              <span className="hidden sm:inline">Categorias</span>
              <span className="sm:hidden">Menu</span>
            </button>
          )}

          <div
            ref={navRef}
            className="flex flex-row overflow-x-auto hide-scrollbar gap-2 w-full scroll-smooth py-0.5"
          >
            {categories.map((cat) => {
              const isActive = displayedCategory === cat;
              const count = groupedProducts[cat]?.length || 0;
              return (
                <button
                  key={cat}
                  type="button"
                  data-category={cat}
                  onClick={() => handleScrollTo(cat)}
                  className={`shrink-0 whitespace-nowrap min-h-[38px] px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold font-display uppercase tracking-wide transition-all duration-200 inline-flex items-center gap-1.5 cursor-pointer border ${
                    isActive
                      ? 'bg-[var(--store-accent)] text-[var(--store-accent-fg)] border-[var(--store-accent)] shadow-[var(--store-pill-active-shadow)]'
                      : 'bg-[var(--store-bg-alt)] text-[var(--store-text-secondary)] border-[var(--store-border)] hover:text-[var(--store-text)] hover:border-[var(--store-accent-border)]'
                  }`}
                >
                  <span>{cat}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono tabular-nums ${
                      isActive ? 'bg-black/15' : 'bg-[var(--store-surface)] text-[var(--store-text-muted)]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grade rápida de todas as categorias (Bottom/Dropdown Sheet) */}
        {isCategorySheetOpen && categories.length > 0 && (
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-10 pt-3 pb-1 animate-in fade-in duration-150">
            <div className="bg-[var(--store-surface)] border border-[var(--store-border-strong)] rounded-2xl p-3 sm:p-4 shadow-2xl max-h-[55vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-[var(--store-border)]">
                <span className="text-xs font-black uppercase tracking-wider text-[var(--store-text)] flex items-center gap-1.5">
                  <Sparkles size={13} className="text-[var(--store-accent)]" /> Ir direto para a categoria
                </span>
                <button
                  type="button"
                  onClick={() => setIsCategorySheetOpen(false)}
                  className="p-1 text-[var(--store-text-muted)] hover:text-[var(--store-text)]"
                  aria-label="Fechar categorias"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {categories.map((cat) => {
                  const isActive = displayedCategory === cat;
                  return (
                    <button
                      key={`sheet-${cat}`}
                      type="button"
                      onClick={() => handleScrollTo(cat)}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs font-bold uppercase tracking-wide border transition-colors ${
                        isActive
                          ? 'bg-[var(--store-accent-soft)] border-[var(--store-accent)] text-[var(--store-accent)]'
                          : 'bg-[var(--store-bg-alt)] border-[var(--store-border)] text-[var(--store-text)] hover:border-[var(--store-accent-border)]'
                      }`}
                    >
                      <span className="line-clamp-2 leading-tight text-left">{cat}</span>
                      <span className="text-[10px] font-mono text-[var(--store-text-muted)] shrink-0">
                        {groupedProducts[cat]?.length || 0}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-10 mt-6 md:mt-10">
        {/* Header do Catálogo + Busca sempre acessível */}
        <div
          id="catalogo-busca"
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8"
        >
          <div>
            <h2 className="text-2xl sm:text-3xl md:text-4xl text-[var(--store-text)] font-black font-display uppercase tracking-tight">
              Catálogo Completo
            </h2>
            <p className="text-[var(--store-text-secondary)] text-xs sm:text-sm md:text-base mt-1 font-medium">
              Toque em qualquer item para escolher sabores e adicionar à sacola.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--store-text-muted)] pointer-events-none"
            />
            <input
              id="catalogo-busca-input"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar pod, marca ou sabor..."
              className="w-full bg-[var(--store-surface)] border border-[var(--store-border-strong)] rounded-xl pl-10 pr-9 py-2.5 text-sm text-[var(--store-text)] placeholder:text-[var(--store-text-muted)] focus:outline-none focus:border-[var(--store-accent)] shadow-xs"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--store-text-muted)] hover:text-red-500"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col gap-12">
            {[1, 2].map((i) => (
              <div key={`skeleton-cat-${i}`}>
                <div className="w-40 h-7 bg-[var(--store-surface)] rounded-lg animate-pulse mb-5" />
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {[1, 2, 3, 4].map((j) => (
                    <div
                      key={`skeleton-card-${i}-${j}`}
                      className="aspect-[3/4] bg-[var(--store-surface)] border border-[var(--store-border)] rounded-2xl animate-pulse"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-[var(--store-surface)] border border-[var(--store-border)] rounded-3xl shadow-[var(--store-shadow)]">
            <Search size={48} className="text-[var(--store-accent)] mb-4 opacity-80" />
            <h3 className="text-xl md:text-2xl font-display font-black text-[var(--store-text)] mb-2 uppercase">
              Nenhum Produto Encontrado
            </h3>
            <p className="text-sm text-[var(--store-text-secondary)] max-w-md mx-auto mb-6">
              Não encontramos nada para <strong className="text-[var(--store-accent)]">&ldquo;{searchTerm}&rdquo;</strong>.
            </p>
            <button
              type="button"
              onClick={clearSearch}
              className="bg-[var(--store-accent)] text-[var(--store-accent-fg)] font-bold uppercase tracking-wider text-xs sm:text-sm px-6 py-3 rounded-full hover:opacity-90 transition-opacity cursor-pointer"
            >
              Ver Catálogo Completo
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-10 md:gap-14">
            {categories.map((category, catIdx) => (
              <div
                key={category}
                id={`category-${category}`}
                className={`scroll-mt-36 ${catIdx > 0 ? 'category-section' : ''}`}
              >
                <div className="flex items-center gap-3 mb-4 sm:mb-6">
                  <h3 className="text-lg sm:text-2xl md:text-3xl text-[var(--store-text)] font-black font-display uppercase tracking-tight">
                    {category}
                  </h3>
                  <span className="text-[11px] font-bold font-mono px-2 py-0.5 rounded-full bg-[var(--store-bg-alt)] border border-[var(--store-border)] text-[var(--store-text-muted)] shrink-0">
                    {groupedProducts[category].length}
                  </span>
                  <div className="h-[2px] flex-1 bg-linear-to-r from-[var(--store-accent-border)] to-transparent rounded-full" />
                </div>

                {/* 2 colunas no celular para escaneamento rápido, 3 no tablet, 4 no desktop */}
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                  {groupedProducts[category].map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      promoRule={findMatchingRule(product, activeRules)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default ProductGrid;
