import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Bell,
  BellOff,
  Send,
  Smartphone,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Download,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import {
  PUSH_CATEGORY_META,
  getCurrentPushSubscription,
  getDefaultDeviceLabel,
  getPushSupportStatus,
  subscribeDevicePush,
  unsubscribeDevicePush,
} from '../utils/pushNotifications';

const AdminPushSettingsModal = ({ isOpen, onClose, onOpenInstallGuide, onStatusChanged }) => {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [subscriptions, setSubscriptions] = useState([]);
  const [currentEndpoint, setCurrentEndpoint] = useState('');
  const [deviceLabel, setDeviceLabel] = useState(() => getDefaultDeviceLabel());

  const support = getPushSupportStatus();

  const loadState = useCallback(async () => {
    try {
      const [localSub, listRes] = await Promise.all([
        getCurrentPushSubscription().catch(() => null),
        api.get('/admin/push/subscriptions'),
      ]);
      const ep = localSub?.endpoint || '';
      setCurrentEndpoint(ep);
      const list = Array.isArray(listRes.data) ? listRes.data : [];
      setSubscriptions(list);
      const mine = list.find((s) => s.endpoint === ep);
      if (mine?.device_label) {
        setDeviceLabel(mine.device_label);
      }
      if (onStatusChanged) {
        onStatusChanged(Boolean(mine && mine.is_active));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [onStatusChanged]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => {
      loadState();
    }, 0);
    return () => clearTimeout(t);
  }, [isOpen, loadState]);

  if (!isOpen) return null;

  const currentRecord = subscriptions.find((s) => s.endpoint === currentEndpoint) || null;
  const isSubscribedHere = Boolean(currentRecord && currentRecord.is_active);

  const handleEnableHere = async () => {
    setBusy(true);
    try {
      const { subscription } = await subscribeDevicePush({ deviceLabel });
      setCurrentEndpoint(subscription.endpoint);
      toast.success('Notificações Push ativadas neste aparelho!');
      await loadState();
    } catch (err) {
      toast.error(err?.response?.data?.detail || err.message || 'Erro ao ativar notificações');
    } finally {
      setBusy(false);
    }
  };

  const handleDisableHere = async () => {
    setBusy(true);
    try {
      await unsubscribeDevicePush();
      setCurrentEndpoint('');
      toast('Notificações desativadas neste aparelho.');
      await loadState();
    } catch (err) {
      toast.error(err?.message || 'Erro ao desativar');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePreference = async (sub, key) => {
    const nextPrefs = {
      ...(sub.preferences || {}),
      [key]: !(sub.preferences?.[key] ?? true),
    };
    try {
      await api.patch(`/admin/push/subscriptions/${sub.id}`, { preferences: nextPrefs });
      setSubscriptions((prev) =>
        prev.map((item) => (item.id === sub.id ? { ...item, preferences: nextPrefs } : item))
      );
    } catch {
      toast.error('Erro ao salvar preferência de alerta.');
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    try {
      const { data } = await api.post('/admin/push/test', {
        endpoint: currentEndpoint || null,
      });
      if (data?.sent > 0) {
        toast.success(`Notificação de teste enviada para ${data.sent} aparelho(s)!`);
      } else {
        toast.error('Nenhum aparelho recebeu o teste. Verifique a permissão do sistema.');
      }
      await loadState();
    } catch (err) {
      toast.error(err?.response?.data?.detail || 'Erro ao enviar teste');
    } finally {
      setTesting(false);
    }
  };

  const handleDeleteSub = async (id, ep) => {
    try {
      await api.delete(`/admin/push/subscriptions/${id}`);
      if (ep === currentEndpoint) {
        await unsubscribeDevicePush().catch(() => {});
      }
      toast.success('Aparelho removido');
      await loadState();
    } catch {
      toast.error('Erro ao remover dispositivo');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-eerie-black border border-white/10 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 w-full max-w-2xl shadow-2xl relative max-h-[92vh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-neutral-400 hover:text-white p-1.5 rounded-lg hover:bg-white/5"
          aria-label="Fechar"
        >
          <X size={20} />
        </button>

        <div className="pr-8">
          <h3 className="text-lg sm:text-xl font-display font-black uppercase tracking-wider text-white flex items-center gap-2">
            <Bell className="text-cyan-neon shrink-0" size={22} />
            Notificações Push do App (PWA)
          </h3>
          <p className="text-xs text-neutral-400 mt-1">
            Receba alertas na barra e tela bloqueada do Android, iPhone/iPad (PWA), Windows, Mac e Linux mesmo com o navegador fechado.
          </p>
        </div>

        {/* Alerta obrigatório iOS fora da Tela de Início */}
        {support.requiresIosHomeScreen && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-100 leading-relaxed">
              <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
              <div>
                <b>iPhone / iPad detectado no navegador:</b> a Apple exige que você instale o painel na <b>Tela de Início pelo Safari</b> e abra pelo ícone para liberar Notificações Push.
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onOpenInstallGuide) onOpenInstallGuide('ios');
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-amber-400 text-eerie-black font-black text-xs uppercase cursor-pointer"
            >
              <Download size={14} /> Ver Passo a Passo no iPhone
            </button>
          </div>
        )}

        {/* Controle deste Aparelho */}
        {!support.requiresIosHomeScreen && (
          <div className="bg-surface-dark border border-white/10 rounded-2xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {isSubscribedHere ? (
                  <CheckCircle2 size={20} className="text-emerald-400 shrink-0" />
                ) : (
                  <BellOff size={20} className="text-zinc-400 shrink-0" />
                )}
                <div>
                  <div className="text-sm font-bold text-white">
                    {isSubscribedHere ? 'Push Ativo neste Aparelho' : 'Push Desativado neste Aparelho'}
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Permissão do navegador: <b>{support.permission}</b> • SO detectado: <b className="uppercase">{support.os}</b>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {isSubscribedHere ? (
                  <>
                    <button
                      type="button"
                      onClick={handleSendTest}
                      disabled={testing}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-neon text-eerie-black font-bold text-xs uppercase hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                    >
                      <Send size={13} /> {testing ? 'Enviando...' : 'Testar Agora'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDisableHere}
                      disabled={busy}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/15 text-red-400 border border-red-500/30 font-bold text-xs uppercase hover:bg-red-500/25 disabled:opacity-50 cursor-pointer"
                    >
                      Desativar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleEnableHere}
                    disabled={busy || !support.supported}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-neon text-eerie-black font-black text-xs uppercase tracking-wider hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                  >
                    <Bell size={14} /> {busy ? 'Ativando...' : 'Ativar Notificações neste Aparelho'}
                  </button>
                )}
              </div>
            </div>

            {!isSubscribedHere && (
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Nome para identificar este aparelho
                </label>
                <input
                  type="text"
                  value={deviceLabel}
                  onChange={(e) => setDeviceLabel(e.target.value)}
                  placeholder="Ex: iPhone do Jonathan, PC Balcão"
                  className="bg-eerie-black border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-neon"
                />
              </div>
            )}

            {/* Switches de Categorias deste Aparelho */}
            {currentRecord && (
              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-neon">
                  Alertas ativos neste aparelho
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {PUSH_CATEGORY_META.map((cat) => {
                    const enabled = currentRecord.preferences?.[cat.key] ?? true;
                    return (
                      <label
                        key={cat.key}
                        className="flex items-start justify-between gap-2.5 p-3 rounded-xl bg-eerie-black border border-white/5 cursor-pointer hover:border-white/15"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white leading-tight">{cat.title}</div>
                          <div className="text-[10px] text-zinc-400 mt-0.5 leading-snug">{cat.desc}</div>
                        </div>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => handleTogglePreference(currentRecord, cat.key)}
                          className="accent-cyan-neon w-4 h-4 shrink-0 mt-0.5"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Lista de todos os aparelhos da equipe */}
        <div className="bg-surface-dark border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-white/5 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
              <Smartphone size={14} className="text-cyan-neon" /> Aparelhos Conectados ({subscriptions.length})
            </span>
            {subscriptions.length > 0 && !isSubscribedHere && (
              <button
                type="button"
                onClick={handleSendTest}
                disabled={testing}
                className="text-[11px] font-bold text-cyan-neon hover:underline cursor-pointer"
              >
                {testing ? 'Enviando...' : 'Testar Todos'}
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-5 text-center text-xs text-zinc-500">Carregando aparelhos...</div>
          ) : subscriptions.length === 0 ? (
            <div className="p-5 text-center text-xs text-zinc-500">
              Nenhum aparelho inscrito ainda. Ative neste dispositivo acima!
            </div>
          ) : (
            <div className="divide-y divide-white/5 max-h-56 overflow-y-auto">
              {subscriptions.map((sub) => (
                <div key={sub.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white truncate">{sub.device_label}</span>
                      <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-white/5 text-zinc-300">
                        {sub.os_family}
                      </span>
                      {sub.endpoint === currentEndpoint && (
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-cyan-neon/15 text-cyan-neon font-bold">
                          Este aparelho
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {sub.admin_name || 'Admin'}
                      {sub.last_success_at && (
                        <span> • Último envio: {new Date(sub.last_success_at).toLocaleString('pt-BR')}</span>
                      )}
                      {sub.last_error && <span className="text-amber-400"> • Aviso: {sub.last_error}</span>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSub(sub.id, sub.endpoint)}
                    className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg shrink-0 cursor-pointer"
                    title="Remover aparelho"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminPushSettingsModal;
