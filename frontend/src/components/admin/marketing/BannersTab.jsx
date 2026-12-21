import { useState } from 'react';
import { Trash2, Plus, Image as ImageIcon, ArrowUpDown, ClipboardPaste } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { uploadMedia } from '../../../services/api';

const BannersTab = ({ promocoes, produtos, loading, onRefresh }) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);

  const [secao, setSecao] = useState('hero');
  const [ordem, setOrdem] = useState(0);
  const [tituloPrincipal, setTituloPrincipal] = useState('');
  const [palavraDestaque, setPalavraDestaque] = useState('');
  const [descricao, setDescricao] = useState('');
  const [linkDestino, setLinkDestino] = useState('#catalogo');
  const [imagemFile, setImagemFile] = useState(null);
  const [imagemPreview, setImagemPreview] = useState('');
  const [produtosSelecionados, setProdutosSelecionados] = useState([]);
  const [buscaProduto, setBuscaProduto] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [cardTipo, setCardTipo] = useState('custom');
  const [cardProdutoId, setCardProdutoId] = useState('');
  const [cardTitulo, setCardTitulo] = useState('PRODUTO DESTAQUE');
  const [cardSubtitulo, setCardSubtitulo] = useState('Veja Mais');

  const handleSelectImageFile = (file) => {
    if (!file || !file.type?.startsWith('image/')) return;
    setImagemFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagemPreview(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          handleSelectImageFile(blob);
          toast.success('Imagem colada da área de transferência!');
          break;
        }
      }
    }
  };

  const openModal = (item = null) => {
    setEditItem(item);
    setSecao(item?.secao || 'hero');
    setOrdem(item?.ordem ?? 0);
    if (item && item.titulo) {
      const parts = item.titulo.split('\\n');
      setTituloPrincipal(parts[0] || '');
      setPalavraDestaque(parts[1] || '');
    } else {
      setTituloPrincipal('');
      setPalavraDestaque('');
    }
    setDescricao(item?.descricao || '');
    setLinkDestino(item?.link_destino || '#catalogo');
    setProdutosSelecionados(item?.produtos_ids || []);
    setBuscaProduto('');
    setCardTipo(item?.card_tipo || 'custom');
    setCardProdutoId(item?.card_produto_id || '');
    setCardTitulo(item?.card_titulo || 'PRODUTO DESTAQUE');
    setCardSubtitulo(item?.card_subtitulo || 'Veja Mais');
    setImagemFile(null);
    setImagemPreview(item?.imagem_url || '');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditItem(null);
    setImagemFile(null);
    setImagemPreview('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      let imagem_url = editItem ? editItem.imagem_url : '';
      if (imagemFile) {
        imagem_url = await uploadMedia(imagemFile, 'promocoes');
      }

      const tituloCombinado = palavraDestaque ? `${tituloPrincipal}\\n${palavraDestaque}` : tituloPrincipal;
      const isHero = secao === 'hero';

      const payload = {
        titulo: tituloCombinado,
        descricao,
        link_destino: linkDestino || '#catalogo',
        secao,
        ordem: parseInt(ordem, 10) || 0,
        imagem_url: isHero || cardTipo === 'custom' ? imagem_url || null : null,
        produtos_ids: isHero ? [] : produtosSelecionados,
        ativo: editItem ? Boolean(editItem.ativo) : true,
        card_tipo: isHero ? 'custom' : cardTipo,
        card_produto_id: !isHero && cardTipo === 'product' && cardProdutoId ? cardProdutoId : null,
        card_titulo: !isHero && cardTipo === 'custom' ? cardTitulo : null,
        card_subtitulo: !isHero && cardTipo === 'custom' ? cardSubtitulo : null,
      };

      if (editItem) {
        await api.put(`/admin/promos/${editItem.id}`, payload);
        toast.success('Banner atualizado!');
      } else {
        await api.post('/admin/promos', payload);
        toast.success('Banner criado!');
      }

      closeModal();
      onRefresh();
    } catch (err) {
      console.error(err);
      toast.error('Erro ao salvar banner: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleAtivo = async (item) => {
    try {
      await api.put(`/admin/promos/${item.id}`, {
        titulo: item.titulo,
        descricao: item.descricao,
        link_destino: item.link_destino || '#catalogo',
        secao: item.secao || 'highlight',
        ordem: item.ordem ?? 0,
        imagem_url: item.imagem_url,
        produtos_ids: item.produtos_ids || [],
        ativo: !item.ativo,
        card_tipo: item.card_tipo || 'custom',
        card_produto_id: item.card_produto_id || null,
        card_titulo: item.card_titulo,
        card_subtitulo: item.card_subtitulo,
      });
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao alterar status');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Tem certeza que deseja apagar este banner?')) return;
    try {
      await api.delete(`/admin/promos/${id}`);
      toast.success('Banner removido');
      onRefresh();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao remover banner');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-dark border border-white/5 rounded-2xl p-4 sm:p-5">
        <div>
          <h3 className="text-base font-bold text-white uppercase tracking-wider">Banners do Topo & Seleção Especial</h3>
          <p className="text-xs text-zinc-400 mt-1">
            Cadastre quantos banners quiser no Carrossel do Topo (`hero`) ou edite a faixa de Seleção Especial (`highlight`).
          </p>
        </div>
        <button
          onClick={() => openModal(null)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-cyan-neon text-eerie-black px-5 py-3 rounded-xl font-bold uppercase tracking-widest text-xs hover:bg-cyan-400 transition-colors shrink-0"
        >
          <Plus size={16} /> Novo Banner
        </button>
      </div>

      <div className="bg-eerie-black border border-white/5 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-neutral-500">Carregando banners...</div>
        ) : promocoes.length === 0 ? (
          <div className="p-8 text-center text-neutral-500">Nenhum banner cadastrado ainda.</div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-white/5 border-b border-white/5 text-neutral-400 text-xs uppercase tracking-widest">
                    <th className="p-4 font-medium">Banner</th>
                    <th className="p-4 font-medium">Seção & Ordem</th>
                    <th className="p-4 font-medium">Status</th>
                    <th className="p-4 font-medium text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {promocoes.map((promo) => (
                    <tr key={promo.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          {promo.imagem_url ? (
                            <img src={promo.imagem_url} alt={promo.titulo || 'Banner'} className="w-16 h-12 rounded-lg object-cover bg-white/5 border border-white/10 shrink-0" />
                          ) : (
                            <div className="w-16 h-12 rounded-lg bg-white/5 flex items-center justify-center text-xs text-neutral-500 shrink-0">
                              <ImageIcon size={16} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold font-display text-sm text-white uppercase tracking-wider truncate">
                              {(promo.titulo || '').replace('\\n', ' ') || 'Banner sem título'}
                            </div>
                            <div className="text-xs text-zinc-400 truncate max-w-md">{promo.descricao || promo.link_destino}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            promo.secao === 'hero'
                              ? 'bg-cyan-neon/15 text-cyan-neon border border-cyan-neon/30'
                              : 'bg-purple-electric/15 text-purple-300 border border-purple-electric/30'
                          }`}>
                            {promo.secao === 'hero' ? 'Topo (Hero)' : 'Seleção Especial'}
                          </span>
                          <span className="text-xs text-zinc-400 inline-flex items-center gap-1">
                            <ArrowUpDown size={12} /> #{promo.ordem ?? 0}
                          </span>
                        </div>
                      </td>
                      <td className="p-4">
                        <button
                          onClick={() => handleToggleAtivo(promo)}
                          className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${
                            promo.ativo ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'
                          }`}
                        >
                          {promo.ativo ? 'Ativo' : 'Inativo'}
                        </button>
                      </td>
                      <td className="p-4 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button onClick={() => openModal(promo)} className="text-xs font-bold uppercase tracking-wider text-cyan-neon hover:text-cyan-300">
                            Editar
                          </button>
                          <button onClick={() => handleDelete(promo.id)} className="text-red-500 hover:text-red-400 p-1" title="Excluir">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden flex flex-col divide-y divide-white/5">
              {promocoes.map((promo) => (
                <div key={`mob-${promo.id}`} className="p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    {promo.imagem_url ? (
                      <img src={promo.imagem_url} alt={promo.titulo || 'Banner'} className="w-16 h-12 rounded-lg object-cover bg-white/5 shrink-0" />
                    ) : (
                      <div className="w-16 h-12 rounded-lg bg-white/5 flex items-center justify-center text-neutral-500 shrink-0">
                        <ImageIcon size={16} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold font-display text-sm text-white uppercase truncate">
                        {(promo.titulo || '').replace('\\n', ' ') || 'Banner'}
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          promo.secao === 'hero' ? 'bg-cyan-neon/15 text-cyan-neon' : 'bg-purple-electric/15 text-purple-300'
                        }`}>
                          {promo.secao === 'hero' ? 'Topo (Hero)' : 'Seleção'}
                        </span>
                        <span className="text-[11px] text-zinc-400">Ordem #{promo.ordem ?? 0}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                    <button
                      onClick={() => handleToggleAtivo(promo)}
                      className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase ${
                        promo.ativo ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'
                      }`}
                    >
                      {promo.ativo ? 'Ativo' : 'Inativo'}
                    </button>
                    <button
                      onClick={() => openModal(promo)}
                      className="flex-1 text-center text-xs font-bold uppercase py-1.5 rounded-lg border border-cyan-neon/30 text-cyan-neon"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => handleDelete(promo.id)}
                      className="px-3 py-1.5 rounded-lg border border-red-500/30 text-red-500"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {isModalOpen && (
        <div
          onPaste={handlePaste}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
        >
          <div className="bg-eerie-black border border-white/10 rounded-2xl p-6 w-full max-w-2xl shadow-2xl relative my-auto max-h-[92vh] overflow-y-auto">
            <button onClick={closeModal} className="absolute top-4 right-4 text-neutral-500 hover:text-white">✕</button>
            <h3 className="text-xl font-display font-black uppercase tracking-wider mb-5">
              {editItem ? 'Editar Banner' : 'Novo Banner / Destaque'}
            </h3>

            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2 flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Onde aparece *</label>
                  <select
                    value={secao}
                    onChange={(e) => setSecao(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                  >
                    <option value="hero">Carrossel Principal do Topo (Hero)</option>
                    <option value="highlight">Seção Seleção Especial (Vitrine)</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Ordem</label>
                  <input
                    type="number"
                    min="0"
                    value={ordem}
                    onChange={(e) => setOrdem(e.target.value)}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Título Principal *</label>
                  <input
                    type="text"
                    value={tituloPrincipal}
                    onChange={(e) => setTituloPrincipal(e.target.value)}
                    placeholder={secao === 'hero' ? 'Ex: PROMOÇÃO DE VERÃO' : 'Ex: SELEÇÃO'}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                    required
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Destaque Colorido</label>
                  <input
                    type="text"
                    value={palavraDestaque}
                    onChange={(e) => setPalavraDestaque(e.target.value)}
                    placeholder={secao === 'hero' ? 'Ex: ATÉ 25% OFF' : 'Ex: ESPECIAL'}
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Subtítulo / Descrição</label>
                  <input
                    type="text"
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                    placeholder="Ex: Frete grátis acima de R$ 200 hoje"
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Link ao Clicar</label>
                  <input
                    type="text"
                    value={linkDestino}
                    onChange={(e) => setLinkDestino(e.target.value)}
                    placeholder="#catalogo ou /produto/..."
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
                  />
                </div>
              </div>

              {secao === 'highlight' && (
                <div className="bg-surface-dark p-4 rounded-xl border border-white/10 space-y-4">
                  <h4 className="text-xs font-bold text-cyan-neon uppercase tracking-widest">Estilo do Card da Seleção Especial</h4>
                  <div className="flex flex-wrap gap-4">
                    <label className="flex items-center gap-2 cursor-pointer text-sm">
                      <input type="radio" name="cardTipo" checked={cardTipo === 'custom'} onChange={() => setCardTipo('custom')} className="accent-cyan-neon" />
                      <span>Banner Customizado (Foto)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-sm">
                      <input type="radio" name="cardTipo" checked={cardTipo === 'product'} onChange={() => setCardTipo('product')} className="accent-cyan-neon" />
                      <span>Usar Produto do Catálogo</span>
                    </label>
                  </div>

                  {cardTipo === 'product' ? (
                    <select
                      value={cardProdutoId}
                      onChange={(e) => setCardProdutoId(e.target.value)}
                      className="w-full bg-eerie-black border border-white/10 rounded-xl px-4 py-3 text-white"
                      required
                    >
                      <option value="">-- Selecione um Produto --</option>
                      {produtos.map((p) => (
                        <option key={p.id} value={p.id}>{p.nome} - R$ {p.valor}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={cardTitulo}
                        onChange={(e) => setCardTitulo(e.target.value)}
                        placeholder="Texto Superior (Ex: NOVIDADE)"
                        className="bg-eerie-black border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm"
                      />
                      <input
                        type="text"
                        value={cardSubtitulo}
                        onChange={(e) => setCardSubtitulo(e.target.value)}
                        placeholder="Botão (Ex: Ver Agora)"
                        className="bg-eerie-black border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm"
                      />
                    </div>
                  )}
                </div>
              )}

              {(secao === 'hero' || cardTipo === 'custom') && (
                <div className="flex flex-col gap-2 bg-surface-dark border border-dashed border-white/15 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-neutral-300 uppercase tracking-widest flex items-center gap-1.5">
                      <ClipboardPaste size={14} className="text-cyan-neon" />
                      Imagem do Banner (Envie ou aperte CTRL+V)
                    </label>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleSelectImageFile(e.target.files?.[0])}
                    className="bg-eerie-black border border-white/10 rounded-xl px-3 py-2 text-xs text-neutral-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-cyan-neon/10 file:text-cyan-neon file:font-bold"
                  />
                  {imagemPreview && (
                    <img src={imagemPreview} alt="Prévia do banner" className="mt-2 h-32 w-full object-cover rounded-xl border border-white/10" />
                  )}
                </div>
              )}

              {secao === 'highlight' && (
                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Produtos Vinculados à Seção ({produtosSelecionados.length})</label>
                  <input
                    type="text"
                    value={buscaProduto}
                    onChange={(e) => setBuscaProduto(e.target.value)}
                    placeholder="Buscar produto..."
                    className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2 text-sm text-white"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-3 bg-surface-dark rounded-xl border border-white/5">
                    {produtos
                      .filter((p) => p.nome.toLowerCase().includes(buscaProduto.toLowerCase()))
                      .map((p) => (
                        <label key={p.id} className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer hover:text-white p-1">
                          <input
                            type="checkbox"
                            checked={produtosSelecionados.includes(p.id)}
                            onChange={(e) => {
                              if (e.target.checked) setProdutosSelecionados((prev) => [...prev, p.id]);
                              else setProdutosSelecionados((prev) => prev.filter((id) => id !== p.id));
                            }}
                            className="rounded accent-cyan-neon"
                          />
                          <span className="truncate">{p.nome}</span>
                        </label>
                      ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-cyan-neon text-eerie-black px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-50"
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

export default BannersTab;
