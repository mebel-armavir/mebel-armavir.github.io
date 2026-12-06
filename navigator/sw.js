// Service worker: приложение открывается без сети, просмотренные участки карты остаются в кэше.
// Полный офлайн (скачать область заранее + маршруты без интернета) — этап 3, см. README.
const SHELL = 'nav-shell-v6';
const TILES = 'nav-tiles-v1';
const MAX_TILES = 4000;

const SHELL_FILES = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/main.js', 'js/config.js', 'js/map.js', 'js/gps.js', 'js/search.js', 'js/route.js',
  'js/nav.js', 'js/geo.js', 'js/instructions.js', 'js/icons.js', 'js/voice.js', 'js/ui.js',
  'js/phrases.js', 'js/assistant.js', 'js/settings.js', 'js/voicepack.js', 'js/studio.js', 'studio.html',
  'js/offline/packs.js', 'js/offline/engine-worker.js', 'js/offline/graph.js', 'js/offline/search-index.js',
  'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js',
  'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css',
  'https://unpkg.com/pmtiles@3.0.6/dist/pmtiles.js',
  'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== TILES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

let puts = 0;
async function trim() {
  const cache = await caches.open(TILES);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Офлайн-карта: стиль, шрифты, значки — из памяти телефона; большие файлы качает воркер сам
  const dataPath = new URL('data/', self.registration.scope).pathname;
  if (url.origin === self.location.origin && url.pathname.startsWith(dataPath)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
    return;
  }

  // Библиотеки — из кэша приложения
  if (url.hostname === 'unpkg.com') {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  // Свои файлы: сначала сеть (чтобы обновления доходили), без сети — кэш
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('index.html'))),
    );
    return;
  }

  // Карта и библиотека: сначала кэш, в фоне обновляем
  if (url.hostname === 'tiles.openfreemap.org') {
    e.respondWith(
      caches.open(TILES).then(async (cache) => {
        const cached = await cache.match(req);
        const net = fetch(req).then((res) => {
          if (res.ok) {
            cache.put(req, res.clone());
            if (++puts % 200 === 0) trim();
          }
          return res;
        }).catch(() => cached || Response.error());
        return cached || net;
      }),
    );
  }
  // Поиск и маршруты — только из сети
});
