import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';

const formatRuleLabel = (rule) => {
  if (!rule) return '';
  if (rule.badge_texto) return rule.badge_texto;
  if (rule.tipo === 'LEVE_X_PAGUE_Y') return `LEVE ${rule.qtd_minima} PAGUE ${rule.pague_qtd}`;
  if (Number(rule.desconto_percentual) > 0) return `${rule.desconto_percentual}% OFF (${rule.qtd_minima}+)`;
  return rule.titulo;
};

const ProductCard = ({ product, promoRule = null }) => {
  const navigate = useNavigate();

  const handleOpenProduct = (e) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(`/produto/${product.id}`);
  };

  const hasPromoPrice = Boolean(product.valorOriginal && product.valorOriginal > product.valor);

  return (
    <div className="group relative flex flex-col bg-[var(--store-surface)] rounded-2xl overflow-hidden border border-[var(--store-border)] shadow-[var(--store-shadow)] transition-all duration-300 hover:border-[var(--store-accent-border)] hover:shadow-[var(--store-shadow-hover)] md:hover:-translate-y-1 h-full">
      {/* Área da Foto */}
      <Link
        to={`/produto/${product.id}`}
        className="relative w-full aspect-square bg-[var(--store-bg-alt)] overflow-hidden p-2.5 sm:p-4 flex items-center justify-center"
      >
        {product.badge && (
          <div className="absolute top-2 left-2 z-20 bg-[var(--store-purple)] text-white text-[9px] sm:text-[11px] font-bold uppercase tracking-wider px-2 sm:px-2.5 py-0.5 rounded-full shadow-sm max-w-[75%] truncate">
            {product.badge}
          </div>
        )}
        {promoRule && (
          <div className="absolute top-2 right-2 z-20 bg-[var(--store-accent)] text-[var(--store-accent-fg)] text-[9px] sm:text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full shadow-sm max-w-[68%] truncate">
            {formatRuleLabel(promoRule)}
          </div>
        )}

        <img
          src={product.imagem}
          alt={product.nome}
          className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300 relative z-10"
          loading="lazy"
          decoding="async"
        />

        {product.puffs && (
          <span className="absolute bottom-2 left-2 z-20 text-[9px] sm:text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-[var(--store-surface)]/90 border border-[var(--store-border)] text-[var(--store-text-secondary)] backdrop-blur-xs">
            {product.puffs} puffs
          </span>
        )}
      </Link>

      {/* Informações do Produto */}
      <div className="p-3 sm:p-4 flex flex-col flex-1 relative z-20">
        <span className="text-[10px] sm:text-[11px] font-display font-bold text-[var(--store-purple)] uppercase tracking-wider mb-1 truncate">
          {product.categoria}
        </span>

        <Link
          to={`/produto/${product.id}`}
          className="hover:text-[var(--store-accent)] transition-colors"
        >
          <h3 className="text-[var(--store-text)] font-display text-xs sm:text-sm md:text-base font-bold leading-snug line-clamp-2 min-h-[2.25rem] sm:min-h-[2.6rem] mb-2">
            {product.nome}
          </h3>
        </Link>

        <div className="mt-auto flex flex-col gap-2.5 pt-1">
          <div className="flex flex-col">
            {hasPromoPrice ? (
              <>
                <span className="text-[10px] sm:text-xs font-medium text-[var(--store-text-muted)] line-through">
                  R$ {product.valorOriginal.toFixed(2).replace('.', ',')}
                </span>
                <span className="text-[var(--store-accent)] font-display font-black text-base sm:text-xl leading-tight tabular-nums">
                  R$ {product.valor.toFixed(2).replace('.', ',')}
                </span>
              </>
            ) : (
              <span className="text-[var(--store-accent)] font-display font-black text-base sm:text-xl leading-tight tabular-nums">
                R$ {product.valor.toFixed(2).replace('.', ',')}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenProduct}
            className="w-full py-2.5 px-3 rounded-xl bg-[var(--store-bg-alt)] border border-[var(--store-border-strong)] text-[var(--store-text)] group-hover:bg-[var(--store-accent)] group-hover:text-[var(--store-accent-fg)] group-hover:border-[var(--store-accent)] font-bold font-display text-[11px] sm:text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
          >
            <ShoppingBag size={14} />
            <span>Escolher</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProductCard;
