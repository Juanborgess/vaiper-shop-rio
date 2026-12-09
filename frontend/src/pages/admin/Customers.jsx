import React, { useState, useEffect } from 'react';
import { Search, MessageCircle, Users, ShoppingBag, Calendar, DollarSign } from 'lucide-react';
import api from '../../services/api';

const Customers = () => {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchCustomers();
  }, []);

  const fetchCustomers = async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/admin/customers');
      setCustomers(data || []);
    } catch (error) {
      console.error("Erro ao buscar clientes:", error);
    } finally {
      setLoading(false);
    }
  };

  const formatPhoneNumber = (phone) => {
    if (!phone) return '';
    // Remove tudo que não for número
    const cleanPhone = phone.replace(/\D/g, '');
    // Se não começar com 55, adiciona (assumindo que seja BR)
    if (cleanPhone.length > 0 && !cleanPhone.startsWith('55')) {
      return `55${cleanPhone}`;
    }
    return cleanPhone;
  };

  const getWhatsAppLink = (customer) => {
    const cleanNumber = formatPhoneNumber(customer.telefone);
    const firstName = customer.nome ? customer.nome.split(' ')[0] : 'Cliente';
    const message = `Olá ${firstName}! Tudo bem? Passando para avisar que temos novidades e ofertas especiais na Vaiper Shop Rio!`;
    const encodedMessage = encodeURIComponent(message);
    return `https://wa.me/${cleanNumber}?text=${encodedMessage}`;
  };

  // Filtragem
  const filteredCustomers = customers.filter(c => {
    const term = searchTerm.toLowerCase();
    const nameMatch = c.nome && c.nome.toLowerCase().includes(term);
    const phoneMatch = c.telefone && c.telefone.includes(term);
    return nameMatch || phoneMatch;
  });

  const totalSpent = customers.reduce((acc, curr) => acc + Number(curr.total_gasto || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header & Stats */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-display font-black text-white uppercase tracking-wider flex items-center gap-2">
            <Users className="text-cyan-neon" />
            Base de Clientes
          </h2>
          <p className="text-zinc-400 mt-1">Gerencie e entre em contato com seus clientes.</p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-eerie-black border border-white/5 rounded-2xl p-4 sm:p-5 flex flex-col">
          <span className="text-zinc-400 text-xs font-bold uppercase tracking-wider mb-1">Total de Clientes</span>
          <span className="text-2xl font-black font-display text-white tabular-nums">{customers.length}</span>
        </div>
        <div className="bg-eerie-black border border-white/5 rounded-2xl p-4 sm:p-5 flex flex-col">
          <span className="text-zinc-400 text-xs font-bold uppercase tracking-wider mb-1">Total Gasto (Base)</span>
          <span className="text-2xl font-black font-display text-emerald-400 tabular-nums">R$ {totalSpent.toFixed(2).replace('.', ',')}</span>
        </div>
        <div className="bg-eerie-black border border-white/5 rounded-2xl p-4 sm:p-5 flex flex-col">
          <span className="text-zinc-400 text-xs font-bold uppercase tracking-wider mb-1">Ticket Médio (Base)</span>
          <span className="text-2xl font-black font-display text-cyan-neon tabular-nums">
            R$ {(customers.length > 0 ? totalSpent / customers.length : 0).toFixed(2).replace('.', ',')}
          </span>
        </div>
      </div>

      {/* Barra de Busca */}
      <div className="bg-surface-dark border border-white/5 p-4 rounded-xl flex items-center gap-3">
        <Search className="text-zinc-500" size={20} />
        <input 
          type="text"
          placeholder="Buscar por nome ou telefone..."
          className="bg-transparent border-none outline-none text-white w-full placeholder:text-zinc-600"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-20">
          <div className="w-12 h-12 border-4 border-cyan-neon border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : (
        <>
          {/* MOBILE VIEW: Cards */}
          <div className="md:hidden flex flex-col gap-4">
            {filteredCustomers.length === 0 ? (
              <p className="text-zinc-500 text-center py-8">Nenhum cliente encontrado.</p>
            ) : (
              filteredCustomers.map((customer, idx) => (
                <div key={idx} className="bg-surface-dark border border-white/5 rounded-2xl p-5 flex flex-col gap-4 relative overflow-hidden">
                  <div className="flex flex-col gap-1">
                    <h3 className="text-white font-bold text-lg truncate pr-8">{customer.nome || 'Cliente Sem Nome'}</h3>
                    <span className="text-zinc-400">{customer.telefone}</span>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2 border-y border-white/10 py-3 my-1 text-sm text-zinc-300">
                    <div className="flex flex-col">
                      <span className="text-zinc-500 text-xs flex items-center gap-1"><ShoppingBag size={12}/> Pedidos</span>
                      <span className="font-bold">{customer.total_pedidos}</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="text-zinc-500 text-xs flex items-center gap-1"><DollarSign size={12}/> Gasto</span>
                      <span className="font-bold text-green-400">R$ {Number(customer.total_gasto || 0).toFixed(2).replace('.', ',')}</span>
                    </div>
                    <div className="col-span-2 flex flex-col mt-2">
                      <span className="text-zinc-500 text-xs flex items-center gap-1"><Calendar size={12}/> Última Compra</span>
                      <span className="font-medium text-zinc-300">
                        {customer.ultimo_pedido ? new Date(customer.ultimo_pedido).toLocaleDateString('pt-BR') : 'N/A'}
                      </span>
                    </div>
                  </div>

                  <a 
                    href={getWhatsAppLink(customer)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full bg-[#25D366] hover:bg-[#1DA851] text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-colors mt-2"
                  >
                    <MessageCircle size={20} />
                    Enviar WhatsApp
                  </a>
                </div>
              ))
            )}
          </div>

          {/* DESKTOP VIEW: Table */}
          <div className="hidden md:block bg-surface-dark border border-white/5 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-white/5 border-b border-white/10">
                    <th className="p-4 text-xs font-bold text-zinc-400 uppercase tracking-wider">Cliente</th>
                    <th className="p-4 text-xs font-bold text-zinc-400 uppercase tracking-wider">Telefone</th>
                    <th className="p-4 text-xs font-bold text-zinc-400 uppercase tracking-wider text-center">Qtd. Pedidos</th>
                    <th className="p-4 text-xs font-bold text-zinc-400 uppercase tracking-wider">Total Gasto</th>
                    <th className="p-4 text-xs font-bold text-zinc-400 uppercase tracking-wider">Último Pedido</th>
                    <th className="p-4 text-xs font-bold text-zinc-400 uppercase tracking-wider text-center">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="p-8 text-center text-zinc-500">
                        Nenhum cliente encontrado com este filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((customer, idx) => (
                      <tr key={idx} className="hover:bg-white/5 transition-colors group">
                        <td className="p-4">
                          <p className="text-white font-medium">{customer.nome || 'N/A'}</p>
                        </td>
                        <td className="p-4 text-zinc-300">{customer.telefone}</td>
                        <td className="p-4 text-center">
                          <span className="bg-white/10 text-zinc-300 px-3 py-1 rounded-full text-sm font-bold">
                            {customer.total_pedidos}
                          </span>
                        </td>
                        <td className="p-4 text-green-400 font-bold">
                          R$ {Number(customer.total_gasto || 0).toFixed(2).replace('.', ',')}
                        </td>
                        <td className="p-4 text-zinc-400 text-sm">
                          {customer.ultimo_pedido ? new Date(customer.ultimo_pedido).toLocaleDateString('pt-BR', {
                            day: '2-digit', month: 'short', year: 'numeric'
                          }) : 'N/A'}
                        </td>
                        <td className="p-4 flex justify-center">
                          <a 
                            href={getWhatsAppLink(customer)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Enviar WhatsApp promocional"
                            className="bg-[#25D366]/20 text-[#25D366] hover:bg-[#25D366] hover:text-white p-2.5 rounded-xl transition-all duration-300 flex items-center justify-center group-hover:scale-110"
                          >
                            <MessageCircle size={20} />
                          </a>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Customers;
