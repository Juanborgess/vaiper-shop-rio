-- Habilita a extensão UUID caso não esteja ativa
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==========================================
-- 1. CRIAÇÃO DAS TABELAS
-- ==========================================

-- Tabela: produtos
CREATE TABLE public.produtos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR NOT NULL,
    descricao TEXT,
    valor NUMERIC(10,2) NOT NULL,
    valor_promocional NUMERIC(10,2),
    categoria VARCHAR NOT NULL,
    badge VARCHAR,
    imagem_url TEXT NOT NULL,
    puffs INT,
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Tabela: cupons
CREATE TABLE public.cupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo VARCHAR UNIQUE NOT NULL,
    porcentagem_desconto INT NOT NULL CHECK (porcentagem_desconto >= 1 AND porcentagem_desconto <= 100),
    ativo BOOLEAN DEFAULT true,
    validade TIMESTAMPTZ
);

-- Tabela: motoboys
CREATE TABLE public.motoboys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR NOT NULL,
    telefone VARCHAR NOT NULL,
    ativo BOOLEAN DEFAULT true
);

-- Tabela: pedidos
CREATE TABLE public.pedidos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo_pedido SERIAL UNIQUE,
    cliente_nome VARCHAR NOT NULL,
    cliente_telefone VARCHAR NOT NULL,
    bairro VARCHAR NOT NULL,
    endereco_completo TEXT NOT NULL,
    metodo_pagamento VARCHAR CHECK (metodo_pagamento IN ('PIX', 'DEBITO', 'CREDITO')),
    subtotal NUMERIC(10,2),
    taxa_entrega NUMERIC(10,2),
    total NUMERIC(10,2),
    cupom_aplicado VARCHAR,
    status VARCHAR DEFAULT 'RECEBIDO' CHECK (status IN ('RECEBIDO', 'PREPARANDO', 'SAIU_ENTREGA', 'ENTREGUE', 'CANCELADO')),
    motoboy_id UUID REFERENCES public.motoboys(id),
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Tabela: itens_pedido
CREATE TABLE public.itens_pedido (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pedido_id UUID NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
    produto_id UUID NOT NULL REFERENCES public.produtos(id),
    quantidade INT NOT NULL,
    preco_unitario NUMERIC(10,2) NOT NULL
);

-- Tabela: configuracoes_loja
CREATE TABLE public.configuracoes_loja (
    id INT PRIMARY KEY DEFAULT 1,
    banner_primeira_compra_ativo BOOLEAN DEFAULT true,
    texto_banner VARCHAR DEFAULT 'Ganhe 10% OFF na sua primeira compra!',
    chave_pix VARCHAR DEFAULT '21967085812'
);

-- ==========================================
-- 2. POLÍTICAS DE SEGURANÇA (RLS)
-- ==========================================

-- Habilita o RLS em todas as tabelas
ALTER TABLE public.produtos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.motoboys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pedidos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itens_pedido ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracoes_loja ENABLE ROW LEVEL SECURITY;

-- Produtos
-- Público pode apenas LER produtos ATIVOS
CREATE POLICY "Produtos visíveis ao público se ativos" ON public.produtos 
FOR SELECT USING (ativo = true);

-- Admin (authenticated) tem acesso total a Produtos
CREATE POLICY "Admin tem acesso total aos produtos" ON public.produtos 
FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Cupons
-- Público pode apenas LER cupons ATIVOS para validação no checkout
CREATE POLICY "Cupons visíveis ao público se ativos" ON public.cupons 
FOR SELECT USING (ativo = true);

-- Admin (authenticated) tem acesso total a Cupons
CREATE POLICY "Admin tem acesso total aos cupons" ON public.cupons 
FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Outras tabelas restritas (Pedidos, Itens, Motoboys, Config)
-- Totalmente bloqueadas para acesso público direto (O backend fará o bypass via service_role)
-- Admin (authenticated) tem acesso total pelo painel
CREATE POLICY "Acesso total apenas para admin (Motoboys)" ON public.motoboys FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Acesso total apenas para admin (Pedidos)" ON public.pedidos FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Acesso total apenas para admin (Itens Pedido)" ON public.itens_pedido FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Acesso total apenas para admin (Configurações)" ON public.configuracoes_loja FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ==========================================
-- 3. INSERÇÃO DE DADOS DEFAULT
-- ==========================================

-- Insere as configurações padrão caso a tabela esteja vazia
INSERT INTO public.configuracoes_loja (id) VALUES (1) ON CONFLICT DO NOTHING;
