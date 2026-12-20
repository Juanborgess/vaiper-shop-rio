import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, Compass, CheckCircle2, X, Sparkles } from 'lucide-react';
import { GUIDE_MODULES } from '../data/adminGuideData';

const HIGHLIGHT_ATTR = 'data-tour-highlighted';

const AdminGuidedTour = ({ isOpen, stepIndex, onStepChange, onClose, onFinish }) => {
  const step = GUIDE_MODULES[stepIndex] || GUIDE_MODULES[0];
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= GUIDE_MODULES.length - 1;

  useEffect(() => {
    const clearHighlights = () => {
      document.querySelectorAll(`[${HIGHLIGHT_ATTR}]`).forEach((el) => {
        el.removeAttribute(HIGHLIGHT_ATTR);
        el.classList.remove(
          'ring-2',
          'ring-cyan-neon',
          'shadow-[0_0_24px_rgba(0,229,255,0.35)]',
          'bg-cyan-neon/15',
          'text-cyan-neon'
        );
      });
    };

    if (!isOpen || !step) {
      clearHighlights();
      return undefined;
    }

    clearHighlights();

    const navTarget = document.querySelector(`[data-tour-nav="${step.route}"]`);
    if (navTarget) {
      navTarget.setAttribute(HIGHLIGHT_ATTR, 'true');
      navTarget.classList.add('ring-2', 'ring-cyan-neon', 'shadow-[0_0_24px_rgba(0,229,255,0.35)]');
      navTarget.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    return clearHighlights;
  }, [isOpen, step]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && stepIndex < GUIDE_MODULES.length - 1) {
        onStepChange(stepIndex + 1);
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        onStepChange(stepIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stepIndex, onClose, onStepChange]);

  if (!isOpen || !step) return null;

  const progressPct = Math.round(((stepIndex + 1) / GUIDE_MODULES.length) * 100);

  return (
    <div
      className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-[430px] z-[140] bg-eerie-black/95 backdrop-blur-xl border border-cyan-neon/40 rounded-2xl shadow-[0_18px_60px_rgba(0,0,0,0.75)] overflow-hidden"
      role="dialog"
      aria-label="Tour Guiado Vaiper Admin"
    >
      <div className="h-1.5 w-full bg-white/10">
        <div
          className="h-full bg-gradient-to-r from-cyan-neon to-purple-electric transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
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
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            title="Fechar tour (Esc)"
            aria-label="Fechar tour"
          >
            <X size={16} />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">{step.tourText}</p>

        <div className="flex items-start gap-2 rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2.5">
          <Sparkles size={14} className="text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-neutral-300 leading-snug">{step.tourTip}</p>
        </div>

        {/* Dots de salto rápido */}
        <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
          {GUIDE_MODULES.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onStepChange(idx)}
              title={m.title}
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

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <button
            type="button"
            onClick={() => onStepChange(stepIndex - 1)}
            disabled={isFirst}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider bg-white/5 hover:bg-white/10 text-neutral-200 border border-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <ChevronLeft size={14} />
            Anterior
          </button>

          {isLast ? (
            <button
              type="button"
              onClick={onFinish}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-emerald-400 hover:bg-emerald-300 text-eerie-black transition-colors cursor-pointer"
            >
              <CheckCircle2 size={14} />
              Concluir Tour
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStepChange(stepIndex + 1)}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-cyan-neon hover:bg-cyan-400 text-eerie-black transition-colors cursor-pointer"
            >
              Próximo
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminGuidedTour;
