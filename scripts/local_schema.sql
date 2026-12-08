CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS public.categorias (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR NOT NULL,
    ordem INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.produtos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR NOT NULL,
    descricao TEXT,
    valor NUMERIC(10,2) NOT NULL,
    valor_promocional NUMERIC(10,2),
    categoria VARCHAR NOT NULL,
    categoria_id UUID REFERENCES public.categorias(id) ON DELETE SET NULL,
    badge VARCHAR,
    imagem_url TEXT NOT NULL DEFAULT '',
    puffs INT,
    ordem INT DEFAULT 0,
    especificacoes JSONB DEFAULT '{}'::jsonb,
    variacoes JSONB DEFAULT '[]'::jsonb,
    ativo BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo VARCHAR UNIQUE NOT NULL,
    porcentagem_desconto INT NOT NULL CHECK (porcentagem_desconto >= 1 AND porcentagem_desconto <= 100),
    ativo BOOLEAN DEFAULT true,
    validade TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.motoboys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR NOT NULL,
    telefone VARCHAR NOT NULL,
    ativo BOOLEAN DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.taxas_frete (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bairro VARCHAR UNIQUE NOT NULL,
    valor NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.promocoes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    titulo VARCHAR,
    descricao TEXT,
    link_destino VARCHAR,
    secao VARCHAR,
    imagem_url TEXT,
    produtos_ids JSONB DEFAULT '[]'::jsonb,
    ativo BOOLEAN DEFAULT true,
    card_tipo VARCHAR DEFAULT 'custom',
    card_produto_id UUID REFERENCES public.produtos(id) ON DELETE SET NULL,
    card_titulo VARCHAR,
    card_subtitulo VARCHAR,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.configuracoes_loja (
    id INT PRIMARY KEY DEFAULT 1,
    banner_primeira_compra_ativo BOOLEAN DEFAULT true,
    texto_banner VARCHAR DEFAULT 'Ganhe 10% OFF na sua primeira compra!',
    chave_pix VARCHAR DEFAULT '21967085812',
    horario_abertura TIME DEFAULT '11:00:00',
    horario_fechamento TIME DEFAULT '23:00:00',
    dias_funcionamento JSONB DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
    pedido_minimo NUMERIC(10,2) DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.pedidos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    codigo_pedido SERIAL UNIQUE,
    cliente_nome VARCHAR NOT NULL,
    cliente_telefone VARCHAR NOT NULL,
    bairro VARCHAR NOT NULL,
    endereco_completo TEXT NOT NULL,
    metodo_pagamento VARCHAR CHECK (metodo_pagamento IN ('PIX', 'DEBITO', 'CREDITO', 'DINHEIRO')),
    subtotal NUMERIC(10,2),
    taxa_entrega NUMERIC(10,2),
    total NUMERIC(10,2),
    cupom_aplicado VARCHAR,
    is_agendado BOOLEAN DEFAULT false,
    status VARCHAR DEFAULT 'RECEBIDO' CHECK (status IN ('RECEBIDO', 'PREPARANDO', 'SAIU_ENTREGA', 'ENTREGUE', 'CANCELADO')),
    motoboy_id UUID REFERENCES public.motoboys(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.itens_pedido (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pedido_id UUID NOT NULL REFERENCES public.pedidos(id) ON DELETE CASCADE,
    produto_id UUID NOT NULL REFERENCES public.produtos(id),
    quantidade INT NOT NULL,
    preco_unitario NUMERIC(10,2) NOT NULL,
    variacoes JSONB DEFAULT '[]'::jsonb,
    observacao TEXT
);

CREATE OR REPLACE VIEW public.clientes_view AS
SELECT
    cliente_telefone AS telefone,
    MAX(cliente_nome) AS nome,
    COUNT(*)::INT AS total_pedidos,
    COALESCE(SUM(total), 0)::NUMERIC(10,2) AS total_gasto,
    MAX(created_at) AS ultimo_pedido
FROM public.pedidos
WHERE status <> 'CANCELADO'
GROUP BY cliente_telefone;
