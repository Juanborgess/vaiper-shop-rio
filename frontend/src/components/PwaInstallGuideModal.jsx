import { useState } from 'react';
import { X, Download, Smartphone, Monitor, Apple, Terminal, BellRing, CheckCircle2 } from 'lucide-react';
import { PWA_OS_GUIDES } from '../data/pwaInstallGuides';
import { detectPlatformFamily } from '../utils/pushNotifications';

const OS_ICONS = {
  android: Smartphone,
  ios: Apple,
  windows: Monitor,
  macos: Apple,
  linux: Terminal,
};

const PwaInstallGuideModal = ({
  isOpen,
  onClose,
  initialOs = null,
  canNativeInstall = false,
  onNativeInstall,
}) => {
  const detected = detectPlatformFamily();
  const [selectedOs, setSelectedOs] = useState(initialOs || detected);

  if (!isOpen) return null;

  const activeOs = initialOs && PWA_OS_GUIDES.some((g) => g.id === initialOs) ? selectedOs : selectedOs;
  const currentGuide = PWA_OS_GUIDES.find((g) => g.id === activeOs) || PWA_OS_GUIDES[0];

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-eerie-black border border-white/10 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 w-full max-w-xl shadow-2xl relative max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5"
          aria-label="Fechar"
        >
          <X size={20} />
        </button>

        <div className="pr-8 space-y-1 mb-4">
          <h3 className="text-lg sm:text-xl font-display font-black uppercase tracking-wider text-white flex items-center gap-2">
            <Download className="text-cyan-neon shrink-0" size={22} />
            Instalar Vaiper Admin (PWA)
          </h3>
          <p className="text-xs text-neutral-400">
            Instale o painel como aplicativo nativo em qualquer dispositivo para receber notificações mesmo fechado.
          </p>
        </div>

        {canNativeInstall && (
          <div className="mb-4 p-3.5 rounded-2xl bg-cyan-neon/10 border border-cyan-neon/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-cyan-50">
              <b>Instalação rápida disponível neste navegador!</b> Clique ao lado para instalar direto em 1 segundo.
            </div>
            <button
              type="button"
              onClick={onNativeInstall}
              className="px-4 py-2.5 rounded-xl bg-cyan-neon hover:bg-cyan-400 text-eerie-black font-black text-xs uppercase tracking-wider shrink-0 cursor-pointer"
            >
              Instalar Agora
            </button>
          </div>
        )}

        {/* Seletor dos 5 Sistemas */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-4">
          {PWA_OS_GUIDES.map((g) => {
            const Icon = OS_ICONS[g.id] || Monitor;
            const active = currentGuide.id === g.id;
            const isDetected = g.id === detected;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedOs(g.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors shrink-0 cursor-pointer ${
                  active
                    ? 'bg-cyan-neon text-eerie-black border-cyan-neon'
                    : 'bg-surface-dark text-neutral-300 border-white/10 hover:text-white'
                }`}
              >
                <Icon size={14} />
                <span>{g.label}</span>
                {isDetected && (
                  <span
                    className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-black ${
                      active ? 'bg-black/20 text-eerie-black' : 'bg-cyan-neon/15 text-cyan-neon'
                    }`}
                  >
                    Seu
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Passo a passo do SO selecionado */}
        <div className="bg-surface-dark border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-black text-white uppercase tracking-wide">{currentGuide.label}</span>
            <span className="text-[11px] font-semibold text-cyan-neon bg-cyan-neon/10 border border-cyan-neon/25 px-2.5 py-0.5 rounded-full">
              {currentGuide.browserHint}
            </span>
          </div>

          <ol className="space-y-3">
            {currentGuide.steps.map((stepText, idx) => (
              <li key={idx} className="flex items-start gap-3 text-xs sm:text-sm text-neutral-200 leading-relaxed">
                <span className="flex items-center justify-center bg-cyan-neon/15 border border-cyan-neon/35 text-cyan-neon rounded-full w-6 h-6 shrink-0 font-black text-xs mt-0.5">
                  {idx + 1}
                </span>
                <span>{stepText}</span>
              </li>
            ))}
          </ol>

          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 flex items-start gap-2.5 text-xs text-emerald-100">
            <BellRing size={16} className="text-emerald-400 shrink-0 mt-0.5" />
            <span>{currentGuide.pushNote}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full bg-white/10 hover:bg-white/15 text-white font-bold uppercase tracking-widest text-xs py-3 rounded-xl transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <CheckCircle2 size={15} className="text-cyan-neon" /> Entendi
        </button>
      </div>
    </div>
  );
};

export default PwaInstallGuideModal;
