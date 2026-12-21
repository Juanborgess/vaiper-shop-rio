import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

// Precache apenas ícones/manifesto (JS, CSS e HTML nunca ficam presos no SW)
precacheAndRoute(self.__WB_MANIFEST);

// Rede obrigatória para HTML, API, SSE, version.json e assets com hash
registerRoute(
  ({ request, url }) =>
    request.mode === 'navigate' ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/version.json' ||
    url.pathname.startsWith('/assets/'),
  new NetworkOnly()
);

// Uploads dinâmicos de produtos e promoções
registerRoute(
  ({ url }) => url.pathname.startsWith('/uploads/'),
  new NetworkFirst({
    cacheName: 'vaiper-uploads-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 200,
        maxAgeSeconds: 60 * 60 * 24 * 7,
      }),
    ],
  })
);

// Imagens estáticas da vitrine
registerRoute(
  ({ url }) => url.pathname.startsWith('/images/'),
  new StaleWhileRevalidate({
    cacheName: 'vaiper-static-images-v1',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 160,
        maxAgeSeconds: 60 * 60 * 24 * 7,
      }),
    ],
  })
);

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
              // ignore navigate errors on restricted windows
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

self.addEventListener('pushsubscriptionchange', (event) => {
  const oldKey = event.oldSubscription?.options?.applicationServerKey;
  if (!oldKey) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: oldKey })
      .catch(() => {})
  );
});
