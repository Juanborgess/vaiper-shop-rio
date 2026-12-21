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
    title: 'Marketing & Promoções — Banners & Combos',
    route: '/admin/promos?tab=banners',
    navRoute: '/admin/promos',
    category: 'catalogo',
    badge: 'Carrossel & Kits Combo',
    iconName: 'Megaphone',
    summary:
      'Cadastre múltiplos banners rotativos no topo do site (Hero), edite a Seleção Especial e crie Combos Rápidos com vários produtos e desconto automático.',
    bullets: [
      'Aba "Banners & Destaques": clique em "+ Novo Banner", escolha Carrossel Principal do Topo ou Seleção Especial e cole a arte com CTRL+V.',
      'Aba "Combos Rápidos": selecione 2 ou mais produtos, defina o preço do kit com economia em % e publique direto no catálogo com opção de sabores.',
    ],
    tourTitle: 'Marketing — Banners do Topo e Combos Rápidos',
    tourText:
      'Em "Marketing & Promoções" você cria quantos banners quiser para o carrossel do topo (colando imagem com CTRL+V) e monta Combos Rápidos juntando 2+ itens com preço especial.',
    tourTip: 'Use a aba Combos Rápidos para subir o ticket médio sem alterar seus produtos individuais.',
  },
  {
    id: 'marketing_rules_cashback',
    title: 'Marketing — Regras, Frete Grátis & Cashback',
    route: '/admin/promos?tab=regras',
    navRoute: '/admin/promos?tab=regras',
    category: 'catalogo',
    badge: 'Promo Automática & Fidelidade',
    iconName: 'Sparkles',
    summary:
      'Ative barra de Frete Grátis acima de R$ X, crie regras progressivas/relâmpago e configure o Cashback que volta para o cliente.',
    bullets: [
      'Aba "Regras & Relâmpago": ative o Frete Grátis progressivo no carrinho e crie campanhas de Desconto Progressivo, Leve X Pague Y ou Oferta Relâmpago por hora/dia.',
      'Trava de margem automática: regras automáticas não somam desconto com cupom percentual (o servidor sempre aplica o maior benefício único).',
      'Aba "Cashback": ligue a % de volta com validade em dias — o saldo cai na carteira do cliente quando o pedido muda para ENTREGUE e estorna se for cancelado.',
    ],
    tourTitle: 'Marketing — Regras Automáticas, Frete Grátis e Cashback',
    tourText:
      'Aqui você liga a barra de Frete Grátis acima de R$ X, configura campanhas automáticas (Leve 3 Pague 2, Progressivo ou Relâmpago) e ativa o Cashback na aba ao lado com trava de margem.',
    tourTip: 'O crédito de Cashback só é liberado quando o pedido for entregue, evitando fraude.',
  },
  {
    id: 'marketing_crm',
    title: 'Marketing — CRM & Recuperação Manual',
    route: '/admin/promos?tab=crm',
    navRoute: '/admin/promos?tab=crm',
    category: 'atendimento',
    badge: 'Anti-Bloqueio WhatsApp',
    iconName: 'Users',
    summary:
      'Recupere carrinhos abandonados, clientes sumidos (30d/60d) e VIPs enviando mensagens prontas com 1 clique no seu WhatsApp — sem risco de banir o chip.',
    bullets: [
      'Filtre automaticamente por Carrinhos Abandonados, Sumidos 30+ dias, Sumidos 60+ dias, Clientes VIP ou 1ª Compra.',
      'Nos Carrinhos Abandonados, veja há quantos minutos e a hora exata em que o cliente digitou o WhatsApp, além de bairro/pagamento preenchidos (com alerta Push após 10 min sem finalizar).',
      'Escolha ou crie modelos prontos de mensagem com variáveis ({nome}, {itens}, {subtotal}, {cupom}).',
      'Clique em "Chamar no WhatsApp" para abrir a conversa já preenchida no seu aparelho, sem disparos automáticos em massa.',
    ],
    tourTitle: 'Marketing — CRM e Carrinhos Abandonados',
    tourText:
      'Na aba "CRM & Recuperação", veja quem abandonou o carrinho ou sumiu há 30/60 dias e clique em "Chamar no WhatsApp" para enviar o texto pronto manualmente, 100% seguro contra bloqueios.',
    tourTip: 'Depois de chamar um carrinho abandonado, o sistema já marca o contato como CHAMADO para ninguém abordar duas vezes.',
  },
  {
    id: 'google_reviews',
    title: 'Avaliações Google — Barra & Zona Sul + QR Codes',
    route: '/admin/promos?tab=reviews',
    navRoute: '/admin/promos?tab=reviews',
    category: 'atendimento',
    badge: 'SEO Local & Anti-Ban',
    iconName: 'Star',
    summary:
      'Peça avaliações 5 estrelas com roteamento automático por bairro (Leblon vs Barra da Tijuca), baixe QR Codes imprimíveis e use a trava quádrupla anti-ban.',
    bullets: [
      'Roteamento por bairro: na página Entregas cada bairro aponta para Zona Sul ou Barra da Tijuca automaticamente — tanto no /rastreio público quanto na fila do admin.',
      'Fila Pós-Entrega com 1 clique: veja pedidos concluídos nos últimos 7 dias e clique em "Pedir Avaliação no Zap" com mensagem pronta e link da unidade correta.',
      'QR Codes para embalagens: baixe os cartões PNG das duas unidades direto na aba para colar em sacolas, panfletos e balcão.',
      'Trava Quádrupla Anti-Ban: disparo automático vem desligado por padrão; mesmo ligado, nunca manda mensagem fria (exige conversa recente no WhatsApp), respeita 60 dias por número e horário 11h–23h.',
    ],
    tourTitle: 'Marketing — Avaliações Google (Zona Sul & Barra)',
    tourText:
      'Na 6ª aba de Marketing & Promoções ("Avaliações Google"), você baixa QR Codes prontos para sacolas e pede avaliação no Google com 1 clique apontando para a unidade certa do bairro do cliente — sem risco ao chip.',
    tourTip: 'Quem acompanha o pedido entregue em /rastreio também já vê o botão direto de 5 estrelas para a unidade do bairro.',
  },
  {
    id: 'coupons',
    title: 'Cupons — Códigos Avançados de Desconto',
    route: '/admin/coupons',
    navRoute: '/admin/coupons',
    category: 'catalogo',
    badge: '%, R$, Frete & 1ª Compra',
    iconName: 'Tag',
    summary:
      'Crie cupons em Porcentagem (%), Valor Fixo (R$) ou Frete Grátis com pedido mínimo, limite total de usos e trava de 1ª compra validados no servidor.',
    bullets: [
      'Escolha o tipo de benefício em "+ Criar Cupom": Porcentagem (%), Valor Fixo (R$) ou Frete Grátis.',
      'Defina Pedido Mínimo (R$), Limite Total de Usos, Validade e ligue "Somente 1ª Compra" para atrair clientes novos sem abuso.',
      'Acompanhe o contador de usos em tempo real e ative ou pause cupons com 1 clique.',
    ],
    tourTitle: 'Cupons — %, Valor Fixo, Frete Grátis e Trava de 1ª Compra',
    tourText:
      'Crie cupons de %, R$ fixo ou Frete Grátis com pedido mínimo, limite máximo de usos e opção "Somente 1ª Compra" validados no backend.',
    tourTip: 'Para recuperação no CRM, um cupom de Valor Fixo ou Frete Grátis com pedido mínimo costuma converter muito bem.',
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
      'Clique em "Nova Taxa de Entrega" ou "Editar" para cadastrar nome do bairro, valor do frete (R$) e Unidade Google (Zona Sul ou Barra da Tijuca).',
      'Desative ou exclua regiões temporariamente sem precisar alterar código do site.',
    ],
    tourTitle: 'Entregas — Bairros, Taxas e Unidade Google',
    tourText:
      'Essa tabela é a fonte única de verdade dos fretes e também define qual perfil do Google Business (Zona Sul ou Barra da Tijuca) cada bairro recebe no rastreio e nas avaliações.',
    tourTip: 'Alterou a taxa ou unidade de um bairro aqui? Vale no mesmo segundo para o site, rastreio e IA.',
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
    title: 'Configurações — Regras da Loja, PIX & Pixels',
    route: '/admin/schedule',
    navRoute: '/admin/schedule',
    category: 'gestao',
    badge: 'Expediente, Checkout & Ads',
    iconName: 'Settings',
    summary:
      'Controle pedido mínimo, horários e dias da loja, chave PIX, faixa promocional no topo e IDs do Meta Pixel / Google Analytics 4.',
    bullets: [
      'Defina Pedido Mínimo (R$), Horário de Funcionamento e Expediente Semanal (e abertura manual quando quiser).',
      'Preencha a Chave Pix da Loja, o Aviso Promocional no Topo e os IDs de Meta Pixel e Google Analytics 4 (GA4) para tráfego pago.',
      'Sempre clique em "Salvar Configurações" no final da página para aplicar imediatamente na loja pública.',
    ],
    tourTitle: 'Configurações — Expediente, PIX e Meta Pixel / GA4',
    tourText:
      'Nesta página você define horários da loja, pedido mínimo (R$), Chave Pix, faixa de aviso no topo e os IDs do Meta Pixel / Google Analytics para medir conversões dos anúncios.',
    tourTip: 'Lembre de clicar em "Salvar Configurações" após qualquer ajuste.',
  },
  {
    id: 'barra_sistema',
    title: 'Barra Superior, App PWA & Notificações Push',
    route: '/admin/guia',
    navRoute: '/admin/guia',
    category: 'gestao',
    badge: 'PWA Multi-OS & Push Real',
    iconName: 'Compass',
    summary:
      'Instale como App em Android, iPhone/iPad, Windows, macOS ou Linux e ative as Notificações Push para receber alertas de novos pedidos, comprovantes PIX, caixa e WhatsApp mesmo com a tela apagada.',
    bullets: [
      'Botão de Sino (Ativar Push / Push Ativo) no topo: ativa e testa notificações em segundo plano e deixa escolher quais alertas receber neste aparelho.',
      'Botão "Instalar App": abre o guia completo passo a passo para Android, iPhone/iPad (Safari -> Tela de Início), Windows, Mac e Linux.',
      'Pílula VAIPER / STIG no topo: mostra se os WhatsApps estão conectados e abre a aba do robô em 1 clique.',
      'Botão "Atualizar Sistema" no rodapé do menu: força limpeza de caches do aparelho caso precise recarregar tudo na hora.',
    ],
    tourTitle: 'Sistema — App PWA Multi-OS, Notificações Push e Atalhos',
    tourText:
      'Por último, observe o Sino de Notificações Push no topo (para receber alertas de pedidos, PIX, caixa e WhatsApp mesmo com o app fechado), o botão "Instalar App" com guia para Android, iPhone, Windows, Mac e Linux, e o status VAIPER/STIG.',
    tourTip: 'Parabéns, você passou por TODAS as funções do Vaiper Admin! Este guia e as instruções por dispositivo ficam sempre aqui em Como Usar.',
  },
];

