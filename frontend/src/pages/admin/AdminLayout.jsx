import { useState, useEffect, useCallback, useRef } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import api, { TOKEN_STORAGE_KEY, getOrderStreamUrl } from '../../services/api';
import { checkForNewAppVersion } from '../../utils/versionCheck';
import { Menu, X, Download, BellRing, Bell, PanelLeftClose, PanelLeftOpen, Compass, RotateCcw } from 'lucide-react';
import AdminGuidedTour from '../../components/AdminGuidedTour';
import PwaInstallGuideModal from '../../components/PwaInstallGuideModal';
import AdminPushSettingsModal from '../../components/AdminPushSettingsModal';
import { getCurrentPushSubscription, isStandaloneApp } from '../../utils/pushNotifications';
import { GUIDE_MODULES, loadTourState, saveTourState } from '../../data/adminGuideData';
import toast from 'react-hot-toast';

// Instância global para burlar o bloqueio de autoplay do navegador
let globalAudioCtx = null;
const initAudioContext = () => {
  if (!globalAudioCtx) {
    globalAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (globalAudioCtx.state === 'suspended') {
    globalAudioCtx.resume();
  }
};

const AdminLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef(null);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [waInstances, setWaInstances] = useState([]);
  const [isDesktopSidebarClosed, setIsDesktopSidebarClosed] = useState(() => {
    try {
      return localStorage.getItem('admin_sidebar_closed') === 'true';
    } catch {
      return false;
    }
  });
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  const toggleDesktopSidebar = () => {
    setIsDesktopSidebarClosed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('admin_sidebar_closed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [installGuideOs, setInstallGuideOs] = useState(null);
  const [pushModalOpen, setPushModalOpen] = useState(false);
  const [pushEnabledHere, setPushEnabledHere] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [tourMinimized, setTourMinimized] = useState(false);
  const [tourStepIndex, setTourStepIndex] = useState(() => {
    const saved = loadTourState();
    return typeof saved?.stepIndex === 'number' ? Math.max(0, Math.min(saved.stepIndex, GUIDE_MODULES.length - 1)) : 0;
  });
  const [tourCompleted, setTourCompleted] = useState(() => Boolean(loadTourState()?.completed));

  const hasSavedTourProgress = !tourCompleted && tourStepIndex > 0 && tourStepIndex < GUIDE_MODULES.length;

  const goToTourStep = useCallback(
    (idx, minimized = false) => {
      const clamped = Math.max(0, Math.min(idx, GUIDE_MODULES.length - 1));
      setTourStepIndex(clamped);
      setTourCompleted(false);
      setTourMinimized(minimized);
      setTourOpen(true);
      setIsMobileMenuOpen(false);
      saveTourState({ stepIndex: clamped, completed: false });
      const targetRoute = GUIDE_MODULES[clamped]?.route;
      const currentFull = `${location.pathname}${location.search || ''}`;
      if (targetRoute && currentFull !== targetRoute) {
        navigate(targetRoute);
      }
    },
    [location.pathname, location.search, navigate]
  );

  const minimizeTour = useCallback(() => {
    setTourMinimized(true);
    saveTourState({ stepIndex: tourStepIndex, completed: false });
  }, [tourStepIndex]);

  const resumeTour = useCallback(() => {
    goToTourStep(tourStepIndex, false);
  }, [goToTourStep, tourStepIndex]);

  const closeTour = useCallback(() => {
    setTourOpen(false);
    setTourMinimized(false);
    saveTourState({ stepIndex: tourStepIndex, completed: false });
  }, [tourStepIndex]);

  const finishTour = useCallback(() => {
    setTourOpen(false);
    setTourMinimized(false);
    setTourCompleted(true);
    setTourStepIndex(0);
    saveTourState({ stepIndex: 0, completed: true });
    toast.success('Tour concluído! Sempre que precisar, abra Como Usar no menu.', {
      duration: 4000,
    });
  }, []);

  useEffect(() => {
    const onStartTour = (evt) => {
      const requestedIdx = Number(evt.detail?.stepIndex ?? 0);
      goToTourStep(Number.isFinite(requestedIdx) ? requestedIdx : 0, false);
    };
    const onOpenPush = () => setPushModalOpen(true);
    const onOpenInstall = (evt) => {
      setInstallGuideOs(evt?.detail?.os || null);
      setInstallGuideOpen(true);
    };
    window.addEventListener('vaiper-start-tour', onStartTour);
    window.addEventListener('vaiper-open-push-settings', onOpenPush);
    window.addEventListener('vaiper-open-pwa-install', onOpenInstall);
    return () => {
      window.removeEventListener('vaiper-start-tour', onStartTour);
      window.removeEventListener('vaiper-open-push-settings', onOpenPush);
      window.removeEventListener('vaiper-open-pwa-install', onOpenInstall);
    };
  }, [goToTourStep]);

  const showInstallBtn = !isStandaloneApp();

  useEffect(() => {
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  useEffect(() => {
    getCurrentPushSubscription()
      .then((sub) => setPushEnabledHere(Boolean(sub)))
      .catch(() => {});
  }, []);

  // Forçar inicialização do áudio no primeiro clique do usuário na tela
  useEffect(() => {
    window.addEventListener('click', initAudioContext, { once: true });
    window.addEventListener('touchstart', initAudioContext, { once: true });
    return () => {
      window.removeEventListener('click', initAudioContext);
      window.removeEventListener('touchstart', initAudioContext);
    };
  }, []);

  // Solicitar permissão de notificação nativa
  useEffect(() => {
    if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
      Notification.requestPermission();
    }
  }, []);

  // Escutar novos pedidos em tempo real (Alerta Sonoro)
  useEffect(() => {
    const playNotificationSound = () => {
      try {
        const audio = new Audio('/sounds/notificacao_vaiper_shop.mp3');
        audio.play().catch(error => {
          console.warn('Áudio bloqueado pelo navegador.', error);
        });
      } catch (err) {
        console.log('Erro ao tocar áudio', err);
      }
    };

    const refreshWaStatus = async () => {
      try {
        const { data } = await api.get('/admin/whatsapp/instances', { params: { refresh_live: false } });
        if (Array.isArray(data)) {
          setWaInstances(data);
        }
      } catch {
        // Ignore transient status fetch failure
      }
    };

    const eventSource = new EventSource(getOrderStreamUrl(), { withCredentials: true });

    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === 'whatsapp_updated') {
          refreshWaStatus();
          window.dispatchEvent(new CustomEvent('vaiper:whatsapp-updated', { detail: parsed.data || {} }));
          return;
        }
        if (parsed.type !== 'new_order' || !parsed.data) return;
        const order = parsed.data;

        playNotificationSound();

        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Novo Pedido na Vaiper!', {
            body: `Pedido #${String(order.codigo_pedido).padStart(4, '0')} de R$ ${Number(order.total).toFixed(2).replace('.', ',')}`,
            icon: '/pwa-192x192.png'
          });
        }

        toast.custom((t) => (
          <div className={`${t.visible ? 'animate-enter' : 'animate-leave'} max-w-md w-full bg-eerie-black border border-cyan-neon/30 shadow-2xl rounded-xl pointer-events-auto flex ring-1 ring-black ring-opacity-5`}>
            <div className="flex-1 w-0 p-4">
              <div className="flex items-start">
                <div className="flex-shrink-0 pt-0.5">
                  <BellRing className="h-10 w-10 text-cyan-neon animate-bounce" />
                </div>
                <div className="ml-3 flex-1">
                  <p className="text-sm font-bold text-white uppercase tracking-wider">
                    Novo Pedido Recebido!
                  </p>
                  <p className="mt-1 text-sm text-neutral-400">
                    Pedido <span className="font-bold text-white">#{String(order.codigo_pedido).padStart(4, '0')}</span> de R$ {Number(order.total).toFixed(2).replace('.', ',')}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex border-l border-white/5">
              <button
                onClick={() => { toast.dismiss(t.id); navigate('/admin/orders'); }}
                className="w-full border border-transparent rounded-none rounded-r-xl p-4 flex items-center justify-center text-sm font-bold text-cyan-neon hover:text-cyan-400 focus:outline-none"
              >
                Ver
              </button>
            </div>
          </div>
        ), { duration: 8000 });
      } catch (err) {
        console.warn('Erro ao processar evento SSE:', err);
      }
    };

    return () => {
      eventSource.close();
    };
  }, [navigate]);

  const handleNativeInstallPrompt = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setInstallGuideOpen(false);
    }
  };

  const handleInstallClick = () => {
    setInstallGuideOs(null);
    setInstallGuideOpen(true);
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    } finally {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      navigate('/admin/login');
    }
  };

  const handleClearCache = () => {
    toast.loading("Limpando cache e atualizando sistema...", { duration: 2000 });
    
    // Limpa caches do navegador (PWA)
    if ('caches' in window) {
      caches.keys().then((names) => {
        for (let name of names) {
          caches.delete(name);
        }
      });
    }
    
    // Desregistra Service Workers presos
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then(function(registrations) {
        for(let registration of registrations) {
          registration.unregister();
        }
      });
    }
    
    // Força recarregamento da página ignorando o cache
    setTimeout(() => {
      window.location.reload(true);
    }, 1000);
  };

  // Polling leve do status global das instancias WhatsApp (pílula ao vivo)
  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const { data } = await api.get('/admin/whatsapp/instances', { params: { refresh_live: false } });
        if (active && Array.isArray(data)) {
          setWaInstances(data);
        }
      } catch {
        // Ignore transient status fetch failure
      }
    };
    loadStatus();
    const timer = setInterval(loadStatus, 25000);
    const versionTimer = setInterval(checkForNewAppVersion, 300000);
    return () => {
      active = false;
      clearInterval(timer);
      clearInterval(versionTimer);
    };
  }, []);

  const menuItems = [
    { name: 'Visão Geral', path: '/admin/dashboard', icon: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z' },
    { name: 'Financeiro', path: '/admin/financeiro', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { name: 'Pedidos', path: '/admin/orders', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
    { name: 'Conversas IA', path: '/admin/conversas', icon: 'M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.994 1.994 0 01-1.414-.586m0 0L11 14h4a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2v4l.586-.586z' },
    { name: 'Simulador IA', path: '/admin/simulador-ia', icon: 'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z' },
    { name: 'Robô WhatsApp', path: '/admin/whatsapp', icon: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z' },
    { name: 'Catálogo', path: '/admin/catalog', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
    { name: 'Marketing & Promoções', path: '/admin/promos', icon: 'M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z' },
    { name: 'Cupons', path: '/admin/coupons', icon: 'M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z' },
    { name: 'Motoboys', path: '/admin/motoboys', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z' },
    { name: 'Clientes', path: '/admin/customers', icon: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M16 3.13a4 4 0 010 7.75M22 21v-2a4 4 0 00-3-3.87M10 11a4 4 0 100-8 4 4 0 000 8z' },
    { name: 'Entregas', path: '/admin/shipping', icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
    { name: 'Acessos', path: '/admin/acessos', icon: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z' },
    { name: 'Configurações', path: '/admin/schedule', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z' },
    { name: 'Como Usar', path: '/admin/guia', icon: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253' }
  ];

  return (
    <div className="h-dvh w-full max-w-full overflow-hidden bg-[#0A0A0A] flex text-white font-sans">
      {/* Desktop Sidebar */}
      <aside
        className={`bg-eerie-black hidden lg:flex flex-col shrink-0 transition-all duration-300 overflow-hidden ${
          isDesktopSidebarClosed ? 'w-0 border-r-0 opacity-0 pointer-events-none' : 'w-60 border-r border-white/5 opacity-100'
        }`}
      >
        <div className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 border-b border-white/5 flex flex-col gap-3 w-full box-border">
          <div className="flex items-center justify-between gap-2 w-full min-w-0">
            <h1 className="font-display font-black text-lg uppercase tracking-wider whitespace-nowrap">
              Vaiper <span className="text-cyan-neon">Admin</span>
            </h1>
            <button
              onClick={toggleDesktopSidebar}
              className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
              title="Fechar menu lateral"
              aria-label="Fechar menu lateral"
            >
              <PanelLeftClose size={17} />
            </button>
          </div>
          {showInstallBtn && (
            <button 
              onClick={handleInstallClick}
              className="bg-linear-to-r from-cyan-neon to-purple-electric text-black font-bold text-xs uppercase tracking-widest px-4 py-2 rounded-xl flex items-center justify-center gap-2 hover:scale-105 active:scale-95 transition-all shadow-[0_0_15px_rgba(0,229,255,0.2)]"
            >
              <Download size={16} />
              Instalar App
            </button>
          )}
        </div>
        
        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto w-full">
          {menuItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link 
                key={item.name} 
                to={item.path}
                data-tour-nav={item.path}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 active:scale-[0.98] font-medium text-sm lg:text-base ${
                  isActive 
                    ? 'bg-cyan-neon/10 text-cyan-neon border border-cyan-neon/20 shadow-[0_4px_20px_rgba(0,229,255,0.05)]' 
                    : 'text-neutral-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                </svg>
                {item.name}
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t border-white/5 space-y-2 w-full">
          <button 
            onClick={handleClearCache}
            className="flex items-center gap-3 px-4 py-3 w-full rounded-xl text-neutral-400 hover:text-cyan-neon hover:bg-cyan-neon/10 transition-all duration-300 active:scale-[0.98] font-medium text-sm lg:text-base"
          >
            <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Atualizar Sistema
          </button>

          <button 
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-3 w-full rounded-xl text-neutral-400 hover:text-red-500 hover:bg-red-500/10 transition-all duration-300 active:scale-[0.98] font-medium text-sm lg:text-base"
          >
            <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Sair do Painel
          </button>
        </div>
      </aside>

      {/* Mobile/Tablet Sidebar Overlay */}
      <div 
        className={`fixed inset-0 bg-black/60 backdrop-blur-sm z-[90] transition-opacity duration-300 lg:hidden ${isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setIsMobileMenuOpen(false)}
      />

      {/* Mobile/Tablet Sidebar Drawer */}
      <div 
        className={`fixed inset-y-0 left-0 w-64 max-w-[82vw] bg-eerie-black z-[100] transform transition-transform duration-300 ease-in-out lg:hidden flex flex-col border-r border-white/5 pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pb-[env(safe-area-inset-bottom)] ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="p-5 border-b border-white/5 flex justify-between items-center gap-2">
          <h1 className="font-display font-black text-xl uppercase tracking-wider truncate">
            Vaiper <span className="text-cyan-neon">Admin</span>
          </h1>
          <button
            onClick={() => setIsMobileMenuOpen(false)}
            className="text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-white/10 shrink-0"
            aria-label="Fechar menu"
          >
            <X size={22} />
          </button>
        </div>
        {showInstallBtn && (
          <div className="px-4 pt-3">
            <button
              onClick={() => {
                setIsMobileMenuOpen(false);
                handleInstallClick();
              }}
              className="w-full bg-linear-to-r from-cyan-neon to-purple-electric text-black font-bold text-xs uppercase tracking-widest px-4 py-2.5 rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all shadow-[0_0_15px_rgba(0,229,255,0.2)]"
            >
              <Download size={15} />
              Instalar App
            </button>
          </div>
        )}
        
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {menuItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link 
                key={item.name} 
                to={item.path}
                data-tour-nav={item.path}
                onClick={() => setIsMobileMenuOpen(false)}
                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 active:scale-[0.98] font-medium text-sm ${
                  isActive 
                    ? 'bg-cyan-neon/10 text-cyan-neon border border-cyan-neon/20 shadow-[0_4px_20px_rgba(0,229,255,0.05)]' 
                    : 'text-neutral-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                </svg>
                {item.name}
              </Link>
            )
          })}
        </nav>

        <div className="p-4 border-t border-white/5 space-y-2">
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              setPushModalOpen(true);
            }}
            className="flex items-center justify-between gap-3 px-4 py-3 w-full rounded-xl text-neutral-300 hover:text-cyan-neon hover:bg-cyan-neon/10 transition-all duration-300 font-medium text-sm"
          >
            <span className="inline-flex items-center gap-3">
              <Bell size={18} className={pushEnabledHere ? 'text-emerald-400' : 'text-amber-400'} />
              Notificações Push
            </span>
            <span className={`w-2 h-2 rounded-full ${pushEnabledHere ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
          </button>

          <button 
            onClick={handleClearCache}
            className="flex items-center gap-3 px-4 py-3 w-full rounded-xl text-neutral-400 hover:text-cyan-neon hover:bg-cyan-neon/10 transition-all duration-300 active:scale-[0.98] font-medium text-sm"
          >
            <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Atualizar Sistema
          </button>

          <button 
            onClick={handleLogout}
            className="flex items-center gap-3 px-4 py-3 w-full rounded-xl text-neutral-400 hover:text-red-500 hover:bg-red-500/10 transition-all duration-300 active:scale-[0.98] font-medium text-sm"
          >
            <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Sair
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 w-full max-w-full min-w-0 flex flex-col h-dvh overflow-hidden">
        {/* Desktop Top Status Bar */}
        <div className="hidden lg:flex items-center justify-between px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 bg-eerie-black border-b border-white/5 shrink-0">
          <div className="flex items-center gap-3">
            {isDesktopSidebarClosed ? (
              <button
                onClick={toggleDesktopSidebar}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold uppercase tracking-wider text-neutral-200 hover:text-cyan-neon transition-colors"
                title="Abrir menu lateral"
              >
                <PanelLeftOpen size={16} className="text-cyan-neon" />
                Abrir Menu
              </button>
            ) : (
              <span className="text-[11px] uppercase tracking-widest text-neutral-500 font-bold">
                Painel Administrativo
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {hasSavedTourProgress ? (
              <div className="inline-flex items-center rounded-full bg-cyan-neon/10 border border-cyan-neon/30 overflow-hidden">
                <button
                  type="button"
                  onClick={() => goToTourStep(tourStepIndex, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-cyan-neon hover:bg-cyan-neon/20 transition-colors text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                  title="Continuar tour de onde parou"
                >
                  <Compass size={13} />
                  Continuar ({tourStepIndex + 1}/{GUIDE_MODULES.length})
                </button>
                <button
                  type="button"
                  onClick={() => goToTourStep(0, false)}
                  className="px-2 py-1 border-l border-cyan-neon/25 text-neutral-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  title="Recomeçar tour do início"
                  aria-label="Recomeçar tour do início"
                >
                  <RotateCcw size={12} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => goToTourStep(0, false)}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-neon/10 hover:bg-cyan-neon/20 border border-cyan-neon/30 text-cyan-neon transition-colors text-[11px] font-bold uppercase tracking-wider cursor-pointer"
                title="Iniciar tour guiado interativo pelo painel"
              >
                <Compass size={13} />
                Tour Guiado
              </button>
            )}
            <button
              type="button"
              onClick={() => setPushModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border transition-colors text-[11px] font-bold uppercase tracking-wider cursor-pointer ${
                pushEnabledHere
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
              }`}
              title="Configurar notificações push em segundo plano neste aparelho"
            >
              <Bell size={13} />
              <span>{pushEnabledHere ? 'Push Ativo' : 'Ativar Push'}</span>
            </button>
            {waInstances.length > 0 && (
              <Link
                to="/admin/whatsapp"
                className="flex items-center gap-3 px-3 py-1 rounded-full bg-surface-dark border border-white/10 hover:border-cyan-neon/40 transition-colors text-[11px] font-bold"
                title="Gerenciar Conexão e Robô WhatsApp"
              >
                {waInstances.map((inst) => {
                  const st = inst.last_connection_status;
                  const dotColor =
                    st === 'connected'
                      ? 'bg-emerald-400'
                      : st === 'connecting'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-red-500';
                  return (
                    <span key={inst.id} className="inline-flex items-center gap-1.5 text-neutral-300">
                      <span className={`w-2 h-2 rounded-full ${dotColor}`}></span>
                      <span className="uppercase">{inst.store_slug}</span>
                    </span>
                  );
                })}
              </Link>
            )}
          </div>
        </div>
        {/* Mobile & Tablet Header (Portrait + Landscape + iOS PWA Safe Area) */}
        <header className="lg:hidden flex items-center justify-between gap-1.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] sm:pl-[max(0.75rem,env(safe-area-inset-left))] sm:pr-[max(0.75rem,env(safe-area-inset-right))] bg-eerie-black border-b border-white/5 shrink-0 z-40 relative w-full max-w-full overflow-hidden">
          <h1 className="font-display font-black text-[13px] sm:text-lg uppercase tracking-tight sm:tracking-wide whitespace-nowrap min-w-0 truncate">
            Vaiper <span className="text-cyan-neon">Admin</span>
          </h1>
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPushModalOpen(true)}
              className={`inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:px-3 rounded-lg sm:rounded-full border transition-colors text-[11px] font-bold uppercase tracking-wider cursor-pointer relative ${
                pushEnabledHere
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20'
              }`}
              title={pushEnabledHere ? 'Notificações Push ativas neste aparelho' : 'Ativar Notificações Push em segundo plano'}
              aria-label={pushEnabledHere ? 'Push Ativo' : 'Ativar Push'}
            >
              <Bell size={15} className="shrink-0" />
              <span className="hidden sm:inline whitespace-nowrap">
                {pushEnabledHere ? 'Push Ativo' : 'Ativar Push'}
              </span>
              {!pushEnabledHere && (
                <span className="sm:hidden absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              )}
            </button>
            {waInstances.length > 0 && (
              <Link
                to="/admin/whatsapp"
                className="flex items-center gap-1.5 sm:gap-2.5 h-8 px-1.5 sm:px-2.5 rounded-lg bg-surface-dark border border-white/10 hover:border-cyan-neon/40 text-[10px] sm:text-[11px] font-bold whitespace-nowrap"
                title="Status WhatsApp"
              >
                {waInstances.map((inst) => {
                  const st = inst.last_connection_status;
                  const dotColor =
                    st === 'connected'
                      ? 'bg-emerald-400'
                      : st === 'connecting'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-red-500';
                  return (
                    <span key={inst.id} className="inline-flex items-center gap-1 text-neutral-300">
                      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`}></span>
                      <span className="uppercase">{inst.store_slug === 'vaiper' ? 'VP' : 'ST'}</span>
                    </span>
                  );
                })}
              </Link>
            )}
            {showInstallBtn && (
              <button 
                type="button"
                onClick={handleInstallClick}
                className="bg-cyan-neon text-eerie-black font-bold text-[11px] uppercase h-8 w-8 md:w-auto md:px-2.5 rounded-lg flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
                title="Instalar App no aparelho"
                aria-label="Instalar App"
              >
                <Download size={14} className="shrink-0" />
                <span className="hidden md:inline whitespace-nowrap">Instalar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => goToTourStep(hasSavedTourProgress ? tourStepIndex : 0, false)}
              className="inline-flex items-center justify-center gap-1.5 h-8 w-8 md:w-auto md:px-2.5 text-cyan-neon bg-cyan-neon/10 hover:bg-cyan-neon/20 rounded-lg border border-cyan-neon/30 transition-colors cursor-pointer text-[11px] font-bold uppercase tracking-wider"
              title={hasSavedTourProgress ? `Continuar tour (${tourStepIndex + 1}/${GUIDE_MODULES.length})` : 'Iniciar tour guiado'}
              aria-label={hasSavedTourProgress ? 'Continuar tour guiado' : 'Iniciar tour guiado'}
            >
              <Compass size={16} className="shrink-0" />
              <span className="hidden md:inline whitespace-nowrap">
                {hasSavedTourProgress ? `Tour (${tourStepIndex + 1}/${GUIDE_MODULES.length})` : 'Tour'}
              </span>
            </button>
            <button 
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 text-zinc-300 hover:text-white bg-white/5 rounded-lg border border-white/10 cursor-pointer"
              aria-label="Abrir menu do painel"
            >
              <Menu size={19} />
            </button>
          </div>
        </header>

        {/* Content Outlet */}
        <main
          ref={mainRef}
          className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden pt-4 md:pt-6 lg:pt-8 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1.25rem,env(safe-area-inset-bottom))] md:px-6 lg:px-8"
        >
          <Outlet />
        </main>
      </div>

      {/* Tour Guiado Interativo */}
      <AdminGuidedTour
        isOpen={tourOpen}
        isMinimized={tourMinimized}
        stepIndex={tourStepIndex}
        onStepChange={(idx) => goToTourStep(idx, false)}
        onMinimize={minimizeTour}
        onResume={resumeTour}
        onRestart={() => goToTourStep(0, false)}
        onClose={closeTour}
        onFinish={finishTour}
      />

      {/* Guia Multi-OS de Instalação PWA + Painel de Notificações Push */}
      <PwaInstallGuideModal
        isOpen={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        initialOs={installGuideOs}
        canNativeInstall={Boolean(deferredPrompt)}
        onNativeInstall={handleNativeInstallPrompt}
      />
      <AdminPushSettingsModal
        isOpen={pushModalOpen}
        onClose={() => setPushModalOpen(false)}
        onOpenInstallGuide={(os) => {
          setInstallGuideOs(os || null);
          setInstallGuideOpen(true);
        }}
        onStatusChanged={setPushEnabledHere}
      />
    </div>
  );
};

export default AdminLayout;
