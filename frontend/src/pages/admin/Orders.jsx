import { useState, useEffect } from 'react';
import supabase from '../../supabaseClient';

const Orders = () => {
  const [pedidos, setPedidos] = useState([]);
  const [motoboys, setMotoboys] = useState([]);
  const [loading, setLoading] = useState(true);

  // States for printing
  const [printOrder, setPrintOrder] = useState(null);

  useEffect(() => {
    fetchOrdersAndMotoboys();
  }, []);

  const fetchOrdersAndMotoboys = async () => {
    setLoading(true);
    
    // Fetch orders with motoboy info
    const { data: pedidosData } = await supabase
      .from('pedidos')
      .select('*, motoboys(nome, telefone)')
      .order('created_at', { ascending: false });

    // Fetch active motoboys
    const { data: motoboysData } = await supabase
      .from('motoboys')
      .select('*')
      .eq('ativo', true)
      .order('nome', { ascending: true });

    if (pedidosData) setPedidos(pedidosData);
    if (motoboysData) setMotoboys(motoboysData);
    
    setLoading(false);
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

  const openPrintModal = async (pedido) => {
    // We need to fetch items for this order to print them
    const { data: itemsData } = await supabase
      .from('itens_pedido')
      .select('*, produtos(nome, valor, valor_promocional)')
      .eq('pedido_id', pedido.id);
      
    setPrintOrder({ ...pedido, itens: itemsData || [] });
    
    // Pequeno delay para renderizar o modal antes de chamar window.print()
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
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2">Pedidos Recentes</h2>
          <p className="text-neutral-400">Gerencie o fluxo de entrega e despache com os motoboys.</p>
        </div>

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
                    <tr key={pedido.id} className="hover:bg-white/2 transition-colors">
                      <td className="p-4 font-bold text-white text-sm md:text-base">#{String(pedido.codigo_pedido).padStart(4, '0')}</td>
                      <td className="p-4">
                        <div className="flex flex-col">
                          <span className="font-bold text-white text-sm md:text-base">{pedido.cliente_nome}</span>
                          <span className="text-xs md:text-sm text-neutral-500">{pedido.cliente_telefone}</span>
                          {pedido.is_agendado && (
                            <span className="bg-purple-electric/20 text-purple-electric border border-purple-electric/30 text-[10px] font-bold px-2 py-0.5 rounded mt-1 max-w-max uppercase">Agendado</span>
                          )}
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
                <div key={`mob-${pedido.id}`} className="p-4 flex flex-col gap-3">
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
