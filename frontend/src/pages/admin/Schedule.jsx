import React, { useState, useEffect } from 'react';
import { Clock, Save, CalendarDays, AlertCircle, CheckCircle } from 'lucide-react';
import supabase from '../../supabaseClient';

const Schedule = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  
  const [config, setConfig] = useState({
    horario_abertura: '11:00:00',
    horario_fechamento: '23:00:00',
    dias_funcionamento: [0, 1, 2, 3, 4, 5, 6]
  });

  const diasSemana = [
    { id: 0, nome: 'Dom' },
    { id: 1, nome: 'Seg' },
    { id: 2, nome: 'Ter' },
    { id: 3, nome: 'Qua' },
    { id: 4, nome: 'Qui' },
    { id: 5, nome: 'Sex' },
    { id: 6, nome: 'Sáb' }
  ];

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('configuracoes_loja')
        .select('*')
        .limit(1)
        .single();
        
      if (data) {
        setConfig({
          horario_abertura: data.horario_abertura,
          horario_fechamento: data.horario_fechamento,
          dias_funcionamento: data.dias_funcionamento || []
        });
      }
    } catch (error) {
      console.error("Erro ao buscar configurações:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDayToggle = (diaId) => {
    setConfig(prev => {
      const isSelected = prev.dias_funcionamento.includes(diaId);
      let newDias = [];
      if (isSelected) {
        newDias = prev.dias_funcionamento.filter(d => d !== diaId);
      } else {
        newDias = [...prev.dias_funcionamento, diaId].sort();
      }
      return { ...prev, dias_funcionamento: newDias };
    });
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setMessage('');
      
      const { data: current } = await supabase.from('configuracoes_loja').select('id').limit(1).single();
      
      let saveError;
      if (current) {
        const res = await supabase
          .from('configuracoes_loja')
          .update({
            horario_abertura: config.horario_abertura,
            horario_fechamento: config.horario_fechamento,
            dias_funcionamento: config.dias_funcionamento
          })
          .eq('id', current.id);
        saveError = res.error;
      } else {
        const res = await supabase
          .from('configuracoes_loja')
          .insert([config]);
        saveError = res.error;
      }

      if (saveError) throw saveError;

      setMessage('Configurações salvas com sucesso!');
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      setMessage('Erro ao salvar: ' + error.message);
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  // Helper para mostrar HH:MM no input type=time, cortando os segundos.
  const formatTimeForInput = (timeString) => {
    if (!timeString) return '';
    return timeString.substring(0, 5); // "11:00:00" -> "11:00"
  };

  const handleTimeChange = (e, field) => {
    // Adiciona segundos novamente para ficar compatível com o TIME do Postgres
    const val = e.target.value + ":00";
    setConfig(prev => ({ ...prev, [field]: val }));
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20">
        <div className="w-12 h-12 border-4 border-cyan-neon border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-display font-black text-white uppercase tracking-wider flex items-center gap-2">
          <Clock className="text-purple-electric" />
          Expediente
        </h2>
        <p className="text-zinc-400 mt-1">Configure os dias e horários de funcionamento da loja. Fora desse período, os clientes só poderão <b>agendar pedidos</b>.</p>
      </div>

      <div className="bg-surface-dark border border-white/5 rounded-2xl p-6 space-y-8">
        
        {/* Horários */}
        <div>
          <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Clock size={18} className="text-zinc-400" />
            Horário Comercial
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-400">Abre às</label>
              <input 
                type="time" 
                value={formatTimeForInput(config.horario_abertura)}
                onChange={(e) => handleTimeChange(e, 'horario_abertura')}
                className="w-full bg-eerie-black border border-white/10 rounded-xl p-3 text-white focus:border-cyan-neon focus:ring-1 focus:ring-cyan-neon outline-none"
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-zinc-400">Fecha às</label>
              <input 
                type="time" 
                value={formatTimeForInput(config.horario_fechamento)}
                onChange={(e) => handleTimeChange(e, 'horario_fechamento')}
                className="w-full bg-eerie-black border border-white/10 rounded-xl p-3 text-white focus:border-cyan-neon focus:ring-1 focus:ring-cyan-neon outline-none"
              />
            </div>
          </div>
        </div>

        {/* Dias da Semana */}
        <div>
          <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <CalendarDays size={18} className="text-zinc-400" />
            Dias Úteis
          </h3>
          <div className="flex flex-wrap gap-3">
            {diasSemana.map(dia => {
              const isActive = config.dias_funcionamento.includes(dia.id);
              return (
                <button
                  key={dia.id}
                  onClick={() => handleDayToggle(dia.id)}
                  className={`w-14 h-14 rounded-xl flex items-center justify-center font-bold transition-all duration-300 ${
                    isActive 
                      ? 'bg-cyan-neon text-eerie-black shadow-[0_0_15px_rgba(0,229,255,0.3)]' 
                      : 'bg-white/5 text-zinc-500 border border-white/10 hover:bg-white/10 hover:text-zinc-300'
                  }`}
                >
                  {dia.nome}
                </button>
              );
            })}
          </div>
        </div>

        {/* Informação */}
        <div className="bg-purple-electric/10 border border-purple-electric/20 rounded-xl p-4 flex gap-3">
          <AlertCircle className="text-purple-electric shrink-0 mt-0.5" size={20} />
          <p className="text-sm text-zinc-300 leading-relaxed">
            Pedidos feitos fora do horário comercial (ou em dias desmarcados acima) serão classificados automaticamente como <b>"AGENDADOS"</b>. O cliente será avisado na finalização da compra que a entrega ocorrerá quando a loja abrir.
          </p>
        </div>

      </div>

      <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 w-full">
        <button 
          onClick={handleSave}
          disabled={saving}
          className="w-full sm:w-auto bg-cyan-neon hover:bg-[#00c9e0] text-eerie-black font-bold py-3 px-8 rounded-xl flex items-center justify-center gap-2 transition-all duration-300 active:scale-95 disabled:opacity-50 disabled:scale-100"
        >
          {saving ? (
            <div className="w-5 h-5 border-2 border-eerie-black border-t-transparent rounded-full animate-spin"></div>
          ) : (
            <Save size={20} />
          )}
          Salvar Alterações
        </button>
      </div>

      {/* Toast Notification Animado */}
      <div 
        className={`fixed bottom-10 left-1/2 transform -translate-x-1/2 flex items-center gap-3 px-6 py-4 rounded-full shadow-[0_10px_40px_rgba(0,0,0,0.5)] transition-all duration-500 z-50 ${
          message 
            ? 'translate-y-0 opacity-100 scale-100' 
            : 'translate-y-10 opacity-0 scale-95 pointer-events-none'
        } ${message.includes('Erro') ? 'bg-red-500 text-white font-bold' : 'bg-cyan-neon text-eerie-black font-bold'}`}
      >
        {message.includes('Erro') ? <AlertCircle size={24} /> : <CheckCircle size={24} />}
        <span className="text-sm md:text-base">{message}</span>
      </div>

    </div>
  );
};

export default Schedule;
