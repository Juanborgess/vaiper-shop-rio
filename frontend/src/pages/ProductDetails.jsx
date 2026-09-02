import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageCircle, ShoppingBag, ShieldCheck, Zap } from 'lucide-react';
import productsData from '../data/products.json';
import useCartStore from '../store/cartStore';

const ProductDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const addItem = useCartStore(state => state.addItem);
  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState('descricao');
  
  // Mock para variações dependendo da categoria
  const [selectedVariation, setSelectedVariation] = useState('');
  
  useEffect(() => {
    const foundProduct = productsData.find(p => p.id === id);
    if (foundProduct) {
      setProduct(foundProduct);
      
      // Auto-select variation se for pod ou juice
      if (foundProduct.categoria.toLowerCase().includes('pod') || foundProduct.categoria.toLowerCase().includes('juice')) {
        setSelectedVariation('Mint Ice');
      }
    }
  }, [id]);

  if (!product) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center">
        <h2 className="text-2xl font-display font-bold text-white mb-4">Produto não encontrado</h2>
        <button onClick={() => navigate('/')} className="text-cyan-neon hover:underline">Voltar para a loja</button>
      </div>
    );
  }

  // Define mock variations
  const variations = (product.categoria.toLowerCase().includes('pod') || product.categoria.toLowerCase().includes('juice')) 
    ? ['Mint Ice', 'Strawberry Kiwi', 'Watermelon Ice', 'Blue Razz'] 
    : (product.categoria.toLowerCase().includes('aparelho') ? ['Preto', 'Prata', 'Gunmetal'] : []);

  const handleAddToCart = () => {
    addItem(product, selectedVariation, quantity);
  };

  return (
    <div className="w-full bg-[#0A0A0A] min-h-screen pt-24 pb-20 relative z-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Breadcrumb & Back Button */}
        <div className="flex items-center gap-4 mb-8">
          <Link to="/" className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white hover:bg-white/10 hover:text-cyan-neon transition-colors">
            <ArrowLeft size={20} />
          </Link>
          <div className="text-sm font-medium text-zinc-500 flex gap-2">
            <Link to="/" className="hover:text-white transition-colors">Início</Link>
            <span>/</span>
            <span className="text-zinc-300">{product.categoria}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
          
          {/* Coluna Esquerda: Imagem */}
          <div className="w-full relative">
            <div className="aspect-[4/5] lg:aspect-square w-full bg-[#121212] rounded-3xl border border-white/5 p-8 flex items-center justify-center relative overflow-hidden group shadow-2xl">
              {/* Background glow sutil atrás da imagem */}
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-cyan-neon/10 via-transparent to-transparent opacity-50"></div>
              
              {product.badge && (
                <div className="absolute top-6 left-6 z-20 bg-purple-electric text-white text-xs md:text-sm font-bold uppercase tracking-wider px-4 py-1.5 rounded-full shadow-[0_0_20px_rgba(176,38,255,0.4)]">
                  {product.badge}
                </div>
              )}
              
              <img 
                src={product.imagem} 
                alt={product.nome}
                className="w-full h-full object-contain relative z-10 drop-shadow-[0_20px_50px_rgba(0,0,0,0.5)] transition-transform duration-700 group-hover:scale-105"
              />
            </div>
            
            {/* Galeria de Miniaturas (Mock - usando a mesma foto) */}
            <div className="flex gap-4 mt-4 overflow-x-auto hide-scrollbar pb-2">
              {[1, 2, 3].map((item) => (
                <div key={item} className={`w-20 h-20 shrink-0 bg-[#121212] rounded-xl border-2 ${item === 1 ? 'border-cyan-neon' : 'border-white/5 opacity-50'} p-2 cursor-pointer transition-all hover:opacity-100`}>
                  <img src={product.imagem} alt="Thumbnail" className="w-full h-full object-contain" />
                </div>
              ))}
            </div>
          </div>

          {/* Coluna Direita: Detalhes e Compra */}
          <div className="flex flex-col">
            <div className="mb-2">
              <span className="text-xs md:text-sm font-display font-bold text-purple-electric uppercase tracking-widest">
                {product.categoria}
              </span>
            </div>
            
            <h1 className="text-3xl md:text-4xl lg:text-5xl font-black font-display text-white leading-tight tracking-tighter mb-6">
              {product.nome}
            </h1>
            
            <div className="flex items-end gap-3 mb-8 pb-8 border-b border-white/10">
              <span className="text-4xl md:text-5xl font-black font-display text-cyan-neon drop-shadow-[0_0_15px_rgba(0,229,255,0.3)]">
                R$ {product.valor.toFixed(2).replace('.', ',')}
              </span>
            </div>

            {/* Seletores de Variação (Mock) */}
            {variations.length > 0 && (
              <div className="mb-8">
                <h3 className="text-sm font-medium text-zinc-400 uppercase tracking-wider mb-4">Escolha a Opção</h3>
                <div className="flex flex-wrap gap-3">
                  {variations.map(variation => (
                    <button
                      key={variation}
                      onClick={() => setSelectedVariation(variation)}
                      className={`px-5 py-2.5 rounded-full text-sm font-bold transition-all duration-300 border ${
                        selectedVariation === variation 
                          ? 'bg-cyan-neon/10 border-cyan-neon text-cyan-neon shadow-[0_0_15px_rgba(0,229,255,0.2)]'
                          : 'bg-[#1E1E1E] border-white/5 text-zinc-400 hover:text-white hover:border-white/20'
                      }`}
                    >
                      {variation}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Controles de Quantidade e CTA */}
            <div className="flex flex-col sm:flex-row gap-4 mb-10">
              <div className="flex items-center justify-between bg-[#1E1E1E] rounded-full px-4 h-14 border border-white/5 w-full sm:w-36 shrink-0">
                <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-8 h-8 flex items-center justify-center text-zinc-400 hover:text-white text-xl font-medium transition-colors">-</button>
                <span className="text-white font-bold font-display text-lg">{quantity}</span>
                <button onClick={() => setQuantity(quantity + 1)} className="w-8 h-8 flex items-center justify-center text-zinc-400 hover:text-white text-xl font-medium transition-colors">+</button>
              </div>
              
              <button 
                onClick={handleAddToCart}
                className="group relative overflow-hidden inline-flex justify-center items-center h-14 flex-1 rounded-full active:scale-95 transition-all shadow-[0_0_20px_rgba(0,229,255,0.15)] hover:shadow-[0_0_30px_rgba(176,38,255,0.3)]"
              >
                <span className="absolute inset-[-100%] animate-[spin_2.5s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,transparent_0%,transparent_75%,#00E5FF_100%)] opacity-0 transition-opacity duration-300 group-hover:opacity-100"></span>
                <span className="absolute inset-0 rounded-full bg-linear-to-r from-cyan-neon to-purple-electric transition-opacity duration-300 group-hover:opacity-0"></span>
                
                <span className="flex items-center justify-center w-[calc(100%-3px)] h-[calc(100%-3px)] bg-[#121212] group-hover:bg-[#0A0A0A] text-white font-bold font-display text-sm md:text-base uppercase tracking-widest rounded-full relative z-10 transition-colors duration-300 gap-3">
                  <ShoppingBag size={20} className="text-cyan-neon" />
                  Adicionar ao Carrinho
                </span>
              </button>
            </div>

            {/* Atalho WhatsApp */}
            <a href="#" className="flex items-center justify-center gap-3 w-full h-14 rounded-full bg-[#1E1E1E] border border-white/5 hover:border-green-500/50 hover:bg-green-500/10 text-zinc-300 hover:text-white font-medium transition-all duration-300 mb-10">
              <MessageCircle size={22} className="text-green-500" />
              <span>Dúvidas? Compre direto pelo WhatsApp</span>
            </a>

            {/* Badges de Confiança */}
            <div className="grid grid-cols-2 gap-4 pt-8 border-t border-white/10 text-xs md:text-sm text-zinc-400 font-medium">
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-cyan-neon" />
                <span>Produto 100% Original</span>
              </div>
              <div className="flex items-center gap-2">
                <Zap size={20} className="text-purple-electric" />
                <span>Entrega Expressa RJ</span>
              </div>
            </div>

          </div>
        </div>
        
        {/* Abas Inferiores (Tabs) */}
        <div className="mt-20 border-t border-white/10 pt-10">
          <div className="flex gap-8 border-b border-white/10 mb-8">
            <button 
              onClick={() => setActiveTab('descricao')}
              className={`pb-4 text-sm md:text-base font-bold font-display uppercase tracking-wider transition-all duration-300 border-b-2 ${
                activeTab === 'descricao' 
                  ? 'border-cyan-neon text-cyan-neon drop-shadow-[0_0_8px_rgba(0,229,255,0.6)]' 
                  : 'border-transparent text-zinc-500 hover:text-white'
              }`}
            >
              Descrição Completa
            </button>
            <button 
              onClick={() => setActiveTab('especificacoes')}
              className={`pb-4 text-sm md:text-base font-bold font-display uppercase tracking-wider transition-all duration-300 border-b-2 ${
                activeTab === 'especificacoes' 
                  ? 'border-cyan-neon text-cyan-neon drop-shadow-[0_0_8px_rgba(0,229,255,0.6)]' 
                  : 'border-transparent text-zinc-500 hover:text-white'
              }`}
            >
              Especificações
            </button>
          </div>

          <div className="text-zinc-300 leading-relaxed font-medium max-w-4xl">
            {activeTab === 'descricao' && (
              <div className="space-y-4">
                <p>Descubra a experiência premium com o {product.nome}. Desenvolvido para oferecer o máximo desempenho e satisfação, este produto se destaca pela qualidade impecável de construção e foco no sabor autêntico.</p>
                <p>A linha Ignite e grandes marcas do mercado vaper se consagram por entregar clouds densas e um hit na garganta na medida certa. Essencial para quem busca praticidade sem abrir mão de alta performance.</p>
                <p className="text-purple-electric font-semibold mt-6">⚠️ Produto original garantido. Venda proibida para menores de 18 anos.</p>
              </div>
            )}
            
            {activeTab === 'especificacoes' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex justify-between py-3 border-b border-white/5">
                  <span className="text-zinc-500">Marca</span>
                  <span className="text-white font-semibold">Vaiper Shop Padrão</span>
                </div>
                <div className="flex justify-between py-3 border-b border-white/5">
                  <span className="text-zinc-500">Categoria</span>
                  <span className="text-white font-semibold">{product.categoria}</span>
                </div>
                <div className="flex justify-between py-3 border-b border-white/5">
                  <span className="text-zinc-500">Origem</span>
                  <span className="text-white font-semibold">Importado (Original)</span>
                </div>
                <div className="flex justify-between py-3 border-b border-white/5">
                  <span className="text-zinc-500">Disponibilidade</span>
                  <span className="text-cyan-neon font-semibold">Pronta Entrega RJ</span>
                </div>
              </div>
            )}
          </div>
        </div>
        
      </div>
    </div>
  );
};

export default ProductDetails;
