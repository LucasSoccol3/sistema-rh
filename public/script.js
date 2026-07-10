let inventoryData = [];
let usersData = [];
let perifericosData = [];
let wikiData = [];
let currentEquipId = null;
let activeCardFilter = null;
let myChart1 = null;
let myChart2 = null;
let currentAssetView = 'table'; 

// --- SEGURANÇA: SANITIZAÇÃO XSS (A VACINA) ---
// Transforma caracteres perigosos em texto inofensivo para evitar scripts maliciosos
function escapeHTML(str) {
    if (!str) return '';
    return str.toString()
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

// --- SEGURANÇA: CABEÇALHOS DE AUTENTICAÇÃO ---
function getAuthHeaders() {
    const token = sessionStorage.getItem('authToken');
    if (!token) {
        window.location.href = "index.html"; // Redireciona se não tiver token
        return {}; 
    }
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };
}

function getAuthHeadersForUpload() {
    const token = sessionStorage.getItem('authToken');
    if (!token) {
        window.location.href = "index.html";
        return {};
    }
    return {
        'Authorization': `Bearer ${token}`
    };
}

document.addEventListener('DOMContentLoaded', () => {
    const userRole = sessionStorage.getItem('userRole');
    const logged = sessionStorage.getItem('usuarioLogado');

    if (logged !== 'sim') { window.location.href = "index.html"; return; }

    document.getElementById('userNameDisplay').innerText = sessionStorage.getItem('userName') || 'Usuário';
    const roleMap = { 'admin': 'Administrador', 'avancado': 'Avançado', 'leitor': 'Somente Leitura' };
    document.getElementById('userRoleDisplay').innerText = roleMap[userRole] || 'Visitante';

    applyPermissions(userRole);
    carregarDadosDoServidor();
    checkTheme();

    // Carrega usuários apenas se for admin
    if (userRole === 'admin') loadUsers();
    loadLogs(); 

    const btnNew = document.getElementById('btnNew');
    if(btnNew) btnNew.addEventListener('click', openModal);
    
    document.getElementById('btnExport').addEventListener('click', exportarCSV);
    
    document.getElementById('searchInput').addEventListener('keyup', () => { if(currentAssetView === 'table') renderTable(); else renderKanban(); });
    document.getElementById('typeFilter').addEventListener('change', () => { if(currentAssetView === 'table') renderTable(); else renderKanban(); });
    document.getElementById('sectorFilter').addEventListener('change', () => { if(currentAssetView === 'table') renderTable(); else renderKanban(); });
    
    document.getElementById('searchUsers').addEventListener('keyup', renderUsers);
    document.getElementById('searchPerifericos').addEventListener('keyup', renderPerifericos);
    
    const searchWikiInput = document.getElementById('searchWiki');
    if(searchWikiInput) searchWikiInput.addEventListener('keyup', renderWiki);

    document.getElementById('btnCloseModal').addEventListener('click', closeModal);
    document.getElementById('btnCancelModal').addEventListener('click', closeModal);
    document.getElementById('equipForm').addEventListener('submit', saveEquip);
    document.getElementById('btnLogout').addEventListener('click', () => { sessionStorage.clear(); window.location.href = "index.html"; });
});

/* --- FUNÇÕES --- */
function clearAssetFilters() {
    document.getElementById('searchInput').value = '';
    document.getElementById('typeFilter').value = '';
    document.getElementById('sectorFilter').value = '';
    activeCardFilter = null;
    document.querySelectorAll('.stat-card').forEach(c => c.classList.remove('active-filter'));
    if(currentAssetView === 'table') renderTable(); else renderKanban();
    showToast("Filtros limpos", 'info');
}

function toggleAssetView(view) {
    currentAssetView = view;
    document.getElementById('btnViewTable').classList.toggle('active', view === 'table');
    document.getElementById('btnViewKanban').classList.toggle('active', view === 'kanban');
    if(view === 'table') {
        document.getElementById('assetListView').style.display = 'block';
        document.getElementById('assetKanbanView').style.display = 'none';
        renderTable();
    } else {
        document.getElementById('assetListView').style.display = 'none';
        document.getElementById('assetKanbanView').style.display = 'flex';
        renderKanban();
    }
}

function renderKanban() {
    const container = document.getElementById('assetKanbanView');
    container.innerHTML = '';
    const columns = [
        { id: 'Em Uso', label: 'Em Uso', class: 'col-uso' },
        { id: 'Estoque', label: 'Estoque', class: 'col-estoque' },
        { id: 'Manutenção', label: 'Manutenção', class: 'col-manut' },
        { id: 'Descarte', label: 'Descarte', class: 'col-descarte' }
    ];
    const filterText = document.getElementById('searchInput').value.toLowerCase();
    const filterType = document.getElementById('typeFilter').value;
    const filterSector = document.getElementById('sectorFilter').value;

    columns.forEach(col => {
        const items = inventoryData.filter(item => {
            const statusItem = (item.status || '').toLowerCase();
            const statusCol = col.id.toLowerCase();
            if (statusCol === 'manutenção') { if (!statusItem.includes('manut') && !statusItem.includes('avaria')) return false; } 
            else { if (!statusItem.includes(statusCol)) return false; }
            const search = `${item.hostname} ${item.patrimonio} ${item.usuario} ${item.setor}`.toLowerCase();
            if (filterText && !search.includes(filterText)) return false;
            if (filterType && item.tipo !== filterType) return false;
            if (filterSector && item.setor !== filterSector) return false;
            return true;
        });

        const colDiv = document.createElement('div');
        colDiv.className = `kanban-column ${col.class}`;
        colDiv.innerHTML = `<div class="kanban-header"><span>${col.label}</span><span class="kanban-count">${items.length}</span></div><div class="kanban-body" ondrop="drop(event, '${col.id}')" ondragover="allowDrop(event)"></div>`;
        const bodyDiv = colDiv.querySelector('.kanban-body');

        items.forEach(item => {
            const card = document.createElement('div'); card.className = 'kanban-card'; card.draggable = true; card.ondragstart = (ev) => drag(ev, item.id);
            let icon = 'ph-desktop'; if(item.tipo === 'Notebook') icon = 'ph-laptop'; if(item.tipo === 'Celular') icon = 'ph-device-mobile';
            
            // --- PROTEÇÃO XSS APLICADA AQUI ---
            card.innerHTML = `<span class="k-tag">${escapeHTML(item.patrimonio)}</span>
            <div class="k-title"><i class="ph-bold ${icon}"></i> ${escapeHTML(item.hostname)}</div>
            <div class="k-desc">${escapeHTML(item.marca)} ${escapeHTML(item.modelo)}</div>
            <div class="k-footer">
                <div class="k-user">
                    <div class="k-avatar">${escapeHTML((item.usuario||'U').substring(0,1))}</div>
                    ${escapeHTML(item.usuario || 'Sem usuário')}
                </div>
                <button class="btn-outline" style="padding:2px 6px; font-size:14px;" onclick="window.editItem(${inventoryData.indexOf(item)})"><i class="ph-bold ph-pencil-simple"></i></button>
            </div>`;
            bodyDiv.appendChild(card);
        });
        container.appendChild(colDiv);
    });
}

function allowDrop(ev) { ev.preventDefault(); ev.currentTarget.classList.add('drag-over'); }
document.addEventListener('dragleave', (ev) => { if (ev.target.classList.contains('kanban-body')) { ev.target.classList.remove('drag-over'); } });
function drag(ev, id) { ev.dataTransfer.setData("text", id); }

async function drop(ev, newStatus) {
    ev.preventDefault(); ev.currentTarget.classList.remove('drag-over');
    const id = parseInt(ev.dataTransfer.getData("text"));
    const item = inventoryData.find(i => i.id === id);
    if (item && !item.status.toLowerCase().includes(newStatus.toLowerCase())) {
        if(confirm(`Mover ${item.hostname} para ${newStatus}?`)) {
            item.status = newStatus;
            try { 
                await fetch('/api/equipamentos', { 
                    method: 'POST', 
                    headers: getAuthHeaders(), // HEADER SEGURO
                    body: JSON.stringify({ ...item }) 
                });
                if(currentAssetView === 'table') renderTable(); else renderKanban(); 
                showToast(`Movido para ${newStatus}`, 'success'); 
                updateStats(); renderCharts();
            } catch (e) { showToast("Erro", 'error'); }
        }
    }
}

