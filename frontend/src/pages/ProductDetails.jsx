import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { ArrowLeft, MessageCircle, ShoppingBag, ShieldCheck, Zap } from 'lucide-react';
import api from '../services/api';
import useCartStore from '../store/cartStore';
import useCatalogStore from '../store/useCatalogStore';
import toast from 'react-hot-toast';
import { trackEvent } from '../utils/tracking';

const STORE_WHATSAPP = import.meta.env.VITE_STORE_WHATSAPP || '5521967085812';
const STORE_URL = (import.meta.env.VITE_STORE_URL || 'https://www.vaipershoprio.com.br').replace(/\/$/, '');

const ProductDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const addItem = useCartStore(state => state.addItem);
  
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState('descricao');
  
  // Variações e adicionais: { [groupId]: { [optionId]: qty } }
  const [selectedVariations, setSelectedVariations] = useState({});
  const [priceAddons, setPriceAddons] = useState(0);
  const [observation, setObservation] = useState('');

  const getGroupMode = (group) => {
    if (group?.modo_selecao === 'single' || group?.modo_selecao === 'combo' || group?.modo_selecao === 'multi_unit') {
      return group.modo_selecao;
    }
    return Number(group?.max || 1) > 1 ? 'combo' : 'single';
  };

  const getGroupTotalSelected = (groupId, stateMap = selectedVariations) => {
    const groupSelections = stateMap[groupId] || {};
    return Object.values(groupSelections).reduce((acc, qty) => acc + (Number(qty) || 0), 0);
  };
  
  useEffect(() => {
    let active = true;
    const mapRaw = (raw) => ({
      ...raw,
      valor: raw.valor_promocional ? Number(raw.valor_promocional) : Number(raw.valor),
      valorOriginal: Number(raw.valor),
      imagem: raw.imagem_url,
      desconto: raw.badge,
      badge: raw.badge,
      variacoes: Array.isArray(raw.variacoes) ? raw.variacoes : [],
    });

    const applyProduct = (mappedProduct) => {
      if (!active || !mappedProduct) return;
      const withVars = {
        ...mappedProduct,
        variacoes: Array.isArray(mappedProduct.variacoes) ? mappedProduct.variacoes : [],
      };
      setProduct(withVars);
      trackEvent('ViewContent', {
        content_ids: [withVars.id],
        content_name: withVars.nome,
        value: withVars.valor,
        currency: 'BRL',
      });

      const initialSelections = {};
      withVars.variacoes.forEach((group) => {
        const activeOpts = (group.opcoes || []).filter((o) => o.ativo);
        if (group.min === 1 && group.max === 1 && activeOpts.length === 1) {
          initialSelections[group.id] = { [activeOpts[0].id]: 1 };
        }
      });
      setSelectedVariations(initialSelections);
      setLoading(false);
    };

    const fetchProduct = async () => {
      // 1) Cache instantâneo do catálogo (0ms ao clicar de Home -> Produto)
      const cached = useCatalogStore.getState().products.find(
        (p) => String(p.id) === String(id) || String(p.codigo || '') === String(id)
      );
      if (cached) {
        applyProduct(cached);
        return;
      }

      // 2) Busca direta por UUID sem baixar os outros 100+ itens
      setLoading(true);
      try {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id || ''));
        if (isUuid) {
          const { data } = await api.get(`/products/${id}`);
          if (data) {
            applyProduct(mapRaw(data));
            return;
          }
        }
        const catalogList = await useCatalogStore.getState().fetchCatalog();
        const found = (catalogList || []).find(
          (p) => String(p.id) === String(id) || String(p.codigo || '') === String(id)
        );
        if (found) {
          applyProduct(found);
        }
      } catch (error) {
        console.error('Erro ao buscar detalhes do produto:', error);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchProduct();
    return () => {
      active = false;
    };
  }, [id]);

  // Atualiza preço adicional quando seleções mudam
  useEffect(() => {
    if (!product || !product.variacoes) return;
    let addons = 0;
    product.variacoes.forEach(group => {
      if (getGroupMode(group) === 'multi_unit') return;
      const groupSelections = selectedVariations[group.id] || {};
      Object.entries(groupSelections).forEach(([optId, qty]) => {
        if (!qty) return;
        const opt = (group.opcoes || []).find(o => String(o.id) === String(optId));
        if (opt) addons += Number(opt.adicional || 0) * Number(qty);
      });
    });
    setPriceAddons(addons);
  }, [selectedVariations, product]);

  const handleSelectOption = (group, option) => {
    if (!option.ativo) return;
    const mode = getGroupMode(group);

    setSelectedVariations(prev => {
      const currentMap = { ...(prev[group.id] || {}) };
      const currentQty = Number(currentMap[option.id] || 0);

      if (mode === 'single') {
        if (currentQty > 0) {
          delete currentMap[option.id];
          return { ...prev, [group.id]: currentMap };
        }
        return { ...prev, [group.id]: { [option.id]: 1 } };
      }

      // combo ou multi_unit: clicar no card adiciona +1 respeitando max no combo
      const totalSelected = Object.values(currentMap).reduce((a, b) => a + Number(b || 0), 0);
      if (mode === 'combo' && totalSelected >= Number(group.max || 1)) {
        return prev;
      }
      if (mode === 'multi_unit' && totalSelected >= 99) {
        return prev;
      }
      currentMap[option.id] = currentQty + 1;
      return { ...prev, [group.id]: currentMap };
    });
  };

  const handleOptionQtyDelta = (group, option, delta) => {
    if (!option.ativo) return;
    const mode = getGroupMode(group);

    setSelectedVariations(prev => {
      const currentMap = { ...(prev[group.id] || {}) };
      const currentQty = Number(currentMap[option.id] || 0);
      const nextQty = currentQty + delta;

      if (nextQty <= 0) {
        delete currentMap[option.id];
        return { ...prev, [group.id]: currentMap };
      }

      const totalSelected = Object.values(currentMap).reduce((a, b) => a + Number(b || 0), 0);
      if (delta > 0 && mode === 'combo' && totalSelected >= Number(group.max || 1)) {
        return prev;
      }
      if (delta > 0 && mode === 'multi_unit' && totalSelected >= 99) {
        return prev;
      }
      currentMap[option.id] = nextQty;
      return { ...prev, [group.id]: currentMap };
    });
  };

  const multiUnitGroup = product?.variacoes?.find(g => getGroupMode(g) === 'multi_unit') || null;
  const multiUnitTotalCount = multiUnitGroup ? getGroupTotalSelected(multiUnitGroup.id) : 0;

  const isFormValid = () => {
    if (!product || !product.variacoes) return true;
    for (const group of product.variacoes) {
      const totalSelected = getGroupTotalSelected(group.id);
      const effectiveMin = group.obrigatorio ? Math.max(1, Number(group.min || 0)) : Number(group.min || 0);
      if (totalSelected < effectiveMin) return false;
    }
    return true;
  };

  const getValidationMessage = () => {
    if (!product || !product.variacoes) return null;
    for (const group of product.variacoes) {
      const totalSelected = getGroupTotalSelected(group.id);
      const effectiveMin = group.obrigatorio ? Math.max(1, Number(group.min || 0)) : Number(group.min || 0);
      if (totalSelected < effectiveMin) {
        if (effectiveMin === 1 && getGroupMode(group) === 'single') {
          return `Por favor, selecione 1 opção em "${group.titulo}"`;
        }
        return `Faltam ${effectiveMin - totalSelected} opção(ões) em "${group.titulo}"`;
      }
    }
    return null;
  };

  const handleAddToCart = () => {
    if (!isFormValid()) return;

    const buildStandardVariations = (excludeGroupId = null) => {
      const result = [];
      (product.variacoes || []).forEach(group => {
        if (excludeGroupId && group.id === excludeGroupId) return;
        const groupSelections = selectedVariations[group.id] || {};
        const selectedOpts = [];
        Object.entries(groupSelections).forEach(([optId, qty]) => {
          const nQty = Number(qty || 0);
          if (nQty <= 0) return;
          const opt = (group.opcoes || []).find(o => String(o.id) === String(optId));
          if (opt) {
            selectedOpts.push({ ...opt, quantidade: nQty });
          }
        });
        if (selectedOpts.length > 0) {
          result.push({
            grupo_nome: group.titulo,
            opcoes: selectedOpts
          });
        }
      });
      return result;
    };

    // Modo WhatsMenu (Múltiplos Sabores = Múltiplas Unidades): adiciona cada sabor escolhido direto no carrinho
    if (multiUnitGroup && multiUnitTotalCount > 0) {
      const otherVariations = buildStandardVariations(multiUnitGroup.id);
      const groupSelections = selectedVariations[multiUnitGroup.id] || {};
      let addedFlavorsCount = 0;

      Object.entries(groupSelections).forEach(([optId, qty]) => {
        const nQty = Number(qty || 0);
        if (nQty <= 0) return;
        const opt = (multiUnitGroup.opcoes || []).find(o => String(o.id) === String(optId));
        if (!opt) return;

        const itemProduct = {
          ...product,
          valor_final: product.valor + priceAddons + Number(opt.adicional || 0),
        };
        const itemVariations = [
          {
            grupo_nome: multiUnitGroup.titulo,
            opcoes: [{ ...opt, quantidade: 1 }],
          },
          ...otherVariations,
        ];
        addItem(itemProduct, itemVariations, nQty, observation);
        addedFlavorsCount += nQty;
      });

      trackEvent('AddToCart', {
        content_ids: [product.id],
        content_name: product.nome,
        value: product.valor * addedFlavorsCount,
        currency: 'BRL',
      });
      toast.success(
        addedFlavorsCount > 1
          ? `${addedFlavorsCount} unidades adicionadas ao carrinho!`
          : 'Produto adicionado ao carrinho!'
      );
      return;
    }

    const finalProduct = {
      ...product,
      valor_final: product.valor + priceAddons
    };

    const cartVariations = buildStandardVariations();
    addItem(finalProduct, cartVariations, quantity, observation);
    trackEvent('AddToCart', {
      content_ids: [product.id],
      content_name: product.nome,
      value: finalProduct.valor_final * quantity,
      currency: 'BRL',
    });
    toast.success('Produto adicionado ao carrinho!');
  };

  if (loading) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center bg-[var(--store-bg)]">
        <div className="w-14 h-14 border-4 border-[var(--store-accent)] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center bg-[var(--store-bg)]">
        <h2 className="text-2xl font-display font-bold text-[var(--store-text)] mb-4">Produto não encontrado</h2>
        <button onClick={() => navigate('/')} className="text-[var(--store-accent)] hover:underline font-bold">Voltar para a loja</button>
      </div>
    );
  }

  const validationMsg = getValidationMessage();
  const totalPrice = (() => {
    if (multiUnitGroup && multiUnitTotalCount > 0) {
      const groupSelections = selectedVariations[multiUnitGroup.id] || {};
      let sum = 0;
      Object.entries(groupSelections).forEach(([optId, qty]) => {
        const nQty = Number(qty || 0);
        if (nQty <= 0) return;
        const opt = (multiUnitGroup.opcoes || []).find(o => String(o.id) === String(optId));
        if (opt) {
          sum += nQty * (product.valor + priceAddons + Number(opt.adicional || 0));
        }
      });
      return sum;
    }
    return (product.valor + priceAddons) * quantity;
  })();

  // Schema Product estruturado para Google Rich Snippets
  const productSchema = product ? {
    "@context": "https://schema.org/",
    "@type": "Product",
    "name": product.nome,
    "image": [product.imagem],
    "description": product.descricao || `Compre ${product.nome} 100% original na Vaiper Shop Rio. Delivery expresso de Pod Descartável, Vape e Cigarro Eletrônico no Rio de Janeiro.`,
    "sku": product.id,
    "brand": {
      "@type": "Brand",
      "name": product.categoria || "Vaiper Shop Rio"
    },
    "offers": {
      "@type": "Offer",
      "url": `${STORE_URL}/produto/${product.id}`,
      "priceCurrency": "BRL",
      "price": (product.valor_promocional || product.valor || 0).toFixed(2),
      "priceValidUntil": "2027-12-31",
      "itemCondition": "https://schema.org/NewCondition",
      "availability": product.ativo !== false ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      "seller": {
        "@type": "Organization",
        "name": "Vaiper Shop Rio"
      }
    }
  } : null;

  return (
    <div className="w-full bg-[var(--store-bg)] min-h-screen pt-6 sm:pt-10 pb-20 relative z-10 transition-colors duration-200">
      <Helmet>
        <title>{product.nome} Original no RJ | Delivery Rápido - Vaiper Shop Rio</title>
        <meta name="description" content={`Compre ${product.nome} 100% original com entrega expressa no Rio de Janeiro. Pod Descartável, Vape e Cigarro Eletrônico na Barra da Tijuca, Recreio, Zona Sul e Centro. Peça já pelo WhatsApp!`} />
        <meta name="keywords" content={`${product.nome}, comprar ${product.nome} rj, ${product.nome} barra da tijuca, pod descartavel ${product.categoria}, vape ${product.nome}, cigarro eletronico rj, vaper ${product.categoria}, delivery pod rj`} />
        <link rel="canonical" href={`${STORE_URL}/produto/${product.id}`} />
        <meta property="og:title" content={`${product.nome} Original | Vaiper Shop Rio`} />
        <meta property="og:description" content={`Compre ${product.nome} original com entrega expressa no Rio de Janeiro. Barra, Recreio e Zona Sul.`} />
        <meta property="og:image" content={product.imagem} />
        <meta property="og:type" content="product" />
        <meta property="og:url" content={`${STORE_URL}/produto/${product.id}`} />
        {productSchema && (
          <script type="application/ld+json">
            {JSON.stringify(productSchema)}
          </script>
        )}
      </Helmet>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Breadcrumb & Back Button */}
        <div className="flex items-center gap-4 mb-6 sm:mb-8">
          <Link to="/" className="w-10 h-10 rounded-full bg-[var(--store-surface)] border border-[var(--store-border-strong)] flex items-center justify-center text-[var(--store-text)] hover:border-[var(--store-accent)] hover:text-[var(--store-accent)] transition-colors shadow-xs">
            <ArrowLeft size={20} />
          </Link>
          <div className="text-sm font-medium text-[var(--store-text-muted)] flex gap-2">
            <Link to="/" className="hover:text-[var(--store-text)] transition-colors">Início</Link>
            <span>/</span>
            <span className="text-[var(--store-text-secondary)]">{product.categoria}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14">
          
          {/* Coluna Esquerda: Imagem */}
          <div className="w-full relative">
            <div className="aspect-square w-full bg-[var(--store-surface)] rounded-3xl border border-[var(--store-border)] p-6 sm:p-8 flex items-center justify-center relative overflow-hidden group shadow-[var(--store-shadow)]">
              <div className="absolute inset-0 bg-[var(--store-bg-alt)]/50"></div>
              
              {product.badge && (
                <div className="absolute top-5 left-5 z-20 bg-[var(--store-purple)] text-white text-xs sm:text-sm font-bold uppercase tracking-wider px-4 py-1.5 rounded-full shadow-md">
                  {product.badge}
                </div>
              )}
              
              <img 
                src={product.imagem} 
                alt={product.nome}
                className="w-full h-full object-contain relative z-10 transition-transform duration-500 group-hover:scale-105"
              />
            </div>
          </div>

          {/* Coluna Direita: Detalhes e Compra */}
          <div className="flex flex-col">
            <div className="mb-2">
              <span className="text-xs md:text-sm font-display font-bold text-[var(--store-purple)] uppercase tracking-widest">
                {product.categoria}
              </span>
            </div>
            
            <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black font-display text-[var(--store-text)] leading-tight tracking-tight mb-5">
              {product.nome}
            </h1>
            
            <div className="flex flex-col gap-1 mb-6 pb-6 border-b border-[var(--store-border)]">
              {priceAddons > 0 && (
                <span className="text-[var(--store-text-muted)] text-sm line-through">
                  Base: R$ {product.valor.toFixed(2).replace('.', ',')}
                </span>
              )}
              <span className="text-3xl sm:text-4xl md:text-5xl font-black font-display text-[var(--store-accent)] tabular-nums">
                R$ {totalPrice.toFixed(2).replace('.', ',')}
              </span>
            </div>

            {/* Variações */}
            {product.variacoes && product.variacoes.length > 0 && (
              <div className="mb-7 space-y-5">
                {product.variacoes.map(group => {
                  const mode = getGroupMode(group);
                  const groupSelections = selectedVariations[group.id] || {};
                  const totalSelected = getGroupTotalSelected(group.id);
                  const effectiveMin = group.obrigatorio ? Math.max(1, Number(group.min || 0)) : Number(group.min || 0);
                  const isSatisfied = totalSelected >= effectiveMin;
                  const showStepper = mode === 'combo' || mode === 'multi_unit';

                  return (
                    <div key={group.id} className="bg-[var(--store-surface)] border border-[var(--store-border)] rounded-2xl p-4 sm:p-5 shadow-[var(--store-shadow)]">
                      <div className="flex justify-between items-start gap-3 mb-4">
                        <div className="min-w-0">
                          <h3 className="text-[var(--store-text)] font-bold text-base sm:text-lg mb-0.5">{group.titulo}</h3>
                          <span className="text-[var(--store-text-muted)] text-xs uppercase tracking-wider block">
                            {mode === 'multi_unit'
                              ? 'Escolha quantos sabores e unidades quiser (cada unidade soma no carrinho)'
                              : group.obrigatorio
                                ? `Obrigatório (Escolha ${group.min === group.max ? group.min : `de ${group.min} até ${group.max}`})`
                                : `Opcional (Até ${group.max})`}
                          </span>
                        </div>
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-lg shrink-0 font-mono tabular-nums ${isSatisfied ? 'bg-[var(--store-emerald-soft)] text-[var(--store-emerald)]' : 'bg-[var(--store-amber-soft)] text-[var(--store-amber)]'}`}>
                          {mode === 'multi_unit'
                            ? `${totalSelected} ${totalSelected === 1 ? 'un.' : 'uns.'}`
                            : `${totalSelected} / ${group.max}`}
                        </span>
                      </div>

                      {showStepper ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {(group.opcoes || []).filter(opt => opt.ativo).map(option => {
                            const qty = Number(groupSelections[option.id] || 0);
                            const isSelected = qty > 0;
                            const maxReached = mode === 'combo' && totalSelected >= Number(group.max || 1);

                            return (
                              <div
                                key={option.id}
                                onClick={() => !maxReached && handleSelectOption(group, option)}
                                className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                                  isSelected
                                    ? 'bg-[var(--store-accent-soft)] border-[var(--store-accent)] shadow-xs'
                                    : maxReached
                                      ? 'bg-[var(--store-bg-alt)] border-transparent text-[var(--store-text-muted)] opacity-50 cursor-not-allowed'
                                      : 'bg-[var(--store-bg-alt)] border-[var(--store-border)] text-[var(--store-text)] hover:border-[var(--store-accent-border)]'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <span className={`text-sm block leading-snug ${isSelected ? 'text-[var(--store-accent)] font-bold' : 'text-[var(--store-text)] font-medium'}`}>
                                    {option.nome}
                                  </span>
                                  {Number(option.adicional || 0) > 0 && (
                                    <span className="text-[11px] text-[var(--store-accent)] font-mono">
                                      + R$ {Number(option.adicional).toFixed(2).replace('.', ',')}
                                    </span>
                                  )}
                                </div>

                                <div
                                  className="flex items-center gap-1.5 bg-[var(--store-surface)] rounded-full px-1.5 py-1 border border-[var(--store-border-strong)] shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleOptionQtyDelta(group, option, -1)}
                                    disabled={qty === 0}
                                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--store-text-secondary)] hover:bg-[var(--store-bg-alt)] hover:text-[var(--store-text)] disabled:opacity-30 font-bold text-base transition-colors"
                                    aria-label={`Remover 1 ${option.nome}`}
                                  >
                                    -
                                  </button>
                                  <span className={`min-w-[18px] text-center font-mono tabular-nums text-xs font-black ${isSelected ? 'text-[var(--store-accent)]' : 'text-[var(--store-text-muted)]'}`}>
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleOptionQtyDelta(group, option, 1)}
                                    disabled={maxReached}
                                    className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--store-accent)] text-[var(--store-accent-fg)] hover:opacity-90 disabled:opacity-30 font-bold text-base transition-opacity"
                                    aria-label={`Adicionar 1 ${option.nome}`}
                                  >
                                    +
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2.5 sm:gap-3">
                          {(group.opcoes || []).filter(opt => opt.ativo).map(option => {
                            const isSelected = Number(groupSelections[option.id] || 0) > 0;
                            const isDisabled = !isSelected && totalSelected >= Number(group.max || 1) && Number(group.max || 1) > 1;

                            return (
                              <button
                                key={option.id}
                                type="button"
                                disabled={isDisabled}
                                onClick={() => handleSelectOption(group, option)}
                                className={`relative px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 border text-left flex flex-col min-w-[130px]
                                  ${isSelected
                                    ? 'bg-[var(--store-accent-soft)] border-[var(--store-accent)] shadow-xs'
                                    : isDisabled
                                      ? 'bg-[var(--store-bg-alt)] border-transparent text-[var(--store-text-muted)] opacity-50 cursor-not-allowed'
                                      : 'bg-[var(--store-bg-alt)] border-[var(--store-border)] text-[var(--store-text)] hover:border-[var(--store-accent-border)]'
                                  }`}
                              >
                                <span className={isSelected ? 'text-[var(--store-accent)] font-bold' : 'text-[var(--store-text)]'}>{option.nome}</span>
                                {Number(option.adicional || 0) > 0 && (
                                  <span className={`text-xs mt-1 ${isSelected ? 'text-[var(--store-accent)]' : 'text-[var(--store-text-muted)]'}`}>
                                    + R$ {Number(option.adicional).toFixed(2).replace('.', ',')}
                                  </span>
                                )}
                                {isSelected && (
                                  <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--store-accent)] animate-pulse"></div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Campo de Observação */}
            <div className="mb-7">
              <h3 className="text-xs font-bold text-[var(--store-text-secondary)] uppercase tracking-wider mb-2.5">Observações (Opcional)</h3>
              <textarea
                value={observation}
                onChange={e => setObservation(e.target.value)}
                placeholder="Ex: Quero 2 de uva e 1 de menta, ou entregar na porta verde..."
                className="w-full bg-[var(--store-surface)] border border-[var(--store-border-strong)] rounded-xl p-4 text-[var(--store-text)] placeholder:text-[var(--store-text-muted)] focus:outline-none focus:border-[var(--store-accent)] resize-none h-24"
              ></textarea>
            </div>

            {/* Controles de Quantidade e CTA */}
            <div className="flex flex-col gap-4 mb-8">
              
              {validationMsg && (
                <div className="bg-[var(--store-amber-soft)] border border-[var(--store-amber-border)] text-[var(--store-amber)] text-sm font-medium px-4 py-3 rounded-xl flex items-center gap-2">
                  <span>⚠️</span> {validationMsg}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3">
                {!(multiUnitGroup && multiUnitTotalCount > 0) && (
                  <div className="flex items-center justify-between bg-[var(--store-surface)] rounded-full px-4 h-14 border border-[var(--store-border-strong)] w-full sm:w-36 shrink-0">
                    <button type="button" onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-8 h-8 flex items-center justify-center text-[var(--store-text-secondary)] hover:text-[var(--store-text)] text-xl font-medium transition-colors">-</button>
                    <span className="text-[var(--store-text)] font-bold font-display text-lg">{quantity}</span>
                    <button type="button" onClick={() => setQuantity(quantity + 1)} className="w-8 h-8 flex items-center justify-center text-[var(--store-text-secondary)] hover:text-[var(--store-text)] text-xl font-medium transition-colors">+</button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={!isFormValid()}
                  className={`group relative overflow-hidden flex justify-center items-center py-4 px-5 min-h-[56px] flex-1 rounded-full transition-all w-full
                    ${isFormValid()
                      ? 'bg-linear-to-r from-[#0891B2] to-[#7E22CE] text-white shadow-lg hover:opacity-95 active:scale-95'
                      : 'bg-[var(--store-bg-alt)] border border-[var(--store-border)] text-[var(--store-text-muted)] cursor-not-allowed'}`}
                >
                  <span className="flex items-center justify-center font-bold font-display text-xs md:text-sm uppercase tracking-wider relative z-10 gap-2 md:gap-3">
                    <ShoppingBag size={20} />
                    {!isFormValid()
                      ? 'Selecione as Opções'
                      : multiUnitGroup && multiUnitTotalCount > 0
                        ? `Adicionar ${multiUnitTotalCount} ${multiUnitTotalCount === 1 ? 'unidade' : 'unidades'} • R$ ${totalPrice.toFixed(2).replace('.', ',')}`
                        : `Adicionar ao Carrinho • R$ ${totalPrice.toFixed(2).replace('.', ',')}`}
                  </span>
                </button>
              </div>
            </div>

            {/* Atalho WhatsApp */}
            <a href={`https://wa.me/${STORE_WHATSAPP}?text=Ol%C3%A1!%20Vim%20pelo%20site%20da%20Vaiper%20Shop%20e%20gostaria%20de%20fazer%20um%20pedido%20para%20entrega.`} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-3 w-full min-h-[52px] py-3 px-4 rounded-full bg-[var(--store-surface)] border border-[var(--store-border-strong)] hover:border-emerald-500/60 hover:bg-[var(--store-emerald-soft)] text-[var(--store-text)] font-medium transition-all duration-300 mb-8 text-center text-sm md:text-base">
              <MessageCircle size={20} className="text-emerald-500 shrink-0" />
              <span>Dúvidas? Compre direto pelo WhatsApp</span>
            </a>

            {/* Badges de Confiança */}
            <div className="grid grid-cols-2 gap-4 pt-6 border-t border-[var(--store-border)] text-xs md:text-sm text-[var(--store-text-secondary)] font-medium">
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-[var(--store-accent)]" />
                <span>Produto 100% Original</span>
              </div>
              <div className="flex items-center gap-2">
                <Zap size={20} className="text-[var(--store-purple)]" />
                <span>Entrega Expressa RJ</span>
              </div>
            </div>

          </div>
        </div>
        
        {/* Abas Inferiores (Tabs) */}
        <div className="mt-14 border-t border-[var(--store-border)] pt-8">
          <div className="flex gap-8 border-b border-[var(--store-border)] mb-6">
            <button 
              onClick={() => setActiveTab('descricao')}
              className={`pb-3 text-sm md:text-base font-bold font-display uppercase tracking-wider transition-all duration-300 border-b-2 ${
                activeTab === 'descricao' 
                  ? 'border-[var(--store-accent)] text-[var(--store-accent)]' 
                  : 'border-transparent text-[var(--store-text-muted)] hover:text-[var(--store-text)]'
              }`}
            >
              Descrição Completa
            </button>
          </div>

          <div className="text-[var(--store-text-secondary)] leading-relaxed font-medium max-w-4xl">
            {activeTab === 'descricao' && (
              <div className="space-y-4">
                <p>Descubra a experiência premium com o {product.nome}.</p>
                {product.descricao ? (
                  <p className="whitespace-pre-wrap">{product.descricao}</p>
                ) : (
                  <p>A linha Ignite e grandes marcas do mercado vaper se consagram por entregar clouds densas e um hit na garganta na medida certa. Essencial para quem busca praticidade sem abrir mão de alta performance.</p>
                )}
                <p className="text-[var(--store-purple)] font-semibold mt-6">⚠️ Produto original garantido. Venda proibida para menores de 18 anos.</p>
              </div>
            )}
          </div>
        </div>
        
      </div>
    </div>
  );
};

export default ProductDetails;
