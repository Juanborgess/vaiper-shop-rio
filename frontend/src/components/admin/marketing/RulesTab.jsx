import { useState, useEffect } from 'react';
import { Zap, Truck, ShieldAlert, Plus, Trash2, Edit2, CheckCircle, XCircle, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../services/api';

const DIAS = [
  { id: 0, nome: 'Dom' },
  { id: 1, nome: 'Seg' },
  { id: 2, nome: 'Ter' },
  { id: 3, nome: 'Qua' },
  { id: 4, nome: 'Qui' },
  { id: 5, nome: 'Sex' },
  { id: 6, nome: 'Sáb' },
];

const TIPOS_REGRA = [
  { value: 'PROGRESSIVO_QTD', label: 'Desconto Progressivo por Qtd' },
  { value: 'LEVE_X_PAGUE_Y', label: 'Leve X Pague Y (Combo Auto)' },
  { value: 'RELAMPAGO', label: 'Oferta Relâmpago (Data/Hora)' },
];

const RulesTab = ({ produtos, categories }) => {
  const [freteAtivo, setFreteAtivo] = useState(false);
  const [freteMinimo, setFreteMinimo] = useState('200');
  const [savingFrete, setSavingFrete] = useState(false);

  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editRule, setEditRule] = useState(null);

  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [tipo, setTipo] = useState('PROGRESSIVO_QTD');
  const [descontoPct, setDescontoPct] = useState('10');
  const [descontoVal, setDescontoVal] = useState('');
  const [qtdMinima, setQtdMinima] = useState('2');
  const [pagueQtd, setPagueQtd] = useState('2');
  const [categoriaId, setCategoriaId] = useState('');
  const [produtosIds, setProdutosIds] = useState([]);
  const [diasSemana, setDiasSemana] = useState([0, 1, 2, 3, 4, 5, 6]);
  const [inicioEm, setInicioEm] = useState('');
  const [fimEm, setFimEm] = useState('');
  const [badgeTexto, setBadgeTexto] = useState('PROMO');
  const [acumularCupom, setAcumularCupom] = useState(false);
  const [ativo, setAtivo] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const [cfgRes, rulesRes] = await Promise.all([
        api.get('/config'),
        api.get('/admin/marketing/rules'),
      ]);
      if (cfgRes.data) {
        setFreteAtivo(Boolean(cfgRes.data.frete_gratis_ativo));
        setFreteMinimo(String(cfgRes.data.frete_gratis_minimo || 200));
      }
      if (Array.isArray(rulesRes.data)) {
        setRules(rulesRes.data);
      }
    } catch (err) {
      toast.error('Erro ao carregar regras de promoção');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleSaveFrete = async () => {
    setSavingFrete(true);
    try {
      await api.put('/admin/config', {
        frete_gratis_ativo: freteAtivo,
        frete_gratis_minimo: Math.max(0, parseFloat(freteMinimo) || 0),
      });
      toast.success('Regra de Frete Grátis salva!');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao salvar frete grátis');
    } finally {
      setSavingFrete(false);
    }
  };

  const toLocalInput = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openModal = (rule = null) => {
    setEditRule(rule);
    setTitulo(rule?.titulo || '');
    setDescricao(rule?.descricao || '');
    setTipo(rule?.tipo || 'PROGRESSIVO_QTD');
    setDescontoPct(rule ? String(rule.desconto_percentual || 0) : '10');
    setDescontoVal(rule && rule.desconto_valor ? String(rule.desconto_valor) : '');
    setQtdMinima(rule ? String(rule.qtd_minima || 2) : '2');
    setPagueQtd(rule?.pague_qtd ? String(rule.pague_qtd) : '2');
    setCategoriaId(rule?.categoria_id || '');
    setProdutosIds(rule?.produtos_ids || []);
    setDiasSemana(rule?.dias_semana || [0, 1, 2, 3, 4, 5, 6]);
    setInicioEm(toLocalInput(rule?.inicio_em));
    setFimEm(toLocalInput(rule?.fim_em));
    setBadgeTexto(rule?.badge_texto || 'PROMO');
    setAcumularCupom(Boolean(rule?.acumular_com_cupom));
    setAtivo(rule ? Boolean(rule.ativo) : true);
    setIsModalOpen(true);
  };

  const handleSubmitRule = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        titulo: titulo.trim(),
        descricao: descricao.trim() || null,
        tipo,
        desconto_percentual: tipo === 'LEVE_X_PAGUE_Y' ? 0 : Math.min(100, Math.max(0, parseFloat(descontoPct) || 0)),
        desconto_valor: tipo === 'LEVE_X_PAGUE_Y' ? 0 : Math.max(0, parseFloat(descontoVal) || 0),
        qtd_minima: tipo === 'RELAMPAGO' ? 1 : Math.max(1, parseInt(qtdMinima, 10) || 2),
        pague_qtd: tipo === 'LEVE_X_PAGUE_Y' ? Math.max(1, parseInt(pagueQtd, 10) || 1) : null,
        categoria_id: categoriaId || null,
        produtos_ids: produtosIds,
        dias_semana: diasSemana,
        inicio_em: inicioEm ? new Date(inicioEm).toISOString() : null,
        fim_em: fimEm ? new Date(fimEm).toISOString() : null,
        badge_texto: badgeTexto.trim() || null,
        acumular_com_cupom: acumularCupom,
        ativo,
      };

      if (editRule) {
        await api.put(`/admin/marketing/rules/${editRule.id}`, payload);
        toast.success('Regra atualizada!');
      } else {
        await api.post('/admin/marketing/rules', payload);
        toast.success('Regra criada!');
      }
      setIsModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao salvar regra');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRule = async (rule) => {
    try {
      await api.put(`/admin/marketing/rules/${rule.id}`, {
        titulo: rule.titulo,
        descricao: rule.descricao,
        tipo: rule.tipo,
        desconto_percentual: rule.desconto_percentual,
        desconto_valor: rule.desconto_valor,
        qtd_minima: rule.qtd_minima,
        pague_qtd: rule.pague_qtd,
        categoria_id: rule.categoria_id,
        produtos_ids: rule.produtos_ids || [],
        dias_semana: rule.dias_semana || [0, 1, 2, 3, 4, 5, 6],
        inicio_em: rule.inicio_em,
        fim_em: rule.fim_em,
        badge_texto: rule.badge_texto,
        acumular_com_cupom: rule.acumular_com_cupom,
        ativo: !rule.ativo,
      });
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao alterar regra');
    }
  };

  const handleDeleteRule = async (id) => {
    if (!window.confirm('Excluir esta regra promocional?')) return;
    try {
      await api.delete(`/admin/marketing/rules/${id}`);
      toast.success('Regra excluída');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao excluir regra');
    }
  };

  return (
    <div className="space-y-6">
      {/* Frete Grátis Progressivo */}
      <div className="bg-eerie-black border border-white/5 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Truck size={18} className="text-emerald-400" /> Frete Grátis Progressivo
          </h3>
          <p className="text-xs text-zinc-400">
            Exibe uma barra de progresso no carrinho incentivando o cliente a completar o valor para ganhar frete grátis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={freteAtivo}
              onChange={(e) => setFreteAtivo(e.target.checked)}
              className="accent-emerald-400 w-4 h-4"
            />
            <span className="text-xs font-bold text-white uppercase">Ativar</span>
          </label>
          <div className="flex items-center gap-2 bg-surface-dark border border-white/10 rounded-xl px-3 py-2">
            <span className="text-xs text-zinc-400 font-bold">Acima de R$</span>
            <input
              type="number"
              step="1"
              min="0"
              value={freteMinimo}
              onChange={(e) => setFreteMinimo(e.target.value)}
              className="w-24 bg-transparent text-white font-bold text-sm focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={handleSaveFrete}
            disabled={savingFrete}
            className="inline-flex items-center gap-1.5 bg-emerald-500 text-eerie-black font-bold text-xs uppercase px-4 py-2.5 rounded-xl hover:bg-emerald-400 transition-colors disabled:opacity-50"
          >
            <Save size={14} /> {savingFrete ? 'Salvando...' : 'Salvar Frete'}
          </button>
        </div>
      </div>

      {/* Trava Anti-Prejuízo */}
      <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 flex items-start gap-3">
        <ShieldAlert size={18} className="text-amber-400 shrink-0 mt-0.5" />
        <p className="text-xs text-amber-100/90 leading-relaxed">
          <b>Trava de Margem Ativa:</b> por padrão, descontos de regras automáticas não somam com cupons de desconto — o servidor aplica automaticamente apenas o maior benefício (exceto cupom de Frete Grátis ou se você marcar acumulação).
        </p>
      </div>

      {/* Regras */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <Zap size={18} className="text-cyan-neon" /> Regras Automáticas & Relâmpago
          </h3>
          <p className="text-xs text-zinc-400">Aplicadas automaticamente no carrinho conforme quantidade ou dia/horário.</p>
        </div>
        <button
          onClick={() => openModal(null)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-cyan-neon text-eerie-black px-5 py-3 rounded-xl font-bold uppercase tracking-widest text-xs hover:bg-cyan-400 transition-colors"
        >
          <Plus size={16} /> Nova Regra
        </button>
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando regras...</div>
        ) : rules.length === 0 ? (
          <div className="p-8 text-center text-neutral-500">Nenhuma regra automática cadastrada.</div>
        ) : (
          <div className="divide-y divide-white/5">
            {rules.map((r) => (
              <div key={r.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02]">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-white text-sm uppercase">{r.titulo}</span>
                    {r.badge_texto && (
                      <span className="px-2 py-0.5 rounded bg-cyan-neon/15 text-cyan-neon text-[10px] font-bold uppercase">
                        {r.badge_texto}
                      </span>
                    )}
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      r.ativa_agora ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-700/40 text-zinc-400'
                    }`}>
                      {r.ativa_agora ? 'Valendo Agora' : r.ativo ? 'Fora da Janela' : 'Pausada'}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-400 flex flex-wrap gap-x-3 gap-y-1">
                    <span>
                      {r.tipo === 'LEVE_X_PAGUE_Y'
                        ? `Leve ${r.qtd_minima} Pague ${r.pague_qtd}`
                        : r.desconto_percentual > 0
                          ? `${r.desconto_percentual}% OFF (mín. ${r.qtd_minima} un.)`
                          : `R$ ${r.desconto_valor} OFF (mín. ${r.qtd_minima} un.)`}
                    </span>
                    {r.inicio_em && r.fim_em && (
                      <span>• {new Date(r.inicio_em).toLocaleString('pt-BR')} até {new Date(r.fim_em).toLocaleString('pt-BR')}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleToggleRule(r)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase ${
                      r.ativo ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'
                    }`}
                  >
                    {r.ativo ? <CheckCircle size={12} /> : <XCircle size={12} />}
                    {r.ativo ? 'Ativa' : 'Inativa'}
                  </button>
                  <button onClick={() => openModal(r)} className="p-2 text-cyan-neon hover:bg-cyan-neon/10 rounded-lg" title="Editar">
                    <Edit2 size={16} />
                  </button>
                  <button onClick={() => handleDeleteRule(r.id)} className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg" title="Excluir">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-eerie-black border border-white/10 rounded-2xl p-6 w-full max-w-2xl shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
            <button onClick={() => setIsModalOpen(false)} className="absolute top-4 right-4 text-neutral-500 hover:text-white">✕</button>
            <h3 className="text-xl font-display font-black uppercase tracking-wider mb-5">
              {editRule ? 'Editar Regra' : 'Nova Regra Promocional'}
            </h3>

            <form onSubmit={handleSubmitRule} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Título da Campanha *</label>
                  <input
                    type="text"
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ex: Leve 3 Ignite Pague 2"
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Tipo de Regra *</label>
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white"
                  >
                    {TIPOS_REGRA.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {tipo === 'LEVE_X_PAGUE_Y' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Leve (Qtd) *</label>
                    <input type="number" min="2" value={qtdMinima} onChange={(e) => setQtdMinima(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" required />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Pague (Qtd) *</label>
                    <input type="number" min="1" value={pagueQtd} onChange={(e) => setPagueQtd(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" required />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Desconto (%)</label>
                    <input type="number" step="0.5" min="0" max="100" value={descontoPct} onChange={(e) => setDescontoPct(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Ou Valor Fixo (R$)</label>
                    <input type="number" step="0.5" min="0" value={descontoVal} onChange={(e) => setDescontoVal(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                  </div>
                  {tipo === 'PROGRESSIVO_QTD' && (
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Qtd Mínima *</label>
                      <input type="number" min="1" value={qtdMinima} onChange={(e) => setQtdMinima(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" required />
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Categoria Alvo (Opcional)</label>
                  <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white">
                    <option value="">Toda a loja (ou por produtos)</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Badge no Produto</label>
                  <input type="text" value={badgeTexto} onChange={(e) => setBadgeTexto(e.target.value)} placeholder="Ex: RELÂMPAGO" className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Produtos Específicos ({produtosIds.length} selecionados — deixe vazio para aplicar na categoria/loja)</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-32 overflow-y-auto p-3 bg-surface-dark rounded-xl border border-white/5">
                  {produtos.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={produtosIds.includes(p.id)}
                        onChange={(e) => {
                          if (e.target.checked) setProdutosIds((prev) => [...prev, p.id]);
                          else setProdutosIds((prev) => prev.filter((id) => id !== p.id));
                        }}
                        className="accent-cyan-neon"
                      />
                      <span className="truncate">{p.nome}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Dias Ativos</label>
                <div className="flex flex-wrap gap-2">
                  {DIAS.map((d) => {
                    const active = diasSemana.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setDiasSemana((prev) =>
                            active ? prev.filter((x) => x !== d.id) : [...prev, d.id].sort()
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                          active ? 'bg-cyan-neon text-eerie-black border-cyan-neon' : 'bg-surface-dark text-zinc-400 border-white/10'
                        }`}
                      >
                        {d.nome}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Início (Opcional)</label>
                  <input type="datetime-local" value={inicioEm} onChange={(e) => setInicioEm(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-3 py-2.5 text-white [color-scheme:dark]" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Fim (Opcional)</label>
                  <input type="datetime-local" value={fimEm} onChange={(e) => setFimEm(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-3 py-2.5 text-white [color-scheme:dark]" />
                </div>
              </div>

              <label className="flex items-center justify-between p-3 bg-surface-dark rounded-xl border border-white/5 cursor-pointer">
                <span className="text-xs text-zinc-300 font-bold">Permitir acumular esta regra com cupom?</span>
                <input type="checkbox" checked={acumularCupom} onChange={(e) => setAcumularCupom(e.target.checked)} className="accent-purple-electric w-4 h-4" />
              </label>

              <button type="submit" disabled={submitting} className="w-full bg-cyan-neon text-eerie-black py-3.5 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 disabled:opacity-50">
                {submitting ? 'Salvando...' : 'Salvar Regra'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RulesTab;
