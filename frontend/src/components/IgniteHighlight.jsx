import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const IgniteHighlight = () => {
  const containerRef = useRef(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // Fade in & parallax effect on scroll
      gsap.from('.highlight-content', {
        y: 100,
        opacity: 0,
        duration: 1,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: containerRef.current,
          start: 'top 80%',
        }
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  return (
    <section ref={containerRef} className="w-full py-24 md:py-32 px-5 md:px-10 bg-[#0A0A0A] relative overflow-hidden flex flex-col md:flex-row items-center gap-12 z-10 border-t border-b border-white/5">
      
      {/* Background Texture */}
      <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.15) 1px, transparent 0)", backgroundSize: "24px 24px" }}></div>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-cyan-neon/10 rounded-full blur-[150px] pointer-events-none"></div>

      {/* Floating Cards (Reference: Slide 7 cardStackCycle) */}
      <div className="w-full md:w-1/2 flex justify-center highlight-content perspective-1000">
        <style>
          {`
            @keyframes cardStackCycle {
              0%, 25% { transform: translateY(0) scale(1); z-index: 30; opacity: 1; filter: blur(0px); }
              33%, 58% { transform: translateY(-40px) scale(0.85); z-index: 10; opacity: 0.5; filter: blur(2px); }
              66%, 91% { transform: translateY(-20px) scale(0.92); z-index: 20; opacity: 0.75; filter: blur(1px); }
              100% { transform: translateY(0) scale(1); z-index: 30; opacity: 1; filter: blur(0px); }
            }
            @media (min-width: 768px) {
              @keyframes cardStackCycle {
                0%, 25% { transform: translateY(0) scale(1); z-index: 30; opacity: 1; filter: blur(0px); }
                33%, 58% { transform: translateY(-60px) scale(0.85); z-index: 10; opacity: 0.5; filter: blur(2px); }
                66%, 91% { transform: translateY(-30px) scale(0.92); z-index: 20; opacity: 0.75; filter: blur(1px); }
                100% { transform: translateY(0) scale(1); z-index: 30; opacity: 1; filter: blur(0px); }
              }
            }
          `}
        </style>
        <div className="relative w-full max-w-[280px] md:max-w-[350px] aspect-[4/5] perspective-1000 mt-10 md:mt-0">
          
          {/* Card 3 - Ignite V-250 */}
          <div className="absolute inset-0 w-full h-full rounded-2xl bg-[#1E1E1E] border border-white/10 p-6 shadow-2xl flex flex-col justify-between overflow-hidden" style={{ animation: 'cardStackCycle 12s infinite ease-in-out', animationDelay: '-8s' }}>
            <img src="/images/LANÇAMENTO_COMBO_IGNITE V-250.png" alt="Ignite V-250" className="absolute inset-0 w-full h-full object-contain p-4 z-0 drop-shadow-2xl" />
            <div className="relative z-10 flex justify-between items-start">
              <span className="bg-white/10 text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase">Ignite</span>
            </div>
            <div className="relative z-10 bg-black/60 backdrop-blur-md p-4 rounded-xl border border-white/5">
              <div className="text-white font-display font-bold">COMBO IGNITE V-250</div>
              <div className="text-cyan-neon font-mono text-xs mt-1">25.000 Puffs</div>
            </div>
          </div>

          {/* Card 2 - Ignite V-300 */}
          <div className="absolute inset-0 w-full h-full rounded-2xl bg-[#1E1E1E] border border-white/10 p-6 shadow-2xl flex flex-col justify-between overflow-hidden" style={{ animation: 'cardStackCycle 12s infinite ease-in-out', animationDelay: '-4s' }}>
            <img src="/images/LANÇAMENTO_COMBO_IGNITE_V -300.png" alt="Ignite V-300" className="absolute inset-0 w-full h-full object-contain p-4 z-0 drop-shadow-2xl" />
            <div className="relative z-10 flex justify-between items-start">
              <span className="bg-white/10 text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase">Lançamento</span>
            </div>
            <div className="relative z-10 bg-black/60 backdrop-blur-md p-4 rounded-xl border border-white/5">
              <div className="text-white font-display font-bold">COMBO IGNITE V-300</div>
              <div className="text-purple-electric font-mono text-xs mt-1">30.000 Puffs</div>
            </div>
          </div>

          {/* Card 1 - Combo Ignite 155 */}
          <div className="absolute inset-0 w-full h-full rounded-2xl bg-[#1E1E1E] border border-cyan-neon/30 p-6 shadow-2xl flex flex-col justify-between overflow-hidden" style={{ animation: 'cardStackCycle 12s infinite ease-in-out', animationDelay: '0s' }}>
            <img src="/images/LANÇAMENTO_COMBO_IGNITE_V-155.png" alt="Combo Ignite" className="absolute inset-0 w-full h-full object-contain p-4 z-0 drop-shadow-2xl" />
            <div className="relative z-10 flex justify-between items-start">
              <span className="bg-cyan-neon text-black text-[10px] font-bold px-3 py-1 rounded-full uppercase shadow-[0_0_10px_rgba(0,229,255,0.5)]">Mais Vendido</span>
            </div>
            <div className="relative z-10 bg-black/80 backdrop-blur-md p-4 rounded-xl border border-white/10 shadow-lg">
              <div className="text-white font-display font-bold text-lg">COMBO IGNITE V-155</div>
              <div className="text-cyan-neon font-mono text-sm mt-1">15.500 Puffs</div>
            </div>
          </div>

        </div>
      </div>

      {/* Text Content */}
      <div className="w-full md:w-1/2 flex flex-col items-center md:items-start text-center md:text-left highlight-content relative z-10">
        <h2 className="text-5xl md:text-7xl font-black font-display tracking-tighter text-white mb-4 leading-[0.9]">
          Premium<br/>
          <span className="text-transparent bg-clip-text bg-linear-to-r from-cyan-neon to-purple-electric">Experience</span>
        </h2>
        <p className="text-zinc-300 text-base md:text-lg leading-relaxed font-medium max-w-md mb-8 border-l-2 border-cyan-neon pl-4">
          A marca mais desejada do mercado. Descubra a potência e o design exclusivo da nova linha Ignite V-Series. Combos exclusivos e edições limitadas.
        </p>
        
        {/* Animated Marquee / Infinite Loop Text */}
        <div className="w-full max-w-sm overflow-hidden relative py-4 border-y border-white/10 mb-8">
          <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-[#0A0A0A] to-transparent z-10"></div>
          <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#0A0A0A] to-transparent z-10"></div>
          <div className="flex w-[200%] animate-[marquee_15s_linear_infinite]">
            <div className="flex justify-around w-1/2 text-neutral-500 font-display font-bold uppercase tracking-widest text-xs">
              <span>Original 100%</span>
              <span className="text-purple-electric">•</span>
              <span>Lançamentos</span>
              <span className="text-cyan-neon">•</span>
            </div>
            <div className="flex justify-around w-1/2 text-neutral-500 font-display font-bold uppercase tracking-widest text-xs">
              <span>Original 100%</span>
              <span className="text-purple-electric">•</span>
              <span>Lançamentos</span>
              <span className="text-cyan-neon">•</span>
            </div>
          </div>
          <style>
            {`
              @keyframes marquee {
                0% { transform: translateX(0); }
                100% { transform: translateX(-50%); }
              }
            `}
          </style>
        </div>

        <button className="group relative overflow-hidden inline-flex justify-center items-center py-[2px] px-[2px] rounded-full active:scale-95 transition-all">
          <span className="absolute inset-0 rounded-full bg-linear-to-r from-cyan-neon to-purple-electric transition-opacity duration-300"></span>
          <span className="flex items-center justify-center w-full h-full bg-[#0A0A0A] text-white group-hover:text-cyan-neon font-bold font-display text-xs md:text-sm uppercase tracking-widest py-3 px-8 rounded-full relative z-10 transition-colors duration-300 gap-2">
            Ver Linha Ignite
            <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </span>
        </button>
      </div>
    </section>
  );
};

export default IgniteHighlight;
