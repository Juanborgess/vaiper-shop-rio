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
      {/* Injeção de Schema FAQPage para SEO no Google */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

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
          Onde Entregamos seu Pod no RJ
        </h2>
        <p className="text-zinc-400 text-sm md:text-base leading-relaxed max-w-3xl mb-8">
          A Vaiper Shop Rio conta com base de motoboys estratégicos cobrindo as principais zonas da capital fluminense. 
          Confira alguns dos bairros atendidos com frete expresso:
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
            Perguntas sobre Delivery de Pod e Vape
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
        <div className="mt-14 pt-10 border-t border-white/5 space-y-6">
          <div className="text-center">
            <h3 className="text-zinc-300 font-display font-bold text-sm md:text-base uppercase tracking-wider mb-1">
              Como Nossos Clientes Encontram a Vaiper Shop no Rio de Janeiro
            </h3>
            <p className="text-zinc-500 text-xs">
              Pesquisas frequentes de quem busca entrega rápida, originalidade e o melhor atendimento do RJ:
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
            {/* Bloco 1: Buscas por Urgência e Local */}
            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-xl">
              <h4 className="text-cyan-neon font-bold text-xs uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Clock size={14} /> Buscas de Urgência & Bairros
              </h4>
              <ul className="text-xs text-zinc-400 space-y-1.5">
                <li>• onde comprar pod rj hoje pronta entrega</li>
                <li>• delivery de vape barra da tijuca em 1h</li>
                <li>• pod descartavel perto de mim rio de janeiro</li>
                <li>• vape entrega rapida recreio dos bandeirantes</li>
                <li>• pod copacabana, ipanema e leblon motoboy</li>
                <li>• entrega de pod botafogo, flamengo e tijuca</li>
                <li>• delivery de pod 24 horas rio de janeiro</li>
              </ul>
            </div>

            {/* Bloco 2: Marcas e Produtos */}
            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-xl">
              <h4 className="text-purple-electric font-bold text-xs uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Zap size={14} /> Marcas & Modelos Mais Procurados
              </h4>
              <ul className="text-xs text-zinc-400 space-y-1.5">
                <li>• pod ignite v80 / v150 / v250 / v300 rj</li>
                <li>• elfbar 10.000, 20.000 e 40.000 puffs rj</li>
                <li>• cigarro eletronico recarregavel com refil</li>
                <li>• essencia salt nicotine nasty juice e blvk</li>
                <li>• nicotine pouches zyn 6mg e velo 20mg rj</li>
                <li>• pod descartavel maskking 50.000 puffs</li>
                <li>• caneta pod descartavel com visor digital</li>
              </ul>
            </div>

            {/* Bloco 3: Sinônimos e Variações Populares */}
            <div className="bg-white/[0.02] border border-white/5 p-4 rounded-xl">
              <h4 className="text-green-400 font-bold text-xs uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Award size={14} /> Sinônimos & Termos Populares
              </h4>
              <ul className="text-xs text-zinc-400 space-y-1.5">
                <li>• vaper rj / veip rj / veiper entrega</li>
                <li>• vaporizador de essencia rio de janeiro</li>
                <li>• comprar pod pelo whatsapp rj</li>
                <li>• tabacaria delivery barra e zona sul rj</li>
                <li>• loja de cigarro eletronico confiavel rj</li>
                <li>• sedas raw, piteiras e dichavador rj</li>
                <li>• narguile, carvao e essencias rio de janeiro</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default LocalSEOSection;
