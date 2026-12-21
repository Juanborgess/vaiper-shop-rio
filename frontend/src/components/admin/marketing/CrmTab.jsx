import { useState, useEffect } from 'react';
import { MessageCircle, Copy, ShieldCheck, ShoppingCart, Clock, Award, UserPlus, Trash2, Plus, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../services/api';

const SEGMENT_META = [
  { key: 'abandonados', label: 'Carrinhos Abandonados', icon: ShoppingCart, desc: 'Digitaram dados no checkout mas não finalizaram.' },
  { key: 'inativos_30d', label: 'Sumidos 30+ dias', icon: Clock, desc: 'Compraram há mais de 30 dias.' },
  { key: 'inativos_60d', label: 'Sumidos 60+ dias', icon: Clock, desc: 'Clientes antigos precisando de cupom de retorno.' },
  { key: 'vips', label: 'Clientes VIP', icon: Award, desc: '3+ pedidos ou mais de R$ 400 gastos.' },
  { key: 'primeira_compra', label: '1ª Compra', icon: UserPlus, desc: 'Compraram só 1 vez — ótima chance de recompra.' },
];

const formatWhatsAppPhone = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.startsWith('55') ? digits : `55${digits}`;
};

const formatRelativeTime = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - dt.getTime()) / 60000));
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `há ${diffH}h ${diffMin % 60}min`;
  const diffD = Math.floor(diffH / 24);
  return `há ${diffD} dia(s)`;
};

const formatExactDateTime = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const splitAbandonedPayload = (rawItens) => {
  const arr = Array.isArray(rawItens) ? rawItens : [];
  const meta = arr.find((i) => i && i._is_checkout_meta) || null;
  const products = arr.filter((i) => i && !i._is_checkout_meta);
  return { products, meta };
};

const renderMessageFromTemplate = (templateStr, lead) => {
  const firstName = String(lead.nome || 'Cliente').trim().split(/\s+/)[0] || 'Cliente';
  const { products } = splitAbandonedPayload(lead.itens);
  const itensTexto = products.length > 0
    ? products
        .map((i) => {
          const base = `${i.quantidade || 1}x ${i.nome || i.nome_produto || 'Item'}`;
          return i.sabores ? `${base} (${i.sabores})` : base;
        })
        .join(', ')
    : 'seu pedido';
  const subtotalTexto = lead.subtotal
    ? `R$ ${Number(lead.subtotal).toFixed(2).replace('.', ',')}`
    : '';

  return String(templateStr || '')
    .replaceAll('{nome}', firstName)
    .replaceAll('{itens}', itensTexto)
    .replaceAll('{subtotal}', subtotalTexto)
    .replaceAll('{cupom}', lead._cupom || 'VOLTA10')
    .replaceAll('{link}', window.location.origin || 'https://vaipershoprio.com.br');
};

