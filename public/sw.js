// Service Worker Básico para PWA
const CACHE_NAME = 'rh-pantaneiro-v1';

self.addEventListener('install', (event) => {
    console.log('[Service Worker] Instalado com sucesso.');
});

self.addEventListener('fetch', (event) => {
    // Apenas deixa a requisição seguir o seu caminho normal. 
    // É obrigatório ter este evento para o Chrome ativar o botão de "Instalar App".
});