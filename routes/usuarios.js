const express = require('express');
const router = express.Router();
const db = require('../config/database');
const bcrypt = require('bcrypt');
const autenticarToken = require('../middleware/auth');

function registrarLog(usuario, acao, detalhe) {
    const stmt = db.prepare("INSERT INTO logs (usuario, acao, detalhe) VALUES (?, ?, ?)");
    stmt.run(usuario || 'Sistema', acao, detalhe);
    stmt.finalize();
}

// GET: Listar usuários (apenas admin)
router.get('/', autenticarToken, (req, res) => {
    if(req.user.nivel !== 'admin') return res.status(403).json({error: 'Acesso restrito'});
    db.all("SELECT id, login, nivel, nome, avatar FROM usuarios", [], (err, rows) => res.json(rows));
});

// --- NOVO: Rota para pegar dados do próprio usuário logado (Corrige o F5) ---
router.get('/me', autenticarToken, (req, res) => {
    // Busca os dados frescos do banco baseados no ID do token
    db.get("SELECT id, login, nome, nivel, avatar FROM usuarios WHERE id = ?", [req.user.id], (err, row) => {
        if (!row) return res.status(404).json({ error: "Usuário não encontrado" });
        res.json(row);
    });
});

// POST: Criar usuário
router.post('/', autenticarToken, async (req, res) => {
    if(req.user.nivel !== 'admin') return res.status(403).json({error: 'Acesso restrito'});
    const { login, senha, nivel } = req.body;
    try {
        const hash = await bcrypt.hash(senha, 10);
        // Define avatar padrão 'user'
        db.run("INSERT INTO usuarios (login, senha, nivel, nome, avatar) VALUES (?, ?, ?, ?, ?)", 
            [login, hash, nivel, login, 'user'], 
            function(err) {
                if (err) return res.status(500).json({ error: "Login existe" });
                registrarLog(req.user.login, 'Criou Usuário', login);
                res.json({ id: this.lastID });
            }
        );
    } catch(e) { res.status(500).json({ error: "Erro ao criar hash" }); }
});

// PUT: Editar usuário (Admin)
router.put('/:id', autenticarToken, async (req, res) => {
    if(req.user.nivel !== 'admin') return res.status(403).json({error: 'Acesso restrito'});
    const { senha, nivel } = req.body;
    const id = req.params.id;
    const editor = req.user.login;

    if (!senha) {
        db.run("UPDATE usuarios SET nivel = ? WHERE id = ?", [nivel, id], (err) => {
            registrarLog(editor, 'Editou Usuário', `ID ${id}`);
            res.json({ success: true });
        });
    } else {
        const hash = await bcrypt.hash(senha, 10);
        db.run("UPDATE usuarios SET senha = ?, nivel = ? WHERE id = ?", [hash, nivel, id], (err) => {
            registrarLog(editor, 'Editou Usuário', `ID ${id}`);
            res.json({ success: true });
        });
    }
});

// DELETE: Excluir usuário
router.delete('/:id', autenticarToken, (req, res) => {
    if(req.user.nivel !== 'admin') return res.status(403).json({error: 'Acesso restrito'});
    db.run("DELETE FROM usuarios WHERE id = ?", req.params.id, (err) => {
        registrarLog(req.user.login, 'Excluiu Usuário', `ID ${req.params.id}`);
        res.json({ status: 'Deletado' });
    });
});

// PUT: Autoatendimento (Perfil)
router.put('/perfil/me', autenticarToken, async (req, res) => {
    const { nome, senha, avatar } = req.body;
    const id = req.user.id;

    if (senha) {
        const hash = await bcrypt.hash(senha, 10);
        db.run("UPDATE usuarios SET nome = ?, senha = ?, avatar = ? WHERE id = ?", [nome, hash, avatar, id], (err) => {
            if(err) return res.status(500).json({error: "Erro"});
            registrarLog(req.user.login, 'Perfil', 'Alterou senha/avatar');
            res.json({ success: true });
        });
    } else {
        db.run("UPDATE usuarios SET nome = ?, avatar = ? WHERE id = ?", [nome, avatar, id], (err) => {
            if(err) return res.status(500).json({error: "Erro"});
            registrarLog(req.user.login, 'Perfil', 'Alterou perfil');
            res.json({ success: true });
        });
    }
});

module.exports = router;