function highlightError(elementId) {
    const el = document.getElementById(elementId);
    if(el) { el.classList.add('input-error'); el.focus(); setTimeout(() => { el.classList.remove('input-error'); }, 500); }
}
function stringToColor(str) {
    let hash = 0; for (let i = 0; i < str.length; i++) { hash = str.charCodeAt(i) + ((hash << 5) - hash); }
    const c = (hash & 0x00FFFFFF).toString(16).toUpperCase(); return '#' + "00000".substring(0, 6 - c.length) + c;
}
function applyPermissions(role) { document.body.classList.remove('role-admin', 'role-avancado', 'role-leitor'); document.body.classList.add('role-' + role); }
function filterCard(type) {
    switchTab('assets');
    setTimeout(() => {
        activeCardFilter = (activeCardFilter === type) ? null : type;
        if(currentAssetView === 'table') renderTable(); else renderKanban();
        if(activeCardFilter) showToast(`Filtrando por: ${type.toUpperCase()}`);
    }, 100);
}

function renderTable() {
    const tbody = document.getElementById('tableBody'); if(!tbody) return; 
    tbody.innerHTML = '';
    const filterText = document.getElementById('searchInput').value.toLowerCase();
    const filterType = document.getElementById('typeFilter').value;
    const filterSector = document.getElementById('sectorFilter').value;

    inventoryData.forEach((item, index) => {
        const search = `${item.hostname} ${item.patrimonio} ${item.usuario} ${item.setor}`.toLowerCase();
        if (filterText && !search.includes(filterText)) return;
        if (filterType && item.tipo !== filterType) return;
        if (filterSector && item.setor !== filterSector) return;
        if (activeCardFilter === 'notebook' && !item.tipo.toLowerCase().includes('notebook')) return;
        if (activeCardFilter === 'mobile' && !['celular', 'tablet'].includes(item.tipo.toLowerCase())) return;
        if (activeCardFilter === 'stock' && !item.status.toLowerCase().includes('estoque')) return;
        if (activeCardFilter === 'issue' && !['manutenção', 'avaria', 'manutencao', 'descarte', 'com avarias'].some(s => item.status.toLowerCase().includes(s))) return;

        let badgeClass = 'badge-ok'; let badgeIcon = '<i class="ph-bold ph-check-circle"></i>'; const st = (item.status || '').toLowerCase();
        if (st.includes('manut') || st.includes('avaria')) { badgeClass = 'badge-error'; badgeIcon = '<i class="ph-bold ph-wrench"></i>'; } 
        else if (st.includes('descarte')) { badgeClass = 'badge-neutral'; badgeIcon = '<i class="ph-bold ph-trash"></i>'; } 
        else if (st.includes('estoque')) { badgeClass = 'badge-warn'; badgeIcon = '<i class="ph-bold ph-package"></i>'; } 
        else if (st.includes('uso')) { badgeClass = 'badge-ok'; badgeIcon = '<i class="ph-bold ph-user"></i>'; }

        const row = document.createElement('tr');
        // --- PROTEÇÃO XSS APLICADA AQUI ---
        row.innerHTML = `
        <td><span class="badge ${badgeClass}">${badgeIcon} ${escapeHTML(item.status)}</span></td>
        <td><b>${escapeHTML(item.patrimonio)}</b></td>
        <td>${escapeHTML(item.hostname)}</td>
        <td>${escapeHTML(item.tipo)}</td>
        <td>${escapeHTML(item.marca || '')} ${escapeHTML(item.modelo || '')}</td>
        <td>${escapeHTML(item.setor)}</td>
        <td>${escapeHTML(item.usuario)}</td>
        <td class="write-permission">
            <div class="action-buttons">
                <button class="btn-outline" onclick="window.openHistory(${index})" title="Histórico"><i class="ph-bold ph-clock-counter-clockwise"></i></button>
                <button class="btn-outline" onclick="window.printTermo(${index})" title="Entrega"><i class="ph-bold ph-printer"></i></button>
                <button class="btn-outline" onclick="window.printDevolucao(${index})" title="Devolução"><i class="ph-bold ph-arrow-u-up-left"></i></button>
                <button class="btn-outline" onclick="window.editItem(${index})" title="Editar"><i class="ph-bold ph-pencil-simple"></i></button>
                <button class="btn-outline" onclick="window.deleteItem(${index})" style="color:red;border-color:red;" title="Excluir"><i class="ph-bold ph-trash"></i></button>
            </div>
        </td>`;
        tbody.appendChild(row);
    });
}

function showToast(msg, type = 'info') {
    const x = document.getElementById("toast"); let icon = '<i class="ph-bold ph-info"></i>';
    if(type === 'success') icon = '<i class="ph-bold ph-check-circle"></i>'; if(type === 'error') icon = '<i class="ph-bold ph-warning-circle"></i>';
    x.innerHTML = `${icon} <span>${msg}</span>`; x.className = `show ${type}`; setTimeout(() => { x.className = x.className.replace(`show ${type}`, ""); }, 3000);
}

function animateValue(obj, start, end, duration) {
    if (!obj) return;
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        const easeOutQuad = 1 - (1 - progress) * (1 - progress);
        obj.innerHTML = Math.floor(easeOutQuad * (end - start) + start);
        if (progress < 1) {
            window.requestAnimationFrame(step);
        } else {
            obj.innerHTML = end;
        }
    };
    window.requestAnimationFrame(step);
}

async function carregarDadosDoServidor() {
    const tbody = document.getElementById('tableBody');
    if(tbody && currentAssetView === 'table') { 
        tbody.innerHTML = ''; 
        for(let i=0; i<5; i++) tbody.innerHTML += `<tr><td><div class="skeleton skeleton-text"></div></td><td><div class="skeleton skeleton-text"></div></td><td><div class="skeleton skeleton-text"></div></td><td><div class="skeleton skeleton-text"></div></td><td><div class="skeleton skeleton-text"></div></td><td><div class="skeleton skeleton-text"></div></td><td><div class="skeleton skeleton-text"></div></td><td><div class="skeleton skeleton-text"></div></td></tr>`; 
    }
    
    ['totalCount', 'notebookCount', 'mobileCount', 'stockCount', 'issueCount'].forEach(id => {
        const el = document.getElementById(id);
        if(el) el.innerHTML = '<div class="skeleton" style="height:24px; width:50px;"></div>';
    });

    try {
        // GET SEGURO
        const res = await fetch('/api/equipamentos', { headers: getAuthHeaders() });
        if(!res.ok) throw new Error("Erro API");
        inventoryData = await res.json();
        
        if(currentAssetView === 'table') renderTable(); else renderKanban();
        updateStats(); 
        renderCharts(); 
    } catch (e) { showToast("Erro conexão 🔴", 'error'); }
}

