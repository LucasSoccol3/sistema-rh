import { fetchAPI } from '../api.js';
import { escapeHTML, showToast, highlightError, showConfirm } from '../utils.js';

let usersData = [];

// Helper local para gerar cores baseadas no nome
function stringToColor(str) {
    let hash = 0; 
    for (let i = 0; i < str.length; i++) { hash = str.charCodeAt(i) + ((hash << 5) - hash); }
    const c = (hash & 0x00FFFFFF).toString(16).toUpperCase(); 
    return '#' + "00000".substring(0, 6 - c.length) + c;
}

export async function loadUsers() {
    try {
        const res = await fetchAPI('/api/usuarios');
        if (res && res.ok) {
            usersData = await res.json();
            renderUsers();
        }
    } catch (e) {
        console.error(e);
        showToast("Erro ao carregar usuários", "error");
    }
}

export function renderUsers() {
    const grid = document.getElementById('usersGrid'); 
    if (!grid) return;
    grid.innerHTML = '';
    
    const term = document.getElementById('searchUsers')?.value.toLowerCase() || '';
    const filteredUsers = usersData.filter(u => u.login.toLowerCase().includes(term));

    filteredUsers.forEach(u => {
        const isMe = u.login === sessionStorage.getItem('userName');
        const initials = u.login.substring(0, 2).toUpperCase();
        let roleLabel = u.nivel, roleBg = 'var(--bg-body)', roleColor = 'var(--text-muted)';
        
        if (u.nivel === 'admin') { roleLabel = 'Administrador'; roleBg = 'rgba(16, 185, 129, 0.1)'; roleColor = '#10b981'; }
        else if (u.nivel === 'avancado') { roleLabel = 'Avançado'; roleBg = 'rgba(59, 130, 246, 0.1)'; roleColor = '#3b82f6'; }
        else { roleLabel = 'Leitor'; roleBg = 'rgba(245, 158, 11, 0.1)'; roleColor = '#f59e0b'; }

        const avatarColor = stringToColor(u.login);
        const card = document.createElement('div'); card.className = 'settings-card';
        card.style.cssText = "display: flex; flex-direction: column; align-items: center; text-align: center; padding: 30px; transition: all 0.2s ease; position: relative; border-top: 4px solid " + roleColor;

        card.innerHTML = `
        <div style="width: 70px; height: 70px; background: ${avatarColor}; color: #fff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: bold; margin-bottom: 15px; border: 4px solid var(--bg-surface); box-shadow: 0 5px 15px rgba(0,0,0,0.2);">${escapeHTML(initials)}</div>
        <h3 style="margin: 0 0 5px 0; font-size: 18px; color: var(--text-main);">${escapeHTML(u.login)}</h3>
        <span style="background: ${roleBg}; color: ${roleColor}; padding: 5px 15px; border-radius: 20px; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 25px;">${escapeHTML(roleLabel)}</span>
        <div style="display: flex; gap: 10px; width: 100%; justify-content: center;">
            <button onclick="window.editUser(${u.id}, '${escapeHTML(u.login)}', '${u.nivel}')" class="btn-outline" style="flex: 1; justify-content: center; font-size: 12px;" title="Editar Acesso"><i class="ph-bold ph-pencil-simple"></i> Editar</button>
            ${!isMe ? `<button onclick="window.deleteUser(${u.id})" class="btn-outline" style="flex: 1; justify-content: center; color: #ef4444; border-color: rgba(239, 68, 68, 0.3); font-size: 12px;" title="Remover Usuário"><i class="ph-bold ph-trash"></i> Excluir</button>` : ''}
        </div>`;
        grid.appendChild(card);
    });
}

// --- FUNÇÕES GLOBAIS (MODAIS E AÇÕES) ---

window.openNewUserModal = () => {
    document.getElementById('create_user_login').value = '';
    document.getElementById('create_user_pass').value = '';
    document.getElementById('modalNewUser').style.display = 'flex';
}

window.createUser = async () => {
    const login = document.getElementById('create_user_login').value;
    const pass = document.getElementById('create_user_pass').value;
    const role = document.getElementById('create_user_role').value;

    if (!login) return highlightError('create_user_login');
    if (!pass) return highlightError('create_user_pass');

    try {
        const res = await fetchAPI('/api/usuarios', {
            method: 'POST',
            body: JSON.stringify({ login, senha: pass, nivel: role })
        });
        if (res && res.ok) {
            showToast("Criado!", 'success');
            document.getElementById('modalNewUser').style.display = 'none';
            loadUsers();
        } else {
            showToast("Erro ao criar usuário", 'error');
        }
    } catch (e) { showToast("Erro de conexão", 'error'); }
}

window.editUser = (id, l, r) => {
    document.getElementById('edit_user_id').value = id;
    document.getElementById('edit_user_login').value = l;
    document.getElementById('edit_user_pass').value = '';
    document.getElementById('edit_user_role').value = r;
    document.getElementById('userModalOverlay').style.display = 'flex';
}

window.closeUserModal = () => document.getElementById('userModalOverlay').style.display = 'none';

window.saveUserEdit = async (e) => {
    e.preventDefault();
    const id = document.getElementById('edit_user_id').value;
    const pass = document.getElementById('edit_user_pass').value;
    const role = document.getElementById('edit_user_role').value;

    await fetchAPI(`/api/usuarios/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ senha: pass, nivel: role })
    });
    
    showToast("Atualizado!", 'success');
    window.closeUserModal();
    loadUsers();
}

window.deleteUser = async (id) => {
    if (await showConfirm("Excluir Usuário?", "O usuário perderá o acesso imediatamente.")) {
        await fetchAPI(`/api/usuarios/${id}`, { method: 'DELETE' });
        loadUsers();
        showToast("Excluído", 'success');
    }
}