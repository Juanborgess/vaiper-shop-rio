import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { registerSW } from 'virtual:pwa-register'

if (typeof window !== 'undefined' && 'caches' in window) {
  window.caches.delete('vaiper-admin-v1').catch(() => {});
}

// Verifica atualizações do Service Worker e aplica automaticamente sem prender cache antigo
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    updateSW(true);
  },
  onOfflineReady() {},
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