function renderCharts() {
    const ctx1 = document.getElementById('chartType');
    const ctx2 = document.getElementById('chartStatus');
    if(!ctx1 || !ctx2) return; 

    const types = {}; 
    inventoryData.forEach(i => { const t = i.tipo || 'Outros'; types[t] = (types[t] || 0) + 1; });
    
    const statusData = { 'Em Uso': 0, 'Estoque': 0, 'Manutenção': 0, 'Outros': 0 };
    inventoryData.forEach(i => { 
        const s = (i.status || '').toLowerCase(); 
        if(s.includes('uso')) statusData['Em Uso']++; 
        else if(s.includes('estoque')) statusData['Estoque']++; 
        else if(s.includes('manut') || s.includes('avaria')) statusData['Manutenção']++; 
        else statusData['Outros']++; 
    });
    
    const isDark = !document.body.classList.contains('light-mode'); 
    const colorText = isDark ? '#94a3b8' : '#4b5563';
    
    if(myChart1) myChart1.destroy(); 
    if(myChart2) myChart2.destroy();
    
    const ctx1Context = ctx1.getContext('2d');
    const grad1 = ctx1Context.createLinearGradient(0, 0, 0, 400);
    grad1.addColorStop(0, 'rgba(59, 130, 246, 0.8)'); grad1.addColorStop(1, 'rgba(59, 130, 246, 0.2)');
    
    const grad2 = ctx1Context.createLinearGradient(0, 0, 0, 400);
    grad2.addColorStop(0, 'rgba(168, 85, 247, 0.8)'); grad2.addColorStop(1, 'rgba(168, 85, 247, 0.2)');

    const grad3 = ctx1Context.createLinearGradient(0, 0, 0, 400);
    grad3.addColorStop(0, 'rgba(249, 115, 22, 0.8)'); grad3.addColorStop(1, 'rgba(249, 115, 22, 0.2)');

    myChart1 = new Chart(ctx1, { 
        type: 'doughnut', 
        data: { 
            labels: Object.keys(types), 
            datasets: [{ 
                data: Object.values(types), 
                backgroundColor: [grad1, grad2, grad3, '#10b981', '#64748b'], 
                borderWidth: 0,
                hoverOffset: 10
            }] 
        }, 
        options: { 
            responsive: true, 
            maintainAspectRatio: false, 
            plugins: { legend: { position: 'right', labels: { color: colorText, font: { size: 11 } } } },
            animation: { animateScale: true, animateRotate: true }
        } 
    });

    const ctx2Context = ctx2.getContext('2d');
    const gradStatusOk = ctx2Context.createLinearGradient(0,0,0,400); gradStatusOk.addColorStop(0, '#4ade80'); gradStatusOk.addColorStop(1, 'rgba(74, 222, 128, 0.2)');
    const gradStatusWarn = ctx2Context.createLinearGradient(0,0,0,400); gradStatusWarn.addColorStop(0, '#3b82f6'); gradStatusWarn.addColorStop(1, 'rgba(59, 130, 246, 0.2)');
    const gradStatusErr = ctx2Context.createLinearGradient(0,0,0,400); gradStatusErr.addColorStop(0, '#f87171'); gradStatusErr.addColorStop(1, 'rgba(248, 113, 113, 0.2)');

    myChart2 = new Chart(ctx2, { 
        type: 'bar', 
        data: { 
            labels: Object.keys(statusData), 
            datasets: [{ 
                label: 'Quantidade', 
                data: Object.values(statusData), 
                backgroundColor: [gradStatusOk, gradStatusWarn, gradStatusErr, '#94a3b8'], 
                borderRadius: 6 
            }] 
        }, 
        options: { 
            responsive: true, 
            maintainAspectRatio: false, 
            scales: { 
                y: { beginAtZero: true, grid: { color: isDark ? '#334155' : '#e2e8f0' }, ticks: { color: colorText } }, 
                x: { grid: { display: false }, ticks: { color: colorText } } 
            }, 
            plugins: { legend: { display: false } },
            animation: { duration: 1500, easing: 'easeOutQuart' }
        } 
    });
}

async function loadLogs() {
    try {
        const res = await fetch('/api/logs', { headers: getAuthHeaders() });
        if(!res.ok) return;
        const logs = await res.json();
        const tbody = document.getElementById('logsTableBody'); if(!tbody) return;
        tbody.innerHTML = '';
        logs.forEach(log => {
            const data = new Date(log.data).toLocaleString('pt-BR');
            tbody.innerHTML += `<tr><td style="padding:10px;border-bottom:1px solid var(--border);font-size:12px;">${data}</td><td style="padding:10px;border-bottom:1px solid var(--border);font-weight:bold;">${escapeHTML(log.usuario)}</td><td style="padding:10px;border-bottom:1px solid var(--border);">${escapeHTML(log.acao)}</td><td style="padding:10px;border-bottom:1px solid var(--border);color:var(--text-muted);">${escapeHTML(log.detalhe)}</td></tr>`;
        });
    } catch(e) {}
}

async function loadUsers() {
    try {
        const res = await fetch('/api/usuarios', { headers: getAuthHeaders() });
        usersData = await res.json();
        renderUsers();
    } catch (e) { showToast("Erro ao carregar usuários", "error"); }
}

function renderUsers() {
    const grid = document.getElementById('usersGrid'); if(!grid) return;
    grid.innerHTML = '';
    const term = document.getElementById('searchUsers').value.toLowerCase();
    const filteredUsers = usersData.filter(u => u.login.toLowerCase().includes(term));

    filteredUsers.forEach(u => {
        const isMe = u.login === sessionStorage.getItem('userName');
        const initials = u.login.substring(0,2).toUpperCase();
        let roleLabel = u.nivel, roleBg = 'var(--bg-body)', roleColor = 'var(--text-muted)';
        if(u.nivel === 'admin') { roleLabel = 'Administrador'; roleBg = 'rgba(16, 185, 129, 0.1)'; roleColor = '#10b981'; } 
        else if(u.nivel === 'avancado') { roleLabel = 'Avançado'; roleBg = 'rgba(59, 130, 246, 0.1)'; roleColor = '#3b82f6'; } 
        else { roleLabel = 'Leitor'; roleBg = 'rgba(245, 158, 11, 0.1)'; roleColor = '#f59e0b'; }
        
        const avatarColor = stringToColor(u.login);
        const card = document.createElement('div'); card.className = 'settings-card';
        card.style.cssText = "display: flex; flex-direction: column; align-items: center; text-align: center; padding: 30px; transition: all 0.2s ease; position: relative; border-top: 4px solid " + roleColor;
        
        // --- PROTEÇÃO XSS APLICADA AQUI ---
        card.innerHTML = `<div style="width: 70px; height: 70px; background: ${avatarColor}; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: bold; margin-bottom: 15px; border: 4px solid var(--bg-surface); box-shadow: 0 5px 15px rgba(0,0,0,0.2);">${escapeHTML(initials)}</div>
        <h3 style="margin: 0 0 5px 0; font-size: 18px; color: var(--text-main);">${escapeHTML(u.login)}</h3>
        <span style="background: ${roleBg}; color: ${roleColor}; padding: 5px 15px; border-radius: 20px; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 25px;">${escapeHTML(roleLabel)}</span>
        <div style="display: flex; gap: 10px; width: 100%; justify-content: center;">
            <button onclick="window.editUser(${u.id}, '${escapeHTML(u.login)}', '${u.nivel}')" class="btn-outline" style="flex: 1; justify-content: center; font-size: 12px;" title="Editar Acesso"><i class="ph-bold ph-pencil-simple"></i> Editar</button>
            ${!isMe ? `<button onclick="window.deleteUser(${u.id})" class="btn-outline" style="flex: 1; justify-content: center; color: #ef4444; border-color: rgba(239, 68, 68, 0.3); font-size: 12px;" title="Remover Usuário"><i class="ph-bold ph-trash"></i> Excluir</button>` : ''}
        </div>`;
        grid.appendChild(card);
    });
}

async function loadPerifericos() {
    const res = await fetch('/api/perifericos', { headers: getAuthHeaders() });
    perifericosData = await res.json();
    renderPerifericos();
}

