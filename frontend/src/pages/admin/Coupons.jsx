import { useState, useEffect } from 'react';
import api from '../../services/api';
import { Trash2, Edit2, CheckCircle, XCircle, Ticket } from 'lucide-react';

const Coupons = () => {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  // Form states
  const [codigo, setCodigo] = useState('');
  const [porcentagemDesconto, setPorcentagemDesconto] = useState('');
  const [validade, setValidade] = useState('');
  const [ativo, setAtivo] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchCoupons();
  }, []);

  const fetchCoupons = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/coupons');
      if (data) setCoupons(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const payload = {
        codigo: codigo.toUpperCase(),
        porcentagem_desconto: parseInt(porcentagemDesconto, 10),
        ativo,
        validade: validade ? new Date(validade).toISOString() : null
      };

      if (editItem) {
        await api.put(`/admin/coupons/${editItem.id}`, payload);
      } else {
        await api.post('/admin/coupons', payload);
      }

      closeModal();
      fetchCoupons();
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar cupom: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleAtivo = async (id, currentStatus) => {
    const target = coupons.find((c) => c.id === id);
    if (!target) return;
    await api.put(`/admin/coupons/${id}`, {
      codigo: target.codigo,
      porcentagem_desconto: target.porcentagem_desconto,
      ativo: !currentStatus,
      validade: target.validade || null,
    });
    fetchCoupons();
  };

  const handleDelete = async (id) => {
    if (window.confirm('Tem certeza que deseja excluir este cupom permanentemente?')) {
      await api.delete(`/admin/coupons/${id}`);
      fetchCoupons();
    }
  };

  const openModal = (item = null) => {
    setEditItem(item);
    setCodigo(item ? item.codigo : '');
    setPorcentagemDesconto(item ? item.porcentagem_desconto : '');
    setValidade(item && item.validade ? new Date(item.validade).toISOString().split('T')[0] : '');
    setAtivo(item ? item.ativo : true);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditItem(null);
    setCodigo('');
    setPorcentagemDesconto('');
    setValidade('');
    setAtivo(true);
  };

  const isExpired = (validadeDate) => {
    if (!validadeDate) return false;
    // Removemos o time portion para comparar apenas dias
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const validUntil = new Date(validadeDate);
    validUntil.setHours(0, 0, 0, 0);
    return validUntil < today;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2 flex items-center gap-3">
            <Ticket className="text-cyan-neon" /> Cupons de Desconto
          </h2>
          <p className="text-neutral-400">Crie regras e validades para cupons da loja.</p>
        </div>
        <button 
          onClick={() => openModal()}
          className="w-full md:w-auto bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors text-center"
        >
          + Criar Cupom
        </button>
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando cupons...</div>
        ) : coupons.length === 0 ? (
          <div className="p-8 text-center text-neutral-500">Nenhum cupom cadastrado.</div>
        ) : (
          <div className="flex-1">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-white/5 border-b border-white/5 text-neutral-400 text-xs uppercase tracking-widest">
                  <th className="p-4 font-medium">Código</th>
                  <th className="p-4 font-medium text-center">Desconto</th>
                  <th className="p-4 font-medium text-center">Validade</th>
                  <th className="p-4 font-medium text-center">Status</th>
                  <th className="p-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {coupons.map((cupom) => {
                  const expired = isExpired(cupom.validade);
                  return (
                    <tr key={cupom.id} className="hover:bg-white/2 transition-colors">
                      <td className="p-4">
                        <span className="font-bold font-display text-lg text-cyan-neon uppercase tracking-wider">{cupom.codigo}</span>
                      </td>
                      <td className="p-4 text-center">
                        <span className="font-bold text-white text-base">{cupom.porcentagem_desconto}%</span>
                      </td>
                      <td className="p-4 text-center">
                        {cupom.validade ? (
                          <span className={`text-sm font-medium ${expired ? 'text-red-500 line-through' : 'text-zinc-400'}`}>
                            {new Date(cupom.validade).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}
                            {expired && <span className="text-[10px] uppercase tracking-wider ml-2 block">(Expirado)</span>}
                          </span>
                        ) : (
                          <span className="text-sm text-zinc-500">Eterno</span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        <button 
                          onClick={() => handleToggleAtivo(cupom.id, cupom.ativo)}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${
                            cupom.ativo 
                              ? 'bg-green-500/10 text-green-500 hover:bg-green-500/20' 
                              : 'bg-red-500/10 text-red-500 hover:bg-red-500/20'
                          }`}
                        >
                          {cupom.ativo ? <CheckCircle size={12} /> : <XCircle size={12} />}
                          {cupom.ativo ? 'Ativo' : 'Inativo'}
                        </button>
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button 
                            onClick={() => openModal(cupom)}
                            className="text-cyan-neon hover:text-cyan-400 transition-colors p-2 rounded-lg hover:bg-cyan-neon/10"
                            title="Editar"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button 
                            onClick={() => handleDelete(cupom.id)}
                            className="text-red-500 hover:text-red-400 transition-colors p-2 rounded-lg hover:bg-red-500/10"
                            title="Excluir"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden flex flex-col divide-y divide-white/5">
              {coupons.map((cupom) => {
                const expired = isExpired(cupom.validade);
                return (
                  <div key={`mob-${cupom.id}`} className="p-4 flex flex-col gap-3">
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-bold font-display text-lg text-cyan-neon uppercase tracking-wider">{cupom.codigo}</span>
                      <span className="font-bold text-white text-lg bg-white/10 px-2 py-0.5 rounded-md">{cupom.porcentagem_desconto}%</span>
                    </div>

                    <div className="flex justify-between items-center bg-white/5 p-3 rounded-lg">
                      <div className="flex flex-col">
                        <span className="text-[10px] text-neutral-400 uppercase">Validade</span>
                        {cupom.validade ? (
                          <span className={`text-sm font-medium ${expired ? 'text-red-500 line-through' : 'text-zinc-300'}`}>
                            {new Date(cupom.validade).toLocaleDateString('pt-BR', {timeZone: 'UTC'})}
                            {expired && <span className="text-[10px] uppercase tracking-wider ml-1">(Expirado)</span>}
                          </span>
                        ) : (
                          <span className="text-sm text-zinc-300">Eterno</span>
                        )}
                      </div>
                      
                      <button 
                        onClick={() => handleToggleAtivo(cupom.id, cupom.ativo)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${
                          cupom.ativo 
                            ? 'bg-green-500/10 text-green-500' 
                            : 'bg-red-500/10 text-red-500'
                        }`}
                      >
                        {cupom.ativo ? <CheckCircle size={12} /> : <XCircle size={12} />}
                        {cupom.ativo ? 'Ativo' : 'Inativo'}
                      </button>
                    </div>

                    <div className="flex items-center justify-end gap-2 mt-2 border-t border-white/5 pt-3">
                      <button 
                        onClick={() => openModal(cupom)}
                        className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-cyan-neon/30 rounded-lg flex-1 text-center flex items-center justify-center gap-2"
                      >
                        <Edit2 size={14} /> Editar
                      </button>
                      <button 
                        onClick={() => handleDelete(cupom.id)}
                        className="text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-red-500/30 rounded-lg"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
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
              {editItem ? 'Editar Cupom' : 'Novo Cupom'}
            </h3>
            
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Código do Cupom *</label>
                <input 
                  type="text" 
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/\s/g, ''))}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors uppercase font-bold"
                  placeholder="Ex: VAIPER10"
                  required
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Desconto (%) *</label>
                <input 
                  type="number" 
                  min="1"
                  max="100"
                  value={porcentagemDesconto}
                  onChange={(e) => setPorcentagemDesconto(e.target.value)}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                  placeholder="Ex: 15"
                  required
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Data de Validade (Opcional)</label>
                <input 
                  type="date" 
                  value={validade}
                  onChange={(e) => setValidade(e.target.value)}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors [color-scheme:dark]"
                />
                <span className="text-xs text-zinc-500">Deixe em branco para um cupom que nunca expira. A expiração ocorre as 00:00 da data selecionada.</span>
              </div>

              <div className="flex items-center justify-between mt-2 p-4 bg-surface-dark rounded-xl border border-white/5">
                <div>
                  <h4 className="text-sm font-bold text-white">Status do Cupom</h4>
                  <p className="text-xs text-zinc-400">Ative ou desative o uso imediatamente.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" className="sr-only peer" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
                  <div className="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-neon"></div>
                </label>
              </div>

              <button 
                type="submit" 
                disabled={isSubmitting}
                className="mt-4 w-full bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Salvando...' : 'Salvar Cupom'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Coupons;
