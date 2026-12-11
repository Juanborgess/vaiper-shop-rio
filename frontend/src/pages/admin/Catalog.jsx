import React, { useState, useEffect, useMemo, useCallback } from 'react';
import api, { uploadMedia } from '../../services/api';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { 
  GripVertical, Plus, Edit2, Trash2, Upload, Image as ImageIcon, 
  CheckCircle, X, Tags, PackagePlus, FolderPlus, Search, 
  ChevronDown, ChevronRight, FolderOutput, Wind 
} from 'lucide-react';
import toast from 'react-hot-toast';

// Helper para verificar se produto tem foto real válida
const hasValidPhoto = (p) => {
  if (!p || !p.imagem_url) return false;
  const url = p.imagem_url.trim();
  if (url === '' || url === '/pwa-192x192.png' || url.includes('LOGAMARCA_VAPIER_RIO')) return false;
  return true;
};

// Conversor e compressor HTML5 Canvas para WebP ultraleve (máx 800px ~35KB)
const compressImage = async (file) => {
  if (!file) return file;
  if (file.type === 'image/svg+xml') return file;

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_SIZE = 800;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height = Math.round((height * MAX_SIZE) / width);
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width = Math.round((width * MAX_SIZE) / height);
            height = MAX_SIZE;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              const compressedFile = new File([blob], `prod_${Date.now()}.webp`, {
                type: 'image/webp',
                lastModified: Date.now()
              });
              resolve(compressedFile);
            } else {
              resolve(file);
            }
          },
          'image/webp',
          0.82
        );
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
  });
};

const uploadImage = async (file) => {
  const optimizedFile = await compressImage(file);
  return await uploadMedia(optimizedFile, 'produtos');
};