export const GUIDE_CATEGORIES = [
  { id: 'all', label: `Tudo (${GUIDE_MODULES.length})` },
  { id: 'operacao', label: 'Dia a dia' },
  { id: 'catalogo', label: 'Catálogo & Produtos' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'atendimento', label: 'WhatsApp & IA' },
  { id: 'gestao', label: 'Equipe & Loja' },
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
  {
    q: 'O Cashback acumula com cupons e promoções automáticas sem dar prejuízo?',
    a: 'Sim, com proteção: regras automáticas e cupons de %/R$ não acumulam entre si (vale sempre o maior desconto único), enquanto o saldo de Cashback só nasce de pedidos realmente entregues.',
  },
  {
    q: 'Como faço para as notificações tocarem no iPhone / Android / PC mesmo com o app fechado?',
    a: 'Primeiro instale o Vaiper Admin como App seguindo a aba do seu sistema abaixo (no iPhone é obrigatório usar o Safari -> Compartilhar -> Adicionar à Tela de Início). Depois abra pelo ícone instalado, clique no Sino no topo e toque em "Ativar Notificações neste Aparelho" e em "Testar Agora".',
  },
  {
    q: 'Por que a loja dos clientes abre no Modo Claro enquanto o Painel Admin fica escuro?',
    a: 'Para facilitar a leitura no celular sob luz do dia, a loja pública abre no Modo Claro com grade de 2 produtos por linha, menu rápido de categorias e botão Sol/Lua no topo para o cliente alternar para Escuro se preferir — já o Vaiper Admin permanece sempre no Modo Escuro padrão.',
  },
];
