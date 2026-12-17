// Вольтлайн — офлайн-режим. Игра сохраняется в памяти телефона и запускается без интернета.
// Страница: сначала из сети (чтобы всегда была свежая версия), без сети — из сохранённой копии.
// Шрифты: из сохранённой копии, в фоне обновляются.
const CACHE = 'voltline-v2';
const PAGE = new URL('./', self.location).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(new Request(PAGE, { cache: 'reload' }))).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('voltline-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// только сама игра (…/voltline/ или …/index.html); видео и другие файлы рядом идут мимо
const isPage = req => req.method === 'GET' && req.url.split(/[?#]/)[0].replace(/index\.html$/, '') === PAGE;
const isFont = url => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url);

async function page(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then(r => { if (r && r.ok) c.put(PAGE, r.clone()); return r; });
  const cached = await c.match(PAGE);
  if (!cached) return net;
  // плохая связь — не ждём дольше 5 секунд, запускаем сохранённую копию (свежая подтянется в фоне)
  const slow = new Promise(res => setTimeout(() => res(cached), 5000));
  try { return await Promise.race([net, slow]); } catch (e) { return cached; }
}
async function font(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (isPage(req)) e.respondWith(page(req));
  else if (isFont(req.url)) e.respondWith(font(req));
});
