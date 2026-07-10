import { loadUsers } from './modules/users.js';
import { fetchAPI } from './api.js';
import { escapeHTML, showToast } from './utils.js';
import './modules/funcionarios.js'; // Importando o módulo novo do RH
import './modules/almocos.js';
import './modules/beneficios.js';
import './modules/dashboard_rh.js';
import './modules/relatorios.js';
import './modules/configuracoes.js';

// --- CONFIGURAÇÃO DE AVATARES ---
const AVATAR_OPTIONS = [
    // Clássicos
    { id: 'user', icon: 'ph-user', color: '#64748b' },
    { id: 'robot', icon: 'ph-robot', color: '#3b82f6' },
    { id: 'alien', icon: 'ph-alien', color: '#10b981' },
    { id: 'detective', icon: 'ph-detective', color: '#0ea5e9' },
    
    // Bichinhos
    { id: 'cat', icon: 'ph-cat', color: '#f59e0b' },
    { id: 'dog', icon: 'ph-dog', color: '#d97706' },
    { id: 'bird', icon: 'ph-bird', color: '#ef4444' },
    { id: 'fish', icon: 'ph-fish', color: '#06b6d4' },
    { id: 'bug', icon: 'ph-bug', color: '#84cc16' },
    
    // Fantasia/Divertido
    { id: 'ghost', icon: 'ph-ghost', color: '#6366f1' },
    { id: 'skull', icon: 'ph-skull', color: '#a855f7' },
    { id: 'crown', icon: 'ph-crown', color: '#eab308' },
    { id: 'mask', icon: 'ph-mask-happy', color: '#ec4899' },
    
    // Objetos/Tech
    { id: 'rocket', icon: 'ph-rocket-launch', color: '#f43f5e' },
    { id: 'planet', icon: 'ph-planet', color: '#8b5cf6' },
    { id: 'game', icon: 'ph-game-controller', color: '#14b8a6' },
    { id: 'code', icon: 'ph-code', color: '#334155' },
    { id: 'coffee', icon: 'ph-coffee', color: '#78350f' },
    { id: 'pizza', icon: 'ph-pizza', color: '#f97316' },
    { id: 'heart', icon: 'ph-heart', color: '#ef4444' }
];

document.addEventListener('DOMContentLoaded', () => {
    // 1. Verifica Login
    if (sessionStorage.getItem('usuarioLogado') !== 'sim') { 
        window.location.href = "index.html"; return; 
    }

    // 2. Carrega Preferências (Tema)
    checkTheme();
    
    // 3. Carrega Perfil do Servidor (Nome e Avatar atualizados)
    fetchUserProfile();

    // 4. Configura Permissões Visuais
    const userRole = sessionStorage.getItem('userRole');
    document.body.classList.add('role-' + userRole);

    // 5. Inicializa Dashboard
   if(window.carregarDadosDashboard) window.carregarDadosDashboard();

    // 6. Navegação de Abas
    window.switchTab = (tab) => {
        // 1. Esconde todas as telas e mostra a selecionada
        ['dashboard','funcionarios','almocos','beneficios','relatorios','users','settings'].forEach(t => {
            const el = document.getElementById('view'+t.charAt(0).toUpperCase()+t.slice(1));
            if(el) el.style.display = (tab===t)?'block':'none';
        });

        // 2. CORREÇÃO: Remove a classe 'active' de TODOS os links dentro do novo menu
        // Mudamos de '.menu-lateral a' para '.menu a' para bater com o seu novo HTML
        document.querySelectorAll('.menu a').forEach(l => l.classList.remove('active'));
        
        // 3. Adiciona o destaque apenas no botão clicado
        if(tab === 'dashboard') { 
            if(window.carregarDadosDashboard) window.carregarDadosDashboard(); 
        }
        
        if(tab === 'funcionarios') { 
            document.getElementById('linkFuncionarios')?.classList.add('active'); 
            if(window.listarFuncionarios) window.listarFuncionarios(); 
        }
        
        if(tab === 'almocos') { 
            document.getElementById('linkAlmocos')?.classList.add('active');
            if(window.carregarTelaAlmocos) window.carregarTelaAlmocos(); 
        }

        if(tab === 'beneficios') {
            document.getElementById('linkBeneficios')?.classList.add('active');
            if(window.carregarTelaBeneficios) window.carregarTelaBeneficios();
        }

        if(tab === 'relatorios') {
            document.getElementById('linkRelatorios')?.classList.add('active');
            // Futuramente chamaremos a função de gerar excel aqui
        }
        
        if(tab === 'users') { 
            document.getElementById('linkUsers')?.classList.add('active'); 
            loadUsers(); 
        }

        if(tab === 'settings') {

            
            document.getElementById('linkConfig')?.classList.add('active');
            if(window.carregarParametrosRH) window.carregarParametrosRH();
            const role = sessionStorage.getItem('userRole');
            const cardAuditoria = document.getElementById('cardAuditoria');
            const cardBackup = document.getElementById('cardBackup');
            
            if (role === 'admin') {
                if(cardAuditoria) { cardAuditoria.style.display = 'block'; loadLogs(); }
                if(cardBackup) cardBackup.style.display = 'block';
            } else {
                if(cardAuditoria) cardAuditoria.style.display = 'none';
                if(cardBackup) cardBackup.style.display = 'none';
            }
        }
    };

    // 7. Busca Global
    document.getElementById('btnLogout')?.addEventListener('click', () => { 
        sessionStorage.clear(); window.location.href = "index.html"; 
    });
});

