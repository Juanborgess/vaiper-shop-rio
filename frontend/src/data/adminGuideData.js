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
  { id: 'all', label: 'Tudo (18)' },
  { id: 'operacao', label: 'Dia a dia' },
  { id: 'catalogo', label: 'Catálogo & Produtos' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'atendimento', label: 'WhatsApp & IA' },
  { id: 'gestao', label: 'Equipe & Loja' },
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
    title: 'Visão Geral — Métricas & Calendário',
    route: '/admin/dashboard',
    navRoute: '/admin/dashboard',
    category: 'operacao',
    badge: 'Resumo ao Vivo',
    iconName: 'LayoutDashboard',
    summary:
      'Painel executivo para acompanhar faturamento, pedidos, formas de pagamento e produtos campeões de venda em qualquer data.',
    bullets: [
      'Filtre por Hoje, 7 dias, 30 dias ou clique no calendário customizado para escolher qualquer dia/período exato.',
      'Veja o faturamento bruto, ticket médio, total de pedidos, entregues e cancelados em cartões de leitura rápida.',
      'Acompanhe o gráfico de evolução diária, distribuição por PIX/Crédito/Débito/Dinheiro e ranking dos mais vendidos.',
    ],
    tourTitle: 'Visão Geral — Termômetro da Loja',
    tourText:
      'Esta é a tela inicial com os indicadores ao vivo. Use o filtro de datas no topo (ou o calendário livre) para olhar o dia de hoje, a semana ou qualquer data passada.',
    tourTip: 'Clique no botão de período no topo para testar o calendário customizado sem perder o passo.',
  },
  {
    id: 'orders',
    title: 'Pedidos — Despacho & Comanda',
    route: '/admin/orders',
    navRoute: '/admin/orders',
    category: 'operacao',
    badge: 'Balcão em Tempo Real',
    iconName: 'ClipboardList',
    summary:
      'Central de pedidos em tempo real com som automático, filtros, detalhes térmicos, vínculo de motoboy e impressão 58/80mm.',
    bullets: [
      'Receba pedidos ao vivo sem apertar F5 (SSE) com aviso sonoro automático e filtro por status ou calendário.',
      'Mude o status em 1 clique (Recebido -> Preparando -> Saiu p/ Entrega -> Entregue ou Cancelado) e vincule o Motoboy.',
      'Clique no pedido para abrir o Espelho Térmico (endereço, bairro, cupom, pagamento/troco) e clique em Imprimir Comanda (58mm ou 80mm).',
      'Use o ícone de lixeira (com confirmação) apenas quando precisar excluir permanentemente um pedido de teste ou duplicado.',
    ],
    tourTitle: 'Pedidos — Central de Despacho e Impressão',
    tourText:
      'Todo pedido fechado no site cai aqui na hora com alerta sonoro. Você acompanha os detalhes completos (endereço, pagamento, troco), escolhe o motoboy, muda o status e imprime a comanda.',
    tourTip: 'Clique em "Testar Tela" se quiser abrir um pedido para ver os botões de Detalhes e Impressão.',
  },
  {
    id: 'finance_caixa',
    title: 'Financeiro — Caixa do Dia & Histórico',
    route: '/admin/financeiro',
    navRoute: '/admin/financeiro',
    category: 'financeiro',
    badge: 'Suprimento, Sangria & Fechamento',
    iconName: 'Wallet',
    summary:
      'Controle antifraude do caixa diário: abertura com fundo de troco, lançamentos auditáveis e fechamento com conferência.',
    bullets: [
      'Abertura de Caixa: informe o fundo de troco inicial em dinheiro para liberar o turno.',
      'Botões Suprimento (+) e Sangria (-): registre entradas extras ou retiradas (ex.: pagamento avulso) com motivo e horário.',
      'Botão Fechar Caixa: informe os valores contados (dinheiro, PIX, cartão), imprima o resumo 80mm e consulte tudo na aba Histórico.',
    ],
    tourTitle: 'Financeiro — Caixa do Dia e Histórico',
    tourText:
      'Na aba interna "Caixa do Dia" você abre o turno, lança Suprimento (+) e Sangria (-) e faz o fechamento cego ao final do expediente. Tudo fica salvo na aba "Histórico".',
    tourTip: 'Também é possível imprimir o fechamento do caixa em 80mm direto pelo botão de impressão.',
  },
  {
    id: 'finance_dre',
    title: 'Financeiro — Motoboys, DRE & Exportação',
    route: '/admin/financeiro',
    navRoute: '/admin/financeiro',
    category: 'financeiro',
    badge: 'Repasses, Despesas & CSV',
    iconName: 'TrendingUp',
    summary:
      'Acerto das taxas por entregador em 1 clique, lançamento de despesas fixas/variáveis, cálculo de lucro líquido (DRE) e exportação CSV.',
    bullets: [
      'Aba interna Motoboys: veja corridas concluídas e o valor de taxas acumulado por entregador para fazer o acerto sem calculadora.',
      'Aba interna DRE & Despesas: lance despesas (aluguel, estoque, energia, marketing) usando Salvar Despesa.',
      'Botão Exportar CSV do Período: baixe a planilha completa de vendas e financeiro para conferência externa/contabilidade.',
    ],
    tourTitle: 'Financeiro — Motoboys, DRE & Exportar CSV',
    tourText:
      'Alterne para as abas internas "Motoboys" (para acertar taxas de entrega) e "DRE & Despesas" (para lançar custos da loja, ver o lucro líquido e usar Exportar CSV do Período).',
    tourTip: 'Sempre confira o filtro de data no topo antes de exportar o CSV ou fechar o acerto dos motoboys.',
  },
  {
    id: 'catalog_list',
    title: 'Catálogo — Lista, Fotos, Busca & Ordem',
    route: '/admin/catalog',
    navRoute: '/admin/catalog',
    category: 'catalogo',
    badge: 'Visão Geral & Organização',
    iconName: 'Package',
    summary:
      'Painel principal do catálogo com barra de progresso de fotos, filtros, busca, criação de categorias e reordenação na vitrine.',
    bullets: [
      'Barra de Fotos no Catálogo: filtre rapidamente por Todos, Pendentes (sem foto) ou Com Foto.',
      'Busca por nome, categoria ou puffs + acordeão por categoria para abrir/recolher grupos.',
      'Botão "+ Nova Categoria" para criar/editar/excluir categorias e mover produtos de categoria rapidamente.',
      'Arraste e solte (quando a busca estiver vazia) para definir a ordem exata dos produtos no site.',
    ],
    tourTitle: 'Catálogo — Lista, Categorias e Ordenação',
    tourText:
      'Aqui você enxerga todo o estoque separado por categoria. Pode filtrar produtos sem foto, criar ou editar categorias ("Nova Categoria"), mover itens e arrastar para mudar a ordem no site.',
    tourTip: 'Quando quiser testar editar um item ou arrastar categorias, clique em "Testar Tela" abaixo.',
  },
  {
    id: 'catalog_product_modal',
    title: 'Catálogo — Editar Produto, Nome, Preço & Foto',
    route: '/admin/catalog',
    navRoute: '/admin/catalog',
    category: 'catalogo',
    badge: 'Cadastro Completo de Item',
    iconName: 'Edit2',
    summary:
      'Dentro de "+ Novo Produto" ou "Editar", configure nome, categoria, badge, preços, puffs, descrição e foto otimizada com Ctrl+V.',
    bullets: [
      'Campos principais: Nome do Produto, Categoria (select), Badge opcional (ex.: Lançamento, Mais Vendido), Preço Normal (R$), Preço Promo (R$), Puffs e Descrição.',
      'Foto do Produto: otimização automática em WebP leve (~35 KB) — basta colar com CTRL+V, arrastar ou escolher arquivo do celular/PC.',
      'Botões de saída rápida: "Salvar e Fechar" ou "Salvar e Próximo Pendente ➔" (vai direto para o próximo item sem foto!).',
      'Ativar/Desativar produto na lista principal oculta o item do site e impede a IA de oferecê-lo na hora.',
    ],
    tourTitle: 'Catálogo — Editar Produto (Nome, Categoria, Preço e Foto)',
    tourText:
      'Ao clicar em "+ Novo Produto" ou no lápis "Editar" de qualquer item, abre o formulário completo para mudar Nome, trocar Categoria, ajustar Preço Normal/Promo, Puffs, Descrição e colar Foto com CTRL+V.',
    tourTip: 'O botão "Salvar e Próximo Pendente" agiliza muito quando você quer cadastrar várias fotos seguidas.',
  },
  {
    id: 'catalog_variations',
    title: 'Catálogo — Sabores & Grupos de Variações',
    route: '/admin/catalog',
    navRoute: '/admin/catalog',
    category: 'catalogo',
    badge: 'Sabores, Combos & Estoque',
    iconName: 'Tags',
    summary:
      'Gerencie sabores, cores ou resistências dentro do produto com controle individual de ativo/esgotado, modo combo e preço adicional.',
    bullets: [
      'Adicione quantos grupos quiser (ex.: "Sabores", "Quantidade") usando "+ Add Grupo".',
      'Escolha o Modo de Seleção: Múltiplos Sabores (soma unidades), Combo / Pacote (permite repetir sabor) ou Escolha Única.',
      'Defina se o grupo é Obrigatório, Mínimo/Máximo de escolhas e adicione ou remova sabores.',
      'Cada sabor tem botão Ativo/Pausado e valor adicional (R$): pausou um sabor aqui, ele some do site e do robô na hora.',
    ],
    tourTitle: 'Catálogo — Sabores e Grupos de Variações',
    tourText:
      'Dentro da edição do produto (ou no botão de variações), você cria grupos como "Sabores", escolhe se é Escolha Única, Múltiplos Sabores ou Combo, e ativa/pausa cada sabor sem precisar apagar o produto.',
    tourTip: 'Acabou Strawberry Ice? Desative só esse sabor nas variações e o cliente e o robô vêem na hora.',
  },
  {
    id: 'promos',
    title: 'Promoções & Banners',
    route: '/admin/promos',
    navRoute: '/admin/promos',
    category: 'catalogo',
    badge: 'Faixa Destaque da Home',
    iconName: 'Megaphone',
    summary:
      'Gerencie a faixa especial da página inicial ("Seleção Especial"): título em destaque, produto principal, imagem e lista vinculada.',
    bullets: [
      'Clique em Editar no banner ativo (ou "+ Novo Banner" quando vazio) para personalizar Título Principal + Palavra Destaque e Descrição.',
      'Escolha se o card principal usa um Produto do Catálogo ou uma Imagem/Título personalizado.',
      'Selecione quais produtos entram no carrossel da faixa destaque e clique em Ativar/Desativar ou Salvar Banner.',
    ],
    tourTitle: 'Promoções — Faixa Destaque da Vitrine',
    tourText:
      'Aqui você edita a seção especial da página inicial: altera título, palavra colorida, descrição, escolhe entre usar foto de produto ou banner próprio e seleciona os itens destacados.',
    tourTip: 'Se algum produto vinculado for desativado no Catálogo, troque por um ativo aqui em Editar.',
  },
  {
    id: 'coupons',
    title: 'Cupons — Códigos de Desconto',
    route: '/admin/coupons',
    navRoute: '/admin/coupons',
    category: 'catalogo',
    badge: 'Regras & Antifraude',
    iconName: 'Tag',
    summary:
      'Crie cupons promocionais em porcentagem (%) ou valor fixo (R$) com validação obrigatória no servidor durante o checkout.',
    bullets: [
      'Clique em "+ Novo Cupom" ou "Editar" para definir Código (ex.: VAIPER10), Tipo (% ou R$) e Valor do desconto.',
      'Configure Valor Mínimo do pedido, data de validade, limite de usos e ative/desative na hora.',
      'Todos os cálculos são revalidados no backend — impossível burlar o desconto no navegador.',
    ],
    tourTitle: 'Cupons — Descontos com Trava no Servidor',
    tourText:
      'Crie códigos promocionais com "+ Novo Cupom", ajuste porcentagem ou valor fixo, pedido mínimo e prazo de validade, ou pause cupons existentes com 1 clique.',
    tourTip: 'Antes de divulgar no WhatsApp ou Instagram, confira se o cupom está marcado como Ativo.',
  },
  {
    id: 'conversas',
    title: 'Conversas IA — Chat ao Vivo & Handoff',
    route: '/admin/conversas',
    navRoute: '/admin/conversas',
    category: 'atendimento',
    badge: 'Monitoramento & Pausa',
    iconName: 'MessagesSquare',
    summary:
      'Monitoramento silencioso do WhatsApp em tempo real por loja, com opção de pausar o robô por cliente ou globalmente.',
    bullets: [
      'Filtre por loja (Vaiper / Stig) e por status: Todas, Robô Ativo ou Pausadas (Humano).',
      'Abrir e ler uma conversa é 100% silencioso — não pausa o robô sozinho.',
      'Clique em "Pausar Robô" para assumir um cliente manualmente; ao clicar para reativar, a IA lê o histórico recente antes de voltar.',
      'Use os botões de "Pausa Global" no topo (Pausar 30 min, 1h ou Indeterminado) caso precise segurar todo atendimento automático.',
    ],
    tourTitle: 'Conversas IA — Ler Conversas e Assumir Cliente',
    tourText:
      'Veja todas as conversas do WhatsApp ao vivo (incluindo áudios transcritos). Ler não interrompe o robô; se precisar negociar direto com um cliente, clique em "Pausar Robô" naquela conversa.',
    tourTip: 'Você também tem atalhos rápidos de Pausa Global (30 min, 1h ou indeterminado) direto aqui no topo.',
  },
  {
    id: 'simulador',
    title: 'Simulador IA — Testar & Ajustar Estilo',
    route: '/admin/simulador-ia',
    navRoute: '/admin/simulador-ia',
    category: 'atendimento',
    badge: 'Testes & Tom de Voz',
    iconName: 'Sparkles',
    summary:
      'Converse com o robô dentro do painel para validar preços, sabores, fretes e links do site, e salve ajustes de estilo na loja.',
    bullets: [
      'Selecione Vaiper Shop Rio ou Stig Vape e mande mensagens como se fosse um cliente real no WhatsApp.',
      'Verifique se estoque atualizado, cálculo de frete por bairro e link direto do produto estão respondendo perfeito.',
      'Ajuste as instruções de estilo e clique em "Salvar Estilo na Loja" quando quiser personalizar o jeito de falar.',
    ],
    tourTitle: 'Simulador IA — Teste Seguro e Estilo de Resposta',
    tourText:
      'Use esta tela para testar como a IA responde sobre produtos recém-editados no catálogo ou novos fretes — tudo sem enviar mensagem real no WhatsApp — e ajustar o estilo com "Salvar Estilo na Loja".',
    tourTip: 'Sempre que cadastrar um produto ou sabor novo, vale testar uma pergunta rápida aqui.',
  },
  {
    id: 'whatsapp',
    title: 'Robô WhatsApp — QR Code, Horários & PIX',
    route: '/admin/whatsapp',
    navRoute: '/admin/whatsapp',
    category: 'atendimento',
    badge: 'Conexão, Regras & Handoffs',
    iconName: 'Bot',
    summary:
      'Gerencie a conexão por QR Code/código de pareamento da Vaiper e Stig, janelas de horário da IA, chave PIX, transbordo e sessões em pausa.',
    bullets: [
      'Gere o "QR Code" (ou código de pareamento) de Vaiper e Stig e acompanhe a pílula de status no topo do painel.',
      'Aba "Horários": defina se o robô funciona 24h ou apenas fora do expediente comercial (madrugada/feriados) + Pausa Global.',
      'Aba "Pix, Transbordo & IA": configure Chave PIX informada pelo robô, número do responsável para transbordo e URL oficial da loja (store_url).',
      'Painel lateral de Handoffs & Sessões: filtre sessões "Em Pausa" e retome o robô com 1 clique.',
    ],
    tourTitle: 'Robô WhatsApp — QR Code, Horários e Transbordo',
    tourText:
      'Aqui ficam os 2 robôs (Vaiper e Stig): conecte via botão "QR Code", ligue/desligue o robô, configure os horários de atuação, preencha Chave PIX / Telefone de Transbordo / Link da Loja e gerencie sessões Em Pausa.',
    tourTip: 'O botão "Salvar" ao final grava os ajustes da loja selecionada na hora.',
  },
  {
    id: 'motoboys',
    title: 'Motoboys — Cadastro de Entregadores',
    route: '/admin/motoboys',
    navRoute: '/admin/motoboys',
    category: 'operacao',
    badge: 'Equipe de Entrega',
    iconName: 'Bike',
    summary:
      'Cadastre, edite e gerencie motoboys parceiros (nome, WhatsApp e chave PIX) usados nos despachos de Pedidos e no acerto Financeiro.',
    bullets: [
      'Clique em "+ Novo Motoboy" (ou Editar) para salvar Nome, WhatsApp e Chave PIX do entregador.',
      'Ative ou desative um motoboy sem apagar o histórico de entregas antigas no Financeiro.',
    ],
    tourTitle: 'Motoboys — Cadastro, WhatsApp e PIX',
    tourText:
      'Cadastre aqui cada entregador com "+ Novo Motoboy". Eles passam a aparecer na lista de despacho da aba Pedidos e acumulam automaticamente suas taxas para pagamento em Financeiro -> Motoboys.',
    tourTip: 'Manter o WhatsApp correto facilita avisos rápidos de entrega.',
  },
  {
    id: 'customers',
    title: 'Clientes — Base & Histórico de Compras',
    route: '/admin/customers',
    navRoute: '/admin/customers',
    category: 'operacao',
    badge: 'CRM Automático',
    iconName: 'Users',
    summary:
      'Lista automática de todos os compradores com busca por nome ou telefone, total gasto e histórico de pedidos.',
    bullets: [
      'Busque rapidamente por nome ou número de WhatsApp para conferir compras anteriores.',
      'Veja frequência de compra e valor total acumulado por cliente.',
    ],
    tourTitle: 'Clientes — Busca por Nome ou Telefone',
    tourText:
      'Sempre que um pedido entra pelo site, o cliente é atualizado aqui automaticamente. Use a barra "Buscar por nome ou telefone..." para localizar compradores recorrentes.',
    tourTip: 'Útil para confirmar endereço habitual ou premiar clientes fiéis com cupons.',
  },
  {
    id: 'shipping',
    title: 'Entregas — Tabela Oficial de Bairros e Fretes',
    route: '/admin/shipping',
    navRoute: '/admin/shipping',
    category: 'operacao',
    badge: 'Taxas de Entrega',
    iconName: 'Truck',
    summary:
      'Cadastre bairros atendidos e taxas exatas usadas tanto no carrinho do site quanto pelo robô de WhatsApp.',
    bullets: [
      'Clique em "Nova Taxa de Entrega" ou "Editar" para cadastrar nome do bairro e valor do frete (R$).',
      'Desative ou exclua regiões temporariamente sem precisar alterar código do site.',
    ],
    tourTitle: 'Entregas — Bairros e Taxas de Frete',
    tourText:
      'Essa tabela é a fonte única de verdade dos fretes: o checkout do site soma exatamente o valor daqui e o robô consulta esses bairros quando o cliente pergunta quanto custa a entrega.',
    tourTip: 'Alterou a taxa de um bairro aqui? Vale no mesmo segundo para o site e para a IA.',
  },
  {
    id: 'acessos',
    title: 'Acessos — Contas Individuais da Equipe',
    route: '/admin/acessos',
    navRoute: '/admin/acessos',
    category: 'gestao',
    badge: 'Logins & Senhas',
    iconName: 'ShieldCheck',
    summary:
      'Crie, ative/desative, exclua ou redefina a senha de contas separadas para sócios, caixa e funcionários.',
    bullets: [
      'Botão "Novo Acesso": cadastre Nome, E-mail de Login e Senha (mínimo 6 caracteres) para cada colaborador.',
      'Botão "Alterar Senha": troque a senha de qualquer usuário na hora (com ícone de olho para conferir antes de salvar).',
      'Travas de segurança: você nunca consegue desativar/excluir seu próprio usuário atual nem remover o último admin ativo.',
    ],
    tourTitle: 'Acessos — Gestão de Logins sem Senha Compartilhada',
    tourText:
      'Aqui você cria logins separados para cada funcionário ("Novo Acesso"), troca senhas ("Alterar Senha") ou desativa acessos antigos sem ninguém saber a senha principal do dono.',
    tourTip: 'Na tela de login agora também há o botão de olho para conferir a senha ao entrar.',
  },
  {
    id: 'schedule',
    title: 'Configurações — Regras da Loja, PIX & Faixa do Topo',
    route: '/admin/schedule',
    navRoute: '/admin/schedule',
    category: 'gestao',
    badge: 'Expediente & Checkout',
    iconName: 'Settings',
    summary:
      'Controle o valor do pedido mínimo, horários e dias de abertura da loja, chave PIX do checkout e a faixa promocional no topo do site.',
    bullets: [
      'Defina o Pedido Mínimo (R$), Horário de Funcionamento e dias do Expediente Semanal (e abertura manual quando quiser).',
      'Preencha a Chave Pix da Loja exibida no checkout e a mensagem da faixa de aviso no topo do site.',
      'Sempre clique em "Salvar Configurações" no final da página para aplicar imediatamente na loja pública.',
    ],
    tourTitle: 'Configurações — Expediente, Pedido Mínimo e PIX',
    tourText:
      'Nesta página você define quando a loja está aberta (horários e dias da semana), o valor de pedido mínimo (R$), a Chave Pix da Loja exibida no checkout e a faixa de aviso do topo do site.',
    tourTip: 'Lembre de clicar em "Salvar Configurações" após qualquer ajuste.',
  },
  {
    id: 'barra_sistema',
    title: 'Barra Superior, Menu & Atalhos do Sistema',
    route: '/admin/guia',
    navRoute: '/admin/guia',
    category: 'gestao',
    badge: 'PWA, Cache & Status',
    iconName: 'Compass',
    summary:
      'Recursos globais presentes em todo o Painel Admin: status ao vivo do WhatsApp, recolher menu lateral, instalar app e atualizar sistema.',
    bullets: [
      'Pílula VAIPER / STIG no topo: bolinha verde indica WhatsApp conectado; vermelha desconectado; clique nela para ir direto ao QR Code.',
      'Menu lateral retrátil no PC: use o ícone ao lado de "Vaiper Admin" para ganhar espaço na tela ao ver tabelas grandes.',
      'Botão "Instalar App": instala o painel como aplicativo nativo no Android/PC (ou via Compartilhar no iPhone).',
      'Botão "Atualizar Sistema" no rodapé do menu: força limpeza de caches do aparelho caso precise recarregar tudo do zero.',
    ],
    tourTitle: 'Sistema — Barra Superior, Instalar App e Atualizar Sistema',
    tourText:
      'Por último, observe os atalhos globais de todas as telas: a pílula de status VAIPER/STIG no topo, o botão para recolher o menu lateral no PC, "Instalar App" e "Atualizar Sistema" no rodapé.',
    tourTip: 'Parabéns, você passou por TODAS as funções do Vaiper Admin! Este guia fica sempre disponível em Como Usar.',
  },
];

