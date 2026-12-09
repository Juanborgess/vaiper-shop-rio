import { useState, useEffect } from 'react';
import { Trash2, Megaphone } from 'lucide-react';
import api, { uploadMedia } from '../../services/api';

const Promos = () => {
  const [promocoes, setPromocoes] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  // Form states
  const [tituloPrincipal, setTituloPrincipal] = useState('');
  const [palavraDestaque, setPalavraDestaque] = useState('');
  const [descricao, setDescricao] = useState('');
  const [imagemFile, setImagemFile] = useState(null);
  const [produtosSelecionados, setProdutosSelecionados] = useState([]);
  const [buscaProduto, setBuscaProduto] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // First card states
  const [cardTipo, setCardTipo] = useState('custom'); // 'custom' | 'product'
  const [cardProdutoId, setCardProdutoId] = useState('');
  const [cardTitulo, setCardTitulo] = useState('PRODUTO DESTAQUE');
  const [cardSubtitulo, setCardSubtitulo] = useState('Veja Mais');

  useEffect(() => {
    fetchPromocoes();
    fetchProdutos();
  }, []);

  const fetchProdutos = async () => {
    try {
      const { data } = await api.get('/admin/products');
      if (data) {
        const sortedData = data
          .filter((p) => p.ativo)
          .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
        setProdutos(sortedData);
      }
    } catch (error) {
      console.error(error);
    }
  };

  const fetchPromocoes = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/promos');
      if (data) {
        setPromocoes(data);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const uploadImage = async (file) => {
    return await uploadMedia(file, 'promocoes');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      let imagem_url = editItem ? editItem.imagem_url : '';

      if (imagemFile) {
        imagem_url = await uploadImage(imagemFile);
      }

      const tituloCombinado = palavraDestaque ? `${tituloPrincipal}\\n${palavraDestaque}` : tituloPrincipal;

      const payload = {
        titulo: tituloCombinado,
        descricao,
        link_destino: '#catalogo', // fixo para simplificar
        secao: 'highlight', // fixo
        imagem_url: cardTipo === 'custom' ? imagem_url : null,
        produtos_ids: produtosSelecionados,
        ativo: true,
        card_tipo: cardTipo,
        card_produto_id: cardTipo === 'product' && cardProdutoId ? cardProdutoId : null,
        card_titulo: cardTipo === 'custom' ? cardTitulo : null,
        card_subtitulo: cardTipo === 'custom' ? cardSubtitulo : null,
      };

      if (editItem) {
        await api.put(`/admin/promos/${editItem.id}`, payload);
      } else {
        await api.post('/admin/promos', payload);
      }

      closeModal();
      fetchPromocoes();
    } catch (err) {
      console.error(err);
      alert('Erro ao salvar promoção: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleAtivo = async (id, currentStatus) => {
    const target = promocoes.find((p) => p.id === id);
    if (!target) return;
    await api.put(`/admin/promos/${id}`, {
      titulo: target.titulo,
      descricao: target.descricao,
      link_destino: target.link_destino || '#catalogo',
      secao: target.secao || 'highlight',
      imagem_url: target.imagem_url,
      produtos_ids: target.produtos_ids || [],
      ativo: !currentStatus,
      card_tipo: target.card_tipo || 'custom',
      card_produto_id: target.card_produto_id || null,
      card_titulo: target.card_titulo,
      card_subtitulo: target.card_subtitulo,
    });
    fetchPromocoes();
  };

  const handleDelete = async (id) => {
    if (window.confirm("Tem certeza que deseja apagar essa promoção? (A seção ficará vazia até você criar outra)")) {
      await api.delete(`/admin/promos/${id}`);
      fetchPromocoes();
    }
  };

  const openModal = (item = null) => {
    setEditItem(item);
    if (item && item.titulo) {
      const parts = item.titulo.split('\\n');
      setTituloPrincipal(parts[0] || '');
      setPalavraDestaque(parts[1] || '');
    } else {
      setTituloPrincipal('');
      setPalavraDestaque('');
    }
    setDescricao(item ? item.descricao : '');
    setProdutosSelecionados(item && item.produtos_ids ? item.produtos_ids : []);
    setBuscaProduto('');
    
    // Configurações do Card Principal
    setCardTipo(item && item.card_tipo ? item.card_tipo : 'custom');
    setCardProdutoId(item && item.card_produto_id ? item.card_produto_id : '');
    setCardTitulo(item && item.card_titulo ? item.card_titulo : 'PRODUTO DESTAQUE');
    setCardSubtitulo(item && item.card_subtitulo ? item.card_subtitulo : 'Veja Mais');
    
    setImagemFile(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditItem(null);
    setTituloPrincipal('');
    setPalavraDestaque('');
    setDescricao('');
    setBuscaProduto('');
    setProdutosSelecionados([]);
    setCardTipo('custom');
    setCardProdutoId('');
    setCardTitulo('PRODUTO DESTAQUE');
    setCardSubtitulo('Veja Mais');
    setImagemFile(null);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold font-display uppercase tracking-wider mb-2 flex items-center gap-3">
            <Megaphone className="text-cyan-neon" size={24} />
            Promoções & Banners
          </h2>
          <p className="text-neutral-400">Edite as faixas de destaque da página inicial.</p>
        </div>
        {promocoes.length === 0 && (
          <button 
            onClick={() => openModal()}
            className="w-full md:w-auto bg-cyan-neon text-eerie-black px-6 py-3 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors text-center"
          >
            + Novo Banner
          </button>
        )}
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando promoções... (Se demorar muito, a tabela pode não existir ainda).</div>
        ) : promocoes.length === 0 ? (
          <div className="p-8 text-center text-neutral-500">Nenhum banner cadastrado.</div>
        ) : (
          <div className="flex-1">
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-white/5 border-b border-white/5 text-neutral-400 text-xs uppercase tracking-widest">
                  <th className="p-4 font-medium w-16">Foto</th>
                  <th className="p-4 font-medium">Seção / Título</th>
                  <th className="p-4 font-medium text-center">Status</th>
                  <th className="p-4 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {promocoes.map((promo) => (
                  <tr key={promo.id} className="hover:bg-white/2 transition-colors">
                    <td className="p-4">
                      {promo.imagem_url ? (
                        <img src={promo.imagem_url} alt={promo.titulo} className="w-12 h-12 object-cover rounded-md" />
                      ) : (
                        <div className="w-12 h-12 bg-white/5 rounded-md flex items-center justify-center text-xs text-neutral-500">Sem Img</div>
                      )}
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col">
                        <span className="font-bold text-white text-sm whitespace-pre-line">{promo.titulo.replace(/\\n/g, ' ')}</span>
                      </div>
                    </td>
                    <td className="p-4 text-center">
                      <span className={`inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${promo.ativo ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                        {promo.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center justify-end gap-3">
                        <button 
                          onClick={() => handleToggleAtivo(promo.id, promo.ativo)}
                          className="text-neutral-400 hover:text-white transition-colors text-xs font-bold uppercase"
                        >
                          {promo.ativo ? 'Desativar' : 'Ativar'}
                        </button>
                        <button 
                          onClick={() => openModal(promo)}
                          className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase"
                        >
                          Editar
                        </button>
                        <button 
                          onClick={() => handleDelete(promo.id)}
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
              {promocoes.map((item) => (
                <div key={`mob-${item.id}`} className={`p-4 flex flex-col gap-4 ${!item.ativo ? 'opacity-50' : ''}`}>
                  <div className="flex items-start gap-4">
                    {item.card_tipo === 'custom' && item.imagem_url ? (
                      <img src={item.imagem_url} alt="Promo" className="w-16 h-16 object-cover rounded-xl bg-surface-dark border border-white/10 shrink-0" />
                    ) : item.card_tipo === 'product' ? (
                      <div className="w-16 h-16 bg-surface-dark border border-white/10 rounded-xl flex flex-col items-center justify-center shrink-0">
                        <span className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Produto</span>
                        <span className="text-xs text-cyan-neon font-bold">#DB</span>
                      </div>
                    ) : (
                      <div className="w-16 h-16 bg-surface-dark border border-white/10 rounded-xl flex items-center justify-center text-xs text-neutral-500 shrink-0">Sem Img</div>
                    )}
                    
                    <div className="flex flex-col flex-1 min-w-0">
                      <span className="font-bold text-white uppercase font-display text-sm truncate">{item.secao}</span>
                      <span className="text-xs text-zinc-400 truncate max-w-full">
                        {item.titulo ? item.titulo.replace('\\n', ' ') : '(Sem Título)'}
                      </span>
                      <div className="mt-2">
                        <span className={`inline-flex items-center px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${item.ativo ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                          {item.ativo ? 'Ativo' : 'Desativado'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-white/5 pt-3">
                    <button 
                      onClick={() => handleToggleAtivo(item.id, item.ativo)}
                      className="text-neutral-400 hover:text-white transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-white/10 rounded-lg flex-1 text-center"
                    >
                      {item.ativo ? 'Desativar' : 'Ativar'}
                    </button>
                    <button 
                      onClick={() => openModal(item)}
                      className="text-cyan-neon hover:text-cyan-400 transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-cyan-neon/30 rounded-lg flex-1 text-center"
                    >
                      Editar
                    </button>
                    <button 
                      onClick={() => handleDelete(item.id)}
                      className="text-red-500 hover:text-red-400 transition-colors text-xs font-bold uppercase px-3 py-1.5 border border-red-500/30 rounded-lg inline-flex items-center justify-center"
                      aria-label="Excluir promoção"
                    >
                      <Trash2 size={14} />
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[#121212] border border-white/10 rounded-2xl p-6 md:p-8 w-full max-w-2xl shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
            <button 
              onClick={closeModal}
              className="absolute top-4 right-4 text-neutral-500 hover:text-white transition-colors"
            >
              ✕
            </button>
            <h3 className="text-xl font-display font-black uppercase tracking-wider mb-6">
              {editItem ? 'Editar Banner' : 'Novo Banner'}
            </h3>
            
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex flex-col gap-2 flex-1">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Texto Principal</label>
                  <input 
                    type="text" 
                    value={tituloPrincipal}
                    onChange={(e) => setTituloPrincipal(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                    placeholder="Ex: SELEÇÃO"
                    required
                  />
                </div>
                <div className="flex flex-col gap-2 flex-1">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Texto em Destaque (Colorido)</label>
                  <input 
                    type="text" 
                    value={palavraDestaque}
                    onChange={(e) => setPalavraDestaque(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors"
                    placeholder="Ex: ESPECIAL"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Descrição</label>
                <textarea 
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors resize-none h-24"
                  required
                ></textarea>
              </div>

              {/* Bloco de Configuração do Card Principal */}
              <div className="border border-white/10 rounded-2xl p-5 md:p-6 bg-white/[0.02] flex flex-col gap-6 mt-2 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1 h-full bg-cyan-neon"></div>
                <h4 className="text-sm font-bold text-cyan-neon uppercase tracking-widest">Configuração do 1º Card (Destaque)</h4>
                
                <div className="flex bg-black/50 p-1 rounded-xl border border-white/5">
                  <button
                    type="button"
                    onClick={() => setCardTipo('custom')}
                    className={`flex-1 py-3 text-sm font-bold uppercase tracking-wider rounded-lg transition-all ${cardTipo === 'custom' ? 'bg-cyan-neon text-black shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'text-neutral-500 hover:text-white'}`}
                  >
                    Arte Personalizada
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardTipo('product')}
                    className={`flex-1 py-3 text-sm font-bold uppercase tracking-wider rounded-lg transition-all ${cardTipo === 'product' ? 'bg-cyan-neon text-black shadow-[0_0_15px_rgba(0,229,255,0.3)]' : 'text-neutral-500 hover:text-white'}`}
                  >
                    Puxar da Base
                  </button>
                </div>

                {cardTipo === 'custom' ? (
                  <>
                    <div className="flex flex-col gap-2">
                      <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Imagem do Card</label>
                      <input 
                        type="file" 
                        accept="image/*"
                        onChange={(e) => setImagemFile(e.target.files[0])}
                        className="text-sm text-neutral-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-bold file:uppercase file:bg-white/5 file:text-white hover:file:bg-white/10"
                        required={!editItem || !editItem.imagem_url}
                      />
                      {editItem && editItem.imagem_url && !imagemFile && (
                        <p className="text-xs text-neutral-500 mt-1">Imagem atual mantida.</p>
                      )}
                    </div>
                    <div className="flex gap-4">
                      <div className="flex flex-col gap-2 flex-1">
                        <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Título do Card</label>
                        <input 
                          type="text" 
                          value={cardTitulo}
                          onChange={(e) => setCardTitulo(e.target.value)}
                          className="bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                          placeholder="Ex: PRODUTO DESTAQUE"
                        />
                      </div>
                      <div className="flex flex-col gap-2 flex-1">
                        <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Subtítulo</label>
                        <input 
                          type="text" 
                          value={cardSubtitulo}
                          onChange={(e) => setCardSubtitulo(e.target.value)}
                          className="bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                          placeholder="Ex: Veja Mais"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Selecione o Produto Estrela</label>
                    <div className="relative">
                      <select 
                        value={cardProdutoId}
                        onChange={(e) => setCardProdutoId(e.target.value)}
                        className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon transition-colors appearance-none cursor-pointer"
                        required={cardTipo === 'product'}
                      >
                        <option value="" disabled>Selecione um produto...</option>
                        {produtos.map(p => (
                          <option key={p.id} value={p.id}>{p.nome}</option>
                        ))}
                      </select>
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none">▼</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2 mt-2">
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Produtos Vinculados</label>
                
                {/* Campo de Busca */}
                <div className="relative">
                  <input 
                    type="text" 
                    value={buscaProduto}
                    onChange={(e) => setBuscaProduto(e.target.value)}
                    className="w-full bg-surface-dark border border-white/10 rounded-xl px-4 py-2 text-white focus:outline-none focus:border-cyan-neon transition-colors text-sm"
                    placeholder="Buscar produto pelo nome..."
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 text-xs">🔍</span>
                </div>

                {/* Lista de Produtos sem max-h restrito para evitar double scrollbars problemáticas. 
                    Deixa o modal rolar naturalmente ou limita levemente */}
                <div className="bg-surface-dark border border-white/10 rounded-xl p-2 md:p-4 flex flex-col gap-1 mt-2">
                  {produtos
                    .filter(p => {
                      if (!buscaProduto.trim()) return true;
                      
                      const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "");
                      
                      const searchStr = normalize(buscaProduto);
                      const productStr = normalize(p.nome);
                      
                      // Quebra a busca em palavras (ignorando espaços, traços, pontos e barras)
                      const searchTokens = searchStr.split(/[\s\-.,/]+/).filter(Boolean);
                      
                      // Para suportar buscas como "v155" achando "v - 155", geramos uma string "limpa" sem caracteres especiais
                      const cleanProductStr = productStr.replace(/[^a-z0-9]/g, "");
                      
                      // Retorna verdadeiro se o nome do produto conter TODAS as palavras pesquisadas
                      return searchTokens.every(token => {
                        const cleanToken = token.replace(/[^a-z0-9]/g, "");
                        return productStr.includes(token) || cleanProductStr.includes(cleanToken);
                      });
                    })
                    .map(p => {
                      const isChecked = produtosSelecionados.includes(p.id);
                      return (
                        <label key={p.id} className={`flex items-center gap-4 cursor-pointer p-3 rounded-xl transition-all border ${isChecked ? 'bg-cyan-neon/10 border-cyan-neon' : 'bg-transparent border-transparent hover:bg-white/5'}`}>
                          <div className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${isChecked ? 'bg-cyan-neon border-cyan-neon text-black' : 'border-white/20 bg-black'}`}>
                            {isChecked && <svg className="w-3 h-3 font-bold" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
                          </div>
                          <input 
                            type="checkbox" 
                            className="hidden"
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setProdutosSelecionados([...produtosSelecionados, p.id]);
                              } else {
                                setProdutosSelecionados(produtosSelecionados.filter(id => id !== p.id));
                              }
                            }}
                          />
                          <span className={`text-sm font-medium transition-colors ${isChecked ? 'text-white' : 'text-neutral-400'}`}>{p.nome}</span>
                        </label>
                      )
                    })}
                  {produtos.filter(p => {
                      if (!buscaProduto.trim()) return true;
                      const normalize = (str) => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "");
                      const searchStr = normalize(buscaProduto);
                      const productStr = normalize(p.nome);
                      const searchTokens = searchStr.split(/[\s\-.,/]+/).filter(Boolean);
                      const cleanProductStr = productStr.replace(/[^a-z0-9]/g, "");
                      return searchTokens.every(token => {
                        const cleanToken = token.replace(/[^a-z0-9]/g, "");
                        return productStr.includes(token) || cleanProductStr.includes(cleanToken);
                      });
                    }).length === 0 && (
                    <div className="p-8 text-center text-neutral-500 text-sm">
                      Nenhum produto encontrado na busca.
                    </div>
                  )}
                </div>
              </div>

              <button 
                type="submit" 
                disabled={isSubmitting}
                className="mt-4 w-full bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50"
              >
                {isSubmitting ? 'Salvando...' : 'Salvar Banner'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Promos;
