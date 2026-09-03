import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, Save, GripVertical } from 'lucide-react';
import supabase from '../../supabaseClient';

const VariationsModal = ({ product, onClose, onRefresh }) => {
  const [variacoes, setVariacoes] = useState([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    // Clone para nãomutar a prop original acidentalmente
    setVariacoes(product.variacoes ? JSON.parse(JSON.stringify(product.variacoes)) : []);
  }, [product]);

  const handleAddGroup = () => {
    const newGroup = {
      id: 'grupo_' + Date.now(),
      titulo: 'Novo Grupo de Opções',
      obrigatorio: false,
      min: 0,
      max: 1,
      opcoes: []
    };
    setVariacoes([...variacoes, newGroup]);
  };

  const handleRemoveGroup = (groupId) => {
    if (window.confirm('Excluir este grupo inteiro de opções?')) {
      setVariacoes(variacoes.filter(g => g.id !== groupId));
    }
  };

  const handleGroupChange = (groupId, field, value) => {
    setVariacoes(variacoes.map(g => {
      if (g.id === groupId) {
        const updated = { ...g, [field]: value };
        // Auto-adjust min if not obrigatorio
        if (field === 'obrigatorio' && !value) updated.min = 0;
        if (field === 'obrigatorio' && value && updated.min === 0) updated.min = 1;
        return updated;
      }
      return g;
    }));
  };

  const handleAddOption = (groupId) => {
    setVariacoes(variacoes.map(g => {
      if (g.id === groupId) {
        return {
          ...g,
          opcoes: [...g.opcoes, {
            id: 'op_' + Date.now(),
            nome: 'Nova Opção',
            adicional: 0,
            ativo: true
          }]
        };
      }
      return g;
    }));
  };

  const handleRemoveOption = (groupId, optionId) => {
    setVariacoes(variacoes.map(g => {
      if (g.id === groupId) {
        return { ...g, opcoes: g.opcoes.filter(o => o.id !== optionId) };
      }
      return g;
    }));
  };

  const handleOptionChange = (groupId, optionId, field, value) => {
    setVariacoes(variacoes.map(g => {
      if (g.id === groupId) {
        return {
          ...g,
          opcoes: g.opcoes.map(o => {
            if (o.id === optionId) {
              return { ...o, [field]: value };
            }
            return o;
          })
        };
      }
      return g;
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('produtos')
        .update({ variacoes })
        .eq('id', product.id);

      if (error) throw error;
      
      onRefresh(); // fetch products again in parent
      onClose();
    } catch (err) {
      alert('Erro ao salvar as variações: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="bg-eerie-black border border-white/10 rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-white/10 shrink-0">
          <div>
            <h3 className="text-xl font-display font-black uppercase tracking-wider text-white">
              Variações e Opções
            </h3>
            <p className="text-zinc-400 text-sm mt-1">Configurando opções para: <span className="text-cyan-neon font-bold">{product.nome}</span></p>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-white transition-colors p-2 bg-white/5 rounded-full hover:bg-white/10">
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar bg-[#0A0A0A]">
          {variacoes.length === 0 ? (
            <div className="text-center py-12 bg-white/5 rounded-xl border border-dashed border-white/10">
              <p className="text-zinc-400 mb-4">Nenhum grupo de opções criado ainda.</p>
              <button 
                onClick={handleAddGroup}
                className="bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors inline-flex items-center gap-2"
              >
                <Plus size={18} /> Criar Primeiro Grupo
              </button>
            </div>
          ) : (
            variacoes.map((group, groupIndex) => (
              <div key={group.id} className="bg-surface-dark border border-white/10 rounded-2xl overflow-hidden shadow-lg">
                
                {/* Group Header */}
                <div className="bg-white/5 p-5 border-b border-white/10 flex flex-col md:flex-row gap-4 justify-between md:items-center">
                  <div className="flex-1 space-y-3">
                    <input 
                      type="text" 
                      value={group.titulo} 
                      onChange={(e) => handleGroupChange(group.id, 'titulo', e.target.value)}
                      className="w-full bg-transparent border-b border-white/20 text-white font-display font-bold text-lg focus:outline-none focus:border-cyan-neon pb-1 placeholder:text-zinc-600"
                      placeholder="Nome do grupo. Ex: Escolha os Sabores"
                    />
                    
                    <div className="flex flex-wrap items-center gap-4 text-sm">
                      <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input 
                          type="checkbox" 
                          checked={group.obrigatorio} 
                          onChange={(e) => handleGroupChange(group.id, 'obrigatorio', e.target.checked)}
                          className="accent-cyan-neon w-4 h-4"
                        />
                        Obrigatório
                      </label>

                      <div className="flex items-center gap-2">
                        <span className="text-zinc-400">Mínimo:</span>
                        <input 
                          type="number" 
                          min="0"
                          value={group.min} 
                          onChange={(e) => handleGroupChange(group.id, 'min', parseInt(e.target.value) || 0)}
                          className="w-16 bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-center focus:outline-none focus:border-cyan-neon"
                          disabled={!group.obrigatorio}
                        />
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <span className="text-zinc-400">Máximo:</span>
                        <input 
                          type="number" 
                          min="1"
                          value={group.max} 
                          onChange={(e) => handleGroupChange(group.id, 'max', parseInt(e.target.value) || 1)}
                          className="w-16 bg-black/50 border border-white/10 rounded px-2 py-1 text-white text-center focus:outline-none focus:border-cyan-neon"
                        />
                      </div>
                    </div>
                  </div>
                  
                  <button 
                    onClick={() => handleRemoveGroup(group.id)}
                    className="text-red-500 hover:text-red-400 hover:bg-red-500/10 p-2 rounded-lg transition-colors flex shrink-0 self-start md:self-center"
                    title="Excluir Grupo"
                  >
                    <Trash2 size={20} />
                  </button>
                </div>

                {/* Group Options List */}
                <div className="p-5 space-y-3">
                  <div className="grid grid-cols-[auto_1fr_100px_80px_auto] gap-4 text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2 px-2">
                    <div></div>
                    <div>Nome da Opção</div>
                    <div className="text-center">+ Valor (R$)</div>
                    <div className="text-center">Status</div>
                    <div></div>
                  </div>

                  {group.opcoes.map((option, optIndex) => (
                    <div key={option.id} className={`grid grid-cols-[auto_1fr_100px_80px_auto] gap-4 items-center bg-black/30 p-2 rounded-xl border transition-colors ${option.ativo ? 'border-white/5' : 'border-red-500/30 bg-red-500/5'}`}>
                      <div className="text-zinc-600 cursor-move pl-2"><GripVertical size={16} /></div>
                      
                      <input 
                        type="text" 
                        value={option.nome} 
                        onChange={(e) => handleOptionChange(group.id, option.id, 'nome', e.target.value)}
                        className="bg-transparent border-b border-white/10 text-white text-sm focus:outline-none focus:border-cyan-neon pb-1 w-full"
                        placeholder="Ex: Uva Ice"
                      />
                      
                      <input 
                        type="number"
                        step="0.01"
                        value={option.adicional} 
                        onChange={(e) => handleOptionChange(group.id, option.id, 'adicional', parseFloat(e.target.value) || 0)}
                        className="bg-transparent border-b border-white/10 text-cyan-neon text-sm focus:outline-none focus:border-cyan-neon pb-1 w-full text-center"
                        placeholder="0.00"
                      />

                      <button
                        onClick={() => handleOptionChange(group.id, option.id, 'ativo', !option.ativo)}
                        className={`text-xs font-bold px-2 py-1 rounded w-full text-center transition-colors ${option.ativo ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30' : 'bg-red-500/20 text-red-400 hover:bg-red-500/30'}`}
                      >
                        {option.ativo ? 'ON' : 'OFF'}
                      </button>

                      <button 
                        onClick={() => handleRemoveOption(group.id, option.id)}
                        className="text-zinc-500 hover:text-red-500 p-2"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ))}

                  <button 
                    onClick={() => handleAddOption(group.id)}
                    className="mt-4 text-xs font-bold uppercase tracking-wider text-cyan-neon hover:text-white transition-colors flex items-center gap-1 bg-cyan-neon/10 hover:bg-white/10 px-4 py-2 rounded-lg"
                  >
                    <Plus size={14} /> Adicionar Opção
                  </button>
                </div>
              </div>
            ))
          )}

          {variacoes.length > 0 && (
            <button 
              onClick={handleAddGroup}
              className="w-full border-2 border-dashed border-white/10 text-zinc-400 hover:text-white hover:border-white/30 rounded-2xl py-6 font-bold uppercase tracking-widest text-sm flex items-center justify-center gap-2 transition-all"
            >
              <Plus size={18} /> Novo Grupo de Opções
            </button>
          )}

        </div>

        {/* Footer */}
        <div className="p-6 border-t border-white/10 shrink-0 bg-eerie-black flex justify-end gap-4 rounded-b-2xl">
          <button 
            onClick={onClose}
            className="px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm text-zinc-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            Cancelar
          </button>
          <button 
            onClick={handleSave}
            disabled={isSaving}
            className="bg-cyan-neon text-eerie-black px-8 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            {isSaving ? 'Salvando...' : <><Save size={18} /> Salvar Opções</>}
          </button>
        </div>

      </div>
    </div>
  );
};

export default VariationsModal;
