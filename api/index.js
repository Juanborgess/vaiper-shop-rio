const express = require('express');
const cors = require('cors');
const multer = require('multer');
const supabase = require('./config/supabase');
const authMiddleware = require('./middlewares/auth');

const app = express();
app.use(cors());
app.use(express.json());

// Setup multer for memory storage (file uploads)
const upload = multer({ storage: multer.memoryStorage() });

// ==========================================
// --- PUBLIC ROUTES ---
// ==========================================

// 1. Health Check (Keep-Alive)
app.get('/api/health', (req, res) => {
  res.json({ status: 'online', timestamp: Date.now() });
});

// 2. Get Products (Catálogo Público)
app.get('/api/products', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('produtos')
      .select('*')
      .eq('ativo', true)
      .order('ordem', { ascending: true })
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2.5 Get Categories
app.get('/api/categories', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('categorias')
      .select('*')
      .order('ordem', { ascending: true });

    if (error) throw error;
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. Validate Coupon
app.get('/api/coupons/validate', async (req, res) => {
  const { code } = req.query;
  if (!code) return res.status(400).json({ error: 'Código não fornecido' });

  try {
    const { data, error } = await supabase
      .from('cupons')
      .select('*')
      .eq('codigo', code.toUpperCase())
      .eq('ativo', true)
      .single();

    if (error || !data) {
      return res.status(404).json({ error: 'Cupom inválido ou expirado' });
    }

    if (data.validade && new Date(data.validade) < new Date()) {
      return res.status(400).json({ error: 'Cupom expirado' });
    }

    res.json({ porcentagem_desconto: data.porcentagem_desconto });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Create Order
app.post('/api/orders', async (req, res) => {
  const { 
    cliente_nome, cliente_telefone, bairro, endereco_completo, 
    metodo_pagamento, subtotal, taxa_entrega, total, cupom_aplicado, itens,
    is_agendado
  } = req.body;

  try {
    // Insere o pedido
    const { data: pedido, error: pedidoError } = await supabase
      .from('pedidos')
      .insert([{
        cliente_nome, cliente_telefone, bairro, endereco_completo, 
        metodo_pagamento, subtotal, taxa_entrega, total, cupom_aplicado,
        is_agendado: is_agendado || false,
        status: 'RECEBIDO'
      }])
      .select()
      .single();

    if (pedidoError) throw pedidoError;

    // Insere os itens
    if (itens && itens.length > 0) {
      const itensData = itens.map(item => ({
        pedido_id: pedido.id,
        produto_id: item.produto_id,
        quantidade: item.quantidade,
        preco_unitario: item.preco_unitario,
        variacoes: item.variacoes,
        observacao: item.observacao
      }));

      const { error: itensError } = await supabase
        .from('itens_pedido')
        .insert(itensData);

      if (itensError) throw itensError;
    }

    res.status(201).json({ codigo_pedido: pedido.codigo_pedido, id: pedido.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4.5 Track Order (Public)
app.get('/api/track/:codigo', async (req, res) => {
  try {
    const { codigo } = req.params;
    const isNumeric = /^\d+$/.test(codigo.trim());
    const queryValue = isNumeric ? parseInt(codigo.trim(), 10) : codigo.trim().toUpperCase();

    const { data, error } = await supabase
      .from('pedidos')
      .select('*, motoboys(nome, telefone)')
      .eq('codigo_pedido', queryValue)
      .single();

    if (error || !data) {
      return res.status(404).json({ error: 'Pedido não encontrado' });
    }
    
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// --- PROTECTED ROUTES (ADMIN) ---
// ==========================================

// 5. Create Product with Image Upload
app.post('/api/products', authMiddleware, upload.single('imagem'), async (req, res) => {
  try {
    const file = req.file;
    const body = req.body;

    let imagem_url = '';

    if (file) {
      const fileName = `${Date.now()}_${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '')}`;
      const { data, error: uploadError } = await supabase.storage
        .from('produtos')
        .upload(fileName, file.buffer, {
          contentType: file.mimetype,
          upsert: false
        });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('produtos')
        .getPublicUrl(fileName);
        
      imagem_url = urlData.publicUrl;
    }

    const { data: produto, error: insertError } = await supabase
      .from('produtos')
      .insert([{
        nome: body.nome,
        descricao: body.descricao,
        valor: parseFloat(body.valor),
        valor_promocional: body.valor_promocional ? parseFloat(body.valor_promocional) : null,
        categoria: body.categoria,
        badge: body.badge,
        puffs: body.puffs ? parseInt(body.puffs) : null,
        imagem_url: imagem_url
      }])
      .select()
      .single();

    if (insertError) throw insertError;
    res.status(201).json(produto);

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6. Edit Product
app.put('/api/products/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  try {
    const { data, error } = await supabase
      .from('produtos')
      .update({
        nome: body.nome,
        descricao: body.descricao,
        valor: body.valor ? parseFloat(body.valor) : undefined,
        valor_promocional: body.valor_promocional !== undefined ? (body.valor_promocional ? parseFloat(body.valor_promocional) : null) : undefined,
        categoria: body.categoria,
        badge: body.badge,
        puffs: body.puffs ? parseInt(body.puffs) : undefined,
        ativo: body.ativo
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 7. Soft Delete Product
app.delete('/api/products/:id', authMiddleware, async (req, res) => {
  const { id } = req.params;
  try {
    const { data, error } = await supabase
      .from('produtos')
      .update({ ativo: false })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 8. Get Orders (Listagem)
app.get('/api/orders', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('pedidos')
      .select(`
        *,
        motoboys ( nome, telefone )
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 9. Dispatch Order (Vincular Motoboy)
app.patch('/api/orders/:id/dispatch', authMiddleware, async (req, res) => {
  const { id } = req.params;
  const { motoboy_id } = req.body;

  try {
    const { data, error } = await supabase
      .from('pedidos')
      .update({
        motoboy_id,
        status: 'SAIU_ENTREGA'
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 10. Financial Reports
app.get('/api/reports/financial', authMiddleware, async (req, res) => {
  const { period } = req.query; // 'day' ou 'week'
  
  let dateFilter = new Date();
  if (period === 'week') {
    dateFilter.setDate(dateFilter.getDate() - 7);
  } else {
    dateFilter.setHours(0, 0, 0, 0);
  }

  try {
    const { data, error } = await supabase
      .from('pedidos')
      .select('metodo_pagamento, total, status')
      .gte('created_at', dateFilter.toISOString())
      .in('status', ['PREPARANDO', 'SAIU_ENTREGA', 'ENTREGUE']);

    if (error) throw error;

    let faturamento = 0;
    let totalPix = 0;
    let totalDebito = 0;
    let totalCredito = 0;

    data.forEach(pedido => {
      const valor = parseFloat(pedido.total || 0);
      faturamento += valor;
      
      if (pedido.metodo_pagamento === 'PIX') totalPix += valor;
      else if (pedido.metodo_pagamento === 'DEBITO') totalDebito += valor;
      else if (pedido.metodo_pagamento === 'CREDITO') totalCredito += valor;
    });

    res.json({
      faturamento_total: faturamento.toFixed(2),
      quantidade_pedidos: data.length,
      quebra: {
        total_pix: totalPix.toFixed(2),
        total_debito: totalDebito.toFixed(2),
        total_credito: totalCredito.toFixed(2)
      }
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});



  // 11. Endpoints para Gerenciamento de Fretes (taxas_frete)
  app.get('/api/fretes', async (req, res) => {
    try {
      const { data, error } = await supabase
        .from('taxas_frete')
        .select('*')
        .order('bairro', { ascending: true });
      if (error) throw error;
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/fretes', authMiddleware, async (req, res) => {
    const { bairro, valor } = req.body;
    try {
      const { data, error } = await supabase
        .from('taxas_frete')
        .insert([{ bairro, valor }])
        .select()
        .single();
      if (error) throw error;
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.put('/api/fretes/:id', authMiddleware, async (req, res) => {
    const { id } = req.params;
    const { bairro, valor } = req.body;
    try {
      const { data, error } = await supabase
        .from('taxas_frete')
        .update({ bairro, valor })
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      res.json(data);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.delete('/api/fretes/:id', authMiddleware, async (req, res) => {
    const { id } = req.params;
    try {
      const { error } = await supabase
        .from('taxas_frete')
        .delete()
        .eq('id', id);
      if (error) throw error;
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

// 12. CRM: Obter lista de clientes da View
app.get('/api/customers', authMiddleware, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('clientes_view')
      .select('*')
      .order('ultimo_pedido', { ascending: false });

    if (error) throw error;
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 13. Configurações da Loja (Público)
app.get('/api/config', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('configuracoes_loja')
      .select('*')
      .limit(1)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    res.json(data || {});
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 14. Atualizar Configurações (Protegido)
app.put('/api/config', authMiddleware, async (req, res) => {
  const { 
    horario_abertura, 
    horario_fechamento, 
    dias_funcionamento,
    pedido_minimo,
    chave_pix,
    texto_banner,
    banner_primeira_compra_ativo
  } = req.body;

  try {
    const { data: current } = await supabase.from('configuracoes_loja').select('id').limit(1).single();
    
    const updateData = {};
    if (horario_abertura !== undefined) updateData.horario_abertura = horario_abertura;
    if (horario_fechamento !== undefined) updateData.horario_fechamento = horario_fechamento;
    if (dias_funcionamento !== undefined) updateData.dias_funcionamento = dias_funcionamento;
    if (pedido_minimo !== undefined) updateData.pedido_minimo = Math.max(0, parseFloat(pedido_minimo) || 0);
    if (chave_pix !== undefined) updateData.chave_pix = chave_pix;
    if (texto_banner !== undefined) updateData.texto_banner = texto_banner;
    if (banner_primeira_compra_ativo !== undefined) updateData.banner_primeira_compra_ativo = banner_primeira_compra_ativo;

    let result;
    if (current) {
      result = await supabase
        .from('configuracoes_loja')
        .update(updateData)
        .eq('id', current.id)
        .select()
        .single();
    } else {
      result = await supabase
        .from('configuracoes_loja')
        .insert([updateData])
        .select()
        .single();
    }
    
    if (result.error) throw result.error;
    res.json(result.data);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// Exporta o App Express empacotado para a Vercel Serverless Functions
module.exports = app;

  // Suporte para rodar localmente (npm start ou node index.js)
if (process.env.NODE_ENV !== 'production') {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`🚀 API rodando localmente na porta ${PORT}`));
}
