export const GUIDE_CATEGORIES = [
  { id: 'all', label: 'Tudo' },
  { id: 'operacao', label: 'Dia a dia' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'atendimento', label: 'WhatsApp & IA' },
  { id: 'catalogo', label: 'Catálogo & Site' },
  { id: 'gestao', label: 'Equipe & Regras' },
];

export const DAILY_WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Cliente tira dúvida ou compra no Site',
    desc: 'O robô conversa no WhatsApp (texto e áudio), informa sabores/estoque em tempo real e envia o link direto do produto para o cliente fechar no site.',
    accent: 'text-cyan-neon border-cyan-neon/30 bg-cyan-neon/10',
  },
  {
    step: '02',
    title: 'Pedido cai ao vivo na aba Pedidos',
    desc: 'Toca alerta sonoro na hora, aparece no painel sem precisar atualizar a página e você despacha com 1 clique para o motoboy + impressão térmica.',
    accent: 'text-purple-electric border-purple-electric/30 bg-purple-electric/10',
  },
  {
    step: '03',
    title: 'Caixa e Lucro fecham sem furo',
    desc: 'Na aba Financeiro você abre/fecha o caixa do dia, faz o acerto exato dos motoboys e acompanha o DRE. Cada funcionário entra com o próprio login.',
    accent: 'text-emerald-400 border-emerald-400/30 bg-emerald-400/10',
  },
];