export const GUIDE_FAQ = [
  {
    q: 'Por que o robô envia o link do site em vez de fechar o pedido direto no WhatsApp?',
    a: 'Para proteger o controle do dono e evitar erro de estoque ou caixa: todo pedido nasce registrado pelo checkout do site, garantindo cálculo exato de frete/cupom e baixa no financeiro.',
  },
  {
    q: 'Como edito um produto, troco de categoria ou pauso só um sabor que acabou?',
    a: 'Vá em Catálogo, clique em Editar no produto desejado (para mudar Nome, Categoria, Preço ou colar Foto com CTRL+V) e role até Opções / Sabores para pausar apenas o sabor esgotado.',
  },
  {
    q: 'Posso pausar o Tour Guiado no passo 5 para mexer na tela e continuar depois?',
    a: 'Sim! Clique em "Testar Tela" dentro do Tour — ele recolhe para uma pílula no canto da tela enquanto você mexe na página. Quando quiser seguir, toque em "Retomar" ou use "Continuar" no topo.',
  },
  {
    q: 'Como dou acesso separado para um funcionário sem passar minha senha?',
    a: 'Vá em Acessos no menu lateral, clique em "Novo Acesso" e crie o e-mail e senha dele. Se precisar trocar a senha ou desativar depois, faça por lá mesmo em segundos.',
  },
];
