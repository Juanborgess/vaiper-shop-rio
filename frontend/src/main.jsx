import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { registerSW } from 'virtual:pwa-register'
import {
  checkForNewAppVersion,
  cleanCacheBustQueryParam,
  purgeCachesAndReload,
} from './utils/versionCheck'

cleanCacheBustQueryParam();

if (typeof window !== 'undefined' && 'caches' in window) {
  window.caches.keys().then((names) => {
    names.forEach((n) => {
      if (n.includes('vaiper-') || n.includes('workbox')) {
        window.caches.delete(n).catch(() => {});
      }
    });
  }).catch(() => {});
}

window.addEventListener('vite:preloadError', () => {
  purgeCachesAndReload(`preload-${Date.now()}`);
});

const hadSwController =
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  Boolean(navigator.serviceWorker.controller);

if (hadSwController) {
  let reloadingOnSwUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadingOnSwUpdate) return;
    reloadingOnSwUpdate = true;
    const nextVer =
      typeof __APP_BUILD_VERSION__ !== 'undefined' ? `sw-${__APP_BUILD_VERSION__}` : `sw-${Date.now()}`;
    purgeCachesAndReload(nextVer);
  });
}

let swRegistration = null;
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    updateSW(true);
  },
  onRegisteredSW(_swUrl, reg) {
    swRegistration = reg;
    reg?.update().catch(() => {});
  },
  onOfflineReady() {},
});

if (typeof window !== 'undefined') {
  checkForNewAppVersion(true);

  const runVersionSync = () => {
    swRegistration?.update().catch(() => {});
    checkForNewAppVersion(true);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runVersionSync();
    }
  });
  window.addEventListener('pageshow', (ev) => {
    if (ev.persisted) {
      runVersionSync();
    }
  });
  window.addEventListener('focus', runVersionSync);
  window.addEventListener('online', runVersionSync);
  setInterval(runVersionSync, 30000);
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
