import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import {
  Bot,
  QrCode,
  RefreshCw,
  Power,
  PauseCircle,
  PlayCircle,
  Save,
  Clock,
  Smartphone,
  ShieldCheck,
  MessageSquare,
  X,
  Unplug,
  Sliders,
} from 'lucide-react';

const DAYS_OF_WEEK = [
  { id: 0, label: 'Dom', short: 'D' },
  { id: 1, label: 'Seg', short: 'S' },
  { id: 2, label: 'Ter', short: 'T' },
  { id: 3, label: 'Qua', short: 'Q' },
  { id: 4, label: 'Qui', short: 'Q' },
  { id: 5, label: 'Sex', short: 'S' },
  { id: 6, label: 'Sáb', short: 'S' },
];

const OPERATION_MODES = [
  {
    id: 'OUT_OF_HOURS',
    title: 'Somente fora do expediente',
    desc: 'Se a loja abre 11h–23h, o robô assume das 23h01 às 10h59 e marca pedidos como Agendados.',
  },
  {
    id: 'CUSTOM_SCHEDULE',
    title: 'Dias e Horário Personalizado',
    desc: 'Escolha dias e janela exata do robô (com virada de madrugada, ex: 22:30 até 11:00).',
  },
  {
    id: 'ALWAYS_ON',
    title: '24 Horas (Sempre Ativo)',
    desc: 'Atende o dia todo e pausa automaticamente quando um humano responde no celular.',
  },
];

const STATUS_BADGE = {
  connected: {
    label: 'Conectado',
    dot: 'bg-emerald-400',
    pill: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  },
  connecting: {
    label: 'Reconectando / QR',
    dot: 'bg-amber-400 animate-pulse',
    pill: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
  },
  disconnected: {
    label: 'Desconectado',
    dot: 'bg-red-500',
    pill: 'bg-red-500/10 text-red-400 border-red-500/30',
  },
};

const toTimeInput = (val, fallback) => {
  if (!val) return fallback;
  return String(val).slice(0, 5);
};

