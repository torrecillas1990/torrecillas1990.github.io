const CACHE_NAME = 'prophoto-editor-v1';

const APP_SHELL = [
    './',
    './index.html',
    './app.js',
    './manifest.json',
    './recursos/favicon.ico',
    'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js'
];

// Instalación: precarga los archivos esenciales
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

// Activación: elimina cachés de versiones anteriores
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((key) => key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            )
        ).then(() => self.clients.claim())
    );
});

// Intercepción de peticiones
self.addEventListener('fetch', (event) => {
    const { request } = event;

    // Ignorar peticiones que no sean GET o extensiones del navegador
    if (request.method !== 'GET' || !request.url.startsWith('http')) return;

    // Dejar que Transformers.js gestione su propia caché para los modelos ONNX
    if (request.url.includes('huggingface.co') || request.url.includes('cdn-lfs')) {
        return;
    }

    event.respondWith(
        caches.match(request).then((cachedResponse) => {
            const networkFetch = fetch(request)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return networkResponse;
                })
                .catch(() => cachedResponse);

            // Devuelve caché al instante si existe; si no, espera a la red
            return cachedResponse || networkFetch;
        })
    );
});