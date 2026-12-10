import { useEffect, useState, useCallback } from 'react';
import api from '../../services/api';
import DateRangePicker, { toIsoDate } from '../../components/DateRangePicker';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import {
  Package,
  XCircle,
  Clock,
  TrendingUp,
  DollarSign,
  Truck,
  ShoppingBag,
  Award,
  MapPin,
  CreditCard,
} from 'lucide-react';

const PAYMENT_COLORS = {
  PIX: '#10B981',       // Esmeralda vivo
  CREDITO: '#A855F7',   // Roxo eletrico
  DEBITO: '#00E5FF',    // Ciano neon
  DINHEIRO: '#F59E0B',  // Ambar vivo
  OUTROS: '#EC4899',    // Rosa neon
};

const PAYMENT_LABELS = {
  PIX: 'PIX',
  CREDITO: 'Crédito',
  DEBITO: 'Débito',
  DINHEIRO: 'Dinheiro',
  OUTROS: 'Outros',
};

const formatBRL = (val) =>
  `R$ ${Number(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const Dashboard = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lojaCodigo, setLojaCodigo] = useState('vaiper');
  const [dateRange, setDateRange] = useState(() => {
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
    return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
  });

  const [metrics, setMetrics] = useState({
    faturamento_total: 0,
    ticket_medio: 0,
    pedidos_validos: 0,
    faturamento_produtos: 0,
    faturamento_frete: 0,
    cancelados_qtd: 0,
    cancelados_valor: 0,
    agendados_qtd: 0,
    agendados_valor: 0,
    chartData: [],
    topProducts: [],
    topNeighborhoods: [],
    paymentMix: [],
  });

  const fetchMetrics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get('/admin/analytics/summary', {
        params: {
          start_date: dateRange.startDate,
          end_date: dateRange.endDate,
          loja_codigo: lojaCodigo,
        },
      });
      setMetrics(data);
    } catch (err) {
      setError(err.response?.data?.detail || err.message);
    } finally {
      setLoading(false);
    }
  }, [dateRange.startDate, dateRange.endDate, lojaCodigo]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      const point = payload[0].payload;
      return (
        <div className="bg-[#11131a] border border-cyan-neon/40 px-3.5 py-2.5 rounded-xl shadow-2xl">
          <p className="text-neutral-400 text-[11px] font-bold uppercase mb-1">{label}</p>
          <p className="text-cyan-neon font-black text-base">{formatBRL(payload[0].value)}</p>
          {typeof point?.pedidos === 'number' && (
            <p className="text-purple-300 text-[11px] font-semibold mt-0.5">
              {point.pedidos} {point.pedidos === 1 ? 'pedido' : 'pedidos'}
            </p>
          )}
        </div>
      );
    }
    return null;
  };

  const maxProductQty = Math.max(1, ...(metrics.topProducts || []).map((p) => p.qty || 0));
  const totalPayMix = (metrics.paymentMix || []).reduce((acc, item) => acc + Number(item.value || 0), 0);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h2 className="text-2xl font-black font-display uppercase tracking-wider mb-1 flex items-center gap-2.5 text-white">
            <span className="p-2 rounded-xl bg-gradient-to-br from-cyan-neon/20 to-purple-electric/20 border border-cyan-neon/30">
              <TrendingUp className="text-cyan-neon" size={20} />
            </span>
            Visão Geral
          </h2>
          <p className="text-neutral-400 text-xs sm:text-sm">
            Indicadores ao vivo com filtro livre de datas e cores de leitura rápida.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div className="bg-[#141620] border border-white/[0.08] p-1 rounded-xl grid grid-cols-3 sm:flex gap-1">
            {[
              { id: 'vaiper', label: 'Vaiper Shop', active: 'bg-cyan-neon text-eerie-black' },
              { id: 'stig', label: 'Stig Vape', active: 'bg-purple-electric text-white' },
              { id: 'all', label: 'Somadas', active: 'bg-emerald-400 text-eerie-black' },
            ].map((storeOpt) => (
              <button
                key={storeOpt.id}
                onClick={() => setLojaCodigo(storeOpt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition-all ${
                  lojaCodigo === storeOpt.id
                    ? `${storeOpt.active} shadow-md`
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {storeOpt.label}
              </button>
            ))}
          </div>

          <DateRangePicker
            startDate={dateRange.startDate}
            endDate={dateRange.endDate}
            onChange={setDateRange}
          />
        </div>
      </div>

      {error && (
        <div className="bg-red-500/15 border border-red-500/40 text-red-300 px-4 py-3 rounded-xl text-xs font-semibold">
          Erro ao carregar indicadores: {error}
        </div>
      )}

      {/* KPI Cards — Cores Vivas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl p-5 bg-gradient-to-br from-[#0e1b24] via-[#131722] to-[#131722] border border-cyan-neon/35 shadow-[0_0_24px_rgba(0,229,255,0.08)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
              Faturamento Bruto
            </span>
            <span className="p-2 rounded-xl bg-cyan-neon/15 text-cyan-neon">
              <DollarSign size={18} />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {loading ? '...' : formatBRL(metrics.faturamento_total)}
          </p>
          <p className="text-xs text-cyan-200/70 mt-1.5">
            Produtos: <strong className="text-white">{formatBRL(metrics.faturamento_produtos)}</strong>
          </p>
        </div>

        <div className="rounded-2xl p-5 bg-gradient-to-br from-[#0e241c] via-[#131722] to-[#131722] border border-emerald-400/35 shadow-[0_0_24px_rgba(16,185,129,0.08)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
              Pedidos Válidos
            </span>
            <span className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400">
              <ShoppingBag size={18} />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {loading ? '...' : metrics.pedidos_validos}
          </p>
          <p className="text-xs text-emerald-200/70 mt-1.5">
            Ticket Médio: <strong className="text-white">{formatBRL(metrics.ticket_medio)}</strong>
          </p>
        </div>

        <div className="rounded-2xl p-5 bg-gradient-to-br from-[#20132d] via-[#131722] to-[#131722] border border-purple-electric/40 shadow-[0_0_24px_rgba(168,85,247,0.1)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-purple-300">
              Taxas de Entrega
            </span>
            <span className="p-2 rounded-xl bg-purple-electric/20 text-purple-300">
              <Truck size={18} />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {loading ? '...' : formatBRL(metrics.faturamento_frete)}
          </p>
          <p className="text-xs text-purple-200/70 mt-1.5">
            Agendados: <strong className="text-amber-300">{metrics.agendados_qtd}</strong> ({formatBRL(metrics.agendados_valor)})
          </p>
        </div>

        <div className="rounded-2xl p-5 bg-gradient-to-br from-[#28131a] via-[#131722] to-[#131722] border border-pink-500/35 shadow-[0_0_24px_rgba(236,72,153,0.08)]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-black uppercase tracking-wider text-pink-300">
              Cancelados
            </span>
            <span className="p-2 rounded-xl bg-pink-500/15 text-pink-400">
              <XCircle size={18} />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {loading ? '...' : metrics.cancelados_qtd}
          </p>
          <p className="text-xs text-pink-200/70 mt-1.5">
            Valor perdido: <strong className="text-pink-300">{formatBRL(metrics.cancelados_valor)}</strong>
          </p>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Revenue Evolution */}
        <div className="lg:col-span-8 bg-[#131722] border border-white/[0.08] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <Clock size={16} className="text-cyan-neon" />
                Evolução do Faturamento
              </h3>
              <p className="text-[11px] text-neutral-400">
                Vendas válidas no período selecionado
              </p>
            </div>
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.chartData || []} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="vividCyanPurple" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00E5FF" stopOpacity={0.55} />
                    <stop offset="60%" stopColor="#A855F7" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#A855F7" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis dataKey="name" stroke="#6b7280" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#6b7280"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `R$${v}`}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="faturamento"
                  stroke="#00E5FF"
                  strokeWidth={3}
                  fill="url(#vividCyanPurple)"
                  activeDot={{ r: 6, fill: '#A855F7', stroke: '#00E5FF', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Payment Mix Donut */}
        <div className="lg:col-span-4 bg-[#131722] border border-white/[0.08] rounded-2xl p-5 flex flex-col">
          <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2 mb-1">
            <CreditCard size={16} className="text-emerald-400" />
            Mix de Pagamento
          </h3>
          <p className="text-[11px] text-neutral-400 mb-3">
            Distribuição por forma de pagamento
          </p>

          {(metrics.paymentMix || []).length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-neutral-500 py-10">
              Sem vendas no período selecionado.
            </div>
          ) : (
            <>
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={metrics.paymentMix}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={4}
                    >
                      {metrics.paymentMix.map((entry) => (
                        <Cell key={entry.name} fill={PAYMENT_COLORS[entry.name] || '#00E5FF'} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) => formatBRL(val)}
                      contentStyle={{
                        backgroundColor: '#11131a',
                        border: '1px solid rgba(0,229,255,0.35)',
                        borderRadius: '12px',
                        color: '#fff',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 mt-2">
                {metrics.paymentMix.map((item) => {
                  const pct = totalPayMix > 0 ? Math.round((item.value / totalPayMix) * 100) : 0;
                  return (
                    <div key={item.name} className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 text-neutral-200 font-semibold">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: PAYMENT_COLORS[item.name] || '#00E5FF' }}
                        />
                        {PAYMENT_LABELS[item.name] || item.name}
                      </span>
                      <span className="font-bold text-white">
                        {formatBRL(item.value)}{' '}
                        <span className="text-[10px] text-neutral-400">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Row: Top Products + Top Neighborhoods */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Top Products */}
        <div className="bg-[#131722] border border-white/[0.08] rounded-2xl p-5">
          <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2 mb-4">
            <Award size={16} className="text-amber-400" />
            Top 5 Produtos Mais Vendidos
          </h3>
          {(metrics.topProducts || []).length === 0 ? (
            <p className="text-xs text-neutral-500 py-6 text-center">Nenhuma venda neste período.</p>
          ) : (
            <div className="space-y-3">
              {metrics.topProducts.map((prod, idx) => {
                const widthPct = Math.max(12, Math.round((prod.qty / maxProductQty) * 100));
                return (
                  <div key={prod.id || idx} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-neutral-100 truncate">
                        <span className="text-cyan-neon mr-1.5">#{idx + 1}</span>
                        {prod.name}
                      </span>
                      <span className="font-black text-emerald-400 shrink-0">
                        {prod.qty} un
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-neon via-purple-electric to-pink-500"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Neighborhoods */}
        <div className="bg-[#131722] border border-white/[0.08] rounded-2xl p-5">
          <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2 mb-4">
            <MapPin size={16} className="text-pink-400" />
            Top 5 Bairros de Entrega
          </h3>
          {(metrics.topNeighborhoods || []).length === 0 ? (
            <p className="text-xs text-neutral-500 py-6 text-center">Nenhuma entrega neste período.</p>
          ) : (
            <div className="space-y-2.5">
              {metrics.topNeighborhoods.map((nb, idx) => (
                <div
                  key={nb.name}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-pink-500/20 text-pink-300 font-black text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">{nb.name}</p>
                      <p className="text-[11px] text-neutral-400">
                        {nb.pedidos} {nb.pedidos === 1 ? 'entrega' : 'entregas'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-black text-cyan-neon shrink-0">
                    {formatBRL(nb.valor)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
