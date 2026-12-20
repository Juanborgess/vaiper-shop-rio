export const TOUR_STORAGE_KEY = 'vaiper_admin_tour_state';

export function loadTourState() {
  try {
    const raw = localStorage.getItem(TOUR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.stepIndex !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveTourState(state) {
  try {
    localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export const GUIDE_CATEGORIES = [
  { id: 'all', label: 'Tudo (15)' },
  { id: 'operacao', label: 'Dia a dia' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'atendimento', label: 'WhatsApp & IA' },
  { id: 'catalogo', label: 'Catálogo & Vendas' },
  { id: 'gestao', label: 'Gestão & Sistema' },
];

export const DAILY_WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Cliente tira dúvida ou fecha no Site',
    desc: 'O robô conversa no WhatsApp (texto e áudio), informa sabores/estoque em tempo real e envia o link direto do produto para o cliente finalizar pelo site.',
    accent: 'text-cyan-neon border-cyan-neon/30 bg-cyan-neon/10',
  },
  {
    step: '02',
    title: 'Pedido entra ao vivo na aba Pedidos',
    desc: 'Toca alerta sonoro na hora sem atualizar a página. A equipe confere pagamento/troco, vincula o motoboy, imprime a comanda térmica e avança o status.',
    accent: 'text-purple-electric border-purple-electric/30 bg-purple-electric/10',
  },
  {
    step: '03',
    title: 'Caixa, Motoboys e Lucro sob controle',
    desc: 'Em Financeiro você abre/fecha o caixa, faz o acerto dos motoboys e vê o DRE real. Em Acessos cada atendente usa seu próprio login.',
    accent: 'text-emerald-400 border-emerald-400/30 bg-emerald-400/10',
  },
];

export const GUIDE_MODULES = [
  {
    id: 'dashboard',
    title: 'Visão Geral',
    route: '/admin/dashboard',
    navRoute: '/admin/dashboard',
    category: 'operacao',
    badge: 'Resumo & Métricas',
    iconName: 'LayoutDashboard',
    summary:
      'Painel executivo para acompanhar faturamento, pedidos, formas de pagamento e produtos campeões de venda em qualquer período.',
    bullets: [
      'Filtre por Hoje, 7 dias, 30 dias ou selecione qualquer intervalo no calendário customizado.',
      'Compare vendas por dia no gráfico e veja a divisão entre PIX, Crédito, Débito e Dinheiro.',
      'Acompanhe faturamento total, ticket médio, pedidos entregues/cancelados e ranking dos mais vendidos.',
    ],
    tourTitle: 'Visão Geral — Termômetro da Loja',
    tourText:
      'Esta é a tela inicial de acompanhamento. Ela reúne o faturamento do período, o ticket médio e os itens mais vendidos para você saber como a loja está indo em segundos.',
    tourTip: 'Use o seletor de datas e o filtro no topo para comparar dias ou semanas específicas no calendário.',
  },
  {
    id: 'orders',
    title: 'Pedidos',
    route: '/admin/orders',
    navRoute: '/admin/orders',
    category: 'operacao',
    badge: 'Operação ao Vivo',
    iconName: 'ClipboardList',
    summary:
      'Central do balcão em tempo real. Todo pedido finalizado no site chega aqui automaticamente com alerta sonoro.',
    bullets: [
      'Receba pedidos ao vivo sem dar F5, com aviso sonoro automático e badge por status.',
      'Avance o fluxo em 1 clique: Recebido -> Preparando -> Saiu p/ Entrega -> Entregue ou Cancelado.',
      'Vincule o Motoboy responsável pelo pedido (com aviso automático no WhatsApp se ativado).',
      'Imprima a comanda térmica (58mm ou 80mm) e confira bairro, taxa de entrega, cupom e troco.',
    ],
    tourTitle: 'Pedidos — Central de Despacho',
    tourText:
      'É aqui que a operação acontece o dia todo. Quando um cliente fecha no site, o card aparece na hora com alerta sonoro para a equipe preparar, vincular motoboy e imprimir a comanda.',
    tourTip: 'Clique em "Testar Tela" abaixo se quiser abrir um pedido ou testar a impressão antes de avançar.',
  },
  {
    id: 'finance_caixa',
    title: 'Financeiro — Caixa do Dia',
    route: '/admin/financeiro',
    navRoute: '/admin/financeiro',
    category: 'financeiro',
    badge: 'Abertura & Fechamento',
    iconName: 'Wallet',
    summary:
      'Controle antifraude do turno: abertura com fundo de troco, sangrias, reforços e fechamento com conferência de valores.',
    bullets: [
      'Abra o caixa informando o valor em dinheiro inicial (fundo de troco) da loja.',
      'Registre sangrias (retiradas) e reforços (entradas) ao longo do expediente com observação.',
      'Feche o turno conferindo dinheiro, PIX e cartão e consulte caixas antigos na aba Histórico.',
    ],
    tourTitle: 'Financeiro — Caixa do Dia e Histórico',
    tourText:
      'Aqui fica o controle diário do caixa (abas internas "Caixa do Dia" e "Histórico"). Todo dinheiro que entra ou sai fora das vendas fica registrado com horário e responsável.',
    tourTip: 'Sempre abra o caixa ao iniciar o expediente e feche no fim do turno para evitar divergências.',
  },
  {
    id: 'finance_dre',
    title: 'Financeiro — Motoboys & DRE',
    route: '/admin/financeiro',
    navRoute: '/admin/financeiro',
    category: 'financeiro',
    badge: 'Repasses & Lucro',
    iconName: 'TrendingUp',
    summary:
      'Acerto automático das corridas dos motoboys e demonstrativo DRE com despesas fixas/variáveis e lucro líquido.',
    bullets: [
      'Na aba interna Motoboys: veja quantas entregas e o total de taxas acumulado por entregador e quite o repasse em 1 clique.',
      'Na aba interna DRE & Despesas: lance custos (aluguel, estoque, energia, marketing) por categoria.',
      'Acompanhe receita bruta, taxas de entrega, despesas lançadas e lucro líquido real do negócio.',
    ],
    tourTitle: 'Financeiro — Acerto de Motoboys e DRE',
    tourText:
      'Dentro de Financeiro, use a aba "Motoboys" para fechar a conta exata de cada entregador e a aba "DRE & Despesas" para lançar custos da loja e acompanhar o lucro líquido.',
    tourTip: 'Tudo fica cruzado automaticamente com os pedidos entregues no período selecionado.',
  },
  {
    id: 'catalog',
    title: 'Catálogo',
    route: '/admin/catalog',
    navRoute: '/admin/catalog',
    category: 'catalogo',
    badge: 'Produtos, Fotos & Sabores',
    iconName: 'Package',
    summary:
      'Gerencie categorias, produtos, preços, promoções por item, fotos (com Ctrl+V) e sabores ativos ou esgotados.',
    bullets: [
      'Crie, edite, reordene ou pause categorias e produtos da vitrine pública em tempo real.',
      'Suba fotos do aparelho ou cole imagens com Ctrl+V diretamente no cadastro do produto.',
      'Configure Variações/Sabores: ative ou pause cada sabor individualmente (escolha única ou combo múltiplo) com preço adicional opcional.',
    ],
    tourTitle: 'Catálogo — Produtos, Categorias e Sabores',
    tourText:
      'Tudo o que aparece no site e o que o robô consulta para responder clientes sai desta tela. Você cria categorias, ajusta preços, cola fotos com Ctrl+V e controla o estoque de cada sabor.',
    tourTip: 'Acabou um sabor? Desative só aquele sabor nas variações em vez de ocultar o pod inteiro.',
  },
  {
    id: 'promos',
    title: 'Promoções',
    route: '/admin/promos',
    navRoute: '/admin/promos',
    category: 'catalogo',
    badge: 'Destaques & Combos',
    iconName: 'Megaphone',
    summary:
      'Monte campanhas, combos e banners promocionais exibidos em destaque para os clientes logo na entrada do site.',
    bullets: [
      'Cadastre título, descrição, preço promocional, imagem e vínculo com produto do catálogo.',
      'Ative ou pause campanhas rapidamente sem apagar o cadastro para reutilizar depois.',
    ],
    tourTitle: 'Promoções — Banners e Ofertas da Vitrine',
    tourText:
      'Aqui você cria e ativa banners e combos promocionais para chamar atenção na loja virtual e aumentar o ticket médio dos pedidos.',
    tourTip: 'Você pode pausar uma promoção fora de campanha e reativar com 1 clique quando quiser.',
  },
  {
    id: 'coupons',
    title: 'Cupons',
    route: '/admin/coupons',
    navRoute: '/admin/coupons',
    category: 'catalogo',
    badge: 'Códigos de Desconto',
    iconName: 'Tag',
    summary:
      'Crie cupons de desconto por porcentagem (%) ou valor fixo (R$) com regras validadas no servidor.',
    bullets: [
      'Defina o código do cupom (ex.: VAIPER10), tipo de desconto (% ou R$) e valor mínimo do pedido.',
      'Configure validade, limite máximo de usos e ligue ou desligue o cupom na hora.',
      'A validação acontece no backend durante o checkout — ninguém consegue burlar o valor.',
    ],
    tourTitle: 'Cupons — Descontos com Trava Antifraude',
    tourText:
      'Nesta aba você cria códigos promocionais com valor mínimo de compra, validade e controle de quantidade. Todo cálculo é conferido no servidor antes de gerar o pedido.',
    tourTip: 'Use cupons específicos para campanhas no WhatsApp ou retorno de clientes VIP.',
  },
  {
    id: 'conversas',
    title: 'Conversas IA',
    route: '/admin/conversas',
    navRoute: '/admin/conversas',
    category: 'atendimento',
    badge: 'Atendimento ao Vivo',
    iconName: 'MessagesSquare',
    summary:
      'Acompanhe as conversas do WhatsApp em tempo real por loja e assuma manualmente qualquer cliente com 1 clique.',
    bullets: [
      'Alterne entre Vaiper e Stig para ler mensagens recebidas, áudios transcritos e respostas da IA.',
      'Clique em Pausar Robô / Assumir quando um humano precisar negociar ou resolver algo direto.',
      'Ao reativar o robô, ele lê as mensagens trocadas durante a pausa para responder no contexto certo.',
    ],
    tourTitle: 'Conversas IA — Histórico e Assumir Chat',
    tourText:
      'Acompanhe ao vivo tudo que o robô responde no WhatsApp. Se você ou um funcionário quiser assumir o atendimento daquele cliente, basta pausar o robô na conversa sem atrapalhar os outros.',
    tourTip: 'Se você responder direto pelo WhatsApp no celular, o handoff automático também pausa o robô naquela conversa.',
  },
  {
    id: 'simulador',
    title: 'Simulador IA',
    route: '/admin/simulador-ia',
    navRoute: '/admin/simulador-ia',
    category: 'atendimento',
    badge: 'Ambiente de Teste',
    iconName: 'Sparkles',
    summary:
      'Converse com o robô dentro do painel para testar catálogo, sabores, fretes e links antes de atender clientes reais.',
    bullets: [
      'Escolha a loja (Vaiper Shop Rio ou Stig Vape) e envie perguntas reais como cliente.',
      'Confira se preços, sabores ativos, taxa do bairro e link direto do site estão saindo certinhos.',
    ],
    tourTitle: 'Simulador IA — Teste Seguro Sem Enviar Zap',
    tourText:
      'Antes de liberar alguma mudança ou cadastrar produto novo, use o Simulador IA para conversar com o robô aqui dentro mesmo sem mandar mensagem para nenhum número real.',
    tourTip: 'Ideal para testar perguntas difíceis ou conferir se o link de produto novo está abrindo certinho.',
  },
  {
    id: 'whatsapp',
    title: 'Robô WhatsApp',
    route: '/admin/whatsapp',
    navRoute: '/admin/whatsapp',
    category: 'atendimento',
    badge: 'QR Code, Horários & PIX',
    iconName: 'Bot',
    summary:
      'Conecte o WhatsApp oficial de cada loja via QR Code, controle horários de resposta do robô, transbordo e pausa global.',
    bullets: [
      'Gere o QR Code e conecte Vaiper e Stig; o status verde/vermelho aparece no topo de todas as telas.',
      'Na aba Horários: escolha se o robô atende só quando a loja fecha (madrugada), 24h ou em dias específicos.',
      'Na aba Pix, Transbordo & IA: defina chave PIX, telefone de transbordo para alertas humanos e URL da loja.',
      'Use Pausa Global temporizada para segurar respostas automáticas em emergências ou manutenção.',
    ],
    tourTitle: 'Robô WhatsApp — QR Code, Horários e Transbordo',
    tourText:
      'Aqui você conecta os dois números via QR Code, ativa ou desativa o robô, escolhe os horários de funcionamento da IA (como madrugada) e configura chave PIX, link da loja e telefone de transbordo.',
    tourTip: 'A pílula colorida no topo do painel mostra se Vaiper e Stig estão conectados de qualquer aba.',
  },
  {
    id: 'motoboys',
    title: 'Motoboys',
    route: '/admin/motoboys',
    navRoute: '/admin/motoboys',
    category: 'operacao',
    badge: 'Equipe de Entrega',
    iconName: 'Bike',
    summary:
      'Cadastre entregadores parceiros com telefone WhatsApp e chave PIX para vincular nos pedidos e fechar o acerto no Financeiro.',
    bullets: [
      'Cadastre nome, WhatsApp e chave PIX de cada motoboy ativo na operação.',
      'Ative ou desative entregadores sem apagar o histórico antigo de corridas já pagas.',
    ],
    tourTitle: 'Motoboys — Cadastro de Entregadores',
    tourText:
      'Todos os entregadores cadastrados aqui ficam disponíveis na tela Pedidos na hora do despacho e têm suas taxas somadas automaticamente no módulo Financeiro.',
    tourTip: 'Preencha a chave PIX do motoboy para agilizar o pagamento no fechamento do turno.',
  },
  {
    id: 'customers',
    title: 'Clientes',
    route: '/admin/customers',
    navRoute: '/admin/customers',
    category: 'operacao',
    badge: 'Base de Compradores',
    iconName: 'Users',
    summary:
      'Consulte todos os clientes cadastrados automaticamente a partir dos pedidos no site, com busca rápida por nome ou telefone.',
    bullets: [
      'Pesquise por nome ou WhatsApp para achar endereço, bairro habitual e histórico de compras.',
      'Identifique compradores recorrentes e total gasto na loja para ações promocionais.',
    ],
    tourTitle: 'Clientes — Histórico e Busca Rápida',
    tourText:
      'Cada cliente que fecha um pedido alimenta esta base automaticamente. Você pode buscar por nome ou telefone para ver quantos pedidos ele já fez e o valor total comprado.',
    tourTip: 'Ajuda muito quando um cliente recorrente chama pedindo para conferir uma compra anterior.',
  },
  {
    id: 'shipping',
    title: 'Entregas',
    route: '/admin/shipping',
    navRoute: '/admin/shipping',
    category: 'operacao',
    badge: 'Bairros & Fretes',
    iconName: 'Truck',
    summary:
      'Tabela oficial de bairros atendidos e taxas de entrega usada tanto no checkout do site quanto pelo robô do WhatsApp.',
    bullets: [
      'Adicione novos bairros, edite o valor do frete ou pause bairros temporariamente.',
      'Qualquer ajuste aqui reflete na hora no carrinho do site e nas respostas de frete da IA.',
    ],
    tourTitle: 'Entregas — Tabela de Bairros e Fretes',
    tourText:
      'Defina aqui quais bairros a loja atende e quanto custa cada entrega. O checkout do site calcula exatamente esse valor e o robô consulta esta tabela antes de responder o frete.',
    tourTip: 'Se chover ou precisar reajustar a taxa de uma região, altere aqui e já vale na hora.',
  },
  {
    id: 'acessos',
    title: 'Acessos',
    route: '/admin/acessos',
    navRoute: '/admin/acessos',
    category: 'gestao',
    badge: 'Logins da Equipe',
    iconName: 'ShieldCheck',
    summary:
      'Crie logins separados para sócios, gerentes ou funcionários sem precisar compartilhar a mesma senha entre todos.',
    bullets: [
      'Clique em + Novo Acesso para cadastrar nome, e-mail de login e senha.',
      'Altere a senha de qualquer usuário ou desative/exclua um acesso antigo em segundos.',
      'Por segurança, o sistema bloqueia desativar ou excluir sua própria conta ou o último admin ativo.',
    ],
    tourTitle: 'Acessos — Contas Individuais da Equipe',
    tourText:
      'Nunca mais compartilhe a senha principal com funcionários. Aqui você cria um login para cada pessoa, redefine senhas e desativa quem não faz mais parte da loja.',
    tourTip: 'Na tela de login agora também existe o ícone de olho para conferir a senha digitada.',
  },
  {
    id: 'schedule',
    title: 'Configurações & Barra Superior',
    route: '/admin/schedule',
    navRoute: '/admin/schedule',
    category: 'gestao',
    badge: 'Loja, PIX & Sistema',
    iconName: 'Settings',
    summary:
      'Configure abertura/fechamento da loja, pedido mínimo, chave PIX, faixa promocional no site e atalhos de atualização do app.',
    bullets: [
      'Defina o valor de pedido mínimo (R$), horários de expediente por dia da semana e abertura manual.',
      'Ajuste a Chave Pix da Loja exibida no checkout e a frase da faixa de aviso no topo do site.',
      'No menu lateral e topo: acompanhe o status online do WhatsApp, instale como app (PWA) e use Atualizar Sistema quando precisar limpar o cache do aparelho.',
    ],
    tourTitle: 'Configurações — Regras da Loja e Sistema',
    tourText:
      'Fechando o tour: aqui em Configurações ficam horário de funcionamento da loja, pedido mínimo, chave PIX e banner do topo do site. No rodapé do menu você também encontra Atualizar Sistema e Sair.',
    tourTip: 'Você concluiu todas as áreas do Vaiper Admin! Sempre que entrar alguém novo na equipe, basta abrir Como Usar.',
  },
];

export const GUIDE_FAQ = [
  {
    q: 'Por que o robô envia o link do site em vez de fechar o pedido direto no WhatsApp?',
    a: 'Para proteger o controle do dono e evitar erro de estoque ou caixa: todo pedido nasce registrado pelo checkout do site, garantindo cálculo exato de frete/cupom e baixa no financeiro.',
  },
  {
    q: 'Como dou acesso para um funcionário sem passar minha senha?',
    a: 'Vá em Acessos no menu lateral, clique em "+ Novo Acesso" e crie o e-mail e senha dele. Se ele sair ou precisar trocar a senha, faça por lá mesmo em segundos.',
  },
  {
    q: 'Posso pausar o Tour Guiado no meio para testar uma tela e depois continuar?',
    a: 'Sim! Clique em "Testar Tela" dentro do Tour — ele recolhe para uma pílula discreta no canto da tela enquanto você mexe na página, e basta tocar para continuar exatamente de onde parou.',
  },
  {
    q: 'Posso instalar o Painel Admin como aplicativo no celular ou PC?',
    a: 'Sim! Use o botão "Instalar App" quando aparecer no menu (ou no iPhone toque em Compartilhar -> Adicionar à Tela de Início) para abrir o painel em tela cheia com ícone próprio.',
  },
];