const CrmTab = () => {
  const [loading, setLoading] = useState(true);
  const [activeSeg, setActiveSeg] = useState('abandonados');
  const [counts, setCounts] = useState({});
  const [segments, setSegments] = useState({});
  const [templates, setTemplates] = useState([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [customMsg, setCustomMsg] = useState('');
  const [cupomHint, setCupomHint] = useState('');

  const [showNewTpl, setShowNewTpl] = useState(false);
  const [newTplTitle, setNewTplTitle] = useState('');
  const [newTplMsg, setNewTplMsg] = useState('');

  const fetchCrm = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/marketing/crm/segments');
      if (data) {
        setCounts(data.counts || {});
        setSegments(data.segments || {});
        const tpls = data.templates || [];
        setTemplates(tpls);
        const match = tpls.find((t) => t.segmento === activeSeg) || tpls[0];
        if (match) {
          setSelectedTemplateId(match.id);
          setCustomMsg(match.mensagem_template);
          setCupomHint(match.cupom_codigo || '');
        }
      }
    } catch (err) {
      toast.error('Erro ao carregar segmentos do CRM');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCrm();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectSegment = (segKey) => {
    setActiveSeg(segKey);
    const match = templates.find((t) => t.segmento === segKey) || templates[0];
    if (match) {
      setSelectedTemplateId(match.id);
      setCustomMsg(match.mensagem_template);
      setCupomHint(match.cupom_codigo || '');
    }
  };

  const handleTemplateChange = (tplId) => {
    setSelectedTemplateId(tplId);
    const found = templates.find((t) => t.id === tplId);
    if (found) {
      setCustomMsg(found.mensagem_template);
      setCupomHint(found.cupom_codigo || '');
    }
  };

  const handleCreateTemplate = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/marketing/templates', {
        titulo: newTplTitle.trim(),
        segmento: activeSeg,
        mensagem_template: newTplMsg.trim(),
        cupom_codigo: cupomHint.trim() || null,
        ativo: true,
      });
      toast.success('Template salvo!');
      setShowNewTpl(false);
      setNewTplTitle('');
      setNewTplMsg('');
      fetchCrm();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao criar template');
    }
  };

  const handleDeleteTemplate = async (id) => {
    try {
      await api.delete(`/admin/marketing/templates/${id}`);
      toast.success('Template removido');
      fetchCrm();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao excluir template');
    }
  };

  const handleUpdateAbandonedStatus = async (id, status) => {
    try {
      await api.patch(`/admin/marketing/abandoned/${id}/status`, { status });
      fetchCrm();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao atualizar status');
    }
  };

  const handleCallWhatsApp = async (lead) => {
    const waPhone = formatWhatsAppPhone(lead.telefone);
    if (!waPhone) {
      toast.error('Telefone inválido');
      return;
    }
    const text = renderMessageFromTemplate(customMsg, { ...lead, _cupom: cupomHint });
    window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    if (activeSeg === 'abandonados' && lead.id && lead.status === 'PENDENTE') {
      await handleUpdateAbandonedStatus(lead.id, 'CHAMADO');
    }
  };

  const handleCopyMessage = async (lead) => {
    const text = renderMessageFromTemplate(customMsg, { ...lead, _cupom: cupomHint });
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Mensagem copiada!');
    } catch {
      toast.error('Não foi possível copiar automaticamente');
    }
  };

  const currentLeads = segments[activeSeg] || [];

  return (
    <div className="space-y-5">
      <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4 flex items-start gap-3">
        <ShieldCheck size={18} className="text-emerald-400 shrink-0 mt-0.5" />
        <p className="text-xs text-emerald-100/90 leading-relaxed">
          <b>Proteção Anti-Bloqueio do WhatsApp:</b> o sistema nunca dispara mensagens em massa sozinho. Você escolhe o cliente abaixo e clica em <b>Chamar no WhatsApp</b> com a mensagem pronta — 100% seguro contra banimento do chip.
        </p>
      </div>

      {/* Segmentos */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {SEGMENT_META.map((seg) => {
          const Icon = seg.icon;
          const active = activeSeg === seg.key;
          return (
            <button
              key={seg.key}
              type="button"
              onClick={() => handleSelectSegment(seg.key)}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                active
                  ? 'bg-cyan-neon/15 border-cyan-neon text-white shadow-[0_0_20px_rgba(0,229,255,0.12)]'
                  : 'bg-eerie-black border-white/5 text-zinc-400 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <Icon size={16} className={active ? 'text-cyan-neon' : 'text-zinc-500'} />
                <span className={`text-lg font-display font-black ${active ? 'text-cyan-neon' : 'text-white'}`}>
                  {counts[seg.key] ?? 0}
                </span>
              </div>
              <div className="text-xs font-bold leading-tight">{seg.label}</div>
            </button>
          );
        })}
      </div>

      {/* Editor de Mensagem / Template */}
      <div className="bg-eerie-black border border-white/5 rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">Modelo de Mensagem:</span>
            <select
              value={selectedTemplateId}
              onChange={(e) => handleTemplateChange(e.target.value)}
              className="bg-surface-dark border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>{t.titulo} ({t.segmento})</option>
              ))}
            </select>
            {selectedTemplateId && templates.length > 1 && (
              <button
                type="button"
                onClick={() => handleDeleteTemplate(selectedTemplateId)}
                className="p-1.5 text-red-400 hover:bg-red-500/10 rounded-lg"
                title="Excluir modelo selecionado"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowNewTpl((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-neon hover:underline"
          >
            <Plus size={14} /> {showNewTpl ? 'Fechar Novo Modelo' : 'Salvar Novo Modelo'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-3">
            <textarea
              rows={2}
              value={customMsg}
              onChange={(e) => setCustomMsg(e.target.value)}
              className="w-full bg-surface-dark border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-cyan-neon"
              placeholder="Variáveis disponíveis: {nome}, {itens}, {subtotal}, {cupom}"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-[10px] font-bold uppercase text-zinc-400">Cupom p/ {'{cupom}'}</label>
            <input
              type="text"
              value={cupomHint}
              onChange={(e) => setCupomHint(e.target.value.toUpperCase())}
              placeholder="Ex: VOLTA10"
              className="bg-surface-dark border border-white/10 rounded-xl px-3 py-2 text-xs text-white uppercase font-bold"
            />
          </div>
        </div>

        {showNewTpl && (
          <form onSubmit={handleCreateTemplate} className="bg-surface-dark border border-white/10 rounded-xl p-4 space-y-3">
            <div className="text-xs font-bold text-cyan-neon uppercase">Criar Novo Template para este Segmento</div>
            <input
              type="text"
              value={newTplTitle}
              onChange={(e) => setNewTplTitle(e.target.value)}
              placeholder="Nome do Template (Ex: Recuperação Fim de Semana)"
              className="w-full bg-eerie-black border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              required
            />
            <textarea
              rows={2}
              value={newTplMsg}
              onChange={(e) => setNewTplMsg(e.target.value)}
              placeholder="Oi {nome}! ..."
              className="w-full bg-eerie-black border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
              required
            />
            <button type="submit" className="bg-cyan-neon text-eerie-black font-bold text-xs uppercase px-4 py-2 rounded-lg">
              Salvar Template
            </button>
          </form>
        )}
      </div>

      {/* Lista de Leads */}
      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-zinc-500">Analisando base de clientes...</div>
        ) : currentLeads.length === 0 ? (
          <div className="p-8 text-center text-zinc-500">Nenhum cliente encontrado neste segmento no momento.</div>
        ) : (
          <div className="divide-y divide-white/5">
            {currentLeads.map((lead, idx) => {
              const { products, meta } = splitAbandonedPayload(lead.itens);
              const capturedIso = lead.updated_at || lead.created_at;
              return (
                <div key={lead.id || `${lead.telefone}-${idx}`} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-white/[0.02]">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-white text-sm">{lead.nome || 'Cliente'}</span>
                      <span className="text-xs text-zinc-400 font-mono">{lead.telefone}</span>
                      {lead.status && (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          lead.status === 'CHAMADO' ? 'bg-cyan-neon/15 text-cyan-neon' : 'bg-amber-500/15 text-amber-300'
                        }`}>
                          {lead.status}
                        </span>
                      )}
                      {activeSeg === 'abandonados' && capturedIso && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[11px] text-cyan-neon font-semibold">
                          <Clock size={11} />
                          Digitou em {formatExactDateTime(capturedIso)} ({formatRelativeTime(capturedIso)})
                        </span>
                      )}
                    </div>

                    {activeSeg === 'abandonados' ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-zinc-300">
                            Subtotal: <b className="text-emerald-400">R$ {Number(lead.subtotal || 0).toFixed(2).replace('.', ',')}</b>
                          </span>
                          {meta?.bairro && (
                            <span className="px-2 py-0.5 rounded bg-white/5 text-zinc-300 text-[11px]">
                              Bairro: <b>{meta.bairro}</b>
                            </span>
                          )}
                          {meta?.pagamento && (
                            <span className="px-2 py-0.5 rounded bg-white/5 text-zinc-300 text-[11px]">
                              Pag: <b>{meta.pagamento}</b>
                            </span>
                          )}
                          {meta?.endereco && (
                            <span className="px-2 py-0.5 rounded bg-white/5 text-zinc-300 text-[11px] truncate max-w-xs">
                              End: {meta.endereco}
                            </span>
                          )}
                          {lead.chamado_em && (
                            <span className="text-[11px] text-cyan-300">
                              • Chamado em {formatExactDateTime(lead.chamado_em)}
                            </span>
                          )}
                        </div>

                        {products.length > 0 && (
                          <div className="bg-surface-dark/70 border border-white/5 rounded-xl p-2.5 space-y-1">
                            {products.map((item, itemIdx) => (
                              <div key={itemIdx} className="flex items-start justify-between gap-2 text-xs">
                                <div className="min-w-0">
                                  <span className="font-bold text-white">{item.quantidade || 1}x</span>{' '}
                                  <span className="text-zinc-200">{item.nome || 'Item'}</span>
                                  {item.sabores && (
                                    <span className="text-[11px] text-cyan-neon/90 block pl-4">
                                      Sabores: {item.sabores}
                                    </span>
                                  )}
                                  {item.observacao && (
                                    <span className="text-[11px] text-zinc-400 italic block pl-4">
                                      Obs: {item.observacao}
                                    </span>
                                  )}
                                </div>
                                {item.preco !== undefined && (
                                  <span className="text-zinc-400 font-mono text-[11px] shrink-0">
                                    R$ {(Number(item.preco) * Number(item.quantidade || 1)).toFixed(2).replace('.', ',')}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400">
                        {lead.total_pedidos} pedido(s) • Total gasto: <b className="text-zinc-200">R$ {Number(lead.total_gasto || 0).toFixed(2).replace('.', ',')}</b>
                        {lead.dias_sem_comprar !== null && lead.dias_sem_comprar !== undefined && (
                          <span> • Último há {lead.dias_sem_comprar} dia(s)</span>
                        )}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCallWhatsApp(lead)}
                      className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-eerie-black font-bold text-xs uppercase px-3.5 py-2 rounded-xl transition-colors cursor-pointer"
                    >
                      <MessageCircle size={14} /> Chamar no WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(lead)}
                      className="inline-flex items-center gap-1.5 bg-white/5 hover:bg-white/10 text-zinc-200 font-bold text-xs uppercase px-3 py-2 rounded-xl border border-white/10 cursor-pointer"
                    >
                      <Copy size={13} /> Copiar
                    </button>
                    {activeSeg === 'abandonados' && lead.id && (
                      <>
                        {lead.status === 'PENDENTE' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateAbandonedStatus(lead.id, 'CHAMADO')}
                            className="inline-flex items-center gap-1 text-xs font-bold text-cyan-neon px-2.5 py-2 rounded-xl border border-cyan-neon/30 hover:bg-cyan-neon/10 cursor-pointer"
                            title="Marcar como já chamado"
                          >
                            <Check size={13} /> Chamado
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUpdateAbandonedStatus(lead.id, 'DESCARTADO')}
                          className="text-xs font-bold text-zinc-500 hover:text-red-400 px-2.5 py-2 cursor-pointer"
                        >
                          Descartar
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default CrmTab;
