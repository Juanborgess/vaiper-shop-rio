import React, { useState, useEffect } from 'react';
import supabase from '../../supabaseClient';
import VariationsModal from './VariationsModal';

const Catalog = () => {
  const [produtos, setProdutos] = useState([]);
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
  const [isNovaCategoria, setIsNovaCategoria] = useState(false);
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [valorPromocional, setValorPromocional] = useState('');
  const [puffs, setPuffs] = useState('');
  const [badge, setBadge] = useState('');
  const [imagemFile, setImagemFile] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('produtos')
      .select('*')
      .order('created_at', { ascending: false });
      
    if (data) setProdutos(data);
    setLoading(false);
  };

  const handleToggleAtivo = async (id, currentStatus) => {
    await supabase.from('produtos').update({ ativo: !currentStatus }).eq('id', id);
    fetchProducts();
  };

  const handleDelete = async (id) => {
    if (window.confirm('Tem certeza que deseja excluir este produto?')) {
      setDeletingId(id);
      await new Promise(r => setTimeout(r, 350));
      const { error } = await supabase.from('produtos').delete().eq('id', id);
      setDeletingId(null);
      if (error) {
        alert('Não foi possível excluir o produto. Ele provavelmente já faz parte de um pedido existente. Por favor, desative-o clicando no botão "Em Estoque".');
      } else {
        fetchProducts();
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
    setIsSubmitting(true);

    try {
      // 1. Validação de Nomes Duplicados ou Parecidos
      const nomeFormatado = nome.trim().toLowerCase();
      let hasExactMatch = false;
      let similarNames = [];

      produtos.forEach(p => {
        if (editItem && p.id === editItem.id) return; // Ignora a si mesmo na edição
        
        const pNome = p.nome.trim().toLowerCase();
        
        if (pNome === nomeFormatado) {
          hasExactMatch = true;
        } else {
          // Checagem de similaridade básica
          const words1 = nomeFormatado.split(' ').filter(w => w.length > 2);
          const words2 = pNome.split(' ').filter(w => w.length > 2);
          const intersection = words1.filter(w => words2.includes(w));
          
          const isSubstring = (pNome.includes(nomeFormatado) && nomeFormatado.length > 5) || 
                              (nomeFormatado.includes(pNome) && pNome.length > 5);
                              
          if (intersection.length >= 2 || isSubstring) {
             similarNames.push(p.nome);
          }
        }
      });

      if (hasExactMatch) {
        alert('ERRO: Já existe um produto cadastrado EXATAMENTE com esse nome no sistema. Adicione opções a ele em vez de criar um novo.');
        setIsSubmitting(false);
        return;
      }

      if (similarNames.length > 0) {
        const proceed = window.confirm(`ALERTA: Encontramos produtos com nomes muito parecidos no sistema:\n\n- ${similarNames.slice(0,3).join('\n- ')}\n\nTem certeza que deseja cadastrar esse produto mesmo assim?`);
        if (!proceed) {
          setIsSubmitting(false);
          return;
        }
      }

      let imagem_url = editItem ? editItem.imagem_url : '';

      if (imagemFile) {
        imagem_url = await uploadImage(imagemFile);
      }

      const payload = {
        nome,
        categoria,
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
        fetchProducts();
      } else {
        payload.ativo = true;
        const { data: newProd, error: insertErr } = await supabase.from('produtos').insert([payload]).select().single();
        
        if (insertErr) throw insertErr;
        
        closeModal();
        fetchProducts();
        
        // Automatically open the Variations modal for the new product
        openVariationsModal(newProd);
      }

    } catch (err) {
      alert('Erro ao salvar produto: ' + err.message);
    } finally {
      setIsSubmitting(false);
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
    setIsNovaCategoria(false);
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

  const categoriasUnicas = Array.from(new Set(produtos.map(p => p.categoria))).filter(Boolean).sort();

  const searchLower = search.toLowerCase();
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

  const sortedCategories = Object.keys(groupedProdutos).sort((a, b) => a.localeCompare(b));
  sortedCategories.forEach(cat => {
    groupedProdutos[cat].sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2">Catálogo</h2>
          <p className="text-neutral-400">Gerencie seu estoque, preços e adicione novos pods.</p>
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
        </div>

        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando catálogo...</div>
        ) : (
          <div className="flex-1">
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-white/5 border-b border-white/5 text-neutral-400 text-sm uppercase tracking-widest">
                    <th className="p-4 font-medium w-16">Foto</th>
                    <th className="p-4 font-medium">Nome</th>
                    <th className="p-4 font-medium">Categoria</th>
                    <th className="p-4 font-medium">Preço (R$)</th>
                    <th className="p-4 font-medium text-center">Estoque</th>
                    <th className="p-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {sortedCategories.map(categoria => (
                    <React.Fragment key={categoria}>
                      <tr className="bg-[#141414]">
                        <td colSpan="6" className="p-4 font-bold font-display text-cyan-neon uppercase tracking-wider text-sm border-b border-white/5">
                          {categoria}
                        </td>
                      </tr>
                      {groupedProdutos[categoria].map((p) => (
                        <tr key={p.id} className={`transition-all duration-300 ${deletingId === p.id ? 'opacity-0 scale-95' : !p.ativo ? 'opacity-50 hover:bg-white/2' : 'hover:bg-white/2'}`}>
                          <td className="p-4">
                            {p.imagem_url ? (
                              <img src={p.imagem_url} alt={p.nome} className="w-12 h-12 object-cover rounded-md bg-surface-dark" loading="lazy" decoding="async" />
                            ) : (
                              <div className="w-12 h-12 bg-white/5 rounded-md flex items-center justify-center text-xs text-neutral-500">S/F</div>
                            )}
                          </td>
                          <td className="p-4 font-bold text-white max-w-xs truncate" title={p.nome}>{p.nome}</td>
                          <td className="p-4 text-sm text-neutral-400 uppercase">{p.categoria}</td>
                          <td className="p-4">
                            <div className="flex flex-col">
                              <span className="font-bold text-cyan-neon">R$ {Number(p.valor).toFixed(2).replace('.', ',')}</span>
                              {p.valor_promocional && (
                                <span className="text-xs text-green-400">Promo: R$ {Number(p.valor_promocional).toFixed(2).replace('.', ',')}</span>
                              )}
                            </div>
                          </td>
                          <td className="p-4 text-center">
                            <button 
                              onClick={() => handleToggleAtivo(p.id, p.ativo)}
                              className={`inline-flex items-center px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-colors ${p.ativo ? 'bg-green-500/10 text-green-500 hover:bg-green-500/20' : 'bg-neutral-500/10 text-neutral-500 hover:bg-neutral-500/20'}`}
                            >
                              {p.ativo ? 'Em Estoque' : 'Esgotado'}
                            </button>
                          </td>
                          <td className="p-4 text-right space-x-3">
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
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
              {filteredProdutos.length === 0 && (
                <div className="p-8 text-center text-neutral-500 text-sm">Nenhum produto encontrado.</div>
              )}
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden flex flex-col">
              {sortedCategories.map(categoria => (
                <div key={categoria} className="flex flex-col">
                  <div className="bg-[#141414] p-3 border-y border-white/5 font-bold font-display text-cyan-neon uppercase tracking-wider text-xs sticky top-0 z-10 shadow-md">
                    {categoria}
                  </div>
                  <div className="flex flex-col divide-y divide-white/5">
                    {groupedProdutos[categoria].map((p) => (
                      <div key={`mob-${p.id}`} className={`p-4 flex flex-col gap-3 transition-all duration-300 ${deletingId === p.id ? 'opacity-0 scale-95' : !p.ativo ? 'opacity-50' : ''}`}>
                        <div className="flex items-center gap-4">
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
                    ))}
                  </div>
                </div>
              ))}
              {filteredProdutos.length === 0 && (
                <div className="p-8 text-center text-neutral-500 text-sm">Nenhum produto encontrado.</div>
              )}
            </div>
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
                  {!isNovaCategoria ? (
                    <select 
                      value={categoria} 
                      onChange={(e) => {
                        if (e.target.value === 'NOVA') {
                          setIsNovaCategoria(true);
                          setCategoria('');
                        } else {
                          setCategoria(e.target.value);
                        }
                      }} 
                      required 
                      className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                    >
                      <option value="">Selecione uma categoria...</option>
                      {categoriasUnicas.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      <option value="NOVA" className="font-bold text-cyan-neon">+ Nova Categoria...</option>
                    </select>
                  ) : (
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        placeholder="Digite a nova categoria"
                        value={categoria} 
                        onChange={(e) => setCategoria(e.target.value)} 
                        required 
                        autoFocus
                        className="flex-1 bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon" 
                      />
                      <button 
                        type="button"
                        onClick={() => {
                          setIsNovaCategoria(false);
                          setCategoria('');
                        }}
                        className="bg-white/10 hover:bg-white/20 text-white px-4 rounded-xl font-bold transition-colors"
                      >
                        ✕
                      </button>
                    </div>
                  )}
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
                {!editItem && (
                  <p className="text-xs text-neutral-400 text-center mb-4">
                    As opções do produto (ex: Sabores, Resistências) poderão ser adicionadas na <strong>próxima etapa</strong>, logo após salvar.
                  </p>
                )}
                <button type="submit" disabled={isSubmitting} className="w-full bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50">
                  {isSubmitting ? 'Salvando...' : editItem ? 'Salvar Alterações' : 'Salvar e Adicionar Opções'}
                </button>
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
          onRefresh={fetchProducts} 
        />
      )}

    </div>
  );
};

export default Catalog;
