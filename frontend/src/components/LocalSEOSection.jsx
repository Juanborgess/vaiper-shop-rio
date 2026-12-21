import React, { useState } from 'react';
import { Truck, ShieldCheck, CreditCard, MessageCircle, ChevronDown, MapPin, Zap, Clock, Award } from 'lucide-react';

const faqs = [
  {
    pergunta: "Onde comprar Pod Descartável e Vape no Rio de Janeiro com entrega rápida hoje?",
    resposta: "Na Vaiper Shop Rio você compra Pod Descartável, Vape e Cigarro Eletrônico com entrega expressa via motoboy particular no mesmo dia! Despachamos para a Barra da Tijuca, Recreio dos Bandeirantes, Zona Sul (Copacabana, Ipanema, Leblon, Botafogo) e Centro do RJ em até 60 a 90 minutos após a confirmação no WhatsApp."
  },
  {
    pergunta: "Como pedir Pod e Cigarro Eletrônico pelo WhatsApp na Barra da Tijuca e Zona Sul?",
    resposta: "É super simples: basta escolher os sabores e modelos (Ignite, Elfbar, Nasty, etc.) aqui no nosso site, preencher seu endereço e clicar em 'Enviar Pedido para o WhatsApp'. Nosso atendente já recebe a lista completa, calcula seu frete e despacha com o motoboy para entrega imediata."
  },
  {
    pergunta: "Os Pods Ignite, Elfbar e Juices são 100% originais e lacrados?",
    resposta: "Sim, garantia total de originalidade! Todos os nossos produtos vêm de distribuidores homologados, 100% lacrados com selo holográfico e código QR de verificação de autenticidade nos sites oficiais da Ignite, Elfbar, Oxbar, Nasty e demais marcas."
  },
  {
    pergunta: "Quais bairros do Rio de Janeiro têm entrega expressa de Pod via motoboy?",
    resposta: "Cobrimos com motoboys exclusivos: Barra da Tijuca, Recreio dos Bandeirantes, Jardim Oceânico, Joá, São Conrado, Leblon, Ipanema, Arpoador, Copacabana, Leme, Botafogo, Humaitá, Flamengo, Catete, Glória, Laranjeiras, Cosme Velho, Gávea, Jardim Botânico, Lagoa, Tijuca, Grajaú, Centro, Cidade Nova, Jacarepaguá, Anil, Freguesia e Curicica."
  },
  {
    pergunta: "Quais são as formas de pagamento para comprar Vape no RJ?",
    resposta: "Trabalhamos com PIX (com desconto e aprovação imediata), Cartão de Crédito e Cartão de Débito direto na maquininha levada pelo motoboy no ato da entrega, além de Dinheiro em espécie (com troco facilitado)."
  },
  {
    pergunta: "Vocês vendem Nicotine Pouches (Zyn, Velo, Pablo), Essências e Sedas?",
    resposta: "Sim! Além de pods descartáveis de 5.000 a 50.000 puffs, nosso catálogo conta com Nicotine Pouches (Zyn 6mg, Velo 17mg/20mg, Pablo 50mg), essências Salt Nicotine (Nasty Juice, BLVK), coils, sedas King Size, piteiras e acessórios completos de tabacaria."
  }
];

const bairrosDestaque = [
  "Barra da Tijuca", "Recreio dos Bandeirantes", "Jardim Oceânico", "São Conrado",
  "Leblon", "Ipanema", "Copacabana", "Botafogo", "Flamengo", "Laranjeiras",
  "Gávea", "Jardim Botânico", "Lagoa", "Tijuca", "Centro do RJ", "Jacarepaguá"
];

