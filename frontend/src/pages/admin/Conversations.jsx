import { useState, useEffect, useCallback, useRef } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import {
  MessageSquare,
  Search,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  ExternalLink,
  Eye,
  Clock,
  ArrowLeft,
  Bot,
  User,
  Headphones,
  ShieldAlert,
} from 'lucide-react';

const formatTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
};

const formatDateTime = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const Conversations = () => {
  const [instances, setInstances] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState('vaiper');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'bot' | 'paused'
  const [searchTerm, setSearchTerm] = useState('');
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [sessionDetail, setSessionDetail] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionBusy, setActionBusy] = useState('');
  const [liveConnected, setLiveConnected] = useState(false);
  const chatEndRef = useRef(null);

  const activeInstance = instances.find((i) => i.store_slug === selectedSlug) || null;

  const fetchInstances = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/whatsapp/instances', { params: { refresh_live: false } });
      if (Array.isArray(data)) setInstances(data);
    } catch {
      // ignore transient error
    }
  }, []);

  const fetchSessions = useCallback(async (slug, { silent = false } = {}) => {
    if (!silent) setLoadingList(true);
    try {
      const { data } = await api.get(`/admin/whatsapp/${slug}/sessions`);
      if (Array.isArray(data)) setSessions(data);
    } catch {
      if (!silent) toast.error('Erro ao carregar conversas.');
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, []);

  const fetchSessionDetail = useCallback(async (slug, sid, { silent = false } = {}) => {
    if (!sid) {
      setSessionDetail(null);
      return;
    }
    if (!silent) setLoadingDetail(true);
    try {
      // GET silencioso: apenas le o historico SEM pausar o robo
      const { data } = await api.get(`/admin/whatsapp/${slug}/sessions/${sid}`);
      setSessionDetail(data);
    } catch {
      if (!silent) toast.error('Nao foi possivel abrir o historico desta conversa.');
    } finally {
      if (!silent) setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    fetchInstances();
  }, [fetchInstances]);

  useEffect(() => {
    setSelectedSessionId(null);
    setSessionDetail(null);
    fetchSessions(selectedSlug);
  }, [selectedSlug, fetchSessions]);

  useEffect(() => {
    if (selectedSessionId) {
      fetchSessionDetail(selectedSlug, selectedSessionId);
    }
  }, [selectedSlug, selectedSessionId, fetchSessionDetail]);

  // Atualizacao em tempo real via SSE global (AdminLayout dispara 'whatsapp-updated')
  useEffect(() => {
    setLiveConnected(true);
    const onLiveUpdate = (evt) => {
      const detail = evt?.detail || {};
      fetchInstances();
      if (!detail.store_slug || detail.store_slug === selectedSlug) {
        fetchSessions(selectedSlug, { silent: true });
        if (selectedSessionId) {
          fetchSessionDetail(selectedSlug, selectedSessionId, { silent: true });
        }
      }
    };
    window.addEventListener('whatsapp-updated', onLiveUpdate);
    const poll = setInterval(() => {
      fetchSessions(selectedSlug, { silent: true });
      if (selectedSessionId) {
        fetchSessionDetail(selectedSlug, selectedSessionId, { silent: true });
      }
    }, 15000);
    return () => {
      window.removeEventListener('whatsapp-updated', onLiveUpdate);
      clearInterval(poll);
    };
  }, [selectedSlug, selectedSessionId, fetchInstances, fetchSessions, fetchSessionDetail]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [sessionDetail?.messages_history?.length]);

  const handleGlobalPause = async ({ minutes = null, resume = false }) => {
    setActionBusy(resume ? 'global-resume' : `global-${minutes || 'indef'}`);
    try {
      const { data } = await api.post(`/admin/whatsapp/${selectedSlug}/global-pause`, {
        minutes,
        resume,
      });
      setInstances((prev) => prev.map((i) => (i.store_slug === selectedSlug ? data : i)));
      if (resume) {
        toast.success(`Robo ${data.display_name} religado agora!`);
      } else if (minutes) {
        toast.success(`Pausa global ativada por ${minutes} min.`);
      } else {
        toast.success('Pausa global indeterminada ativada.');
      }
    } catch {
      toast.error('Erro ao alterar pausa global.');
    } finally {
      setActionBusy('');
    }
  };

  const handlePauseSession = async () => {
    if (!sessionDetail) return;
    setActionBusy('pause-session');
    try {
      await api.post(`/admin/whatsapp/${selectedSlug}/sessions/${sessionDetail.id}/pause`, {
        minutes: 120,
        reason: 'manual_admin_pause',
      });
      toast.success('Robo pausado nesta conversa. Voce assumiu o atendimento.');
      await fetchSessions(selectedSlug, { silent: true });
      await fetchSessionDetail(selectedSlug, sessionDetail.id, { silent: true });
      fetchInstances();
    } catch {
      toast.error('Erro ao pausar robo nesta conversa.');
    } finally {
      setActionBusy('');
    }
  };

  const handleResumeSession = async () => {
    if (!sessionDetail) return;
    setActionBusy('resume-session');
    try {
      const { data } = await api.post(
        `/admin/whatsapp/${selectedSlug}/sessions/${sessionDetail.id}/resume`,
        null,
        { params: { auto_reply: true } }
      );
      if (data?.catchup_scheduled) {
        toast.success('Robo retomado! Respondendo mensagens pendentes automaticamente.');
      } else {
        toast.success('Robo retomado nesta conversa.');
      }
      await fetchSessions(selectedSlug, { silent: true });
      await fetchSessionDetail(selectedSlug, sessionDetail.id, { silent: true });
      fetchInstances();
    } catch {
      toast.error('Erro ao retomar robo.');
    } finally {
      setActionBusy('');
    }
  };

  const handleResetSession = async () => {
    if (!sessionDetail) return;
    setActionBusy('reset-session');
    try {
      await api.post(`/admin/whatsapp/${selectedSlug}/sessions/${sessionDetail.id}/reset`);
      toast.success('Memoria da conversa reiniciada do zero.');
      await fetchSessions(selectedSlug, { silent: true });
      await fetchSessionDetail(selectedSlug, sessionDetail.id, { silent: true });
      fetchInstances();
    } catch {
      toast.error('Erro ao reiniciar sessao.');
    } finally {
      setActionBusy('');
    }
  };

  const filteredSessions = sessions.filter((s) => {
    if (statusFilter === 'bot' && s.handoff_active) return false;
    if (statusFilter === 'paused' && !s.handoff_active) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      const nameMatch = (s.customer_name || '').toLowerCase().includes(q);
      const phoneMatch = (s.customer_phone || '').toLowerCase().includes(q);
      const previewMatch = (s.last_preview || '').toLowerCase().includes(q);
      if (!nameMatch && !phoneMatch && !previewMatch) return false;
    }
    return true;
  });

  const cleanWaDigits = (phone) => String(phone || '').replace(/\D/g, '');

  return (
    <div className="space-y-4">
      {/* Header + Store Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-display font-black text-white uppercase tracking-tight">
              Central de Conversas
            </h1>
            {liveConnected && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Ao vivo
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-400 mt-0.5 flex items-center gap-1.5">
            <Eye size={13} className="text-cyan-neon shrink-0" />
            Monitoramento silencioso: abrir e ler uma conversa não pausa o robô automaticamente.
          </p>
        </div>

        {/* Store Selector Pills */}
        <div className="inline-flex items-center p-1 rounded-xl bg-eerie-black border border-white/[0.08] self-start lg:self-auto">
          {[
            { slug: 'vaiper', label: 'Vaiper Shop Rio', activeClass: 'bg-cyan-neon text-eerie-black' },
            { slug: 'stig', label: 'Stig Vape', activeClass: 'bg-purple-electric text-white' },
          ].map((tab) => (
            <button
              key={tab.slug}
              onClick={() => setSelectedSlug(tab.slug)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                selectedSlug === tab.slug ? tab.activeClass : 'text-neutral-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Global Pause Control Bar */}
      {activeInstance && (
        <div
          className={`rounded-2xl p-3.5 border flex flex-col md:flex-row md:items-center md:justify-between gap-3 ${
            activeInstance.global_paused
              ? 'bg-red-500/10 border-red-500/30'
              : 'bg-eerie-black border-white/[0.07]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert
              size={18}
              className={activeInstance.global_paused ? 'text-red-400 shrink-0' : 'text-cyan-neon shrink-0'}
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white uppercase tracking-wide truncate">
                Pausa Global — {activeInstance.display_name}
              </p>
              <p className="text-[11px] text-neutral-400 truncate">
                {activeInstance.global_paused
                  ? activeInstance.global_paused_until
                    ? `Robô pausado até ${formatDateTime(activeInstance.global_paused_until)}`
                    : 'Robô em pausa global por tempo indeterminado'
                  : activeInstance.is_bot_active_now
                  ? 'Robô ativo e respondendo clientes normalmente'
                  : `Standby (${activeInstance.bot_schedule_reason || 'fora do horário'})`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeInstance.global_paused ? (
              <button
                onClick={() => handleGlobalPause({ resume: true })}
                disabled={Boolean(actionBusy)}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500 text-eerie-black font-bold text-xs uppercase tracking-wider hover:bg-emerald-400 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <PlayCircle size={14} />
                Religar Agora
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleGlobalPause({ minutes: 30 })}
                  disabled={Boolean(actionBusy)}
                  className="px-3 py-1.5 rounded-xl bg-surface-dark border border-white/10 hover:border-amber-500/40 text-amber-300 font-semibold text-xs transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Clock size={13} />
                  Pausar 30 min
                </button>
                <button
                  onClick={() => handleGlobalPause({ minutes: 60 })}
                  disabled={Boolean(actionBusy)}
                  className="px-3 py-1.5 rounded-xl bg-surface-dark border border-white/10 hover:border-amber-500/40 text-amber-300 font-semibold text-xs transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Clock size={13} />
                  Pausar 1h
                </button>
                <button
                  onClick={() => handleGlobalPause({ minutes: null, resume: false })}
                  disabled={Boolean(actionBusy)}
                  className="px-3 py-1.5 rounded-xl bg-red-500/15 border border-red-500/30 hover:bg-red-500/25 text-red-300 font-semibold text-xs transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <PauseCircle size={13} />
                  Pausar Indeterminado
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Split View: Sessions List + Live Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[560px]">
        {/* Left Pane: Conversation List */}
        <div
          className={`lg:col-span-4 bg-eerie-black rounded-2xl border border-white/[0.07] flex flex-col overflow-hidden ${
            selectedSessionId ? 'hidden lg:flex' : 'flex'
          }`}
          style={{ maxHeight: '72vh' }}
        >
          <div className="p-3 border-b border-white/[0.06] space-y-2.5">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar nome ou telefone..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-surface-dark border border-white/[0.08] text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-neon/50"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface-dark">
              {[
                { id: 'all', label: `Todas (${sessions.length})` },
                { id: 'bot', label: 'Robô Ativo' },
                { id: 'paused', label: `Pausadas (${sessions.filter((s) => s.handoff_active).length})` },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => setStatusFilter(f.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors truncate ${
                    statusFilter === f.id
                      ? 'bg-white/10 text-white'
                      : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05]">
            {loadingList ? (
              <div className="p-6 text-center text-xs text-neutral-500">Carregando conversas...</div>
            ) : filteredSessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500 space-y-2">
                <MessageSquare size={24} className="mx-auto text-neutral-600" />
                <p>Nenhuma conversa encontrada para este filtro.</p>
              </div>
            ) : (
              filteredSessions.map((sess) => {
                const isActive = sess.id === selectedSessionId;
                return (
                  <button
                    key={sess.id}
                    onClick={() => setSelectedSessionId(sess.id)}
                    className={`w-full text-left p-3.5 transition-colors hover:bg-white/[0.03] ${
                      isActive ? 'bg-cyan-neon/[0.08] border-l-2 border-cyan-neon' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-white truncate">
                        {sess.customer_name || sess.customer_phone}
                      </p>
                      <span className="text-[10px] text-neutral-500 shrink-0">
                        {formatTime(sess.last_message_at)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="text-[11px] font-mono text-neutral-500 truncate">
                        {sess.customer_phone}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          sess.handoff_active
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : 'bg-cyan-neon/10 text-cyan-neon border border-cyan-neon/25'
                        }`}
                      >
                        {sess.handoff_active ? 'Humano' : 'Robô'}
                      </span>
                    </div>

                    <p className="text-xs text-neutral-400 truncate mt-1.5">
                      {sess.last_preview || 'Sem mensagens registradas'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Live Chat Viewer */}
        <div
          className={`lg:col-span-8 bg-eerie-black rounded-2xl border border-white/[0.07] flex flex-col overflow-hidden ${
            selectedSessionId ? 'flex' : 'hidden lg:flex'
          }`}
          style={{ maxHeight: '72vh' }}
        >
          {!selectedSessionId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-neutral-500 space-y-2">
              <MessageSquare size={32} className="text-neutral-700" />
              <p className="text-sm font-semibold text-neutral-300">Selecione uma conversa</p>
              <p className="text-xs max-w-sm">
                Acompanhe atendimentos ao vivo em modo silencioso, pause para assumir manualmente ou devolva para o robô retomar de onde parou.
              </p>
            </div>
          ) : loadingDetail && !sessionDetail ? (
            <div className="flex-1 flex items-center justify-center text-xs text-neutral-500">
              Carregando histórico...
            </div>
          ) : sessionDetail ? (
            <>
              {/* Thread Header */}
              <div className="p-3.5 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-surface-dark/60">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    onClick={() => setSelectedSessionId(null)}
                    className="lg:hidden p-1.5 rounded-lg bg-white/5 text-neutral-300 hover:text-white"
                    title="Voltar"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-white truncate">
                        {sessionDetail.customer_name || sessionDetail.customer_phone}
                      </h2>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          sessionDetail.handoff_active
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : 'bg-cyan-neon/10 text-cyan-neon border border-cyan-neon/25'
                        }`}
                      >
                        {sessionDetail.handoff_active ? 'Pausado (Humano)' : 'Robô Ativo'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-neutral-400 truncate">
                      {sessionDetail.customer_phone} • {sessionDetail.messages_count} msgs
                    </p>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  {sessionDetail.handoff_active ? (
                    <button
                      onClick={handleResumeSession}
                      disabled={Boolean(actionBusy)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500 text-eerie-black font-bold text-xs hover:bg-emerald-400 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <PlayCircle size={14} />
                      Retomar Robô
                    </button>
                  ) : (
                    <button
                      onClick={handlePauseSession}
                      disabled={Boolean(actionBusy)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold text-xs hover:bg-amber-500/25 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <PauseCircle size={14} />
                      Pausar Robô
                    </button>
                  )}

                  <button
                    onClick={handleResetSession}
                    disabled={Boolean(actionBusy)}
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-300 hover:text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                    title="Limpar memoria da conversa"
                  >
                    <RotateCcw size={13} />
                    Reiniciar
                  </button>

                  <a
                    href={`https://wa.me/${cleanWaDigits(sessionDetail.customer_phone)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-300 hover:text-cyan-neon text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                  >
                    <ExternalLink size={13} />
                    WhatsApp
                  </a>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0c0d10]">
                {(sessionDetail.messages_history || []).length === 0 ? (
                  <div className="text-center text-xs text-neutral-500 py-10">
                    Nenhuma mensagem nesta sessão.
                  </div>
                ) : (
                  (sessionDetail.messages_history || []).map((msg, idx) => {
                    const role = msg.role || 'user';
                    const isUser = role === 'user';
                    const isHuman = role === 'human_agent';
                    return (
                      <div
                        key={msg.message_id || `${idx}-${msg.timestamp || ''}`}
                        className={`flex ${isUser ? 'justify-start' : 'justify-end'}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                            isUser
                              ? 'bg-surface-dark border-white/[0.08] text-neutral-100 rounded-tl-sm'
                              : isHuman
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-100 rounded-tr-sm'
                              : 'bg-cyan-neon/10 border-cyan-neon/25 text-white rounded-tr-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 mb-1 text-[10px] font-bold uppercase tracking-wider opacity-75">
                            <span className="inline-flex items-center gap-1">
                              {isUser ? (
                                <>
                                  <User size={11} /> Cliente
                                </>
                              ) : isHuman ? (
                                <>
                                  <Headphones size={11} /> Atendente
                                </>
                              ) : (
                                <>
                                  <Bot size={11} /> {msg.is_followup ? 'Robô (Follow-up)' : 'Robô IA'}
                                </>
                              )}
                            </span>
                            <span>{formatTime(msg.timestamp)}</span>
                          </div>
                          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default Conversations;