const WhatsAppBot = () => {
  const [instances, setInstances] = useState([]);
  const [selectedSlug, setSelectedSlug] = useState('vaiper');
  const [activeTab, setActiveTab] = useState('schedule'); // 'schedule' | 'ai'
  const [onlyHandoffFilter, setOnlyHandoffFilter] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState(null);
  const [form, setForm] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [qrModal, setQrModal] = useState(null);

  const syncFormFromInstance = useCallback((inst) => {
    if (!inst) return;
    setForm({
      bot_enabled: Boolean(inst.bot_enabled),
      operation_mode: inst.operation_mode || 'OUT_OF_HOURS',
      open_days: Array.isArray(inst.open_days) ? inst.open_days : [0, 1, 2, 3, 4, 5, 6],
      open_time: toTimeInput(inst.open_time, '11:00'),
      close_time: toTimeInput(inst.close_time, '23:00'),
      bot_days: Array.isArray(inst.bot_days) ? inst.bot_days : [0, 1, 2, 3, 4, 5, 6],
      bot_start_time: toTimeInput(inst.bot_start_time, '23:00'),
      bot_end_time: toTimeInput(inst.bot_end_time, '11:00'),
      pix_key: inst.pix_key || '',
      store_url: inst.store_url || (inst.store_slug === 'vaiper' ? 'https://vaipershoprio.com.br' : ''),
      handoff_phone: inst.handoff_phone || '',
      tone_style: inst.tone_style || 'CARIOCA_AGIL',
      order_routing_mode: inst.order_routing_mode || 'MAIN_PANEL',
      system_prompt: inst.system_prompt || '',
      offline_message: inst.offline_message || '',
      notify_status_updates: inst.notify_status_updates !== false,
      followup_enabled: Boolean(inst.followup_enabled),
      followup_minutes: Number(inst.followup_minutes || 4),
    });
  }, []);

  const fetchInstances = useCallback(async (silent = false, refreshLive = true) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await api.get('/admin/whatsapp/instances', {
        params: { refresh_live: refreshLive },
      });
      setInstances(data || []);
      return data || [];
    } catch (err) {
      if (!silent) {
        toast.error('Erro ao carregar instâncias WhatsApp: ' + (err.response?.data?.detail || err.message));
      }
      return [];
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const fetchSessions = useCallback(async (slug, silent = false) => {
    if (!silent) setLoadingSessions(true);
    try {
      const { data } = await api.get(`/admin/whatsapp/${slug}/sessions`);
      setSessions(Array.isArray(data) ? data : []);
    } catch {
      if (!silent) setSessions([]);
    } finally {
      if (!silent) setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    fetchInstances(false, true).then((list) => {
      const target = list.find((i) => i.store_slug === 'vaiper') || list[0];
      if (target) {
        setSelectedSlug(target.store_slug);
        syncFormFromInstance(target);
        fetchSessions(target.store_slug, false);
      }
    });
  }, [fetchInstances, fetchSessions, syncFormFromInstance]);

  // Atualizacao em tempo real via SSE (sem flicker e sem sobrescrever formulario em edicao)
  useEffect(() => {
    const handleLiveUpdate = (event) => {
      const detail = event?.detail || {};
      fetchInstances(true, false);
      if (!detail.store_slug || detail.store_slug === selectedSlug) {
        fetchSessions(selectedSlug, true);
      }
    };

    window.addEventListener('vaiper:whatsapp-updated', handleLiveUpdate);
    const fallbackTimer = setInterval(() => {
      fetchInstances(true, false);
      fetchSessions(selectedSlug, true);
    }, 15000);

    return () => {
      window.removeEventListener('vaiper:whatsapp-updated', handleLiveUpdate);
      clearInterval(fallbackTimer);
    };
  }, [selectedSlug, fetchInstances, fetchSessions]);

  const currentInstance = instances.find((i) => i.store_slug === selectedSlug) || null;

  const handleSelectStore = (inst) => {
    setSelectedSlug(inst.store_slug);
    syncFormFromInstance(inst);
    fetchSessions(inst.store_slug);
  };

  useEffect(() => {
    if (!qrModal) return;
    const timer = setInterval(async () => {
      const updated = await fetchInstances(true);
      const match = updated.find((i) => i.store_slug === qrModal.store_slug);
      if (match && match.last_connection_status === 'connected') {
        toast.success(`${match.display_name} conectada ao WhatsApp!`);
        setQrModal(null);
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [qrModal, fetchInstances]);

  const handleGenerateQR = async (inst) => {
    setActionBusy(`qr-${inst.store_slug}`);
    try {
      const { data } = await api.get(`/admin/whatsapp/${inst.store_slug}/qrcode`);
      if (data.status === 'connected' && !data.base64) {
        toast.success(`${inst.display_name} já está conectada!`);
        await fetchInstances(true);
        return;
      }
      setQrModal({
        store_slug: inst.store_slug,
        display_name: inst.display_name,
        ...data,
      });
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Falha ao gerar QR Code.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleReconnect = async (inst) => {
    setActionBusy(`reconnect-${inst.store_slug}`);
    try {
      await api.post(`/admin/whatsapp/${inst.store_slug}/reconnect`);
      toast.success(`Reconexão iniciada para ${inst.display_name}.`);
      const list = await fetchInstances(true);
      const refreshed = list.find((i) => i.store_slug === selectedSlug);
      if (refreshed) syncFormFromInstance(refreshed);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Falha ao reconectar.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleLogoutInstance = async (inst) => {
    if (!window.confirm(`Desconectar o WhatsApp da loja ${inst.display_name}?`)) return;
    setActionBusy(`logout-${inst.store_slug}`);
    try {
      await api.post(`/admin/whatsapp/${inst.store_slug}/logout`);
      toast.success(`${inst.display_name} desconectada.`);
      await fetchInstances(true);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao desconectar.');
    } finally {
      setActionBusy(null);
    }
  };

  const handleToggleGlobalPause = async (inst) => {
    setActionBusy(`pause-${inst.store_slug}`);
    try {
      await api.post(`/admin/whatsapp/${inst.store_slug}/toggle-global-pause`);
      const list = await fetchInstances(true);
      const refreshed = list.find((i) => i.store_slug === selectedSlug);
      if (refreshed) syncFormFromInstance(refreshed);
      toast.success(inst.global_paused ? `Robô da ${inst.display_name} retomado.` : `Robô da ${inst.display_name} pausado.`);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao alternar pausa.');
    } finally {
      setActionBusy(null);
    }
  };

  const toggleDayInField = (field, dayId) => {
    setForm((prev) => {
      const current = prev[field] || [];
      const next = current.includes(dayId)
        ? current.filter((d) => d !== dayId)
        : [...current, dayId].sort((a, b) => a - b);
      return { ...prev, [field]: next };
    });
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!currentInstance || !form) return;
    setSaving(true);
    try {
      const payload = {
        ...form,
        open_time: `${form.open_time}:00`,
        close_time: `${form.close_time}:00`,
        bot_start_time: `${form.bot_start_time}:00`,
        bot_end_time: `${form.bot_end_time}:00`,
      };
      const { data } = await api.put(`/admin/whatsapp/${currentInstance.store_slug}/settings`, payload);
      setInstances((prev) => prev.map((i) => (i.store_slug === data.store_slug ? data : i)));
      syncFormFromInstance(data);
      toast.success(`Configurações da ${currentInstance.display_name} salvas!`);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao salvar configurações.');
    } finally {
      setSaving(false);
    }
  };

  const handleResumeSession = async (sessionId) => {
    if (!currentInstance) return;
    try {
      await api.post(`/admin/whatsapp/${currentInstance.store_slug}/sessions/${sessionId}/resume`);
      toast.success('Atendimento devolvido ao robô!');
      fetchSessions(currentInstance.store_slug);
      fetchInstances(true);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao reativar conversa.');
    }
  };

  const filteredSessions = onlyHandoffFilter ? sessions.filter((s) => s.handoff_active) : sessions;

  if (loading) {
    return (
      <div className="flex justify-center items-center py-32">
        <div className="w-10 h-10 border-4 border-cyan-neon border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tight font-display flex items-center gap-2.5">
            <Bot className="text-cyan-neon w-7 h-7" />
            Robô WhatsApp Multi-Loja
          </h2>
          <p className="text-neutral-400 text-sm mt-0.5">
            Conexão por QR Code, janelas de atendimento e personalidade independente para Vaiper e Stig Vape.
          </p>
        </div>

        <button
          onClick={() => {
            fetchInstances();
            if (currentInstance) fetchSessions(currentInstance.store_slug);
          }}
          className="px-3.5 py-2 rounded-xl bg-eerie-black border border-white/10 hover:border-cyan-neon/40 text-xs font-bold uppercase tracking-wider text-neutral-300 hover:text-cyan-neon inline-flex items-center gap-2 w-fit transition-colors"
        >
          <RefreshCw size={14} />
          Atualizar Status
        </button>
      </div>

      {/* Store Cards (Clean Side-by-Side Switcher) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {instances.map((inst) => {
          const isSelected = inst.store_slug === selectedSlug;
          const badge = STATUS_BADGE[inst.last_connection_status] || STATUS_BADGE.disconnected;
          const isStig = inst.store_slug === 'stig';

          return (
            <div
              key={inst.id}
              onClick={() => handleSelectStore(inst)}
              className={`bg-eerie-black rounded-2xl p-5 border transition-all cursor-pointer ${
                isSelected
                  ? isStig
                    ? 'border-purple-electric/70 ring-1 ring-purple-electric/30'
                    : 'border-cyan-neon/70 ring-1 ring-cyan-neon/30'
                  : 'border-white/[0.07] hover:border-white/20'
              }`}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                        isStig ? 'bg-purple-electric/20 text-purple-300' : 'bg-cyan-neon/15 text-cyan-neon'
                      }`}
                    >
                      {inst.store_slug.toUpperCase()}
                    </span>
                    <h3 className="text-lg font-black font-display text-white uppercase tracking-wide">
                      {inst.display_name}
                    </h3>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1 font-mono">
                    {inst.instance_name}
                    {inst.owner_phone ? ` • ${inst.owner_phone}` : ''}
                  </p>
                </div>

                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${badge.pill}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                  {badge.label}
                </span>
              </div>

              {/* Concise status summary */}
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-400 mb-4">
                <span className={inst.bot_enabled ? 'text-cyan-neon font-semibold' : 'text-neutral-500'}>
                  {inst.bot_enabled ? 'Robô ligado' : 'Robô desligado'}
                </span>
                <span>•</span>
                <span className={inst.is_bot_active_now ? 'text-emerald-400 font-semibold' : ''}>
                  {inst.is_bot_active_now ? 'Respondendo agora' : `Standby (${inst.bot_schedule_reason})`}
                </span>
                {inst.global_paused && (
                  <>
                    <span>•</span>
                    <span className="text-red-400 font-semibold">Pausa global ativa</span>
                  </>
                )}
              </div>

              {/* Clean Actions Row */}
              <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                <button
                  onClick={() => handleGenerateQR(inst)}
                  disabled={actionBusy === `qr-${inst.store_slug}`}
                  className="px-3 py-1.5 rounded-xl bg-cyan-neon text-eerie-black font-bold text-xs uppercase tracking-wider hover:bg-cyan-400 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <QrCode size={14} />
                  {actionBusy === `qr-${inst.store_slug}` ? 'Gerando...' : 'QR Code'}
                </button>

                <button
                  onClick={() => handleReconnect(inst)}
                  disabled={actionBusy === `reconnect-${inst.store_slug}`}
                  className="px-3 py-1.5 rounded-xl bg-surface-dark border border-white/10 hover:border-white/25 text-neutral-200 font-semibold text-xs uppercase tracking-wider transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw size={13} />
                  Reconectar (sem QR)
                </button>

                <button
                  onClick={() => handleToggleGlobalPause(inst)}
                  disabled={actionBusy === `pause-${inst.store_slug}`}
                  className={`px-3 py-1.5 rounded-xl font-semibold text-xs uppercase tracking-wider border transition-colors inline-flex items-center gap-1.5 ${
                    inst.global_paused
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                      : 'bg-surface-dark text-amber-300 border-white/10 hover:border-amber-500/30'
                  }`}
                >
                  {inst.global_paused ? <PlayCircle size={14} /> : <PauseCircle size={14} />}
                  {inst.global_paused ? 'Retomar Robô' : 'Pausa Global'}
                </button>

                {inst.last_connection_status !== 'disconnected' && (
                  <button
                    onClick={() => handleLogoutInstance(inst)}
                    disabled={actionBusy === `logout-${inst.store_slug}`}
                    className="p-1.5 rounded-xl bg-surface-dark border border-red-500/25 text-red-400 hover:bg-red-500/15 transition-colors ml-auto"
                    title="Desconectar aparelho"
                    aria-label="Desconectar aparelho"
                  >
                    <Unplug size={14} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Editor (8 cols) + Live Conversations (4 cols) */}
      {currentInstance && form && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSaveSettings}
            className="xl:col-span-8 bg-eerie-black border border-white/[0.07] rounded-2xl overflow-hidden"
          >
            {/* Top Header + Tabs */}
            <div className="p-5 pb-4 border-b border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-black font-display uppercase text-white">
                  Configurações — {currentInstance.display_name}
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  {currentInstance.store_slug === 'vaiper'
                    ? 'Dias e horário da loja sincronizam automaticamente com Configurações da Loja.'
                    : 'Regras e atendimento exclusivos da Stig Vape (mesmo catálogo e fretes).'}
                </p>
              </div>

              <label className="inline-flex items-center gap-3 bg-surface-dark border border-white/10 px-3.5 py-2 rounded-xl cursor-pointer w-fit shrink-0">
                <input
                  type="checkbox"
                  checked={form.bot_enabled}
                  onChange={(e) => setForm({ ...form, bot_enabled: e.target.checked })}
                  className="sr-only peer"
                />
                <Power size={16} className={form.bot_enabled ? 'text-cyan-neon' : 'text-neutral-500'} />
                <span className="text-xs font-bold uppercase tracking-wider text-white">
                  {form.bot_enabled ? 'Robô Ligado' : 'Robô Desligado'}
                </span>
                <div className="w-9 h-5 bg-white/10 rounded-full relative peer-checked:bg-cyan-neon/40 transition-colors">
                  <div
                    className={`w-3.5 h-3.5 rounded-full absolute top-[3px] transition-all ${
                      form.bot_enabled ? 'left-[18px] bg-cyan-neon' : 'left-[3px] bg-neutral-400'
                    }`}
                  />
                </div>
              </label>
            </div>

            {/* Clean Inner Tabs */}
            <div className="px-5 pt-3 border-b border-white/[0.06] flex gap-1 bg-black/20">
              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors ${
                  activeTab === 'schedule'
                    ? 'border-cyan-neon text-cyan-neon'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <Clock size={14} />
                Horários & Operação
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ai')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold uppercase tracking-wider border-b-2 transition-colors ${
                  activeTab === 'ai'
                    ? 'border-cyan-neon text-cyan-neon'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                <Sliders size={14} />
                Pix, Transbordo & IA
              </button>
            </div>

            <div className="p-5 space-y-5">
              {activeTab === 'schedule' ? (
                <>
                  {/* Store Open Hours */}
                  <div className="space-y-3 bg-surface-dark/50 border border-white/[0.06] rounded-xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-neutral-200">
                        Funcionamento da Loja (Define Pedidos Agendados)
                      </span>
                      <span className="text-[11px] font-mono text-neutral-400">Padrão: Dom–Dom • 11:00–23:00</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap gap-1.5">
                        {DAYS_OF_WEEK.map((day) => {
                          const active = form.open_days.includes(day.id);
                          return (
                            <button
                              key={day.id}
                              type="button"
                              onClick={() => toggleDayInField('open_days', day.id)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold uppercase border transition-colors ${
                                active
                                  ? 'bg-cyan-neon text-eerie-black border-cyan-neon'
                                  : 'bg-eerie-black text-neutral-400 border-white/10 hover:text-white'
                              }`}
                            >
                              {day.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          value={form.open_time}
                          onChange={(e) => setForm({ ...form, open_time: e.target.value })}
                          className="bg-eerie-black border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white focus:outline-none focus:border-cyan-neon [color-scheme:dark]"
                        />
                        <span className="text-xs text-neutral-500">às</span>
                        <input
                          type="time"
                          value={form.close_time}
                          onChange={(e) => setForm({ ...form, close_time: e.target.value })}
                          className="bg-eerie-black border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white focus:outline-none focus:border-cyan-neon [color-scheme:dark]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Operation Mode */}
                  <div className="space-y-3">
                    <label className="text-xs font-bold uppercase tracking-wider text-neutral-300 block">
                      Modo de Operação do Robô
                    </label>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {OPERATION_MODES.map((mode) => {
                        const selected = form.operation_mode === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setForm({ ...form, operation_mode: mode.id })}
                            className={`text-left p-3.5 rounded-xl border transition-all ${
                              selected
                                ? 'bg-cyan-neon/10 border-cyan-neon/70 text-white'
                                : 'bg-surface-dark/50 border-white/[0.07] text-neutral-400 hover:border-white/20'
                            }`}
                          >
                            <div className="font-bold text-xs uppercase tracking-wide text-white mb-1">{mode.title}</div>
                            <p className="text-[11px] leading-relaxed text-neutral-400">{mode.desc}</p>
                          </button>
                        );
                      })}
                    </div>

                    {form.operation_mode === 'CUSTOM_SCHEDULE' && (
                      <div className="space-y-3 bg-purple-electric/10 border border-purple-electric/30 rounded-xl p-4">
                        <div className="text-xs font-bold uppercase tracking-wider text-purple-300">
                          Janela Personalizada do Robô (Suporta Virada de Madrugada)
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex flex-wrap gap-1.5">
                            {DAYS_OF_WEEK.map((day) => {
                              const active = form.bot_days.includes(day.id);
                              return (
                                <button
                                  key={day.id}
                                  type="button"
                                  onClick={() => toggleDayInField('bot_days', day.id)}
                                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold uppercase border transition-colors ${
                                    active
                                      ? 'bg-purple-electric text-white border-purple-electric'
                                      : 'bg-eerie-black text-neutral-400 border-white/10 hover:text-white'
                                  }`}
                                >
                                  {day.label}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2">
                            <input
                              type="time"
                              value={form.bot_start_time}
                              onChange={(e) => setForm({ ...form, bot_start_time: e.target.value })}
                              className="bg-eerie-black border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white focus:outline-none focus:border-purple-electric [color-scheme:dark]"
                            />
                            <span className="text-xs text-neutral-400">até</span>
                            <input
                              type="time"
                              value={form.bot_end_time}
                              onChange={(e) => setForm({ ...form, bot_end_time: e.target.value })}
                              className="bg-eerie-black border border-white/10 rounded-lg px-2.5 py-1.5 text-sm text-white focus:outline-none focus:border-purple-electric [color-scheme:dark]"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs uppercase font-bold text-neutral-400 block mb-1.5">Chave Pix da Loja</label>
                      <input
                        type="text"
                        value={form.pix_key}
                        onChange={(e) => setForm({ ...form, pix_key: e.target.value })}
                        placeholder="Ex: 21967085812 ou CNPJ/Email"
                        className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon [color-scheme:dark]"
                      />
                    </div>

                    <div>
                      <label className="text-xs uppercase font-bold text-neutral-400 block mb-1.5">
                        WhatsApp Transbordo / Notificação
                      </label>
                      <input
                        type="text"
                        value={form.handoff_phone}
                        onChange={(e) => setForm({ ...form, handoff_phone: e.target.value })}
                        placeholder="Ex: 5521999999999"
                        className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon [color-scheme:dark]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-xs uppercase font-bold text-neutral-400 block mb-1.5">
                        Link Oficial do Site (enviado pelo robô para o cliente fechar pedido)
                      </label>
                      <input
                        type="url"
                        value={form.store_url || ''}
                        onChange={(e) => setForm({ ...form, store_url: e.target.value })}
                        placeholder={currentInstance.store_slug === 'vaiper' ? 'https://vaipershoprio.com.br' : 'https://site-da-stig-vape.com.br'}
                        className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
                      />
                    </div>

                    <div>
                      <label className="text-xs uppercase font-bold text-neutral-400 block mb-1.5">Tom de Voz do Agente</label>
                      <select
                        value={form.tone_style}
                        onChange={(e) => setForm({ ...form, tone_style: e.target.value })}
                        className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon [color-scheme:dark]"
                      >
                        <option value="CARIOCA_AGIL">Carioca Ágil e Amigável</option>
                        <option value="CONSULTIVO">Consultivo (Explica Specs)</option>
                        <option value="DIRETO">Direto ao Ponto</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-xs uppercase font-bold text-neutral-400 block mb-1.5">Roteamento de Pedidos</label>
                      <select
                        value={form.order_routing_mode}
                        onChange={(e) => setForm({ ...form, order_routing_mode: e.target.value })}
                        className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon [color-scheme:dark]"
                      >
                        <option value="MAIN_PANEL">Painel Principal (Vaiper)</option>
                        <option value="SEPARATE_TAB_AND_WHATSAPP">Aba Stig no Painel + Alerta WhatsApp</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="text-xs uppercase font-bold text-neutral-400 block mb-1.5">
                        Prompt Personalizado da Loja (Instruções para a IA)
                      </label>
                      <textarea
                        rows={4}
                        value={form.system_prompt}
                        onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
                        className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon leading-relaxed"
                      />
                    </div>

                    <div>
                      <label className="text-xs uppercase font-bold text-neutral-400 block mb-1.5">
                        Mensagem / Contexto Fora do Horário
                      </label>
                      <textarea
                        rows={2}
                        value={form.offline_message}
                        onChange={(e) => setForm({ ...form, offline_message: e.target.value })}
                        className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon leading-relaxed"
                      />
                    </div>

                    {/* Automacoes da Fase 6: Notificacao de Status + Follow-up Leve */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/[0.06]">
                      <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-surface-dark border border-white/[0.08] cursor-pointer">
                        <div>
                          <p className="text-xs font-bold text-white">Avisos de Status no WhatsApp</p>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            Avisa o cliente ao entrar em Preparo ou Saiu p/ Entrega (com motoboy).
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(form.notify_status_updates)}
                          onChange={(e) => setForm({ ...form, notify_status_updates: e.target.checked })}
                          className="mt-1 accent-cyan-400 w-4 h-4 shrink-0"
                        />
                      </label>

                      <div className="p-3 rounded-xl bg-surface-dark border border-white/[0.08] space-y-2">
                        <label className="flex items-start justify-between gap-3 cursor-pointer">
                          <div>
                            <p className="text-xs font-bold text-white">Follow-up Leve Automatico</p>
                            <p className="text-[11px] text-neutral-400 mt-0.5">
                              Envia 1 lembrete suave se o cliente parar no meio do pedido.
                            </p>
                          </div>
                          <input
                            type="checkbox"
                            checked={Boolean(form.followup_enabled)}
                            onChange={(e) => setForm({ ...form, followup_enabled: e.target.checked })}
                            className="mt-1 accent-cyan-400 w-4 h-4 shrink-0"
                          />
                        </label>
                        {form.followup_enabled && (
                          <div className="flex items-center gap-2 pt-1">
                            <span className="text-[11px] text-neutral-400">Aguardar:</span>
                            <input
                              type="number"
                              min={1}
                              max={30}
                              value={form.followup_minutes}
                              onChange={(e) => setForm({ ...form, followup_minutes: Number(e.target.value) || 4 })}
                              className="w-16 px-2 py-1 rounded-lg bg-eerie-black border border-white/10 text-xs text-white text-center"
                            />
                            <span className="text-[11px] text-neutral-400">min</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Clean Sticky Footer Bar inside Config Card */}
            <div className="px-5 py-3.5 bg-black/25 border-t border-white/[0.06] flex items-center justify-between gap-3">
              <span className="text-[11px] text-neutral-500">
                Alterações aplicam imediatamente para <strong className="text-neutral-300">{currentInstance.display_name}</strong>.
              </span>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-black text-xs uppercase tracking-wider hover:bg-cyan-400 transition-colors inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Save size={15} />
                {saving ? 'Salvando...' : `Salvar ${currentInstance.display_name}`}
              </button>
            </div>
          </form>

          {/* Right column: Handoffs & Recent Sessions */}
          <div className="xl:col-span-4 bg-eerie-black border border-white/[0.07] rounded-2xl p-5 flex flex-col max-h-[600px]">
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.06] mb-3 gap-2">
              <div>
                <h4 className="font-display font-black uppercase text-sm text-white flex items-center gap-2">
                  <MessageSquare size={15} className="text-cyan-neon" />
                  Conversas ({currentInstance.store_slug})
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Ao vivo
                  </span>
                </h4>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Handoff pausa o robô quando um atendente assume.
                </p>
              </div>
              {currentInstance.active_handoffs_count > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {currentInstance.active_handoffs_count} pausa
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 bg-surface-dark border border-white/5 p-1 rounded-lg mb-3 w-fit">
              <button
                type="button"
                onClick={() => setOnlyHandoffFilter(false)}
                className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase transition-colors ${
                  !onlyHandoffFilter ? 'bg-white/10 text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                Todas
              </button>
              <button
                type="button"
                onClick={() => setOnlyHandoffFilter(true)}
                className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase transition-colors ${
                  onlyHandoffFilter ? 'bg-amber-500/20 text-amber-300' : 'text-neutral-400 hover:text-white'
                }`}
              >
                Em Pausa
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {loadingSessions ? (
                <p className="text-xs text-neutral-500 text-center py-8">Carregando sessões...</p>
              ) : filteredSessions.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <ShieldCheck className="w-7 h-7 text-neutral-600 mx-auto" />
                  <p className="text-xs text-neutral-500">Nenhuma conversa nesta visualização.</p>
                </div>
              ) : (
                filteredSessions.map((sess) => (
                  <div
                    key={sess.id}
                    className={`p-3 rounded-xl border transition-colors ${
                      sess.handoff_active
                        ? 'bg-amber-500/10 border-amber-500/30'
                        : 'bg-surface-dark/60 border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white flex items-center gap-1.5">
                          <Smartphone size={13} className="text-neutral-400" />
                          {sess.customer_name || sess.customer_phone}
                        </div>
                        <div className="text-[11px] text-neutral-400 font-mono">{sess.customer_phone}</div>
                      </div>
                      {sess.handoff_active && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                          Humano
                        </span>
                      )}
                    </div>

                    {sess.last_preview && (
                      <p className="text-xs text-neutral-300 mt-2 line-clamp-2 bg-black/30 p-2 rounded-lg">
                        {sess.last_preview}
                      </p>
                    )}

                    <div className="flex items-center justify-between mt-2 text-[10px] text-neutral-500">
                      <span>{sess.messages_count} msgs</span>
                      {sess.handoff_active && (
                        <button
                          onClick={() => handleResumeSession(sess.id)}
                          className="text-cyan-neon hover:underline font-bold uppercase"
                        >
                          Devolver ao Robô
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setQrModal(null)}
        >
          <div
            className="bg-eerie-black border border-cyan-neon/30 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4 text-center relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setQrModal(null)}
              className="absolute top-4 right-4 text-neutral-400 hover:text-white"
              aria-label="Fechar"
            >
              <X size={20} />
            </button>

            <h3 className="text-xl font-black font-display uppercase text-white">
              Conectar {qrModal.display_name}
            </h3>
            <p className="text-xs text-neutral-400">
              Abra o WhatsApp no aparelho da loja &gt; Dispositivos Conectados &gt; Conectar um dispositivo e aponte a câmera.
            </p>

            {qrModal.base64 ? (
              <div className="bg-white p-4 rounded-2xl inline-block mx-auto shadow-lg">
                <img
                  src={qrModal.base64.startsWith('data:') ? qrModal.base64 : `data:image/png;base64,${qrModal.base64}`}
                  alt={`QR Code ${qrModal.display_name}`}
                  className="w-60 h-60 object-contain"
                />
              </div>
            ) : (
              <div className="bg-surface-dark border border-white/10 rounded-xl p-6 text-xs text-neutral-400">
                Aguardando imagem QR da Evolution API... Tente clicar novamente em 3 segundos.
              </div>
            )}

            {qrModal.pairing_code && (
              <div className="bg-surface-dark border border-white/10 rounded-xl p-3">
                <span className="text-[10px] uppercase font-bold text-neutral-400 block">Código de Pareamento</span>
                <span className="text-lg font-mono font-bold tracking-widest text-cyan-neon">
                  {qrModal.pairing_code}
                </span>
              </div>
            )}

            <p className="text-[11px] text-cyan-neon animate-pulse">
              Verificando conexão automaticamente a cada 4 segundos...
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default WhatsAppBot;
