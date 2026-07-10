// public/js/modules/utils.js

export function showToast(msg, type = 'info') {
    const x = document.getElementById("toast");
    let icon = '<i class="ph-bold ph-info"></i>';
    if (type === 'success') icon = '<i class="ph-bold ph-check-circle"></i>';
    if (type === 'error') icon = '<i class="ph-bold ph-warning-circle"></i>';
    
    if (x) {
        x.innerHTML = `${icon} <span>${msg}</span>`;
        x.className = `show ${type}`;
        setTimeout(() => { x.className = x.className.replace(`show ${type}`, ""); }, 3000);
    }
}

export function escapeHTML(str) {
    if (!str) return '';
    return str.toString()
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

export function highlightError(elementId) {
    const el = document.getElementById(elementId);
    if (el) {
        el.classList.add('input-error');
        el.focus();
        setTimeout(() => { el.classList.remove('input-error'); }, 500);
    }
}

export function animateValue(obj, start, end, duration) {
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

export function showConfirm(titulo, texto) {
    return new Promise((resolve) => {
        const modal = document.getElementById('modalConfirm');
        if (!modal) {
            if(confirm(titulo + "\n" + texto)) resolve(true);
            else resolve(false);
            return;
        }

        document.getElementById('confirmTitle').innerText = titulo || "Tem certeza?";
        document.getElementById('confirmText').innerText = texto || "Essa ação é irreversível.";
        modal.style.display = 'flex';

        const btnYes = document.getElementById('btnConfirmYes');
        const btnNo = document.getElementById('btnConfirmCancel');

        // Remove listeners antigos clonando o botão
        const newYes = btnYes.cloneNode(true);
        const newNo = btnNo.cloneNode(true);
        btnYes.parentNode.replaceChild(newYes, btnYes);
        btnNo.parentNode.replaceChild(newNo, btnNo);

        newYes.addEventListener('click', () => { modal.style.display = 'none'; resolve(true); });
        newNo.addEventListener('click', () => { modal.style.display = 'none'; resolve(false); });
    });
}