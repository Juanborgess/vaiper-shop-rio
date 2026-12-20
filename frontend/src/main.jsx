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
  purgeCachesAndReload();
});

// Verifica atualizações do Service Worker e aplica automaticamente sem prender cache antigo
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    updateSW(true);
  },
  onOfflineReady() {},
});

if (typeof window !== 'undefined') {
  setTimeout(() => {
    checkForNewAppVersion();
  }, 2500);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkForNewAppVersion();
    }
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
