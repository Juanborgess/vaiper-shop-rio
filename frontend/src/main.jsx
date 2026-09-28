import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { registerSW } from 'virtual:pwa-register'

// Verifica atualizações do Service Worker e recarrega a página automaticamente
const updateSW = registerSW({
  onNeedRefresh() {
    console.log('Nova versão encontrada! Recarregando...');
    if (confirm('Uma nova versão da Vaiper Shop está disponível. Deseja atualizar agora? (Recomendado)')) {
      window.location.reload(true);
    }
  },
  onOfflineReady() {
    console.log('App pronto para funcionar offline');
  },
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
