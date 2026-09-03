import { useEffect, useState } from 'react';
import supabase from '../../supabaseClient';

const Dashboard = () => {
  const [loading, setLoading] = useState(true);
  const [hoje, setHoje] = useState(null);
  const [semana, setSemana] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchMetrics();
  }, []);

  const fetchMetrics = async () => {
    try {
      setLoading(true);
      
      const { data: { session } } = await supabase.auth.getSession();
      
      // Fetch data directly using Supabase client to bypass backend if needed,
      // but since we have an API endpoint /api/reports/financial, let's use it.
      // We pass the access token in headers.
      
      const headers = {
        'Authorization': `Bearer ${session.access_token}`
      };

      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

      const [resHoje, resSemana] = await Promise.all([
        fetch(`${apiUrl}/reports/financial?period=day`, { headers }),
        fetch(`${apiUrl}/reports/financial?period=week`, { headers })
      ]);

      if (!resHoje.ok || !resSemana.ok) {
        throw new Error('Falha ao carregar métricas. O backend está rodando?');
      }

      const dataHoje = await resHoje.json();
      const dataSemana = await resSemana.json();

      setHoje(dataHoje);
      setSemana(dataSemana);
      
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-full">
        <div className="w-12 h-12 border-4 border-cyan-neon border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-500/10 border border-red-500/50 p-6 rounded-xl text-center">
        <h2 className="text-red-500 font-bold mb-2">Erro ao carregar Dashboard</h2>
        <p className="text-neutral-400">{error}</p>
        <button onClick={fetchMetrics} className="mt-4 px-4 py-2 bg-red-500/20 text-red-500 rounded-lg hover:bg-red-500/30">
          Tentar Novamente
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div>
        <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2">Visão Geral</h2>
        <p className="text-neutral-400">Acompanhe o desempenho das suas vendas em tempo real.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card Hoje */}
        <div className="bg-eerie-black border border-white/5 rounded-2xl p-6 relative overflow-hidden group">
          <div className="absolute inset-0 bg-linear-to-br from-cyan-neon/5 to-transparent pointer-events-none"></div>
          <div className="relative z-10 flex flex-col h-full">
            <span className="text-xs md:text-sm font-bold text-neutral-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-cyan-neon animate-pulse"></span>
              Faturamento Hoje
            </span>
            <div className="text-3xl md:text-4xl lg:text-5xl font-black font-display text-white mb-2">
              R$ {Number(hoje?.faturamento_total || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-sm text-cyan-neon font-medium">
              {hoje?.quantidade_pedidos || 0} pedidos realizados
            </div>
            
            <div className="mt-6 grid grid-cols-3 gap-2 pt-6 border-t border-white/5">
              <div className="flex flex-col">
                <span className="text-[10px] md:text-xs text-neutral-500 uppercase">PIX</span>
                <span className="font-bold text-xs md:text-sm">R$ {Number(hoje?.quebra?.total_pix || 0).toFixed(2).replace('.', ',')}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] md:text-xs text-neutral-500 uppercase">Débito</span>
                <span className="font-bold text-xs md:text-sm">R$ {Number(hoje?.quebra?.total_debito || 0).toFixed(2).replace('.', ',')}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] md:text-xs text-neutral-500 uppercase">Crédito</span>
                <span className="font-bold text-xs md:text-sm">R$ {Number(hoje?.quebra?.total_credito || 0).toFixed(2).replace('.', ',')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Card Semana */}
        <div className="bg-eerie-black border border-white/5 rounded-2xl p-6 relative overflow-hidden">
          <div className="absolute inset-0 bg-linear-to-br from-purple-electric/5 to-transparent pointer-events-none"></div>
          <div className="relative z-10 flex flex-col h-full">
            <span className="text-xs md:text-sm font-bold text-neutral-400 uppercase tracking-widest mb-4 flex items-center gap-2">
              <svg className="w-4 h-4 text-purple-electric" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Últimos 7 Dias
            </span>
            <div className="text-3xl md:text-4xl lg:text-5xl font-black font-display text-white mb-2">
              R$ {Number(semana?.faturamento_total || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </div>
            <div className="text-sm text-purple-electric font-medium">
              {semana?.quantidade_pedidos || 0} pedidos no período
            </div>
            
            <div className="mt-6 grid grid-cols-3 gap-2 pt-6 border-t border-white/5">
              <div className="flex flex-col">
                <span className="text-[10px] md:text-xs text-neutral-500 uppercase">PIX</span>
                <span className="font-bold text-xs md:text-sm">R$ {Number(semana?.quebra?.total_pix || 0).toFixed(2).replace('.', ',')}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] md:text-xs text-neutral-500 uppercase">Débito</span>
                <span className="font-bold text-xs md:text-sm">R$ {Number(semana?.quebra?.total_debito || 0).toFixed(2).replace('.', ',')}</span>
              </div>
              <div className="flex flex-col">
                <span className="text-[10px] md:text-xs text-neutral-500 uppercase">Crédito</span>
                <span className="font-bold text-xs md:text-sm">R$ {Number(semana?.quebra?.total_credito || 0).toFixed(2).replace('.', ',')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
