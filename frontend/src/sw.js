// Placeholder obrigatório para injeção do vite-plugin-pwa sem precachear HTML/JS/CSS
const _wbManifest = self.__WB_MANIFEST;
void _wbManifest;
// Garante alteração de bytes do /sw.js a cada build para forçar atualização imediata nos PWAs instalados
self.__VAIPER_SW_VERSION = typeof __APP_BUILD_VERSION__ !== 'undefined' ? __APP_BUILD_VERSION__ : 'dev';

// Service Worker dedicado exclusivamente a Web Push (Admin):
// ZERO listener de 'fetch' para garantir que nenhum F5, HTML, JS, CSS ou imagem fique preso em cache de SW.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      self.caches
        .keys()
        .then((names) => Promise.all(names.map((name) => self.caches.delete(name))))
        .catch(() => {}),
    ])
  );
});

// Web Push em segundo plano (Android, Windows, macOS, Linux e Apple iOS/iPadOS PWA)
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: 'Vaiper Admin', body: event.data.text() };
    }
  }

  const title = payload.title || 'Vaiper Admin';
  const options = {
    body: payload.body || 'Nova atualização operacional no sistema.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-64x64.png',
    tag: payload.tag || 'vaiper-admin-alert',
    renotify: true,
    vibrate: [200, 100, 200],
    requireInteraction: payload.event_type === 'new_order' || payload.event_type === 'human_handoff',
    data: {
      url: payload.url || '/admin/orders',
      event_type: payload.event_type || 'system_test',
    },
  };

  const badgeTask =
    self.navigator && typeof self.navigator.setAppBadge === 'function'
      ? self.navigator.setAppBadge(1).catch(() => {})
      : Promise.resolve();

  event.waitUntil(Promise.all([self.registration.showNotification(title, options), badgeTask]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = event.notification?.data?.url || '/admin/orders';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  const clearBadgeTask =
    self.navigator && typeof self.navigator.clearAppBadge === 'function'
      ? self.navigator.clearAppBadge().catch(() => {})
      : Promise.resolve();

  const focusOrOpenTask = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then(async (clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          if (typeof client.navigate === 'function') {
            try {
              await client.navigate(targetUrl);
            } catch {
              // ignore navigate errors
            }
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    });

  event.waitUntil(Promise.all([clearBadgeTask, focusOrOpenTask]));
});

// Renovação automática de assinatura se o push service rotacionar o endpoint
self.addEventListener('pushsubscriptionchange', (event) => {
  const appServerKey = event.oldSubscription?.options?.applicationServerKey;
  if (!appServerKey) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      })
      .catch(() => {})
  );
});
