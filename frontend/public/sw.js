const CACHE_NAME = 'vaiper-admin-v1';

// O evento de 'install' roda na primeira vez que o navegador lê esse arquivo.
// O skipWaiting faz com que qualquer atualização do SW assuma o controle imediatamente.
self.addEventListener('install', (event) => {
  self.skipWaiting();
});

// O evento de 'activate' roda logo após a instalação, usamos para limpar caches antigos se necessário.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            console.log('PWA: Limpando cache antigo', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => clients.claim())
  );
});

// Para o Chrome habilitar o botão de "Instalar App" (PWA), é OBRIGATÓRIO ter um evento de 'fetch'.
// Como nosso painel é super dinâmico e trabalha com banco de dados em tempo real (pedidos novos),
// nós não queremos cachear as rotas da API, apenas repassar a requisição normalmente.
self.addEventListener('fetch', (event) => {
  event.respondWith(
    fetch(event.request).catch(() => {
      // Se der falha de rede (offline), tenta buscar do cache, caso a gente passe a cachear imagens futuramente.
      return caches.match(event.request);
    })
  );
});
