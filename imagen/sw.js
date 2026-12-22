const CACHE_NAME = 'prophoto-editor-v17';

const LOCAL_SHELL = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './manifest.json',
    './recursos/favicon.ico'
];

const EXTERNAL_ASSETS = [
    'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js'
];

// Instalación: precarga archivos locales (obligatorio) y externos (tolerante a fallos)
self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(LOCAL_SHELL);
        await Promise.allSettled(
            EXTERNAL_ASSETS.map((url) => cache.add(new Request(url, { mode: 'cors' })))
        );
        await self.skipWaiting();
    })());
});

// Activación: elimina cachés de versiones anteriores y toma control inmediato
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

// Intercepción de peticiones
self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET' || !request.url.startsWith('http')) return;

    const url = new URL(request.url);

    // Dejar que Transformers.js, ONNX WASM y Hugging Face gestionen su propia caché
    if (
        url.hostname.includes('huggingface.co') ||
        url.hostname.includes('hf.co') ||
        url.hostname.includes('cdn-lfs') ||
        url.hostname.includes('cdn.jsdelivr.net')
    ) {
        return;
    }

    // 1. CDN de versión fija (Fabric.js 5.3.1): Cache-First
    if (url.hostname === 'cdnjs.cloudflare.com') {
        event.respondWith((async () => {
            const cached = await caches.match(request);
            if (cached) return cached;
            try {
                const networkResponse = await fetch(request);
                if (networkResponse && networkResponse.ok) {
                    const cache = await caches.open(CACHE_NAME);
                    await cache.put(request, networkResponse.clone());
                }
                return networkResponse;
            } catch {
                return new Response('Librería no disponible sin conexión', { status: 503 });
            }
        })());
        return;
    }

    // 2. Archivos propios (HTML, CSS, JS, manifest e iconos): Network-First con fallback a caché
    if (url.origin === self.location.origin) {
        event.respondWith((async () => {
            try {
                const networkResponse = await fetch(request);
                if (networkResponse && networkResponse.status === 200) {
                    const cache = await caches.open(CACHE_NAME);
                    await cache.put(request, networkResponse.clone());
                }
                return networkResponse;
            } catch {
                const cached = await caches.match(request);
                if (cached) return cached;
                if (request.mode === 'navigate') {
                    return (await caches.match('./index.html')) || new Response('Sin conexión', { status: 503 });
                }
                return new Response('Recurso no disponible sin conexión', { status: 503 });
            }
        })());
    }
});