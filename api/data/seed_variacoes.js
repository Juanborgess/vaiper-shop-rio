require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function runSeed() {
  console.log('Iniciando migração de variações...');

  const txtPath = path.join(__dirname, '..', 'opcoes-produtos.txt');
  const txtContent = fs.readFileSync(txtPath, 'utf8');

  // Parse TXT
  const lines = txtContent.split('\n').map(l => l.trim()).filter(l => l !== '');
  
  const updates = [];
  let currentProduct = null;
  let currentGroup = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.startsWith('#')) continue;

    if (line.startsWith('Produto:')) {
      if (currentProduct && currentGroup) {
        currentProduct.variacoes.push(currentGroup);
        updates.push(currentProduct);
      } else if (currentProduct && !currentGroup) {
        updates.push(currentProduct);
      }
      
      const nome = line.replace('Produto:', '').trim();
      currentProduct = { nome, variacoes: [] };
      currentGroup = null;
      continue;
    }

    if (line.startsWith('Grupo:')) {
      if (currentGroup) {
        currentProduct.variacoes.push(currentGroup);
      }
      const titulo = line.replace('Grupo:', '').trim();
      currentGroup = {
        id: 'grupo_' + Date.now() + Math.random().toString(36).substr(2, 5),
        titulo,
        opcoes: []
      };
      continue;
    }

    if (line.startsWith('Regra:')) {
      const regra = line.replace('Regra:', '').trim();
      // Ex: Escolha 1 Opção (Obrigatório)
      // Ex: Escolha até 3 Opções (Obrigatório)
      
      const isObrigatorio = regra.toLowerCase().includes('obrigatório') || regra.toLowerCase().includes('obrigatorio');
      
      // Parse min and max
      let max = 1;
      let min = isObrigatorio ? 1 : 0;

      const matchAte = regra.match(/até (\d+)/i);
      const matchNumero = regra.match(/(\d+)/);

      if (matchAte) {
        max = parseInt(matchAte[1], 10);
        min = isObrigatorio ? max : 0; // If combo of 3, min is 3.
      } else if (matchNumero) {
        max = parseInt(matchNumero[1], 10);
        min = isObrigatorio ? max : 0;
      }

      currentGroup.obrigatorio = isObrigatorio;
      currentGroup.min = min;
      currentGroup.max = max;
      continue;
    }

    if (line.startsWith('Opções:')) {
      continue;
    }

    if (line.startsWith('-')) {
      // Ex: - PEACH ICE 🍑 (+R$ 0,00)
      // Ex: - ALUMINIO PARA NARGUILE 50 FOLHAS (+R$ 35,99)
      const regex = /-\s*(.+?)\s*\(\+R\$\s*([\d,.]+)\)/;
      const match = line.match(regex);
      if (match) {
        let nome = match[1].trim();
        let valorStr = match[2].replace('.', '').replace(',', '.'); // Handle 35,99 -> 35.99
        let adicional = parseFloat(valorStr) || 0;

        currentGroup.opcoes.push({
          id: 'op_' + Date.now() + Math.random().toString(36).substr(2, 5),
          nome,
          adicional,
          ativo: true
        });
      } else {
        // Fallback if no (+R$ ...) found
        let nome = line.replace('-', '').trim();
        currentGroup.opcoes.push({
          id: 'op_' + Date.now() + Math.random().toString(36).substr(2, 5),
          nome,
          adicional: 0,
          ativo: true
        });
      }
    }
  }

  // Push last product
  if (currentProduct && currentGroup) {
    currentProduct.variacoes.push(currentGroup);
    updates.push(currentProduct);
  }

  console.log(`Foram encontrados ${updates.length} produtos para processar no arquivo TXT.`);

  // Update in DB
  let updatedCount = 0;
  let notFoundCount = 0;

  for (const p of updates) {
    // Check if product exists
    const { data: existing, error: errFetch } = await supabase
      .from('produtos')
      .select('id, nome, variacoes')
      .ilike('nome', p.nome) // Use ilike for case insensitive matching
      .limit(1);

    if (errFetch) {
      console.error(`Erro ao buscar produto ${p.nome}:`, errFetch.message);
      continue;
    }

    if (existing && existing.length > 0) {
      const { error: errUpdate } = await supabase
        .from('produtos')
        .update({ variacoes: p.variacoes })
        .eq('id', existing[0].id);

      if (errUpdate) {
        console.error(`Erro ao atualizar produto ${p.nome}:`, errUpdate.message);
      } else {
        console.log(`✅ Atualizado: ${p.nome}`);
        updatedCount++;
      }
    } else {
      console.log(`⚠️ Não encontrado no banco: ${p.nome}`);
      notFoundCount++;
    }
  }

  console.log('--- Resumo ---');
  console.log(`Sucesso: ${updatedCount}`);
  console.log(`Não encontrados no DB: ${notFoundCount}`);
}

runSeed().catch(console.error);
