const CACHE_NAME = 'inventlab-v4-2';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './src/main.js',
  './src/core/Materials.js',
  './src/core/World.js',
  './src/solvers/PhysicsEngine.js',
  './src/solvers/CircuitMNA.js',
  './src/render/Camera.js',
  './src/render/Renderer2D.js',
  './src/render/Oscilloscope.js',
  './src/tools/Blueprints.js',
  './src/tools/ToolManager.js',
  './src/solvers/FluidPBF.js',
  './src/core/PrefabManager.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});