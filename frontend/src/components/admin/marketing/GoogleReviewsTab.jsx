import { useState, useEffect, useRef } from 'react';
import {
  Star,
  QrCode,
  ShieldCheck,
  ExternalLink,
  MessageCircle,
  Copy,
  Download,
  Save,
  MapPin,
  Check,
  X,
  RotateCcw,
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import toast from 'react-hot-toast';
import api from '../../../services/api';

const DEFAULT_URL_ZONASUL = 'https://share.google/gjmeRG8f1OIGYOBAX';
const DEFAULT_URL_BARRA = 'https://share.google/AtQgGxRt2ijIW0Wns';

const formatWhatsAppPhone = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.startsWith('55') ? digits : `55${digits}`;
};

const formatDateTime = (iso) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const buildReviewMessage = (templateStr, item) => {
  const firstName = String(item.cliente_nome || 'cliente').trim().split(/\s+/)[0] || 'cliente';
  const code = String(item.codigo_pedido || '').padStart(4, '0');
  const unit = item.google_unit_label || 'Vaiper Shop Rio';
  const link = item.google_review_url || DEFAULT_URL_ZONASUL;
  return String(templateStr || '')
    .replaceAll('{nome}', firstName)
    .replaceAll('{codigo}', code)
    .replaceAll('{unidade}', unit)
    .replaceAll('{link}', link);
};

