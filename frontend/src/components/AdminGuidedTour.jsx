import { useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  CheckCircle2,
  X,
  Sparkles,
  Minimize2,
  Play,
  RotateCcw,
} from 'lucide-react';
import { GUIDE_MODULES } from '../data/adminGuideData';

const HIGHLIGHT_ATTR = 'data-tour-highlighted';

const AdminGuidedTour = ({
  isOpen,
  isMinimized,
  stepIndex,
  onStepChange,
  onMinimize,
  onResume,
  onRestart,
  onClose,
  onFinish,
}) => {
  const step = GUIDE_MODULES[stepIndex] || GUIDE_MODULES[0];
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= GUIDE_MODULES.length - 1;

  useEffect(() => {
    const clearHighlights = () => {
      document.querySelectorAll(`[${HIGHLIGHT_ATTR}]`).forEach((el) => {
        el.removeAttribute(HIGHLIGHT_ATTR);
        el.classList.remove('ring-2', 'ring-cyan-neon', 'shadow-[0_0_24px_rgba(0,229,255,0.35)]');
      });
    };

    if (!isOpen || !step) {
      clearHighlights();
      return undefined;
    }

    clearHighlights();

    const targetRoute = step.navRoute || step.route;
    const navTarget = document.querySelector(`[data-tour-nav="${targetRoute}"]`);
    if (navTarget) {
      navTarget.setAttribute(HIGHLIGHT_ATTR, 'true');
      navTarget.classList.add('ring-2', 'ring-cyan-neon', 'shadow-[0_0_24px_rgba(0,229,255,0.35)]');
      navTarget.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    return clearHighlights;
  }, [isOpen, step]);

  useEffect(() => {
    if (!isOpen || isMinimized) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onMinimize();
      } else if (e.key === 'ArrowRight' && stepIndex < GUIDE_MODULES.length - 1) {
        onStepChange(stepIndex + 1);
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        onStepChange(stepIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isMinimized, stepIndex, onMinimize, onStepChange]);

  if (!isOpen || !step) return null;

  const progressPct = Math.round(((stepIndex + 1) / GUIDE_MODULES.length) * 100);

  if (isMinimized) {
    return (
      <div
        className="fixed bottom-4 right-4 left-4 sm:left-auto z-[140] flex items-center justify-between sm:justify-start gap-2.5 bg-eerie-black/95 backdrop-blur-xl border border-cyan-neon/50 rounded-2xl px-3.5 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.75)]"
        role="region"
        aria-label="Tour Guiado Minimizado"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-1.5 rounded-lg bg-cyan-neon/15 text-cyan-neon shrink-0">
            <Compass size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-widest text-cyan-neon">
              Tour pausado · {stepIndex + 1}/{GUIDE_MODULES.length}
            </p>
            <p className="text-xs font-bold text-white truncate max-w-[170px] sm:max-w-[220px]">
              {step.title}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onResume}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-cyan-neon hover:bg-cyan-400 text-eerie-black text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
          >
            <Play size={12} fill="currentColor" />
            Retomar
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Fechar tour (salva onde parou)"
            aria-label="Fechar tour"
          >
            <X size={15} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[450px] max-h-[82dvh] flex flex-col z-[140] bg-eerie-black/95 backdrop-blur-xl border border-cyan-neon/40 rounded-2xl shadow-[0_18px_60px_rgba(0,0,0,0.82)] overflow-hidden"
      role="dialog"
      aria-label="Tour Guiado Vaiper Admin"
    >
      <div className="h-1.5 w-full bg-white/10 shrink-0">
        <div
          className="h-full bg-gradient-to-r from-cyan-neon to-purple-electric transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="px-4 pt-3.5 pb-2.5 sm:px-5 border-b border-white/10 flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="p-1.5 rounded-lg bg-cyan-neon/15 border border-cyan-neon/30 text-cyan-neon shrink-0">
            <Compass size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-cyan-neon">
              Tour Guiado · Passo {stepIndex + 1} de {GUIDE_MODULES.length}
            </p>
            <h3 className="text-sm sm:text-base font-black text-white truncate">{step.tourTitle}</h3>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {stepIndex > 0 && (
            <button
              type="button"
              onClick={onRestart}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-cyan-neon hover:bg-white/10 transition-colors cursor-pointer"
              title="Recomeçar do Passo 1"
              aria-label="Recomeçar do Passo 1"
            >
              <RotateCcw size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={onMinimize}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-cyan-neon hover:bg-white/10 transition-colors cursor-pointer"
            title="Minimizar para testar esta tela (Esc)"
            aria-label="Minimizar tour"
          >
            <Minimize2 size={15} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="Fechar tour (seu progresso fica salvo)"
            aria-label="Fechar tour"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="px-4 py-3.5 sm:px-5 space-y-3 overflow-y-auto flex-1">
        <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">{step.tourText}</p>

        <div className="rounded-xl bg-surface-dark/90 border border-white/10 p-3 space-y-2">
          <p className="text-[10px] font-black uppercase tracking-widest text-neutral-400">
            Todas as funções desta área
          </p>
          <ul className="space-y-1.5">
            {step.bullets.map((bullet, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs text-neutral-300 leading-snug">
                <CheckCircle2 size={13} className="text-cyan-neon shrink-0 mt-0.5" />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2.5">
          <Sparkles size={14} className="text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-100/90 leading-snug">{step.tourTip}</p>
        </div>

        <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
          {GUIDE_MODULES.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onStepChange(idx)}
              title={`${idx + 1}. ${m.title}`}
              aria-label={`Ir para passo ${idx + 1}: ${m.title}`}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === stepIndex
                  ? 'w-6 bg-cyan-neon'
                  : idx < stepIndex
                    ? 'w-2 bg-cyan-neon/45 hover:bg-cyan-neon/80'
                    : 'w-2 bg-white/15 hover:bg-white/35'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="px-4 py-3 sm:px-5 border-t border-white/10 bg-black/30 flex items-center justify-between gap-2 shrink-0 flex-wrap sm:flex-nowrap">
        <button
          type="button"
          onClick={() => onStepChange(stepIndex - 1)}
          disabled={isFirst}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-white/5 hover:bg-white/10 text-neutral-200 border border-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <ChevronLeft size={14} />
          Anterior
        </button>

        <button
          type="button"
          onClick={onMinimize}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider bg-white/5 hover:bg-cyan-neon/15 text-cyan-neon border border-cyan-neon/30 transition-colors cursor-pointer"
          title="Recolhe o card para você mexer nesta página e retomar exatamente daqui depois"
        >
          <Minimize2 size={13} />
          Testar Tela
        </button>

        {isLast ? (
          <button
            type="button"
            onClick={onFinish}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-400 hover:bg-emerald-300 text-eerie-black transition-colors cursor-pointer"
          >
            <CheckCircle2 size={14} />
            Concluir
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onStepChange(stepIndex + 1)}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-cyan-neon hover:bg-cyan-400 text-eerie-black transition-colors cursor-pointer"
          >
            Próximo
            <ChevronRight size={14} />
          </button>
        )}
      </div>
    </div>
  );
};

export default AdminGuidedTour;
