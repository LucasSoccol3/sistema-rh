const express = require('express');
const router = express.Router();
const db = require('../config/database');

// --- FERRAMENTAS MÁGICAS PARA O LOTE E CLONAGEM ---
// Estas duas linhas ensinam o banco de dados a "esperar" (Promise) até que um registo 
// seja salvo antes de passar para o próximo. Sem isto, o sistema tentava salvar 270 
// pessoas ao mesmo tempo e "engasgava".
const runQuery = (query, params) => new Promise((resolve, reject) => db.run(query, params, function(err) { if (err) reject(err); else resolve(this); }));
const allQuery = (query, params) => new Promise((resolve, reject) => db.all(query, params, (err, rows) => err ? reject(err) : resolve(rows)));

// ==========================================
// NOVAS ROTAS DE AUTOMAÇÃO (LOTE E CLONE)
// ==========================================

// ROTA A: CLONAR MÊS ANTERIOR
router.post('/clonar', async (req, res) => {
    // Recebemos o mês passado (origem) e o mês atual (destino)
    const { mes_origem, mes_destino, registrado_por } = req.body;
    
    try {
        // PASSO 1: Vai ao banco buscar todos os benefícios do mês passado, MAS...
        // O "JOIN" liga a tabela de benefícios à de funcionários para verificar 
        // a nossa regra de segurança: f.status = 'Ativo'. 
        // Se alguém foi inativado ontem, os benefícios dele não serão clonados hoje!
        const beneficiosOrigem = await allQuery(`
            SELECT b.*
            FROM lancamentos_beneficios b
            JOIN funcionarios f ON b.funcionario_id = f.id
            WHERE b.mes_referencia = ? AND f.status = 'Ativo'
        `, [mes_origem]);

        if (beneficiosOrigem.length === 0) {
            return res.status(400).json({ erro: "Nenhum benefício encontrado no mês de origem para funcionários ativos." });
        }

        let clonados = 0;
        // PASSO 2: Pega nessa lista limpa e começa a duplicá-la para o mês novo
        for (const ben of beneficiosOrigem) {
            await runQuery(`
                INSERT INTO lancamentos_beneficios 
                (funcionario_id, tipo_beneficio, mes_referencia, valor_total, dias_uteis, registrado_por) 
                VALUES (?, ?, ?, ?, ?, ?)
            `, [ben.funcionario_id, ben.tipo_beneficio, mes_destino, ben.valor_total, ben.dias_uteis, registrado_por]);
            clonados++;
        }

        // PASSO 3: Avisa a tela que deu tudo certo!
        res.json({ mensagem: `Magia feita! ${clonados} benefícios foram copiados para ${mes_destino}.` });
    } catch (error) {
        res.status(500).json({ erro: error.message });
    }
});

// ROTA B: LANÇAMENTO EM LOTE (VÁRIAS PESSOAS DE UMA VEZ)
router.post('/lote', async (req, res) => {
    // Agora recebemos também os "dias_uteis" da tela
    const { funcionarios_ids, tipo_beneficio, valor_total, dias_uteis, mes_referencia, registrado_por } = req.body;
    
    try {
        if (!funcionarios_ids || funcionarios_ids.length === 0) {
            return res.status(400).json({ erro: "Nenhum funcionário selecionado." });
        }

        let valorTotalStr = valor_total ? valor_total.toString().replace(',', '.') : '0';
        const valorNumerico = parseFloat(valorTotalStr) || 0;
        const diasUteisNum = parseInt(dias_uteis) || 0;

        let inseridos = 0;
        for (const func_id of funcionarios_ids) {
            let valorFinal = valorNumerico;

            // MÁGICA DO VT: Se for Vale Transporte, ignoramos o "valor_total" da tela e fazemos a matemática
            if (tipo_beneficio === 'Vale Transporte') {
                // 1. Vai ao banco buscar a tarifa que está guardada no perfil deste funcionário específico
                const func = await allQuery(`SELECT valor_vt_diario FROM funcionarios WHERE id = ?`, [func_id]);
                const tarifa = (func[0] && func[0].valor_vt_diario) ? parseFloat(func[0].valor_vt_diario) : 0;
                
                // 2. Multiplica a tarifa pelos dias úteis
                valorFinal = tarifa * diasUteisNum;

                // 3. Salva no banco incluindo o número de dias úteis no recibo
                await runQuery(`
                    INSERT INTO lancamentos_beneficios 
                    (funcionario_id, tipo_beneficio, mes_referencia, valor_total, dias_uteis, registrado_por) 
                    VALUES (?, ?, ?, ?, ?, ?)
                `, [func_id, tipo_beneficio, mes_referencia, valorFinal, diasUteisNum, registrado_por]);
                
            } else {
                // Se for outro benefício (Goodcard, etc), salva normalmente com o valor digitado
                await runQuery(`
                    INSERT INTO lancamentos_beneficios 
                    (funcionario_id, tipo_beneficio, mes_referencia, valor_total, registrado_por) 
                    VALUES (?, ?, ?, ?, ?)
                `, [func_id, tipo_beneficio, mes_referencia, valorFinal, registrado_por]);
            }
            inseridos++;
        }

        res.json({ mensagem: `Sucesso! Lançado em lote para ${inseridos} funcionários.` });
    } catch (error) {
        res.status(500).json({ erro: error.message });
    }
});


