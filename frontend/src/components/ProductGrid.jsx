import { useState, useMemo, useEffect, useRef } from 'react';
import ProductCard from './ProductCard';
import api from '../services/api';
import useSearchStore from '../store/useSearchStore';

const ProductGrid = () => {
  const [activeCategory, setActiveCategory] = useState('');
  const [productsData, setProductsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const categoryRefs = useRef({});
  const searchTerm = useSearchStore(state => state.searchTerm);
  const clearSearch = useSearchStore(state => state.clearSearch);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const response = await api.get('/products');
        const mappedProducts = response.data.map(p => ({
          ...p,
          valor: p.valor_promocional ? Number(p.valor_promocional) : Number(p.valor),
          valorOriginal: Number(p.valor),
          imagem: p.imagem_url,
          desconto: p.badge,
          badge: p.badge
        }));setProductsData(mappedProducts);
      } catch (error) {
        console.error("Erro ao buscar produtos:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchProducts();
  }, []);

  // Obter categorias únicas e agrupar produtos
  const { categories, groupedProducts } = useMemo(() => {
    const cats = new Set();
    const groups = {};
    
    const filteredProducts = productsData.filter(p => {
      if (!searchTerm) return true;
      const term = searchTerm.toLowerCase();
      return p.nome.toLowerCase().includes(term) || p.categoria.toLowerCase().includes(term);
    });

    filteredProducts.forEach(p => {
      cats.add(p.categoria);
      if (!groups[p.categoria]) groups[p.categoria] = [];
      groups[p.categoria].push(p);
    });
    
    const categoryOrder = [
  "ELETRO E ELETRÔNICOS",
  "NASTY JUICE SALT – SMOOTH 💨",
  "ESSÊNCIA BLVK SALT",
  "COIL",
  "NICOTINE POUCHES PABLO 50 MG",
  "NICOTINE POUCHES PABLO 25 MG",
  "NICOTINE POUCHES VELO 20 MG",
  "NICOTINE POUCHES VELO 17 MG",
  "G-PULCE NiCOTINE POUCHES 6 MG",
  "NICOTINE POUCHES ZYN 6 MG",
  "ELFBAR EW 9.000 PUFFS KIT 1 REFIL + 1 BATERIA",
  "MASKKING FLAVOR X 50.000 PULLFS",
  "COMBOS APARTIR DE 3 UNIDADES",
  "IGNITE",
  "ELFBAR",
  "CIGARROS",
  "Tabacos",
  "SEDAS KING SIZE",
  "SEDAS MINI SIZE",
  "PITEIRA",
  "FILTRO",
  "ALUMINIO PARA NARGUILE",
  "KIT MANGUEIRA , PITEIRA E MOLA",
  "BORRACHA MANGUEIRA PRETA",
  "BORACHA DE VASO PEQUENO",
  "BORRACHA PARA ROSH",
  "ISQUEIRO",
  "ACESSORIOS",
  "BOLADORES",
  "DICHAVADORES",
  "CUIA DE SILICONE PEQUENA"
];
    
    // Sort the extracted categories based on the custom order array
    const sortedCats = Array.from(cats).sort((a, b) => {
      let indexA = categoryOrder.indexOf(a);
      let indexB = categoryOrder.indexOf(b);
      // If not in the list, push to bottom
      if (indexA === -1) indexA = 999;
      if (indexB === -1) indexB = 999;
      return indexA - indexB;
    });

    return { 
      categories: sortedCats, 
      groupedProducts: groups 
    };
  }, [productsData, searchTerm]);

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
        // scrollIntoView com inline: 'center' resolve perfeitamente o alinhamento 
        // em containers com scroll horizontal sem precisar de cálculos complexos.
        activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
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
                    <ProductCard key={product.id} product={product} />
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
