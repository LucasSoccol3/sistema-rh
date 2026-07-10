require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');

// --- IMPORTAÇÕES DAS ROTAS DO RH ---
const authRoutes = require('./routes/auth'); // Mantido (Sua tela de login funcionará perfeitamente)
const sistemaRoutes = require('./routes/sistema'); // Logs e relatórios gerais
const usuariosRoutes = require('./routes/usuarios'); // Gestão de quem acessa o sistema

// Novas rotas a serem criadas na pasta /routes/
const funcionariosRoutes = require('./routes/funcionarios'); 
const almocosRoutes = require('./routes/almocos'); 
const beneficiosRoutes = require('./routes/beneficios'); 

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true })); 
// Mantemos a pasta public para usar o mesmo design e assets (CSS/JS/Logos)
app.use(express.static('public'));

// --- DEFINIÇÃO DAS ROTAS ---
app.use('/api', authRoutes);           // /api/login
app.use('/api', sistemaRoutes);        // /api/logs
app.use('/api/usuarios', usuariosRoutes); 

// Rotas específicas do RH
app.use('/api/funcionarios', funcionariosRoutes);
app.use('/api/almocos', almocosRoutes);
app.use('/api/beneficios', beneficiosRoutes);

app.listen(PORT, () => {
    console.log(`🚀 Sistema de RH Rodando em http://localhost:${PORT}`);
    console.log(`📂 Backend Base Preparado!`);
});