import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Save, X, Truck, MapPin } from 'lucide-react';
import api from '../../services/api';

const Shipping = () => {
  const [bairros, setBairros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  
  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  
  // Form states
  const [bairro, setBairro] = useState('');
  const [valor, setValor] = useState('');
  const [unidadeGoogle, setUnidadeGoogle] = useState('zona_sul');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchBairros();
  }, []);

  const fetchBairros = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/fretes');
      if (data) setBairros(data);
    } catch (err) {
      console.error('Erro ao buscar fretes:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (window.confirm('Tem certeza que deseja excluir esta taxa de entrega?')) {
      try {
        await api.delete(`/admin/fretes/${id}`);
        fetchBairros();
      } catch (err) {
        alert('Erro ao excluir: ' + (err.response?.data?.detail || err.message));
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const payload = {
        bairro,
        valor: parseFloat(valor.replace(',', '.')),
        unidade_google: unidadeGoogle,
      };

      if (editItem) {
        await api.put(`/admin/fretes/${editItem.id}`, payload);
      } else {
        await api.post('/admin/fretes', payload);
      }

      closeModal();
      fetchBairros();
    } catch (err) {
      alert('Erro ao salvar taxa de frete: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openModal = (item = null) => {
    setEditItem(item);
    setBairro(item ? item.bairro : '');
    setValor(item ? String(item.valor) : '');
    setUnidadeGoogle(item?.unidade_google === 'barra' ? 'barra' : 'zona_sul');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditItem(null);
  };

  const filteredBairros = bairros.filter(b => 
    b.bairro.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2 flex items-center gap-3">
            <Truck className="text-cyan-neon" />
            Taxas de Entrega
          </h2>
          <p className="text-neutral-400">Gerencie os bairros atendidos e o valor cobrado pela entrega.</p>
        </div>
        <button 
          onClick={() => openModal()}
          className="w-full md:w-auto bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors flex items-center justify-center gap-2"
        >
          <Plus size={18} /> Nova Região
        </button>
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden flex flex-col">
        <div className="p-4 border-b border-white/5">
          <input 
            type="text"
            placeholder="Buscar por bairro..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
          />
        </div>

        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando taxas de frete...</div>
        ) : (
          <div className="flex-1">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-white/5 border-b border-white/5 text-neutral-400 text-xs md:text-sm uppercase tracking-widest">
                  <th className="p-4 font-medium">Bairro / Região</th>
                  <th className="p-4 font-medium">Unidade Google</th>
                  <th className="p-4 font-medium text-right">Valor da Entrega</th>
                  <th className="p-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredBairros.length === 0 ? (
                  <tr>
                    <td colSpan="4" className="p-8 text-center text-zinc-500">
                      Nenhuma região encontrada.
                    </td>
                  </tr>
                ) : (
                  filteredBairros.map((b) => {
                    const isBarra = b.unidade_google === 'barra';
                    return (
                    <tr key={b.id} className="hover:bg-white/2 transition-colors">
                      <td className="p-4 font-bold text-white text-sm md:text-base">{b.bairro}</td>
                      <td className="p-4">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase px-2.5 py-1 rounded-full border ${
                          isBarra
                            ? 'bg-purple-electric/15 text-purple-electric border-purple-electric/30'
                            : 'bg-cyan-neon/15 text-cyan-neon border-cyan-neon/30'
                        }`}>
                          <MapPin size={11} />
                          {isBarra ? 'Barra da Tijuca' : 'Zona Sul'}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <span className="font-bold text-cyan-neon text-sm md:text-base">
                          R$ {Number(b.valor).toFixed(2).replace('.', ',')}
                        </span>
                      </td>
                      <td className="p-4 text-right space-x-3">
                        <button 
                          onClick={() => openModal(b)}
                          className="text-cyan-neon hover:text-cyan-400 transition-colors p-2"
                          title="Editar"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button 
                          onClick={() => handleDelete(b.id)}
                          className="text-red-500 hover:text-red-400 transition-colors p-2"
                          title="Excluir"
                        >
                          <Trash2 size={18} />
                        </button>
                      </td>
                    </tr>
                    );
                  })
                )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden flex flex-col divide-y divide-white/5">
              {filteredBairros.length === 0 ? (
                <div className="p-8 text-center text-zinc-500">Nenhuma região encontrada.</div>
              ) : (
                filteredBairros.map((b) => {
                  const isBarra = b.unidade_google === 'barra';
                  return (
                  <div key={`mob-${b.id}`} className="p-4 flex flex-col gap-3">
                    <div className="flex justify-between items-center gap-2">
                      <div className="flex flex-col gap-1">
                        <span className="font-bold text-white text-base">{b.bairro}</span>
                        <span className={`inline-flex items-center gap-1 w-fit text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          isBarra
                            ? 'bg-purple-electric/15 text-purple-electric border-purple-electric/30'
                            : 'bg-cyan-neon/15 text-cyan-neon border-cyan-neon/30'
                        }`}>
                          <MapPin size={10} />
                          {isBarra ? 'Barra da Tijuca' : 'Zona Sul'}
                        </span>
                      </div>
                      <span className="font-bold text-cyan-neon text-base shrink-0">
                        R$ {Number(b.valor).toFixed(2).replace('.', ',')}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-white/5 pt-3 mt-1">
                      <button 
                        onClick={() => openModal(b)}
                        className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-cyan-neon/30 rounded-lg flex-1 text-center"
                      >
                        Editar
                      </button>
                      <button 
                        onClick={() => handleDelete(b.id)}
                        className="text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-red-500/30 rounded-lg"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal CRUD */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-eerie-black border border-white/10 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            
            <div className="flex items-center justify-between p-6 border-b border-white/10">
              <h3 className="text-xl font-display font-black uppercase tracking-wider">
                {editItem ? 'Editar Taxa' : 'Nova Taxa de Entrega'}
              </h3>
              <button onClick={closeModal} className="text-neutral-500 hover:text-white transition-colors"><X size={20} /></button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-5">
              
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Nome do Bairro / Região</label>
                <input 
                  type="text" 
                  value={bairro} 
                  onChange={(e) => setBairro(e.target.value)} 
                  required 
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" 
                  placeholder="Ex: Copacabana"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Valor Cobrado (R$)</label>
                <input 
                  type="number" 
                  step="0.01" 
                  value={valor} 
                  onChange={(e) => setValor(e.target.value)} 
                  required 
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" 
                  placeholder="15.00"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Unidade Google Business (Avaliações)</label>
                <select
                  value={unidadeGoogle}
                  onChange={(e) => setUnidadeGoogle(e.target.value)}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                >
                  <option value="zona_sul">Zona Sul (Leblon)</option>
                  <option value="barra">Barra da Tijuca</option>
                </select>
                <span className="text-[11px] text-neutral-500">Define qual link Google o cliente recebe após o pedido ser entregue neste bairro.</span>
              </div>

              <button 
                type="submit" 
                disabled={isSubmitting} 
                className="mt-4 w-full bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? 'Salvando...' : <><Save size={18} /> {editItem ? 'Salvar Alterações' : 'Cadastrar Região'}</>}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Shipping;
