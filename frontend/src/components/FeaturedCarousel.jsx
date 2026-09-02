import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Zap } from 'lucide-react';

const featuredProducts = [
  {
    id: 'ignite-400',
    nome: 'IGNITE V-400 MIX DUAL TANK',
    descricao: '40.000 PUFFS - DOIS SABORES',
    valorOriginal: 290.00,
    valor: 260.00,
    desconto: '10% OFF',
    imagem: '/images/IGNITE_V _400_.png',
  },
  {
    id: 'elfbar-turbo',
    nome: 'ELFBAR BC TURBO',
    descricao: '15.000 PUFFS - LANÇAMENTO',
    valorOriginal: 140.00,
    valor: 130.00,
    desconto: '7% OFF',
    imagem: '/images/ELFBAR_BC_TURBO.png',
  },
  {
    id: 'ignite-v250',
    nome: 'COMBO IGNITE V-250',
    descricao: '25.000 PUFFS',
    valorOriginal: 220.00,
    valor: 199.00,
    desconto: '9% OFF',
    imagem: '/images/LANÇAMENTO_COMBO_IGNITE V-250.png',
  },
  {
    id: 'ignite-v300',
    nome: 'COMBO IGNITE V-300',
    descricao: '30.000 PUFFS',
    valorOriginal: 250.00,
    valor: 229.00,
    desconto: '8% OFF',
    imagem: '/images/LANÇAMENTO_COMBO_IGNITE_V -300.png',
  }
];

const FeaturedCarousel = () => {
  const [timeLeft, setTimeLeft] = useState(7 * 3600 + 9 * 29); // 07:09:29

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <section className="w-full py-20 px-5 md:px-10 bg-[#0A0A0A] relative z-10 border-t border-white/5">
      
      {/* Background ambient glow */}
      <div className="absolute top-0 right-1/4 w-[500px] h-[500px] rounded-full bg-[#00E5FF]/5 blur-[150px] pointer-events-none"></div>

      <div className="max-w-7xl mx-auto">
        
        {/* 1. CABEÇALHO DA SEÇÃO (Centralizado e Elegante) */}
        <div className="flex flex-col items-center text-center mb-10 md:mb-14 relative z-10">
          
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#00E5FF]/10 border border-[#00E5FF]/30 text-[#00E5FF] text-[11px] font-bold tracking-widest uppercase mb-3">
            ⭐ OFERTAS EXCLUSIVAS
          </div>
          
          <h2 className="text-3xl md:text-5xl font-black font-display text-white tracking-tight">
            PRODUTOS EM <span className="text-transparent bg-clip-text bg-linear-to-r from-[#00E5FF] to-[#B026FF]">DESTAQUE</span>
          </h2>
          
          <p className="text-zinc-300 text-base md:text-lg leading-relaxed font-medium max-w-md mx-auto mt-3">
            Os pods e juices mais disputados com entrega expressa para hoje.
          </p>

          {/* Navigation Arrows (Desktop) */}
          <div className="hidden lg:flex items-center gap-3 absolute right-0 top-1/2 -translate-y-1/2">
            <button className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center text-white hover:bg-[#00E5FF]/10 hover:text-[#00E5FF] hover:border-[#00E5FF]/30 transition-all">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button className="w-10 h-10 rounded-full border border-white/10 flex items-center justify-center text-white hover:bg-[#00E5FF]/10 hover:text-[#00E5FF] hover:border-[#00E5FF]/30 transition-all">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 2. ESTRUTURA DO PRODUCT CARD (Grid 4 colunas Desktop, Carrossel Mobile) */}
        <div className="flex flex-row overflow-x-auto hide-scrollbar lg:grid lg:grid-cols-4 lg:overflow-visible scroll-smooth snap-x snap-proximity gap-5 lg:gap-6 pb-6 lg:pb-0 -mx-5 px-5 lg:mx-0 lg:px-0">
          
          {featuredProducts.map((prod) => (
            <div key={prod.id} className="snap-center shrink-0 w-[260px] md:w-[300px] lg:w-auto bg-[#18181B]/80 backdrop-blur-md border border-white/5 rounded-2xl p-4 flex flex-col justify-between transition-all duration-300 hover:border-[#00E5FF]/50 hover:shadow-[0_0_25px_rgba(0,229,255,0.15)] hover:-translate-y-1.5 group relative overflow-hidden">
              
              {/* Badge de Desconto / Tag */}
              <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-full bg-linear-to-r from-[#B026FF] to-[#7928CA] text-white text-[10px] font-bold tracking-wider uppercase shadow-md">
                {prod.desconto}
              </div>

              {/* Imagem do Produto */}
              <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-black/40 flex items-center justify-center mb-4">
                <img 
                  src={prod.imagem} 
                  alt={prod.nome} 
                  className="w-full h-full transition-transform duration-500 group-hover:scale-105 object-contain p-2" 
                />
              </div>

              {/* 3. HIERARQUIA DE TEXTO, PREÇO E BOTÃO */}
              <div className="flex flex-col grow">
                <h3 className="font-display font-bold text-sm md:text-base text-white line-clamp-1 group-hover:text-[#00E5FF] transition-colors">{prod.nome}</h3>
                <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">{prod.descricao}</p>
                
                {/* Bloco de Preço */}
                <div className="mt-3 mb-1 flex flex-col">
                  <span className="text-xs text-zinc-500 line-through">R$ {prod.valorOriginal.toFixed(2).replace('.', ',')}</span>
                  <span className="text-xl font-black text-[#00E5FF] font-display mt-0.5">R$ {prod.valor.toFixed(2).replace('.', ',')}</span>
                </div>
                
                {/* Botão CTA do Card */}
                <button className="w-full mt-3 py-3 rounded-xl bg-white/5 border border-white/10 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 group-hover:bg-[#00E5FF] group-hover:text-black group-hover:border-[#00E5FF] transition-all duration-300 shadow-sm mt-auto">
                  + Adicionar à Sacola
                </button>

                {/* 4. BARRA DE URGÊNCIA (Timer Relâmpago Elegante) */}
                <div className="mt-3 pt-2.5 border-t border-white/5 flex items-center justify-center gap-2 text-[11px] text-zinc-400 font-medium">
                  <Zap className="w-3.5 h-3.5 text-[#B026FF]" fill="#B026FF" />
                  <span>
                    Expira em: <span className="text-white font-mono font-bold">{formatTime(timeLeft)}</span>
                  </span>
                </div>
              </div>

            </div>
          ))}
          
        </div>
      </div>
    </section>
  );
};

export default FeaturedCarousel;
