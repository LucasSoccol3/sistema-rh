const express = require('express');
const router = express.Router();
const db = require('../config/database');

// Helpers para usar o SQLite com Promises
const runQuery = (query, params) => new Promise((resolve, reject) => db.run(query, params, function(err) { if (err) reject(err); else resolve(this); }));
const getQuery = (query, params) => new Promise((resolve, reject) => db.get(query, params, (err, row) => err ? reject(err) : resolve(row)));
const allQuery = (query, params) => new Promise((resolve, reject) => db.all(query, params, (err, rows) => err ? reject(err) : resolve(rows)));

// 1. Listar almoços (Agora trazemos o campo "a.consumiu" também)
router.get('/', (req, res) => {
    const { data } = req.query; 
    let query = `
        SELECT a.id, a.funcionario_id, a.data, a.consumiu, a.observacao, a.registrado_por, 
               f.nome as funcionario_nome, f.setor 
        FROM controle_almocos a 
        JOIN funcionarios f ON a.funcionario_id = f.id
    `;
    let params = [];
    if (data) { query += ` WHERE a.data = ?`; params.push(data); }
    query += ` ORDER BY f.nome ASC`;
    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json(rows);
    });
});

// 2. Registrar um almoço manual
router.post('/', async (req, res) => {
    const { funcionario_id, data, observacao, registrado_por } = req.body;
    try {
        const check = await getQuery(`SELECT id FROM controle_almocos WHERE funcionario_id = ? AND data = ?`, [funcionario_id, data]);
        if (check) return res.status(400).json({ erro: "Já possui registro neste dia." });
        
        await runQuery(`INSERT INTO controle_almocos (funcionario_id, data, consumiu, observacao, registrado_por) VALUES (?, ?, 1, ?, ?)`, [funcionario_id, data, observacao, registrado_por]);
        res.json({ mensagem: "Almoço registrado!" });
    } catch (err) { res.status(500).json({ erro: err.message }); }
});

// 3. Excluir registro
router.delete('/:id', (req, res) => {
    const { id } = req.params;
    db.run(`DELETE FROM controle_almocos WHERE id = ?`, [id], function(err) {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ mensagem: "Removido!" });
    });
});

// ========================================================
// 4. NOVA ROTA MÁGICA: IMPORTAÇÃO (EM LOTE)
// ========================================================
router.post('/importar', async (req, res) => {
    const { registros, registrado_por } = req.body; // Removemos o data_ponto daqui

    try {
        const funcionariosDB = await allQuery(`SELECT id, nome FROM funcionarios`);
        const mapFuncionarios = {};
        funcionariosDB.forEach(f => mapFuncionarios[f.nome.toUpperCase()] = f.id);

        let novosCadastros = 0;
        let inativados = 0;
        let almocosMarcados = 0;

        const nomesNoArquivo = registros.map(r => r.nome.toUpperCase());

        for (const reg of registros) {
            const nomeUpper = reg.nome.toUpperCase();
            let funcId = mapFuncionarios[nomeUpper];

            // Se for funcionário novo
            if (!funcId) {
                const result = await runQuery(
                    `INSERT INTO funcionarios (nome, setor, status, usa_vt, valor_vt_diario) VALUES (?, ?, 'Ativo', 0, 0)`,
                    [reg.nome, reg.setor]
                );
                funcId = result.lastID;
                mapFuncionarios[nomeUpper] = funcId; 
                novosCadastros++;
            } else {
                await runQuery(`UPDATE funcionarios SET status = 'Ativo', setor = ? WHERE id = ?`, [reg.setor, funcId]);
            }

            // Lê a data EXATA e o afastamento desta linha da planilha
            const data_ponto = reg.data; 
            const afastamento = reg.afastamento ? reg.afastamento.trim() : '';
            const consumiu = afastamento === '' ? 1 : 0;
            
            // Verifica se JÁ EXISTE registro PARA ESTE DIA ESPECÍFICO
            const registroDia = await getQuery(`SELECT id FROM controle_almocos WHERE funcionario_id = ? AND data = ?`, [funcId, data_ponto]);
            
            if (!registroDia) {
                await runQuery(`INSERT INTO controle_almocos (funcionario_id, data, consumiu, observacao, registrado_por) VALUES (?, ?, ?, ?, ?)`, [funcId, data_ponto, consumiu, afastamento, registrado_por]);
                if (consumiu === 1) almocosMarcados++;
            } else {
                await runQuery(`UPDATE controle_almocos SET consumiu = ?, observacao = ? WHERE id = ?`, [consumiu, afastamento, registroDia.id]);
            }
        }

        // Inativa quem não veio no relatório
        for (const funcDB of funcionariosDB) {
            if (!nomesNoArquivo.includes(funcDB.nome.toUpperCase())) {
                await runQuery(`UPDATE funcionarios SET status = 'Inativo' WHERE id = ?`, [funcDB.id]);
                inativados++;
            }
        }

        res.json({ 
            mensagem: "Processamento Concluído!",
            resumo: `✅ Planilha Processada!\n📅 Múltiplos dias registados.\n🆕 ${novosCadastros} Novos Funcionários\n🚪 ${inativados} Inativados`
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ erro: "Erro ao processar planilha: " + err.message });
    }
});

module.exports = router;