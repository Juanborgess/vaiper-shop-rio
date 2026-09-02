import { useState, useMemo, useEffect, useRef } from 'react';
import ProductCard from './ProductCard';
import productsData from '../data/products.json';

const ProductGrid = () => {
  const [activeCategory, setActiveCategory] = useState('');
  const categoryRefs = useRef({});

  // Obter categorias únicas e agrupar produtos
  const { categories, groupedProducts } = useMemo(() => {
    const cats = new Set();
    const groups = {};
    
    productsData.forEach(p => {
      cats.add(p.categoria);
      if (!groups[p.categoria]) groups[p.categoria] = [];
      groups[p.categoria].push(p);
    });
    
    return { 
      categories: Array.from(cats), 
      groupedProducts: groups 
    };
  }, []);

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
    <section className="w-full bg-[#121212] relative z-10 pb-20">
      
      {/* Sticky Category Navbar */}
      <div className="sticky top-20 z-40 bg-[#121212]/95 backdrop-blur-xl border-b border-white/5 py-4 w-full shadow-2xl transition-all">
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
        </div>

        {/* Categoria Sections */}
        <div className="flex flex-col gap-16 md:gap-24">
          {categories.map(category => (
            <div key={category} id={`category-${category}`} className="scroll-mt-32">
              <div className="flex items-center gap-4 mb-8">
                <h3 className="text-2xl md:text-3xl text-white font-black font-display uppercase tracking-wider">
                  {category}
                </h3>
                <div className="h-[2px] flex-1 bg-linear-to-r from-cyan-neon/50 to-transparent rounded-full"></div>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {groupedProducts[category].map(product => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </div>
          ))}
        </div>
        
      </div>
    </section>
  );
};

export default ProductGrid;
