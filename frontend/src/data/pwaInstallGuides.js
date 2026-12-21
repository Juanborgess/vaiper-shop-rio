export const PWA_OS_GUIDES = [
  {
    id: 'android',
    label: 'Android',
    browserHint: 'Google Chrome, Samsung Internet ou Edge',
    pushNote:
      'Recebe notificações em segundo plano mesmo com a tela bloqueada ou o app fechado.',
    steps: [
      'Acesse https://vaipershoprio.com.br/admin no Chrome (ou Samsung Internet).',
      'Toque no botão "Instalar App" no topo do menu, ou abra o menu de 3 pontinhos (⋮) no canto superior direito.',
      'Toque em "Instalar aplicativo" (ou "Adicionar à tela inicial") e confirme em Instalar.',
      'Abra o app Vaiper Admin pelo ícone criado na tela inicial e toque no sino de Notificações para ativar os alertas.',
    ],
  },
  {
    id: 'ios',
    label: 'iPhone / iPad',
    browserHint: 'Obrigatório usar o navegador Safari (iOS/iPadOS 16.4+)',
    pushNote:
      'A Apple só libera notificações Push depois que você adiciona o sistema à Tela de Início pelo Safari e abre pelo ícone.',
    steps: [
      'Abra https://vaipershoprio.com.br/admin usando o Safari (não funciona se abrir pelo Chrome/Instagram no iPhone).',
      'Toque no botão Compartilhar (quadrado com seta para cima na barra inferior do Safari).',
      'Role as opções para baixo e toque em "Adicionar à Tela de Início", depois em "Adicionar" no canto superior direito.',
      'Feche o Safari, abra o novo ícone "Vaiper Admin" na sua Tela de Início, faça login e toque em "Ativar Notificações".',
    ],
  },
  {
    id: 'windows',
    label: 'Windows',
    browserHint: 'Google Chrome ou Microsoft Edge',
    pushNote:
      'As notificações aparecem na Central de Ações do Windows mesmo com o app minimizado.',
    steps: [
      'Acesse https://vaipershoprio.com.br/admin no Google Chrome ou Microsoft Edge.',
      'Clique no botão "Instalar App" no menu lateral ou no ícone de tela/instalação na ponta direita da barra de endereço.',
      'Confirme em "Instalar". O app abrirá como programa próprio do Windows (você pode fixar na Barra de Tarefas).',
      'Dentro do app, clique no ícone de Sino no topo e depois em "Ativar Notificações neste Aparelho".',
    ],
  },
  {
    id: 'macos',
    label: 'macOS (Apple)',
    browserHint: 'Safari (macOS Sonoma 14+) ou Chrome / Edge',
    pushNote:
      'Confirme em Ajustes do Sistema -> Notificações do Mac se o navegador/Vaiper Admin está permitido.',
    steps: [
      'No Safari (macOS 14+): clique no menu superior "Arquivo" -> "Adicionar ao Dock..." e confirme.',
      'Se usar Google Chrome ou Edge no Mac: clique no ícone de instalação na barra de endereços (ou ⋮ -> Transmitir, salvar e compartilhar -> Instalar página como app).',
      'Abra o Vaiper Admin direto pelo Dock do Mac.',
      'Clique no Sino no topo do painel para ativar as notificações no Centro de Notificações do macOS.',
    ],
  },
  {
    id: 'linux',
    label: 'Linux',
    browserHint: 'Chrome, Chromium ou Brave',
    pushNote:
      'No Brave, ative "Usar serviços do Google para mensagens push" em Configurações -> Privacidade.',
    steps: [
      'Acesse https://vaipershoprio.com.br/admin no Chrome, Chromium ou Brave.',
      'Clique em "Instalar App" no menu lateral ou no ícone de instalação na barra de endereço (ou ⋮ -> Salvar e compartilhar -> Instalar).',
      'O atalho "Vaiper Admin" será criado no menu de aplicativos do sistema (GNOME/KDE).',
      'Abra pelo lançador e clique no Sino no topo para ativar os alertas na área de trabalho.',
    ],
  },
];