// --- PERFIL DO USUÁRIO ---
async function fetchUserProfile() {
    try {
        const res = await fetchAPI('/api/usuarios/me');
        if(res && res.ok) {
            const user = await res.json();
            sessionStorage.setItem('userRealName', user.nome || user.login);
            sessionStorage.setItem('userName', user.login);
            sessionStorage.setItem('userRole', user.nivel);
            sessionStorage.setItem('userAvatar', user.avatar || 'user');
            updateUserDisplay();
        }
    } catch(e) {
        console.error("Erro ao carregar perfil", e);
        updateUserDisplay();
    }
}

function updateUserDisplay() {
    const realName = sessionStorage.getItem('userRealName');
    const userName = sessionStorage.getItem('userName');
    const userRole = sessionStorage.getItem('userRole');
    const avatarId = sessionStorage.getItem('userAvatar') || 'user';

    const nameDisplay = document.getElementById('userNameDisplay');
    if(nameDisplay) nameDisplay.innerText = realName || userName || 'Usuário';
    
    const roleMap = { 'admin': 'Admin', 'avancado': 'Avançado', 'leitor': 'Leitor' };
    const roleDisplay = document.getElementById('userRoleDisplay');
    if(roleDisplay) roleDisplay.innerText = roleMap[userRole] || 'Visitante';

    const avatarEl = document.querySelector('.user-profile .avatar');
    const avatarConfig = AVATAR_OPTIONS.find(a => a.id === avatarId) || AVATAR_OPTIONS[0];
    
    if(avatarEl) {
        avatarEl.innerHTML = `<i class="ph-fill ${avatarConfig.icon}" style="font-size: 24px;"></i>`;
        avatarEl.style.backgroundColor = avatarConfig.color;
        avatarEl.style.boxShadow = `0 4px 10px ${avatarConfig.color}66`;
    }
}

// --- FUNÇÕES EXPOSTAS ---

window.openProfileModal = () => {
    document.getElementById('prof_login').value = sessionStorage.getItem('userName');
    document.getElementById('prof_nome').value = sessionStorage.getItem('userRealName') || sessionStorage.getItem('userName');
    document.getElementById('prof_senha').value = '';
    
    const currentAvatar = sessionStorage.getItem('userAvatar') || 'user';
    const grid = document.getElementById('avatarGrid');
    if(grid) {
        grid.innerHTML = '';
        AVATAR_OPTIONS.forEach(opt => {
            const div = document.createElement('div');
            div.className = `avatar-option ${opt.id === currentAvatar ? 'selected' : ''}`;
            div.style.backgroundColor = opt.color;
            div.innerHTML = `<i class="ph-fill ${opt.icon}"></i>`;
            div.title = opt.id;
            div.onclick = () => {
                document.querySelectorAll('.avatar-option').forEach(d => d.classList.remove('selected'));
                div.classList.add('selected');
                window.selectedAvatarId = opt.id;
            };
            grid.appendChild(div);
        });
    }
    window.selectedAvatarId = currentAvatar;
    document.getElementById('modalProfile').style.display = 'flex';
}

window.saveProfile = async () => {
    const nome = document.getElementById('prof_nome').value;
    const senha = document.getElementById('prof_senha').value;
    const avatar = window.selectedAvatarId || 'user';

    if (!nome) return showToast("Nome é obrigatório", "error");

    const payload = { nome, avatar };
    if (senha) payload.senha = senha;

    try {
        const res = await fetchAPI('/api/usuarios/perfil/me', {
            method: 'PUT',
            body: JSON.stringify(payload)
        });
        if (res && res.ok) {
            showToast("Perfil atualizado!", "success");
            sessionStorage.setItem('userRealName', nome);
            sessionStorage.setItem('userAvatar', avatar);
            updateUserDisplay();
            document.getElementById('modalProfile').style.display = 'none';
        }
    } catch (e) { showToast("Erro ao atualizar", "error"); }
}

