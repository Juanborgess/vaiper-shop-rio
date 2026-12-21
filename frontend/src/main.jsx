import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { registerSW } from 'virtual:pwa-register'
import { checkForNewAppVersion, purgeCachesAndReload } from './utils/versionCheck'

if (typeof window !== 'undefined' && 'caches' in window) {
  window.caches.delete('vaiper-admin-v1').catch(() => {});
}

window.addEventListener('vite:preloadError', () => {
  purgeCachesAndReload('preload');
});

// Verifica atualizações do Service Worker e aplica automaticamente em todas as áreas (loja, admin e PWA)
const hadSwController =
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  Boolean(navigator.serviceWorker.controller);

if (hadSwController) {
  let reloadingOnSwUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadingOnSwUpdate) return;
    reloadingOnSwUpdate = true;
    window.location.reload();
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
    checkForNewAppVersion();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      runVersionSync();
    }
  });
  window.addEventListener('focus', runVersionSync);
  window.addEventListener('online', runVersionSync);
  setInterval(runVersionSync, 60000);
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
