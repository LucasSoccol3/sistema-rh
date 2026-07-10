const express = require('express');
const router = express.Router();
const db = require('../config/database');

// 1. Listar todos os funcionários
router.get('/', (req, res) => {
    const query = `SELECT * FROM funcionarios ORDER BY nome ASC`;
    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json(rows);
    });
});

// 2. Buscar um funcionário específico (para edição)
router.get('/:id', (req, res) => {
    const { id } = req.params;
    db.get(`SELECT * FROM funcionarios WHERE id = ?`, [id], (err, row) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json(row);
    });
});

// 3. Cadastrar um novo funcionário (AGORA COM REFEITÓRIO)
router.post('/', (req, res) => {
    const { nome, cpf, cargo, setor, refeitorio, usa_vt, valor_vt_diario, come_na_empresa, restricao_porco, restricao_peixe, dieta_fitness } = req.body;
    
    const query = `INSERT INTO funcionarios (nome, cpf, cargo, setor, refeitorio, status, usa_vt, valor_vt_diario, come_na_empresa, restricao_porco, restricao_peixe, dieta_fitness) VALUES (?, ?, ?, ?, ?, 'Ativo', ?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [nome, cpf, cargo, setor, refeitorio, usa_vt, valor_vt_diario, come_na_empresa, restricao_porco, restricao_peixe, dieta_fitness], function(err) {
        if (err) return res.status(500).json({ erro: err.message });
        
        db.run(`INSERT INTO logs (usuario, acao, detalhe) VALUES ('Sistema', 'Cadastro', 'Funcionário adicionado: ${nome}')`);
        res.json({ id: this.lastID, mensagem: "Funcionário cadastrado com sucesso!" });
    });
});

// 4. Atualizar dados do funcionário (AGORA COM REFEITÓRIO)
router.put('/:id', (req, res) => {
    const { id } = req.params;
    const { nome, cpf, cargo, setor, refeitorio, usa_vt, valor_vt_diario, come_na_empresa, restricao_porco, restricao_peixe, dieta_fitness } = req.body;

    const query = `UPDATE funcionarios SET nome = ?, cpf = ?, cargo = ?, setor = ?, refeitorio = ?, usa_vt = ?, valor_vt_diario = ?, come_na_empresa = ?, restricao_porco = ?, restricao_peixe = ?, dieta_fitness = ? WHERE id = ?`;
    
    db.run(query, [nome, cpf, cargo, setor, refeitorio, usa_vt, valor_vt_diario, come_na_empresa, restricao_porco, restricao_peixe, dieta_fitness, id], function(err) {
        if (err) return res.status(500).json({ erro: err.message });
        res.json({ mensagem: "Dados atualizados com sucesso!" });
    });
});

// 5. Excluir funcionário (Com limpeza inteligente de registos órfãos)
router.delete('/:id', (req, res) => {
    const { id } = req.params;

    // PASSO 1: Vamos à Gaveta 2 (Apagar o histórico de almoços)
    db.run(`DELETE FROM controle_almocos WHERE funcionario_id = ?`, [id], function(err) {
        if (err) return res.status(500).json({ erro: "Erro ao excluir almoços: " + err.message });

        // PASSO 2: Vamos à Gaveta 3 (Apagar o histórico de benefícios/VT)
        db.run(`DELETE FROM lancamentos_beneficios WHERE funcionario_id = ?`, [id], function(err) {
            if (err) return res.status(500).json({ erro: "Erro ao excluir benefícios: " + err.message });

            // PASSO 3: Finalmente, apagamos a Pasta principal na Gaveta 1 (O funcionário)
            db.run(`DELETE FROM funcionarios WHERE id = ?`, [id], function(err) {
                if (err) return res.status(500).json({ erro: "Erro ao excluir funcionário: " + err.message });
                
                // Sucesso! Tudo limpo.
                res.json({ mensagem: "Funcionário e todos os seus registos removidos com sucesso!" });
            });
        });
    });
});

module.exports = router;