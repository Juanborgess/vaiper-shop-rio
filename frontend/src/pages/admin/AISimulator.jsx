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
} from 'lucide-react';

const QUICK_TESTS = [
  'Opa, quanto ta o Ignite V155? Ele e USB-C e quais sabores tem?',
  'Quero 1 Strawberry Ice pro Pechincha, Rua Mirataia 181 bloco 5 ap 809, meu nome e Juan, pago no PIX',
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
  const chatEndRef = useRef(null);

  useEffect(() => {
    const loadInstances = async () => {
      try {
        const { data } = await api.get('/admin/whatsapp/instances', { params: { refresh_live: false } });
        if (Array.isArray(data)) {
          setInstances(data);
          const current = data.find((i) => i.store_slug === storeSlug);
          if (current) {
            setToneStyle(current.tone_style || 'CARIOCA_AGIL');
            setCustomPrompt(current.system_prompt || '');
          }
        }
      } catch {
        toast.error('Erro ao carregar configuracoes da loja.');
      }
    };
    loadInstances();
  }, [storeSlug]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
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
      setHistory(Array.isArray(data.history) ? data.history : [...prevHistory, optimisticUser, { role: 'assistant', text: data.reply }]);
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
      toast.success(`Tom de voz e instrucoes salvos na ${storeSlug === 'stig' ? 'Stig Vape' : 'Vaiper Shop Rio'}!`);
    } catch {
      toast.error('Erro ao salvar configuracoes na loja.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-black text-white uppercase tracking-tight flex items-center gap-2">
            <Sparkles size={22} className="text-cyan-neon" />
            Simulador de Lapidacao IA
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Teste e ajuste o jeito que o robo fala usando o catalogo e fretes reais — sem enviar mensagens no WhatsApp.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-xl bg-eerie-black border border-white/[0.08] self-start lg:self-auto">
          {[
            { slug: 'vaiper', label: 'Vaiper Shop Rio', activeClass: 'bg-cyan-neon text-eerie-black' },
            { slug: 'stig', label: 'Stig Vape', activeClass: 'bg-purple-electric text-white' },
          ].map((tab) => (
            <button
              key={tab.slug}
              onClick={() => handleSelectStore(tab.slug)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                storeSlug === tab.slug ? tab.activeClass : 'text-neutral-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Controls Column */}
        <div className="lg:col-span-4 bg-eerie-black rounded-2xl border border-white/[0.07] p-4 space-y-4 self-start">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-300">
            <SlidersHorizontal size={14} className="text-cyan-neon" />
            Parametros de Teste
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Cenario de Horario
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setSimulateClosed(false)}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors ${
                  !simulateClosed
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-surface-dark border-white/[0.08] text-neutral-400 hover:text-white'
                }`}
              >
                Loja Aberta
              </button>
              <button
                onClick={() => setSimulateClosed(true)}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors inline-flex items-center justify-center gap-1.5 ${
                  simulateClosed
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-surface-dark border-white/[0.08] text-neutral-400 hover:text-white'
                }`}
              >
                <Clock size={13} />
                Fechada (Agendado)
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Tom de Voz
            </label>
            <select
              value={toneStyle}
              onChange={(e) => setToneStyle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-surface-dark border border-white/[0.08] text-xs text-white focus:outline-none focus:border-cyan-neon/50"
            >
              <option value="CARIOCA_AGIL">Carioca Agil (Padrao)</option>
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
              className="w-full px-3 py-2 rounded-xl bg-surface-dark border border-white/[0.08] text-xs text-white focus:outline-none focus:border-cyan-neon/50"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Instrucoes Personalizadas da Loja
            </label>
            <textarea
              rows={4}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Ex: Sempre destaque que entrega no Leblon leva 25 min. Se cliente pedir recomendacao doce, sugira Strawberry Banana..."
              className="w-full px-3 py-2 rounded-xl bg-surface-dark border border-white/[0.08] text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-neon/50 resize-none"
            />
          </div>

          <button
            onClick={handleSaveToStore}
            disabled={saving}
            className="w-full py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-bold text-xs uppercase tracking-wider hover:bg-cyan-400 transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Save size={14} />
            {saving ? 'Salvando...' : 'Salvar Estilo na Loja'}
          </button>

          <div className="pt-2 border-t border-white/[0.06] space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
              Testes Rapidos (1 clique)
            </p>
            <div className="space-y-1.5">
              {QUICK_TESTS.map((promptText, idx) => (
                <button
                  key={idx}
                  onClick={() => handleSend(promptText)}
                  disabled={sending}
                  className="w-full text-left px-2.5 py-2 rounded-xl bg-surface-dark border border-white/[0.06] hover:border-cyan-neon/40 text-[11px] text-neutral-300 hover:text-white transition-colors line-clamp-2 disabled:opacity-50"
                >
                  {promptText}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Chat Column */}
        <div
          className="lg:col-span-8 bg-eerie-black rounded-2xl border border-white/[0.07] flex flex-col overflow-hidden"
          style={{ height: '72vh', minHeight: '520px' }}
        >
          <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between gap-2 bg-surface-dark/60">
            <div className="flex items-center gap-2 min-w-0">
              <Bot size={16} className="text-cyan-neon shrink-0" />
              <span className="text-xs font-bold text-white uppercase tracking-wider truncate">
                Chat Simulado — {storeSlug === 'stig' ? 'Stig Vape' : 'Vaiper Shop Rio'}
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  simulateClosed
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {simulateClosed ? 'Loja Fechada' : 'Loja Aberta'}
              </span>
            </div>

            <button
              onClick={() => setHistory([])}
              className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-neutral-300 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw size={13} />
              Limpar
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0c0d10]">
            {history.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-neutral-500 space-y-2">
                <Sparkles size={28} className="text-neutral-700" />
                <p className="text-sm font-semibold text-neutral-300">Ambiente seguro de testes</p>
                <p className="text-xs max-w-md">
                  Digite abaixo como se fosse um cliente real ou clique em um dos testes rapidos ao lado para avaliar o tom de voz com o Jonathan.
                </p>
              </div>
            ) : (
              history.map((msg, idx) => {
                const isUser = msg.role === 'user';
                return (
                  <div key={idx} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border ${
                        isUser
                          ? 'bg-purple-electric/15 border-purple-electric/35 text-white rounded-tr-sm'
                          : 'bg-surface-dark border-white/[0.08] text-neutral-100 rounded-tl-sm'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-1 text-[10px] font-bold uppercase tracking-wider opacity-70">
                        {isUser ? <User size={11} /> : <Bot size={11} className="text-cyan-neon" />}
                        {isUser ? customerName || 'Cliente' : 'Robo IA'}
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
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 border-t border-white/[0.07] bg-surface-dark/60 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Digite como um cliente real..."
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-eerie-black border border-white/[0.1] text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-neon/50"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="px-4 py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-bold text-xs uppercase tracking-wider hover:bg-cyan-400 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send size={14} />
              Enviar
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AISimulator;
