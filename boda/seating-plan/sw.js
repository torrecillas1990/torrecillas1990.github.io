const CACHE_NAME = 'seating-plan-v2';

// Si tu archivo principal no se llama index.html, cambia './index.html' por su nombre exacto
const PRECACHE_URLS = [
    './',
    './index.html',
    './manifest.json',
    'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.allSettled(
                PRECACHE_URLS.map((url) => cache.add(url))
            )
        ).then(() => self.skipWaiting())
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
    if (event.request.method !== 'GET') return;

    const req = event.request;
    const esNavegacion = req.mode === 'navigate' ||
        (req.headers.get('accept') || '').includes('text/html');

    // 1. HTML: red primero con respaldo offline en caché
    if (esNavegacion) {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res && res.ok) {
                        const copia = res.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, copia));
                    }
                    return res;
                })
                .catch(() =>
                    caches.match(req).then((cached) => cached || caches.match('./index.html'))
                )
        );
        return;
    }

    // 2. Librerías, manifest e iconos: caché primero, con refresco en segundo plano
    event.respondWith(
        caches.match(req).then((cached) => {
            if (cached) return cached;

            return fetch(req).then((res) => {
                if (res && (res.ok || res.type === 'opaque')) {
                    const copia = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, copia));
                }
                return res;
            });
        })
    );
});