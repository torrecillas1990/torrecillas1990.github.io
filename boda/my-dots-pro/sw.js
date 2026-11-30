// sw.js
const CACHE_NAME = 'boda-recuerdos-v2';

// Archivos propios de la app (rutas relativas a la carpeta de la galería)
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  '../recursos/texto.png',
  '../recursos/favicon_2.ico'
];

// CDNs de recursos estáticos seguros para cachear (excluye APIs y Storage de Firebase)
const CACHEABLE_EXTERNAL_ORIGINS = new Set([
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
  'https://cdn.jsdelivr.net',
  'https://www.gstatic.com'
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      // allSettled evita que un recurso opcional roto aborte toda la instalación
      Promise.allSettled(
        CORE_ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })))
      )
    )
  );
  self.skipWaiting();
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

  // 1. Nunca interceptar subidas (POST/PUT/DELETE) ni esquemas no HTTP
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const isSameOrigin = url.origin === self.location.origin;
  const isCacheableCDN = CACHEABLE_EXTERNAL_ORIGINS.has(url.origin);

  // 2. Bypass total para Firebase Auth, Firestore, Firebase Storage y Analytics
  // Así no interferimos con subidas ni saturamos la cuota de caché de iOS con fotos pesadas
  if (!isSameOrigin && !isCacheableCDN) {
    return;
  }

  // 3. Navegación y HTML: Network-First (siempre la última versión si hay red)
  if (request.mode === 'navigate' || (isSameOrigin && url.pathname.endsWith('.html'))) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(request, { ignoreSearch: true })
            .then((res) => res || caches.match('./index.html'))
        )
    );
    return;
  }

  // 4. Estáticos propios y CDNs permitidos: Stale-While-Revalidate
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);

      const networkFetch = fetch(request)
        .then((response) => {
          if (response && (response.ok || response.type === 'opaque')) {
            cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});