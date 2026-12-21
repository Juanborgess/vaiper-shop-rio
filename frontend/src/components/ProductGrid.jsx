import { useState, useMemo, useEffect, useRef } from 'react';
import ProductCard from './ProductCard';
import api from '../services/api';
import useSearchStore from '../store/useSearchStore';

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
  const [productsData, setProductsData] = useState([]);
  const [categoriesData, setCategoriesData] = useState([]);
  const [activeRules, setActiveRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const categoryRefs = useRef({});
  const searchTerm = useSearchStore(state => state.searchTerm);
  const clearSearch = useSearchStore(state => state.clearSearch);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [prodRes, catRes, rulesRes] = await Promise.all([
          api.get('/products'),
          api.get('/categories').catch(() => ({ data: [] })),
          api.get('/promos/rules-active').catch(() => ({ data: [] }))
        ]);
        
        const mappedProducts = prodRes.data.map(p => ({
          ...p,
          valor: p.valor_promocional ? Number(p.valor_promocional) : Number(p.valor),
          valorOriginal: Number(p.valor),
          imagem: p.imagem_url,
          desconto: p.badge,
          badge: p.badge
        }));
        
        setProductsData(mappedProducts);
        setCategoriesData(catRes.data || []);
        setActiveRules(Array.isArray(rulesRes.data) ? rulesRes.data : []);
      } catch (error) {
        console.error("Erro ao buscar dados:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // Obter categorias e agrupar produtos
  const { categories, groupedProducts } = useMemo(() => {
    const groups = {};
    
    const filteredProducts = productsData.filter(p => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return p.nome.toLowerCase().includes(term) || (p.categoria && p.categoria.toLowerCase().includes(term));
    });

    filteredProducts.forEach(p => {
      const cat = p.categoria || 'Sem Categoria';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(p);
    });
    
    const activeCats = Object.keys(groups);
    
    // Sort categories based on the DB order from categoriesData
    const sortedCats = activeCats.sort((a, b) => {
      const catA = categoriesData.find(c => c.nome === a);
      const catB = categoriesData.find(c => c.nome === b);
      const orderA = catA && catA.ordem !== undefined ? catA.ordem : 999;
      const orderB = catB && catB.ordem !== undefined ? catB.ordem : 999;
      return orderA - orderB;
    });

    // Sort products inside groups based on the DB 'ordem' (already mostly sorted by API, but to be sure)
    sortedCats.forEach(cat => {
      groups[cat].sort((a, b) => {
        const orderA = a.ordem !== undefined ? a.ordem : 999;
        const orderB = b.ordem !== undefined ? b.ordem : 999;
        if (orderA !== orderB) return orderA - orderB;
        return a.nome.localeCompare(b.nome);
      });
    });

    return { 
      categories: sortedCats, 
      groupedProducts: groups 
    };
  }, [productsData, categoriesData, searchTerm]);

  // Inicializar activeCategory
  useEffect(() => {
    if (categories.length > 0 && !activeCategory) {
      setActiveCategory(categories[0]);
    }
  }, [categories, activeCategory]);

  // Scroll Spy para atualizar a aba ativa
  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 200; // Offset for the sticky header
      
      let currentActive = categories.length > 0 ? categories[0] : '';
      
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

    window.addEventListener('scroll', handleScroll);
    // Chama uma vez na montagem para garantir a aba certa no carregamento
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [categories]);

  // Scroll horizontal automático para manter a aba visível no menu
  const navRef = useRef(null);
  useEffect(() => {
    if (navRef.current && activeCategory) {
      const activeBtn = navRef.current.querySelector(`button[data-category="${activeCategory.replace(/"/g, '\\"')}"]`);
      if (activeBtn) {
        const container = navRef.current;
        const scrollLeft = activeBtn.offsetLeft - (container.offsetWidth / 2) + (activeBtn.offsetWidth / 2);
        container.scrollTo({ left: scrollLeft, behavior: 'smooth' });
      }
    }
  }, [activeCategory]);

  const handleScrollTo = (category) => {
    setActiveCategory(category);
    const el = document.getElementById(`category-${category}`);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 150; // Offset for sticky Navbar + Category Bar
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  return (
    <section id="catalogo" className="w-full bg-eerie-black relative z-10 pb-20">
      
      {/* Sticky Category Navbar */}
      <div className="sticky top-20 z-40 bg-[#0A0A0A] border-b border-white/5 py-4 w-full shadow-lg transition-all">
        <div className="max-w-7xl mx-auto px-5 md:px-10 flex items-center">
          <div ref={navRef} className="flex flex-row overflow-x-auto hide-scrollbar gap-6 w-full mask-edges scroll-smooth">
            {categories.map(cat => (
              <button
                key={cat}
                data-category={cat}
                onClick={() => handleScrollTo(cat)}
                className={`whitespace-nowrap pb-2 text-sm md:text-base font-bold font-display uppercase tracking-wider transition-all duration-300 border-b-2 ${
                  activeCategory === cat 
                    ? 'border-cyan-neon text-cyan-neon drop-shadow-[0_0_8px_rgba(0,229,255,0.6)]' 
                    : 'border-transparent text-neutral-500 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-5 md:px-10 mt-12">
        {/* Header Section (Title) */}
        <div className="mb-10">
          <h2 className="text-4xl md:text-5xl text-white font-black font-display uppercase tracking-tighter mb-2">
            Catálogo Completo
          </h2>
          <p className="text-zinc-300 text-base md:text-lg leading-relaxed font-medium">
            Navegue por todas as nossas categorias abaixo.
          </p>
          {searchTerm && (
            <div className="mt-4 flex items-center flex-wrap gap-4 bg-white/5 border border-cyan-neon/30 p-4 rounded-xl">
              <span className="text-white font-medium">
                Buscando por: <strong className="text-cyan-neon">{searchTerm}</strong>
              </span>
              <button 
                onClick={clearSearch} 
                className="bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white transition-colors px-3 py-1.5 rounded text-sm font-bold"
              >
                Limpar Busca
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="flex flex-col gap-16 md:gap-24">
            {[1, 2, 3].map(i => (
              <div key={`skeleton-cat-${i}`}>
                <div className="w-48 h-8 bg-white/5 rounded animate-pulse mb-8"></div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {[1, 2, 3, 4].map(j => (
                    <div key={`skeleton-card-${i}-${j}`} className="aspect-3/4 bg-white/5 rounded-2xl animate-pulse"></div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center animate-in fade-in slide-in-from-bottom-8 duration-500">
            <div className="relative mb-8">
              <div className="absolute inset-0 bg-cyan-neon/20 blur-3xl rounded-full"></div>
              <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="relative z-10 text-cyan-neon drop-shadow-[0_0_15px_rgba(0,229,255,0.5)] opacity-80">
                <circle cx="11" cy="11" r="8"></circle>
                <path d="m21 21-4.3-4.3"></path>
                <path d="M11 8v2"></path>
                <path d="M11 14h.01"></path>
              </svg>
            </div>
            <h3 className="text-2xl md:text-3xl font-display font-black text-white mb-4 tracking-wider uppercase">Nenhum Produto Encontrado</h3>
            <p className="text-sm md:text-base text-zinc-400 max-w-md mx-auto mb-8">
              Não conseguimos encontrar nenhum produto com o termo <strong className="text-cyan-neon">"{searchTerm}"</strong>. Que tal tentar outra palavra?
            </p>
            <button 
              onClick={clearSearch} 
              className="bg-cyan-neon text-eerie-black font-bold uppercase tracking-widest text-sm px-8 py-4 rounded-full hover:bg-cyan-400 transition-colors shadow-[0_0_20px_rgba(0,229,255,0.3)] hover:shadow-[0_0_30px_rgba(0,229,255,0.5)]"
            >
              Ver Catálogo Completo
            </button>
          </div>
        ) : (
          /* Categoria Sections */
          <div className="flex flex-col gap-16 md:gap-24">
            {categories.map(category => (
              <div key={category} id={`category-${category}`} className="scroll-mt-32">
                <div className="flex items-center gap-4 mb-8">
                  <h3 className="text-2xl md:text-3xl text-white font-black font-display uppercase tracking-wider">
                    {category}
                  </h3>
                  <div className="h-0.5 flex-1 bg-linear-to-r from-cyan-neon/50 to-transparent rounded-full"></div>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {groupedProducts[category].map(product => (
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
