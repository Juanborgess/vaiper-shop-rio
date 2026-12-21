import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Compass,
  Play,
  ArrowUpRight,
  Search,
  LayoutDashboard,
  ClipboardList,
  Wallet,
  TrendingUp,
  Package,
  Edit2,
  Tags,
  Megaphone,
  MessagesSquare,
  Bot,
  Sparkles,
  Tag,
  Bike,
  Users,
  Truck,
  ShieldCheck,
  Settings,
  HelpCircle,
  CheckCircle2,
  RotateCcw,
  Download,
  Bell,
  Smartphone,
  Star,
} from 'lucide-react';
import {
  DAILY_WORKFLOW_STEPS,
  GUIDE_CATEGORIES,
  GUIDE_FAQ,
  GUIDE_MODULES,
  loadTourState,
} from '../../data/adminGuideData';
import { PWA_OS_GUIDES } from '../../data/pwaInstallGuides';
import { detectPlatformFamily } from '../../utils/pushNotifications';

const ICON_MAP = {
  LayoutDashboard,
  ClipboardList,
  Wallet,
  TrendingUp,
  Package,
  Edit2,
  Tags,
  Megaphone,
  MessagesSquare,
  Bot,
  Sparkles,
  Tag,
  Bike,
  Users,
  Truck,
  ShieldCheck,
  Settings,
  Compass,
  Star,
};

const startAdminTourEvent = (stepIndex = 0) => {
  window.dispatchEvent(new CustomEvent('vaiper-start-tour', { detail: { stepIndex } }));
};

