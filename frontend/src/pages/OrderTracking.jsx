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
    <div className="min-h-screen bg-[var(--store-bg)] pt-8 sm:pt-12 pb-16 flex flex-col items-center transition-colors duration-200">
      <Helmet>
        <title>Rastreio de Pedido - Vaiper Shop Rio</title>
      </Helmet>

      <div className="w-full max-w-2xl px-4 sm:px-5">
        <Link to="/" className="inline-flex items-center gap-2 text-[var(--store-text-secondary)] hover:text-[var(--store-accent)] transition-colors mb-6 text-sm font-bold uppercase tracking-wider">
          <ChevronLeft size={16} /> Voltar para Loja
        </Link>

        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-5xl font-black font-display uppercase tracking-wider text-[var(--store-text)] mb-3">
            Rastreio de <span className="text-[var(--store-accent)]">Pedido</span>
          </h1>
          <p className="text-[var(--store-text-secondary)] text-sm md:text-base">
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
              className="w-full bg-[var(--store-surface)] border-2 border-[var(--store-border-strong)] rounded-2xl py-4 pl-5 pr-16 text-[var(--store-text)] text-lg font-bold font-display uppercase tracking-wider focus:outline-none focus:border-[var(--store-accent)] transition-colors placeholder:text-[var(--store-text-muted)] shadow-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="absolute right-3 bg-[var(--store-accent)] text-[var(--store-accent-fg)] p-3 rounded-xl hover:opacity-90 transition-opacity disabled:opacity-50"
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
            <div className="w-12 h-12 border-4 border-[var(--store-accent-border)] border-t-[var(--store-accent)] rounded-full animate-spin"></div>
          </div>
        )}

        {orderData && (
          <div className="bg-[var(--store-surface)] border border-[var(--store-border)] rounded-3xl p-6 md:p-10 shadow-[var(--store-shadow)] animate-in fade-in slide-in-from-bottom-8 duration-500 relative overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row justify-between md:items-center border-b border-[var(--store-border)] pb-6 mb-8 gap-4">
              <div>
                <p className="text-[var(--store-text-muted)] text-xs sm:text-sm font-bold uppercase tracking-widest mb-1">Código do Pedido</p>
                <p className="text-[var(--store-text)] text-2xl font-black font-display font-mono tabular-nums tracking-widest">
                  #{orderData.codigo_pedido}
                </p>
              </div>
              <div className="text-left md:text-right">
                <p className="text-[var(--store-text-muted)] text-xs sm:text-sm font-bold uppercase tracking-widest mb-1">Data</p>
                <p className="text-[var(--store-text)] text-sm font-bold">
                  {new Date(orderData.created_at).toLocaleDateString('pt-BR')} às {new Date(orderData.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>

            {orderData.status === 'CANCELADO' ? (
              <div className="text-center py-8">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-red-500/15 text-red-500 mb-4">
                  <X size={32} />
                </div>
                <h3 className="text-xl font-bold text-[var(--store-text)] uppercase tracking-wider mb-2">Pedido Cancelado</h3>
                <p className="text-[var(--store-text-secondary)]">Este pedido foi cancelado. Se tiver dúvidas, contate o suporte.</p>
              </div>
            ) : isScheduledPending ? (
              <div className="text-center py-8 border border-[var(--store-amber-border)] bg-[var(--store-amber-soft)] rounded-2xl relative overflow-hidden">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[var(--store-amber-soft)] text-[var(--store-amber)] mb-4 animate-pulse">
                  <Clock size={32} />
                </div>
                <h3 className="text-xl font-black font-display text-[var(--store-text)] uppercase tracking-wider mb-2">Pedido Agendado</h3>
                <p className="text-[var(--store-text-secondary)] px-4 max-w-md mx-auto leading-relaxed">
                  Recebemos o seu pedido, mas nossa loja encontra-se fechada neste momento. <br className="hidden md:block"/> Ele será processado com <span className="text-[var(--store-amber)] font-bold">prioridade máxima</span> assim que o expediente iniciar!
                </p>
              </div>
            ) : (
              <div className="relative">
                <div className="hidden md:block absolute top-[28px] left-[10%] right-[10%] h-1 bg-[var(--store-border)] rounded-full"></div>
                <div className="md:hidden absolute top-[10%] bottom-[10%] left-[28px] w-1 bg-[var(--store-border)] rounded-full"></div>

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
                              ? 'bg-[var(--store-accent)] border-[var(--store-accent-border)] text-[var(--store-accent-fg)] shadow-md'
                              : 'bg-[var(--store-bg-alt)] border-[var(--store-border-strong)] text-[var(--store-text-muted)]'
                          }`}
                        >
                          {step.icon}
                        </div>
                        <div className="md:text-center">
                          <p className={`font-bold font-display uppercase tracking-wider ${isCompleted ? 'text-[var(--store-text)]' : 'text-[var(--store-text-muted)]'}`}>
                            {step.label}
                          </p>
                          {isCurrent && step.id === 'SAIU_ENTREGA' && orderData.motoboys && (
                            <p className="text-[var(--store-accent)] text-xs font-bold mt-1 animate-pulse">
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
              <div className="mt-8 rounded-2xl border border-[var(--store-amber-border)] bg-[var(--store-amber-soft)] p-6 text-center space-y-4">
                <div className="inline-flex items-center justify-center gap-1.5 text-amber-500">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={22} className="fill-amber-400 text-amber-500" />
                  ))}
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg sm:text-xl font-black font-display uppercase tracking-wider text-[var(--store-text)]">
                    Pedido Entregue! Curtiu a experiência?
                  </h3>
                  <p className="text-sm text-[var(--store-text-secondary)] max-w-md mx-auto">
                    Avalie a <span className="text-[var(--store-accent)] font-bold">{orderData.google_unit_label || 'Vaiper Shop Rio'}</span> no Google — leva 10 segundos e ajuda muito a loja!
                  </p>
                </div>
                <a
                  href={orderData.google_review_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-eerie-black font-black uppercase tracking-widest text-xs sm:text-sm px-6 py-3.5 rounded-xl transition-all shadow-md"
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
