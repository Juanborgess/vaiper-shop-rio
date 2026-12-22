import { useState, useEffect, useCallback } from 'react';
import api from '../../services/api';
import {
  Clock,
  CheckCircle2,
  History,
  Calendar,
  Volume2,
  VolumeX,
  Printer,
  Trash2,
  Download,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  X,
  MessageCircle,
} from 'lucide-react';

const STORE_RECEIPT_META = {
  vaiper: {
    name: 'VAIPER SHOP RIO',
    location: 'Leblon - Rio de Janeiro/RJ',
    address: 'Av. General San Martin, 1062 - Leblon',
    phone: '(21) 96708-5812',
    instagram: '@vaipershop.rio',
    waName: 'Vaiper Shop Rio',
  },
  stig: {
    name: 'STIG VAPE',
    location: 'Rio de Janeiro - RJ',
    address: 'Entrega Express RJ',
    phone: '(21) 96776-5666',
    instagram: '@stigvape',
    waName: 'Stig Vape',
  },
};

const STATUS_SELECT_TONE = {
  AGENDADO: 'border-amber-500/40 text-amber-300 bg-amber-500/10',
  RECEBIDO: 'border-cyan-neon/40 text-cyan-neon bg-cyan-neon/10',
  PREPARANDO: 'border-yellow-500/40 text-yellow-300 bg-yellow-500/10',
  SAIU_ENTREGA: 'border-purple-electric/40 text-purple-300 bg-purple-electric/10',
  ENTREGUE: 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10',
  CANCELADO: 'border-red-500/30 text-red-400 bg-red-500/10',
};

const getStoreMeta = (lojaCodigo) => STORE_RECEIPT_META[lojaCodigo === 'stig' ? 'stig' : 'vaiper'];

const formatVariacoesList = (item) => {
  const parts = [];
  if (item?.sabor) {
    parts.push(`Sabor: ${item.sabor}`);
  }
  const v = item?.variacoes;
  if (v && typeof v === 'object') {
    if (Array.isArray(v)) {
      v.forEach((entry) => {
        if (typeof entry === 'string') parts.push(entry);
        else if (entry && typeof entry === 'object') {
          if (entry.grupo_nome && Array.isArray(entry.opcoes) && entry.opcoes.length > 0) {
            const optsText = entry.opcoes
              .map((opt) => {
                if (typeof opt === 'string') return opt;
                const name = opt?.nome || opt?.valor || '';
                if (!name) return '';
                const qty = Number(opt?.quantidade || 1);
                return qty > 1 ? `${qty}x ${name}` : name;
              })
              .filter(Boolean)
              .join(', ');
            if (optsText) {
              parts.push(`${entry.grupo_nome}: ${optsText}`);
            }
            return;
          }
          const label = entry.grupo || entry.nome || entry.label;
          const val = entry.opcao || entry.valor || entry.value;
          if (label && val) parts.push(`${label}: ${val}`);
        }
      });
    } else {
      Object.entries(v).forEach(([key, val]) => {
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          parts.push(`${key}: ${val}`);
        }
      });
    }
  } else if (typeof v === 'string' && v.trim()) {
    parts.push(v.trim());
  }
  return parts;
};