export const GUIDE_MODULES = [
  {
    id: 'dashboard',
    title: 'Visão Geral',
    route: '/admin/dashboard',
    category: 'operacao',
    badge: 'Resumo ao Vivo',
    iconName: 'LayoutDashboard',
    summary:
      'Painel principal para bater o olho e saber como estão as vendas, pedidos ativos e faturamento em qualquer período.',
    bullets: [
      'Filtre por Hoje, 7 dias, 30 dias ou escolha qualquer data exata no calendário customizado.',
      'Acompanhe faturamento, ticket médio, pedidos entregues/cancelados e ranking dos itens mais vendidos.',
      'Veja no gráfico a evolução diária das vendas entre Vaiper e pedidos registrados.',
    ],
    tourTitle: 'Visão Geral — Termômetro da Loja',
    tourText:
      'Aqui você acompanha o faturamento, quantidade de pedidos e o ranking dos produtos que mais saem. Use o filtro de datas no topo para olhar hoje, a semana ou qualquer dia específico no calendário.',
    tourTip: 'Clique no botão de data para comparar períodos anteriores em segundos.',
  },
  {
    id: 'orders',
    title: 'Pedidos',
    route: '/admin/orders',
    category: 'operacao',
    badge: 'Operação Diária',
    iconName: 'ClipboardList',
    summary:
      'Tela principal do balcão/atendimento. Todo pedido do site entra aqui automaticamente com som e notificação em tempo real.',
    bullets: [
      'Avance o status com 1 clique: Recebido -> Preparando -> Saiu p/ Entrega -> Entregue (ou Cancelado).',
      'Vincule o Motoboy responsável antes de sair — o cliente recebe aviso automático se o WhatsApp estiver ativo.',
      'Imprima a comanda 80mm/térmica direto do card ou abra os detalhes para conferir troco, pagamento e bairro.',
    ],
    tourTitle: 'Pedidos — Central de Despacho em Tempo Real',
    tourText:
      'Todo pedido fechado no site cai aqui na hora com som de alerta. Por aqui você muda o status, escolhe o motoboy da entrega, imprime a comanda e confere endereço, pagamento e troco.',
    tourTip: 'Pedidos fechados pelo site garantem que estoque, caixa e histórico fiquem 100% registrados.',
  },
  {
    id: 'financeiro',
    title: 'Financeiro',
    route: '/admin/financeiro',
    category: 'financeiro',
    badge: 'Caixa & DRE',
    iconName: 'Wallet',
    summary:
      'Controle antifraude do caixa diário, acerto individual de motoboys, lançamento de despesas e DRE (lucro real).',
    bullets: [
      'Caixa do Dia: abra o turno informando o fundo de troco, registre sangrias/reforços e feche conferindo dinheiro, PIX e cartão.',
      'Acerto de Motoboys: veja exatamente quantas corridas e taxas cada entregador acumulou no período e quite em 1 clique.',
      'DRE & Despesas: lance aluguel, energia, compras e acompanhe receita bruta, taxas, custos e lucro líquido.',
    ],
    tourTitle: 'Financeiro — Caixa, Motoboys e Lucro Real',
    tourText:
      'Use as abas internas (Caixa do Dia, Motoboys, DRE & Despesas e Histórico) para abrir/fechar o caixa, registrar sangrias e fechar a conta de cada motoboy sem calculadora.',
    tourTip: 'Sempre abra o caixa no início do expediente e faça a conferência cega ao fechar o turno.',
  },
  {
    id: 'catalog',
    title: 'Catálogo',
    route: '/admin/catalog',
    category: 'catalogo',
    badge: 'Produtos & Sabores',
    iconName: 'Package',
    summary:
      'Gerencie todos os pods, essências, coils, categorias, preços, fotos e sabores ativos que aparecem no site e para a IA.',
    bullets: [
      'Ative ou pause produtos e sabores individuais (ex.: se acabar Strawberry Ice, desative só esse sabor sem tirar o produto inteiro).',
      'Edite preços, valor promocional e fotos (aceita upload ou Ctrl+V direto da área de transferência).',
      'Organize categorias e ordem de exibição na vitrine pública.',
    ],
    tourTitle: 'Catálogo — Produtos, Fotos e Sabores',
    tourText:
      'Tudo que o cliente vê no site e que o robô responde no WhatsApp sai daqui. Você pode editar preços, colar fotos com Ctrl+V e ativar/pausar sabores específicos na hora.',
    tourTip: 'Pausar um sabor esgotado aqui atualiza o site e impede a IA de oferecer aquele sabor.',
  },
  {
    id: 'conversas',
    title: 'Conversas IA',
    route: '/admin/conversas',
    category: 'atendimento',
    badge: 'Histórico ao Vivo',
    iconName: 'MessagesSquare',
    summary:
      'Acompanhe as conversas do WhatsApp atendidas pelo robô em tempo real e assuma manualmente quando precisar.',
    bullets: [
      'Veja o histórico completo do cliente (áudios transcritos e mensagens de texto) separado por loja (Vaiper / Stig).',
      'Clique em Assumir / Pausar Robô para responder você mesmo sem o robô atropelar sua conversa.',
      'Reative o robô na conversa quando terminar o atendimento humano.',
    ],
    tourTitle: 'Conversas IA — Monitoramento e Handoff',
    tourText:
      'Veja o que o robô está conversando com cada cliente no WhatsApp em tempo real. Se quiser entrar na conversa manualmente, pause o robô só para aquele contato ou globalmente.',
    tourTip: 'Ao reativar o robô em uma conversa pausada, ele lê o contexto recente antes de responder.',
  },
  {
    id: 'whatsapp',
    title: 'Robô WhatsApp',
    route: '/admin/whatsapp',
    category: 'atendimento',
    badge: 'QR Code & Horários',
    iconName: 'Bot',
    summary:
      'Conecte os WhatsApps oficiais da Vaiper Shop Rio e da Stig Vape via QR Code, defina o horário de atuação do robô e pause tudo em emergências.',
    bullets: [
      'Escaneie o QR Code de cada loja e confira na pílula no topo da tela se a conexão está verde (online).',
      'Defina se o robô atende só fora do horário comercial, 24h ou em dias específicos da semana.',
      'Use a pausa global temporizada caso queira segurar o atendimento automático durante uma manutenção.',
    ],
    tourTitle: 'Robô WhatsApp — Conexão e Horários',
    tourText:
      'Aqui ficam os QR Codes das instâncias (Vaiper e Stig), a chave de ativação do robô e a agenda de horários em que ele deve responder automaticamente (inclusive virando a madrugada).',
    tourTip: 'As bolinhas coloridas na barra superior mostram o status em tempo real de qualquer aba.',
  },
  {
    id: 'simulador',
    title: 'Simulador IA',
    route: '/admin/simulador-ia',
    category: 'atendimento',
    badge: 'Teste Seguro',
    iconName: 'Sparkles',
    summary:
      'Teste perguntas de clientes como se estivesse no WhatsApp, sem mandar mensagem real para ninguém.',
    bullets: [
      'Simule dúvidas sobre estoque, sabores, preços, bairro/frete e links do site.',
      'Escolha qual loja simular (Vaiper Shop Rio ou Stig Vape) e veja exatamente como a IA responde hoje.',
    ],
    tourTitle: 'Simulador IA — Teste Antes de Ligar',
    tourText:
      'Quer conferir como o robô responde sobre um sabor novo ou frete de um bairro? Teste aqui dentro mesmo com segurança antes de ir para o WhatsApp real.',
    tourTip: 'Ótimo para validar promoções ou produtos recém-cadastrados no Catálogo.',
  },
  {
    id: 'promos_coupons',
    title: 'Promoções & Cupons',
    route: '/admin/promos',
    category: 'catalogo',
    badge: 'Ofertas & Descontos',
    iconName: 'Tag',
    summary:
      'Crie banners/combos promocionais na vitrine (Promoções) e códigos de desconto com validade e limite de uso (Cupons).',
    bullets: [
      'Em Promoções: monte combos e destaques visuais que puxam a atenção logo na home.',
      'Em Cupons: defina código (ex.: VIP10), desconto em % ou R$, pedido mínimo e ative/desative na hora.',
    ],
    tourTitle: 'Promoções & Cupons — Campanhas de Venda',
    tourText:
      'Monte banners promocionais na aba Promoções e gerencie códigos de desconto na aba Cupons logo abaixo no menu lateral.',
    tourTip: 'O checkout valida tudo no servidor — ninguém consegue forjar desconto pelo navegador.',
  },
  {
    id: 'motoboys_shipping_customers',
    title: 'Motoboys, Entregas & Clientes',
    route: '/admin/shipping',
    category: 'operacao',
    badge: 'Logística & Base',
    iconName: 'Truck',
    summary:
      'Cadastre os bairros atendidos com taxa exata (Entregas), a equipe de entregadores (Motoboys) e consulte o histórico de compradores (Clientes).',
    bullets: [
      'Em Entregas: ajuste taxas por bairro do Rio/Niterói — o site e o robô consultam essa mesma tabela.',
      'Em Motoboys: cadastre nome, WhatsApp e chave PIX para agilizar despachos e acertos financeiros.',
      'Em Clientes: consulte quem mais compra, histórico de pedidos e dados de contato.',
    ],
    tourTitle: 'Entregas, Motoboys & Clientes',
    tourText:
      'A tabela de fretes por bairro configurada em Entregas alimenta o checkout do site e as consultas do robô no WhatsApp automaticamente.',
    tourTip: 'Mantenha o telefone dos motoboys atualizado para agilizar o despacho diário.',
  },
  {
    id: 'acessos_schedule',
    title: 'Acessos & Configurações',
    route: '/admin/acessos',
    category: 'gestao',
    badge: 'Segurança & Loja',
    iconName: 'ShieldCheck',
    summary:
      'Crie logins individuais para cada funcionário (Acessos) e ajuste horário de funcionamento da loja, PIX e status de abertura (Configurações).',
    bullets: [
      'Em Acessos: crie um e-mail e senha para cada atendente, troque senhas ou desative quem saiu sem afetar sua conta.',
      'Em Configurações: defina horários de abertura/fechamento da loja, chave PIX exibida no checkout e mensagens padrão.',
      'No rodapé do menu: o botão "Atualizar Sistema" limpa cache local caso um aparelho precise recarregar na hora.',
    ],
    tourTitle: 'Acessos & Configurações — Controle Total',
    tourText:
      'Aqui em Acessos você cria contas separadas para sua equipe sem compartilhar sua senha pessoal. Em Configurações você controla horários da loja e chave PIX.',
    tourTip: 'O sistema impede excluir ou desativar seu próprio usuário atual por segurança.',
  },
];