// ============================================================================
// MODAL DE EDIÇÃO / CRIAÇÃO DE PRODUTO (ISOLADO PARA VELOCIDADE MÁXIMA)
// ============================================================================
const ProductModal = ({
  isOpen,
  onClose,
  editItem,
  categorias,
  initialCategoria,
  onSaveSuccess
}) => {
  const [nome, setNome] = useState('');
  const [categoria, setCategoria] = useState('');
  const [descricao, setDescricao] = useState('');
  const [valor, setValor] = useState('');
  const [valorPromocional, setValorPromocional] = useState('');
  const [puffs, setPuffs] = useState('');
  const [badge, setBadge] = useState('');
  const [imagemFile, setImagemFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [variacoes, setVariacoes] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Sincroniza formulário sempre que editItem mudar
  useEffect(() => {
    if (isOpen) {
      setNome(editItem ? editItem.nome : '');
      setCategoria(editItem ? editItem.categoria : (initialCategoria || categorias[0]?.nome || ''));
      setDescricao(editItem ? editItem.descricao || '' : '');
      setValor(editItem && editItem.valor !== undefined ? String(editItem.valor) : '');
      setValorPromocional(editItem && editItem.valor_promocional ? String(editItem.valor_promocional) : '');
      setPuffs(editItem && editItem.puffs ? String(editItem.puffs) : '');
      setBadge(editItem ? editItem.badge || '' : '');
      setImagemFile(null);
      setPreviewUrl(editItem && editItem.imagem_url ? editItem.imagem_url : '');
      setVariacoes(editItem && editItem.variacoes ? JSON.parse(JSON.stringify(editItem.variacoes)) : []);
    }
  }, [isOpen, editItem, initialCategoria, categorias]);

  // Listener global de Ctrl + V
  useEffect(() => {
    if (!isOpen) return;

    const onGlobalPaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          e.preventDefault();
          const file = items[i].getAsFile();
          if (file) {
            handleImageSelect(file);
            toast.success('Foto colada da área de transferência!', { icon: '✨' });
          }
          break;
        }
      }
    };

    window.addEventListener('paste', onGlobalPaste);
    return () => window.removeEventListener('paste', onGlobalPaste);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleImageSelect = (file) => {
    if (!file) return;
    setImagemFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
  };

  const handleRemoveImage = () => {
    setImagemFile(null);
    setPreviewUrl('');
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            handleImageSelect(file);
            toast.success('Imagem colada!', { icon: '📸' });
          }
          break;
        }
      }
    }
  };

  const handleAddGroup = () => {
    setVariacoes(prev => [
      ...prev,
      {
        id: 'grupo_' + Date.now(),
        titulo: 'Sabores',
        obrigatorio: true,
        min: 1,
        max: 1,
        modo_selecao: 'multi_unit',
        opcoes: []
      }
    ]);
  };

  const handleRemoveGroup = (groupId) => {
    if (window.confirm('Excluir este grupo inteiro de opções?')) {
      setVariacoes(prev => prev.filter(g => g.id !== groupId));
    }
  };

  const handleGroupChange = (groupId, field, value) => {
    setVariacoes(prev => prev.map(g => {
      if (g.id === groupId) {
        const updated = { ...g, [field]: value };
        if (field === 'obrigatorio' && !value) updated.min = 0;
        if (field === 'obrigatorio' && value && updated.min === 0) updated.min = 1;
        if (field === 'modo_selecao') {
          if (value === 'single') {
            updated.max = 1;
          } else if (value === 'combo' && Number(updated.max || 1) < 2) {
            updated.max = 3;
          } else if (value === 'multi_unit') {
            updated.max = 1;
          }
        }
        return updated;
      }
      return g;
    }));
  };

  const handleAddOption = (groupId) => {
    setVariacoes(prev => prev.map(g => {
      if (g.id === groupId) {
        return {
          ...g,
          opcoes: [...g.opcoes, { id: 'op_' + Date.now(), nome: 'Nova Opção', adicional: 0, ativo: true }]
        };
      }
      return g;
    }));
  };

  const handleRemoveOption = (groupId, optionId) => {
    setVariacoes(prev => prev.map(g => {
      if (g.id === groupId) {
        return { ...g, opcoes: g.opcoes.filter(o => o.id !== optionId) };
      }
      return g;
    }));
  };

  const handleOptionChange = (groupId, optionId, field, value) => {
    setVariacoes(prev => prev.map(g => {
      if (g.id === groupId) {
        return {
          ...g,
          opcoes: g.opcoes.map(o => o.id === optionId ? { ...o, [field]: value } : o)
        };
      }
      return g;
    }));
  };

  const handleSubmit = async (e, shouldOpenNext = false) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!categoria) {
      toast.error('Selecione uma categoria.');
      return;
    }

    setIsSubmitting(true);

    try {
      let imagem_url = editItem ? editItem.imagem_url : '';

      if (imagemFile) {
        imagem_url = await uploadImage(imagemFile);
      } else if (!previewUrl || previewUrl.includes('LOGAMARCA')) {
        imagem_url = '';
      }

      const destCatObj = categorias.find(c => c.nome === categoria);

      const payload = {
        nome: nome.trim(),
        descricao: descricao.trim() || null,
        valor: parseFloat(String(valor).replace(',', '.')),
        valor_promocional: valorPromocional ? parseFloat(String(valorPromocional).replace(',', '.')) : null,
        categoria,
        categoria_id: destCatObj ? destCatObj.id : null,
        puffs: puffs ? parseInt(puffs) : null,
        badge: badge.trim() || null,
        imagem_url: imagem_url || null,
        variacoes
      };

      let savedId = editItem?.id;

      if (editItem) {
        await api.put(`/admin/products/${editItem.id}`, payload);
        toast.success(`"${nome}" atualizado!`);
      } else {
        const { data: inserted } = await api.post('/admin/products', {
          ...payload,
          ativo: true,
          ordem: 999,
        });
        savedId = inserted?.id;
        toast.success(`"${nome}" cadastrado!`);
      }

      await onSaveSuccess(savedId, payload, shouldOpenNext);
    } catch (err) {
      toast.error('Erro ao salvar: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85" 
      onPaste={handlePaste}
    >
      <div className="bg-eerie-black border border-white/10 rounded-2xl sm:rounded-3xl p-5 sm:p-7 max-w-2xl w-full max-h-[92vh] overflow-y-auto custom-scrollbar space-y-4 shadow-2xl">
        <h3 className="font-display font-black text-lg sm:text-xl text-white flex items-center justify-between">
          <span>{editItem ? 'Editar Produto' : 'Novo Produto'}</span>
          <span className="text-[10px] font-normal text-neutral-400 bg-white/5 px-2.5 py-1 rounded-full flex items-center gap-1.5">
            <ImageIcon size={12} className="text-cyan-neon"/> Cole com CTRL+V
          </span>
        </h3>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Nome do Produto *</label>
            <input 
              type="text"
              required
              placeholder="Ex: Elfbar BC10000 Puffs"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="w-full bg-[#181818] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-cyan-neon"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Categoria *</label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full bg-[#181818] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-cyan-neon"
              >
                {categorias.map((c) => (
                  <option key={c.id || c.nome} value={c.nome}>{c.nome}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Badge (Opcional)</label>
              <input 
                type="text"
                placeholder="Ex: Lançamento, Mais Vendido"
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                className="w-full bg-[#181818] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-cyan-neon"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Preço Normal (R$) *</label>
              <input 
                type="text"
                required
                placeholder="Ex: 120.00"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="w-full bg-[#181818] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-cyan-neon"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Preço Promo (R$)</label>
              <input 
                type="text"
                placeholder="Ex: 99.90 (deixe vazio se não tiver)"
                value={valorPromocional}
                onChange={(e) => setValorPromocional(e.target.value)}
                className="w-full bg-[#181818] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-cyan-neon"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-purple-electric uppercase tracking-wider block mb-1 flex items-center gap-1">
                <Wind size={12} /> Puffs (Vaiper)
              </label>
              <input 
                type="number"
                placeholder="Ex: 10000"
                value={puffs}
                onChange={(e) => setPuffs(e.target.value)}
                className="w-full bg-[#181818] border border-purple-electric/30 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-purple-electric"
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-1">Descrição</label>
            <textarea 
              rows={2}
              placeholder="Informações adicionais, detalhes técnicos..."
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="w-full bg-[#181818] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-cyan-neon resize-none"
            />
          </div>

          {/* Seção Foto com WebP Ultraleve e Ctrl+V */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">Foto do Produto</label>
              <span className="text-[10px] text-cyan-neon font-semibold bg-cyan-neon/10 px-2 py-0.5 rounded-full border border-cyan-neon/20">
                Otimização WebP ativa (~35 KB)
              </span>
            </div>

            <div className="mb-2.5 p-2.5 bg-linear-to-r from-cyan-neon/10 to-purple-electric/10 border border-cyan-neon/20 rounded-xl flex items-center gap-2">
              <span className="text-base shrink-0">⚡</span>
              <p className="text-[11px] text-neutral-300 leading-tight">
                <strong>Dica:</strong> Copie qualquer imagem e aperte <kbd className="px-1 py-0.5 bg-white/10 rounded font-mono text-cyan-neon font-bold">CTRL + V</kbd> nesta tela! Ou escolha um arquivo:
              </p>
            </div>
            
            {previewUrl ? (
              <div className="flex items-center gap-3 bg-[#181818] border border-white/10 rounded-xl p-2.5">
                <div className="relative w-20 h-20 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                  <img 
                    src={previewUrl} 
                    alt="Pré-visualização" 
                    className="w-full h-full object-contain p-1"
                    onError={(e) => { e.target.src = '/pwa-192x192.png'; }}
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    title="Remover imagem"
                    className="absolute top-1 right-1 p-1 bg-red-500/80 hover:bg-red-500 text-white rounded-md transition-colors cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>

                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    {imagemFile ? (
                      <span className="text-[10px] font-bold text-cyan-neon bg-cyan-neon/10 px-2 py-0.5 rounded-full flex items-center gap-1 border border-cyan-neon/20">
                        <CheckCircle size={11} /> Nova foto (WebP)
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 flex items-center gap-1">
                        <CheckCircle size={11} /> Foto salva
                      </span>
                    )}
                  </div>

                  <p className="text-[10px] text-neutral-400">
                    Aperte <kbd className="px-1 bg-white/10 rounded font-mono text-cyan-neon font-bold">CTRL+V</kbd> ou escolha outro arquivo:
                  </p>

                  <input 
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleImageSelect(e.target.files[0]);
                      }
                    }}
                    className="w-full text-xs text-neutral-400 file:mr-2 file:py-1 file:px-2 file:rounded-md file:border-0 file:text-[10px] file:font-bold file:bg-cyan-neon/15 file:text-cyan-neon hover:file:bg-cyan-neon/25 file:cursor-pointer"
                  />
                </div>
              </div>
            ) : (
              <div 
                onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(false);
                  const file = e.dataTransfer?.files?.[0];
                  if (file && file.type.startsWith('image/')) {
                    handleImageSelect(file);
                    toast.success('Foto carregada!');
                  }
                }}
                className={`border-2 border-dashed rounded-xl p-4 text-center transition-all ${
                  isDraggingOver 
                    ? 'border-cyan-neon bg-cyan-neon/10' 
                    : 'border-white/10 bg-[#141414] hover:border-white/20'
                }`}
              >
                <div className="w-10 h-10 mx-auto rounded-full bg-white/5 flex items-center justify-center text-neutral-400 mb-1.5">
                  <Upload size={18} />
                </div>
                <p className="text-xs font-bold text-white mb-0.5">
                  Arraste ou pressione <kbd className="px-1.5 py-0.5 bg-white/10 rounded font-mono text-cyan-neon font-bold">CTRL + V</kbd>
                </p>
                <p className="text-[10px] text-neutral-400 mb-2.5">
                  Ou escolha do seu celular / computador
                </p>
                <label className="inline-block cursor-pointer bg-white/10 hover:bg-white/20 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-colors active:scale-95">
                  Escolher Arquivo
                  <input 
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleImageSelect(e.target.files[0]);
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Seção Variações / Sabores */}
          <div className="border-t border-white/10 pt-4 mt-4">
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-black text-cyan-neon uppercase tracking-wider block">Opções / Sabores</label>
              <button
                type="button"
                onClick={handleAddGroup}
                className="text-[10px] text-neutral-400 hover:text-white font-bold flex items-center gap-1 uppercase tracking-widest transition-colors bg-white/5 px-2.5 py-1 rounded-lg cursor-pointer active:scale-95"
              >
                <Plus size={12} /> Add Grupo
              </button>
            </div>
            
            <div className="space-y-3">
              {variacoes.length === 0 ? (
                <p className="text-[11px] text-neutral-500 bg-white/5 p-3 rounded-xl text-center border border-dashed border-white/10">
                  Nenhuma variação adicionada. Ex: Sabores, Resistências, Cores...
                </p>
              ) : (
                variacoes.map((group) => (
                  <div key={group.id} className="bg-[#181818] border border-white/10 rounded-xl overflow-hidden">
                    <div className="p-3 space-y-2">
                      <input
                        type="text"
                        value={group.titulo}
                        onChange={(e) => handleGroupChange(group.id, 'titulo', e.target.value)}
                        className="w-full bg-transparent border-b border-white/10 pb-1 text-xs font-black text-white uppercase tracking-wider focus:outline-none focus:border-cyan-neon placeholder-neutral-600"
                        placeholder="TÍTULO DO GRUPO (EX: SABORES)"
                      />
                      
                      <div className="flex flex-wrap items-center gap-2.5 text-[10px] uppercase font-bold text-neutral-400">
                        <div className="w-full sm:w-auto flex items-center gap-1.5">
                          <span className="shrink-0">Modo:</span>
                          <select
                            value={group.modo_selecao || (Number(group.max || 1) > 1 ? 'combo' : 'single')}
                            onChange={(e) => handleGroupChange(group.id, 'modo_selecao', e.target.value)}
                            className="flex-1 sm:flex-none bg-[#0A0A0A] border border-white/10 rounded-lg px-2 py-1 text-[11px] font-semibold text-cyan-neon focus:outline-none focus:border-cyan-neon [color-scheme:dark]"
                          >
                            <option value="multi_unit">Múltiplos Sabores (soma unidades)</option>
                            <option value="combo">Combo / Pacote (repete sabor)</option>
                            <option value="single">Escolha Única (1 opção)</option>
                          </select>
                        </div>

                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={group.obrigatorio}
                            onChange={(e) => handleGroupChange(group.id, 'obrigatorio', e.target.checked)}
                            className="rounded bg-black border-white/20 accent-cyan-neon w-3.5 h-3.5 cursor-pointer"
                          />
                          <span>Obrigatório</span>
                        </label>

                        {(group.modo_selecao || (Number(group.max || 1) > 1 ? 'combo' : 'single')) === 'combo' && (
                          <>
                            <div className="flex items-center gap-1">
                              <span>Min:</span>
                              <input
                                type="number"
                                min="0"
                                max="20"
                                value={group.min}
                                onChange={(e) => handleGroupChange(group.id, 'min', parseInt(e.target.value) || 0)}
                                className="w-11 bg-[#0A0A0A] border border-white/10 rounded p-1 text-center text-white focus:outline-none focus:border-cyan-neon"
                              />
                            </div>

                            <div className="flex items-center gap-1">
                              <span>Max:</span>
                              <input
                                type="number"
                                min="2"
                                max="20"
                                value={group.max}
                                onChange={(e) => handleGroupChange(group.id, 'max', parseInt(e.target.value) || 2)}
                                className="w-11 bg-[#0A0A0A] border border-white/10 rounded p-1 text-center text-white focus:outline-none focus:border-cyan-neon"
                              />
                            </div>
                          </>
                        )}
                        
                        <div className="ml-auto">
                          <button
                            type="button"
                            onClick={() => handleRemoveGroup(group.id)}
                            className="text-red-400 hover:text-red-300 p-1.5 bg-red-500/10 rounded-md transition-colors cursor-pointer"
                            title="Remover Grupo"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="bg-[#121212] p-3 border-t border-white/10">
                      <div className="space-y-2">
                        {group.opcoes.map((opt) => (
                          <div 
                            key={opt.id} 
                            className={`flex flex-col sm:flex-row sm:items-center gap-2 p-2 rounded-lg border transition-colors ${
                              opt.ativo ? 'border-cyan-neon/20 bg-cyan-neon/5' : 'border-neutral-700 bg-neutral-900/50'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <input
                                type="text"
                                value={opt.nome}
                                onChange={(e) => handleOptionChange(group.id, opt.id, 'nome', e.target.value)}
                                className="w-full bg-transparent border-0 px-1 py-0.5 text-xs text-white focus:outline-none placeholder-neutral-600"
                                placeholder="Opção (ex: Watermelon Ice)"
                              />
                            </div>
                            <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0 border-t border-white/5 sm:border-t-0">
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] text-neutral-500 sm:hidden">+R$</span>
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0"
                                  value={opt.adicional}
                                  onChange={(e) => handleOptionChange(group.id, opt.id, 'adicional', parseFloat(e.target.value) || 0)}
                                  className="w-20 bg-[#0A0A0A] border border-white/10 rounded px-1.5 py-1 text-xs text-white text-center focus:outline-none focus:border-cyan-neon"
                                  placeholder="+ 0,00"
                                />
                              </div>
                              <label className="flex items-center gap-1.5 text-[10px] text-neutral-400 cursor-pointer">
                                <input 
                                  type="checkbox"
                                  checked={opt.ativo}
                                  onChange={(e) => handleOptionChange(group.id, opt.id, 'ativo', e.target.checked)}
                                  title="Ativo / Inativo"
                                  className="rounded bg-black border-white/20 accent-cyan-neon w-3.5 h-3.5 cursor-pointer"
                                />
                                <span className="sm:hidden">Ativo</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => handleRemoveOption(group.id, opt.id)}
                                className="w-7 h-7 flex items-center justify-center text-neutral-500 hover:text-red-400 rounded-md hover:bg-red-500/10 cursor-pointer"
                                aria-label="Remover opção"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleAddOption(group.id)}
                          className="text-[10px] text-cyan-neon hover:text-white font-bold flex items-center gap-1 pt-1 ml-1 uppercase tracking-widest transition-colors cursor-pointer"
                        >
                          <Plus size={11} /> Add Opção
                        </button>
                      </div>
                    </div>

                  </div>
                ))
              )}
            </div>
          </div>

          {/* Botões do Rodapé */}
          <div className="flex flex-col sm:flex-row gap-2 pt-4 mt-3 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="sm:w-28 bg-transparent border border-white/10 text-neutral-400 py-3 rounded-xl text-xs font-bold uppercase hover:bg-white/5 transition-colors cursor-pointer active:scale-95"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={(e) => handleSubmit(e, true)}
              className="flex-1 bg-linear-to-r from-emerald-400 to-teal-400 text-black py-3 rounded-xl text-xs font-black uppercase tracking-wider shadow-lg shadow-emerald-500/20 hover:brightness-110 disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              {isSubmitting ? 'Salvando...' : 'Salvar e Próximo Pendente ➔'}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 bg-cyan-neon text-black py-3 rounded-xl text-xs font-black uppercase tracking-wider shadow-lg shadow-cyan-neon/20 hover:bg-cyan-400 disabled:opacity-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              {isSubmitting ? 'Salvando...' : (editItem ? 'Salvar e Fechar' : 'Cadastrar Produto')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ============================================================================
// COMPONENTE PRINCIPAL: CATALOG
// ============================================================================
const Catalog = () => {
  const [produtos, setProdutos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  
  // Modais State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalEditItem, setModalEditItem] = useState(null);
  const [modalInitialCategory, setModalInitialCategory] = useState(null);

  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editCategoryItem, setEditCategoryItem] = useState(null);
  const [categoryNome, setCategoryNome] = useState('');
  const [isCategorySubmitting, setIsCategorySubmitting] = useState(false);
  
  const [collapsedCats, setCollapsedCats] = useState({});
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [moveProduct, setMoveProduct] = useState(null);
  const [moveTargetCategory, setMoveTargetCategory] = useState('');
  const [photoFilter, setPhotoFilter] = useState('all');

  const toggleCategory = useCallback((catName) => {
    setCollapsedCats(prev => ({ ...prev, [catName]: !prev[catName] }));
  }, []);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [catRes, prodRes] = await Promise.all([
        api.get('/admin/categories'),
        api.get('/admin/products'),
      ]);

      if (catRes.data) setCategorias(catRes.data);
      if (prodRes.data) setProdutos(prodRes.data);
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
      toast.error('Erro ao carregar catálogo: ' + (err.response?.data?.detail || err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAtivo = async (id, currentStatus) => {
    try {
      await api.put(`/admin/products/${id}`, { ativo: !currentStatus });
      toast.success(currentStatus ? 'Produto desativado (Esgotado)' : 'Produto ativado (Em Estoque)');
      setProdutos(prev => prev.map(p => p.id === id ? { ...p, ativo: !currentStatus } : p));
    } catch (err) {
      toast.error('Erro ao alternar status: ' + (err.response?.data?.detail || err.message));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir este produto?')) return;

    try {
      const { data } = await api.delete(`/admin/products/${id}`);
      if (data?.soft_deleted) {
        toast('Produto desativado (possui histórico de pedidos).', { icon: '⚠️' });
        setProdutos(prev => prev.map(p => p.id === id ? { ...p, ativo: false } : p));
      } else {
        toast.success('Produto excluído com sucesso.');
        setProdutos(prev => prev.filter(p => p.id !== id));
      }
    } catch (err) {
      toast.error('Erro ao excluir: ' + (err.response?.data?.detail || err.message));
    }
  };

  const openProductModal = useCallback((item = null, forceCategoria = null) => {
    setModalEditItem(item);
    setModalInitialCategory(forceCategoria);
    setIsModalOpen(true);
  }, []);

  const closeProductModal = useCallback(() => {
    setIsModalOpen(false);
    setModalEditItem(null);
    setModalInitialCategory(null);
  }, []);

  const handleSaveProductSuccess = useCallback(async (savedId, payload, shouldOpenNext) => {
    const updatedList = produtos.map(p => p.id === savedId ? { ...p, ...payload } : p);
    if (!produtos.some(p => p.id === savedId)) {
      updatedList.push({ id: savedId, ...payload, ativo: true });
    }
    setProdutos(updatedList);

    if (shouldOpenNext) {
      const currentIndex = updatedList.findIndex(p => p.id === savedId);
      const nextPending = 
        updatedList.slice(currentIndex + 1).find(p => !hasValidPhoto(p)) ||
        updatedList.find(p => !hasValidPhoto(p) && p.id !== savedId);

      if (nextPending) {
        setModalEditItem(nextPending);
        toast('Abrindo próximo produto pendente...', { icon: '➡️' });
      } else {
        closeProductModal();
        toast.success('🎉 Todos os produtos já possuem fotos cadastradas!');
      }
    } else {
      closeProductModal();
    }

    fetchData();
  }, [produtos, closeProductModal]);

  // Funções de Categoria
  const openCategoryModal = useCallback((item = null) => {
    setEditCategoryItem(item);
    setCategoryNome(item ? item.nome : '');
    setIsCategoryModalOpen(true);
  }, []);

  const closeCategoryModal = useCallback(() => {
    setIsCategoryModalOpen(false);
    setEditCategoryItem(null);
    setCategoryNome('');
  }, []);

  const handleCategorySubmit = async (e) => {
    e.preventDefault();
    setIsCategorySubmitting(true);
    try {
      const nomeFormatado = categoryNome.trim();
      if (editCategoryItem) {
        await api.put(`/admin/categories/${editCategoryItem.id}`, {
          nome: nomeFormatado,
          ordem: editCategoryItem.ordem ?? 0,
        });
        toast.success('Categoria atualizada!');
      } else {
        await api.post('/admin/categories', { nome: nomeFormatado, ordem: categorias.length });
        toast.success('Categoria criada!');
      }
      closeCategoryModal();
      fetchData();
    } catch (err) {
      toast.error('Erro ao salvar categoria: ' + (err.response?.data?.detail || err.message));
    } finally {
      setIsCategorySubmitting(false);
    }
  };

  const handleCategoryDelete = async (id, nome) => {
    const produtosDestaCategoria = produtos.filter(p => p.categoria === nome || p.categoria_id === id);
    if (produtosDestaCategoria.length > 0) {
      toast.error('Existem produtos nesta categoria! Mova-os primeiro.');
      return;
    }
    if (!window.confirm('Tem certeza que deseja excluir esta categoria permanentemente?')) return;
    try {
      await api.delete(`/admin/categories/${id}`);
      toast.success('Categoria excluída!');
      fetchData();
    } catch (err) {
      toast.error('Erro: ' + (err.response?.data?.detail || err.message));
    }
  };

  // Modal rápido de Mover Produto
  const handleMoveSubmit = async (e) => {
    e.preventDefault();
    if (!moveProduct || !moveTargetCategory) return;
    try {
      const destCatObj = categorias.find(c => c.nome === moveTargetCategory);
      if (!destCatObj) return;

      await api.put(`/admin/products/${moveProduct.id}`, {
        categoria: moveTargetCategory,
        categoria_id: destCatObj.id,
      });

      setProdutos(prev => prev.map(p =>
        p.id === moveProduct.id ? { ...p, categoria: moveTargetCategory, categoria_id: destCatObj.id } : p
      ));

      toast.success('Produto movido com sucesso!');
      setIsMoveModalOpen(false);
    } catch (err) {
      toast.error('Erro ao mover: ' + (err.response?.data?.detail || err.message));
    }
  };

  // Drag and Drop (Nested: Categoria e Produto)
  const handleDragEnd = async (result) => {
    const { source, destination, type, draggableId } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;

    if (type === 'categoria') {
      const items = Array.from(categorias);
      const [reorderedItem] = items.splice(source.index, 1);
      items.splice(destination.index, 0, reorderedItem);

      setCategorias(items);
      const updates = items.map((item, index) => ({
        id: item.id,
        ordem: index,
      }));

      try {
        await api.patch('/admin/categories/reorder', updates);
      } catch (err) {
        console.error('Erro no drag de categorias:', err);
        toast.error('Erro ao reordenar: ' + (err.response?.data?.detail || err.message));
      }
      return;
    }

    if (type === 'produto') {
      const destCategory = destination.droppableId;
      const itemToMove = produtos.find(p => String(p.id) === draggableId);
      if (!itemToMove) return;

      let newProdutos = [...produtos];
      newProdutos = newProdutos.filter(p => String(p.id) !== draggableId);

      const destCatObj = categorias.find(c => c.nome === destCategory);
      const destItems = newProdutos.filter(p => p.categoria === destCategory).sort((a,b) => (a.ordem || 0) - (b.ordem || 0));
      const updatedItem = { ...itemToMove, categoria: destCategory, categoria_id: destCatObj?.id || itemToMove.categoria_id };
      destItems.splice(destination.index, 0, updatedItem);

      newProdutos = newProdutos.filter(p => p.categoria !== destCategory);
      newProdutos = [...newProdutos, ...destItems];
      newProdutos = newProdutos.map((p, i) => ({ ...p, ordem: i }));

      setProdutos(newProdutos);
      const updates = newProdutos.map((item) => ({
        id: item.id,
        categoria: item.categoria,
        categoria_id: categorias.find(c => c.nome === item.categoria)?.id || item.categoria_id,
        ordem: item.ordem,
      }));

      try {
        await api.patch('/admin/products/reorder', updates);
      } catch (err) {
        console.error('Erro no drag de produtos:', err);
        toast.error('Erro ao mover/reordenar: ' + (err.response?.data?.detail || err.message));
      }
    }
  };

  const normalizeString = (str) => str ? str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() : "";

  // MEMORIZAÇÕES PARA PERFORMANCE INSTANTÂNEA
  const totalProducts = produtos.length;
  const completedPhotos = useMemo(() => produtos.filter(hasValidPhoto).length, [produtos]);
  const pendingPhotos = totalProducts - completedPhotos;
  const progressPercent = totalProducts > 0 ? Math.round((completedPhotos / totalProducts) * 100) : 0;

  const isSearchActive = search.trim().length > 0;
  const isFilterActive = isSearchActive || photoFilter !== 'all';

  const filteredProdutos = useMemo(() => {
    if (!isFilterActive) return produtos;
    const term = normalizeString(search);
    return produtos.filter((p) => {
      const matchesSearch = !term || normalizeString(p.nome).includes(term) || normalizeString(p.categoria).includes(term) || (p.puffs && String(p.puffs).includes(term));
      if (!matchesSearch) return false;

      if (photoFilter === 'pending') return !hasValidPhoto(p);
      if (photoFilter === 'completed') return hasValidPhoto(p);
      return true;
    });
  }, [produtos, search, photoFilter, isFilterActive]);

  const groupedProdutos = useMemo(() => {
    return categorias.map(cat => ({
      id: cat.id,
      categoria: cat.nome,
      rawCategory: cat,
      produtos: (isFilterActive ? filteredProdutos : produtos)
        .filter(p => p.categoria === cat.nome || p.categoria_id === cat.id)
        .sort((a,b) => (a.ordem || 0) - (b.ordem || 0))
    })).filter(g => !isFilterActive || g.produtos.length > 0);
  }, [categorias, produtos, filteredProdutos, isFilterActive]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      
      {/* Top Header Responsivo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-black uppercase text-white tracking-wider flex items-center gap-2">
            Catálogo
          </h1>
          <p className="text-xs text-neutral-400">Gerencie suas categorias e produtos na vitrine.</p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => openCategoryModal()}
            className="flex-1 sm:flex-none bg-transparent border border-cyan-neon text-cyan-neon px-3.5 py-2.5 rounded-xl font-bold uppercase text-[11px] sm:text-xs tracking-wider flex items-center justify-center gap-1.5 hover:bg-cyan-neon/10 transition-colors shadow-sm cursor-pointer whitespace-nowrap active:scale-95"
          >
            <FolderPlus size={15} /> Nova Categoria
          </button>
          <button
            onClick={() => openProductModal()}
            className="flex-1 sm:flex-none bg-cyan-neon text-black px-3.5 py-2.5 rounded-xl font-bold uppercase text-[11px] sm:text-xs tracking-wider flex items-center justify-center gap-1.5 hover:bg-cyan-400 transition-colors shadow-lg shadow-cyan-neon/20 cursor-pointer whitespace-nowrap active:scale-95"
          >
            <PackagePlus size={15} /> Novo Produto
          </button>
        </div>
      </div>

      {/* Dashboard de Progresso das Fotos Responsivo */}
      <div className="bg-eerie-black border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 shadow-xl">
        <div className="flex-1">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5 whitespace-nowrap">
                <ImageIcon size={14} className="text-cyan-neon shrink-0" /> Fotos no Catálogo
              </span>
              <span className="text-[10px] font-black text-cyan-neon bg-cyan-neon/10 px-2.5 py-0.5 rounded-full border border-cyan-neon/20 whitespace-nowrap">
                {completedPhotos} de {totalProducts} ({progressPercent}%)
              </span>
            </div>
            <span className="text-[11px] text-neutral-400 font-medium">
              {pendingPhotos === 0 ? '🎉 Todas as fotos cadastradas!' : `${pendingPhotos} pendente(s)`}
            </span>
          </div>

          <div className="w-full bg-[#0A0A0A] h-2.5 rounded-full overflow-hidden border border-white/5">
            <div 
              className="bg-linear-to-r from-cyan-neon to-purple-electric h-full transition-all duration-500 rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:flex-nowrap sm:items-center sm:gap-2 shrink-0 w-full md:w-auto">
          <button
            onClick={() => setPhotoFilter('all')}
            className={`py-2 px-2.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-all text-center flex items-center justify-center cursor-pointer whitespace-nowrap active:scale-95 ${
              photoFilter === 'all'
                ? 'bg-cyan-neon text-black shadow-md shadow-cyan-neon/20'
                : 'bg-[#181818] text-neutral-400 hover:text-white border border-white/5'
            }`}
          >
            Todos ({totalProducts})
          </button>
          <button
            onClick={() => setPhotoFilter('pending')}
            className={`py-2 px-2.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-all text-center flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap active:scale-95 ${
              photoFilter === 'pending'
                ? 'bg-amber-400 text-black shadow-md shadow-amber-400/20'
                : 'bg-[#181818] text-neutral-400 hover:text-white border border-white/5'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
            Pendentes ({pendingPhotos})
          </button>
          <button
            onClick={() => setPhotoFilter('completed')}
            className={`py-2 px-2.5 rounded-xl text-[10px] sm:text-xs font-bold uppercase tracking-wider transition-all text-center flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap active:scale-95 ${
              photoFilter === 'completed'
                ? 'bg-emerald-400 text-black shadow-md shadow-emerald-400/20'
                : 'bg-[#181818] text-neutral-400 hover:text-white border border-white/5'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
            Com Foto ({completedPhotos})
          </button>
        </div>
      </div>

      {/* Tabela Unificada de Produtos com Acordeão */}
      <div className="bg-eerie-black border border-white/10 rounded-2xl overflow-hidden shadow-xl">
        <div className="p-4 md:p-5 border-b border-white/10">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none" size={17} />
            <input 
              type="text"
              placeholder="Buscar por nome, categoria ou puffs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[#181818] border border-white/10 hover:border-white/20 rounded-xl pl-10 pr-4 py-3 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-neon transition-colors"
            />
          </div>
          {isSearchActive && (
            <p className="text-xs text-amber-500 mt-2 font-medium">A reordenação por arrastar está pausada durante a busca.</p>
          )}
        </div>

        {/* Cabeçalho da Tabela (Ocultado no Mobile) */}
        <div className="hidden md:flex items-center text-[10px] text-neutral-500 font-bold uppercase tracking-widest px-6 py-4 border-b border-white/5 bg-[#141414]">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-8 shrink-0"></div>
            <div className="w-12 shrink-0">Foto</div>
            <div className="flex-1 min-w-0 pr-2">Nome & Puffs</div>
          </div>
          <div className="flex items-center justify-end gap-4">
            <div className="w-32 shrink-0 text-center">Preço (R$)</div>
            <div className="w-32 shrink-0 text-center">Estoque</div>
            <div className="w-32 shrink-0 text-right">Ações</div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center items-center py-20">
            <div className="w-10 h-10 border-4 border-cyan-neon/20 border-t-cyan-neon rounded-full animate-spin" />
          </div>
        ) : groupedProdutos.length === 0 ? (
          <div className="text-center py-16 text-neutral-500 text-xs">
            {isSearchActive ? 'Nenhum produto encontrado na busca.' : 'Seu catálogo está vazio.'}
          </div>
        ) : (
          <DragDropContext onDragEnd={handleDragEnd}>
            <Droppable droppableId="board-categorias" type="categoria" direction="vertical" isDropDisabled={isSearchActive}>
              {(providedBoard) => (
                <div 
                  {...providedBoard.droppableProps} 
                  ref={providedBoard.innerRef}
                  className="divide-y divide-white/5"
                >
                  {groupedProdutos.map((group, index) => (
                    <Draggable 
                      key={'cat-' + group.id} 
                      draggableId={'cat-' + String(group.id)} 
                      index={index}
                      isDragDisabled={isSearchActive}
                    >
                      {(providedCat, snapshotCat) => (
                        <div
                          ref={providedCat.innerRef}
                          {...providedCat.draggableProps}
                          className={`group-category ${snapshotCat.isDragging ? 'bg-[#1e1e1e] shadow-2xl z-50 ring-1 ring-cyan-neon/50' : ''}`}
                        >
                          {/* Cabeçalho da Categoria com Acordeão */}
                          <div 
                            className="px-4 py-3 bg-[#141414] border-b border-white/5 flex flex-wrap sm:flex-nowrap items-center justify-between group/header hover:bg-white/5 transition-colors cursor-pointer select-none"
                            onClick={() => toggleCategory(group.categoria)}
                          >
                            <div className="flex items-center gap-2">
                              <div 
                                {...providedCat.dragHandleProps} 
                                onClick={(e) => e.stopPropagation()} 
                                className={`p-1 text-neutral-500 hover:text-cyan-neon cursor-grab touch-none ${isSearchActive ? 'opacity-20 cursor-not-allowed' : ''}`}
                                title={isSearchActive ? "Ordenação pausada na busca" : "Arraste para reordenar a categoria"}
                              >
                                <GripVertical size={18} />
                              </div>
                              <h3 className="text-cyan-neon font-black text-xs uppercase tracking-widest flex items-center gap-2">
                                {collapsedCats[group.categoria] && !isSearchActive ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                                {group.categoria}
                                <span className="text-[10px] text-neutral-400 font-normal lowercase tracking-normal">
                                  ({group.produtos.length} {group.produtos.length === 1 ? 'item' : 'itens'})
                                </span>
                                <button 
                                  onClick={(e) => { e.stopPropagation(); openCategoryModal(group.rawCategory); }} 
                                  className="opacity-70 hover:opacity-100 text-neutral-400 hover:text-white transition-opacity p-1 ml-1 cursor-pointer"
                                  title="Renomear Categoria"
                                >
                                  <Edit2 size={12} />
                                </button>
                              </h3>
                            </div>

                            <div className="flex items-center gap-2 mt-2 sm:mt-0 opacity-85 group-hover/header:opacity-100 transition-opacity ml-8 sm:ml-0">
                              <button 
                                onClick={(e) => { e.stopPropagation(); openProductModal(null, group.categoria); }} 
                                className="text-[9px] text-black bg-cyan-neon px-2.5 py-1 rounded-lg font-bold uppercase tracking-widest flex items-center gap-1 hover:bg-cyan-400 shadow-md cursor-pointer active:scale-95"
                              >
                                <Plus size={10} /> Add Produto Aqui
                              </button>
                              {group.produtos.length === 0 && (
                                <button 
                                  onClick={(e) => { e.stopPropagation(); handleCategoryDelete(group.id, group.categoria); }} 
                                  className="text-neutral-500 hover:text-red-500 p-1.5 bg-white/5 rounded-lg hover:bg-red-500/10 transition-colors ml-1 cursor-pointer"
                                  title="Excluir Categoria Vazia"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Lista de Produtos da Categoria */}
                          <Droppable droppableId={group.categoria} type="produto" isDropDisabled={isSearchActive}>
                            {(providedProd) => (
                              <div 
                                {...providedProd.droppableProps} 
                                ref={providedProd.innerRef}
                                className={`divide-y divide-white/5 ${collapsedCats[group.categoria] && !isSearchActive ? 'hidden' : 'min-h-[10px]'}`}
                              >
                                {group.produtos.length === 0 && !isSearchActive && (
                                  <div className="py-8 text-center text-neutral-500 text-[10px] uppercase font-bold tracking-widest border border-dashed border-white/10 m-4 rounded-xl flex flex-col items-center justify-center gap-2 bg-[#0A0A0A]/50">
                                    <p>Nenhum produto em {group.categoria}</p>
                                  </div>
                                )}
                                {group.produtos.map((produto, prodIndex) => (
                                  <Draggable 
                                    key={produto.id} 
                                    draggableId={String(produto.id)} 
                                    index={prodIndex}
                                    isDragDisabled={isSearchActive}
                                  >
                                    {(providedItem, snapshotItem) => (
                                      <div
                                        ref={providedItem.innerRef}
                                        {...providedItem.draggableProps}
                                        className={`px-4 md:px-6 py-4 flex flex-col md:flex-row items-stretch md:items-center gap-3 transition-colors ${
                                          snapshotItem.isDragging 
                                            ? 'bg-[#1e1e1e] shadow-2xl z-50 ring-1 ring-cyan-neon/50 rounded-xl' 
                                            : !produto.ativo ? 'opacity-50 hover:bg-white/5' : 'hover:bg-white/5'
                                        }`}
                                      >
                                        {/* Linha Superior: Drag Handle + Foto + Nome + Puffs */}
                                        <div className="flex items-center gap-3 w-full md:w-auto md:flex-1 min-w-0">
                                          <div 
                                            {...providedItem.dragHandleProps} 
                                            className={`p-2 -ml-2 text-neutral-500 hover:text-white cursor-grab touch-none ${isSearchActive ? 'opacity-20 cursor-not-allowed' : ''}`}
                                          >
                                            <GripVertical size={20} />
                                          </div>

                                          <div 
                                            onClick={() => openProductModal(produto)}
                                            className="w-12 h-12 rounded-xl bg-[#141414] flex items-center justify-center p-1 shrink-0 border border-white/10 relative cursor-pointer hover:border-cyan-neon/50 transition-all group/thumb"
                                            title="Clique para editar ou alterar foto"
                                          >
                                            <img 
                                              src={produto.imagem_url || '/pwa-192x192.png'} 
                                              alt={produto.nome} 
                                              className="w-full h-full object-contain"
                                              onError={(e) => { e.target.src = '/pwa-192x192.png'; }}
                                            />
                                            {hasValidPhoto(produto) ? (
                                              <span 
                                                className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-eerie-black" 
                                                title="Foto cadastrada" 
                                              />
                                            ) : (
                                              <span 
                                                className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-400 rounded-full border-2 border-eerie-black animate-pulse" 
                                                title="Pendente de foto" 
                                              />
                                            )}
                                          </div>

                                          <div className="flex-1 min-w-0 pr-2">
                                            <div className="flex items-center gap-2">
                                              <h4 
                                                onClick={() => openProductModal(produto)}
                                                className="text-sm font-bold text-white uppercase truncate cursor-pointer hover:text-cyan-neon transition-colors"
                                              >
                                                {produto.nome}
                                              </h4>
                                              {produto.puffs && (
                                                <span className="hidden sm:inline-flex text-[9px] font-black text-purple-electric bg-purple-electric/10 px-2 py-0.5 rounded-full border border-purple-electric/20 items-center gap-1">
                                                  <Wind size={10} /> {produto.puffs.toLocaleString()} puffs
                                                </span>
                                              )}
                                              {hasValidPhoto(produto) ? (
                                                <span className="hidden sm:inline-flex text-[9px] font-black text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                                  Foto OK
                                                </span>
                                              ) : (
                                                <span 
                                                  onClick={() => openProductModal(produto)}
                                                  className="cursor-pointer text-[9px] font-bold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 px-2 py-0.5 rounded-full border border-amber-500/20 transition-colors"
                                                >
                                                  + Add Foto
                                                </span>
                                              )}
                                            </div>
                                            
                                            {/* Preço embutido abaixo do nome no Mobile */}
                                            <div className="flex items-center gap-2 mt-1 md:hidden">
                                              {produto.valor_promocional ? (
                                                <>
                                                  <span className="text-sm font-black text-cyan-neon">
                                                    R$ {Number(produto.valor_promocional).toFixed(2).replace('.', ',')}
                                                  </span>
                                                  <span className="text-[10px] text-neutral-500 font-bold line-through">
                                                    R$ {Number(produto.valor).toFixed(2).replace('.', ',')}
                                                  </span>
                                                </>
                                              ) : (
                                                <span className="text-sm font-black text-cyan-neon">
                                                  R$ {Number(produto.valor).toFixed(2).replace('.', ',')}
                                                </span>
                                              )}
                                              {produto.puffs && (
                                                <span className="text-[10px] text-purple-electric font-bold">
                                                  • {produto.puffs} puffs
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        </div>

                                        {/* Linha Inferior no Mobile / Colunas no Desktop */}
                                        <div className="flex flex-wrap md:flex-nowrap items-center justify-between md:justify-end w-full md:w-auto gap-3 md:gap-4 pt-2 border-t border-white/5 md:border-t-0 md:pt-0 mt-2 md:mt-0">
                                          
                                          {/* Preço Desktop */}
                                          <div className="hidden md:flex w-32 shrink-0 flex-col justify-center items-center">
                                            {produto.valor_promocional ? (
                                              <>
                                                <span className="text-sm font-black text-cyan-neon">
                                                  R$ {Number(produto.valor_promocional).toFixed(2).replace('.', ',')}
                                                </span>
                                                <span className="text-[10px] text-green-400 font-bold line-through">
                                                  R$ {Number(produto.valor).toFixed(2).replace('.', ',')}
                                                </span>
                                              </>
                                            ) : (
                                              <span className="text-sm font-black text-cyan-neon">
                                                R$ {Number(produto.valor).toFixed(2).replace('.', ',')}
                                              </span>
                                            )}
                                          </div>

                                          {/* Status Estoque */}
                                          <div className="w-auto md:w-32 shrink-0 flex justify-center">
                                            <button
                                              onClick={() => handleToggleAtivo(produto.id, produto.ativo)}
                                              className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-colors cursor-pointer active:scale-95 ${
                                                produto.ativo 
                                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20' 
                                                  : 'bg-neutral-500/10 text-neutral-400 border border-neutral-500/20 hover:bg-neutral-500/20'
                                              }`}
                                            >
                                              {produto.ativo ? 'Em Estoque' : 'Esgotado'}
                                            </button>
                                          </div>

                                          {/* Ações: Mover, Editar, Excluir */}
                                          <div className="flex items-center justify-end gap-2 w-auto md:w-32 shrink-0">
                                            <button
                                              onClick={() => {
                                                setMoveProduct(produto);
                                                setMoveTargetCategory(produto.categoria);
                                                setIsMoveModalOpen(true);
                                              }}
                                              className="bg-white/5 hover:bg-amber-400/10 hover:text-amber-400 p-2 rounded-lg text-neutral-400 transition-colors cursor-pointer active:scale-95"
                                              title="Mover de Categoria"
                                            >
                                              <FolderOutput size={16} />
                                            </button>
                                            <button
                                              onClick={() => openProductModal(produto)}
                                              className="bg-white/5 hover:bg-cyan-neon/10 hover:text-cyan-neon p-2 rounded-lg text-neutral-400 transition-colors cursor-pointer active:scale-95"
                                              title="Editar Produto"
                                            >
                                              <Edit2 size={16} />
                                            </button>
                                            <button
                                              onClick={() => handleDelete(produto.id)}
                                              className="bg-white/5 hover:bg-red-500/10 hover:text-red-400 p-2 rounded-lg text-neutral-400 transition-colors cursor-pointer active:scale-95"
                                              title="Excluir Produto"
                                            >
                                              <Trash2 size={16} />
                                            </button>
                                          </div>

                                        </div>
                                      </div>
                                    )}
                                  </Draggable>
                                ))}
                                {providedProd.placeholder}
                              </div>
                            )}
                          </Droppable>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {providedBoard.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        )}
      </div>

      {/* MODAL DE PRODUTO OTIMIZADO */}
      <ProductModal 
        isOpen={isModalOpen}
        onClose={closeProductModal}
        editItem={modalEditItem}
        categorias={categorias}
        initialCategoria={modalInitialCategory}
        onSaveSuccess={handleSaveProductSuccess}
      />

      {/* MODAL DE CATEGORIA */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85">
          <div className="bg-eerie-black border border-white/10 rounded-2xl sm:rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="font-display font-black text-lg sm:text-xl text-white flex items-center gap-2">
              <Tags className="text-cyan-neon" /> {editCategoryItem ? 'Editar Categoria' : 'Nova Categoria'}
            </h3>

            <form onSubmit={handleCategorySubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-neutral-400 uppercase tracking-wider block mb-2">Nome da Categoria *</label>
                <input 
                  type="text"
                  required
                  placeholder="Ex: Pods Descartáveis"
                  value={categoryNome}
                  onChange={(e) => setCategoryNome(e.target.value)}
                  className="w-full bg-[#181818] border border-white/10 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-cyan-neon"
                />
              </div>

              <div className="flex gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={closeCategoryModal}
                  className="flex-1 bg-transparent border border-white/10 text-neutral-400 py-2.5 rounded-xl text-xs font-bold uppercase hover:bg-white/5 cursor-pointer active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isCategorySubmitting}
                  className="flex-1 bg-cyan-neon text-black py-2.5 rounded-xl text-xs font-bold uppercase shadow-lg shadow-cyan-neon/20 disabled:opacity-50 cursor-pointer active:scale-95"
                >
                  {isCategorySubmitting ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL MOVER PRODUTO RÁPIDO */}
      {isMoveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
          <div className="bg-eerie-black border border-white/10 rounded-2xl sm:rounded-3xl p-6 w-full max-w-sm space-y-4 shadow-2xl">
            <h3 className="font-display font-black text-lg text-white flex items-center gap-2">
              <FolderOutput className="text-cyan-neon" /> Mover Produto
            </h3>
            
            <p className="text-xs text-neutral-400">
              Para qual categoria deseja mover <span className="font-bold text-white uppercase">{moveProduct?.nome}</span>?
            </p>

            <form onSubmit={handleMoveSubmit} className="space-y-4">
              <div>
                <label className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block mb-2">Categoria de Destino</label>
                <select
                  value={moveTargetCategory}
                  onChange={(e) => setMoveTargetCategory(e.target.value)}
                  className="w-full bg-[#181818] border border-white/10 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-cyan-neon"
                >
                  {categorias.map((c) => (
                    <option key={c.id || c.nome} value={c.nome}>{c.nome}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2.5 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setIsMoveModalOpen(false)}
                  className="flex-1 bg-transparent border border-white/10 text-neutral-400 py-2.5 rounded-xl text-xs font-bold uppercase hover:bg-white/5 cursor-pointer active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-cyan-neon text-black py-2.5 rounded-xl text-xs font-bold uppercase shadow-lg shadow-cyan-neon/20 cursor-pointer active:scale-95"
                >
                  Mover
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default Catalog;
