const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const path = require('path');

// Recomendo mudar o nome do banco para não conflitar caso rode na mesma máquina
const dbPath = path.resolve(__dirname, '../sistema_rh.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) console.error("Erro no Banco:", err.message);
    else console.log('✅ Banco de RH conectado em:', dbPath);
});

db.serialize(async () => {
    // ---------------------------------------------------------
    // TABELAS BASE (MANTIDAS DO SISTEMA ANTERIOR)
    // ---------------------------------------------------------
    db.run(`CREATE TABLE IF NOT EXISTS usuarios (id INTEGER PRIMARY KEY AUTOINCREMENT, login TEXT UNIQUE, senha TEXT, nivel TEXT, nome TEXT, avatar TEXT DEFAULT 'user')`);
    db.run(`CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, usuario TEXT, acao TEXT, detalhe TEXT, data DATETIME DEFAULT CURRENT_TIMESTAMP)`);

    // ---------------------------------------------------------
    // NOVAS TABELAS DE RH
    // ---------------------------------------------------------
    // Tabela de Funcionários (Colaboradores que recebem benefícios)
    db.run(`CREATE TABLE IF NOT EXISTS funcionarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT, 
        nome TEXT, 
        cpf TEXT UNIQUE, 
        cargo TEXT, 
        setor TEXT, 
        refeitorio TEXT DEFAULT 'Matriz',
        usa_vt INTEGER DEFAULT 0, 
        valor_vt_diario REAL DEFAULT 0, 
        status TEXT DEFAULT 'Ativo',
        come_na_empresa INTEGER DEFAULT 1,
        restricao_porco INTEGER DEFAULT 0,
        restricao_peixe INTEGER DEFAULT 0,
        dieta_fitness INTEGER DEFAULT 0
    )`);
    
    // Este comando garante que os funcionários que já existem no seu sistema recebam a nova coluna sem dar erro
    db.run("ALTER TABLE funcionarios ADD COLUMN refeitorio TEXT DEFAULT 'Matriz'", (err) => {});

    // Tabela para Contagem de Almoços Diários
    db.run(`CREATE TABLE IF NOT EXISTS controle_almocos (
        id INTEGER PRIMARY KEY AUTOINCREMENT, 
        funcionario_id INTEGER, 
        data DATE, 
        consumiu INTEGER DEFAULT 1, 
        observacao TEXT, 
        registrado_por TEXT,
        data_registro DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(funcionario_id) REFERENCES funcionarios(id)
    )`);

    // Tabela para Lançamentos e Recargas de Vale Transporte (VT) e outros vales
    db.run(`CREATE TABLE IF NOT EXISTS lancamentos_beneficios (
        id INTEGER PRIMARY KEY AUTOINCREMENT, 
        funcionario_id INTEGER, 
        tipo_beneficio TEXT, -- Ex: 'Vale Transporte', 'Vale Alimentação'
        mes_referencia TEXT, -- Ex: '10/2024'
        valor_total REAL, 
        dias_uteis INTEGER,
        data_lancamento DATETIME DEFAULT CURRENT_TIMESTAMP, 
        registrado_por TEXT,
        FOREIGN KEY(funcionario_id) REFERENCES funcionarios(id)
    )`);

    // Criar Admin Padrão (Mantido com a mesma lógica)
    db.get("SELECT * FROM usuarios WHERE login = 'admin'", async (err, row) => {
        if (!row) {
            // Nova senha padrão sugerida: rh2024
            const hash = await bcrypt.hash('rh2024', 10);
            db.run("INSERT INTO usuarios (login, senha, nivel, nome, avatar) VALUES (?, ?, ?, ?, ?)", ['admin', hash, 'admin', 'Administrador RH', 'robot']);
            console.log("🔒 Usuário admin de RH criado (Senha: rh2024).");
        }
    });
});

module.exports = db;