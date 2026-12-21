import { useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';

const formatRuleLabel = (rule) => {
  if (!rule) return '';
  if (rule.badge_texto) return rule.badge_texto;
  if (rule.tipo === 'LEVE_X_PAGUE_Y') return `LEVE ${rule.qtd_minima} PAGUE ${rule.pague_qtd}`;
  if (Number(rule.desconto_percentual) > 0) return `${rule.desconto_percentual}% OFF (${rule.qtd_minima}+)`;
  return rule.titulo;
};

const ProductCard = ({ product, promoRule = null }) => {
  const cardRef = useRef(null);
  const navigate = useNavigate();

  // Efeito Lanterna (Flashlight) no hover - apenas desktop
  const handleMouseMove = (e) => {
    if (!cardRef.current || window.matchMedia('(hover: none)').matches) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    cardRef.current.style.setProperty('--mouse-x', `${x}px`);
    cardRef.current.style.setProperty('--mouse-y', `${y}px`);
  };

  const handleAddToCart = (e) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(`/produto/${product.id}`);
  };

  return (
    <div 
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className="group relative flex flex-col bg-[#1E1E1E] rounded-2xl overflow-hidden border border-white/5 shadow-2xl transition-all duration-300 hover:border-cyan-neon/30 hover:-translate-y-2 h-full"
    >
      {/* Flashlight Overlay */}
      <div 
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none z-10" 
        style={{ background: 'radial-gradient(600px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(0, 229, 255, 0.08), transparent 40%)' }}
      ></div>

      {/* Product Image Area */}
      <Link to={`/produto/${product.id}`} className="relative w-full aspect-[4/5] bg-[#121212] overflow-hidden p-4 flex items-center justify-center block">
        {/* Badge Absoluto (se houver) */}
        {product.badge && (
          <div className="absolute top-3 left-3 z-20 bg-purple-electric text-white text-[10px] md:text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full shadow-[0_0_15px_rgba(176,38,255,0.5)]">
            {product.badge}
          </div>
        )}
        {promoRule && (
          <div className="absolute top-3 right-3 z-20 bg-cyan-neon text-eerie-black text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-[0_0_14px_rgba(0,229,255,0.45)] max-w-[65%] truncate">
            {formatRuleLabel(promoRule)}
          </div>
        )}
        
        <img 
          src={product.imagem} 
          alt={product.nome}
          className="w-full h-full object-contain group-hover:scale-110 transition-transform duration-500 relative z-10"
          loading="lazy"
          decoding="async"
        />
        
        {/* Background glow sutil atrás da imagem */}
        <div className="absolute inset-0 bg-linear-to-b from-transparent to-[#1E1E1E] z-10"></div>
      </Link>

      {/* Product Info */}
      <div className="p-5 flex flex-col flex-1 relative z-20">
        <span className="text-[10px] md:text-xs font-display font-bold text-purple-electric uppercase tracking-widest mb-2">
          {product.categoria}
        </span>
        
        <Link to={`/produto/${product.id}`} className="hover:text-cyan-neon transition-colors">
          <h3 className="text-white font-display text-sm md:text-base font-bold leading-tight mb-4 line-clamp-2">
            {product.nome}
          </h3>
        </Link>
        
        <div className="mt-auto flex flex-col items-start gap-4">
          <div className="flex flex-col w-full">
            <span className="text-[10px] text-neutral-500 uppercase tracking-wider font-medium mb-1">Preço</span>
            
            {product.valorOriginal && product.valorOriginal > product.valor ? (
              <div className="flex flex-col w-full">
                {/* Chamativa Tag Promocional */}
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 mb-1 rounded bg-purple-electric/20 border border-purple-electric/50 w-fit">
                  <span className="text-[10px] md:text-xs font-bold text-zinc-300">
                    De <span className="line-through text-zinc-400">R$ {product.valorOriginal.toFixed(2).replace('.', ',')}</span>
                  </span>
                  <span className="text-[10px] md:text-xs font-bold text-purple-electric">por</span>
                </div>
                <span className="text-cyan-neon font-display font-black text-xl md:text-2xl">
                  R$ {product.valor.toFixed(2).replace('.', ',')}
                </span>
              </div>
            ) : (
              <span className="text-cyan-neon font-display font-black text-xl md:text-2xl mt-1">
                R$ {product.valor.toFixed(2).replace('.', ',')}
              </span>
            )}
          </div>

          {/* Botão Border Beam CTA */}
          <button 
            onClick={handleAddToCart}
            className="group/btn relative overflow-hidden inline-flex justify-center items-center p-[1.5px] rounded-full active:scale-95 transition-all w-full cursor-pointer z-30"
          >
            {/* Spinning Border Beam - only active on hover */}
            <span className="absolute inset-[-100%] group-hover/btn:animate-[spin_2.5s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,transparent_0%,transparent_75%,#00E5FF_100%)] opacity-0 transition-opacity duration-300 group-hover/btn:opacity-100"></span>
            
            {/* Default Static Border */}
            <span className="absolute inset-0 rounded-full bg-white/10 transition-opacity duration-300 group-hover/btn:opacity-0"></span>
            
            {/* Button Surface */}
            <span className="flex items-center justify-center w-full h-full bg-[#242424] text-white font-bold font-display text-xs md:text-sm uppercase tracking-wider py-3 px-6 rounded-full relative z-10 transition-colors duration-300 gap-2 group-hover/btn:bg-[#121212] group-hover/btn:text-cyan-neon">
              Adicionar
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