const LocalSEOSection = () => {
  const [openFaqIndex, setOpenFaqIndex] = useState(null);

  const toggleFaq = (idx) => {
    setOpenFaqIndex(openFaqIndex === idx ? null : idx);
  };

  // Schema FAQPage estruturado para rich snippets do Google
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqs.map((f) => ({
      "@type": "Question",
      "name": f.pergunta,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": f.resposta
      }
    }))
  };

  return (
    <section className="relative z-20 py-16 px-4 md:px-8 max-w-7xl mx-auto border-t border-white/5">
      {/* Grid de Diferenciais de Tráfego e Confiança */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-16">
        <div className="bg-surface-dark/60 border border-white/5 p-6 rounded-2xl backdrop-blur-sm hover:border-cyan-neon/40 transition-all duration-300">
          <div className="w-12 h-12 rounded-xl bg-cyan-neon/10 border border-cyan-neon/20 flex items-center justify-center text-cyan-neon mb-4">
            <Zap size={24} />
          </div>
          <h3 className="text-white font-display font-bold text-lg uppercase tracking-wide mb-2">Delivery Express no RJ</h3>
          <p className="text-zinc-400 text-sm leading-relaxed">
            Entrega via motoboy particular em até 1 hora na Barra, Recreio, Zona Sul e Centro.
          </p>
        </div>

        <div className="bg-surface-dark/60 border border-white/5 p-6 rounded-2xl backdrop-blur-sm hover:border-purple-electric/40 transition-all duration-300">
          <div className="w-12 h-12 rounded-xl bg-purple-electric/10 border border-purple-electric/20 flex items-center justify-center text-purple-electric mb-4">
            <ShieldCheck size={24} />
          </div>
          <h3 className="text-white font-display font-bold text-lg uppercase tracking-wide mb-2">100% Autêntico</h3>
          <p className="text-zinc-400 text-sm leading-relaxed">
            Pods lacrados com selo e QR Code de autenticação oficial dos fabricantes.
          </p>
        </div>

        <div className="bg-surface-dark/60 border border-white/5 p-6 rounded-2xl backdrop-blur-sm hover:border-cyan-neon/40 transition-all duration-300">
          <div className="w-12 h-12 rounded-xl bg-cyan-neon/10 border border-cyan-neon/20 flex items-center justify-center text-cyan-neon mb-4">
            <CreditCard size={24} />
          </div>
          <h3 className="text-white font-display font-bold text-lg uppercase tracking-wide mb-2">Pagamento Seguro</h3>
          <p className="text-zinc-400 text-sm leading-relaxed">
            Pague via PIX ou no Cartão de Crédito/Débito direto com o entregador no recebimento.
          </p>
        </div>

        <div className="bg-surface-dark/60 border border-white/5 p-6 rounded-2xl backdrop-blur-sm hover:border-green-500/40 transition-all duration-300">
          <div className="w-12 h-12 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400 mb-4">
            <MessageCircle size={24} />
          </div>
          <h3 className="text-white font-display font-bold text-lg uppercase tracking-wide mb-2">Suporte VIP</h3>
          <p className="text-zinc-400 text-sm leading-relaxed">
            Atendimento humanizado e ágil no WhatsApp para tirar dúvidas e acompanhar sua entrega.
          </p>
        </div>
      </div>

      {/* Regiões Atendidas no Rio de Janeiro */}
      <div className="bg-[#121212]/90 border border-white/10 rounded-3xl p-6 md:p-10 mb-16 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-neon/5 rounded-full blur-3xl pointer-events-none"></div>
        <div className="flex items-center gap-3 text-cyan-neon mb-4 font-bold text-xs md:text-sm tracking-widest uppercase">
          <MapPin size={18} />
          <span>Cobertura Expressa no Rio de Janeiro</span>
        </div>
        <h2 className="text-2xl md:text-4xl font-display font-black text-white uppercase tracking-tight mb-4">
          Bairros Atendidos com Entrega no Mesmo Dia
        </h2>
        <p className="text-zinc-400 text-sm md:text-base leading-relaxed max-w-3xl mb-8">
          A Vaiper Shop Rio conta com base de motoboys estratégicos cobrindo as principais zonas da capital fluminense. 
          Confira alguns dos bairros atendidos com frete expresso para Leblon, Ipanema, Copacabana, Gávea, São Conrado, Jardim Botânico, Olegário Maciel, Barra da Tijuca, Recreio dos Bandeirantes e Zona Sul RJ.
        </p>

        <div className="flex flex-wrap gap-2.5">
          {bairrosDestaque.map((bairro, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-zinc-300 text-xs md:text-sm hover:border-cyan-neon/50 hover:text-white transition-colors"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-neon"></span>
              {bairro}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-cyan-neon/10 border border-cyan-neon/30 text-cyan-neon text-xs md:text-sm font-semibold">
            + e bairros vizinhos
          </span>
        </div>
      </div>

      {/* Accordion FAQ (Perguntas Frequentes) */}
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-cyan-neon text-xs font-bold uppercase tracking-widest mb-3">
            Dúvidas Frequentes
          </div>
          <h2 className="text-2xl md:text-4xl font-display font-black text-white uppercase tracking-tight">
            Dúvidas Frequentes sobre Pedidos e Entregas
          </h2>
          <p className="text-zinc-400 text-sm md:text-base mt-2">
            Tudo o que você precisa saber sobre prazos, marcas, pagamento e atendimento no RJ.
          </p>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={idx}
                className={`border rounded-2xl transition-all duration-300 overflow-hidden ${
                  isOpen ? 'bg-surface-dark border-cyan-neon/50 shadow-lg shadow-cyan-neon/5' : 'bg-surface-dark/40 border-white/5 hover:border-white/15'
                }`}
              >
                <button
                  onClick={() => toggleFaq(idx)}
                  className="w-full text-left p-5 md:p-6 flex items-center justify-between gap-4 font-semibold text-white focus:outline-none cursor-pointer"
                  aria-expanded={isOpen}
                >
                  <span className="text-sm md:text-base pr-2">{faq.pergunta}</span>
                  <div className={`p-1 rounded-full bg-white/5 border border-white/10 text-zinc-400 transition-transform duration-300 shrink-0 ${isOpen ? 'rotate-180 text-cyan-neon border-cyan-neon/30' : ''}`}>
                    <ChevronDown size={18} />
                  </div>
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 md:px-6 md:pb-6 text-zinc-400 text-sm md:text-base leading-relaxed border-t border-white/5 pt-4">
                    {faq.resposta}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Categorias de Buscas Reais do Usuário no RJ (SEO Semântico Avançado) */}
        <div className="mt-14 pt-10 border-t border-white/5 space-y-8">
          
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-3xl font-display font-black text-white uppercase tracking-tight mb-4">
              Delivery Expresso via Motoboy no Rio de Janeiro
            </h2>
            <p className="text-zinc-400 text-sm md:text-base leading-relaxed max-w-3xl mx-auto">
              Somos especialistas em <strong className="text-white">entrega rápida</strong> e <strong className="text-white">delivery de tabacaria</strong>. Se você quer <strong className="text-white">pedir pelo WhatsApp</strong> com um <strong className="text-white">motoboy expresso</strong> para <strong className="text-white">pronta entrega</strong>, o melhor lugar para <strong className="text-white">comprar no Leblon</strong> e em toda a Zona Sul é aqui.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 text-left">
            <div className="bg-white/[0.02] border border-white/5 p-6 rounded-xl">
              <h2 className="text-purple-electric font-display font-black text-lg md:text-xl uppercase tracking-tight mb-4">
                Nossos Produtos: Sedas, Artigos de Tabacaria e Conveniência
              </h2>
              <h3 className="text-zinc-300 font-bold text-sm md:text-base uppercase tracking-wider mb-2">
                Artigos Importados, Charutos, Isqueiros e Cuias
              </h3>
              <p className="text-xs md:text-sm text-zinc-400 leading-relaxed mb-4">
                Além de <strong className="text-zinc-300">vape rio de janeiro</strong> e <strong className="text-zinc-300">pod descartável leblon</strong>, oferecemos um catálogo completo de <strong className="text-zinc-300">essências, juicers, sedas premium, piteiras, charutos, artigos de conveniência</strong> e muito mais. Tudo 100% autêntico e com disponibilidade imediata.
              </p>
            </div>

            <div className="bg-white/[0.02] border border-white/5 p-6 rounded-xl">
              <h2 className="text-cyan-neon font-display font-black text-lg md:text-xl uppercase tracking-tight mb-4">
                Unidades Zona Sul (Leblon) & Barra da Tijuca
              </h2>
              <h3 className="text-zinc-300 font-bold text-sm md:text-base uppercase tracking-wider mb-2">
                Entrega rápida em Leblon, Ipanema, Copacabana e Botafogo
              </h3>
              <h3 className="text-zinc-300 font-bold text-sm md:text-base uppercase tracking-wider mb-4">
                Base na Barra da Tijuca (Av. Armando Lombardi) & Recreio
              </h3>
              <p className="text-xs md:text-sm text-zinc-400 leading-relaxed mb-4">
                Operação com duas bases logísticas no Rio de Janeiro garantindo entrega expressa na Zona Sul e Zona Oeste com garantia de procedência da Vaiper Shop Rio.
              </p>
              <div className="flex flex-wrap gap-3 text-xs font-bold">
                <a
                  href="https://share.google/gjmeRG8f1OIGYOBAX"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cyan-neon hover:underline"
                >
                  Google Zona Sul (Leblon) ↗
                </a>
                <a
                  href="https://share.google/AtQgGxRt2ijIW0Wns"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-purple-electric hover:underline"
                >
                  Google Barra da Tijuca ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default LocalSEOSection;