const GoogleReviewsTab = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [urlZonaSul, setUrlZonaSul] = useState(DEFAULT_URL_ZONASUL);
  const [urlBarra, setUrlBarra] = useState(DEFAULT_URL_BARRA);
  const [autoAtivo, setAutoAtivo] = useState(false);
  const [delayMinutes, setDelayMinutes] = useState(45);

  const [kpis, setKpis] = useState({
    total_entregues_7d: 0,
    pendentes: 0,
    solicitadas: 0,
    enviadas_auto: 0,
    barra_count: 0,
    zonasul_count: 0,
  });
  const [items, setItems] = useState([]);
  const [filterMode, setFilterMode] = useState('todos');
  const [templateMsg, setTemplateMsg] = useState(
    'Opa {nome}, tudo certo? Vi que seu pedido #{codigo} acabou de chegar! Se curtiu o atendimento da {unidade}, deixa 5 estrelas pra gente no Google? Leva 10 segundinhos: {link}'
  );

  const qrZonaSulRef = useRef(null);
  const qrBarraRef = useRef(null);

  const fetchReviews = async () => {
    try {
      const { data } = await api.get('/admin/marketing/reviews', { params: { days: 7 } });
      if (data) {
        setUrlZonaSul(data.config?.google_review_url_zonasul || DEFAULT_URL_ZONASUL);
        setUrlBarra(data.config?.google_review_url_barra || DEFAULT_URL_BARRA);
        setAutoAtivo(Boolean(data.config?.auto_review_whatsapp_ativo));
        setDelayMinutes(Number(data.config?.auto_review_delay_minutes || 45));
        setKpis(data.kpis || {});
        setItems(data.items || []);
      }
    } catch (err) {
      toast.error('Erro ao carregar central de avaliações Google');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      fetchReviews();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put('/admin/config', {
        google_review_url_zonasul: urlZonaSul.trim() || DEFAULT_URL_ZONASUL,
        google_review_url_barra: urlBarra.trim() || DEFAULT_URL_BARRA,
        auto_review_whatsapp_ativo: Boolean(autoAtivo),
        auto_review_delay_minutes: Number(delayMinutes) || 45,
      });
      toast.success('Configurações de avaliações Google salvas!');
      fetchReviews();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Erro ao salvar configurações');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (orderId, nextStatus, silent = false) => {
    try {
      await api.patch(`/admin/marketing/reviews/${orderId}/status`, { status: nextStatus });
      setItems((prev) =>
        prev.map((it) => (it.id === orderId ? { ...it, avaliacao_status: nextStatus } : it))
      );
      if (!silent) {
        toast.success(
          nextStatus === 'SOLICITADA'
            ? 'Marcado como avaliação solicitada!'
            : nextStatus === 'DESCARTADA'
            ? 'Pedido removido da fila'
            : 'Pedido reaberto na fila'
        );
      }
      fetchReviews();
    } catch {
      toast.error('Erro ao atualizar status');
    }
  };

  const handleCallWhatsApp = async (item) => {
    const waPhone = formatWhatsAppPhone(item.cliente_telefone);
    if (!waPhone) {
      toast.error('Cliente sem telefone válido');
      return;
    }
    const text = buildReviewMessage(templateMsg, item);
    window.open(`https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    if (item.avaliacao_status === 'PENDENTE') {
      await handleStatusChange(item.id, 'SOLICITADA', true);
    }
  };

  const handleCopyMessage = (item) => {
    const text = buildReviewMessage(templateMsg, item);
    navigator.clipboard?.writeText(text);
    toast.success('Mensagem copiada!');
  };

  const downloadPrintableQr = (canvasWrapRef, unitTitle, fileSlug) => {
    const qrCanvas = canvasWrapRef.current?.querySelector('canvas');
    if (!qrCanvas) {
      toast.error('QR Code ainda carregando');
      return;
    }
    const out = document.createElement('canvas');
    out.width = 640;
    out.height = 820;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, out.width, out.height);

    ctx.strokeStyle = '#0A0A0A';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, out.width - 36, out.height - 36);

    ctx.fillStyle = '#0A0A0A';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VAIPER SHOP RIO', out.width / 2, 82);

    ctx.fillStyle = '#009BB0';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(unitTitle.toUpperCase(), out.width / 2, 124);

    ctx.fillStyle = '#333333';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Curtiu seu pedido? Avalie com 5 estrelas!', out.width / 2, 175);

    ctx.drawImage(qrCanvas, 120, 215, 400, 400);

    ctx.fillStyle = '#0A0A0A';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Aponte a câmera do celular para o QR Code', out.width / 2, 675);

    ctx.fillStyle = '#666666';
    ctx.font = '18px sans-serif';
    ctx.fillText('Sua opinião ajuda a fortalecer a loja no Google', out.width / 2, 718);

    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `qrcode-google-${fileSlug}.png`;
    a.click();
    toast.success(`QR Code (${unitTitle}) baixado pronto para impressão!`);
  };

  const filteredItems = items.filter((it) => {
    if (filterMode === 'pendentes') return it.avaliacao_status === 'PENDENTE';
    if (filterMode === 'solicitadas') return it.avaliacao_status === 'SOLICITADA' || it.avaliacao_status === 'ENVIADA_AUTO';
    if (filterMode === 'barra') return it.unidade_google === 'barra';
    if (filterMode === 'zona_sul') return it.unidade_google === 'zona_sul';
    return true;
  });

  if (loading) {
    return <div className="p-10 text-center text-zinc-500">Carregando avaliações Google...</div>;
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-eerie-black border border-white/10 rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Entregues (7 dias)</p>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">{kpis.total_entregues_7d ?? 0}</p>
        </div>
        <div className="bg-eerie-black border border-amber-500/20 rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">Pendentes de Pedido</p>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">{kpis.pendentes ?? 0}</p>
        </div>
        <div className="bg-eerie-black border border-emerald-500/20 rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">Solicitadas / Auto</p>
          <p className="text-2xl font-black text-white mt-1 tabular-nums">
            {(kpis.solicitadas ?? 0) + (kpis.enviadas_auto ?? 0)}
          </p>
        </div>
        <div className="bg-eerie-black border border-cyan-neon/20 rounded-2xl p-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-neon">Zona Sul / Barra</p>
          <p className="text-lg font-black text-white mt-1 tabular-nums">
            {kpis.zonasul_count ?? 0} ZS · {kpis.barra_count ?? 0} Barra
          </p>
        </div>
      </div>

      {/* Links Oficiais + Disparo Seguro */}
      <form onSubmit={handleSaveConfig} className="bg-eerie-black border border-white/10 rounded-2xl p-5 md:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Star className="text-amber-400" size={18} /> Perfis Oficiais do Google Business
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              O sistema roteia o link certo automaticamente pelo bairro do cliente (editável em Entregas).
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 bg-cyan-neon text-eerie-black px-5 py-2.5 rounded-xl font-bold uppercase text-xs tracking-wider hover:bg-cyan-400 transition-colors disabled:opacity-50 shrink-0"
          >
            <Save size={15} /> {saving ? 'Salvando...' : 'Salvar Links & Regras'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-cyan-neon flex items-center justify-between">
              <span>Unidade Zona Sul (Leblon)</span>
              <a
                href={urlZonaSul || DEFAULT_URL_ZONASUL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-white underline"
              >
                Testar link <ExternalLink size={11} />
              </a>
            </label>
            <input
              type="url"
              value={urlZonaSul}
              onChange={(e) => setUrlZonaSul(e.target.value)}
              className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
              placeholder={DEFAULT_URL_ZONASUL}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wider text-purple-electric flex items-center justify-between">
              <span>Unidade Barra da Tijuca</span>
              <a
                href={urlBarra || DEFAULT_URL_BARRA}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-white underline"
              >
                Testar link <ExternalLink size={11} />
              </a>
            </label>
            <input
              type="url"
              value={urlBarra}
              onChange={(e) => setUrlBarra(e.target.value)}
              className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
              placeholder={DEFAULT_URL_BARRA}
            />
          </div>
        </div>

        {/* Trava Quádrupla Anti-Ban */}
        <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="text-emerald-400 shrink-0 mt-0.5" size={18} />
              <div>
                <p className="text-sm font-bold text-white">
                  Pós-venda automático no WhatsApp (Opcional com Trava Anti-Ban)
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Desligado por padrão para máxima proteção do chip. Mesmo ligado, só dispara se o cliente{' '}
                  <strong className="text-zinc-200">já conversou no WhatsApp nos últimos 7 dias</strong>, respeita{' '}
                  <strong className="text-zinc-200">cooldown de 60 dias</strong> por número e roda apenas entre{' '}
                  <strong className="text-zinc-200">11h e 23h</strong>. Pedidos só do site nunca recebem disparo frio.
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 bg-surface-dark border border-white/10 px-3 py-2 rounded-xl">
              <input
                type="checkbox"
                checked={autoAtivo}
                onChange={(e) => setAutoAtivo(e.target.checked)}
                className="accent-emerald-400 w-4 h-4"
              />
              <span className={`text-xs font-bold uppercase ${autoAtivo ? 'text-emerald-400' : 'text-zinc-400'}`}>
                {autoAtivo ? 'Ativo' : 'Desligado'}
              </span>
            </label>
          </div>

          {autoAtivo && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/5 text-xs text-zinc-300">
              <span>Enviar após entrega confirmada (ENTREGUE) em:</span>
              <select
                value={delayMinutes}
                onChange={(e) => setDelayMinutes(Number(e.target.value))}
                className="bg-surface-dark border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-semibold"
              >
                <option value={15}>15 minutos</option>
                <option value={30}>30 minutos</option>
                <option value={45}>45 minutos (Recomendado)</option>
                <option value={60}>60 minutos</option>
                <option value={120}>2 horas</option>
              </select>
            </div>
          )}
        </div>
      </form>

      {/* QR Codes Imprimíveis das 2 Unidades */}
      <div className="bg-eerie-black border border-white/10 rounded-2xl p-5 md:p-6 space-y-4">
        <div>
          <h3 className="text-lg font-bold text-white uppercase tracking-wider flex items-center gap-2">
            <QrCode className="text-cyan-neon" size={18} /> QR Codes para Embalagens, Panfletos & Balcão
          </h3>
          <p className="text-xs text-zinc-400 mt-1">
            Baixe os PNGs prontos com moldura e coloque dentro da sacola do motoboy ou no balcão — zero risco no WhatsApp e conversão direta no Google Maps.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-surface-dark border border-cyan-neon/20 rounded-2xl p-4 flex flex-col items-center text-center gap-3">
            <span className="text-xs font-black uppercase tracking-widest text-cyan-neon">
              Unidade Zona Sul · Leblon
            </span>
            <div ref={qrZonaSulRef} className="bg-white p-3 rounded-xl shadow-lg">
              <QRCodeCanvas value={urlZonaSul || DEFAULT_URL_ZONASUL} size={156} level="H" />
            </div>
            <p className="text-[11px] text-zinc-400 break-all">{urlZonaSul || DEFAULT_URL_ZONASUL}</p>
            <button
              type="button"
              onClick={() => downloadPrintableQr(qrZonaSulRef, 'Unidade Zona Sul - Leblon', 'zona-sul')}
              className="w-full inline-flex items-center justify-center gap-2 bg-cyan-neon/15 hover:bg-cyan-neon hover:text-eerie-black text-cyan-neon border border-cyan-neon/30 py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <Download size={14} /> Baixar Cartão QR Zona Sul (PNG)
            </button>
          </div>

          <div className="bg-surface-dark border border-purple-electric/20 rounded-2xl p-4 flex flex-col items-center text-center gap-3">
            <span className="text-xs font-black uppercase tracking-widest text-purple-electric">
              Unidade Barra da Tijuca
            </span>
            <div ref={qrBarraRef} className="bg-white p-3 rounded-xl shadow-lg">
              <QRCodeCanvas value={urlBarra || DEFAULT_URL_BARRA} size={156} level="H" />
            </div>
            <p className="text-[11px] text-zinc-400 break-all">{urlBarra || DEFAULT_URL_BARRA}</p>
            <button
              type="button"
              onClick={() => downloadPrintableQr(qrBarraRef, 'Unidade Barra da Tijuca', 'barra-tijuca')}
              className="w-full inline-flex items-center justify-center gap-2 bg-purple-electric/15 hover:bg-purple-electric hover:text-white text-purple-electric border border-purple-electric/30 py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors"
            >
              <Download size={14} /> Baixar Cartão QR Barra (PNG)
            </button>
          </div>
        </div>
      </div>

      {/* Fila Manual de Pedidos Entregues (1 Clique no WhatsApp) */}
      <div className="bg-eerie-black border border-white/10 rounded-2xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white uppercase tracking-wider">
              Fila Pós-Entrega — Pedir Avaliação com 1 Clique
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Mostra pedidos concluídos nos últimos 7 dias já apontando para o perfil Google correto do bairro.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'todos', label: 'Todos' },
              { id: 'pendentes', label: 'Pendentes' },
              { id: 'solicitadas', label: 'Já Pedidos' },
              { id: 'zona_sul', label: 'Zona Sul' },
              { id: 'barra', label: 'Barra' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider border transition-colors ${
                  filterMode === f.id
                    ? 'bg-cyan-neon text-eerie-black border-cyan-neon'
                    : 'bg-surface-dark text-zinc-400 border-white/10 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Modelo da Mensagem */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Texto usado no botão &ldquo;Chamar no WhatsApp&rdquo; (variáveis: {'{nome}'}, {'{codigo}'}, {'{unidade}'}, {'{link}'})
          </label>
          <textarea
            rows={2}
            value={templateMsg}
            onChange={(e) => setTemplateMsg(e.target.value)}
            className="w-full bg-surface-dark border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-neon"
          />
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-8 text-center text-zinc-500 border border-dashed border-white/10 rounded-xl">
            Nenhum pedido entregue encontrado neste filtro nos últimos 7 dias.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((it) => {
              const isBarra = it.unidade_google === 'barra';
              return (
                <div
                  key={it.id}
                  className="bg-surface-dark border border-white/5 hover:border-white/15 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-white text-sm">
                        #{String(it.codigo_pedido).padStart(4, '0')}
                      </span>
                      <span className="font-bold text-white text-sm truncate">{it.cliente_nome}</span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          isBarra
                            ? 'bg-purple-electric/15 text-purple-electric border-purple-electric/30'
                            : 'bg-cyan-neon/15 text-cyan-neon border-cyan-neon/30'
                        }`}
                      >
                        <MapPin size={10} className="inline mr-1" />
                        {isBarra ? 'Barra' : 'Zona Sul'} ({it.bairro})
                      </span>
                      {it.tem_conversa_whatsapp ? (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          Já conversou no Zap
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
                          Somente Site
                        </span>
                      )}
                      {it.avaliacao_status === 'SOLICITADA' && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                          <Check size={10} className="inline mr-0.5" /> Solicitada
                        </span>
                      )}
                      {it.avaliacao_status === 'ENVIADA_AUTO' && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-cyan-neon/20 text-cyan-neon">
                          Enviada Auto
                        </span>
                      )}
                      {it.avaliacao_status === 'DESCARTADA' && (
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-zinc-700/50 text-zinc-400">
                          Descartada
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400">
                      Tel: <span className="text-zinc-200">{it.cliente_telefone}</span> · Total:{' '}
                      <span className="text-zinc-200 font-semibold">
                        R$ {Number(it.total || 0).toFixed(2).replace('.', ',')}
                      </span>{' '}
                      · Entregue em {formatDateTime(it.entregue_em)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCallWhatsApp(it)}
                      className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-eerie-black px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                      <MessageCircle size={14} /> Pedir Avaliação no Zap
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyMessage(it)}
                      className="inline-flex items-center gap-1.5 bg-white/5 hover:bg-white/10 text-zinc-200 border border-white/10 px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                      <Copy size={13} /> Copiar
                    </button>
                    {it.avaliacao_status !== 'DESCARTADA' ? (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(it.id, 'DESCARTADA')}
                        className="inline-flex items-center gap-1 text-zinc-400 hover:text-red-400 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors"
                        title="Descartar da fila"
                      >
                        <X size={14} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(it.id, 'PENDENTE')}
                        className="inline-flex items-center gap-1 text-cyan-neon hover:text-cyan-300 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors"
                        title="Reabrir na fila"
                      >
                        <RotateCcw size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default GoogleReviewsTab;
