import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import toast from 'react-hot-toast';
import DateRangePicker, { toIsoDate } from '../../components/DateRangePicker';
import {
  Wallet,
  Lock,
  Unlock,
  ArrowDownCircle,
  ArrowUpCircle,
  Truck,
  Receipt,
  History,
  Printer,
  Download,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';

const formatBRL = (val) =>
  `R$ ${Number(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDateTime = (iso) => {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

const EXPENSE_CATEGORIES = [
  { id: 'FORNECEDOR', label: 'Fornecedor / Estoque', color: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30' },
  { id: 'MOTOBOY', label: 'Motoboy / Frete', color: 'text-purple-300 bg-purple-500/15 border-purple-500/30' },
  { id: 'FIXO', label: 'Aluguel / Fixo', color: 'text-amber-300 bg-amber-500/15 border-amber-500/30' },
  { id: 'MARKETING', label: 'Marketing / Anúncios', color: 'text-pink-300 bg-pink-500/15 border-pink-500/30' },
  { id: 'EMBALAGEM', label: 'Embalagem', color: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30' },
  { id: 'OUTROS', label: 'Outros', color: 'text-neutral-300 bg-white/10 border-white/15' },
];

const getCatMeta = (catId) => EXPENSE_CATEGORIES.find((c) => c.id === catId) || EXPENSE_CATEGORIES[5];

const printCashSummary80mm = (caixa) => {
  if (!caixa) return;
  const win = window.open('', '_blank', 'width=360,height=650');
  if (!win) {
    toast.error('Permita pop-ups para imprimir o resumo 80mm.');
    return;
  }
  const diff = Number(caixa.diferenca_quebra || 0);
  const diffLabel =
    Math.abs(diff) < 0.01 ? 'BATEU 100% (R$ 0,00)' : `${diff > 0 ? 'SOBRA' : 'FALTA'} ${formatBRL(Math.abs(diff))}`;

  win.document.write(`
    <html>
      <head>
        <title>Fechamento de Caixa</title>
        <style>
          body { font-family: monospace; width: 76mm; margin: 0 auto; padding: 8px; font-size: 12px; color: #000; }
          h2 { text-align: center; margin: 0 0 4px; font-size: 15px; }
          .sub { text-align: center; margin: 0 0 10px; font-size: 11px; }
          hr { border: none; border-top: 1px dashed #000; margin: 8px 0; }
          .row { display: flex; justify-content: space-between; margin: 3px 0; }
          .bold { font-weight: bold; }
        </style>
      </head>
      <body>
        <h2>VAIPER SHOP RIO</h2>
        <p class="sub">FECHAMENTO DE CAIXA (${String(caixa.loja_codigo || 'vaiper').toUpperCase()})</p>
        <hr/>
        <div class="row"><span>Abertura:</span><span>${formatDateTime(caixa.aberto_em)}</span></div>
        <div class="row"><span>Aberto por:</span><span>${caixa.aberto_por || '-'}</span></div>
        <div class="row"><span>Fechamento:</span><span>${formatDateTime(caixa.fechado_em)}</span></div>
        <div class="row"><span>Fechado por:</span><span>${caixa.fechado_por || '-'}</span></div>
        <hr/>
        <div class="row bold"><span>Pedidos Validos:</span><span>${caixa.pedidos_validos || 0}</span></div>
        <div class="row"><span>Fundo de Troco:</span><span>${formatBRL(caixa.saldo_inicial)}</span></div>
        <div class="row"><span>Vendas Dinheiro:</span><span>${formatBRL(caixa.total_dinheiro_sistema)}</span></div>
        <div class="row"><span>Vendas PIX:</span><span>${formatBRL(caixa.total_pix_sistema)}</span></div>
        <div class="row"><span>Vendas Credito:</span><span>${formatBRL(caixa.total_credito_sistema)}</span></div>
        <div class="row"><span>Vendas Debito:</span><span>${formatBRL(caixa.total_debito_sistema)}</span></div>
        <div class="row"><span>Taxas Entrega:</span><span>${formatBRL(caixa.total_taxas_entrega)}</span></div>
        <div class="row"><span>Suprimentos (+):</span><span>${formatBRL(caixa.total_suprimentos)}</span></div>
        <div class="row"><span>Sangrias (-):</span><span>${formatBRL(caixa.total_sangrias)}</span></div>
        <hr/>
        <div class="row bold"><span>TOTAL SISTEMA:</span><span>${formatBRL(caixa.total_vendas_sistema)}</span></div>
        <div class="row bold"><span>GAVETA ESPERADA:</span><span>${formatBRL(caixa.dinheiro_esperado_gaveta)}</span></div>
        ${caixa.valor_informado_dinheiro !== null && caixa.valor_informado_dinheiro !== undefined ? `
          <div class="row"><span>Dinheiro Contado:</span><span>${formatBRL(caixa.valor_informado_dinheiro)}</span></div>
          <div class="row"><span>PIX Conferido:</span><span>${formatBRL(caixa.valor_informado_pix)}</span></div>
          <div class="row"><span>Cartao Conferido:</span><span>${formatBRL(caixa.valor_informado_cartao)}</span></div>
          <hr/>
          <div class="row bold"><span>CONFERENCIA:</span><span>${diffLabel}</span></div>
        ` : ''}
        ${caixa.observacoes ? `<hr/><div>Obs: ${caixa.observacoes}</div>` : ''}
        <script>window.onload = function(){ window.print(); }</script>
      </body>
    </html>
  `);
  win.document.close();
};

const Finance = () => {
  const [activeTab, setActiveTab] = useState('caixa'); // 'caixa' | 'motoboys' | 'dre' | 'historico'
  const [lojaCodigo, setLojaCodigo] = useState('vaiper');
  const [dateRange, setDateRange] = useState(() => {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
  });

  // Aba 1: Caixa Atual
  const [cashState, setCashState] = useState({ is_open: false, caixa: null });
  const [loadingCash, setLoadingCash] = useState(true);
  const [openInitialSaldo, setOpenInitialSaldo] = useState('100');
  const [movModal, setMovModal] = useState(null); // null | 'SANGRIA' | 'SUPRIMENTO'
  const [movValor, setMovValor] = useState('');
  const [movMotivo, setMovMotivo] = useState('');
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [closeDinheiro, setCloseDinheiro] = useState('');
  const [closePix, setClosePix] = useState('');
  const [closeCartao, setCloseCartao] = useState('');
  const [closeObs, setCloseObs] = useState('');
  const [busy, setBusy] = useState(false);

  // Aba 2: Motoboys
  const [motoboyData, setMotoboyData] = useState(null);

  // Aba 3: DRE & Despesas
  const [dreData, setDreData] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [expForm, setExpForm] = useState({
    categoria: 'FORNECEDOR',
    descricao: '',
    valor: '',
    data_referencia: toIsoDate(new Date()),
    forma_pagamento: 'PIX',
  });

  // Aba 4: Historico
  const [historyList, setHistoryList] = useState([]);

  const fetchCash = useCallback(async () => {
    setLoadingCash(true);
    try {
      const { data } = await api.get('/admin/finance/cash-register/current', {
        params: { loja_codigo: lojaCodigo },
      });
      setCashState(data);
    } catch {
      toast.error('Erro ao carregar status do caixa.');
    } finally {
      setLoadingCash(false);
    }
  }, [lojaCodigo]);

  const fetchMotoboys = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/finance/motoboys-payout', {
        params: {
          start_date: dateRange.startDate,
          end_date: dateRange.endDate,
          loja_codigo: lojaCodigo,
        },
      });
      setMotoboyData(data);
    } catch {
      toast.error('Erro ao carregar acerto de motoboys.');
    }
  }, [dateRange.startDate, dateRange.endDate, lojaCodigo]);

  const fetchDreAndExpenses = useCallback(async () => {
    try {
      const [dreRes, expRes] = await Promise.all([
        api.get('/admin/finance/dre', {
          params: {
            start_date: dateRange.startDate,
            end_date: dateRange.endDate,
            loja_codigo: lojaCodigo,
          },
        }),
        api.get('/admin/finance/expenses', {
          params: {
            start_date: dateRange.startDate,
            end_date: dateRange.endDate,
            loja_codigo: lojaCodigo,
          },
        }),
      ]);
      setDreData(dreRes.data);
      setExpenses(Array.isArray(expRes.data) ? expRes.data : []);
    } catch {
      toast.error('Erro ao carregar DRE e despesas.');
    }
  }, [dateRange.startDate, dateRange.endDate, lojaCodigo]);

  const fetchHistory = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/finance/cash-register/history', {
        params: {
          loja_codigo: lojaCodigo,
          start_date: dateRange.startDate,
          end_date: dateRange.endDate,
        },
      });
      setHistoryList(Array.isArray(data) ? data : []);
    } catch {
      toast.error('Erro ao carregar histórico de fechamentos.');
    }
  }, [lojaCodigo, dateRange.startDate, dateRange.endDate]);

  useEffect(() => {
    if (activeTab === 'caixa') fetchCash();
    if (activeTab === 'motoboys') fetchMotoboys();
    if (activeTab === 'dre') fetchDreAndExpenses();
    if (activeTab === 'historico') fetchHistory();
  }, [activeTab, fetchCash, fetchMotoboys, fetchDreAndExpenses, fetchHistory]);

  const handleOpenCash = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/admin/finance/cash-register/open', {
        loja_codigo: lojaCodigo,
        saldo_inicial: Number(String(openInitialSaldo).replace(',', '.')) || 0,
      });
      setCashState(data);
      toast.success('Caixa aberto com sucesso!');
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Erro ao abrir caixa.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMovement = async (e) => {
    e.preventDefault();
    if (!movModal) return;
    setBusy(true);
    try {
      const { data } = await api.post('/admin/finance/cash-register/movement', {
        loja_codigo: lojaCodigo,
        tipo: movModal,
        valor: Number(String(movValor).replace(',', '.')),
        motivo: movMotivo,
      });
      setCashState(data);
      setMovModal(null);
      setMovValor('');
      setMovMotivo('');
      toast.success(movModal === 'SANGRIA' ? 'Sangria registrada!' : 'Suprimento registrado!');
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Erro ao registrar movimentação.');
    } finally {
      setBusy(false);
    }
  };

  const openCloseDialog = () => {
    const c = cashState.caixa;
    if (!c) return;
    setCloseDinheiro(String(Number(c.dinheiro_esperado_gaveta || 0).toFixed(2)));
    setClosePix(String(Number(c.total_pix_sistema || 0).toFixed(2)));
    setCloseCartao(String(Number(c.total_cartao_sistema || 0).toFixed(2)));
    setCloseObs('');
    setShowCloseModal(true);
  };

  const handleCloseCash = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/admin/finance/cash-register/close', {
        loja_codigo: lojaCodigo,
        valor_informado_dinheiro: Number(String(closeDinheiro).replace(',', '.')) || 0,
        valor_informado_pix: Number(String(closePix).replace(',', '.')) || 0,
        valor_informado_cartao: Number(String(closeCartao).replace(',', '.')) || 0,
        observacoes: closeObs || null,
      });
      setShowCloseModal(false);
      setCashState({ is_open: false, caixa: null });
      toast.success('Caixa fechado e auditado com sucesso!');
      if (data?.caixa) {
        printCashSummary80mm(data.caixa);
      }
      fetchHistory();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Erro ao fechar caixa.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/admin/finance/expenses', {
        ...expForm,
        loja_codigo: lojaCodigo,
        valor: Number(String(expForm.valor).replace(',', '.')),
      });
      toast.success('Despesa lançada!');
      setExpForm((prev) => ({ ...prev, descricao: '', valor: '' }));
      fetchDreAndExpenses();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Erro ao lançar despesa.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExpense = async (id) => {
    try {
      await api.delete(`/admin/finance/expenses/${id}`);
      toast.success('Despesa removida.');
      fetchDreAndExpenses();
    } catch {
      toast.error('Erro ao remover despesa.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get('/admin/finance/export-csv', {
        params: {
          start_date: dateRange.startDate,
          end_date: dateRange.endDate,
          loja_codigo: lojaCodigo,
        },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `financeiro_${lojaCodigo}_${dateRange.startDate}_${dateRange.endDate}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('CSV exportado!');
    } catch {
      toast.error('Erro ao exportar CSV.');
    }
  };

  const caixa = cashState.caixa;

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-black uppercase tracking-wider text-white flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-gradient-to-br from-emerald-500/20 to-cyan-neon/20 border border-emerald-400/30 shrink-0">
              <Wallet size={18} className="text-emerald-400" />
            </span>
            <span className="truncate">Financeiro & Caixa</span>
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Abertura/fechamento antifraude, acerto de motoboys, despesas e resultado líquido.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="bg-[#141620] border border-white/[0.08] p-1 rounded-xl grid grid-cols-2 sm:flex gap-1">
            {[
              { id: 'vaiper', label: 'Vaiper Shop', active: 'bg-cyan-neon text-eerie-black' },
              { id: 'stig', label: 'Stig Vape', active: 'bg-purple-electric text-white' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => setLojaCodigo(s.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all ${
                  lojaCodigo === s.id ? s.active : 'text-neutral-400 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {activeTab !== 'caixa' && (
            <DateRangePicker
              startDate={dateRange.startDate}
              endDate={dateRange.endDate}
              onChange={setDateRange}
            />
          )}
        </div>
      </div>

      {/* 4 Tabs Navigation */}
      <div className="grid grid-cols-2 sm:flex flex-wrap gap-1.5 sm:gap-2 bg-[#131722] p-1.5 rounded-2xl border border-white/[0.08]">
        {[
          { id: 'caixa', label: 'Caixa do Dia', shortLabel: 'Caixa', icon: Wallet },
          { id: 'motoboys', label: 'Acerto Motoboys', shortLabel: 'Motoboys', icon: Truck },
          { id: 'dre', label: 'Despesas & DRE', shortLabel: 'Despesas', icon: Receipt },
          { id: 'historico', label: 'Fechamentos', shortLabel: 'Fechamentos', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 sm:px-4 py-2 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-cyan-neon to-purple-electric text-eerie-black shadow-lg'
                  : 'text-neutral-400 hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              <Icon size={14} className="shrink-0" />
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CAIXA DO DIA */}
      {activeTab === 'caixa' && (
        <div className="space-y-4 sm:space-y-5">
          {loadingCash ? (
            <div className="p-10 text-center text-xs text-neutral-500">Carregando caixa...</div>
          ) : !cashState.is_open ? (
            <form
              onSubmit={handleOpenCash}
              className="max-w-lg mx-auto bg-[#131722] border border-cyan-neon/30 rounded-2xl p-4 sm:p-6 space-y-3.5 sm:space-y-4 text-center shadow-[0_0_30px_rgba(0,229,255,0.08)]"
            >
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-cyan-neon/15 border border-cyan-neon/30 text-cyan-neon flex items-center justify-center mx-auto">
                <Unlock size={20} className="sm:w-6 sm:h-6" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-white uppercase">Caixa Fechado</h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Informe o fundo de troco inicial na gaveta para abrir o turno de hoje.
                </p>
              </div>
              <div className="text-left space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                  Saldo Inicial / Troco na Gaveta (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={openInitialSaldo}
                  onChange={(e) => setOpenInitialSaldo(e.target.value)}
                  className="w-full px-4 py-2.5 sm:py-3 rounded-xl bg-surface-dark border border-white/10 text-white font-bold text-lg text-center focus:outline-none focus:border-cyan-neon"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-neon text-eerie-black font-black text-xs uppercase tracking-wider hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                {busy ? 'Abrindo...' : 'Abrir Caixa Agora'}
              </button>
            </form>
          ) : (
            <>
              {/* Status Bar + Action Buttons */}
              <div className="rounded-2xl p-4 bg-gradient-to-r from-emerald-500/15 via-[#131722] to-[#131722] border border-emerald-400/35 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      Caixa Aberto
                    </span>
                    <span className="text-xs text-neutral-300 font-semibold">
                      {caixa.pedidos_validos} pedidos no turno
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    Aberto por <strong className="text-white">{caixa.aberto_por}</strong> em {formatDateTime(caixa.aberto_em)} • Troco inicial: <strong className="text-cyan-300">{formatBRL(caixa.saldo_inicial)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setMovModal('SUPRIMENTO')}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25 font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    <ArrowUpCircle size={14} />
                    Suprimento (+)
                  </button>
                  <button
                    onClick={() => setMovModal('SANGRIA')}
                    className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 hover:bg-amber-500/25 font-bold text-xs inline-flex items-center gap-1.5"
                  >
                    <ArrowDownCircle size={14} />
                    Sangria (-)
                  </button>
                  <button
                    onClick={openCloseDialog}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-purple-electric text-white font-black text-xs uppercase tracking-wider hover:opacity-90 inline-flex items-center gap-1.5"
                  >
                    <Lock size={14} />
                    Fechar Caixa
                  </button>
                </div>
              </div>

              {/* Live KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl p-4 bg-[#131722] border border-cyan-neon/35">
                  <p className="text-[11px] font-black uppercase text-cyan-300">Dinheiro Esperado na Gaveta</p>
                  <p className="text-2xl font-black text-white mt-1">{formatBRL(caixa.dinheiro_esperado_gaveta)}</p>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    Troco {formatBRL(caixa.saldo_inicial)} + Dinheiro {formatBRL(caixa.total_dinheiro_sistema)}
                  </p>
                </div>
                <div className="rounded-2xl p-4 bg-[#131722] border border-emerald-400/35">
                  <p className="text-[11px] font-black uppercase text-emerald-300">PIX Recebido (Sistema)</p>
                  <p className="text-2xl font-black text-white mt-1">{formatBRL(caixa.total_pix_sistema)}</p>
                  <p className="text-[11px] text-neutral-400 mt-1">Conferir no extrato bancário</p>
                </div>
                <div className="rounded-2xl p-4 bg-[#131722] border border-purple-electric/40">
                  <p className="text-[11px] font-black uppercase text-purple-300">Cartão (Crédito + Débito)</p>
                  <p className="text-2xl font-black text-white mt-1">{formatBRL(caixa.total_cartao_sistema)}</p>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    Créd: {formatBRL(caixa.total_credito_sistema)} • Déb: {formatBRL(caixa.total_debito_sistema)}
                  </p>
                </div>
                <div className="rounded-2xl p-4 bg-[#131722] border border-amber-400/35">
                  <p className="text-[11px] font-black uppercase text-amber-300">Total Vendas no Turno</p>
                  <p className="text-2xl font-black text-white mt-1">{formatBRL(caixa.total_vendas_sistema)}</p>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    Taxas entrega: {formatBRL(caixa.total_taxas_entrega)}
                  </p>
                </div>
              </div>

              {/* Movements Audit Log */}
              <div className="bg-[#131722] border border-white/[0.08] rounded-2xl p-5">
                <h3 className="text-xs font-black uppercase tracking-wider text-white mb-3">
                  Sangrias & Suprimentos do Turno (Registro Auditável)
                </h3>
                {(caixa.movimentacoes || []).length === 0 ? (
                  <p className="text-xs text-neutral-500 py-4 text-center">
                    Nenhuma sangria ou suprimento registrado neste turno.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {caixa.movimentacoes.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
                      >
                        <div className="min-w-0">
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md mr-2 ${
                              m.tipo === 'SUPRIMENTO'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {m.tipo}
                          </span>
                          <span className="text-xs font-bold text-white">{m.motivo}</span>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            {m.criado_por} • {formatDateTime(m.created_at)}
                          </p>
                        </div>
                        <span
                          className={`text-sm font-black shrink-0 ${
                            m.tipo === 'SUPRIMENTO' ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {m.tipo === 'SUPRIMENTO' ? '+' : '-'} {formatBRL(m.valor)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: ACERTO DE MOTOBOYS */}
      {activeTab === 'motoboys' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl p-4 bg-[#131722] border border-purple-electric/40">
              <p className="text-[11px] font-black uppercase text-purple-300">Total a Repassar</p>
              <p className="text-2xl font-black text-white mt-1">
                {formatBRL(motoboyData?.total_repasse)}
              </p>
            </div>
            <div className="rounded-2xl p-4 bg-[#131722] border border-cyan-neon/35">
              <p className="text-[11px] font-black uppercase text-cyan-300">Entregas Vinculadas</p>
              <p className="text-2xl font-black text-white mt-1">
                {motoboyData?.total_entregas_vinculadas || 0}
              </p>
            </div>
            <div className="rounded-2xl p-4 bg-[#131722] border border-amber-400/35">
              <p className="text-[11px] font-black uppercase text-amber-300">Pedidos Sem Motoboy</p>
              <p className="text-2xl font-black text-white mt-1">
                {motoboyData?.sem_motoboy_qtd || 0}{' '}
                <span className="text-xs font-semibold text-neutral-400">
                  ({formatBRL(motoboyData?.sem_motoboy_taxas)})
                </span>
              </p>
            </div>
          </div>

          {/* Mobile Cards: Motoboys */}
          <div className="md:hidden space-y-2.5">
            {(motoboyData?.motoboys || []).length === 0 ? (
              <div className="bg-[#131722] border border-white/[0.08] rounded-2xl p-6 text-center text-xs text-neutral-500">
                Nenhuma entrega vinculada a motoboy neste período.
              </div>
            ) : (
              motoboyData.motoboys.map((mb) => (
                <div
                  key={mb.motoboy_id}
                  className="bg-[#131722] border border-white/[0.08] rounded-2xl p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{mb.nome}</p>
                      {mb.telefone && (
                        <p className="text-[11px] text-neutral-500 font-mono truncate">{mb.telefone}</p>
                      )}
                    </div>
                    <span className="text-sm font-black text-emerald-400 shrink-0">
                      {formatBRL(mb.total_taxas)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-neutral-400 pt-1.5 border-t border-white/[0.06]">
                    <span>
                      Entregas: <strong className="text-cyan-300">{mb.entregas}</strong>
                    </span>
                    <span>
                      Movimentado: <strong className="text-neutral-200">{formatBRL(mb.valor_pedidos)}</strong>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table: Motoboys */}
          <div className="hidden md:block bg-[#131722] border border-white/[0.08] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/[0.03] text-neutral-400 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3">Motoboy</th>
                    <th className="px-4 py-3">Entregas</th>
                    <th className="px-4 py-3">Valor Movimentado</th>
                    <th className="px-4 py-3 text-right">Total Taxas (Repasse)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {(motoboyData?.motoboys || []).length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-neutral-500">
                        Nenhuma entrega vinculada a motoboy neste período.
                      </td>
                    </tr>
                  ) : (
                    motoboyData.motoboys.map((mb) => (
                      <tr key={mb.motoboy_id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-bold text-white">
                          {mb.nome}
                          {mb.telefone && <span className="block text-[11px] text-neutral-500 font-mono">{mb.telefone}</span>}
                        </td>
                        <td className="px-4 py-3 font-black text-cyan-300">{mb.entregas}</td>
                        <td className="px-4 py-3 text-neutral-300">{formatBRL(mb.valor_pedidos)}</td>
                        <td className="px-4 py-3 text-right font-black text-emerald-400 text-sm">
                          {formatBRL(mb.total_taxas)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DESPESAS & RESULTADO (DRE) */}
      {activeTab === 'dre' && (
        <div className="space-y-5">
          {/* DRE Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-2xl p-4 bg-[#131722] border border-cyan-neon/35">
              <p className="text-[11px] font-black uppercase text-cyan-300">Faturamento Bruto</p>
              <p className="text-2xl font-black text-white mt-1">{formatBRL(dreData?.faturamento_bruto)}</p>
              <p className="text-[11px] text-neutral-400 mt-1">{dreData?.total_pedidos || 0} pedidos válidos</p>
            </div>
            <div className="rounded-2xl p-4 bg-[#131722] border border-purple-electric/40">
              <p className="text-[11px] font-black uppercase text-purple-300">(-) Repasse Entregas</p>
              <p className="text-2xl font-black text-purple-300 mt-1">{formatBRL(dreData?.repasse_entregas)}</p>
              <p className="text-[11px] text-neutral-400 mt-1">Receita produtos: {formatBRL(dreData?.receita_produtos)}</p>
            </div>
            <div className="rounded-2xl p-4 bg-[#131722] border border-pink-500/35">
              <p className="text-[11px] font-black uppercase text-pink-300">(-) Despesas Lançadas</p>
              <p className="text-2xl font-black text-pink-400 mt-1">{formatBRL(dreData?.despesas_total)}</p>
              <p className="text-[11px] text-neutral-400 mt-1">{expenses.length} lançamentos no período</p>
            </div>
            <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-500/20 via-[#131722] to-[#131722] border border-emerald-400/50">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-black uppercase text-emerald-300">(=) Saldo Líquido Real</p>
                <TrendingUp size={16} className="text-emerald-400" />
              </div>
              <p
                className={`text-2xl font-black mt-1 ${
                  Number(dreData?.saldo_liquido || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {formatBRL(dreData?.saldo_liquido)}
              </p>
              <button
                onClick={handleExportCsv}
                className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-cyan-neon hover:underline"
              >
                <Download size={12} />
                Exportar CSV do Período
              </button>
            </div>
          </div>

          {/* Add Expense + List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form
              onSubmit={handleCreateExpense}
              className="lg:col-span-4 bg-[#131722] border border-white/[0.08] rounded-2xl p-4 space-y-3 self-start"
            >
              <h3 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                <Plus size={14} className="text-cyan-neon" />
                Lançar Nova Despesa
              </h3>
              <div>
                <label className="text-[11px] font-bold text-neutral-400 block mb-1">Categoria</label>
                <select
                  value={expForm.categoria}
                  onChange={(e) => setExpForm({ ...expForm, categoria: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-surface-dark border border-white/10 text-xs text-white"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-neutral-400 block mb-1">Descrição</label>
                <input
                  type="text"
                  required
                  value={expForm.descricao}
                  onChange={(e) => setExpForm({ ...expForm, descricao: e.target.value })}
                  placeholder="Ex: Reposição Ignite V155, Aluguel..."
                  className="w-full px-3 py-2 rounded-xl bg-surface-dark border border-white/10 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-neutral-400 block mb-1">Valor (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={expForm.valor}
                    onChange={(e) => setExpForm({ ...expForm, valor: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface-dark border border-white/10 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-neutral-400 block mb-1">Data</label>
                  <input
                    type="date"
                    required
                    value={expForm.data_referencia}
                    onChange={(e) => setExpForm({ ...expForm, data_referencia: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface-dark border border-white/10 text-xs text-white [color-scheme:dark]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-black text-xs uppercase tracking-wider hover:bg-cyan-400 transition-colors disabled:opacity-50"
              >
                Salvar Despesa
              </button>
            </form>

            <div className="lg:col-span-8 bg-[#131722] border border-white/[0.08] rounded-2xl p-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-white mb-3">
                Despesas Registradas no Período
              </h3>
              {expenses.length === 0 ? (
                <p className="text-xs text-neutral-500 py-8 text-center">Nenhuma despesa lançada neste período.</p>
              ) : (
                <div className="space-y-2">
                  {expenses.map((exp) => {
                    const cat = getCatMeta(exp.categoria);
                    return (
                      <div
                        key={exp.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
                      >
                        <div className="min-w-0">
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border mr-2 ${cat.color}`}>
                            {cat.label}
                          </span>
                          <span className="text-xs font-bold text-white">{exp.descricao}</span>
                          <p className="text-[11px] text-neutral-400 mt-0.5">
                            {exp.data_referencia} • {exp.forma_pagamento} • por {exp.criado_por}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-black text-pink-400">- {formatBRL(exp.valor)}</span>
                          <button
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-red-400 hover:bg-red-500/10"
                            title="Remover"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: HISTÓRICO DE FECHAMENTOS */}
      {activeTab === 'historico' && (
        <div className="space-y-3">
          {/* Mobile Cards: Histórico */}
          <div className="md:hidden space-y-2.5">
            {historyList.length === 0 ? (
              <div className="bg-[#131722] border border-white/[0.08] rounded-2xl p-6 text-center text-xs text-neutral-500">
                Nenhum fechamento de caixa registrado neste período.
              </div>
            ) : (
              historyList.map((row) => {
                const diff = Number(row.diferenca_quebra || 0);
                const exact = Math.abs(diff) < 0.01;
                return (
                  <div
                    key={row.id}
                    className="bg-[#131722] border border-white/[0.08] rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-white">{formatDateTime(row.fechado_em)}</p>
                        <p className="text-[11px] text-neutral-500">Aberto: {formatDateTime(row.aberto_em)}</p>
                      </div>
                      {exact ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold text-[10px]">
                          <CheckCircle2 size={11} />
                          Bateu 100%
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-300 border border-red-500/30 font-bold text-[10px]">
                          <AlertTriangle size={11} />
                          {diff > 0 ? `Sobra ${formatBRL(diff)}` : `Falta ${formatBRL(Math.abs(diff))}`}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06]">
                      <div>
                        <span className="font-black text-cyan-neon block">{formatBRL(row.total_vendas_sistema)}</span>
                        <span className="text-[11px] text-neutral-400">
                          {row.pedidos_validos} pedidos • {row.fechado_por}
                        </span>
                      </div>
                      <button
                        onClick={() => printCashSummary80mm(row)}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-neon/20 text-neutral-200 hover:text-cyan-neon font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <Printer size={13} />
                        80mm
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table: Histórico */}
          <div className="hidden md:block bg-[#131722] border border-white/[0.08] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-neutral-400 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Turno</th>
                  <th className="px-4 py-3">Responsáveis</th>
                  <th className="px-4 py-3">Vendas Sistema</th>
                  <th className="px-4 py-3">Conferência</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {historyList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-neutral-500">
                      Nenhum fechamento de caixa registrado neste período.
                    </td>
                  </tr>
                ) : (
                  historyList.map((row) => {
                    const diff = Number(row.diferenca_quebra || 0);
                    const exact = Math.abs(diff) < 0.01;
                    return (
                      <tr key={row.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3 text-neutral-200">
                          <span className="font-bold block">{formatDateTime(row.fechado_em)}</span>
                          <span className="text-[11px] text-neutral-500">Aberto: {formatDateTime(row.aberto_em)}</span>
                        </td>
                        <td className="px-4 py-3 text-neutral-300">
                          <div>Abriu: <strong className="text-white">{row.aberto_por}</strong></div>
                          <div>Fechou: <strong className="text-white">{row.fechado_por}</strong></div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-black text-cyan-neon text-sm block">{formatBRL(row.total_vendas_sistema)}</span>
                          <span className="text-[11px] text-neutral-400">{row.pedidos_validos} pedidos</span>
                        </td>
                        <td className="px-4 py-3">
                          {exact ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold text-[11px]">
                              <CheckCircle2 size={12} />
                              Bateu 100%
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-500/15 text-red-300 border border-red-500/30 font-bold text-[11px]">
                              <AlertTriangle size={12} />
                              {diff > 0 ? `Sobra ${formatBRL(diff)}` : `Falta ${formatBRL(Math.abs(diff))}`}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => printCashSummary80mm(row)}
                            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-cyan-neon/20 text-neutral-200 hover:text-cyan-neon font-bold inline-flex items-center gap-1.5"
                          >
                            <Printer size={13} />
                            80mm
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* Modal: Sangria / Suprimento */}
      {movModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAddMovement}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#131722] border border-white/15 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-black uppercase text-white">
              Registrar {movModal === 'SANGRIA' ? 'Sangria (-)' : 'Suprimento (+)'}
            </h3>
            <div>
              <label className="text-xs font-bold text-neutral-400 block mb-1">Valor (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={movValor}
                onChange={(e) => setMovValor(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-dark border border-white/10 text-white font-bold"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-neutral-400 block mb-1">Motivo Obrigatório</label>
              <input
                type="text"
                required
                value={movMotivo}
                onChange={(e) => setMovMotivo(e.target.value)}
                placeholder={movModal === 'SANGRIA' ? 'Ex: Pagamento motoboy, compra de troco...' : 'Ex: Reforço de troco na gaveta'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-dark border border-white/10 text-white text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMovModal(null)}
                className="px-4 py-2 rounded-xl bg-white/5 text-neutral-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-cyan-neon text-eerie-black text-xs font-black uppercase"
              >
                Confirmar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Fechamento de Caixa */}
      {showCloseModal && caixa && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCloseCash}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#131722] border border-purple-electric/40 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-black uppercase text-white">Fechar Caixa & Conferir</h3>
              <p className="text-xs text-neutral-400 mt-0.5">
                Informe os valores reais conferidos. O sistema calcula automaticamente se houve sobra ou falta.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-cyan-300 block mb-1">
                  Dinheiro Contado na Gaveta (Esperado: {formatBRL(caixa.dinheiro_esperado_gaveta)})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={closeDinheiro}
                  onChange={(e) => setCloseDinheiro(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-dark border border-white/10 text-white font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-emerald-300 block mb-1">
                  PIX Conferido no Extrato (Esperado: {formatBRL(caixa.total_pix_sistema)})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={closePix}
                  onChange={(e) => setClosePix(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-dark border border-white/10 text-white font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-purple-300 block mb-1">
                  Cartão na Maquininha (Esperado: {formatBRL(caixa.total_cartao_sistema)})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={closeCartao}
                  onChange={(e) => setCloseCartao(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-dark border border-white/10 text-white font-bold"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-neutral-400 block mb-1">Observações (opcional)</label>
                <textarea
                  rows={2}
                  value={closeObs}
                  onChange={(e) => setCloseObs(e.target.value)}
                  placeholder="Alguma observação sobre o turno?"
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-dark border border-white/10 text-white text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCloseModal(false)}
                className="px-4 py-2 rounded-xl bg-white/5 text-neutral-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-purple-electric text-white text-xs font-black uppercase"
              >
                {busy ? 'Fechando...' : 'Confirmar Fechamento'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Finance;
