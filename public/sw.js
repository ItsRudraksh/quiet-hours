const CACHE_NAME = 'quiet-hours-v3';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/textures/dirty_concrete_diff.webp',
  './assets/textures/dirty_concrete_nor_gl.webp',
  './assets/textures/dirty_concrete_rough.webp',
  './assets/textures/rough_concrete_diff.webp',
  './assets/textures/rough_concrete_nor_gl.webp',
  './assets/textures/rough_concrete_rough.webp',
  './assets/textures/rusty_metal_02_diff.webp',
  './assets/textures/rusty_metal_02_nor_gl.webp',
  './assets/textures/rusty_metal_02_rough.webp',
  './assets/models/tape_deck.glb',
  './assets/models/relay_box.glb',
  './assets/models/dynamo_flashlight.glb',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      });
    }),
  );
});