// --- FUNÇÃO DE CARREGAR LOGS (AUDITORIA) ---
async function loadLogs() {
    const role = sessionStorage.getItem('userRole');
    if (role !== 'admin') return; // Bloqueio extra no front

    try {
        const res = await fetchAPI('/api/logs');
        if (res && res.ok) {
            const logs = await res.json();
            const tbody = document.getElementById('logsTableBody');
            if (!tbody) return;
            
            tbody.innerHTML = '';
            
            if (logs.length === 0) {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--text-muted);">Nenhum registro encontrado.</td></tr>';
                return;
            }

            logs.forEach(log => {
                const dataFormatada = new Date(log.data).toLocaleString('pt-BR');
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td style="padding:10px; border-bottom:1px solid var(--border); color:var(--text-muted); font-size:12px;">${dataFormatada}</td>
                    <td style="padding:10px; border-bottom:1px solid var(--border); font-weight:bold;">${escapeHTML(log.usuario)}</td>
                    <td style="padding:10px; border-bottom:1px solid var(--border);"><span class="badge badge-neutral">${escapeHTML(log.acao)}</span></td>
                    <td style="padding:10px; border-bottom:1px solid var(--border); color:var(--text-main);">${escapeHTML(log.detalhe)}</td>
                `;
                tbody.appendChild(row);
            });
        }
    } catch (e) {
        console.error("Erro ao carregar logs", e);
    }
}

// --- SIDEBAR & TEMA ---
window.toggleSidebar = () => {
    document.body.classList.toggle('sidebar-collapsed');
    setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
    }, 300);
}

window.toggleTheme = () => { 
    document.body.classList.toggle('light-mode'); 
    localStorage.setItem('theme', document.body.classList.contains('light-mode') ? 'light' : 'dark'); 
}

function checkTheme() { 
    if (localStorage.getItem('theme') === 'light') { 
        document.body.classList.add('light-mode'); 
        const toggle = document.getElementById('themeToggle');
        if(toggle) toggle.checked = true; 
    } 
}

// --- ALERTAS ---
async function checkAlerts() {
    try {
        const res = await fetchAPI('/api/alertas');
        if(!res || !res.ok) return;
        const data = await res.json();
        const alertBox = document.getElementById('liveAlerts');
        const listStock = document.getElementById('stockAlertList');
        const listMaint = document.getElementById('maintAlertList');
        if (!listStock || !listMaint) return;

        listStock.innerHTML = ''; listMaint.innerHTML = '';

        if (data.estoque && data.estoque.length > 0) data.estoque.forEach(i => listStock.innerHTML += `<li><b>${escapeHTML(i.nome)}</b>: Restam ${i.quantidade} un.</li>`);
        else listStock.innerHTML = '<li style="list-style:none; opacity:0.7;">Tudo certo no estoque!</li>';

        if (data.manutencao && data.manutencao.length > 0) data.manutencao.forEach(i => listMaint.innerHTML += `<li><b>${escapeHTML(i.hostname)}</b> (${i.tipo}): ${escapeHTML(i.status)}</li>`);
        else listMaint.innerHTML = '<li style="list-style:none; opacity:0.7;">Nenhum equipamento parado.</li>';

        if (alertBox) alertBox.style.display = 'grid';
    } catch(e) { console.error("Erro alertas", e); }
}
// --- MODO TV (MONITORAMENTO) ---
let tvInterval = null;

window.toggleTVMode = () => {
    const body = document.body;
    
    // Se NÃO está em modo TV, ativa
    if (!body.classList.contains('tv-mode')) {
        body.classList.add('tv-mode');
        showToast("Modo TV Ativado!", "success");

        // Tenta entrar em Tela Cheia
        if (document.documentElement.requestFullscreen) {
            document.documentElement.requestFullscreen().catch((e) => console.log(e));
        }

        // Força atualização e inicia loop
        refreshTVData();
        tvInterval = setInterval(refreshTVData, 60000); // 60s

    } else {
        // Se JÁ está em modo TV, desativa (Botão clicado manualmente)
        exitTVMode();
    }
}

function exitTVMode() {
    document.body.classList.remove('tv-mode');
    
    // Para o loop de atualização
    if (tvInterval) clearInterval(tvInterval);
    
    // Sai da tela cheia se ainda estiver nela
    if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
    }

    // Força o navegador a redesenhar os gráficos no tamanho original
    setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
    }, 300);

    showToast("Modo TV encerrado.", "info");
}

function refreshTVData() {
    loadAssets(1);
    checkAlerts();
    // Feedback visual sutil no título
    const title = document.querySelector('#viewDashboard h2');
    if(title) {
        const originalColor = title.style.color;
        title.style.color = 'var(--primary)';
        setTimeout(() => title.style.color = originalColor, 500);
    }
}

// DETECTA SAÍDA DO TELA CHEIA (ESC)
// Isso garante que se apertar ESC, o layout volta ao normal
document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('tv-mode')) {
        exitTVMode();
    }
});