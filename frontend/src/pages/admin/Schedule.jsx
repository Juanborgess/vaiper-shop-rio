import React, { useState, useEffect } from 'react';
import { 
  Clock, 
  Save, 
  CalendarDays, 
  AlertCircle, 
  CheckCircle, 
  Settings, 
  ShoppingBag, 
  CreditCard, 
  Megaphone,
  Sparkles,
  Activity
} from 'lucide-react';
import api from '../../services/api';
import toast from 'react-hot-toast';

const Schedule = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  
  const [config, setConfig] = useState({
    horario_abertura: '11:00:00',
    horario_fechamento: '23:00:00',
    dias_funcionamento: [0, 1, 2, 3, 4, 5, 6],
    chave_pix: '21984338537',
    texto_banner: 'Ganhe 10% OFF na sua primeira compra!',
    pedido_minimo: 0,
    meta_pixel_id: '',
    google_analytics_id: ''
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

  const presetsPedidoMinimo = [
    { label: 'Sem Mínimo (R$ 0)', val: 0 },
    { label: 'R$ 10', val: 10 },
    { label: 'R$ 20', val: 20 },
    { label: 'R$ 30', val: 30 },
    { label: 'R$ 50', val: 50 }
  ];

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/config');
      if (data) {
        setConfig({
          horario_abertura: data.horario_abertura || '11:00:00',
          horario_fechamento: data.horario_fechamento || '23:00:00',
          dias_funcionamento: data.dias_funcionamento || [0, 1, 2, 3, 4, 5, 6],
          chave_pix: data.chave_pix || '',
          texto_banner: data.texto_banner || '',
          pedido_minimo: data.pedido_minimo !== undefined && data.pedido_minimo !== null
            ? Number(data.pedido_minimo)
            : 0,
          meta_pixel_id: data.meta_pixel_id || '',
          google_analytics_id: data.google_analytics_id || ''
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

  const handleSave = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    try {
      setSaving(true);
      setMessage('');

      const payload = {
        horario_abertura: config.horario_abertura,
        horario_fechamento: config.horario_fechamento,
        dias_funcionamento: config.dias_funcionamento,
        chave_pix: config.chave_pix,
        texto_banner: config.texto_banner,
        pedido_minimo: Math.max(0, parseFloat(config.pedido_minimo) || 0),
        meta_pixel_id: (config.meta_pixel_id || '').trim() || null,
        google_analytics_id: (config.google_analytics_id || '').trim() || null
      };

      await api.put('/admin/config', payload);

      setMessage('Configurações salvas com sucesso!');
      toast.success('Configurações atualizadas com sucesso!');
      setTimeout(() => setMessage(''), 3000);
    } catch (error) {
      const errMsg = 'Erro ao salvar: ' + (error.response?.data?.detail || error.message);
      setMessage(errMsg);
      toast.error(errMsg);
      console.error(error);
    } finally {
      setSaving(false);
    }
  };

  const formatTimeForInput = (timeString) => {
    if (!timeString) return '';
    return timeString.substring(0, 5);
  };

  const handleTimeChange = (e, field) => {
    const val = e.target.value + ":00";
    setConfig(prev => ({ ...prev, [field]: val }));
  };

  const currentMinNum = Number(config.pedido_minimo) || 0;

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <div className="w-12 h-12 border-4 border-cyan-neon border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-16">
      {/* Header */}
      <div>
        <h2 className="text-2xl md:text-3xl font-display font-black text-white uppercase tracking-wider flex items-center gap-3">
          <Settings className="text-cyan-neon" size={28} />
          Configurações da Loja
        </h2>
        <p className="text-zinc-400 mt-1 text-sm md:text-base">
          Gerencie o valor do pedido mínimo, horário de funcionamento, expediente semanal e chave Pix.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        
        {/* Bloco 1: Pedido Mínimo no Carrinho */}
        <div className="bg-surface-dark border border-white/5 rounded-2xl p-5 md:p-7 space-y-4 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-neon/5 rounded-full blur-3xl pointer-events-none" />
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm md:text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <ShoppingBag className="text-cyan-neon" size={18} />
                Pedido Mínimo no Carrinho
              </h3>
              <p className="text-xs text-zinc-400 mt-1">
                Subtotal mínimo exigido para o cliente concluir a compra. Digite <strong>0</strong> para desativar.
              </p>
            </div>
            
            {/* Badge de Status em Tempo Real */}
            <div className="self-start sm:self-auto">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black tracking-wide border transition-all ${
                currentMinNum === 0
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  : 'bg-cyan-neon/10 text-cyan-neon border-cyan-neon/30 shadow-[0_0_15px_rgba(0,229,255,0.2)]'
              }`}>
                {currentMinNum === 0 ? (
                  <>
                    <Sparkles size={13} />
                    Sem Mínimo (Livre)
                  </>
                ) : (
                  `Mínimo: R$ ${currentMinNum.toFixed(2).replace('.', ',')}`
                )}
              </span>
            </div>
          </div>

          {/* Atalhos Rápidos com 1 clique */}
          <div className="flex flex-wrap gap-2 pt-2">
            {presetsPedidoMinimo.map((preset) => {
              const isSelected = currentMinNum === preset.val;
              return (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => setConfig(prev => ({ ...prev, pedido_minimo: preset.val }))}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-neon text-eerie-black shadow-[0_0_15px_rgba(0,229,255,0.3)] font-black scale-105'
                      : 'bg-white/5 text-zinc-400 hover:text-white border border-white/5 hover:border-white/20 hover:bg-white/10'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Input Numérico Personalizado com R$ */}
          <div className="relative pt-1">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 font-bold text-sm">
              R$
            </span>
            <input 
              type="number"
              step="1"
              min="0"
              value={config.pedido_minimo === '' ? '' : config.pedido_minimo}
              onChange={(e) => {
                const val = e.target.value === '' ? '' : Math.max(0, parseFloat(e.target.value) || 0);
                setConfig(prev => ({ ...prev, pedido_minimo: val }));
              }}
              placeholder="0,00"
              className="w-full bg-eerie-black border border-white/10 rounded-xl pl-12 pr-4 py-3.5 text-white font-bold text-base focus:border-cyan-neon focus:ring-1 focus:ring-cyan-neon outline-none transition-all"
            />
          </div>
        </div>

        {/* Bloco 2: Dias de Funcionamento */}
        <div className="bg-surface-dark border border-white/5 rounded-2xl p-5 md:p-7 space-y-4">
          <div>
            <h3 className="text-sm md:text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <CalendarDays size={18} className="text-cyan-neon" />
              Dias de Funcionamento
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Selecione os dias em que a loja aceita pedidos imediatos.
            </p>
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 md:gap-3">
            {diasSemana.map(dia => {
              const isActive = config.dias_funcionamento.includes(dia.id);
              return (
                <button
                  key={dia.id}
                  type="button"
                  onClick={() => handleDayToggle(dia.id)}
                  className={`h-12 md:h-14 rounded-xl flex items-center justify-center text-xs md:text-sm font-bold uppercase transition-all duration-200 cursor-pointer ${
                    isActive 
                      ? 'bg-cyan-neon text-eerie-black shadow-[0_0_15px_rgba(0,229,255,0.3)] font-black' 
                      : 'bg-white/5 text-zinc-500 border border-white/10 hover:bg-white/10 hover:text-zinc-300'
                  }`}
                >
                  {dia.nome}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bloco 3: Horários de Atendimento */}
        <div className="bg-surface-dark border border-white/5 rounded-2xl p-5 md:p-7 space-y-4">
          <div>
            <h3 className="text-sm md:text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Clock size={18} className="text-cyan-neon" />
              Horário de Atendimento
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Defina o período em que a loja está aberta para entregas rápidas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Abre às</label>
              <input 
                type="time" 
                value={formatTimeForInput(config.horario_abertura)}
                onChange={(e) => handleTimeChange(e, 'horario_abertura')}
                className="w-full bg-eerie-black border border-white/10 rounded-xl p-3.5 text-white font-medium focus:border-cyan-neon focus:ring-1 focus:ring-cyan-neon outline-none [color-scheme:dark]"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Fecha às</label>
              <input 
                type="time" 
                value={formatTimeForInput(config.horario_fechamento)}
                onChange={(e) => handleTimeChange(e, 'horario_fechamento')}
                className="w-full bg-eerie-black border border-white/10 rounded-xl p-3.5 text-white font-medium focus:border-cyan-neon focus:ring-1 focus:ring-cyan-neon outline-none [color-scheme:dark]"
              />
            </div>
          </div>
        </div>

        {/* Bloco 4: Chave Pix da Loja */}
        <div className="bg-surface-dark border border-white/5 rounded-2xl p-5 md:p-7 space-y-4">
          <div>
            <h3 className="text-sm md:text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <CreditCard size={18} className="text-cyan-neon" />
              Chave Pix da Loja
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Essa chave Pix será incluída nas instruções do WhatsApp quando o cliente escolher pagamento por Pix.
            </p>
          </div>

          <div>
            <input 
              type="text" 
              value={config.chave_pix}
              onChange={(e) => setConfig(prev => ({ ...prev, chave_pix: e.target.value }))}
              placeholder="Ex: 21984338537, CNPJ ou E-mail"
              className="w-full bg-eerie-black border border-white/10 rounded-xl p-3.5 text-white font-medium focus:border-cyan-neon focus:ring-1 focus:ring-cyan-neon outline-none"
            />
          </div>
        </div>

        {/* Bloco 5: Aviso Promocional no Topo */}
        <div className="bg-surface-dark border border-white/5 rounded-2xl p-5 md:p-7 space-y-4">
          <div>
            <h3 className="text-sm md:text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Megaphone size={18} className="text-cyan-neon" />
              Aviso Promocional no Topo
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Texto que aparece em destaque na barra superior para os clientes da loja.
            </p>
          </div>

          <div>
            <input 
              type="text" 
              value={config.texto_banner}
              onChange={(e) => setConfig(prev => ({ ...prev, texto_banner: e.target.value }))}
              placeholder="Ex: Ganhe 10% OFF na sua primeira compra!"
              className="w-full bg-eerie-black border border-white/10 rounded-xl p-3.5 text-white font-medium focus:border-cyan-neon focus:ring-1 focus:ring-cyan-neon outline-none"
            />
          </div>
        </div>

        {/* Bloco 6: Rastreamento & Tráfego Pago (Meta Pixel / Google Analytics) */}
        <div className="bg-surface-dark border border-white/5 rounded-2xl p-5 md:p-7 space-y-4">
          <div>
            <h3 className="text-sm md:text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Activity size={18} className="text-purple-electric" />
              Meta Pixel & Google Analytics (GA4)
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Opcional: cole os IDs das suas contas de anúncios para medir visualização de produto, adição ao carrinho e compras concluídas.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">Meta Pixel ID (Facebook/Instagram)</label>
              <input
                type="text"
                value={config.meta_pixel_id}
                onChange={(e) => setConfig(prev => ({ ...prev, meta_pixel_id: e.target.value }))}
                placeholder="Ex: 123456789012345"
                className="w-full bg-eerie-black border border-white/10 rounded-xl p-3.5 text-white font-medium focus:border-purple-electric focus:ring-1 focus:ring-purple-electric outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">Google Analytics 4 ID</label>
              <input
                type="text"
                value={config.google_analytics_id}
                onChange={(e) => setConfig(prev => ({ ...prev, google_analytics_id: e.target.value.toUpperCase() }))}
                placeholder="Ex: G-XXXXXXXXXX"
                className="w-full bg-eerie-black border border-white/10 rounded-xl p-3.5 text-white font-medium focus:border-purple-electric focus:ring-1 focus:ring-purple-electric outline-none uppercase"
              />
            </div>
          </div>
        </div>

        {/* Informação sobre Pedidos Fora do Horário */}
        <div className="bg-purple-electric/10 border border-purple-electric/20 rounded-2xl p-4 md:p-5 flex gap-3.5 items-start">
          <AlertCircle className="text-purple-electric shrink-0 mt-0.5" size={20} />
          <p className="text-xs md:text-sm text-zinc-300 leading-relaxed">
            Pedidos realizados fora do horário de atendimento ou em dias desmarcados serão categorizados automaticamente como <b>"AGENDADOS"</b>. O cliente será informado na finalização que o envio será realizado assim que a loja abrir.
          </p>
        </div>

        {/* Botão de Salvar */}
        <div className="pt-2">
          <button 
            type="submit"
            disabled={saving}
            className="w-full bg-cyan-neon hover:bg-[#00c9e0] text-eerie-black font-display font-black text-sm uppercase tracking-wider py-4 px-8 rounded-xl flex items-center justify-center gap-2 transition-all duration-300 active:scale-[0.99] disabled:opacity-50 disabled:scale-100 shadow-[0_0_20px_rgba(0,229,255,0.25)] cursor-pointer"
          >
            {saving ? (
              <div className="w-5 h-5 border-2 border-eerie-black border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <Save size={18} />
            )}
            {saving ? 'Salvando Configurações...' : 'Salvar Configurações'}
          </button>
        </div>

      </form>

      {/* Toast Notification Animado Inferior */}
      <div 
        className={`fixed bottom-10 left-1/2 transform -translate-x-1/2 flex items-center gap-3 px-6 py-4 rounded-full shadow-[0_10px_40px_rgba(0,0,0,0.5)] transition-all duration-500 z-50 ${
          message 
            ? 'translate-y-0 opacity-100 scale-100' 
            : 'translate-y-10 opacity-0 scale-95 pointer-events-none'
        } ${message.includes('Erro') ? 'bg-red-500 text-white font-bold' : 'bg-cyan-neon text-eerie-black font-bold'}`}
      >
        {message.includes('Erro') ? <AlertCircle size={22} /> : <CheckCircle size={22} />}
        <span className="text-xs md:text-sm">{message}</span>
      </div>

    </div>
  );
};

export default Schedule;
