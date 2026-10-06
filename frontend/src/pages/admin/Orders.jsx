import { useState, useEffect, useRef } from 'react';
import supabase from '../../supabaseClient';

const Orders = () => {
  const [pedidos, setPedidos] = useState([]);
  const [motoboys, setMotoboys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('pendentes'); // 'pendentes', 'concluidos_hoje', 'historico', 'custom'
  const [customDate, setCustomDate] = useState('');

  // Auto-refresh e Som
  const previousOrdersRef = useRef([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notificationStatus, setNotificationStatus] = useState('default');
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  // Custom Calendar States
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  // States for printing and Modal
  const [printOrder, setPrintOrder] = useState(null);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [orderItems, setOrderItems] = useState([]);
  const [loadingItems, setLoadingItems] = useState(false);

  useEffect(() => {
    fetchOrdersAndMotoboys();
  }, [activeFilter, customDate]);

  // FASE 2: Solicitar permissão para Notificações do Windows/Mac
  useEffect(() => {
    if ('Notification' in window) {
      setNotificationStatus(Notification.permission);
      if (Notification.permission === 'default') {
        Notification.requestPermission().then(permission => {
          setNotificationStatus(permission);
        });
      }
    }
  }, []);

  // Escuta o evento de instalação do PWA para exibir nosso botão customizado
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault(); // Impede o navegador de mostrar a barrinha padrão
      setDeferredPrompt(e); // Salva o evento para usarmos no nosso botão
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallApp = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt(); // Mostra o popup nativo do Chrome pedindo para instalar
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      console.log('PWA instalado!');
    }
    setDeferredPrompt(null); // Limpa o evento, não dá pra usar de novo
  };

  // Sistema de Auto-Refresh (Polling a cada 15 segundos)
  useEffect(() => {
    if (activeFilter !== 'pendentes') return; // Só atualiza sozinho se estiver na tela de pendentes

    const interval = setInterval(() => {
      fetchOrdersAndMotoboys(true); // true = isSilent (não mostra a tela de carregamento)
    }, 15000);
    
    return () => clearInterval(interval);
  }, [activeFilter, customDate]);

  const playNotificationSound = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      // Frequência de "Ding" de sistema de caixa
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); // Nota A5
      oscillator.frequency.exponentialRampToValueAtTime(1760, audioCtx.currentTime + 0.1); // Sobe para A6
      
      gainNode.gain.setValueAtTime(1, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5); // Fade out suave

      oscillator.start(audioCtx.currentTime);
      oscillator.stop(audioCtx.currentTime + 0.5);
    } catch (error) {
      console.warn('Áudio não suportado ou bloqueado pelo navegador', error);
    }
  };

  const fetchOrdersAndMotoboys = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    
    let query = supabase
      .from('pedidos')
      .select('*, motoboys(nome, telefone)')
      .order('created_at', { ascending: false });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startOfDayISO = today.toISOString();

    if (activeFilter === 'pendentes') {
      // Pedidos de hoje OU pendentes/em rota antigos (Limpeza da fila)
      query = query.or(`created_at.gte.${startOfDayISO},status.in.(RECEBIDO,PREPARANDO,SAIU_ENTREGA)`);
    } else if (activeFilter === 'concluidos_hoje') {
      // Apenas concluídos de hoje
      query = query.gte('created_at', startOfDayISO).in('status', ['ENTREGUE', 'CANCELADO']);
    } else if (activeFilter === 'custom' && customDate) {
      // Data Específica do Calendário
      const startOfCustomDay = new Date(customDate + 'T00:00:00');
      const endOfCustomDay = new Date(customDate + 'T23:59:59.999');
      query = query.gte('created_at', startOfCustomDay.toISOString()).lte('created_at', endOfCustomDay.toISOString());
    } else if (activeFilter === 'historico') {
      // Todos os tempos (com limite seguro)
      query = query.limit(300);
    }

    // Fetch orders with motoboy info
    const { data: pedidosData } = await query;

    // Fetch active motoboys
    const { data: motoboysData } = await supabase
      .from('motoboys')
      .select('*')
      .eq('ativo', true)
      .order('nome', { ascending: true });

    if (pedidosData) {
      // Se for uma busca silenciosa de atualização, verificamos se tem pedido novo
      if (isSilent && activeFilter === 'pendentes') {
        const previousIds = previousOrdersRef.current.map(p => p.id);
        const newOrders = pedidosData.filter(p => !previousIds.includes(p.id) && p.status === 'RECEBIDO');
        
        if (newOrders.length > 0) {
          playNotificationSound();
          
          // FASE 2: Disparo do Balão Nativo do Sistema
          if ('Notification' in window && Notification.permission === 'granted') {
            const num = newOrders.length;
            const title = num === 1 ? `🚨 Novo Pedido: ${newOrders[0].cliente_nome || 'Cliente'}` : `🚨 ${num} Novos Pedidos!`;
            const body = num === 1 
              ? `Bairro: ${newOrders[0].bairro || 'Não informado'}\nValor: R$ ${Number(newOrders[0].total).toFixed(2).replace('.', ',')}` 
              : 'Acesse o painel para organizar os despachos.';
            
            new Notification(title, {
              body,
              icon: '/vite.svg',
              vibrate: [200, 100, 200]
            });
          }
        }
      }
      
      previousOrdersRef.current = pedidosData;
      setPedidos(pedidosData);
    }
    
    if (motoboysData) setMotoboys(motoboysData);
    
    if (!isSilent) setLoading(false);
  };

  const formatDateTime = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const today = new Date();
    const isToday = date.getDate() === today.getDate() && date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear();
    const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    
    if (isToday) return `Hoje às ${time}`;
    
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday = date.getDate() === yesterday.getDate() && date.getMonth() === yesterday.getMonth() && date.getFullYear() === yesterday.getFullYear();
    
    if (isYesterday) return `Ontem às ${time}`;
    
    return `${date.toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'})} às ${time}`;
  };

  // Calendar Helpers
  const daysInMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0).getDate();
  const firstDayOfMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1).getDay();

  const handlePrevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
  const handleNextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));

  const handleSelectDate = (day) => {
    const selectedDate = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    const isoDate = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`;
    setCustomDate(isoDate);
    setActiveFilter('custom');
    setIsCalendarOpen(false);
  };

  const handleStatusChange = async (pedidoId, newStatus) => {
    await supabase.from('pedidos').update({ status: newStatus }).eq('id', pedidoId);
    fetchOrdersAndMotoboys();
  };

  const handleDeleteOrder = async (pedidoId) => {
    if (!window.confirm('Tem certeza que deseja excluir permanentemente este pedido e seus itens do banco de dados?')) return;
    
    // Deleta os itens primeiro por causa da chave estrangeira
    await supabase.from('itens_pedido').delete().eq('pedido_id', pedidoId);
    // Deleta o pedido
    await supabase.from('pedidos').delete().eq('id', pedidoId);
    
    fetchOrdersAndMotoboys();
  };

  const handleMotoboyChange = async (pedidoId, motoboyId) => {
    const payload = { motoboy_id: motoboyId || null };
    if (motoboyId) {
      payload.status = 'SAIU_ENTREGA'; // Automatic progression
    }
    await supabase.from('pedidos').update(payload).eq('id', pedidoId);
    fetchOrdersAndMotoboys();
  };

  const handleOpenDetails = async (pedido, e) => {
    // Evitar abrir modal se clicar em um select ou botão de ação rápida
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'BUTTON' || e.target.closest('button')) return;
    
    setSelectedOrder(pedido);
    setDetailsModalOpen(true);
    setLoadingItems(true);
    
    const { data: itemsData } = await supabase
      .from('itens_pedido')
      .select('*, produtos(nome, valor, valor_promocional)')
      .eq('pedido_id', pedido.id);
      
    setOrderItems(itemsData || []);
    setLoadingItems(false);
  };

  const openPrintModal = async (pedido) => {
    if (pedido.itens) {
      setPrintOrder(pedido);
      setTimeout(() => window.print(), 500);
      return;
    }

    const { data: itemsData } = await supabase
      .from('itens_pedido')
      .select('*, produtos(nome, valor, valor_promocional)')
      .eq('pedido_id', pedido.id);
      
    setPrintOrder({ ...pedido, itens: itemsData || [] });
    
    setTimeout(() => {
      window.print();
    }, 500);
  };

  const getStatusBadge = (status) => {
    switch(status) {
      case 'RECEBIDO': return <span className="bg-blue-500/10 text-blue-500 px-2 py-1 rounded-md text-[10px] font-bold">RECEBIDO</span>;
      case 'PREPARANDO': return <span className="bg-yellow-500/10 text-yellow-500 px-2 py-1 rounded-md text-[10px] font-bold">PREPARANDO</span>;
      case 'SAIU_ENTREGA': return <span className="bg-purple-500/10 text-purple-500 px-2 py-1 rounded-md text-[10px] font-bold">SAIU ENTREGA</span>;
      case 'ENTREGUE': return <span className="bg-green-500/10 text-green-500 px-2 py-1 rounded-md text-[10px] font-bold">ENTREGUE</span>;
      default: return <span className="bg-neutral-500/10 text-neutral-500 px-2 py-1 rounded-md text-[10px] font-bold">{status}</span>;
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      
      {/* Hide standard UI when printing */}
      <div className="print:hidden space-y-6">
        <div className="flex flex-col gap-6 mb-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl md:text-4xl font-black text-white uppercase tracking-tight font-display mb-2">Pedidos Recentes</h2>
              <p className="text-neutral-400">Gerencie o fluxo de entrega e despache com os motoboys.</p>
            </div>
            
            <div className="flex flex-col items-end gap-2">
              <div className="flex gap-2">
                {deferredPrompt && (
                  <button 
                    onClick={handleInstallApp}
                    className="flex-shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors border border-green-500/50 text-green-400 bg-green-500/10 hover:bg-green-500/20 shadow-[0_0_15px_rgba(34,197,94,0.3)] animate-pulse"
                    title="Instalar Painel como Aplicativo"
                  >
                    📲 Instalar App
                  </button>
                )}
                
                <button 
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  className={`flex-shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-colors border w-fit ${soundEnabled ? 'border-cyan-neon/30 text-cyan-neon bg-cyan-neon/10' : 'border-white/10 text-neutral-500 hover:text-white'}`}
                  title="Ativar/Desativar alerta sonoro de novos pedidos"
                >
                  {soundEnabled ? '🔊 Som Ativado' : '🔇 Som Mudo'}
                </button>
              </div>
              
              {notificationStatus === 'denied' && (
                <span className="text-[10px] text-red-400 font-bold bg-red-500/10 border border-red-500/20 px-2 py-1 rounded-md">
                  ⚠️ Balões bloqueados (Ative no cadeado 🔒)
                </span>
              )}
            </div>
          </div>
          
          {/* Quick Filters e Calendário */}
          <div className="w-full overflow-x-auto pb-3 scrollbar-hide">
            <div className="flex items-center gap-2 w-max">
              <button 
                onClick={() => { setActiveFilter('pendentes'); setCustomDate(''); }}
                className={`whitespace-nowrap px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-300 ${activeFilter === 'pendentes' ? 'bg-cyan-neon text-eerie-black shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'bg-surface-dark text-neutral-400 hover:text-white border border-white/10 hover:border-white/20'}`}
              >
                🔴 Pendentes / Rota
              </button>
              <button 
                onClick={() => { setActiveFilter('concluidos_hoje'); setCustomDate(''); }}
                className={`whitespace-nowrap px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-300 ${activeFilter === 'concluidos_hoje' ? 'bg-green-500 text-eerie-black shadow-[0_0_15px_rgba(34,197,94,0.3)]' : 'bg-surface-dark text-neutral-400 hover:text-white border border-white/10 hover:border-white/20'}`}
              >
                ✅ Concluídos (Hoje)
              </button>
              <button 
                onClick={() => { setActiveFilter('historico'); setCustomDate(''); }}
                className={`whitespace-nowrap px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-300 ${activeFilter === 'historico' ? 'bg-purple-electric text-white shadow-[0_0_15px_rgba(157,78,221,0.3)]' : 'bg-surface-dark text-neutral-400 hover:text-white border border-white/10 hover:border-white/20'}`}
              >
                📚 Histórico Geral
              </button>
              
              {/* Botão do Calendário Premium */}
              <button 
                onClick={() => setIsCalendarOpen(true)}
                className={`whitespace-nowrap flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold tracking-wider transition-all duration-300 outline-none cursor-pointer uppercase ${activeFilter === 'custom' ? 'bg-surface-dark border border-cyan-neon text-cyan-neon shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'bg-surface-dark text-neutral-400 hover:text-white border border-white/10 hover:border-white/20'}`}
                title="Filtrar por data específica"
              >
                📅 {activeFilter === 'custom' && customDate ? new Date(customDate + 'T12:00:00').toLocaleDateString('pt-BR') : 'Por Data'}
              </button>
            </div>
          </div>
        </div>

        {/* Modal do Calendário Premium */}
        {isCalendarOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setIsCalendarOpen(false)}></div>
            <div className="relative bg-eerie-black border border-white/10 rounded-2xl p-5 shadow-[0_20px_60px_rgba(0,0,0,0.9)] w-full max-w-[320px] animate-in fade-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center mb-6">
                <button onClick={handlePrevMonth} className="text-neutral-400 hover:text-cyan-neon p-2 bg-white/5 rounded-lg transition-colors">◀</button>
                <span className="text-base font-bold text-white uppercase tracking-widest">
                  {currentMonth.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('. de', '')}
                </span>
                <button onClick={handleNextMonth} className="text-neutral-400 hover:text-cyan-neon p-2 bg-white/5 rounded-lg transition-colors">▶</button>
              </div>
              
              <div className="grid grid-cols-7 gap-1 text-center mb-3">
                {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, index) => (
                  <div key={index} className="text-[11px] font-bold text-neutral-500 uppercase">{d}</div>
                ))}
              </div>
              
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstDayOfMonth }).map((_, i) => <div key={`empty-${i}`} />)}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const isSelected = activeFilter === 'custom' && customDate === `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const isToday = new Date().getDate() === day && new Date().getMonth() === currentMonth.getMonth() && new Date().getFullYear() === currentMonth.getFullYear();
                  
                  return (
                    <button
                      key={day}
                      onClick={() => handleSelectDate(day)}
                      className={`w-9 h-9 mx-auto flex items-center justify-center rounded-full text-sm font-bold transition-all hover:scale-110 active:scale-95 ${
                        isSelected 
                          ? 'bg-cyan-neon text-eerie-black shadow-[0_0_15px_rgba(0,229,255,0.5)]' 
                          : isToday 
                            ? 'text-cyan-neon border border-cyan-neon/40 hover:bg-cyan-neon/10' 
                            : 'text-neutral-300 hover:bg-white/10'
                      }`}
                    >
                      {day}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-neutral-500">Carregando pedidos...</div>
          ) : pedidos.length === 0 ? (
            <div className="p-8 text-center text-neutral-500">Nenhum pedido recebido ainda.</div>
          ) : (
            <div className="flex-1">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-white/5 border-b border-white/5 text-neutral-400 text-xs md:text-sm uppercase tracking-widest">
                    <th className="p-4 font-medium">Cod</th>
                    <th className="p-4 font-medium">Cliente</th>
                    <th className="p-4 font-medium">Bairro</th>
                    <th className="p-4 font-medium">Total / Pgto</th>
                    <th className="p-4 font-medium">Status</th>
                    <th className="p-4 font-medium">Motoboy</th>
                    <th className="p-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {pedidos.map((pedido) => (
                    <tr key={pedido.id} onClick={(e) => handleOpenDetails(pedido, e)} className="hover:bg-white/5 transition-colors cursor-pointer border-b border-white/5">
                      <td className="p-4 font-bold text-white text-sm md:text-base">#{String(pedido.codigo_pedido).padStart(4, '0')}</td>
                      <td className="p-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-white text-sm md:text-base">{pedido.cliente_nome}</span>
                            {pedido.is_agendado && (
                              <span className="bg-purple-electric/20 text-purple-electric border border-purple-electric/30 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">Agendado</span>
                            )}
                          </div>
                          <span className="text-[10px] md:text-xs text-neutral-400 font-medium mt-0.5">{formatDateTime(pedido.created_at)}</span>
                          <span className="text-xs md:text-sm text-neutral-500 mt-1">{pedido.cliente_telefone}</span>
                        </div>
                      </td>
                      <td className="p-4 text-sm md:text-base text-neutral-300">{pedido.bairro}</td>
                      <td className="p-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-cyan-neon text-sm md:text-base">R$ {Number(pedido.total).toFixed(2).replace('.', ',')}</span>
                          <span className="text-[10px] md:text-xs text-neutral-500 font-bold uppercase">{pedido.metodo_pagamento}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <select 
                          value={pedido.status}
                          onChange={(e) => handleStatusChange(pedido.id, e.target.value)}
                          className="bg-surface-dark text-xs md:text-sm font-bold uppercase text-white border border-white/10 rounded-lg px-2 py-2 md:py-1 focus:outline-none focus:border-cyan-neon min-w-[120px] transition-all duration-300 hover:border-white/30 cursor-pointer"
                        >
                          <option value="RECEBIDO">RECEBIDO</option>
                          <option value="PREPARANDO">PREPARANDO</option>
                          <option value="SAIU_ENTREGA">SAIU P/ ENTREGA</option>
                          <option value="ENTREGUE">ENTREGUE</option>
                          <option value="CANCELADO">CANCELADO</option>
                        </select>
                      </td>
                      <td className="p-4">
                        <select 
                          value={pedido.motoboy_id || ''}
                          onChange={(e) => handleMotoboyChange(pedido.id, e.target.value)}
                          className="bg-surface-dark text-xs md:text-sm font-bold text-white border border-white/10 rounded-lg px-2 py-2 md:py-1 focus:outline-none focus:border-cyan-neon w-32 md:w-40 transition-all duration-300 hover:border-white/30 cursor-pointer"
                        >
                          <option value="">Nenhum...</option>
                          {motoboys.map(mb => (
                            <option key={mb.id} value={mb.id}>{mb.nome}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-4 text-right flex justify-end gap-2">
                        <button 
                          onClick={() => openPrintModal(pedido)}
                          className="text-cyan-neon hover:text-cyan-400 transition-all duration-300 active:scale-95 text-xs md:text-sm font-bold uppercase border border-cyan-neon/30 px-3 py-2 md:py-1.5 rounded-lg hover:bg-cyan-neon/10 flex items-center justify-center gap-1"
                        >
                          🖨️ <span className="hidden md:inline">Imprimir</span>
                        </button>
                        <button 
                          onClick={() => handleDeleteOrder(pedido.id)}
                          className="text-red-500 hover:text-red-400 transition-all duration-300 active:scale-95 text-xs md:text-sm font-bold uppercase border border-red-500/30 px-3 py-2 md:py-1.5 rounded-lg hover:bg-red-500/10 flex items-center justify-center"
                          title="Excluir Permanentemente"
                        >
                          🗑️
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden flex flex-col divide-y divide-white/5">
              {pedidos.map((pedido) => (
                <div key={`mob-${pedido.id}`} onClick={(e) => handleOpenDetails(pedido, e)} className="p-4 flex flex-col gap-3 cursor-pointer hover:bg-white/5 transition-colors">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-white text-lg">#{String(pedido.codigo_pedido).padStart(4, '0')}</span>
                    {getStatusBadge(pedido.status)}
                  </div>
                  
                  <div className="flex flex-col">
                    <span className="font-bold text-white flex items-center gap-2">
                      {pedido.cliente_nome}
                      {pedido.is_agendado && (
                        <span className="bg-purple-electric/20 text-purple-electric border border-purple-electric/30 text-[9px] font-bold px-2 py-0.5 rounded uppercase">Agendado</span>
                      )}
                    </span>
                    <span className="text-[10px] text-neutral-400 font-medium mb-1">{formatDateTime(pedido.created_at)}</span>
                    <span className="text-sm text-neutral-500">{pedido.cliente_telefone} • {pedido.bairro}</span>
                  </div>

                  <div className="flex justify-between items-center bg-white/5 p-3 rounded-lg mt-1">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-neutral-400 uppercase">Total ({pedido.metodo_pagamento})</span>
                      <span className="font-bold text-cyan-neon">R$ {Number(pedido.total).toFixed(2).replace('.', ',')}</span>
                    </div>
                    
                    <div className="flex flex-col gap-2 w-1/2">
                      <select 
                        value={pedido.status}
                        onChange={(e) => handleStatusChange(pedido.id, e.target.value)}
                        className="bg-surface-dark text-xs font-bold uppercase text-white border border-white/10 rounded-lg px-2 py-1.5 focus:outline-none focus:border-cyan-neon w-full transition-all duration-300 active:scale-[0.98]"
                      >
                        <option value="RECEBIDO">RECEBIDO</option>
                        <option value="PREPARANDO">PREPARANDO</option>
                        <option value="SAIU_ENTREGA">SAIU P/ ENTREGA</option>
                        <option value="ENTREGUE">ENTREGUE</option>
                        <option value="CANCELADO">CANCELADO</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col mt-2 gap-1">
                    <label className="text-[10px] text-neutral-400 uppercase">Motoboy</label>
                    <select 
                      value={pedido.motoboy_id || ''}
                      onChange={(e) => handleMotoboyChange(pedido.id, e.target.value)}
                      className="bg-surface-dark text-xs font-bold text-white border border-white/10 rounded-lg px-2 py-2 focus:outline-none focus:border-cyan-neon w-full transition-all duration-300 active:scale-[0.98]"
                    >
                      <option value="">Nenhum...</option>
                      {motoboys.map(mb => (
                        <option key={mb.id} value={mb.id}>{mb.nome}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-end gap-2 mt-2 border-t border-white/5 pt-3">
                    <button 
                      onClick={() => openPrintModal(pedido)}
                      className="text-cyan-neon hover:text-cyan-400 transition-all duration-300 active:scale-95 text-xs font-bold uppercase border border-cyan-neon/30 px-3 py-1.5 rounded-lg flex-1 text-center"
                    >
                      🖨️ Imprimir
                    </button>
                    <button 
                      onClick={() => handleDeleteOrder(pedido.id)}
                      className="text-red-500 hover:text-red-400 transition-all duration-300 active:scale-95 text-xs font-bold uppercase border border-red-500/30 px-3 py-1.5 rounded-lg"
                      title="Excluir"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          )}
        </div>
      </div>

      {/* MODAL DE DETALHES DO PEDIDO (ESPELHO TÉRMICO) */}
      {detailsModalOpen && selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setDetailsModalOpen(false)}>
          <div className="bg-surface-dark border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col md:flex-row shadow-[0_0_50px_rgba(0,0,0,0.5)]" onClick={(e) => e.stopPropagation()}>
            
            {/* Esquerda: Espelho da Comanda (Scrollable) */}
            <div className="md:w-1/2 bg-[#e0e0e0] p-4 md:p-6 overflow-y-auto max-h-[50vh] md:max-h-[90vh] custom-scrollbar">
               <div className="bg-white p-4 font-mono text-[13px] leading-tight text-black shadow-md mx-auto max-w-[80mm] min-h-full">
                 <div className="text-center mb-4 border-b border-dashed border-black pb-4">
                    <h1 className="font-bold text-[16px] mb-1">VAIPER SHOP RIO</h1>
                    <p>Rio de Janeiro - RJ</p>
                  </div>

                  <div className="mb-4">
                    <h2 className="font-bold text-[14px]">PEDIDO #{String(selectedOrder.codigo_pedido).padStart(4, '0')}</h2>
                    <p>Data: {new Date(selectedOrder.created_at).toLocaleString('pt-BR')}</p>
                  </div>

                  <div className="mb-4 border-b border-dashed border-black pb-4">
                    <p className="font-bold mb-1">DADOS DO CLIENTE:</p>
                    <p>Nome: {selectedOrder.cliente_nome}</p>
                    <p>Tel: {selectedOrder.cliente_telefone}</p>
                    <p className="mt-1">Endereço: {selectedOrder.endereco_completo}</p>
                    <p>Bairro: {selectedOrder.bairro}</p>
                  </div>
                  
                  {/* ITENS */}
                  <div className="mb-4 border-b border-dashed border-black pb-4">
                    <p className="font-bold mb-2">ITENS DO PEDIDO:</p>
                    {loadingItems ? (
                      <p className="text-center py-4">Carregando itens...</p>
                    ) : (
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-black">
                            <th className="pb-1 w-8">Qtd</th>
                            <th className="pb-1">Item</th>
                            <th className="pb-1 text-right">R$</th>
                          </tr>
                        </thead>
                        <tbody className="align-top">
                          {orderItems.map((item, i) => (
                            <tr key={i} className="border-b border-dotted border-gray-300">
                              <td className="py-2">{item.quantidade}x</td>
                              <td className="py-2 pr-1">
                                <span className="font-bold">{item.produtos?.nome}</span>
                                {item.sabor && <div className="mt-1 text-[11px] font-bold text-gray-700 bg-gray-100 px-1 py-0.5 inline-block rounded">Sabor: {item.sabor}</div>}
                              </td>
                              <td className="py-2 text-right">{(item.preco_unitario * item.quantidade).toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* VALORES */}
                  <div className="mb-6 space-y-1">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span>R$ {Number(selectedOrder.subtotal).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Taxa Entrega:</span>
                      <span>R$ {Number(selectedOrder.taxa_entrega).toFixed(2)}</span>
                    </div>
                    {Number(selectedOrder.desconto) > 0 && (
                      <div className="flex justify-between text-red-600">
                        <span>Desconto:</span>
                        <span>- R$ {Number(selectedOrder.desconto).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-[15px] mt-2 pt-2 border-t border-black">
                      <span>TOTAL:</span>
                      <span>R$ {Number(selectedOrder.total).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between mt-2 pt-2">
                      <span>Forma de Pgto:</span>
                      <span className="font-bold uppercase">{selectedOrder.metodo_pagamento}</span>
                    </div>
                    {selectedOrder.troco_para && Number(selectedOrder.troco_para) > Number(selectedOrder.total) && (
                      <div className="flex justify-between mt-1 text-red-600 font-bold">
                        <span>LAVAR TROCO PARA:</span>
                        <span>R$ {Number(selectedOrder.troco_para).toFixed(2)}</span>
                      </div>
                    )}
                  </div>
               </div>
            </div>

            {/* Direita: Ações do Pedido */}
            <div className="md:w-1/2 p-6 flex flex-col bg-eerie-black overflow-y-auto max-h-[40vh] md:max-h-[90vh]">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold font-display text-white uppercase tracking-wider">Ações do Pedido</h3>
                <button onClick={() => setDetailsModalOpen(false)} className="text-neutral-500 hover:text-white text-3xl leading-none">&times;</button>
              </div>

              <div className="space-y-5 flex-1">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-neutral-400 uppercase font-bold tracking-widest">Status Atual</label>
                  <select 
                    value={selectedOrder.status}
                    onChange={(e) => {
                      const newStatus = e.target.value;
                      setSelectedOrder({...selectedOrder, status: newStatus});
                      handleStatusChange(selectedOrder.id, newStatus);
                    }}
                    className="bg-surface-dark text-sm font-bold uppercase text-white border border-white/10 rounded-xl p-3 focus:outline-none focus:border-cyan-neon w-full transition-all cursor-pointer hover:border-white/30"
                  >
                    <option value="RECEBIDO">RECEBIDO</option>
                    <option value="PREPARANDO">PREPARANDO</option>
                    <option value="SAIU_ENTREGA">SAIU P/ ENTREGA</option>
                    <option value="ENTREGUE">ENTREGUE</option>
                    <option value="CANCELADO">CANCELADO</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-neutral-400 uppercase font-bold tracking-widest">Motoboy Responsável</label>
                  <select 
                    value={selectedOrder.motoboy_id || ''}
                    onChange={(e) => {
                      const newBoy = e.target.value;
                      setSelectedOrder({...selectedOrder, motoboy_id: newBoy});
                      handleMotoboyChange(selectedOrder.id, newBoy);
                    }}
                    className="bg-surface-dark text-sm font-bold text-white border border-white/10 rounded-xl p-3 focus:outline-none focus:border-cyan-neon w-full transition-all cursor-pointer hover:border-white/30"
                  >
                    <option value="">Nenhum Motoboy Atribuído...</option>
                    {motoboys.map(mb => (
                      <option key={mb.id} value={mb.id}>{mb.nome}</option>
                    ))}
                  </select>
                </div>

                <div className="pt-6 grid grid-cols-1 gap-3">
                  <a 
                    href={`https://wa.me/55${selectedOrder.cliente_telefone.replace(/\D/g, '')}?text=Olá ${selectedOrder.cliente_nome.split(' ')[0]}, aqui é da Vaiper Shop Rio! Sobre o seu pedido #${String(selectedOrder.codigo_pedido).padStart(4, '0')}: `}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-[#25D366] text-white font-bold uppercase tracking-wider py-4 rounded-xl flex justify-center items-center gap-2 hover:bg-[#20bd5a] transition-all active:scale-[0.98] shadow-[0_0_15px_rgba(37,211,102,0.2)]"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.347-.272.297-1.04 1.016-1.04 2.479 0 1.463 1.065 2.876 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                    Falar com Cliente
                  </a>

                  <button 
                    onClick={() => openPrintModal({...selectedOrder, itens: orderItems})}
                    className="bg-cyan-neon text-eerie-black font-bold uppercase tracking-wider py-4 rounded-xl flex justify-center items-center gap-2 hover:bg-cyan-400 transition-all active:scale-[0.98] shadow-[0_0_15px_rgba(0,229,255,0.2)]"
                  >
                    🖨️ Imprimir Comanda
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPROVANTE DE IMPRESSÃO - Visível Apenas em @media print */}
      {printOrder && (
        <div className="hidden print:block w-full text-black bg-white absolute top-0 left-0 p-4 font-mono text-[12px] leading-tight" style={{ width: '80mm', minHeight: '100vh' }}>
          
          <div className="text-center mb-4 border-b border-dashed border-black pb-4">
            <h1 className="font-bold text-[16px] mb-1">VAIPER SHOP RIO</h1>
            <p>Rua Exemplo, 123 - Centro, RJ</p>
            <p>CNPJ: 00.000.000/0001-00</p>
            <p>Tel: (21) 99999-9999</p>
          </div>

          <div className="mb-4">
            <h2 className="font-bold text-[14px]">PEDIDO #{String(printOrder.codigo_pedido).padStart(4, '0')}</h2>
            <p>Data: {new Date(printOrder.created_at).toLocaleString('pt-BR')}</p>
          </div>

          <div className="mb-4 border-b border-dashed border-black pb-4">
            <p className="font-bold mb-1">DADOS DO CLIENTE:</p>
            <p>Nome: {printOrder.cliente_nome}</p>
            <p>Tel: {printOrder.cliente_telefone}</p>
            <p className="mt-1">Endereço: {printOrder.endereco_completo}</p>
            <p>Bairro: {printOrder.bairro}</p>
          </div>

          <div className="mb-4 border-b border-dashed border-black pb-4">
            <p className="font-bold mb-2">ITENS DO PEDIDO:</p>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-black">
                  <th className="pb-1">Qtd</th>
                  <th className="pb-1">Item</th>
                  <th className="pb-1 text-right">R$</th>
                </tr>
              </thead>
              <tbody className="align-top">
                {printOrder.itens?.map((item, i) => (
                  <tr key={i} className="border-b border-dotted border-gray-300">
                    <td className="py-1">{item.quantidade}x</td>
                    <td className="py-1 pr-1">{item.produtos?.nome?.slice(0, 25) || 'Produto'}</td>
                    <td className="py-1 text-right">{(item.preco_unitario * item.quantidade).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mb-6 space-y-1">
            <div className="flex justify-between">
              <span>Subtotal:</span>
              <span>R$ {Number(printOrder.subtotal).toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span>Taxa Entrega:</span>
              <span>R$ {Number(printOrder.taxa_entrega).toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-[14px] mt-2 pt-2 border-t border-black">
              <span>TOTAL:</span>
              <span>R$ {Number(printOrder.total).toFixed(2)}</span>
            </div>
            <div className="flex justify-between mt-2 pt-2">
              <span>Forma de Pgto:</span>
              <span className="font-bold">{printOrder.metodo_pagamento}</span>
            </div>
          </div>

          <div className="text-center border-t border-dashed border-black pt-6 mt-8">
            <div className="w-48 border-t border-black mx-auto mb-2"></div>
            <p>Assinatura do Cliente</p>
            
            <p className="mt-6">OBRIGADO PELA PREFERÊNCIA!</p>
            <p>@vaipershop.rio</p>
          </div>

        </div>
      )}

      {/* Styles globais de impressão para esconder outras coisas e remover margens do browser */}
      <style dangerouslySetInnerHTML={{__html: `
        @media print {
          @page { margin: 0; size: 80mm 297mm; }
          body { background: white !important; -webkit-print-color-adjust: exact; }
          body * { visibility: hidden; }
          .print\\:block, .print\\:block * { visibility: visible; }
          .print\\:block { position: absolute; left: 0; top: 0; background: white !important; color: black !important; }
        }
      `}} />

    </div>
  );
};

export default Orders;