function renderPerifericos() {
    const grid = document.getElementById('gridPerifericos'); grid.innerHTML = '';
    const isAdmin = sessionStorage.getItem('userRole') === 'admin';
    const term = document.getElementById('searchPerifericos').value.toLowerCase();

    const filteredItems = perifericosData.filter(i => i.nome.toLowerCase().includes(term) || i.tipo.toLowerCase().includes(term));

    filteredItems.forEach(item => {
        let borderClass = 'border-green';
        if(item.quantidade < 5) borderClass = 'border-red';
        const card = document.createElement('div'); card.className = `settings-card ${borderClass}`;
        card.style.cssText = "position:relative; border-left: 5px solid " + (item.quantidade < 5 ? "#f87171" : "#4ade80");
        let adminButtons = '';
        if (isAdmin) { 
            // --- PROTEÇÃO XSS NOS BOTÕES ---
            adminButtons = `<div style="position:absolute; top:10px; right:10px; display:flex; gap:5px;"><button class="btn-outline" style="padding:4px 8px; font-size:12px;" onclick="abrirEditPeriferico(${item.id}, '${escapeHTML(item.nome)}', '${escapeHTML(item.tipo)}')" title="Editar"><i class="ph-bold ph-pencil-simple"></i></button><button class="btn-outline" style="padding:4px 8px; font-size:12px; color:#f87171; border-color:#f87171;" onclick="deletarPeriferico(${item.id})" title="Excluir"><i class="ph-bold ph-trash"></i></button></div>`; 
        }
        
        // --- PROTEÇÃO XSS APLICADA AQUI ---
        card.innerHTML = `${adminButtons}
        <div style="display:flex; justify-content:space-between; align-items:start; margin-top:${isAdmin ? '20px' : '0'};">
            <div>
                <span style="font-size:11px; text-transform:uppercase; color:var(--text-muted);">${escapeHTML(item.tipo)}</span>
                <h3 style="margin:5px 0; font-size:16px;">${escapeHTML(item.nome)}</h3>
            </div>
            <div style="text-align:right;">
                <span style="font-size:24px; font-weight:bold;">${item.quantidade}</span>
                <div style="font-size:10px; color:var(--text-muted);">em estoque</div>
            </div>
        </div>
        <div style="display:flex; gap:5px; margin-top:15px;">
            <button class="btn-outline write-permission" style="flex:1; justify-content:center; border-color:#10b981; color:#10b981;" onclick="abrirAddEstoque(${item.id}, '${escapeHTML(item.nome)}')" title="Adicionar Estoque"><i class="ph-bold ph-plus"></i></button>
            <button class="btn-outline" style="flex:1; justify-content:center;" onclick="abrirDetalhesPerif(${item.id}, '${escapeHTML(item.nome)}')" title="Histórico e Devolução"><i class="ph-bold ph-list-dashes"></i></button>
            <button class="btn-outline write-permission" style="flex:2; justify-content:center;" onclick="abrirEntrega(${item.id}, '${escapeHTML(item.nome)}')" title="Entregar Item"><i class="ph-bold ph-hand-giving"></i> Entregar</button>
        </div>`;
        grid.appendChild(card);
    });
}

window.openModalPeriferico = () => document.getElementById('modalPeriferico').style.display = 'flex';
window.savePeriferico = async () => {
    const nome = document.getElementById('p_nome').value, tipo = document.getElementById('p_tipo').value, qtd = document.getElementById('p_qtd').value;
    if(!nome) return highlightError('p_nome'); if(!tipo) return highlightError('p_tipo');
    await fetch('/api/perifericos', { 
        method: 'POST', 
        headers: getAuthHeaders(), 
        body: JSON.stringify({ nome, tipo, quantidade: qtd }) 
    });
    document.getElementById('modalPeriferico').style.display = 'none'; showToast("Item cadastrado!", 'success'); loadPerifericos();
}

window.abrirEditPeriferico = (id, nome, tipo) => { document.getElementById('edit_p_id').value = id; document.getElementById('edit_p_nome').value = nome; document.getElementById('edit_p_tipo').value = tipo; document.getElementById('modalEditPeriferico').style.display = 'flex'; }
window.confirmarEditPeriferico = async () => {
    const id = document.getElementById('edit_p_id').value, nome = document.getElementById('edit_p_nome').value, tipo = document.getElementById('edit_p_tipo').value;
    if(!nome) return highlightError('edit_p_nome'); if(!tipo) return highlightError('edit_p_tipo');
    await fetch(`/api/perifericos/${id}`, { 
        method: 'PUT', 
        headers: getAuthHeaders(), 
        body: JSON.stringify({ nome, tipo }) 
    });
    document.getElementById('modalEditPeriferico').style.display = 'none'; showToast("Atualizado!", 'success'); loadPerifericos();
}

window.deletarPeriferico = async (id) => { 
    if(confirm("Excluir item?")) { 
        await fetch(`/api/perifericos/${id}`, { method: 'DELETE', headers: getAuthHeaders() }); 
        showToast("Excluído!", 'success'); loadPerifericos(); 
    } 
}

window.abrirEntrega = (id, nome) => { currentPerifId = id; document.getElementById('nomeItemEntrega').innerText = "Item: " + nome; document.getElementById('modalEntregaPerif').style.display = 'flex'; }
window.confirmarEntrega = async () => {
    const user = document.getElementById('usuarioRecebedor').value;
    if(!user) return highlightError('usuarioRecebedor');
    await fetch('/api/perifericos/entrega', { 
        method: 'POST', 
        headers: getAuthHeaders(), 
        body: JSON.stringify({ periferico_id: currentPerifId, usuario: user }) 
    });
    showToast("Sucesso!", 'success'); document.getElementById('modalEntregaPerif').style.display = 'none'; document.getElementById('usuarioRecebedor').value = ''; loadPerifericos();
}

window.abrirAddEstoque = (id, nome) => { currentPerifId = id; document.getElementById('nomeItemAdd').innerText = "Item: " + nome; document.getElementById('modalAddEstoque').style.display = 'flex'; }
window.confirmarAddEstoque = async () => {
    const qtd = document.getElementById('qtdAddEstoque').value;
    await fetch('/api/perifericos/adicionar', { 
        method: 'POST', 
        headers: getAuthHeaders(), 
        body: JSON.stringify({ periferico_id: currentPerifId, quantidade: qtd }) 
    });
    showToast("Atualizado!", 'success'); document.getElementById('modalAddEstoque').style.display = 'none'; loadPerifericos();
}

window.abrirDetalhesPerif = async (id, nome) => {
    document.getElementById('tituloDetalhesPerif').innerText = nome; document.getElementById('modalDetalhesPerif').style.display = 'flex';
    const divUso = document.getElementById('listaEmUso'), divHist = document.getElementById('listaHistoricoPerif'); divUso.innerHTML = '...'; divHist.innerHTML = '';
    const res = await fetch(`/api/perifericos/${id}/detalhes`, { headers: getAuthHeaders() }), data = await res.json();
    divUso.innerHTML = '';
    if(data.em_uso.length === 0) divUso.innerHTML = '<div style="color:var(--text-muted); font-size:12px;">Ninguém utilizando.</div>';
    data.em_uso.forEach(u => { divUso.innerHTML += `<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border);"><div><strong>${escapeHTML(u.usuario)}</strong> <span style="font-size:11px; color:var(--text-muted);">desde ${new Date(u.data).toLocaleDateString()}</span></div><button class="btn-outline write-permission" style="color:blue; border-color:blue; font-size:11px;" onclick="devolverPeriferico(${u.id}, ${u.periferico_id})">Receber</button></div>`; });
    data.historico.forEach(h => { 
        let cor = 'var(--text-main)', icone = '🔹';
        if(h.tipo==='entrada'){cor='#10b981';icone='➕';} if(h.tipo==='saida'){cor='#f87171';icone='➖';} if(h.tipo==='devolucao'){cor='#3b82f6';icone='↩️';}
        divHist.innerHTML += `<div style="font-size:12px; padding:6px 0; border-bottom:1px dashed var(--border); display:flex; justify-content:space-between;"><span>${new Date(h.data).toLocaleString()}</span><span style="color:${cor}; font-weight:bold;">${icone} (${h.quantidade})</span><span>${escapeHTML(h.tecnico||'Sistema')} ${h.usuario_destino?'⮕ '+escapeHTML(h.usuario_destino):''}</span></div>`;
    });
}

window.devolverPeriferico = async (usoId, perifId) => { 
    if(!confirm("Receber item?")) return; 
    await fetch('/api/perifericos/devolver', { 
        method: 'POST', 
        headers: getAuthHeaders(), 
        body: JSON.stringify({ uso_id: usoId, periferico_id: perifId }) 
    }); 
    showToast("Devolvido!", 'success'); document.getElementById('modalDetalhesPerif').style.display = 'none'; loadPerifericos(); 
}

// Manutenção e Assets
window.toggleMobileFields = () => { const type = document.getElementById('f_tipo').value.toLowerCase(); const isMobile = type.includes('celular') || type.includes('tablet'); document.querySelectorAll('.mobile-only').forEach(f => f.style.display = isMobile ? 'block' : 'none'); }
window.mascaraCelular = (obj) => { let v = obj.value.replace(/\D/g, "").replace(/^(\d{2})(\d)/g, "($1) $2").replace(/(\d)(\d{4})$/, "$1-$2"); obj.value = v; }

