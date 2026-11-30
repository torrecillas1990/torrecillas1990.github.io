const CACHE_NAME = 'seating-plan-v2';

const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.json'
];

const EXTRA_ASSETS = [
    '../recursos/favicon_2.ico',
    '../recursos/icon-180.png',
    '../recursos/icon-192.png',
    '../recursos/icon-512.png',
    'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(async (cache) => {
            await cache.addAll(CORE_ASSETS);
            // Precarga tolerante a fallos: si falta algún icono o falla una CDN, la PWA sigue instalándose
            await Promise.allSettled(
                EXTRA_ASSETS.map(async (url) => {
                    const response = await fetch(url, { cache: 'reload' });
                    if (response.ok || response.type === 'opaque') {
                        await cache.put(url, response);
                    }
                })
            );
        }).then(() => self.skipWaiting())
    );
});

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

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    const esNavegacion = request.mode === 'navigate'
        || url.pathname.endsWith('/index.html')
        || url.pathname.endsWith('/manifest.json');

    // HTML y manifest: red primero para recibir cambios recientes; caché si no hay conexión
    if (esNavegacion) {
        event.respondWith(
            fetch(request)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.ok) {
                        const copia = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copia));
                    }
                    return networkResponse;
                })
                .catch(async () => {
                    const cached = await caches.match(request);
                    return cached || caches.match('./index.html');
                })
        );
        return;
    }

    // Librerías CDN e iconos locales: caché primero para arranque instantáneo y soporte offline
    const esMismoOrigen = url.origin === self.location.origin;
    const esCdnConocida = url.origin === 'https://cdnjs.cloudflare.com';

    if (esMismoOrigen || esCdnConocida) {
        event.respondWith(
            caches.match(request).then((cached) => {
                if (cached) return cached;

                return fetch(request).then((networkResponse) => {
                    if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
                        const copia = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copia));
                    }
                    return networkResponse;
                });
            })
        );
    }
});