import { useState, useMemo } from 'react';
import { Layers, Plus, Minus, ClipboardPaste, CheckCircle2, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import api, { uploadMedia } from '../../../services/api';

const CombosTab = ({ produtos, categories }) => {
  const [nome, setNome] = useState('');
  const [categoria, setCategoria] = useState('Combos');
  const [badge, setBadge] = useState('COMBO');
  const [precoCombo, setPrecoCombo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [imagemFile, setImagemFile] = useState(null);
  const [imagemPreview, setImagemPreview] = useState('');
  const [selectedMap, setSelectedMap] = useState({});
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedItems = useMemo(() => {
    return Object.entries(selectedMap)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const prod = produtos.find((p) => p.id === id);
        return prod ? { prod, qty } : null;
      })
      .filter(Boolean);
  }, [selectedMap, produtos]);

  const regularSum = useMemo(() => {
    return selectedItems.reduce((acc, { prod, qty }) => {
      const unit = prod.valor_promocional && Number(prod.valor_promocional) > 0
        ? Number(prod.valor_promocional)
        : Number(prod.valor || 0);
      return acc + unit * qty;
    }, 0);
  }, [selectedItems]);

  const comboNum = parseFloat(precoCombo) || 0;
  const savings = regularSum > comboNum && comboNum > 0 ? regularSum - comboNum : 0;
  const savingsPct = regularSum > 0 && savings > 0 ? Math.round((savings / regularSum) * 100) : 0;

  const setQty = (id, delta) => {
    setSelectedMap((prev) => {
      const next = Math.max(0, Math.min(20, (prev[id] || 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const handleImagePick = (file) => {
    if (!file || !file.type?.startsWith('image/')) return;
    setImagemFile(file);
    const r = new FileReader();
    r.onload = () => setImagemPreview(String(r.result || ''));
    r.readAsDataURL(file);
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          handleImagePick(blob);
          toast.success('Foto do combo colada!');
          break;
        }
      }
    }
  };

  const handleCreateCombo = async (e) => {
    e.preventDefault();
    if (selectedItems.length < 2) {
      toast.error('Selecione pelo menos 2 produtos diferentes para montar um combo.');
      return;
    }
    if (comboNum <= 0) {
      toast.error('Informe o preço promocional do combo.');
      return;
    }
    setSaving(true);
    try {
      let imagem_url = '';
      if (imagemFile) {
        imagem_url = await uploadMedia(imagemFile, 'combos');
      }

      await api.post('/admin/marketing/combos', {
        nome: nome.trim(),
        categoria: (categoria || 'Combos').trim(),
        preco_combo: comboNum,
        badge: (badge || 'COMBO').trim(),
        descricao: descricao.trim() || null,
        imagem_url,
        itens: selectedItems.map(({ prod, qty }) => ({ produto_id: prod.id, quantidade: qty })),
      });

      toast.success('Combo criado e publicado no Catálogo!');
      setNome('');
      setPrecoCombo('');
      setDescricao('');
      setImagemFile(null);
      setImagemPreview('');
      setSelectedMap({});
    } catch (err) {
      toast.error('Erro ao criar combo: ' + (err.response?.data?.detail || err.message));
    } finally {
      setSaving(false);
    }
  };

  const catOptions = useMemo(() => {
    const names = new Set(['Combos', ...(categories || []).map((c) => c.nome)]);
    return Array.from(names);
  }, [categories]);

  return (
    <div onPaste={handlePaste} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 bg-eerie-black border border-white/5 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Layers size={18} className="text-cyan-neon" /> 1. Escolha os Produtos do Combo
            </h3>
            <p className="text-xs text-zinc-400">Selecione 2 ou mais produtos. Se tiverem sabores, o cliente poderá escolher no carrinho.</p>
          </div>
          <Link to="/admin/catalog" className="text-xs text-cyan-neon hover:underline inline-flex items-center gap-1 shrink-0">
            Ver combos no Catálogo <ArrowRight size={13} />
          </Link>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar produto por nome ou categoria..."
          className="w-full bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[430px] overflow-y-auto pr-1">
          {produtos
            .filter((p) =>
              p.nome.toLowerCase().includes(search.toLowerCase()) ||
              (p.categoria || '').toLowerCase().includes(search.toLowerCase())
            )
            .map((prod) => {
              const qty = selectedMap[prod.id] || 0;
              const price = prod.valor_promocional && Number(prod.valor_promocional) > 0
                ? Number(prod.valor_promocional)
                : Number(prod.valor || 0);
              return (
                <div
                  key={prod.id}
                  className={`p-3 rounded-xl border transition-all flex items-center gap-3 ${
                    qty > 0 ? 'bg-cyan-neon/10 border-cyan-neon/40' : 'bg-surface-dark border-white/5'
                  }`}
                >
                  {prod.imagem_url ? (
                    <img src={prod.imagem_url} alt={prod.nome} className="w-11 h-11 rounded-lg object-cover bg-white/5 shrink-0" />
                  ) : (
                    <div className="w-11 h-11 rounded-lg bg-white/5 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{prod.nome}</p>
                    <p className="text-[11px] text-zinc-400">R$ {price.toFixed(2).replace('.', ',')}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setQty(prod.id, -1)}
                      disabled={qty === 0}
                      className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-white disabled:opacity-30"
                    >
                      <Minus size={13} />
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-white">{qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty(prod.id, 1)}
                      className="w-7 h-7 rounded-lg bg-cyan-neon/20 hover:bg-cyan-neon/35 text-cyan-neon flex items-center justify-center"
                    >
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      <form onSubmit={handleCreateCombo} className="lg:col-span-5 bg-eerie-black border border-white/5 rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-white uppercase tracking-wider">2. Preço & Detalhes do Kit</h3>

        {selectedItems.length > 0 && (
          <div className="bg-surface-dark border border-white/10 rounded-xl p-3.5 space-y-2">
            <div className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">Resumo dos Itens ({selectedItems.length})</div>
            {selectedItems.map(({ prod, qty }) => (
              <div key={prod.id} className="flex justify-between text-xs text-zinc-200">
                <span className="truncate pr-2">{qty}x {prod.nome}</span>
                <span className="text-zinc-400 shrink-0">R$ {(Number(prod.valor_promocional || prod.valor || 0) * qty).toFixed(2).replace('.', ',')}</span>
              </div>
            ))}
            <div className="border-t border-white/10 pt-2 flex justify-between text-xs font-bold">
              <span className="text-zinc-400">Soma Separada:</span>
              <span className="text-white line-through">R$ {regularSum.toFixed(2).replace('.', ',')}</span>
            </div>
            {savings > 0 && (
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                <CheckCircle2 size={14} /> Cliente economiza R$ {savings.toFixed(2).replace('.', ',')} ({savingsPct}% OFF)
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Nome do Combo *</label>
          <input
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Combo Duplo Ignite + Desconto"
            className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
            required
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Preço do Combo (R$) *</label>
            <input
              type="number"
              step="0.01"
              min="1"
              value={precoCombo}
              onChange={(e) => setPrecoCombo(e.target.value)}
              placeholder="Ex: 199.90"
              className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
              required
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Badge no Card</label>
            <input
              type="text"
              value={badge}
              onChange={(e) => setBadge(e.target.value.toUpperCase())}
              placeholder="COMBO"
              className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon uppercase"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Categoria de Destino</label>
          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
            className="bg-surface-dark border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-cyan-neon"
          >
            {catOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold text-neutral-400 uppercase tracking-widest">Descrição (Opcional)</label>
          <textarea
            rows={2}
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Deixe vazio para gerar automaticamente com os itens selecionados."
            className="bg-surface-dark border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
          />
        </div>

        <div className="flex flex-col gap-1.5 bg-surface-dark border border-dashed border-white/15 rounded-xl p-3.5">
          <label className="text-[11px] font-bold text-neutral-300 uppercase tracking-widest flex items-center gap-1.5">
            <ClipboardPaste size={14} className="text-cyan-neon" /> Foto do Combo (Opcional ou CTRL+V)
          </label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => handleImagePick(e.target.files?.[0])}
            className="text-xs text-zinc-400 file:mr-2 file:py-1 file:px-3 file:rounded-lg file:border-0 file:bg-cyan-neon/10 file:text-cyan-neon file:font-bold"
          />
          {imagemPreview && (
            <img src={imagemPreview} alt="Prévia do combo" className="h-24 w-full object-cover rounded-lg mt-1" />
          )}
        </div>

        <button
          type="submit"
          disabled={saving || selectedItems.length < 2}
          className="w-full bg-cyan-neon text-eerie-black py-3.5 rounded-xl font-bold uppercase tracking-widest text-sm hover:bg-cyan-400 transition-colors disabled:opacity-40"
        >
          {saving ? 'Publicando Combo...' : 'Publicar Combo na Loja'}
        </button>
      </form>
    </div>
  );
};

export default CombosTab;
