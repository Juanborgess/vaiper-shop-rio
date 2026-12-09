import { useState, useEffect } from 'react';
import { Bike } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';

const Motoboys = () => {
  const [motoboys, setMotoboys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  // Form states
  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchMotoboys();
  }, []);

  const fetchMotoboys = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/motoboys');
      if (data) setMotoboys(data);
    } catch (err) {
      console.error('Erro ao buscar motoboys:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (editItem) {
        await api.put(`/admin/motoboys/${editItem.id}`, { nome, telefone, ativo: editItem.ativo ?? true });
      } else {
        await api.post('/admin/motoboys', { nome, telefone, ativo: true });
      }
      closeModal();
      fetchMotoboys();
    } catch (err) {
      alert('Erro ao salvar motoboy: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleAtivo = async (id, currentStatus) => {
    const target = motoboys.find((m) => m.id === id);
    if (!target) return;
    await api.put(`/admin/motoboys/${id}`, { nome: target.nome, telefone: target.telefone, ativo: !currentStatus });
    fetchMotoboys();
  };

  const handleDelete = async (id) => {
    if (window.confirm("Tem certeza que deseja apagar esse entregador permanentemente?")) {
      setDeletingId(id);
      await new Promise(r => setTimeout(r, 350));
      try {
        await api.delete(`/admin/motoboys/${id}`);
        fetchMotoboys();
      } catch (err) {
        toast.error(err.response?.data?.detail || "Não foi possível excluir. Este motoboy já está vinculado a um ou mais pedidos no histórico. Por segurança, apenas desative-o.");
      } finally {
        setDeletingId(null);
      }
    }
  };

  const openModal = (item = null) => {
    setEditItem(item);
    setNome(item ? item.nome : '');
    setTelefone(item ? item.telefone : '');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditItem(null);
    setNome('');
    setTelefone('');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2 flex items-center gap-3">
            <Bike className="text-cyan-neon" size={24} />
            Motoboys
          </h2>
          <p className="text-neutral-400">Gerencie a equipe de entregadores.</p>
        </div>
        <button 
          onClick={() => openModal()}
          className="w-full md:w-auto bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors text-center"
        >
          + Novo Motoboy
        </button>
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando motoboys...</div>
        ) : motoboys.length === 0 ? (
          <div className="p-8 text-center text-neutral-500">Nenhum motoboy cadastrado.</div>
        ) : (
          <div className="flex-1">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-white/5 border-b border-white/5 text-neutral-400 text-xs uppercase tracking-widest">
                  <th className="p-4 font-medium">Nome</th>
                  <th className="p-4 font-medium">WhatsApp</th>
                  <th className="p-4 font-medium text-center">Status</th>
                  <th className="p-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {motoboys.map((mb) => (
                  <tr key={mb.id} className={`hover:bg-white/2 transition-all duration-300 ${deletingId === mb.id ? 'opacity-0 scale-95' : 'opacity-100'}`}>
                    <td className="p-4 font-medium text-white">{mb.nome}</td>
                    <td className="p-4 text-neutral-400">{mb.telefone || '-'}</td>
                    <td className="p-4 text-center">
                      <span className={`inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${mb.ativo ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                        {mb.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center justify-end gap-3">
                        <button 
                          onClick={() => handleToggleAtivo(mb.id, mb.ativo)}
                          className="text-neutral-400 hover:text-white transition-colors text-xs font-bold uppercase"
                        >
                          {mb.ativo ? 'Desativar' : 'Ativar'}
                        </button>
                        <button 
                          onClick={() => openModal(mb)}
                          className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase"
                        >
                          Editar
                        </button>
                        <button 
                          onClick={() => handleDelete(mb.id)}
                          className="text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase"
                        >
                          Excluir
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden flex flex-col divide-y divide-white/5">
              {motoboys.map((mb) => (
                <div key={`mob-${mb.id}`} className={`p-4 flex flex-col gap-3 transition-all duration-300 ${deletingId === mb.id ? 'opacity-0 scale-95' : 'opacity-100'}`}>
                  <div className="flex justify-between items-center">
                    <span className="font-medium text-white text-base">{mb.nome}</span>
                    <button 
                      onClick={() => handleToggleAtivo(mb.id, mb.ativo)}
                      className={`inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${mb.ativo ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}
                    >
                      {mb.ativo ? 'Ativo' : 'Inativo'}
                    </button>
                  </div>
                  
                  <span className="text-sm text-neutral-400">{mb.telefone || '-'}</span>

                  <div className="flex items-center justify-end gap-2 border-t border-white/5 pt-3 mt-1">
                    <button 
                      onClick={() => openModal(mb)}
                      className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-cyan-neon/30 rounded-lg flex-1 text-center"
                    >
                      Editar
                    </button>
                    <button 
                      onClick={() => handleDelete(mb.id)}
                      className="text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-red-500/30 rounded-lg"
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

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-eerie-black border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <button 
              onClick={closeModal}
              className="absolute top-4 right-4 text-neutral-500 hover:text-white transition-colors"
            >
              ✕
            </button>
            <h3 className="text-xl font-display font-black uppercase tracking-wider mb-6">
              {editItem ? 'Editar Motoboy' : 'Novo Motoboy'}
            </h3>
            
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Nome Completo</label>
                <input 
                  type="text" 
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                  required
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">WhatsApp</label>
                <input 
                  type="text" 
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                  placeholder="(21) 99999-9999"
                />
              </div>

              <button 
                type="submit" 
                disabled={isSubmitting}
                className="mt-4 w-full bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Salvando...' : 'Salvar Motoboy'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Motoboys;