async function saveEquip(e) {
    e.preventDefault(); const index = parseInt(document.getElementById('editIndex').value), patri = document.getElementById('f_patrimonio').value, host = document.getElementById('f_computador').value;
    if(!patri) return highlightError('f_patrimonio'); if(!host) return highlightError('f_computador');
    const exists = inventoryData.find((item, idx) => item.patrimonio === patri && idx !== index); if(exists) { showToast("Patrimônio existe!", 'error'); return highlightError('f_patrimonio'); }
    const newItem = { status: document.getElementById('f_status').value, patrimonio: patri, hostname: host, tipo: document.getElementById('f_tipo').value, marca: document.getElementById('f_marca').value, modelo: document.getElementById('f_modelo').value, serial: document.getElementById('f_serial').value, setor: document.getElementById('f_setor').value, usuario: document.getElementById('f_usuario').value, cpu: document.getElementById('f_cpu').value, ram: document.getElementById('f_ram').value, disk: document.getElementById('f_disk').value, obs: document.getElementById('f_obs').value, numero: document.getElementById('f_numero').value, imei: document.getElementById('f_imei').value };
    if(index !== -1) newItem.id = inventoryData[index].id;
    try { 
        const res = await fetch('/api/equipamentos', { 
            method: 'POST', 
            headers: getAuthHeaders(), 
            body: JSON.stringify(newItem) 
        }); 
        if(res.ok) { closeModal(); carregarDadosDoServidor(); showToast("Salvo!", 'success'); loadLogs(); } 
    } catch(e) { showToast("Erro!", 'error'); }
}