const SystemGuide = () => {
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOsGuide, setSelectedOsGuide] = useState(() => detectPlatformFamily());
  const [savedTour] = useState(() => loadTourState());

  const hasSavedProgress =
    savedTour !== null &&
    !savedTour.completed &&
    savedTour.stepIndex > 0 &&
    savedTour.stepIndex < GUIDE_MODULES.length;

  const savedStepTitle = hasSavedProgress ? GUIDE_MODULES[savedTour.stepIndex]?.title : null;

  const filteredModules = GUIDE_MODULES.filter((mod) => {
    const matchesCat = selectedCategory === 'all' || mod.category === selectedCategory;
    if (!matchesCat) return false;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      mod.title.toLowerCase().includes(q) ||
      mod.badge.toLowerCase().includes(q) ||
      mod.summary.toLowerCase().includes(q) ||
      mod.bullets.some((b) => b.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <div className="relative overflow-hidden rounded-2xl border border-cyan-neon/25 bg-gradient-to-br from-eerie-black via-surface-dark to-[#0d1c22] p-5 sm:p-7 shadow-xl">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-cyan-neon/10 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col gap-5">
          <div className="space-y-2.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-neon/10 border border-cyan-neon/30 text-cyan-neon text-[11px] font-black uppercase tracking-widest">
              <BookOpen size={13} />
              Guia Completo · {GUIDE_MODULES.length} Áreas do Sistema
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-black text-white uppercase tracking-tight">
              Como usar o Vaiper Admin
            </h1>
            <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
              Todas as funções do sistema explicadas de forma simples. Você pode iniciar o Tour Guiado completo, pausar
              em qualquer passo para testar a tela e retomar exatamente de onde parou.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
            {hasSavedProgress ? (
              <>
                <button
                  type="button"
                  onClick={() => startAdminTourEvent(savedTour.stepIndex)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-cyan-neon hover:bg-cyan-400 text-eerie-black font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_0_24px_rgba(0,229,255,0.28)] transition-all active:scale-95 cursor-pointer text-left max-w-full"
                >
                  <Play size={16} fill="currentColor" className="shrink-0" />
                  <span className="truncate">
                    Continuar ({savedTour.stepIndex + 1}/{GUIDE_MODULES.length} · {savedStepTitle})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => startAdminTourEvent(0)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/15 font-bold text-xs sm:text-sm uppercase tracking-wider transition-colors cursor-pointer"
                >
                  <RotateCcw size={15} />
                  Do Início
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => startAdminTourEvent(0)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-cyan-neon hover:bg-cyan-400 text-eerie-black font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_0_24px_rgba(0,229,255,0.28)] transition-all active:scale-95 cursor-pointer"
                >
                  <Play size={16} fill="currentColor" />
                  Iniciar Tour Guiado
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admin/orders')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-white/5 hover:bg-white/10 text-white border border-white/15 font-bold text-xs sm:text-sm uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Ir para Pedidos
                  <ArrowUpRight size={16} />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {DAILY_WORKFLOW_STEPS.map((item) => (
          <div
            key={item.step}
            className="bg-eerie-black border border-white/10 rounded-2xl p-4 sm:p-5 space-y-2.5 flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase tracking-widest border ${item.accent}`}
              >
                Passo {item.step}
              </span>
              <h2 className="text-base font-black text-white">{item.title}</h2>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-eerie-black border border-white/10 rounded-2xl p-4">
        <div className="flex items-center gap-2 flex-wrap">
          {GUIDE_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-neon text-eerie-black'
                    : 'bg-surface-dark text-neutral-300 hover:text-white border border-white/10'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80 shrink-0">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar função (ex: caixa, cupom, sabor)"
            className="w-full bg-surface-dark border border-white/10 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-neon"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
        {filteredModules.map((mod) => {
          const IconComponent = ICON_MAP[mod.iconName] || Compass;
          const moduleIndex = GUIDE_MODULES.findIndex((m) => m.id === mod.id);

          return (
            <div
              key={mod.id}
              className="h-full bg-eerie-black border border-white/10 hover:border-cyan-neon/35 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="p-2.5 rounded-xl bg-cyan-neon/10 border border-cyan-neon/25 text-cyan-neon shrink-0">
                      <IconComponent size={20} />
                    </span>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase tracking-widest text-neutral-400">
                        Passo {moduleIndex + 1} · {mod.badge}
                      </span>
                      <h3 className="text-base sm:text-lg font-black text-white truncate">{mod.title}</h3>
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">{mod.summary}</p>

                <ul className="space-y-2 pt-1">
                  {mod.bullets.map((bullet, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-neutral-400 leading-relaxed">
                      <CheckCircle2 size={14} className="text-cyan-neon shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex items-center gap-2 pt-3 border-t border-white/10 mt-auto">
                <button
                  type="button"
                  onClick={() => startAdminTourEvent(moduleIndex >= 0 ? moduleIndex : 0)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider bg-cyan-neon/10 hover:bg-cyan-neon/20 text-cyan-neon border border-cyan-neon/30 transition-colors cursor-pointer"
                >
                  <Compass size={14} />
                  Guiar Aqui
                </button>
                <button
                  type="button"
                  onClick={() => navigate(mod.route)}
                  className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider bg-white/5 hover:bg-white/10 text-white border border-white/10 transition-colors cursor-pointer"
                >
                  Abrir
                  <ArrowUpRight size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredModules.length === 0 && (
        <div className="bg-eerie-black border border-white/10 rounded-2xl p-8 text-center space-y-2">
          <p className="text-sm font-bold text-white">Nenhuma função encontrada para &ldquo;{searchTerm}&rdquo;</p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchTerm('');
            }}
            className="text-xs font-bold uppercase tracking-wider text-cyan-neon hover:underline cursor-pointer"
          >
            Limpar busca e mostrar tudo
          </button>
        </div>
      )}

      {/* Seção Dedicada: Instalação App PWA (Todos os 5 SOs) + Notificações Push */}
      <div className="bg-eerie-black border border-cyan-neon/25 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-tight flex items-center gap-2">
              <Smartphone size={20} className="text-cyan-neon shrink-0" />
              Instalar como Aplicativo (PWA) & Notificações Push
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400">
              Siga o passo a passo exato do seu dispositivo para instalar o Vaiper Admin e receber alertas de novos pedidos, comprovantes PIX, caixa e WhatsApp mesmo com a tela apagada.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('vaiper-open-pwa-install', { detail: { os: selectedOsGuide } }))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold uppercase text-white cursor-pointer"
            >
              <Download size={14} className="text-cyan-neon" /> Abrir Assistente de Instalação
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('vaiper-open-push-settings'))}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-cyan-neon hover:bg-cyan-400 text-eerie-black text-xs font-black uppercase cursor-pointer"
            >
              <Bell size={14} /> Ativar / Testar Push
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {PWA_OS_GUIDES.map((g) => {
            const active = selectedOsGuide === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedOsGuide(g.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-cyan-neon text-eerie-black border-cyan-neon'
                    : 'bg-surface-dark text-neutral-300 border-white/10 hover:text-white'
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>

        {(() => {
          const guide = PWA_OS_GUIDES.find((x) => x.id === selectedOsGuide) || PWA_OS_GUIDES[0];
          return (
            <div className="bg-surface-dark border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-black text-white uppercase">{guide.label}</span>
                <span className="text-[11px] font-bold text-cyan-neon bg-cyan-neon/10 border border-cyan-neon/25 px-2.5 py-0.5 rounded-full">
                  {guide.browserHint}
                </span>
              </div>
              <ol className="space-y-2.5">
                {guide.steps.map((st, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-neutral-300 leading-relaxed">
                    <span className="w-5 h-5 rounded-full bg-cyan-neon/15 border border-cyan-neon/35 text-cyan-neon font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{st}</span>
                  </li>
                ))}
              </ol>
              <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-3">
                <b>Push em segundo plano:</b> {guide.pushNote}
              </p>
            </div>
          );
        })()}
      </div>

      <div className="bg-eerie-black border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <HelpCircle size={20} className="text-cyan-neon shrink-0" />
          <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-tight">
            Dúvidas Rápidas da Operação
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
          {GUIDE_FAQ.map((item) => (
            <div key={item.q} className="rounded-xl bg-surface-dark border border-white/10 p-4 space-y-1.5">
              <h3 className="text-sm font-bold text-white">{item.q}</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default SystemGuide;