const ReceiptContent = ({ order, items, loadingItems, compactPrint = false }) => {
  const store = getStoreMeta(order.loja_codigo);
  const resolvedItems = items || order.itens || [];

  return (
    <>
      <div className="text-center mb-4 border-b border-dashed border-black pb-4">
        <h1 className="font-bold text-[16px] mb-1">{store.name}</h1>
        <p>{compactPrint ? store.address : store.location}</p>
        {compactPrint && <p>Tel: {store.phone}</p>}
      </div>

      <div className="mb-4">
        <h2 className="font-bold text-[14px]">
          PEDIDO #{String(order.codigo_pedido).padStart(4, '0')}
          {order.loja_codigo === 'stig' ? ' [STIG]' : ''}
          {order.is_agendado ? ' [AGENDADO]' : ''}
        </h2>
        <p>Data: {new Date(order.created_at).toLocaleString('pt-BR')}</p>
      </div>

      <div className="mb-4 border-b border-dashed border-black pb-4">
        <p className="font-bold mb-1">DADOS DO CLIENTE:</p>
        <p>Nome: {order.cliente_nome}</p>
        <p>Tel: {order.cliente_telefone}</p>
        <p className="mt-1">Endereço: {order.endereco_completo}</p>
        <p>Bairro: {order.bairro}</p>
      </div>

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
              {resolvedItems.map((item, i) => {
                const vars = formatVariacoesList(item);
                const itemName = item.produto_nome || item.produtos?.nome || 'Produto';
                return (
                  <tr key={i} className="border-b border-dotted border-gray-300">
                    <td className="py-1.5">{item.quantidade}x</td>
                    <td className="py-1.5 pr-1">
                      <span className="font-bold">{itemName}</span>
                      {vars.map((vText, idx) => (
                        <div key={idx} className="mt-0.5 text-[11px] font-bold text-gray-700 bg-gray-100 px-1 py-0.5 rounded">
                          {vText}
                        </div>
                      ))}
                      {item.observacao && (
                        <div className="mt-0.5 text-[11px] text-gray-700">Obs: {item.observacao}</div>
                      )}
                    </td>
                    <td className="py-1.5 text-right">{(Number(item.preco_unitario) * Number(item.quantidade)).toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="mb-6 space-y-1">
        <div className="flex justify-between">
          <span>Subtotal:</span>
          <span>R$ {Number(order.subtotal || 0).toFixed(2)}</span>
        </div>
        <div className="flex justify-between">
          <span>Taxa Entrega:</span>
          <span>R$ {Number(order.taxa_entrega || 0).toFixed(2)}</span>
        </div>
        {Number(order.desconto) > 0 && (
          <div className="flex justify-between text-red-600">
            <span>Desconto:</span>
            <span>- R$ {Number(order.desconto).toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-[15px] mt-2 pt-2 border-t border-black">
          <span>TOTAL:</span>
          <span>R$ {Number(order.total || 0).toFixed(2)}</span>
        </div>
        <div className="flex justify-between mt-2 pt-2">
          <span>Forma de Pgto:</span>
          <span className="font-bold uppercase">{order.metodo_pagamento}</span>
        </div>
        {order.troco_para && Number(order.troco_para) > Number(order.total) && (
          <div className="flex justify-between mt-1 text-red-600 font-bold">
            <span>LEVAR TROCO PARA:</span>
            <span>R$ {Number(order.troco_para).toFixed(2)}</span>
          </div>
        )}
      </div>

      {compactPrint && (
        <div className="text-center border-t border-dashed border-black pt-6 mt-8">
          <div className="w-48 border-t border-black mx-auto mb-2"></div>
          <p>Assinatura do Cliente</p>
          <p className="mt-6">OBRIGADO PELA PREFERÊNCIA!</p>
          <p>{store.instagram}</p>
        </div>
      )}
    </>
  );
};

const Orders = () => {
  const [pedidos, setPedidos] = useState([]);
  const [motoboys, setMotoboys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('pendentes'); // 'pendentes', 'concluidos_hoje', 'historico', 'custom'
  const [lojaFilter, setLojaFilter] = useState('all'); // 'all', 'vaiper', 'stig'
  const [customDate, setCustomDate] = useState('');
  const [printWidth, setPrintWidth] = useState('80mm'); // '80mm' | '58mm'

  // Auto-refresh e Som
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notificationStatus, setNotificationStatus] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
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

  const fetchOrdersAndMotoboys = useCallback(
    async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      try {
        const params = {
          filter_mode: activeFilter,
          loja_codigo: lojaFilter,
        };
        if (activeFilter === 'custom' && customDate) {
          params.custom_date = customDate;
        }

        const [pedidosRes, motoboysRes] = await Promise.all([
          api.get('/admin/orders', { params }),
          api.get('/admin/motoboys', { params: { only_active: true } }),
        ]);

        if (pedidosRes.data) setPedidos(pedidosRes.data);
        if (motoboysRes.data) setMotoboys(motoboysRes.data);
      } catch (error) {
        console.error('Erro ao carregar pedidos:', error);
      } finally {
        if (!isSilent) setLoading(false);
      }
    },
    [activeFilter, customDate, lojaFilter]
  );

  useEffect(() => {
    fetchOrdersAndMotoboys();
  }, [fetchOrdersAndMotoboys]);

  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().then((permission) => {
        setNotificationStatus(permission);
      });
    }
  }, []);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallApp = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  useEffect(() => {
    if (activeFilter !== 'pendentes') return;
    const interval = setInterval(() => {
      fetchOrdersAndMotoboys(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [activeFilter, fetchOrdersAndMotoboys]);

  const formatDateTime = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const today = new Date();
    const isToday =
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear();
    const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    if (isToday) return `Hoje às ${time}`;

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const isYesterday =
      date.getDate() === yesterday.getDate() &&
      date.getMonth() === yesterday.getMonth() &&
      date.getFullYear() === yesterday.getFullYear();

    if (isYesterday) return `Ontem às ${time}`;

    return `${date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${time}`;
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
    await api.patch(`/admin/orders/${pedidoId}/status`, { status: newStatus });
    fetchOrdersAndMotoboys();
  };

  const handleDeleteOrder = async (pedidoId) => {
    if (!window.confirm('Tem certeza que deseja excluir permanentemente este pedido e seus itens do banco de dados?')) return;
    await api.delete(`/admin/orders/${pedidoId}`);
    fetchOrdersAndMotoboys();
  };

  const handleMotoboyChange = async (pedidoId, motoboyId) => {
    await api.patch(`/admin/orders/${pedidoId}/dispatch`, { motoboy_id: motoboyId || null });
    fetchOrdersAndMotoboys();
  };

  const handleOpenDetails = async (pedido, e) => {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'BUTTON' || e.target.closest('button')) return;

    setSelectedOrder(pedido);
    setDetailsModalOpen(true);
    setLoadingItems(true);

    try {
      const { data } = await api.get(`/admin/orders/${pedido.id}`);
      setSelectedOrder(data);
      setOrderItems(data.itens || []);
    } catch (error) {
      console.error('Erro ao carregar itens do pedido:', error);
      setOrderItems([]);
    } finally {
      setLoadingItems(false);
    }
  };

  const openPrintModal = async (pedido) => {
    if (pedido.itens && pedido.itens.length > 0) {
      setPrintOrder(pedido);
      setTimeout(() => window.print(), 300);
      return;
    }

    try {
      const { data } = await api.get(`/admin/orders/${pedido.id}`);
      setPrintOrder(data);
      setTimeout(() => {
        window.print();
      }, 300);
    } catch (error) {
      console.error('Erro ao carregar pedido para impressão:', error);
    }
  };

  const getStatusBadge = (status) => {
    const tone = STATUS_SELECT_TONE[status] || 'border-white/10 text-neutral-400 bg-white/5';
    return <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${tone}`}>{status}</span>;
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="print:hidden space-y-4">
        {/* Clean Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl md:text-3xl font-black text-white uppercase tracking-tight font-display">
                Pedidos Recentes
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono tabular-nums bg-white/5 border border-white/10 text-neutral-300">
                {pedidos.length}
              </span>
            </div>
            <p className="text-neutral-400 text-sm mt-0.5">Gerencie a fila de entregas, despacho e comandas térmicas.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {deferredPrompt && (
              <button
                onClick={handleInstallApp}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider border border-emerald-500/40 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors"
              >
                <Download size={14} />
                Instalar App
              </button>
            )}

            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors border ${
                soundEnabled
                  ? 'border-cyan-neon/30 text-cyan-neon bg-cyan-neon/10'
                  : 'border-white/10 text-neutral-500 hover:text-white bg-surface-dark'
              }`}
              title="Ativar/Desativar alerta sonoro de novos pedidos"
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              {soundEnabled ? 'Som Ativo' : 'Mudo'}
            </button>

            {notificationStatus === 'denied' && (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-400 font-semibold bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-xl">
                <AlertTriangle size={13} />
                Notificações bloqueadas
              </span>
            )}
          </div>
        </div>

        {/* Minimalist Control Strip: Queue Filters (left) + Store & Thermal Width (right) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="w-full lg:w-auto">
            <div className="grid grid-cols-2 sm:inline-flex items-center bg-eerie-black border border-white/10 rounded-xl p-1 gap-1 w-full sm:w-auto">
              {[
                { id: 'pendentes', label: 'Pendentes / Rota', Icon: Clock, activeClass: 'bg-cyan-neon text-eerie-black' },
                { id: 'concluidos_hoje', label: 'Concluídos', Icon: CheckCircle2, activeClass: 'bg-emerald-500 text-eerie-black' },
                { id: 'historico', label: 'Histórico Geral', Icon: History, activeClass: 'bg-purple-electric text-white' },
              ].map((tab) => {
                const isSelected = activeFilter === tab.id;
                const TabIcon = tab.Icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveFilter(tab.id);
                      setCustomDate('');
                    }}
                    className={`min-w-0 justify-center sm:justify-start sm:whitespace-nowrap inline-flex items-center gap-1.5 px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-all leading-tight text-center ${
                      isSelected ? tab.activeClass : 'text-neutral-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <TabIcon size={14} />
                    {tab.label}
                  </button>
                );
              })}

              <button
                onClick={() => setIsCalendarOpen(true)}
                className={`min-w-0 justify-center sm:justify-start sm:whitespace-nowrap inline-flex items-center gap-1.5 px-2 sm:px-3 py-2 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-bold tracking-wider uppercase transition-all leading-tight text-center ${
                  activeFilter === 'custom'
                    ? 'bg-cyan-neon/15 border border-cyan-neon/40 text-cyan-neon'
                    : 'text-neutral-400 hover:text-white hover:bg-white/5'
                }`}
                title="Filtrar por data específica"
              >
                <Calendar size={14} />
                {activeFilter === 'custom' && customDate
                  ? new Date(customDate + 'T12:00:00').toLocaleDateString('pt-BR')
                  : 'Por Data'}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-eerie-black border border-white/10 rounded-xl p-1 gap-1">
              {[
                { id: 'all', label: 'Todas' },
                { id: 'vaiper', label: 'Vaiper' },
                { id: 'stig', label: 'Stig Vape' },
              ].map((storeOpt) => (
                <button
                  key={storeOpt.id}
                  onClick={() => setLojaFilter(storeOpt.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all ${
                    lojaFilter === storeOpt.id
                      ? storeOpt.id === 'stig'
                        ? 'bg-purple-electric text-white'
                        : 'bg-cyan-neon text-eerie-black'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {storeOpt.label}
                </button>
              ))}
            </div>

            <div
              className="flex items-center bg-eerie-black border border-white/10 rounded-xl p-1 gap-1"
              title="Largura da bobina térmica"
            >
              {['80mm', '58mm'].map((w) => (
                <button
                  key={w}
                  onClick={() => setPrintWidth(w)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold uppercase transition-all ${
                    printWidth === w ? 'bg-white text-eerie-black' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Modal do Calendário */}
        {isCalendarOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setIsCalendarOpen(false)}></div>
            <div className="relative bg-eerie-black border border-white/10 rounded-2xl p-5 shadow-[0_20px_60px_rgba(0,0,0,0.9)] w-full max-w-[320px] animate-in fade-in zoom-in-95 duration-200">
              <div className="flex justify-between items-center mb-5">
                <button
                  onClick={handlePrevMonth}
                  className="text-neutral-400 hover:text-cyan-neon p-2 bg-white/5 rounded-lg transition-colors"
                  aria-label="Mês anterior"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-sm font-bold text-white uppercase tracking-widest">
                  {currentMonth.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('. de', '')}
                </span>
                <button
                  onClick={handleNextMonth}
                  className="text-neutral-400 hover:text-cyan-neon p-2 bg-white/5 rounded-lg transition-colors"
                  aria-label="Próximo mês"
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center mb-2">
                {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, index) => (
                  <div key={index} className="text-[11px] font-bold text-neutral-500 uppercase">
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: firstDayOfMonth }).map((_, i) => (
                  <div key={`empty-${i}`} />
                ))}
                {Array.from({ length: daysInMonth }).map((_, i) => {
                  const day = i + 1;
                  const isSelected =
                    activeFilter === 'custom' &&
                    customDate ===
                      `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                  const isToday =
                    new Date().getDate() === day &&
                    new Date().getMonth() === currentMonth.getMonth() &&
                    new Date().getFullYear() === currentMonth.getFullYear();

                  return (
                    <button
                      key={day}
                      onClick={() => handleSelectDate(day)}
                      className={`w-9 h-9 mx-auto flex items-center justify-center rounded-full text-sm font-bold transition-all ${
                        isSelected
                          ? 'bg-cyan-neon text-eerie-black shadow-[0_0_15px_rgba(0,229,255,0.4)]'
                          : isToday
                            ? 'text-cyan-neon border border-cyan-neon/40 hover:bg-cyan-neon/10'
                            : 'text-neutral-300 hover:bg-white/10'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Orders Container */}
        <div className="bg-eerie-black border border-white/[0.07] rounded-2xl overflow-hidden shadow-xl">
          {loading ? (
            <div className="p-12 text-center text-neutral-500 text-sm">Carregando pedidos...</div>
          ) : pedidos.length === 0 ? (
            <div className="p-12 text-center text-neutral-500 text-sm">Nenhum pedido encontrado neste filtro.</div>
          ) : (
            <div className="flex-1 min-w-0">
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto overflow-y-auto [@media(min-height:640px)]:max-h-[calc(100dvh-245px)]">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#141414]/95 backdrop-blur-md border-b border-white/10">
                    <tr className="text-neutral-500 text-[11px] uppercase tracking-widest">
                      <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Cod</th>
                      <th className="px-3 py-3 font-semibold">Cliente</th>
                      <th className="px-3 py-3 font-semibold">Bairro</th>
                      <th className="px-3 py-3 font-semibold whitespace-nowrap">Total / Pgto</th>
                      <th className="px-2.5 py-3 font-semibold">Status</th>
                      <th className="px-2.5 py-3 font-semibold">Motoboy</th>
                      <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {pedidos.map((pedido) => {
                      const statusTone = STATUS_SELECT_TONE[pedido.status] || 'border-white/10 text-white bg-surface-dark';
                      return (
                        <tr
                          key={pedido.id}
                          onClick={(e) => handleOpenDetails(pedido, e)}
                          className="hover:bg-white/[0.03] transition-colors cursor-pointer group"
                        >
                          <td className="px-3.5 py-3 font-mono font-bold text-white text-sm tabular-nums whitespace-nowrap">
                            #{String(pedido.codigo_pedido).padStart(4, '0')}
                          </td>

                          <td className="px-3 py-3 max-w-[200px]">
                            <div className="flex flex-col">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-white text-sm leading-snug">{pedido.cliente_nome}</span>
                                {pedido.loja_codigo === 'stig' && (
                                  <span className="bg-purple-electric/20 text-purple-300 border border-purple-electric/30 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">
                                    Stig
                                  </span>
                                )}
                                {pedido.is_agendado && (
                                  <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">
                                    Agendado
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-neutral-400 mt-0.5">
                                {formatDateTime(pedido.created_at)}
                              </span>
                              <span className="text-xs text-neutral-500 font-mono">{pedido.cliente_telefone}</span>
                            </div>
                          </td>

                          <td className="px-3 py-3 text-xs lg:text-sm text-neutral-300 max-w-[130px] leading-snug">
                            {pedido.bairro}
                          </td>

                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="flex flex-col">
                              <span className="font-bold text-cyan-neon text-sm font-mono tabular-nums">
                                R$ {Number(pedido.total).toFixed(2).replace('.', ',')}
                              </span>
                              <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider">
                                {pedido.metodo_pagamento}
                              </span>
                            </div>
                          </td>

                          <td className="px-2.5 py-3">
                            <select
                              value={pedido.status}
                              onChange={(e) => handleStatusChange(pedido.id, e.target.value)}
                              className={`text-[11px] font-bold uppercase border rounded-lg px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-cyan-neon w-[118px] lg:w-[128px] transition-colors cursor-pointer [color-scheme:dark] ${statusTone}`}
                            >
                              <option value="AGENDADO" className="bg-eerie-black text-white">AGENDADO</option>
                              <option value="RECEBIDO" className="bg-eerie-black text-white">RECEBIDO</option>
                              <option value="PREPARANDO" className="bg-eerie-black text-white">PREPARANDO</option>
                              <option value="SAIU_ENTREGA" className="bg-eerie-black text-white">SAIU P/ ENTREGA</option>
                              <option value="ENTREGUE" className="bg-eerie-black text-white">ENTREGUE</option>
                              <option value="CANCELADO" className="bg-eerie-black text-white">CANCELADO</option>
                            </select>
                          </td>

                          <td className="px-2.5 py-3">
                            <select
                              value={pedido.motoboy_id || ''}
                              onChange={(e) => handleMotoboyChange(pedido.id, e.target.value)}
                              className="bg-surface-dark text-[11px] lg:text-xs font-semibold text-neutral-200 border border-white/10 rounded-lg px-2 py-1.5 focus:outline-none focus:border-cyan-neon w-[112px] lg:w-[130px] transition-colors hover:border-white/25 cursor-pointer [color-scheme:dark]"
                            >
                              <option value="">Nenhum...</option>
                              {motoboys.map((mb) => (
                                <option key={mb.id} value={mb.id}>
                                  {mb.nome}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="px-3.5 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => openPrintModal(pedido)}
                                className="text-cyan-neon hover:text-eerie-black hover:bg-cyan-neon transition-all text-xs font-bold uppercase border border-cyan-neon/30 px-2.5 py-1.5 rounded-lg inline-flex items-center justify-center gap-1.5"
                                title="Imprimir Comanda"
                                aria-label="Imprimir Comanda"
                              >
                                <Printer size={14} />
                                <span className="hidden xl:inline">Imprimir</span>
                              </button>
                              <button
                                onClick={() => handleDeleteOrder(pedido.id)}
                                className="text-red-400 hover:text-white hover:bg-red-500/80 transition-all border border-red-500/25 p-1.5 rounded-lg inline-flex items-center justify-center"
                                title="Excluir Permanentemente"
                                aria-label="Excluir Pedido"
                              >
                                <Trash2 size={14} />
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
                {pedidos.map((pedido) => (
                  <div
                    key={`mob-${pedido.id}`}
                    onClick={(e) => handleOpenDetails(pedido, e)}
                    className="p-4 flex flex-col gap-3 cursor-pointer hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-mono font-bold text-white text-base tabular-nums">
                        #{String(pedido.codigo_pedido).padStart(4, '0')}
                      </span>
                      {getStatusBadge(pedido.status)}
                    </div>

                    <div className="flex flex-col">
                      <span className="font-bold text-white flex items-center gap-2 flex-wrap">
                        {pedido.cliente_nome}
                        {pedido.loja_codigo === 'stig' && (
                          <span className="bg-purple-electric/20 text-purple-300 border border-purple-electric/30 text-[9px] font-bold px-2 py-0.5 rounded uppercase">
                            Stig
                          </span>
                        )}
                        {pedido.is_agendado && (
                          <span className="bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-bold px-2 py-0.5 rounded uppercase">
                            Agendado
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-neutral-400 mt-0.5">{formatDateTime(pedido.created_at)}</span>
                      <span className="text-xs text-neutral-500 font-mono">
                        {pedido.cliente_telefone} • {pedido.bairro}
                      </span>
                    </div>

                    <div className="flex justify-between items-center bg-white/[0.04] border border-white/5 p-3 rounded-xl">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-neutral-400 uppercase font-semibold">
                          Total ({pedido.metodo_pagamento})
                        </span>
                        <span className="font-bold text-cyan-neon font-mono tabular-nums">
                          R$ {Number(pedido.total).toFixed(2).replace('.', ',')}
                        </span>
                      </div>

                      <select
                        value={pedido.status}
                        onChange={(e) => handleStatusChange(pedido.id, e.target.value)}
                        className="bg-surface-dark text-xs font-bold uppercase text-white border border-white/10 rounded-lg px-2.5 py-2 focus:outline-none focus:border-cyan-neon w-1/2 [color-scheme:dark]"
                      >
                        <option value="AGENDADO">AGENDADO</option>
                        <option value="RECEBIDO">RECEBIDO</option>
                        <option value="PREPARANDO">PREPARANDO</option>
                        <option value="SAIU_ENTREGA">SAIU P/ ENTREGA</option>
                        <option value="ENTREGUE">ENTREGUE</option>
                        <option value="CANCELADO">CANCELADO</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-neutral-400 uppercase font-semibold">Motoboy</label>
                      <select
                        value={pedido.motoboy_id || ''}
                        onChange={(e) => handleMotoboyChange(pedido.id, e.target.value)}
                        className="bg-surface-dark text-xs font-semibold text-white border border-white/10 rounded-lg px-2.5 py-2 focus:outline-none focus:border-cyan-neon w-full [color-scheme:dark]"
                      >
                        <option value="">Nenhum...</option>
                        {motoboys.map((mb) => (
                          <option key={mb.id} value={mb.id}>
                            {mb.nome}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/5">
                      <button
                        onClick={() => openPrintModal(pedido)}
                        className="text-cyan-neon hover:bg-cyan-neon/10 transition-colors text-xs font-bold uppercase border border-cyan-neon/30 px-3 py-2 rounded-xl flex-1 inline-flex items-center justify-center gap-1.5"
                      >
                        <Printer size={14} />
                        Imprimir
                      </button>
                      <button
                        onClick={() => handleDeleteOrder(pedido.id)}
                        className="text-red-400 hover:bg-red-500/10 transition-colors border border-red-500/30 p-2 rounded-xl"
                        title="Excluir"
                        aria-label="Excluir Pedido"
                      >
                        <Trash2 size={15} />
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setDetailsModalOpen(false)}
        >
          <div
            className="bg-surface-dark border border-white/10 rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col md:flex-row shadow-[0_0_50px_rgba(0,0,0,0.5)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Esquerda: Espelho da Comanda */}
            <div className="md:w-1/2 bg-[#e0e0e0] p-4 md:p-6 overflow-y-auto max-h-[50vh] md:max-h-[90vh] custom-scrollbar">
              <div
                className="bg-white p-4 font-mono text-[13px] leading-tight text-black shadow-md mx-auto min-h-full"
                style={{ maxWidth: printWidth }}
              >
                <ReceiptContent order={selectedOrder} items={orderItems} loadingItems={loadingItems} compactPrint={false} />
              </div>
            </div>

            {/* Direita: Ações do Pedido */}
            <div className="md:w-1/2 p-6 flex flex-col bg-eerie-black overflow-y-auto max-h-[40vh] md:max-h-[90vh]">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold font-display text-white uppercase tracking-wider">Ações do Pedido</h3>
                <button
                  onClick={() => setDetailsModalOpen(false)}
                  className="text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5 transition-colors"
                  aria-label="Fechar detalhes"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-5 flex-1">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs text-neutral-400 uppercase font-bold tracking-widest">Status Atual</label>
                  <select
                    value={selectedOrder.status}
                    onChange={(e) => {
                      const newStatus = e.target.value;
                      setSelectedOrder({ ...selectedOrder, status: newStatus });
                      handleStatusChange(selectedOrder.id, newStatus);
                    }}
                    className="bg-surface-dark text-sm font-bold uppercase text-white border border-white/10 rounded-xl p-3 focus:outline-none focus:border-cyan-neon w-full transition-all cursor-pointer hover:border-white/30"
                  >
                    <option value="AGENDADO">AGENDADO</option>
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
                      setSelectedOrder({ ...selectedOrder, motoboy_id: newBoy });
                      handleMotoboyChange(selectedOrder.id, newBoy);
                    }}
                    className="bg-surface-dark text-sm font-bold text-white border border-white/10 rounded-xl p-3 focus:outline-none focus:border-cyan-neon w-full transition-all cursor-pointer hover:border-white/30"
                  >
                    <option value="">Nenhum Motoboy Atribuído...</option>
                    {motoboys.map((mb) => (
                      <option key={mb.id} value={mb.id}>
                        {mb.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-4 grid grid-cols-1 gap-3">
                  <a
                    href={`https://wa.me/55${selectedOrder.cliente_telefone.replace(/\D/g, '')}?text=Olá ${selectedOrder.cliente_nome.split(' ')[0]}, aqui é da ${getStoreMeta(selectedOrder.loja_codigo).waName}! Sobre o seu pedido #${String(selectedOrder.codigo_pedido).padStart(4, '0')}: `}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-[#25D366] text-white font-bold uppercase tracking-wider py-3.5 rounded-xl flex justify-center items-center gap-2 hover:bg-[#20bd5a] transition-all"
                  >
                    <MessageCircle size={18} />
                    Falar com Cliente
                  </a>

                  <button
                    onClick={() => openPrintModal({ ...selectedOrder, itens: orderItems })}
                    className="bg-cyan-neon text-eerie-black font-bold uppercase tracking-wider py-3.5 rounded-xl flex justify-center items-center gap-2 hover:bg-cyan-400 transition-all"
                  >
                    <Printer size={18} />
                    Imprimir Comanda ({printWidth})
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPROVANTE DE IMPRESSÃO - Visível Apenas em @media print */}
      {printOrder && (
        <div
          className="hidden print:block w-full text-black bg-white absolute top-0 left-0 p-3 font-mono text-[12px] leading-tight"
          style={{ width: printWidth, minHeight: '100vh' }}
        >
          <ReceiptContent order={printOrder} items={printOrder.itens} loadingItems={false} compactPrint={true} />
        </div>
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: `
        @media print {
          @page { margin: 0; size: ${printWidth} 297mm; }
          body { background: white !important; -webkit-print-color-adjust: exact; }
          body * { visibility: hidden; }
          .print\\:block, .print\\:block * { visibility: visible; }
          .print\\:block { position: absolute; left: 0; top: 0; background: white !important; color: black !important; }
        }
      `,
        }}
      />
    </div>
  );
};

export default Orders;
