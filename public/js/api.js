import { showToast } from './utils.js';

export function getAuthHeaders() {
    const token = sessionStorage.getItem('authToken');
    if (!token) {
        window.location.href = "index.html";
        return {};
    }
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };
}

export function getAuthHeadersForUpload() {
    const token = sessionStorage.getItem('authToken');
    if (!token) {
        window.location.href = "index.html";
        return {};
    }
    return {
        'Authorization': `Bearer ${token}`
    };
}

export async function fetchAPI(endpoint, options = {}) {
    options.headers = { ...getAuthHeaders(), ...options.headers };
    try {
        const res = await fetch(endpoint, options);
        if (res.status === 401) {
            sessionStorage.clear();
            window.location.href = "index.html";
            return;
        }
        return res;
    } catch (e) {
        showToast("Erro de Conexão", "error");
        throw e;
    }
}