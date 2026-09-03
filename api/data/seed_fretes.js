require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

const seedFretes = async () => {
  try {
    const filePath = path.join(__dirname, '../taxasFrete.json');
    const fretesRaw = fs.readFileSync(filePath, 'utf-8');
    const fretes = JSON.parse(fretesRaw);

    console.log(`Lendo ${fretes.length} taxas do arquivo...`);

    const { data, error } = await supabase
      .from('taxas_frete')
      .insert(fretes);

    if (error) {
      console.error('Erro ao inserir taxas:', error.message);
      return;
    }

    console.log('✅ Taxas de frete inseridas com sucesso no banco de dados!');

  } catch (err) {
    console.error('Erro no script:', err.message);
  }
};

seedFretes();