window.openModal = () => { document.getElementById('equipForm').reset(); document.getElementById('editIndex').value = '-1'; document.getElementById('f_status').value = 'Em Uso'; toggleMobileFields(); document.getElementById('modalOverlay').style.display = 'flex'; }
window.closeModal = () => document.getElementById('modalOverlay').style.display = 'none';
window.editItem = (index) => {
    const item = inventoryData[index]; document.getElementById('editIndex').value = index; document.getElementById('modalTitle').innerText = 'Editar: ' + item.hostname;
    document.getElementById('f_status').value = (item.status === 'OK') ? 'Em Uso' : item.status; document.getElementById('f_patrimonio').value = item.patrimonio; document.getElementById('f_computador').value = item.hostname; document.getElementById('f_tipo').value = item.tipo; document.getElementById('f_marca').value = item.marca; document.getElementById('f_modelo').value = item.modelo; document.getElementById('f_serial').value = item.serial; document.getElementById('f_setor').value = item.setor; document.getElementById('f_usuario').value = item.usuario; document.getElementById('f_cpu').value = item.cpu; document.getElementById('f_ram').value = item.ram; document.getElementById('f_disk').value = item.disk; document.getElementById('f_obs').value = item.obs; document.getElementById('f_numero').value = item.numero||''; document.getElementById('f_imei').value = item.imei||'';
    toggleMobileFields(); document.getElementById('modalOverlay').style.display = 'flex';
}
window.deleteItem = async (index) => { 
    if(confirm("Excluir?")) { 
        await fetch(`/api/equipamentos/${inventoryData[index].id}`, { method: 'DELETE', headers: getAuthHeaders() }); 
        carregarDadosDoServidor(); showToast("Excluído", 'success'); loadLogs(); 
    } 
}
function exportarCSV() { if (inventoryData.length===0) return showToast("Vazio", 'error'); let csv = "data:text/csv;charset=utf-8,Status;Patrimonio;Hostname;Tipo;Marca;Modelo;Setor;Usuario;Serial;CPU;RAM;Disco;Numero;IMEI;Obs\n"; inventoryData.forEach(r => { csv += [r.status,r.patrimonio,r.hostname,r.tipo,r.marca,r.modelo,r.setor,r.usuario,r.serial,r.cpu,r.ram,r.disk,r.numero,r.imei,r.obs].map(e=>(e||'').toString().replace(/\n/g," ").replace(/"/g,'""')).map(e=>`"${e}"`).join(";") + "\n"; }); const link = document.createElement("a"); link.href = encodeURI(csv); link.download = "inventario.csv"; link.click(); showToast("Baixado!", 'success'); }
window.switchTab = (tab) => {
    ['dashboard','assets','perifericos','users','settings','wiki'].forEach(t => document.getElementById('view'+t.charAt(0).toUpperCase()+t.slice(1)).style.display = (tab===t)?'block':'none');
    ['linkDash','linkAssets','linkPerif','linkUsers','linkConfig','linkWiki'].forEach(l => { const el = document.getElementById(l); if(el) el.classList.remove('active'); });
    if(tab==='dashboard') document.getElementById('linkDash').classList.add('active'); 
    if(tab==='assets') document.getElementById('linkAssets').classList.add('active'); 
    if(tab==='perifericos') document.getElementById('linkPerif').classList.add('active'); 
    if(tab==='users') {
        document.getElementById('linkUsers')?.classList.add('active');
        loadUsers(); 
    } 
    if(tab==='settings') document.getElementById('linkConfig').classList.add('active');
    if(tab==='wiki') { document.getElementById('linkWiki').classList.add('active'); loadWiki(); }

    if(tab==='perifericos') loadPerifericos();
}
window.toggleTheme = () => { document.body.classList.toggle('light-mode'); localStorage.setItem('theme', document.body.classList.contains('light-mode') ? 'light' : 'dark'); }
function checkTheme() { if (localStorage.getItem('theme') === 'light') { document.body.classList.add('light-mode'); document.getElementById('themeToggle').checked = true; } }
function updateStats() { 
    const c = (fn) => inventoryData.filter(fn).length; 
    animateValue(document.getElementById('totalCount'), 0, inventoryData.length, 1000);
    animateValue(document.getElementById('notebookCount'), 0, c(i=>(i.tipo||'').toLowerCase().includes('notebook')), 1000);
    animateValue(document.getElementById('mobileCount'), 0, c(i=>(i.tipo||'').toLowerCase().includes('celular')||(i.tipo||'').toLowerCase().includes('tablet')), 1000);
    animateValue(document.getElementById('stockCount'), 0, c(i=>(i.status||'').toLowerCase().includes('estoque')), 1000);
    animateValue(document.getElementById('issueCount'), 0, c(i=>(i.status||'').toLowerCase().includes('manut')||(i.status||'').toLowerCase().includes('avaria')), 1000);
}

// Users
window.openNewUserModal = () => { document.getElementById('create_user_login').value = ''; document.getElementById('create_user_pass').value = ''; document.getElementById('modalNewUser').style.display = 'flex'; }
window.createUser = async () => {
    const login = document.getElementById('create_user_login').value, pass = document.getElementById('create_user_pass').value, role = document.getElementById('create_user_role').value;
    if(!login) return highlightError('create_user_login'); if(!pass) return highlightError('create_user_pass');
    try { 
        const res = await fetch('/api/usuarios', { 
            method: 'POST', 
            headers: getAuthHeaders(), 
            body: JSON.stringify({ login, senha: pass, nivel: role }) 
        }); 
        if(res.ok) { showToast("Criado!", 'success'); document.getElementById('modalNewUser').style.display = 'none'; loadUsers(); loadLogs(); } else showToast("Erro!", 'error'); 
    } catch(e) { showToast("Erro!", 'error'); }
}
window.editUser = (id, l, r) => { document.getElementById('edit_user_id').value = id; document.getElementById('edit_user_login').value = l; document.getElementById('edit_user_pass').value = ''; document.getElementById('edit_user_role').value = r; document.getElementById('userModalOverlay').style.display = 'flex'; }
window.closeUserModal = () => document.getElementById('userModalOverlay').style.display = 'none';
window.saveUserEdit = async (e) => { 
    e.preventDefault(); const id = document.getElementById('edit_user_id').value, pass = document.getElementById('edit_user_pass').value, role = document.getElementById('edit_user_role').value; 
    await fetch(`/api/usuarios/${id}`, { 
        method: 'PUT', 
        headers: getAuthHeaders(), 
        body: JSON.stringify({ senha: pass, nivel: role }) 
    }); 
    showToast("Atualizado!", 'success'); closeUserModal(); loadUsers(); loadLogs(); 
}
window.deleteUser = async (id) => { 
    if(confirm("Excluir?")) { 
        await fetch(`/api/usuarios/${id}`, { method: 'DELETE', headers: getAuthHeaders() }); 
        loadUsers(); showToast("Excluído", 'success'); loadLogs(); 
    } 
}

// Timeline Visual
window.openHistory = (index) => { const item = inventoryData[index]; currentEquipId = item.id; document.getElementById('historyTitle').innerText = 'Histórico: ' + item.hostname; document.getElementById('historyModalOverlay').style.display = 'flex'; loadMaintenanceHistory(item.id); }
window.closeHistoryModal = () => document.getElementById('historyModalOverlay').style.display = 'none';
async function loadMaintenanceHistory(id) {
    const list = document.getElementById('historyList'); list.innerHTML = '<div style="padding:20px;text-align:center;"><div class="skeleton skeleton-text" style="width:50%;height:20px;"></div><br><div class="skeleton skeleton-text"></div></div>';
    try {
        const res = await fetch(`/api/manutencoes/${id}`, { headers: getAuthHeaders() }), history = await res.json();
        list.innerHTML = '';
        if(history.length===0) { list.innerHTML = `<div style="text-align:center;padding:30px;color:var(--text-muted);"><i class="ph ph-clock-counter-clockwise" style="font-size:32px;margin-bottom:10px;display:block;"></i><p>Nenhum registro histórico.</p></div>`; return; }
        const tl = document.createElement('div'); tl.className = 'timeline';
        history.forEach(h => {
            let type = 't-type-sistema', icon = 'ph-info';
            const d = (h.descricao||'').toLowerCase();
            if(d.includes('criou')||d.includes('cadastrado')){type='t-type-criacao';icon='ph-star';} else if(d.includes('editou')||d.includes('alterações')){type='t-type-edicao';icon='ph-pencil-simple';} else if(d.includes('manut')||d.includes('concertado')){type='t-type-manutencao';icon='ph-wrench';}
            const dateStr = new Date(h.data).toLocaleString('pt-BR', {day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
            tl.innerHTML += `<div class="timeline-item ${type}"><div class="timeline-date"><i class="ph-bold ${icon}"></i> ${dateStr}</div><div class="timeline-content">${escapeHTML(h.descricao)}<span class="timeline-author">Registrado por: <strong>${escapeHTML(h.tecnico||'Sistema')}</strong></span></div></div>`;
        });
        list.appendChild(tl);
    } catch(e){ list.innerHTML='<p style="text-align:center;color:#ef4444;">Erro ao carregar.</p>'; }
}
window.addMaintenance = async () => {
    const d = document.getElementById('hist_data').value, txt = document.getElementById('hist_desc').value; if(!d||!txt) return alert("Preencha!");
    await fetch('/api/manutencoes', { 
        method: 'POST', 
        headers: getAuthHeaders(), 
        body: JSON.stringify({ equipamento_id: currentEquipId, data: d, descricao: txt }) 
    });
    document.getElementById('hist_desc').value = ''; loadMaintenanceHistory(currentEquipId); showToast("Salvo!", 'success');
}

/* === TERMOS EDITÁVEIS DIRETO NA TELA (SEM POP-UP) === */

window.printTermo = (idx) => { 
    const i = inventoryData[idx];
    
    // Define valores padrão ou linhas para preencher
    const nomeColab = i.usuario || "__________________________________________________";
    const cpfColab = "___.___.___-__"; // Placeholder para CPF

    const w = window.open('', '', 'height=900,width=850');
    const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    
    const htmlContent = `
    <html>
    <head>
        <title>Termo de Entrega - ${escapeHTML(i.patrimonio)}</title>
        <style>
            @import url('https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap');
            body { font-family: 'Roboto', sans-serif; font-size: 12px; color: #000; margin: 0; padding: 20px; }
            
            /* Configuração A4 */
            @page { size: A4; margin: 10mm 15mm; }
            
            .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 10px; margin-bottom: 20px; }
            h1 { font-size: 18px; text-transform: uppercase; margin: 0; }
            h2 { font-size: 12px; font-weight: normal; margin: 5px 0 0; color: #555; }
            
            p { margin-bottom: 10px; line-height: 1.4; text-align: justify; }
            
            .box { border: 1px solid #999; padding: 10px; margin: 15px 0; border-radius: 4px; background: #fcfcfc; }
            .box-title { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #555; margin-bottom: 8px; display: block; letter-spacing: 1px; }
            
            .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
            .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
            
            .field { margin-bottom: 5px; }
            .field label { display: block; font-size: 9px; color: #666; font-weight: bold; text-transform: uppercase; }
            /* Estilo do campo editável */
            .field span { display: block; font-size: 13px; font-weight: 500; border-bottom: 1px dashed #ccc; padding-bottom: 2px; min-height: 16px; transition: background 0.2s; }
            
            /* Destaque visual ao passar o mouse para indicar que é editável */
            [contenteditable="true"]:hover { background-color: #fffde7; cursor: text; border-bottom-color: #999; }
            [contenteditable="true"]:focus { background-color: #fff9c4; outline: none; border-bottom: 1px solid #2563eb; }

            .legal-text { font-size: 10px; margin-top: 15px; border-top: 1px solid #eee; padding-top: 10px; }
            .legal-text li { margin-bottom: 4px; }

            .signatures { margin-top: 40px; display: grid; grid-template-columns: 1fr 1fr; gap: 50px; page-break-inside: avoid; }
            .sign-box { text-align: center; }
            .line { border-top: 1px solid #000; margin-bottom: 5px; }
            
            /* Toolbar flutuante apenas na tela */
            .toolbar { 
                position: fixed; top: 0; left: 0; right: 0; background: #333; color: white; padding: 10px 20px; 
                display: flex; justify-content: space-between; align-items: center; z-index: 999; box-shadow: 0 2px 5px rgba(0,0,0,0.3);
            }
            .btn { background: #3b82f6; color: white; border: none; padding: 8px 15px; border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 12px; }
            .btn:hover { background: #2563eb; }
            
            @media print { .no-print { display: none; } body { padding: 0; } }
        </style>
    </head>
    <body>
        <div class="toolbar no-print">
            <span style="font-size: 12px;">📝 Dica: Clique em qualquer texto pontilhado abaixo para editar antes de imprimir.</span>
            <button class="btn" onclick="window.print()">🖨️ IMPRIMIR / SALVAR</button>
        </div>
        <div class="no-print" style="height: 50px;"></div>

        <div class="header">
            <h1>Termo de Responsabilidade</h1>
            <h2>Entrega e Guarda de Ativo de T.I.</h2>
        </div>

        <p>Pelo presente instrumento, a empresa entrega ao colaborador abaixo qualificado o equipamento descrito, para uso exclusivo profissional, sob as condições estipuladas neste termo.</p>

        <div class="box">
            <span class="box-title">1. Identificação do Colaborador (Responsável)</span>
            <div class="grid-2">
                <div class="field">
                    <label>Nome Completo</label>
                    <span contenteditable="true">${escapeHTML(nomeColab)}</span>
                </div>
                <div class="field">
                    <label>CPF</label>
                    <span contenteditable="true">${escapeHTML(cpfColab)}</span>
                </div>
            </div>
            <div class="grid-2" style="margin-top: 5px;">
                <div class="field">
                    <label>Setor / Departamento</label>
                    <span contenteditable="true">${escapeHTML(i.setor || "_________________")}</span>
                </div>
                <div class="field">
                    <label>Data da Entrega</label>
                    <span contenteditable="true">${new Date().toLocaleDateString()}</span>
                </div>
            </div>
        </div>

        <div class="box">
            <span class="box-title">2. Identificação do Equipamento</span>
            <div class="grid-3">
                <div class="field">
                    <label>Tipo</label>
                    <span contenteditable="true">${escapeHTML(i.tipo)}</span>
                </div>
                <div class="field">
                    <label>Patrimônio</label>
                    <span contenteditable="true">${escapeHTML(i.patrimonio)}</span>
                </div>
                <div class="field">
                    <label>Hostname</label>
                    <span contenteditable="true">${escapeHTML(i.hostname)}</span>
                </div>
            </div>
            <div class="grid-3" style="margin-top: 5px;">
                <div class="field">
                    <label>Marca / Modelo</label>
                    <span contenteditable="true">${escapeHTML(i.marca)} ${escapeHTML(i.modelo)}</span>
                </div>
                <div class="field">
                    <label>Nº de Série / Service Tag</label>
                    <span contenteditable="true">${escapeHTML(i.serial)}</span>
                </div>
                <div class="field">
                    <label>Configuração (CPU/RAM/Disco)</label>
                    <span contenteditable="true">${escapeHTML(i.cpu || '-')} / ${escapeHTML(i.ram || '-')} / ${escapeHTML(i.disk || '-')}</span>
                </div>
            </div>
            <div class="field" style="margin-top: 5px;">
                <label>Acessórios e Observações</label>
                <span contenteditable="true">${escapeHTML(i.obs || 'Equipamento entregue com carregador original e em perfeito estado de funcionamento.')}</span>
            </div>
        </div>

        <div class="legal-text">
            <span class="box-title">3. Termos de Compromisso</span>
            <ul style="padding-left: 15px; margin-top: 5px;">
                <li>Declaro ter recebido o equipamento acima descrito em perfeitas condições de uso e conservação.</li>
                <li>Comprometo-me a utilizá-lo estritamente para fins profissionais, zelando por sua guarda e integridade.</li>
                <li>Estou ciente de que não é permitida a instalação de softwares sem licença ou não autorizados pela T.I., bem como alterações de hardware.</li>
                <li>Em caso de dano, extravio, furto ou roubo, comprometo-me a comunicar imediatamente o departamento de T.I. e apresentar o Boletim de Ocorrência quando aplicável.</li>
                <li>Autorizo, nos termos do art. 462 §1º da CLT, o desconto em folha de pagamento dos valores correspondentes a reparo ou reposição em caso de danos causados por dolo, negligência ou mau uso comprovado.</li>
                <li>Comprometo-me a devolver o equipamento imediatamente após o término do contrato de trabalho ou quando solicitado pela empresa.</li>
            </ul>
        </div>

        <p style="text-align: center; margin-top: 30px; font-size: 11px;">
            Local e Data: ______________________________, <span contenteditable="true">${today}</span>
        </p>

        <div class="signatures">
            <div class="sign-box">
                <div class="line"></div>
                <span style="font-weight:bold" contenteditable="true">${escapeHTML(nomeColab)}</span><br>
                <span style="font-size:10px">Colaborador (Assinatura)</span>
            </div>
            <div class="sign-box">
                <div class="line"></div>
                <span style="font-weight:bold">Departamento de T.I.</span><br>
                <span style="font-size:10px">Responsável pela Entrega</span>
            </div>
        </div>
    </body>
    </html>`;

    w.document.write(htmlContent);
    w.document.close();
}

/* === TERMO DE DEVOLUÇÃO (COMPACTO - 1 PÁGINA GARANTIDA) === */
window.printDevolucao = (idx) => { 
    const i = inventoryData[idx];
    
    const nomeColab = i.usuario || "__________________________________________________";
    const cpfColab = "___.___.___-__"; 
    const setorColab = i.setor || "____________________";

    const w = window.open('', '', 'height=900,width=850');
    const today = new Date().toLocaleDateString('pt-BR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    
    const htmlContent = `
    <html>
    <head>
        <title>Termo de Devolução - ${escapeHTML(i.patrimonio)}</title>
        <style>
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
            
            /* RESET TOTAL PARA CABER EM 1 PÁGINA */
            * { box-sizing: border-box; }
            body { font-family: 'Inter', sans-serif; font-size: 10px; color: #000; margin: 0; padding: 0; line-height: 1.2; }
            
            /* Configuração exata A4 sem margens extras do navegador */
            @page { size: A4; margin: 10mm 15mm 10mm 15mm; } 
            
            .container { width: 100%; max-width: 100%; }

            /* CABEÇALHO COMPACTO */
            .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 5px; margin-bottom: 10px; }
            h1 { font-size: 14px; text-transform: uppercase; margin: 0; font-weight: 800; }
            h2 { font-size: 10px; font-weight: 500; margin: 0; color: #444; text-transform: uppercase; }
            
            /* SEÇÕES */
            .section-box { border: 1px solid #000; padding: 6px 10px; margin-bottom: 8px; border-radius: 2px; }
            .section-title { font-size: 9px; font-weight: 700; text-transform: uppercase; background: #eee; display: block; padding: 2px 5px; margin: -6px -10px 5px -10px; border-bottom: 1px solid #000; }
            
            /* GRIDS */
            .row { display: flex; gap: 10px; margin-bottom: 3px; }
            .col { flex: 1; }
            .col-2 { flex: 2; }
            
            .label { display: block; font-size: 8px; color: #555; font-weight: 700; text-transform: uppercase; }
            .value { 
                display: block; font-size: 11px; font-weight: 600; color: #000; 
                border-bottom: 1px dotted #999; min-height: 14px; padding-bottom: 1px;
            }

            /* CHECKLIST LADO A LADO */
            .checklist-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-top: 5px; }
            .check-item { display: flex; align-items: center; font-size: 9px; cursor: pointer; }
            .box-check { 
                width: 10px; height: 10px; border: 1px solid #000; margin-right: 5px; 
                display: inline-flex; align-items: center; justify-content: center; font-weight: bold; font-size: 8px;
            }
            
            /* ASSINATURAS */
            .signatures { margin-top: 25px; display: flex; justify-content: space-between; gap: 30px; }
            .sign-box { flex: 1; text-align: center; }
            .sign-line { border-top: 1px solid #000; margin-bottom: 3px; }
            
            /* EDITABILIDADE */
            [contenteditable="true"]:hover { background-color: #fffde7; }
            
            /* TOOLBAR DE TELA */
            .toolbar { 
                position: fixed; top: 0; left: 0; right: 0; background: #222; color: #fff; padding: 8px; 
                display: flex; justify-content: space-between; align-items: center; z-index: 9999;
            }
            .btn { background: #2563eb; color: #fff; border: none; padding: 5px 10px; border-radius: 3px; cursor: pointer; font-size: 11px; font-weight: bold; }
            
            @media print { .no-print { display: none !important; } .container { padding-top: 0; } }
        </style>
    </head>
    <body>
        <div class="toolbar no-print">
            <span>📝 Clique nos textos para editar. Clique nos quadrados ☐ para marcar X.</span>
            <button class="btn" onclick="window.print()">IMPRIMIR AGORA</button>
        </div>
        <div class="no-print" style="height: 40px;"></div>

        <div class="container">
            <div class="header">
                <h1>Termo de Devolução de Equipamento</h1>
                <h2>Controle de Ativos de TI - Recolhimento</h2>
            </div>

            <div class="section-box">
                <span class="section-title">1. Dados do Colaborador (Devolvente)</span>
                <div class="row">
                    <div class="col-2">
                        <span class="label">Nome Completo</span>
                        <span class="value" contenteditable="true">${escapeHTML(nomeColab)}</span>
                    </div>
                    <div class="col">
                        <span class="label">CPF</span>
                        <span class="value" contenteditable="true">${escapeHTML(cpfColab)}</span>
                    </div>
                </div>
                <div class="row">
                    <div class="col">
                        <span class="label">Departamento / Setor</span>
                        <span class="value" contenteditable="true">${escapeHTML(setorColab)}</span>
                    </div>
                    <div class="col">
                        <span class="label">Data da Devolução</span>
                        <span class="value" contenteditable="true">${new Date().toLocaleDateString()}</span>
                    </div>
                </div>
            </div>

            <div class="section-box">
                <span class="section-title">2. Dados do Equipamento</span>
                <div class="row">
                    <div class="col">
                        <span class="label">Tipo</span>
                        <span class="value" contenteditable="true">${escapeHTML(i.tipo)}</span>
                    </div>
                    <div class="col">
                        <span class="label">Patrimônio</span>
                        <span class="value" contenteditable="true">${escapeHTML(i.patrimonio)}</span>
                    </div>
                    <div class="col">
                        <span class="label">Hostname</span>
                        <span class="value" contenteditable="true">${escapeHTML(i.hostname)}</span>
                    </div>
                </div>
                <div class="row">
                    <div class="col-2">
                        <span class="label">Modelo</span>
                        <span class="value" contenteditable="true">${escapeHTML(i.marca)} ${escapeHTML(i.modelo)}</span>
                    </div>
                    <div class="col">
                        <span class="label">Serial / Tag</span>
                        <span class="value" contenteditable="true">${escapeHTML(i.serial)}</span>
                    </div>
                </div>
                <div class="row">
                    <div class="col">
                        <span class="label">Acessórios Devolvidos</span>
                        <span class="value" contenteditable="true">Carregador Original + Cabo de Força</span>
                    </div>
                </div>
            </div>

            <div class="section-box">
                <span class="section-title">3. Checklist Técnico (Uso da T.I.)</span>
                <div class="checklist-grid">
                    <div class="check-item" onclick="this.children[0].innerText = this.children[0].innerText ? '' : 'X'"><span class="box-check"></span> Liga Normalmente?</div>
                    <div class="check-item" onclick="this.children[0].innerText = this.children[0].innerText ? '' : 'X'"><span class="box-check"></span> Tela Sem Danos?</div>
                    <div class="check-item" onclick="this.children[0].innerText = this.children[0].innerText ? '' : 'X'"><span class="box-check"></span> Teclado/Mouse OK?</div>
                    <div class="check-item" onclick="this.children[0].innerText = this.children[0].innerText ? '' : 'X'"><span class="box-check"></span> Carcaça Íntegra?</div>
                    <div class="check-item" onclick="this.children[0].innerText = this.children[0].innerText ? '' : 'X'"><span class="box-check"></span> Carregador OK?</div>
                    <div class="check-item" onclick="this.children[0].innerText = this.children[0].innerText ? '' : 'X'"><span class="box-check"></span> Formatado?</div>
                </div>
                <div style="margin-top: 8px;">
                    <span class="label">Observações / Avarias:</span>
                    <div class="value" contenteditable="true" style="height: 30px; border: 1px solid #ddd; padding: 2px;">Equipamento em bom estado.</div>
                </div>
            </div>

            <p style="font-size: 9px; text-align: justify; margin: 10px 0;">
                Declaro a devolução dos itens acima. A T.I. atesta o recebimento para fins de baixa.
            </p>

            <p style="text-align: center; margin: 10px 0; font-weight: bold; font-size: 10px;">
                ${today}
            </p>

            <div class="signatures">
                <div class="sign-box">
                    <div class="sign-line"></div>
                    <span style="font-weight:700; font-size: 10px;" contenteditable="true">${escapeHTML(nomeColab)}</span><br>
                    <span style="font-size:8px; color:#555;">Devolvente</span>
                </div>
                <div class="sign-box">
                    <div class="sign-line"></div>
                    <span style="font-weight:700; font-size: 10px;">Departamento de T.I.</span><br>
                    <span style="font-size:8px; color:#555;">Responsável</span>
                </div>
            </div>
            
            <div style="text-align: center; margin-top: 15px; font-size: 8px; color: #999;">
                Sistema de Gestão de Ativos - Página 1/1
            </div>
        </div>
    </body>
    </html>`;

    w.document.write(htmlContent);
    w.document.close();
}

/* --- WIKI LOGIC (NOVO) --- */
async function loadWiki() {
    try {
        const res = await fetch('/api/wiki', { headers: getAuthHeaders() });
        wikiData = await res.json();
        renderWiki();
    } catch (e) { showToast("Erro ao carregar Wiki", 'error'); }
}

function renderWiki() {
    const grid = document.getElementById('wikiGrid');
    if (!grid) return;
    grid.innerHTML = '';
    const term = document.getElementById('searchWiki').value.toLowerCase();
    
    const filtered = wikiData.filter(w => (w.titulo||'').toLowerCase().includes(term) || (w.categoria||'').toLowerCase().includes(term));

    filtered.forEach(w => {
        const card = document.createElement('div'); card.className = 'settings-card';
        card.style.cssText = "padding: 20px; border-left: 4px solid var(--primary); transition: 0.2s; cursor: pointer;";
        
        // --- PROTEÇÃO XSS APLICADA AQUI ---
        card.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:start;">
                <div>
                    <span style="font-size:10px; text-transform:uppercase; color:var(--primary); font-weight:bold;">${escapeHTML(w.categoria || 'Geral')}</span>
                    <h3 style="margin:5px 0; font-size:16px;">${escapeHTML(w.titulo)}</h3>
                    <div style="font-size:11px; color:var(--text-muted); margin-top:5px;">Por: ${escapeHTML(w.autor)} em ${new Date(w.data).toLocaleDateString()}</div>
                </div>
                <button class="btn-outline" onclick="deleteWiki(${w.id}, event)" style="color:#f87171; border:none; padding:5px;"><i class="ph-bold ph-trash"></i></button>
            </div>
            <button class="btn-outline" style="width:100%; margin-top:15px; justify-content:center;" onclick="openWikiDetails(${w.id})">Ler Procedimento</button>
        `;
        grid.appendChild(card);
    });
}

window.openWikiDetails = (id) => {
    const item = wikiData.find(i => i.id === id);
    document.getElementById('viewWikiTitle').innerText = item.titulo;
    document.getElementById('viewWikiContent').innerHTML = item.conteudo;
    document.getElementById('modalViewWiki').style.display = 'flex';
}

window.openNewWikiModal = () => document.getElementById('modalNewWiki').style.display = 'flex';

window.saveWiki = async () => {
    const titulo = document.getElementById('wiki_titulo').value;
    const cat = document.getElementById('wiki_categoria').value;
    const cont = document.getElementById('wiki_conteudo').value;

    if(!titulo || !cont) return showToast("Preencha título e conteúdo", 'error');

    await fetch('/api/wiki', { 
        method: 'POST', 
        headers: getAuthHeaders(), 
        body: JSON.stringify({ titulo, conteudo: cont, categoria: cat }) 
    });
    
    showToast("Salvo!", 'success');
    document.getElementById('modalNewWiki').style.display = 'none';
    loadWiki();
}

window.deleteWiki = async (id, e) => {
    e.stopPropagation();
    if(confirm("Excluir este procedimento?")) {
        await fetch(`/api/wiki/${id}`, { method: 'DELETE', headers: getAuthHeaders() });
        showToast("Removido", 'success');
        loadWiki();
    }
}

// Upload Listener
const uploadForm = document.getElementById('formUploadPOP');
if(uploadForm) {
    uploadForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData();
        formData.append('titulo', document.getElementById('pop_titulo').value);
        formData.append('categoria', document.getElementById('pop_categoria').value);
        formData.append('file', document.getElementById('pop_file').files[0]);

        const btn = e.target.querySelector('button');
        const oldTxt = btn.innerText;
        btn.innerText = "Convertendo..."; btn.disabled = true;

        try {
            const res = await fetch('/api/wiki/upload', { 
                method: 'POST', 
                headers: getAuthHeadersForUpload(), // Header especial para upload
                body: formData 
            });
            if(res.ok) {
                showToast("POP Importado!", 'success');
                document.getElementById('modalUploadPOP').style.display = 'none';
                document.getElementById('formUploadPOP').reset();
                loadWiki();
            } else {
                showToast("Erro no upload", 'error');
            }
        } catch(err) { showToast("Erro de conexão", 'error'); }
        
        btn.innerText = oldTxt; btn.disabled = false;
    });
}

/* --- CHATBOT LOGIC (NOVO) --- */
let isChatOpen = false;

function toggleChat() {
    isChatOpen = !isChatOpen;
    document.getElementById('chatWindow').style.display = isChatOpen ? 'flex' : 'none';
    if(isChatOpen) document.getElementById('chatInput').focus();
}

async function sendMessage() {
    const input = document.getElementById('chatInput');
    const msg = input.value.trim();
    if(!msg) return;

    appendMsg(msg, 'user');
    input.value = '';

    const loadingId = appendMsg('<i class="ph ph-spinner ph-spin"></i> Digitando...', 'bot');

    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: JSON.stringify({ message: msg })
        });
        const data = await res.json();
        
        document.getElementById(loadingId).remove();
        appendMsg(data.reply, 'bot');
    } catch(e) {
        document.getElementById(loadingId).remove();
        appendMsg("Erro de conexão com o cérebro.", 'bot');
    }
}

function appendMsg(text, type) {
    const body = document.getElementById('chatBody');
    const div = document.createElement('div');
    const id = 'msg-' + Date.now();
    div.id = id;
    div.className = `chat-msg ${type}`;
    div.innerHTML = text;
    body.appendChild(div);
    body.scrollTop = body.scrollHeight;
    return id;
}