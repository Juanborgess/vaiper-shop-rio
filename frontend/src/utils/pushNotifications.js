import api from '../services/api';

export const PUSH_CATEGORY_META = [
  {
    key: 'new_order',
    title: 'Novos Pedidos e Agendamentos',
    desc: 'Toca e alerta na hora sempre que entra um pedido pelo site (ou agendado de madrugada).',
  },
  {
    key: 'human_handoff',
    title: 'IA Chamou Atendente / Cancelamento',
    desc: 'Quando o robô aciona transbordo humano ou um cliente tenta cancelar um pedido em preparo.',
  },
  {
    key: 'pix_receipt',
    title: 'Comprovante PIX Recebido no WhatsApp',
    desc: 'Alerta quando chega foto ou PDF de comprovante (inclusive alerta de PIX suspeito/antigo).',
  },
  {
    key: 'whatsapp_alert',
    title: 'Queda / Desconexão do WhatsApp',
    desc: 'Avisa se o WhatsApp da Vaiper ou da Stig desconectar e precisar de QR Code (máx. 1 alerta a cada 15 min).',
  },
  {
    key: 'cash_register',
    title: 'Abertura, Fechamento e Quebra de Caixa',
    desc: 'Notifica o dono/gerência quando o caixa é aberto ou fechado (mostrando total e diferença de quebra).',
  },
  {
    key: 'abandoned_cart',
    title: 'Carrinho Abandonado (após 10 min)',
    desc: 'Se o cliente digitar o WhatsApp no checkout e não finalizar em 10 minutos, alerta para chamar no CRM.',
  },
];

export function detectPlatformFamily() {
  if (typeof window === 'undefined') return 'windows';
  const ua = (window.navigator.userAgent || '').toLowerCase();
  const maxTouch = Number(window.navigator.maxTouchPoints || 0);

  if (/iphone|ipad|ipod/.test(ua) || (ua.includes('macintosh') && maxTouch > 1)) {
    return 'ios';
  }
  if (ua.includes('android')) {
    return 'android';
  }
  if (ua.includes('macintosh') || ua.includes('mac os')) {
    return 'macos';
  }
  if (ua.includes('linux')) {
    return 'linux';
  }
  return 'windows';
}

export function isStandaloneApp() {
  if (typeof window === 'undefined') return false;
  return (
    Boolean(window.navigator.standalone) ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

export function getDefaultDeviceLabel() {
  const os = detectPlatformFamily();
  const ua = typeof window !== 'undefined' ? (window.navigator.userAgent || '').toLowerCase() : '';
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('firefox')
      ? 'Firefox'
      : ua.includes('safari') && !ua.includes('chrome')
        ? 'Safari'
        : 'Chrome';

  const labels = {
    ios: isStandaloneApp() ? 'iPhone / iPad (App)' : 'iPhone / iPad',
    android: isStandaloneApp() ? 'Android (App)' : `Android (${browser})`,
    windows: `Windows (${browser})`,
    macos: `Mac (${browser})`,
    linux: `Linux (${browser})`,
  };
  return labels[os] || 'Dispositivo Admin';
}

export function getPushSupportStatus() {
  const os = detectPlatformFamily();
  const standalone = isStandaloneApp();
  const hasSw = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const hasPush = typeof window !== 'undefined' && 'PushManager' in window;
  const hasNotif = typeof window !== 'undefined' && 'Notification' in window;

  return {
    os,
    standalone,
    requiresIosHomeScreen: os === 'ios' && !standalone,
    supported: hasSw && hasPush && hasNotif,
    permission: hasNotif ? window.Notification.permission : 'unsupported',
  };
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getCurrentPushSubscription() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  const registration = await navigator.serviceWorker.ready;
  if (!registration?.pushManager) return null;
  return registration.pushManager.getSubscription();
}

export async function subscribeDevicePush({ deviceLabel } = {}) {
  const status = getPushSupportStatus();
  if (status.requiresIosHomeScreen) {
    throw new Error('No iPhone/iPad, instale primeiro na Tela de Início pelo Safari e abra pelo ícone do app.');
  }
  if (!status.supported) {
    throw new Error('Este navegador não suporta notificações Web Push.');
  }

  let perm = window.Notification.permission;
  if (perm !== 'granted') {
    perm = await window.Notification.requestPermission();
  }
  if (perm !== 'granted') {
    throw new Error('Permissão de notificações bloqueada no navegador. Libere nas configurações do site.');
  }

  const registration = await navigator.serviceWorker.ready;
  const { data: keyData } = await api.get('/admin/push/vapid-public-key');
  const publicKey = keyData?.public_key;
  if (!publicKey) {
    throw new Error('Chave pública VAPID não configurada no servidor.');
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const jsonSub = subscription.toJSON();
  const payload = {
    endpoint: jsonSub.endpoint,
    keys: {
      p256dh: jsonSub.keys?.p256dh || '',
      auth: jsonSub.keys?.auth || '',
    },
    device_label: (deviceLabel || getDefaultDeviceLabel()).trim(),
    os_family: status.os,
  };

  const { data } = await api.post('/admin/push/subscribe', payload);
  return { subscription, record: data };
}

export async function unsubscribeDevicePush() {
  const sub = await getCurrentPushSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  try {
    await api.post('/admin/push/unsubscribe', { endpoint });
  } catch {
    // ignore backend cleanup errors
  }
  await sub.unsubscribe().catch(() => {});
}
