import { useState, useEffect } from 'react';
import { Wallet, Save, ArrowUpRight, ArrowDownRight, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../../services/api';

const CashbackTab = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [ativo, setAtivo] = useState(false);
  const [percentual, setPercentual] = useState('5');
  const [validadeDias, setValidadeDias] = useState('20');
  const [minimoPedido, setMinimoPedido] = useState('0');

  const [totalSaldo, setTotalSaldo] = useState(0);
  const [carteiras, setCarteiras] = useState([]);
  const [movimentacoes, setMovimentacoes] = useState([]);

  const fetchCashback = async () => {
    try {
      const { data } = await api.get('/admin/marketing/cashback');
      if (data) {
        setAtivo(Boolean(data.config?.cashback_ativo));
        setPercentual(String(data.config?.cashback_percentual ?? 5));
        setValidadeDias(String(data.config?.cashback_validade_dias ?? 20));
        setMinimoPedido(String(data.config?.cashback_minimo_pedido ?? 0));
        setTotalSaldo(Number(data.total_saldo_ativo || 0));
        setCarteiras(data.carteiras || []);
        setMovimentacoes(data.movimentacoes || []);
      }
    } catch (err) {
      toast.error('Erro ao carregar módulo de Cashback');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCashback();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/admin/config', {
        cashback_ativo: ativo,
        cashback_percentual: Math.min(100, Math.max(0, parseFloat(percentual) || 0)),
        cashback_validade_dias: Math.max(1, parseInt(validadeDias, 10) || 20),
        cashback_minimo_pedido: Math.max(0, parseFloat(minimoPedido) || 0),
      });
      toast.success('Configurações de Cashback salvas!');
      fetchCashback();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao salvar cashback');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="bg-eerie-black border border-white/5 rounded-2xl p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Wallet size={18} className="text-cyan-neon" /> Programa de Cashback da Loja
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              O crédito cai na carteira do cliente automaticamente quando o pedido for marcado como <b>ENTREGUE</b> e é estornado se for cancelado.
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 bg-surface-dark border border-white/10 px-4 py-2.5 rounded-xl cursor-pointer shrink-0">
            <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="accent-cyan-neon w-4 h-4" />
            <span className="text-xs font-bold text-white uppercase">{ativo ? 'Cashback Ativo' : 'Cashback Desligado'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Percentual de Volta (%)</label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="50"
              value={percentual}
              onChange={(e) => setPercentual(e.target.value)}
              className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white font-bold"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Validade do Crédito (Dias)</label>
            <input
              type="number"
              min="1"
              max="365"
              value={validadeDias}
              onChange={(e) => setValidadeDias(e.target.value)}
              className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white font-bold"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Pedido Mínimo p/ Resgate (R$)</label>
            <input
              type="number"
              step="1"
              min="0"
              value={minimoPedido}
              onChange={(e) => setMinimoPedido(e.target.value)}
              className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white font-bold"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-xs hover:bg-cyan-400 transition-colors disabled:opacity-50"
          >
            <Save size={15} /> {saving ? 'Salvando...' : 'Salvar Regra de Cashback'}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-eerie-black border border-white/5 rounded-2xl p-5">
          <span className="text-xs uppercase tracking-widest text-zinc-400 font-bold">Saldo Total Ativo nas Carteiras</span>
          <div className="text-2xl font-display font-black text-emerald-400 mt-1">
            R$ {totalSaldo.toFixed(2).replace('.', ',')}
          </div>
        </div>
        <div className="bg-eerie-black border border-white/5 rounded-2xl p-5">
          <span className="text-xs uppercase tracking-widest text-zinc-400 font-bold">Clientes com Carteira</span>
          <div className="text-2xl font-display font-black text-cyan-neon mt-1">
            {carteiras.length}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-white/5 font-bold text-sm uppercase tracking-wider text-white">
            Carteiras de Clientes
          </div>
          {loading ? (
            <div className="p-6 text-center text-zinc-500 text-sm">Carregando...</div>
          ) : carteiras.length === 0 ? (
            <div className="p-6 text-center text-zinc-500 text-sm">Nenhum cliente possui cashback ainda.</div>
          ) : (
            <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
              {carteiras.map((w) => (
                <div key={w.telefone} className="p-4 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white truncate">{w.cliente_nome || 'Cliente'}</div>
                    <div className="text-xs text-zinc-400">{w.telefone}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`font-bold text-sm ${w.expirado ? 'text-zinc-500 line-through' : 'text-emerald-400'}`}>
                      R$ {Number(w.saldo_atual).toFixed(2).replace('.', ',')}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {w.expira_em ? `Val: ${new Date(w.expira_em).toLocaleDateString('pt-BR')}` : 'Sem validade'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-white/5 font-bold text-sm uppercase tracking-wider text-white">
            Últimas Movimentações
          </div>
          {loading ? (
            <div className="p-6 text-center text-zinc-500 text-sm">Carregando...</div>
          ) : movimentacoes.length === 0 ? (
            <div className="p-6 text-center text-zinc-500 text-sm">Sem movimentações registradas.</div>
          ) : (
            <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
              {movimentacoes.map((m) => (
                <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {m.tipo === 'CREDITO' ? (
                      <ArrowUpRight size={16} className="text-emerald-400 shrink-0" />
                    ) : m.tipo === 'DEBITO' ? (
                      <ArrowDownRight size={16} className="text-amber-400 shrink-0" />
                    ) : (
                      <RotateCcw size={16} className="text-red-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{m.descricao || m.tipo}</div>
                      <div className="text-[11px] text-zinc-400">{m.telefone}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-xs font-bold text-white">R$ {Number(m.valor).toFixed(2).replace('.', ',')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CashbackTab;
