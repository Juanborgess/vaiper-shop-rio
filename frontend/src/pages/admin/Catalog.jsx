import React, { useState, useEffect } from 'react';
import supabase from '../../supabaseClient';
import VariationsModal from './VariationsModal';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { GripVertical } from 'lucide-react';

const Catalog = () => {
  const [produtos, setProdutos] = useState([]);
  const [categoriasLista, setCategoriasLista] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  
  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  
  // Variations Modal states
  const [isVariationsModalOpen, setIsVariationsModalOpen] = useState(false);
  const [variationsItem, setVariationsItem] = useState(null);
  
  // Form states
  const [nome, setNome] = useState('');
  const [categoria, setCategoria] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [valorPromocional, setValorPromocional] = useState('');
  const [puffs, setPuffs] = useState('');
  const [badge, setBadge] = useState('');
  const [imagemFile, setImagemFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    
    // 1. Fetch categories
    const { data: catData } = await supabase
      .from('categorias')
      .select('*')
      .order('ordem', { ascending: true });
      
    if (catData) setCategoriasLista(catData);

    // 2. Fetch products
    const { data, error } = await supabase
      .from('produtos')
      .select('*')
      .order('ordem', { ascending: true })
      .order('created_at', { ascending: false });
      
    if (data) setProdutos(data);
    
    setLoading(false);
  };

  const handleToggleAtivo = async (id, currentStatus) => {
    await supabase.from('produtos').update({ ativo: !currentStatus }).eq('id', id);
    fetchData();
  };

  const handleDelete = async (id) => {
    if (window.confirm('Tem certeza que deseja excluir este produto?')) {
      setDeletingId(id);
      await new Promise(r => setTimeout(r, 350));
      
      const prodToDelete = produtos.find(p => p.id === id);
      
      const { error } = await supabase.from('produtos').delete().eq('id', id);
      setDeletingId(null);
      
      if (error) {
        alert('Não foi possível excluir o produto. Ele provavelmente já faz parte de um pedido existente. Por favor, desative-o clicando no botão "Em Estoque".');
      } else {
        // Delete image from storage if exists
        if (prodToDelete && prodToDelete.imagem_url) {
          try {
            const fileName = prodToDelete.imagem_url.split('/').pop();
            await supabase.storage.from('produtos').remove([fileName]);
          } catch (e) {
            console.error("Erro ao deletar imagem antiga do storage:", e);
          }
        }
        fetchData();
      }
    }
  };

  const uploadImage = async (file) => {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}_prod.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('produtos')
      .upload(fileName, file);

    if (uploadError) throw uploadError;

    const { data } = supabase.storage
      .from('produtos')
      .getPublicUrl(fileName);

    return data.publicUrl;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!categoria) {
      alert("Por favor, selecione uma categoria.");
      return;
    }
    
    setIsSubmitting(true);

    try {
      // 1. Validação
      const nomeFormatado = nome.trim().toLowerCase();
      let hasExactMatch = false;

      produtos.forEach(p => {
        if (editItem && p.id === editItem.id) return;
        if (p.nome.trim().toLowerCase() === nomeFormatado) {
          hasExactMatch = true;
        }
      });

      if (hasExactMatch) {
        alert('ERRO: Já existe um produto cadastrado EXATAMENTE com esse nome no sistema. Adicione opções a ele em vez de criar um novo.');
        setIsSubmitting(false);
        return;
      }

      let imagem_url = editItem ? editItem.imagem_url : '';

      if (imagemFile) {
        imagem_url = await uploadImage(imagemFile);
        
        // Se já existia uma imagem antiga, vamos apagá-la do storage para otimizar espaço
        if (editItem && editItem.imagem_url) {
          try {
            const oldFileName = editItem.imagem_url.split('/').pop();
            await supabase.storage.from('produtos').remove([oldFileName]);
          } catch (e) {
            console.error("Erro ao limpar imagem antiga:", e);
          }
        }
      }

      const catObj = categoriasLista.find(c => c.nome === categoria);

      const payload = {
        nome,
        categoria, // mantido por retrocompatibilidade
        categoria_id: catObj ? catObj.id : null,
        descricao,
        valor: parseFloat(valor.replace(',', '.')),
        valor_promocional: valorPromocional ? parseFloat(valorPromocional.replace(',', '.')) : null,
        puffs: puffs ? parseInt(puffs) : null,
        badge: badge || null,
        imagem_url
      };

      if (editItem) {
        await supabase.from('produtos').update(payload).eq('id', editItem.id);
        closeModal();
        fetchData();
      } else {
        payload.ativo = true;
        // Pega a ordem máxima atual da categoria para colocar o item no final
        const itemsInCat = produtos.filter(p => p.categoria === categoria);
        payload.ordem = itemsInCat.length;
        
        const { data: newProd, error: insertErr } = await supabase.from('produtos').insert([payload]).select().single();
        
        if (insertErr) throw insertErr;
        
        closeModal();
        fetchData();
        
        openVariationsModal(newProd);
      }

    } catch (err) {
      alert('Erro ao salvar produto: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDragEnd = async (result) => {
    const { source, destination } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    const sourceCat = source.droppableId;
    const destCat = destination.droppableId;
    
    const newProdutos = [...produtos];
    
    // Get items of source category
    const sourceItems = newProdutos.filter(p => (p.categoria || 'SEM CATEGORIA') === sourceCat).sort((a,b) => (a.ordem || 0) - (b.ordem || 0));
    
    if (sourceCat === destCat) {
      // Reordering within the same category
      const [movedItem] = sourceItems.splice(source.index, 1);
      sourceItems.splice(destination.index, 0, movedItem);
      
      // Update the state
      sourceItems.forEach((item, index) => {
        const prod = newProdutos.find(p => p.id === item.id);
        if (prod) prod.ordem = index;
      });
      setProdutos(newProdutos);
      
      // DB Updates
      const updates = sourceItems.map((item, idx) => ({ id: item.id, ordem: idx }));
      for (const u of updates) {
        await supabase.from('produtos').update({ ordem: u.ordem }).eq('id', u.id);
      }
    } else {
      // Moving to a different category
      const destItems = newProdutos.filter(p => (p.categoria || 'SEM CATEGORIA') === destCat).sort((a,b) => (a.ordem || 0) - (b.ordem || 0));
      
      const [movedItem] = sourceItems.splice(source.index, 1);
      
      // Update its category visually
      movedItem.categoria = destCat;
      const destCatObj = categoriasLista.find(c => c.nome === destCat);
      movedItem.categoria_id = destCatObj ? destCatObj.id : null;
      
      destItems.splice(destination.index, 0, movedItem);
      
      // Reassign order
      sourceItems.forEach((item, idx) => {
         const prod = newProdutos.find(p => p.id === item.id);
         if (prod) prod.ordem = idx;
      });
      destItems.forEach((item, idx) => {
         const prod = newProdutos.find(p => p.id === item.id);
         if (prod) prod.ordem = idx;
      });
      
      setProdutos(newProdutos);
      
      // DB Updates for moved item
      await supabase.from('produtos').update({ 
        categoria: destCat,
        categoria_id: destCatObj ? destCatObj.id : null,
        ordem: destination.index
      }).eq('id', movedItem.id);
      
      // Update others in destination
      for (let i = 0; i < destItems.length; i++) {
        if (destItems[i].id !== movedItem.id) {
           await supabase.from('produtos').update({ ordem: i }).eq('id', destItems[i].id);
        }
      }
      
      // Update others in source
      for (let i = 0; i < sourceItems.length; i++) {
        await supabase.from('produtos').update({ ordem: i }).eq('id', sourceItems[i].id);
      }
    }
  };

  const openModal = (item = null) => {
    setEditItem(item);
    setNome(item ? item.nome : '');
    setCategoria(item ? item.categoria : '');
    setDescricao(item ? item.descricao || '' : '');
    setValor(item ? String(item.valor) : '');
    setValorPromocional(item && item.valor_promocional ? String(item.valor_promocional) : '');
    setPuffs(item && item.puffs ? String(item.puffs) : '');
    setBadge(item ? item.badge || '' : '');
    setImagemFile(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditItem(null);
  };

  const openVariationsModal = (item) => {
    setVariationsItem(item);
    setIsVariationsModalOpen(true);
  };

  const closeVariationsModal = () => {
    setIsVariationsModalOpen(false);
    setVariationsItem(null);
  };

  const searchLower = search.toLowerCase();
  const isSearchActive = searchLower.trim().length > 0;
  const filteredProdutos = produtos.filter(p => {
    const n = p.nome ? p.nome.toLowerCase() : '';
    const c = p.categoria ? p.categoria.toLowerCase() : '';
    const d = p.descricao ? p.descricao.toLowerCase() : '';
    return n.includes(searchLower) || c.includes(searchLower) || d.includes(searchLower);
  });

  const groupedProdutos = filteredProdutos.reduce((acc, produto) => {
    const cat = produto.categoria || 'SEM CATEGORIA';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(produto);
    return acc;
  }, {});

  // Sort categories by DB ordem
  const sortedCategories = Object.keys(groupedProdutos).sort((a, b) => {
    const catA = categoriasLista.find(c => c.nome === a);
    const catB = categoriasLista.find(c => c.nome === b);
    const orderA = catA ? catA.ordem : 999;
    const orderB = catB ? catB.ordem : 999;
    return orderA - orderB;
  });

  // Sort products within categories by DB ordem
  sortedCategories.forEach(cat => {
    groupedProdutos[cat].sort((a, b) => {
       const orderA = a.ordem !== undefined ? a.ordem : 999;
       const orderB = b.ordem !== undefined ? b.ordem : 999;
       if (orderA !== orderB) return orderA - orderB;
       return (a.nome || '').localeCompare(b.nome || '');
    });
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2">Catálogo</h2>
          <p className="text-neutral-400">Gerencie seu estoque e arraste produtos para reordená-los.</p>
        </div>
        <button 
          onClick={() => openModal()}
          className="bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors"
        >
          + Novo Produto
        </button>
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden flex flex-col">
        <div className="p-4 border-b border-white/5">
          <input 
            type="text"
            placeholder="Buscar por nome ou categoria..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
          />
          {isSearchActive && (
            <p className="text-xs text-amber-500 mt-2 font-medium">⚠️ A ordenação (arrastar e soltar) é desativada enquanto você está buscando.</p>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando catálogo...</div>
        ) : (
          <div className="flex-1">
            <DragDropContext onDragEnd={handleDragEnd}>
              {/* Desktop Grid View (Replaces Table to fix Drag & Drop offset bug) */}
              <div className="hidden md:block overflow-x-auto">
                <div className="min-w-[900px] flex flex-col text-left">
                  {/* Header */}
                  <div className="grid grid-cols-[50px_80px_2.5fr_1.5fr_1.5fr_120px_200px] items-center bg-white/5 border-b border-white/5 text-neutral-400 text-sm uppercase tracking-widest">
                    <div className="p-4 font-medium"></div>
                    <div className="p-4 font-medium">Foto</div>
                    <div className="p-4 font-medium">Nome</div>
                    <div className="p-4 font-medium">Categoria</div>
                    <div className="p-4 font-medium">Preço (R$)</div>
                    <div className="p-4 font-medium text-center">Estoque</div>
                    <div className="p-4 font-medium text-right">Ações</div>
                  </div>
                  
                  {sortedCategories.map(categoria => (
                    <Droppable key={`desktop-${categoria}`} droppableId={categoria}>
                      {(provided) => (
                        <div ref={provided.innerRef} {...provided.droppableProps} className="flex flex-col divide-y divide-white/5">
                          <div className="bg-[#141414] p-4 font-bold font-display text-cyan-neon uppercase tracking-wider text-sm border-b border-white/5">
                            {categoria}
                          </div>
                          
                          {groupedProdutos[categoria].map((p, index) => (
                            <Draggable key={p.id} draggableId={p.id} index={index} isDragDisabled={isSearchActive}>
                              {(provided, snapshot) => (
                                <div 
                                  ref={provided.innerRef} 
                                  {...provided.draggableProps}
                                  className={`grid grid-cols-[50px_80px_2.5fr_1.5fr_1.5fr_120px_200px] items-center transition-colors ${snapshot.isDragging ? 'bg-white/10 shadow-[0_0_15px_rgba(0,229,255,0.1)] z-50 rounded-lg border border-cyan-neon/30' : deletingId === p.id ? 'opacity-0 scale-95' : !p.ativo ? 'opacity-50 hover:bg-white/2' : 'hover:bg-white/2'}`}
                                >
                                  <div className="p-4 flex items-center justify-center">
                                    <div 
                                      {...provided.dragHandleProps} 
                                      className={`p-1 rounded transition-colors ${isSearchActive ? 'text-neutral-700 cursor-not-allowed' : 'text-neutral-500 hover:text-white cursor-grab active:cursor-grabbing hover:bg-white/5'}`}
                                      title={isSearchActive ? "Ordenação desativada durante a busca" : "Arraste para reordenar"}
                                    >
                                      <GripVertical size={18} />
                                    </div>
                                  </div>
                                  <div className="p-4 flex items-center">
                                    {p.imagem_url ? (
                                      <img src={p.imagem_url} alt={p.nome} className="w-12 h-12 object-cover rounded-md bg-surface-dark" loading="lazy" decoding="async" />
                                    ) : (
                                      <div className="w-12 h-12 bg-white/5 rounded-md flex items-center justify-center text-xs text-neutral-500">S/F</div>
                                    )}
                                  </div>
                                  <div className="p-4 font-bold text-white max-w-xs truncate" title={p.nome}>{p.nome}</div>
                                  <div className="p-4 text-sm text-neutral-400 uppercase truncate" title={p.categoria}>{p.categoria}</div>
                                  <div className="p-4">
                                    <div className="flex flex-col">
                                      <span className="font-bold text-cyan-neon">R$ {Number(p.valor).toFixed(2).replace('.', ',')}</span>
                                      {p.valor_promocional && (
                                        <span className="text-xs text-green-400">Promo: R$ {Number(p.valor_promocional).toFixed(2).replace('.', ',')}</span>
                                      )}
                                    </div>
                                  </div>
                                  <div className="p-4 flex items-center justify-center">
                                    <button 
                                      onClick={() => handleToggleAtivo(p.id, p.ativo)}
                                      className={`inline-flex items-center px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${p.ativo ? 'bg-green-500/10 text-green-500 hover:bg-green-500/20' : 'bg-neutral-500/10 text-neutral-500 hover:bg-neutral-500/20'}`}
                                    >
                                      {p.ativo ? 'Em Estoque' : 'Esgotado'}
                                    </button>
                                  </div>
                                  <div className="p-4 flex items-center justify-end space-x-3">
                                    <button 
                                      onClick={() => openVariationsModal(p)}
                                      className="text-purple-electric hover:text-purple-400 transition-colors text-xs font-bold uppercase"
                                    >
                                      Opções
                                    </button>
                                    <button 
                                      onClick={() => openModal(p)}
                                      className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase"
                                    >
                                      Editar
                                    </button>
                                    <button 
                                      onClick={() => handleDelete(p.id)}
                                      className="text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase"
                                    >
                                      Excluir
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
                  ))}
                  
                  {filteredProdutos.length === 0 && (
                    <div className="p-8 text-center text-neutral-500 text-sm">Nenhum produto encontrado.</div>
                  )}
                </div>
              </div>

              {/* Mobile Card View */}
              <div className="md:hidden flex flex-col">
                {sortedCategories.map(categoria => (
                  <Droppable key={`mobile-${categoria}`} droppableId={categoria}>
                    {(provided) => (
                      <div ref={provided.innerRef} {...provided.droppableProps} className="flex flex-col mb-4">
                        <div className="bg-[#141414] p-3 border-y border-white/5 font-bold font-display text-cyan-neon uppercase tracking-wider text-xs sticky top-0 z-10 shadow-md">
                          {categoria}
                        </div>
                        <div className="flex flex-col divide-y divide-white/5">
                          {groupedProdutos[categoria].map((p, index) => (
                            <Draggable key={`mob-${p.id}`} draggableId={p.id} index={index} isDragDisabled={isSearchActive}>
                              {(provided, snapshot) => (
                                <div 
                                  ref={provided.innerRef}
                                  {...provided.draggableProps}
                                  className={`p-4 flex flex-col gap-3 transition-colors ${snapshot.isDragging ? 'bg-white/10 shadow-[0_0_15px_rgba(0,229,255,0.1)]' : deletingId === p.id ? 'opacity-0 scale-95' : !p.ativo ? 'opacity-50' : 'bg-eerie-black'}`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div 
                                      {...provided.dragHandleProps} 
                                      className={`p-2 -ml-2 rounded-lg transition-colors ${isSearchActive ? 'text-neutral-700 cursor-not-allowed bg-transparent' : 'text-neutral-500 hover:text-white cursor-grab active:cursor-grabbing bg-white/5'}`}
                                    >
                                      <GripVertical size={20} />
                                    </div>
                                    {p.imagem_url ? (
                                      <img src={p.imagem_url} alt={p.nome} className="w-16 h-16 object-cover rounded-lg bg-surface-dark shrink-0" loading="lazy" decoding="async" />
                                    ) : (
                                      <div className="w-16 h-16 bg-white/5 rounded-lg flex items-center justify-center text-xs text-neutral-500 shrink-0">S/F</div>
                                    )}
                                    <div className="flex flex-col flex-1 min-w-0">
                                      <h3 className="font-bold text-white text-base truncate" title={p.nome}>{p.nome}</h3>
                                      <span className="text-xs text-neutral-400 uppercase">{p.categoria}</span>
                                      <div className="mt-1 flex items-baseline gap-2">
                                        <span className="font-bold text-cyan-neon text-sm">R$ {Number(p.valor).toFixed(2).replace('.', ',')}</span>
                                        {p.valor_promocional && (
                                          <span className="text-[10px] text-green-400">Promo: R$ {Number(p.valor_promocional).toFixed(2).replace('.', ',')}</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between mt-1 pt-3 border-t border-white/5">
                                    <button 
                                      onClick={() => handleToggleAtivo(p.id, p.ativo)}
                                      className={`px-3 py-1.5 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${p.ativo ? 'bg-green-500/10 text-green-500' : 'bg-neutral-500/10 text-neutral-500'}`}
                                    >
                                      {p.ativo ? 'Estoque' : 'Esgotado'}
                                    </button>
                                    <div className="flex gap-3">
                                      <button onClick={() => openVariationsModal(p)} className="text-purple-electric hover:text-purple-400 transition-colors text-xs font-bold uppercase">Opções</button>
                                      <button onClick={() => openModal(p)} className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase">Editar</button>
                                      <button onClick={() => handleDelete(p.id)} className="text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase">Excluir</button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                        </div>
                      </div>
                    )}
                  </Droppable>
                ))}
                {filteredProdutos.length === 0 && (
                  <div className="p-8 text-center text-neutral-500 text-sm">Nenhum produto encontrado.</div>
                )}
              </div>
            </DragDropContext>
          </div>
        )}
      </div>

      {/* Modal CRUD */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-eerie-black border border-white/10 rounded-2xl p-6 w-full max-w-2xl shadow-2xl relative max-h-[90vh] overflow-y-auto">
            <button onClick={closeModal} className="absolute top-4 right-4 text-neutral-500 hover:text-white transition-colors">✕</button>
            <h3 className="text-xl font-display font-black uppercase tracking-wider mb-6">
              {editItem ? 'Editar Produto' : 'Novo Produto'}
            </h3>
            
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Nome do Produto</label>
                  <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} required className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Categoria</label>
                  <select 
                    value={categoria} 
                    onChange={(e) => setCategoria(e.target.value)} 
                    required 
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                  >
                    <option value="">Selecione uma categoria...</option>
                    {categoriasLista.map(cat => (
                      <option key={cat.id} value={cat.nome}>{cat.nome}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Descrição</label>
                <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon resize-none h-24" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Valor (R$)</label>
                  <input type="number" step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} required className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Valor Promo (R$)</label>
                  <input type="number" step="0.01" value={valorPromocional} onChange={(e) => setValorPromocional(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr] gap-5">
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Badge</label>
                  <input type="text" placeholder="Ex: Lançamento" value={badge} onChange={(e) => setBadge(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Puffs</label>
                  <input type="number" placeholder="Ex: 10000" value={puffs} onChange={(e) => setPuffs(e.target.value)} className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Foto do Produto</label>
                <input type="file" accept="image/*" onChange={(e) => setImagemFile(e.target.files[0])} className="text-sm text-neutral-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-bold file:uppercase file:bg-white/5 file:text-white hover:file:bg-white/10" />
                {editItem && editItem.imagem_url && !imagemFile && (
                  <img src={editItem.imagem_url} alt="Atual" className="h-16 w-16 object-cover rounded-lg mt-2 opacity-50" />
                )}
              </div>

              <div className="pt-4 border-t border-white/10 mt-2">
                {!editItem ? (
                  <>
                    <p className="text-xs text-neutral-400 text-center mb-4">
                      As opções do produto (ex: Sabores, Resistências) poderão ser adicionadas na <strong>próxima etapa</strong>, logo após salvar.
                    </p>
                    <button type="submit" disabled={isSubmitting} className="w-full bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50">
                      {isSubmitting ? 'Salvando...' : 'Salvar e Adicionar Opções'}
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col md:flex-row gap-4 mt-2">
                    <button 
                      type="button" 
                      onClick={() => openVariationsModal(editItem)} 
                      className="w-full md:w-1/2 border border-purple-electric/50 text-purple-electric px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-purple-electric hover:text-white transition-colors flex items-center justify-center gap-2"
                    >
                      Gerenciar Opções (Sabores)
                    </button>
                    <button 
                      type="submit" 
                      disabled={isSubmitting} 
                      className="w-full md:w-1/2 bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50"
                    >
                      {isSubmitting ? 'Salvando...' : 'Salvar Alterações'}
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Variações */}
      {isVariationsModalOpen && variationsItem && (
        <VariationsModal 
          product={variationsItem} 
          onClose={closeVariationsModal} 
          onRefresh={fetchData} 
        />
      )}

    </div>
  );
};

export default Catalog;
