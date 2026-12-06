// Офлайн-карты со стороны приложения: список пакетов, скачивание, офлайн-стиль карты,
// маршруты и поиск через фоновый модуль.
const BASE = new URL('data/', document.baseURI).href;   // …/navigator/data/
let worker = null;
let seq = 0;
const pending = new Map();
let pack = null;            // установленный пакет (или null)
let checked = null;

function engine() {
  if (!worker) {
    worker = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (ev) => {
      const { id, result, error, progress } = ev.data;
      const p = pending.get(id);
      if (!p) return;
      if (progress) { p.onProgress?.(progress); return; }
      pending.delete(id);
      if (error) p.reject(new Error(error)); else p.resolve(result);
    };
  }
  return worker;
}

function call(cmd, args = {}, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, onProgress });
    engine().postMessage({ id, cmd, args });
  });
}

// Установлен ли пакет (проверяется один раз за запуск)
export function ready() {
  checked ??= call('status', { base: BASE }).then((m) => { pack = m; return !!m; }).catch(() => false);
  return checked;
}
export const current = () => pack;

export function inside(p) {
  if (!pack || !p) return false;
  const [w, s, e, n] = pack.bbox;
  return p.lng >= w && p.lng <= e && p.lat >= s && p.lat <= n;
}

export async function manifest() {
  const r = await fetch(BASE + 'packs.json', { cache: 'no-store' });
  if (!r.ok) throw new Error('Офлайн-карты ещё собираются на сервере — попробуй позже');
  return (await r.json()).packs || [];
}

export async function download(p, onProgress) {
  try { await navigator.storage?.persist?.(); } catch { /* не критично */ }
  const meta = await call('download', { pack: p, base: BASE }, onProgress);
  pack = meta;
  checked = Promise.resolve(true);
  return meta;
}

export async function remove() {
  await call('delete');
  pack = null;
  checked = Promise.resolve(false);
}

export const warm = () => pack && call('warm', { pack });
export const route = (from, to) => call('route', { pack, from, to });
export const search = (q, bias) => call('search', { pack, q, bias });
export const reverse = (p) => call('reverse', { pack, lng: p.lng, lat: p.lat });

// ---------- офлайн-стиль карты ----------
async function partFile(name) {
  try {
    const root = await navigator.storage.getDirectory();
    const d = await root.getDirectoryHandle('packs');
    return await (await d.getFileHandle(name)).getFile();
  } catch {
    const r = await (await caches.open('nav-pack-files')).match(new Request(new URL(`/__pack__/${name}`, location.origin)));
    if (!r) throw new Error('Нет файла карты ' + name);
    return r.blob();
  }
}

let protocolAdded = false;
export async function offlineStyle() {
  if (!(await ready()) || !window.pmtiles) return null;
  const files = [];
  for (const t of pack.tiles) files.push(await partFile(t.path.split('/').pop()));
  const file = new File(files, `${pack.id}.pmtiles`);
  if (!protocolAdded) {
    const protocol = new pmtiles.Protocol();
    maplibregl.addProtocol('pmtiles', protocol.tile);
    window.__pmtilesProtocol = protocol;
    protocolAdded = true;
  }
  window.__pmtilesProtocol.add(new pmtiles.PMTiles(new pmtiles.FileSource(file)));
  const base = new URL(`${pack.id}/`, BASE).href;
  const r = await caches.match(base + 'style.json');
  if (!r) return null;
  const style = await r.json();
  style.glyphs = style.glyphs.replace('{base}', base);
  style.sprite = style.sprite.replace('{base}', base);
  return style;
}
