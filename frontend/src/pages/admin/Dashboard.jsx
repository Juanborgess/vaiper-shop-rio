import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Package, XCircle, Clock, TrendingUp, DollarSign, Truck, ShoppingBag, CalendarDays, Award } from 'lucide-react';

const Dashboard = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [period, setPeriod] = useState('7'); // '7', '30', 'hoje'
  const [lojaCodigo, setLojaCodigo] = useState('vaiper'); // 'vaiper', 'stig', 'all'
  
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
    topProducts: []
  });

  useEffect(() => {
    fetchMetrics();
  }, [period, lojaCodigo]);

  const fetchMetrics = async () => {
    try {
      setLoading(true);
      setError(null);
      const { data } = await api.get(`/admin/analytics/summary?period=${period}&loja_codigo=${lojaCodigo}`);
      setMetrics(data);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.detail || err.message);
    } finally {
      setLoading(false);
    }
  };

  const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-[#1A1A1A] border border-cyan-neon/30 p-3 rounded-lg shadow-xl">
          <p className="text-neutral-400 text-xs mb-1">{label}</p>
          <p className="text-cyan-neon font-bold text-lg">
            R$ {Number(payload[0].value).toFixed(2).replace('.', ',')}
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      
      {/* Header & Filtro */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-1 flex items-center gap-2">
            <TrendingUp className="text-cyan-neon" />
            Visão Geral
          </h2>
          <p className="text-neutral-400 text-sm">Acompanhe seus indicadores chave (KPIs) em tempo real.</p>
        </div>
        
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full md:w-auto">
          <div className="bg-[#1A1A1A] border border-white/5 p-1 rounded-xl grid grid-cols-3 sm:flex gap-1">
            {[
              { id: 'vaiper', label: 'Vaiper Shop' },
              { id: 'stig', label: 'Stig Vape' },
              { id: 'all', label: 'Somadas' },
            ].map((storeOpt) => (
              <button
                key={storeOpt.id}
                onClick={() => setLojaCodigo(storeOpt.id)}
                className={`px-2.5 sm:px-3 py-2 rounded-lg text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all duration-300 active:scale-95 text-center whitespace-nowrap ${
                  lojaCodigo === storeOpt.id
                    ? storeOpt.id === 'stig'
                      ? 'bg-purple-electric/20 text-purple-electric border border-purple-electric/30'
                      : 'bg-cyan-neon/10 text-cyan-neon border border-cyan-neon/20'
                    : 'text-neutral-500 hover:text-white'
                }`}
              >
                {storeOpt.label}
              </button>
            ))}
          </div>

          <div className="bg-[#1A1A1A] border border-white/5 p-1 rounded-xl grid grid-cols-3 sm:flex gap-1">
            {['hoje', '7', '30'].map(p => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 sm:px-4 py-2 rounded-lg text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all duration-300 active:scale-95 text-center whitespace-nowrap ${
                  period === p 
                    ? 'bg-cyan-neon/10 text-cyan-neon border border-cyan-neon/20 shadow-[0_0_15px_rgba(0,229,255,0.1)]' 
                    : 'text-neutral-500 hover:text-white'
                }`}
              >
                {p === 'hoje' ? 'Hoje' : `${p} Dias`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-32">
          <div className="w-10 h-10 border-4 border-cyan-neon border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/30 p-6 rounded-2xl text-center">
          <XCircle className="w-8 h-8 text-red-500 mx-auto mb-2" />
          <p className="text-red-400">{error}</p>
        </div>
      ) : (
        <div className="space-y-6">
          
          {/* Main KPIs Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            
            {/* Faturamento Total */}
            <div className="bg-[#121212] border border-white/5 rounded-2xl p-5 relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-cyan-neon/10 to-transparent opacity-50 group-hover:opacity-100 transition-opacity"></div>
              <div className="relative z-10">
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex items-center gap-2 mb-2">
                  <DollarSign className="w-4 h-4 text-cyan-neon" />
                  Faturamento
                </span>
                <div className="text-2xl xl:text-[26px] font-black font-display text-white tabular-nums whitespace-nowrap">
                  R$ {metrics.faturamento_total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-neutral-500 mt-2">
                  Em {metrics.pedidos_validos} pedidos válidos
                </div>
              </div>
            </div>

            {/* Ticket Médio */}
            <div className="bg-[#121212] border border-white/5 rounded-2xl p-5 relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-purple-electric/10 to-transparent opacity-50 group-hover:opacity-100 transition-opacity"></div>
              <div className="relative z-10">
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex items-center gap-2 mb-2">
                  <ShoppingBag className="w-4 h-4 text-purple-electric" />
                  Ticket Médio
                </span>
                <div className="text-2xl xl:text-[26px] font-black font-display text-white tabular-nums whitespace-nowrap">
                  R$ {metrics.ticket_medio.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-neutral-500 mt-2">
                  Gasto por cliente
                </div>
              </div>
            </div>

            {/* Vendas Agendadas */}
            <div className="bg-[#121212] border border-white/5 rounded-2xl p-5 relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 to-transparent opacity-50 group-hover:opacity-100 transition-opacity"></div>
              <div className="relative z-10">
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex items-center gap-2 mb-2">
                  <Clock className="w-4 h-4 text-blue-500" />
                  Agendamentos
                </span>
                <div className="text-2xl xl:text-[26px] font-black font-display text-white tabular-nums whitespace-nowrap">
                  R$ {metrics.agendados_valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-blue-400/80 mt-2 font-bold">
                  {metrics.agendados_qtd} pedidos noturnos
                </div>
              </div>
            </div>

            {/* Cancelamentos */}
            <div className="bg-[#121212] border border-red-500/10 rounded-2xl p-5 relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-transparent opacity-50 group-hover:opacity-100 transition-opacity"></div>
              <div className="relative z-10">
                <span className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex items-center gap-2 mb-2">
                  <XCircle className="w-4 h-4 text-red-500" />
                  Cancelamentos
                </span>
                <div className="text-2xl xl:text-[26px] font-black font-display text-red-500/90 tabular-nums whitespace-nowrap">
                  R$ {metrics.cancelados_valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-red-500/60 mt-2 font-bold">
                  {metrics.cancelados_qtd} perdas de venda
                </div>
              </div>
            </div>

          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            
            {/* Evolução Chart */}
            <div className="bg-[#121212] border border-white/5 rounded-2xl p-5 lg:col-span-2 min-w-0">
              <h3 className="text-sm font-bold text-white uppercase tracking-widest mb-6 flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-neutral-400" />
                Evolução de Vendas
              </h3>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics.chartData}>
                    <defs>
                      <linearGradient id="colorFaturamento" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00E5FF" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#00E5FF" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" stroke="#333" tick={{fill: '#666', fontSize: 12}} dy={10} />
                    <YAxis width={60} stroke="#333" tick={{fill: '#666', fontSize: 11}} tickFormatter={(val) => `R$${val}`} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area type="monotone" dataKey="faturamento" stroke="#00E5FF" strokeWidth={3} fillOpacity={1} fill="url(#colorFaturamento)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Raio-X Faturamento */}
            <div className="bg-[#121212] border border-white/5 rounded-2xl p-5 min-w-0">
              <h3 className="text-sm font-bold text-white uppercase tracking-widest mb-6 flex items-center gap-2">
                <Truck className="w-4 h-4 text-neutral-400" />
                Raio-X (Produto x Frete)
              </h3>
              <div className="h-[200px] w-full relative flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Produtos', value: metrics.faturamento_produtos },
                        { name: 'Frete', value: metrics.faturamento_frete }
                      ]}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                      stroke="none"
                    >
                      <Cell fill="#B026FF" />
                      <Cell fill="#333333" />
                    </Pie>
                    <Tooltip contentStyle={{backgroundColor: '#1A1A1A', borderColor: '#333', borderRadius: '8px'}} itemStyle={{color: '#fff'}} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xs text-neutral-500 uppercase font-bold">Produtos</span>
                  <span className="text-lg font-bold text-white">
                    {metrics.faturamento_total > 0 
                      ? Math.round((metrics.faturamento_produtos / metrics.faturamento_total) * 100)
                      : 0}%
                  </span>
                </div>
              </div>
              
              <div className="mt-4 flex flex-col gap-2">
                <div className="flex justify-between items-center bg-[#1A1A1A] p-3 rounded-lg border border-purple-electric/20">
                  <span className="text-xs font-bold text-purple-400 uppercase">Estoque/Lucro</span>
                  <span className="text-sm font-bold text-white">R$ {metrics.faturamento_produtos.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                </div>
                <div className="flex justify-between items-center bg-[#1A1A1A] p-3 rounded-lg border border-white/5">
                  <span className="text-xs font-bold text-neutral-400 uppercase">Custo Logístico</span>
                  <span className="text-sm font-bold text-white">R$ {metrics.faturamento_frete.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                </div>
              </div>
            </div>

          </div>

          {/* Top 5 Produtos */}
          <div className="bg-[#121212] border border-white/5 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-white uppercase tracking-widest mb-4 flex items-center gap-2">
              <Award className="w-4 h-4 text-yellow-500" />
              Top 5 Produtos Mais Vendidos
            </h3>
            
            {metrics.topProducts.length === 0 ? (
              <div className="text-center py-8 text-neutral-500 text-sm">Nenhuma venda registrada neste período.</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
                {metrics.topProducts.map((p, idx) => (
                  <div key={p.id} className="bg-[#1A1A1A] border border-white/5 rounded-xl p-4 flex flex-col items-center text-center relative group hover:border-cyan-neon/30 transition-colors">
                    <div className="absolute -top-3 -left-3 w-8 h-8 rounded-full bg-cyan-neon text-black font-black flex items-center justify-center text-sm shadow-[0_0_10px_rgba(0,229,255,0.5)]">
                      {idx + 1}º
                    </div>
                    <div className="w-16 h-16 bg-[#222] rounded-full flex items-center justify-center mb-3">
                      <Package className="w-8 h-8 text-neutral-500" />
                    </div>
                    <h4 className="font-bold text-white text-sm line-clamp-2 mb-2 flex-1">{p.name}</h4>
                    <span className="bg-white/10 text-white text-xs font-bold px-3 py-1 rounded-md">
                      {p.qty} unid.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      )}
    </div>
  );
};

export default Dashboard;
