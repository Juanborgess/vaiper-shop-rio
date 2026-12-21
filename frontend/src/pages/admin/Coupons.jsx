import { useState, useEffect } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import { Trash2, Edit2, CheckCircle, XCircle, Ticket, Truck, Percent, DollarSign, ShieldCheck } from 'lucide-react';

const TIPOS_CUPOM = [
  { value: 'PERCENTUAL', label: 'Porcentagem (%)', hint: 'Desconto percentual sobre os produtos' },
  { value: 'VALOR_FIXO', label: 'Valor Fixo (R$)', hint: 'Desconto em reais direto no pedido' },
  { value: 'FRETE_GRATIS', label: 'Frete Grátis', hint: 'Zera a taxa de entrega do pedido' },
];

const formatCouponBenefit = (cupom) => {
  const tipo = cupom.tipo_desconto || 'PERCENTUAL';
  if (tipo === 'FRETE_GRATIS') return 'FRETE GRÁTIS';
  if (tipo === 'VALOR_FIXO') {
    return `- R$ ${Number(cupom.valor_desconto || 0).toFixed(2).replace('.', ',')}`;
  }
  return `${cupom.porcentagem_desconto || 0}% OFF`;
};

const Coupons = () => {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  // Form states
  const [codigo, setCodigo] = useState('');
  const [tipoDesconto, setTipoDesconto] = useState('PERCENTUAL');
  const [porcentagemDesconto, setPorcentagemDesconto] = useState('10');
  const [valorDesconto, setValorDesconto] = useState('');
  const [valorMinimoPedido, setValorMinimoPedido] = useState('');
  const [limiteUsos, setLimiteUsos] = useState('');
  const [somentePrimeiraCompra, setSomentePrimeiraCompra] = useState(false);
  const [validade, setValidade] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchCoupons = async () => {
    try {
      const { data } = await api.get('/admin/coupons');
      if (data) setCoupons(data);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao carregar cupons');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCoupons();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const pct = tipoDesconto === 'PERCENTUAL' ? Math.min(100, Math.max(1, parseInt(porcentagemDesconto, 10) || 0)) : 0;
      const valFixo = tipoDesconto === 'VALOR_FIXO' ? Math.max(0.01, parseFloat(valorDesconto) || 0) : 0;
      const minPed = valorMinimoPedido !== '' ? Math.max(0, parseFloat(valorMinimoPedido) || 0) : 0;
      const limUsos = limiteUsos !== '' ? Math.max(1, parseInt(limiteUsos, 10) || 0) : null;

      const payload = {
        codigo: codigo.toUpperCase().trim(),
        tipo_desconto: tipoDesconto,
        porcentagem_desconto: pct,
        valor_desconto: valFixo,
        valor_minimo_pedido: minPed,
        limite_usos: limUsos,
        somente_primeira_compra: Boolean(somentePrimeiraCompra),
        ativo,
        validade: validade ? new Date(validade).toISOString() : null,
      };

      if (editItem) {
        await api.put(`/admin/coupons/${editItem.id}`, payload);
        toast.success('Cupom atualizado!');
      } else {
        await api.post('/admin/coupons', payload);
        toast.success('Cupom criado!');
      }

      closeModal();
      fetchCoupons();
    } catch (err) {
      console.error(err);
      toast.error('Erro ao salvar cupom: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleAtivo = async (id, currentStatus) => {
    const target = coupons.find((c) => c.id === id);
    if (!target) return;
    try {
      await api.put(`/admin/coupons/${id}`, {
        codigo: target.codigo,
        tipo_desconto: target.tipo_desconto || 'PERCENTUAL',
        porcentagem_desconto: target.porcentagem_desconto ?? 0,
        valor_desconto: Number(target.valor_desconto || 0),
        valor_minimo_pedido: Number(target.valor_minimo_pedido || 0),
        limite_usos: target.limite_usos ?? null,
        somente_primeira_compra: Boolean(target.somente_primeira_compra),
        ativo: !currentStatus,
        validade: target.validade || null,
      });
      fetchCoupons();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao alterar status do cupom');
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Tem certeza que deseja excluir este cupom permanentemente?')) {
      try {
        await api.delete(`/admin/coupons/${id}`);
        toast.success('Cupom excluído');
        fetchCoupons();
      } catch (err) {
        toast.error(err.response?.data?.detail || 'Erro ao excluir cupom');
      }
    }
  };

  const openModal = (item = null) => {
    setEditItem(item);
    setCodigo(item ? item.codigo : '');
    setTipoDesconto(item?.tipo_desconto || 'PERCENTUAL');
    setPorcentagemDesconto(item && item.porcentagem_desconto ? String(item.porcentagem_desconto) : '10');
    setValorDesconto(item && Number(item.valor_desconto) > 0 ? String(Number(item.valor_desconto)) : '');
    setValorMinimoPedido(item && Number(item.valor_minimo_pedido) > 0 ? String(Number(item.valor_minimo_pedido)) : '');
    setLimiteUsos(item?.limite_usos ? String(item.limite_usos) : '');
    setSomentePrimeiraCompra(Boolean(item?.somente_primeira_compra));
    setValidade(item && item.validade ? new Date(item.validade).toISOString().split('T')[0] : '');
    setAtivo(item ? item.ativo : true);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditItem(null);
    setCodigo('');
    setTipoDesconto('PERCENTUAL');
    setPorcentagemDesconto('10');
    setValorDesconto('');
    setValorMinimoPedido('');
    setLimiteUsos('');
    setSomentePrimeiraCompra(false);
    setValidade('');
    setAtivo(true);
  };

  const isExpired = (validadeDate) => {
    if (!validadeDate) return false;
    // Removemos o time portion para comparar apenas dias
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const validUntil = new Date(validadeDate);
    validUntil.setHours(0, 0, 0, 0);
    return validUntil < today;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2 flex items-center gap-3">
            <Ticket className="text-cyan-neon" /> Cupons de Desconto
          </h2>
          <p className="text-neutral-400">Crie regras e validades para cupons da loja.</p>
        </div>
        <button 
          onClick={() => openModal()}
          className="w-full md:w-auto bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors text-center"
        >
          + Criar Cupom
        </button>
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando cupons...</div>
        ) : coupons.length === 0 ? (
          <div className="p-8 text-center text-neutral-500">Nenhum cupom cadastrado.</div>
        ) : (
          <div className="flex-1">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-white/5 border-b border-white/5 text-neutral-400 text-xs uppercase tracking-widest">
                  <th className="p-4 font-medium">Código & Regras</th>
                  <th className="p-4 font-medium text-center">Benefício</th>
                  <th className="p-4 font-medium text-center">Usos</th>
                  <th className="p-4 font-medium text-center">Validade</th>
                  <th className="p-4 font-medium text-center">Status</th>
                  <th className="p-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {coupons.map((cupom) => {
                  const expired = isExpired(cupom.validade);
                  const minPed = Number(cupom.valor_minimo_pedido || 0);
                  const usosAtuais = cupom.usos_atuais ?? 0;
                  const lim = cupom.limite_usos;
                  const esgotado = lim !== null && lim !== undefined && usosAtuais >= lim;
                  return (
                    <tr key={cupom.id} className="hover:bg-white/2 transition-colors">
                      <td className="p-4">
                        <div className="flex flex-col gap-1">
                          <span className="font-bold font-display text-lg text-cyan-neon uppercase tracking-wider">{cupom.codigo}</span>
                          <div className="flex flex-wrap gap-1.5">
                            {minPed > 0 && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white/5 text-zinc-300 border border-white/10">
                                Mín. R$ {minPed.toFixed(0)}
                              </span>
                            )}
                            {cupom.somente_primeira_compra && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-purple-electric/15 text-purple-300 border border-purple-electric/30">
                                1ª Compra
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        <span className={`inline-flex items-center gap-1 font-bold text-sm px-2.5 py-1 rounded-lg ${
                          cupom.tipo_desconto === 'FRETE_GRATIS'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-white/10 text-white'
                        }`}>
                          {formatCouponBenefit(cupom)}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <span className={`text-sm font-bold ${esgotado ? 'text-amber-400' : 'text-zinc-300'}`}>
                          {usosAtuais} / {lim ? lim : '∞'}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        {cupom.validade ? (
                          <span className={`text-sm font-medium ${expired ? 'text-red-500 line-through' : 'text-zinc-400'}`}>
                            {new Date(cupom.validade).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}
                            {expired && <span className="text-[10px] uppercase tracking-wider ml-2 block">(Expirado)</span>}
                          </span>
                        ) : (
                          <span className="text-sm text-zinc-500">Eterno</span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        <button 
                          onClick={() => handleToggleAtivo(cupom.id, cupom.ativo)}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${
                            cupom.ativo 
                              ? 'bg-green-500/10 text-green-500 hover:bg-green-500/20' 
                              : 'bg-red-500/10 text-red-500 hover:bg-red-500/20'
                          }`}
                        >
                          {cupom.ativo ? <CheckCircle size={12} /> : <XCircle size={12} />}
                          {cupom.ativo ? 'Ativo' : 'Inativo'}
                        </button>
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button 
                            onClick={() => openModal(cupom)}
                            className="text-cyan-neon hover:text-cyan-400 transition-colors p-2 rounded-lg hover:bg-cyan-neon/10"
                            title="Editar"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button 
                            onClick={() => handleDelete(cupom.id)}
                            className="text-red-500 hover:text-red-400 transition-colors p-2 rounded-lg hover:bg-red-500/10"
                            title="Excluir"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden flex flex-col divide-y divide-white/5">
              {coupons.map((cupom) => {
                const expired = isExpired(cupom.validade);
                const minPed = Number(cupom.valor_minimo_pedido || 0);
                const usosAtuais = cupom.usos_atuais ?? 0;
                const lim = cupom.limite_usos;
                return (
                  <div key={`mob-${cupom.id}`} className="p-4 flex flex-col gap-3">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="font-bold font-display text-lg text-cyan-neon uppercase tracking-wider">{cupom.codigo}</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {minPed > 0 && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white/5 text-zinc-300">
                              Mín. R$ {minPed.toFixed(0)}
                            </span>
                          )}
                          {cupom.somente_primeira_compra && (
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-purple-electric/15 text-purple-300">
                              1ª Compra
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={`font-bold text-xs px-2.5 py-1 rounded-md shrink-0 ${
                        cupom.tipo_desconto === 'FRETE_GRATIS'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-white/10 text-white'
                      }`}>
                        {formatCouponBenefit(cupom)}
                      </span>
                    </div>

                    <div className="flex justify-between items-center bg-white/5 p-3 rounded-lg gap-2">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-neutral-400 uppercase">Validade • Usos</span>
                        <div className="flex items-center gap-2 text-xs text-zinc-300">
                          {cupom.validade ? (
                            <span className={expired ? 'text-red-500 line-through' : ''}>
                              {new Date(cupom.validade).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}
                            </span>
                          ) : (
                            <span>Eterno</span>
                          )}
                          <span className="text-zinc-500">•</span>
                          <span className="font-bold">{usosAtuais}/{lim || '∞'}</span>
                        </div>
                      </div>
                      
                      <button 
                        onClick={() => handleToggleAtivo(cupom.id, cupom.ativo)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${
                          cupom.ativo 
                            ? 'bg-green-500/10 text-green-500' 
                            : 'bg-red-500/10 text-red-500'
                        }`}
                      >
                        {cupom.ativo ? <CheckCircle size={12} /> : <XCircle size={12} />}
                        {cupom.ativo ? 'Ativo' : 'Inativo'}
                      </button>
                    </div>

                    <div className="flex items-center justify-end gap-2 mt-1 border-t border-white/5 pt-3">
                      <button 
                        onClick={() => openModal(cupom)}
                        className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase px-3 py-2 border border-cyan-neon/30 rounded-lg flex-1 text-center flex items-center justify-center gap-2"
                      >
                        <Edit2 size={14} /> Editar
                      </button>
                      <button 
                        onClick={() => handleDelete(cupom.id)}
                        className="text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase px-3 py-2 border border-red-500/30 rounded-lg"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto">
          <div className="bg-eerie-black border border-white/10 rounded-2xl p-6 w-full max-w-lg shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
            <button 
              onClick={closeModal}
              className="absolute top-4 right-4 text-neutral-500 hover:text-white transition-colors"
            >
              ✕
            </button>
            <h3 className="text-xl font-display font-black uppercase tracking-wider mb-5">
              {editItem ? 'Editar Cupom' : 'Novo Cupom'}
            </h3>
            
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Código do Cupom *</label>
                <input 
                  type="text" 
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/\s/g, ''))}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors uppercase font-bold"
                  placeholder="Ex: VAIPER10 ou FRETEZERO"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Tipo de Benefício *</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {TIPOS_CUPOM.map((t) => {
                    const active = tipoDesconto === t.value;
                    const Icon = t.value === 'FRETE_GRATIS' ? Truck : t.value === 'VALOR_FIXO' ? DollarSign : Percent;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setTipoDesconto(t.value)}
                        className={`p-2.5 rounded-xl border text-left transition-all flex items-center gap-2 ${
                          active
                            ? 'bg-cyan-neon/15 border-cyan-neon text-cyan-neon'
                            : 'bg-surface-dark border-white/10 text-zinc-400 hover:border-white/25'
                        }`}
                      >
                        <Icon size={15} className="shrink-0" />
                        <span className="text-xs font-bold leading-tight">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {tipoDesconto === 'PERCENTUAL' && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Desconto (%) *</label>
                  <input 
                    type="number" 
                    min="1"
                    max="100"
                    value={porcentagemDesconto}
                    onChange={(e) => setPorcentagemDesconto(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                    placeholder="Ex: 15"
                    required
                  />
                </div>
              )}

              {tipoDesconto === 'VALOR_FIXO' && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Valor do Desconto (R$) *</label>
                  <input 
                    type="number" 
                    step="0.01"
                    min="1"
                    value={valorDesconto}
                    onChange={(e) => setValorDesconto(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                    placeholder="Ex: 20.00"
                    required
                  />
                </div>
              )}

              {tipoDesconto === 'FRETE_GRATIS' && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-xs text-emerald-200 flex items-center gap-2">
                  <Truck size={16} className="shrink-0" />
                  <span>Este cupom zera automaticamente a taxa de entrega do cliente no checkout.</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Pedido Mínimo (R$)</label>
                  <input 
                    type="number" 
                    step="0.01"
                    min="0"
                    value={valorMinimoPedido}
                    onChange={(e) => setValorMinimoPedido(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                    placeholder="0 (Sem mínimo)"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Limite Total de Usos</label>
                  <input 
                    type="number" 
                    min="1"
                    value={limiteUsos}
                    onChange={(e) => setLimiteUsos(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                    placeholder="Ilimitado"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Data de Validade (Opcional)</label>
                <input 
                  type="date" 
                  value={validade}
                  onChange={(e) => setValidade(e.target.value)}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-cyan-neon transition-colors [color-scheme:dark]"
                />
                <span className="text-[11px] text-zinc-500">Deixe em branco para nunca expirar.</span>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-surface-dark rounded-xl border border-white/5">
                <div className="pr-3">
                  <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck size={15} className="text-purple-electric" />
                    Somente 1ª Compra
                  </h4>
                  <p className="text-xs text-zinc-400">Bloqueia o uso para telefones que já compraram na loja.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input type="checkbox" className="sr-only peer" checked={somentePrimeiraCompra} onChange={(e) => setSomentePrimeiraCompra(e.target.checked)} />
                  <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-electric"></div>
                </label>
              </div>

              <div className="flex items-center justify-between p-3.5 bg-surface-dark rounded-xl border border-white/5">
                <div>
                  <h4 className="text-sm font-bold text-white">Status do Cupom</h4>
                  <p className="text-xs text-zinc-400">Ative ou desative o uso imediatamente.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input type="checkbox" className="sr-only peer" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
                  <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-neon"></div>
                </label>
              </div>

              <button 
                type="submit" 
                disabled={isSubmitting}
                className="mt-2 w-full bg-cyan-neon text-eerie-black px-6 py-3.5 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Salvando...' : 'Salvar Cupom'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Coupons;
