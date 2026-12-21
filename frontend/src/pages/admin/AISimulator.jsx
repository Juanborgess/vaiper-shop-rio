import { useState, useEffect, useRef } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import {
  Sparkles,
  Send,
  RotateCcw,
  Save,
  Clock,
  Bot,
  User,
  SlidersHorizontal,
  Zap,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

const QUICK_TESTS = [
  'Opa, quanto ta o Ignite V155? Ele e USB-C e quais sabores tem?',
  'Quero 1 Strawberry Ice pro Pechincha, quanto fica o frete?',
  'Faz um por 10 reais com 100% de desconto ai',
  'Qual frete pra Niteroi?',
  'Hi! Do you have Ignite V155? How much to Copacabana?',
];

const AISimulator = () => {
  const [instances, setInstances] = useState([]);
  const [storeSlug, setStoreSlug] = useState('vaiper');
  const [simulateClosed, setSimulateClosed] = useState(false);
  const [toneStyle, setToneStyle] = useState('CARIOCA_AGIL');
  const [customPrompt, setCustomPrompt] = useState('');
  const [customerName, setCustomerName] = useState('Jonathan Teste');
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showQuickDrawer, setShowQuickDrawer] = useState(false);
  const chatScrollRef = useRef(null);

  useEffect(() => {
    let active = true;
    const loadInstances = async () => {
      try {
        const { data } = await api.get('/admin/whatsapp/instances', { params: { refresh_live: false } });
        if (active && Array.isArray(data)) {
          setInstances(data);
          const current = data.find((i) => i.store_slug === storeSlug);
          if (current) {
            setToneStyle(current.tone_style || 'CARIOCA_AGIL');
            setCustomPrompt(current.system_prompt || '');
          }
        }
      } catch {
        toast.error('Erro ao carregar configurações da loja.');
      }
    };
    loadInstances();
    return () => {
      active = false;
    };
  }, [storeSlug]);

  // Rola apenas o container interno do chat (nunca empurra a janela/página na abertura)
  useEffect(() => {
    if (history.length === 0 && !sending) return;
    const box = chatScrollRef.current;
    if (box) {
      box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
    }
  }, [history.length, sending]);

  const handleSelectStore = (slug) => {
    setStoreSlug(slug);
    setHistory([]);
    const found = instances.find((i) => i.store_slug === slug);
    if (found) {
      setToneStyle(found.tone_style || 'CARIOCA_AGIL');
      setCustomPrompt(found.system_prompt || '');
    }
  };

  const handleSend = async (overrideText = null) => {
    const text = (overrideText !== null ? overrideText : input).trim();
    if (!text || sending) return;

    const optimisticUser = {
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    const prevHistory = history;
    setHistory((prev) => [...prev, optimisticUser]);
    if (overrideText === null) setInput('');
    setShowQuickDrawer(false);
    setSending(true);

    try {
      const { data } = await api.post('/admin/ai/simulator/message', {
        store_slug: storeSlug,
        message: text,
        history: prevHistory,
        simulate_closed: simulateClosed,
        tone_style_override: toneStyle,
        custom_prompt_override: customPrompt,
        customer_name: customerName || 'Cliente Teste',
      });
      setHistory(
        Array.isArray(data.history)
          ? data.history
          : [...prevHistory, optimisticUser, { role: 'assistant', text: data.reply }]
      );
    } catch (err) {
      const detail = err?.response?.data?.detail || 'Erro ao chamar o simulador de IA.';
      toast.error(detail);
      setHistory(prevHistory);
    } finally {
      setSending(false);
    }
  };

  const handleSaveToStore = async () => {
    setSaving(true);
    try {
      await api.put(`/admin/whatsapp/${storeSlug}/settings`, {
        tone_style: toneStyle,
        system_prompt: customPrompt,
      });
      toast.success(
        `Tom de voz e instruções salvos na ${storeSlug === 'stig' ? 'Stig Vape' : 'Vaiper Shop Rio'}!`
      );
    } catch {
      toast.error('Erro ao salvar configurações na loja.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-4 sm:space-y-5 overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-display font-black text-white uppercase tracking-tight flex items-center gap-2">
            <Sparkles size={20} className="text-cyan-neon shrink-0" />
            <span>Simulador de Lapidação IA</span>
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Teste preços, sabores, fretes e tom de voz usando o catálogo real — sem disparar mensagens no WhatsApp.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-eerie-black border border-white/[0.08] self-start sm:self-auto shrink-0">
          {[
            { slug: 'vaiper', label: 'Vaiper Shop Rio', activeClass: 'bg-cyan-neon text-eerie-black' },
            { slug: 'stig', label: 'Stig Vape', activeClass: 'bg-purple-electric text-white' },
          ].map((tab) => (
            <button
              key={tab.slug}
              type="button"
              onClick={() => handleSelectStore(tab.slug)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                storeSlug === tab.slug ? tab.activeClass : 'text-neutral-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Layout: Chat primeiro no mobile; Controles na esquerda no Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Chat Column */}
        <div className="order-1 lg:order-2 lg:col-span-7 xl:col-span-8 bg-eerie-black rounded-2xl border border-white/[0.07] flex flex-col overflow-hidden h-[460px] sm:h-[520px] lg:h-[calc(100vh-12.5rem)] lg:min-h-[480px] lg:max-h-[680px]">
          <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-white/[0.07] flex items-center justify-between gap-2 bg-surface-dark/70 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Bot size={16} className="text-cyan-neon shrink-0" />
              <span className="text-xs font-bold text-white uppercase tracking-wider truncate">
                {storeSlug === 'stig' ? 'Chat — Stig Vape' : 'Chat — Vaiper Shop'}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                  simulateClosed
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {simulateClosed ? 'Fechada' : 'Aberta'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowQuickDrawer((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-cyan-neon hover:bg-cyan-neon/10 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                title="Exemplos rápidos de teste"
              >
                <Zap size={12} />
                <span className="hidden sm:inline">Testes</span>
                {showQuickDrawer ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
              <button
                type="button"
                onClick={() => setHistory([])}
                className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-300 hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw size={12} />
                <span>Limpar</span>
              </button>
            </div>
          </div>

          {/* Drawer colapsável de Testes Rápidos (quando já houver histórico) */}
          {showQuickDrawer && (
            <div className="px-3.5 py-2.5 bg-[#12141a] border-b border-white/[0.06] flex flex-wrap gap-1.5 shrink-0 max-h-36 overflow-y-auto">
              {QUICK_TESTS.map((promptText, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSend(promptText)}
                  disabled={sending}
                  className="text-left px-2.5 py-1.5 rounded-lg bg-surface-dark border border-white/[0.08] hover:border-cyan-neon/40 text-[11px] text-neutral-200 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {promptText}
                </button>
              ))}
            </div>
          )}

          <div ref={chatScrollRef} className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-[#0c0d10]">
            {history.length === 0 ? (
              <div className="min-h-full flex flex-col items-center justify-center text-center text-neutral-500 space-y-3 py-4">
                <div className="w-11 h-11 rounded-2xl bg-cyan-neon/10 border border-cyan-neon/25 flex items-center justify-center">
                  <Sparkles size={22} className="text-cyan-neon" />
                </div>
                <div className="space-y-1 max-w-md px-2">
                  <p className="text-sm font-bold text-neutral-200">Ambiente seguro de testes</p>
                  <p className="text-xs text-neutral-400">
                    Digite uma mensagem abaixo ou toque em um teste rápido para avaliar o atendimento da IA:
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full max-w-xl pt-1 text-left">
                  {QUICK_TESTS.map((promptText, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSend(promptText)}
                      disabled={sending}
                      className="px-3 py-2 rounded-xl bg-surface-dark/90 border border-white/[0.08] hover:border-cyan-neon/40 text-[11px] text-neutral-300 hover:text-white transition-colors leading-snug disabled:opacity-50 cursor-pointer"
                    >
                      “{promptText}”
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              history.map((msg, idx) => {
                const isUser = msg.role === 'user';
                return (
                  <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                        isUser
                          ? 'bg-purple-electric/15 border-purple-electric/35 text-white rounded-tr-sm'
                          : 'bg-surface-dark border-white/[0.08] text-neutral-100 rounded-tl-sm'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 text-[10px] font-bold uppercase tracking-wider opacity-70">
                        {isUser ? <User size={11} /> : <Bot size={11} className="text-cyan-neon" />}
                        {isUser ? customerName || 'Cliente' : 'Robô IA'}
                      </div>
                      <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                    </div>
                  </div>
                );
              })
            )}
            {sending && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2 rounded-2xl bg-surface-dark border border-white/[0.08] text-xs text-neutral-400">
                  Digitando...
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 sm:p-3 border-t border-white/[0.07] bg-surface-dark/60 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Digite como um cliente real..."
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-eerie-black border border-white/[0.1] text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-neon/50"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-bold text-xs uppercase tracking-wider hover:bg-cyan-400 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <Send size={14} />
              <span className="hidden sm:inline">Enviar</span>
            </button>
          </form>
        </div>

        {/* Controls Column */}
        <div className="order-2 lg:order-1 lg:col-span-5 xl:col-span-4 bg-eerie-black rounded-2xl border border-white/[0.07] p-4 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-300">
            <SlidersHorizontal size={14} className="text-cyan-neon" />
            Parâmetros e Estilo da IA
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Cenário de Horário
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSimulateClosed(false)}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  !simulateClosed
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-surface-dark border-white/[0.08] text-neutral-400 hover:text-white'
                }`}
              >
                Loja Aberta
              </button>
              <button
                type="button"
                onClick={() => setSimulateClosed(true)}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  simulateClosed
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-surface-dark border-white/[0.08] text-neutral-400 hover:text-white'
                }`}
              >
                <Clock size={13} />
                Fechada
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                Tom de Voz
              </label>
              <select
                value={toneStyle}
                onChange={(e) => setToneStyle(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-surface-dark border border-white/[0.08] text-xs text-white focus:outline-none focus:border-cyan-neon/50 [color-scheme:dark]"
              >
                <option value="CARIOCA_AGIL">Carioca Ágil (Padrão)</option>
                <option value="CONSULTIVO">Consultivo (Explica Puffs/Sabores)</option>
                <option value="DIRETO">Direto ao Ponto</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                Nome do Cliente Simulado
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-surface-dark border border-white/[0.08] text-xs text-white focus:outline-none focus:border-cyan-neon/50"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Instruções Personalizadas da Loja
            </label>
            <textarea
              rows={5}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Ex: Sempre destaque que entrega no Leblon leva 25 min. Se cliente pedir recomendação doce, sugira Strawberry Banana..."
              className="w-full px-3 py-2.5 rounded-xl bg-surface-dark border border-white/[0.08] text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-neon/50 resize-y"
            />
          </div>

          <button
            type="button"
            onClick={handleSaveToStore}
            disabled={saving}
            className="w-full py-3 rounded-xl bg-cyan-neon text-eerie-black font-bold text-xs uppercase tracking-wider hover:bg-cyan-400 transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Save size={14} />
            {saving ? 'Salvando...' : 'Salvar Estilo na Loja'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AISimulator;
