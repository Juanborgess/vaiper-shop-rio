import React, { useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';
import { Search, Package, Clock, Truck, CheckCircle2, ChevronLeft, X, MessageCircle, Star, ExternalLink } from 'lucide-react';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';

const OrderTracking = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const initialCode = searchParams.get('codigo') || '';
  const initialOrderState = location.state?.initialOrder || null;

  const [orderCode, setOrderCode] = useState(initialCode);
  const [orderData, setOrderData] = useState(initialOrderState);
  const [loading, setLoading] = useState(!initialOrderState && Boolean(initialCode));
  const [error, setError] = useState('');
  const [pendingWaUrl, setPendingWaUrl] = useState(() => sessionStorage.getItem('wa_redirect') || '');
  const orderDataRef = useRef(initialOrderState);

  useEffect(() => {
    orderDataRef.current = orderData;
  }, [orderData]);

  const performSearch = useCallback(async (code, { retryOn404 = false } = {}) => {
    const rawCode = String(code || '').trim();
    if (!rawCode) return;

    if (!orderDataRef.current) {
      setLoading(true);
    }
    setError('');

    const fetchOnce = async () => api.get(`/track/${encodeURIComponent(rawCode)}`);

    try {
      const { data } = await fetchOnce();
      setOrderData(data);
    } catch (err) {
      if (err?.code === 'ERR_CANCELED' || err?.name === 'AbortError') {
        return;
      }

      if (err.response?.status === 404 && retryOn404) {
        await new Promise((r) => setTimeout(r, 600));
        try {
          const { data } = await fetchOnce();
          setOrderData(data);
          return;
        } catch (retryErr) {
          if (retryErr?.code === 'ERR_CANCELED' || retryErr?.name === 'AbortError') return;
          if (!orderDataRef.current) {
            setError(
              retryErr.response?.status === 404
                ? 'Pedido não encontrado. Verifique o código e tente novamente.'
                : 'Ocorreu um erro ao buscar o pedido.'
            );
          }
          return;
        }
      }

      if (!orderDataRef.current) {
        if (err.response?.status === 404) {
          setError('Pedido não encontrado. Verifique o código e tente novamente.');
        } else {
          setError('Ocorreu um erro ao buscar o pedido.');
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode) {
      setOrderCode(initialCode);
      performSearch(initialCode, { retryOn404: true });
    }
  }, [initialCode, performSearch]);

  // Só dispara o redirecionamento pro WhatsApp depois que os dados já estão na tela (evita abortar fetch em mobile)
  useEffect(() => {
    const waUrl = sessionStorage.getItem('wa_redirect');
    if (!waUrl || loading) return;

    setPendingWaUrl(waUrl);
    sessionStorage.removeItem('wa_redirect');

    const timer = setTimeout(() => {
      window.location.href = waUrl;
    }, 900);
    return () => clearTimeout(timer);
  }, [loading]);

  const handleSearch = (e) => {
    e.preventDefault();
    orderDataRef.current = null;
    setOrderData(null);
    performSearch(orderCode);
  };

  const getStatusIndex = (status) => {
    switch (status) {
      case 'RECEBIDO': return 0;
      case 'PREPARANDO': return 1;
      case 'SAIU_ENTREGA': return 2;
      case 'ENTREGUE': return 3;
      case 'CANCELADO': return -1;
      default: return 0;
    }
  };

  const statusSteps = [
    { id: 'RECEBIDO', label: 'Pedido Recebido', icon: <Package size={24} /> },
    { id: 'PREPARANDO', label: 'Em Separação', icon: <Clock size={24} /> },
    { id: 'SAIU_ENTREGA', label: 'Saiu p/ Entrega', icon: <Truck size={24} /> },
    { id: 'ENTREGUE', label: 'Entregue', icon: <CheckCircle2 size={24} /> }
  ];

  const isScheduledPending = Boolean(
    orderData && (orderData.status === 'AGENDADO' || (orderData.is_agendado && orderData.status === 'RECEBIDO'))
  );

  return (
    <div className="min-h-screen bg-[#0A0A0A] pt-24 pb-12 flex flex-col items-center">
      <Helmet>
        <title>Rastreio de Pedido - Vaiper Shop Rio</title>
      </Helmet>

      <div className="w-full max-w-2xl px-4 sm:px-5">
        <Link to="/" className="inline-flex items-center gap-2 text-neutral-400 hover:text-cyan-neon transition-colors mb-6 text-sm font-bold uppercase tracking-wider">
          <ChevronLeft size={16} /> Voltar para Loja
        </Link>

        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-5xl font-black font-display uppercase tracking-wider text-white mb-3">
            Rastreio de <span className="text-cyan-neon">Pedido</span>
          </h1>
          <p className="text-neutral-400 text-sm md:text-base">
            Digite o código do seu pedido abaixo para acompanhar o status da entrega em tempo real.
          </p>
        </div>

        <form onSubmit={handleSearch} className="mb-8">
          <div className="relative flex items-center">
            <input
              type="text"
              value={orderCode}
              onChange={(e) => setOrderCode(e.target.value)}
              placeholder="Ex: 156"
              className="w-full bg-[#141414] border-2 border-white/10 rounded-2xl py-4 pl-5 pr-16 text-white text-lg font-bold font-display uppercase tracking-wider focus:outline-none focus:border-cyan-neon transition-colors placeholder:text-neutral-600"
            />
            <button
              type="submit"
              disabled={loading}
              className="absolute right-3 bg-cyan-neon text-black p-3 rounded-xl hover:bg-cyan-400 transition-colors disabled:opacity-50"
              aria-label="Buscar pedido"
            >
              <Search size={22} />
            </button>
          </div>
          {error && <p className="text-red-500 text-sm font-bold mt-4 text-center">{error}</p>}
        </form>

        {pendingWaUrl && (
          <div className="mb-6 flex justify-center">
            <a
              href={pendingWaUrl}
              className="inline-flex items-center gap-2 bg-[#25D366] text-white font-bold text-xs sm:text-sm uppercase tracking-wider px-5 py-3 rounded-full hover:bg-[#20bd5a] transition-colors shadow-lg"
            >
              <MessageCircle size={18} />
              Confirmar Pedido no WhatsApp
            </a>
          </div>
        )}

        {loading && (
          <div className="flex justify-center my-12 animate-pulse">
            <div className="w-12 h-12 border-4 border-cyan-neon/30 border-t-cyan-neon rounded-full animate-spin"></div>
          </div>
        )}

        {orderData && (
          <div className="bg-[#141414] border border-white/5 rounded-3xl p-6 md:p-10 shadow-2xl animate-in fade-in slide-in-from-bottom-8 duration-500 relative overflow-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[300px] h-[300px] bg-cyan-neon/10 blur-[100px] rounded-full pointer-events-none"></div>

            <div className="relative z-10 flex flex-col md:flex-row justify-between md:items-center border-b border-white/10 pb-6 mb-8 gap-4">
              <div>
                <p className="text-neutral-500 text-xs sm:text-sm font-bold uppercase tracking-widest mb-1">Código do Pedido</p>
                <p className="text-white text-2xl font-black font-display font-mono tabular-nums tracking-widest">
                  #{orderData.codigo_pedido}
                </p>
              </div>
              <div className="text-left md:text-right">
                <p className="text-neutral-500 text-xs sm:text-sm font-bold uppercase tracking-widest mb-1">Data</p>
                <p className="text-white text-sm font-bold">
                  {new Date(orderData.created_at).toLocaleDateString('pt-BR')} às {new Date(orderData.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>

            {orderData.status === 'CANCELADO' ? (
              <div className="text-center py-8">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-500/20 text-red-500 mb-4">
                  <X size={32} />
                </div>
                <h3 className="text-xl font-bold text-white uppercase tracking-wider mb-2">Pedido Cancelado</h3>
                <p className="text-neutral-400">Este pedido foi cancelado. Se tiver dúvidas, contate o suporte.</p>
              </div>
            ) : isScheduledPending ? (
              <div className="text-center py-8 border border-orange-500/20 bg-orange-500/10 rounded-2xl relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-orange-500/0 via-orange-500 to-orange-500/0"></div>
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-orange-500/20 text-orange-400 mb-4 animate-pulse shadow-[0_0_20px_rgba(249,115,22,0.3)]">
                  <Clock size={32} />
                </div>
                <h3 className="text-xl font-black font-display text-white uppercase tracking-wider mb-2">Pedido Agendado</h3>
                <p className="text-neutral-300 px-4 max-w-md mx-auto leading-relaxed">
                  Recebemos o seu pedido, mas nossa loja encontra-se fechada neste momento. <br className="hidden md:block"/> Ele será processado com <span className="text-orange-400 font-bold">prioridade máxima</span> assim que o expediente iniciar!
                </p>
              </div>
            ) : (
              <div className="relative">
                <div className="hidden md:block absolute top-[28px] left-[10%] right-[10%] h-1 bg-white/10 rounded-full"></div>
                <div className="md:hidden absolute top-[10%] bottom-[10%] left-[28px] w-1 bg-white/10 rounded-full"></div>

                <div className="flex flex-col md:flex-row justify-between gap-8 md:gap-4 relative z-10">
                  {statusSteps.map((step, index) => {
                    const currentIndex = getStatusIndex(orderData.status);
                    const isCompleted = index <= currentIndex;
                    const isCurrent = index === currentIndex;

                    return (
                      <div key={step.id} className="flex md:flex-col items-center gap-4 md:gap-3 flex-1">
                        <div
                          className={`w-14 h-14 shrink-0 rounded-full flex items-center justify-center border-4 transition-all duration-500 ${
                            isCompleted
                              ? 'bg-cyan-neon border-cyan-neon/30 text-black shadow-[0_0_20px_rgba(0,229,255,0.4)]'
                              : 'bg-[#1E1E1E] border-white/10 text-neutral-500'
                          }`}
                        >
                          {step.icon}
                        </div>
                        <div className="md:text-center">
                          <p className={`font-bold font-display uppercase tracking-wider ${isCompleted ? 'text-white' : 'text-neutral-500'}`}>
                            {step.label}
                          </p>
                          {isCurrent && step.id === 'SAIU_ENTREGA' && orderData.motoboys && (
                            <p className="text-cyan-neon text-xs font-bold mt-1 animate-pulse">
                              Seu motoboy {orderData.motoboys.nome} está a caminho!
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {orderData.status === 'ENTREGUE' && orderData.google_review_url && (
              <div className="mt-8 rounded-2xl border border-amber-400/30 bg-gradient-to-br from-amber-500/15 via-cyan-neon/5 to-transparent p-6 text-center space-y-4">
                <div className="inline-flex items-center justify-center gap-1.5 text-amber-400">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={22} className="fill-amber-400 text-amber-400" />
                  ))}
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-xl font-black font-display uppercase tracking-wider text-white">
                    Pedido Entregue! Curtiu a experiência?
                  </h3>
                  <p className="text-sm text-neutral-300 max-w-md mx-auto">
                    Avalie a <span className="text-cyan-neon font-bold">{orderData.google_unit_label || 'Vaiper Shop Rio'}</span> no Google — leva 10 segundos e ajuda muito a loja!
                  </p>
                </div>
                <a
                  href={orderData.google_review_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-eerie-black font-black uppercase tracking-widest text-xs sm:text-sm px-6 py-3.5 rounded-xl transition-all shadow-[0_0_24px_rgba(251,191,36,0.3)]"
                >
                  <Star size={16} className="fill-eerie-black" />
                  Avaliar 5 Estrelas no Google
                  <ExternalLink size={15} />
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderTracking;