export const GUIDE_FAQ = [
  {
    q: 'Por que o robô envia o link do site em vez de fechar o pedido direto no WhatsApp?',
    a: 'Para proteger o controle do dono e evitar erro de estoque/caixa: todo pedido precisa nascer registrado no sistema pelo checkout do site, garantindo registro financeiro, cálculo exato de frete/cupom e baixa correta.',
  },
  {
    q: 'Como dou acesso para um funcionário sem passar minha senha?',
    a: 'Vá em Acessos no menu lateral, clique em "+ Novo Acesso", coloque o nome do funcionário, um e-mail e uma senha. Quando precisar remover ou trocar a senha, faça por lá mesmo em segundos.',
  },
  {
    q: 'O cliente reclamou de erro no áudio ou resposta travada. Como assumo no WhatsApp?',
    a: 'Abra "Conversas IA", clique no cliente e pause o robô naquela conversa (ou use a pausa temporizada em "Robô WhatsApp"). Assim você responde direto sem o robô enviar outra resposta por cima.',
  },
  {
    q: 'Posso instalar o Painel Admin como aplicativo no celular ou PC?',
    a: 'Sim! Quando o navegador liberar o botão "Instalar App" no topo do menu (ou no iPhone usando Compartilhar -> Adicionar à Tela de Início), você usa o painel em tela cheia com ícone próprio.',
  },
];