// ==========================================
// ROTAS ANTIGAS (MANTIDAS INTACTAS)
// ==========================================

// Resumo de Benefícios (Mantido)
router.get('/resumo', (req, res) => {
    const { mes_referencia } = req.query;
    const query = `
        SELECT f.id, f.nome, f.setor, COALESCE(SUM(b.valor_total), 0) as custo_total_beneficios
        FROM funcionarios f
        LEFT JOIN lancamentos_beneficios b ON f.id = b.funcionario_id AND b.mes_referencia = ?
        WHERE f.status = 'Ativo'
        GROUP BY f.id
        ORDER BY f.nome ASC
    `;
    db.all(query, [mes_referencia], (err, rows) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json(rows);
    });
});

// Listar lançamentos de um mês (Mantido)
router.get('/', (req, res) => {
    const { mes_referencia } = req.query;
    let query = `
        SELECT b.*, f.nome as funcionario_nome, f.setor 
        FROM lancamentos_beneficios b
        JOIN funcionarios f ON b.funcionario_id = f.id
    `;
    let params = [];
    if (mes_referencia) {
        query += ` WHERE b.mes_referencia = ?`;
        params.push(mes_referencia);
    }
    query += ` ORDER BY b.data_lancamento DESC`;
    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json(rows);
    });
});

// Registrar um único benefício (Mantido e com Log Seguro)
router.post('/', (req, res) => {
    const { funcionario_id, tipo_beneficio, mes_referencia, dias_uteis, valor_vt_diario, registrado_por } = req.body;
    let valor_total_calculado = 0;
    
    if (tipo_beneficio === 'Vale Transporte') {
        const dias = parseInt(dias_uteis) || 0;
        let tarifaStr = valor_vt_diario ? valor_vt_diario.toString().replace(',', '.') : '0';
        const tarifa = parseFloat(tarifaStr) || 0;
        valor_total_calculado = dias * tarifa;
        db.run(`UPDATE funcionarios SET valor_vt_diario = ? WHERE id = ?`, [tarifa, funcionario_id]);
    } else {
        let valorTotalStr = req.body.valor_total ? req.body.valor_total.toString().replace(',', '.') : '0';
        valor_total_calculado = parseFloat(valorTotalStr) || 0;
    }
    
    const query = `INSERT INTO lancamentos_beneficios (funcionario_id, tipo_beneficio, mes_referencia, valor_total, dias_uteis, registrado_por) VALUES (?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [funcionario_id, tipo_beneficio, mes_referencia, valor_total_calculado, dias_uteis, registrado_por], function(err) {
        if (err) return res.status(500).json({ erro: err.message });
        
        // DEVOLVEMOS O LOG AQUI (Agora protegido contra Injeção de SQL!)
        const detalheSeguro = `Lançou ${tipo_beneficio} (R$ ${valor_total_calculado}) para ID Func: ${funcionario_id}`;
        db.run(`INSERT INTO logs (usuario, acao, detalhe) VALUES (?, ?, ?)`, [registrado_por || 'Sistema', 'Lançamento Benefício', detalheSeguro]);
        
        res.json({ id: this.lastID, mensagem: "Lançamento registrado com sucesso!" });
    });
});

// Eliminar um lançamento (Mantido)
router.delete('/:id', (req, res) => {
    const { id } = req.params;
    db.run(`DELETE FROM lancamentos_beneficios WHERE id = ?`, [id], function(err) {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ mensagem: "Lançamento removido com sucesso!" });
    });
});

// Editar um lançamento (Mantido)
router.put('/:id', (req, res) => {
    const { id } = req.params;
    const { funcionario_id, tipo_beneficio, valor_total, valor_vt_diario, dias_uteis, mes_referencia } = req.body;
    const query = `UPDATE lancamentos_beneficios SET funcionario_id = ?, tipo_beneficio = ?, valor_total = ?, dias_uteis = ?, mes_referencia = ? WHERE id = ?`;
    db.run(query, [funcionario_id, tipo_beneficio, valor_total, dias_uteis, mes_referencia, id], function(err) {
        if (err) return res.status(500).json({ error: 'Erro ao atualizar o benefício.' });
        res.json({ success: true, message: 'Benefício atualizado com sucesso!' });
    });
});

module.exports = router;