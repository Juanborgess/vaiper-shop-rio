import React, { useState, useEffect } from 'react';
import supabase from '../../supabaseClient';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { GripVertical, Edit2, Trash2, Plus } from 'lucide-react';

const Categories = () => {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [nome, setNome] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('categorias')
      .select('*, produtos(count)')
      .order('ordem', { ascending: true });
      
    if (data) setCategories(data);
    setLoading(false);
  };

  const handleDragEnd = async (result) => {
    if (!result.destination) return;
    
    const items = Array.from(categories);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);
    
    // Update local state immediately for fast feedback
    setCategories(items);
    
    // Prepare bulk update array for Supabase
    const updates = items.map((item, index) => ({
      id: item.id,
      nome: item.nome,
      ordem: index
    }));
    
    const { error } = await supabase.from('categorias').upsert(updates);
    if (error) {
      alert('Erro ao salvar a nova ordem.');
      fetchCategories(); // revert to db state
    }
  };

  const openModal = (item = null) => {
    setEditItem(item);
    setNome(item ? item.nome : '');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditItem(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    
    try {
      const nomeFormatado = nome.trim();
      
      // Validação de duplicidade
      const exists = categories.find(c => c.nome.toLowerCase() === nomeFormatado.toLowerCase() && (!editItem || c.id !== editItem.id));
      if (exists) {
        alert('Já existe uma categoria com este nome.');
        setIsSubmitting(false);
        return;
      }
      
      if (editItem) {
        // Update category name
        const { error } = await supabase.from('categorias').update({ nome: nomeFormatado }).eq('id', editItem.id);
        if (error) throw error;
        
        // Update backward compatible column in produtos
        await supabase.from('produtos').update({ categoria: nomeFormatado }).eq('categoria_id', editItem.id);
        
      } else {
        const { error } = await supabase.from('categorias').insert([{ 
          nome: nomeFormatado, 
          ordem: categories.length 
        }]);
        if (error) throw error;
      }
      
      closeModal();
      fetchCategories();
    } catch (err) {
      alert('Erro ao salvar categoria: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (item) => {
    if (item.produtos[0].count > 0) {
      alert(`Não é possível excluir. Existem ${item.produtos[0].count} produto(s) vinculados a esta categoria. Mova-os primeiro.`);
      return;
    }
    
    if (window.confirm(`Tem certeza que deseja excluir a categoria "${item.nome}"?`)) {
      const { error } = await supabase.from('categorias').delete().eq('id', item.id);
      if (error) {
        alert('Erro ao excluir categoria.');
      } else {
        fetchCategories();
      }
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2">Categorias</h2>
          <p className="text-neutral-400">Gerencie as categorias e arraste para reordená-las no site.</p>
        </div>
        <button 
          onClick={() => openModal()}
          className="bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors flex items-center gap-2"
        >
          <Plus size={18} /> Nova Categoria
        </button>
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden flex flex-col p-4 md:p-6">
        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando categorias...</div>
        ) : (
          <DragDropContext onDragEnd={handleDragEnd}>
            <Droppable droppableId="categories-list">
              {(provided) => (
                <div 
                  {...provided.droppableProps} 
                  ref={provided.innerRef}
                  className="space-y-3"
                >
                  {categories.map((cat, index) => (
                    <Draggable key={cat.id} draggableId={cat.id} index={index}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          className={`flex items-center justify-between bg-surface-dark border ${snapshot.isDragging ? 'border-cyan-neon shadow-[0_0_15px_rgba(0,229,255,0.2)]' : 'border-white/10'} rounded-xl p-4 transition-colors`}
                        >
                          <div className="flex items-center gap-4">
                            <div 
                              {...provided.dragHandleProps} 
                              className="text-neutral-500 hover:text-white cursor-grab active:cursor-grabbing p-2 -ml-2 rounded-lg hover:bg-white/5 transition-colors"
                            >
                              <GripVertical size={20} />
                            </div>
                            <div>
                              <h3 className="font-bold text-white text-lg">{cat.nome}</h3>
                              <span className="text-xs text-neutral-400">{cat.produtos[0].count} produto(s)</span>
                            </div>
                          </div>
                          
                          <div className="flex gap-2">
                            <button 
                              onClick={() => openModal(cat)}
                              className="p-2 text-cyan-neon hover:bg-cyan-neon/10 rounded-lg transition-colors"
                              title="Editar Categoria"
                            >
                              <Edit2 size={18} />
                            </button>
                            <button 
                              onClick={() => handleDelete(cat)}
                              className={`p-2 rounded-lg transition-colors ${cat.produtos[0].count > 0 ? 'text-neutral-600 cursor-not-allowed' : 'text-red-500 hover:bg-red-500/10'}`}
                              title={cat.produtos[0].count > 0 ? "Não é possível excluir categorias com produtos" : "Excluir Categoria"}
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        )}
        
        {!loading && categories.length === 0 && (
          <div className="text-center p-8 text-neutral-500">
            Nenhuma categoria cadastrada.
          </div>
        )}
      </div>

      {/* Modal CRUD */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-eerie-black border border-white/10 rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <button onClick={closeModal} className="absolute top-4 right-4 text-neutral-500 hover:text-white transition-colors">✕</button>
            <h3 className="text-xl font-display font-black uppercase tracking-wider mb-6">
              {editItem ? 'Editar Categoria' : 'Nova Categoria'}
            </h3>
            
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Nome da Categoria</label>
                <input 
                  type="text" 
                  value={nome} 
                  onChange={(e) => setNome(e.target.value)} 
                  required 
                  autoFocus
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" 
                />
              </div>

              <div className="pt-4 border-t border-white/10 mt-2">
                <button type="submit" disabled={isSubmitting} className="w-full bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50">
                  {isSubmitting ? 'Salvando...' : 'Salvar Categoria'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Categories;
