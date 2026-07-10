const express = require('express');
const router = express.Router();
const db = require('../config/database');
const path = require('path');

// Inicializa a tabela de configurações e insere os valores padrão
db.serialize(() => {
    db.run(`
        CREATE TABLE IF NOT EXISTS configuracoes (
            chave TEXT PRIMARY KEY,
            valor TEXT
        )
    `);
    db.run(`INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES ('preco_almoco_empresa', '15.00')`);
    db.run(`INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES ('preco_almoco_funcionario', '7.60')`);
});

// ==========================================
// 1. ROTAS DE CONFIGURAÇÃO (PARÂMETROS RH)
// ==========================================

// Buscar parâmetros globais do sistema
router.get('/sistema/config', (req, res) => {
    db.all(`SELECT * FROM configuracoes`, [], (err, rows) => {
        if (err) return res.status(500).json({ erro: err.message });
        
        const configs = {};
        rows.forEach(row => {
            configs[row.chave] = row.valor;
        });
        res.json(configs);
    });
});

// Gravar ou atualizar parâmetros do sistema
router.post('/sistema/config', (req, res) => {
    const { preco_almoco_empresa, preco_almoco_funcionario } = req.body;
    
    if (preco_almoco_empresa === undefined || preco_almoco_funcionario === undefined) {
        return res.status(400).json({ erro: "Dados incompletos." });
    }

    db.run(`INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('preco_almoco_empresa', ?)`, [preco_almoco_empresa], function(err) {
        if (err) return res.status(500).json({ erro: err.message });
        
        db.run(`INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES ('preco_almoco_funcionario', ?)`, [preco_almoco_funcionario], function(err2) {
            if (err2) return res.status(500).json({ erro: err2.message });
            
            db.run(`INSERT INTO logs (usuario, acao, detalhe) VALUES ('Sistema', 'Configuração', 'Valores Refeição: Fornecedor (R$ ${preco_almoco_empresa}) / Funcionário (R$ ${preco_almoco_funcionario})')`);
            
            res.json({ mensagem: "Parâmetros atualizados com sucesso!" });
        });
    });
});

// ==========================================
// 2. ROTAS ANTIGAS DO SISTEMA (AUDITORIA E BACKUP)
// ==========================================

router.get('/logs', (req, res) => {
    db.all("SELECT * FROM logs ORDER BY id DESC LIMIT 100", [], (err, rows) => {
        if (err) return res.status(500).json({ erro: err.message });
        res.json(rows);
    });
});

router.get('/backup', (req, res) => {
    // Aponta para o banco de dados do RH
    const dbPath = path.resolve(__dirname, '../sistema_rh.db');
    res.download(dbPath, 'sistema_rh_backup.db');
});

module.exports = router;