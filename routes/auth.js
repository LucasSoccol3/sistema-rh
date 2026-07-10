const express = require('express');
const router = express.Router();
const db = require('../config/database');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const SECRET_KEY = process.env.JWT_SECRET;

function registrarLog(usuario, acao, detalhe) {
    const stmt = db.prepare("INSERT INTO logs (usuario, acao, detalhe) VALUES (?, ?, ?)");
    stmt.run(usuario || 'Sistema', acao, detalhe);
    stmt.finalize();
}

// POST: Login
router.post('/login', (req, res) => {
    const { login, senha } = req.body;
    db.get("SELECT * FROM usuarios WHERE login = ?", [login], async (err, row) => {
        if (err) return res.status(500).json({ error: "Erro interno" });
        if (!row) return res.status(401).json({ sucesso: false, message: "Usuário ou senha incorretos" });

        const senhaCorreta = await bcrypt.compare(senha, row.senha);
        
        if (senhaCorreta) {
            const token = jwt.sign({ id: row.id, login: row.login, nivel: row.nivel }, SECRET_KEY, { expiresIn: '8h' });
            registrarLog(row.login, 'Login', 'Acesso ao sistema');
            res.json({ sucesso: true, token, usuario: row.login, nivel: row.nivel });
        } else {
            res.status(401).json({ sucesso: false, message: "Inválido" });
        }
    });
});

module.exports = router;