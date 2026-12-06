// Фоновый модуль офлайн-карт: скачивает пакет в память телефона, строит маршруты и ищет адреса.
// Большие файлы — в OPFS (личная файловая система сайта), мелкие (стиль, шрифты) — в Cache API,
// чтобы карта брала их через service worker без интернета.
import { parseGraph, route } from './graph.js';
import { parseIndex, search, reverse } from './search-index.js';

const ASSET_CACHE = 'nav-pack-assets';
const FALLBACK_CACHE = 'nav-pack-files';
let graph = null, index = null, loadingGraph = null, loadingIndex = null;

// ---------- хранилище ----------
async function dir() {
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle('packs', { create: true });
  } catch { return null; }
}
const fileKey = (name) => new Request(new URL(`/__pack__/${name}`, self.location.origin));

async function writeFile(name, stream, onBytes) {
  const d = await dir();
  if (d && 'createSyncAccessHandle' in (self.FileSystemFileHandle?.prototype || {})) {
    const fh = await d.getFileHandle(name, { create: true });
    const h = await fh.createSyncAccessHandle();
    try {
      h.truncate(0);
      let at = 0;
      const reader = stream.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        h.write(value, { at });
        at += value.byteLength;
        onBytes(value.byteLength);
      }
      h.flush();
      return at;
    } finally { h.close(); }
  }
  // запасной путь: Cache API
  const [a, b] = stream.tee();
  const cache = await caches.open(FALLBACK_CACHE);
  const put = cache.put(fileKey(name), new Response(a));
  let size = 0;
  const reader = b.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    onBytes(value.byteLength);
  }
  await put;
  return size;
}

async function fileSize(name) {
  const d = await dir();
  try {
    if (d) return (await (await d.getFileHandle(name)).getFile()).size;
  } catch { /* нет */ }
  const r = await (await caches.open(FALLBACK_CACHE)).match(fileKey(name));
  return r ? (await r.blob()).size : -1;
}

async function readFile(name) {
  const d = await dir();
  try {
    if (d) return await (await d.getFileHandle(name)).getFile();
  } catch { /* нет в OPFS */ }
  const r = await (await caches.open(FALLBACK_CACHE)).match(fileKey(name));
  if (!r) throw new Error('Файл офлайн-карты не найден: ' + name);
  return r.blob();
}

async function removeAll() {
  const d = await dir();
  if (d) for await (const [name] of d.entries()) await d.removeEntry(name).catch(() => {});
  await caches.delete(FALLBACK_CACHE);
  await caches.delete(ASSET_CACHE);
  graph = index = loadingGraph = loadingIndex = null;
}

const partName = (p) => p.path.split('/').pop();

// ---------- скачивание ----------
async function download(pack, base, progress) {
  const big = [...pack.tiles, ...pack.graph, ...pack.search];
  const total = pack.size;
  let done = 0;
  const tick = (n) => { done += n; progress({ done, total }); };

  const cache = await caches.open(ASSET_CACHE);
  for (const a of pack.assets) {
    const url = new URL(a.path, base).href;
    if (await cache.match(url)) { tick(a.size); continue; }
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('Не скачался файл ' + a.path);
    await cache.put(url, r);
    tick(a.size);
  }
  for (const f of big) {
    const name = partName(f);
    if ((await fileSize(name)) === f.size) { tick(f.size); continue; } // уже есть — докачка
    const r = await fetch(new URL(f.path, base).href, { cache: 'no-store' });
    if (!r.ok || !r.body) throw new Error('Не скачался файл ' + f.path);
    const size = await writeFile(name, r.body, tick);
    if (size !== f.size) throw new Error('Файл скачался не полностью, нажми «Скачать» ещё раз — продолжит с места');
  }
  const meta = { ...pack, installedAt: Date.now() };
  await cache.put(new URL('packs-installed.json', base).href, new Response(JSON.stringify(meta)));
  return meta;
}

async function installed(base) {
  try {
    const r = await (await caches.open(ASSET_CACHE)).match(new URL('packs-installed.json', base).href);
    return r ? await r.json() : null;
  } catch { return null; }
}

// ---------- загрузка в память ----------
async function joined(parts) {
  const blobs = [];
  for (const p of parts) blobs.push(await readFile(partName(p)));
  return new Blob(blobs);
}
const gunzip = (blob) => new Response(blob.stream().pipeThrough(new DecompressionStream('gzip')));

async function ensureGraph(pack) {
  if (graph) return graph;
  loadingGraph ??= (async () => {
    const buf = await gunzip(await joined(pack.graph)).arrayBuffer();
    graph = parseGraph(buf);
    return graph;
  })().catch((e) => { loadingGraph = null; throw e; });
  return loadingGraph;
}

async function ensureIndex(pack) {
  if (index) return index;
  loadingIndex ??= (async () => {
    index = parseIndex(await gunzip(await joined(pack.search)).text());
    return index;
  })().catch((e) => { loadingIndex = null; throw e; });
  return loadingIndex;
}

// ---------- сообщения ----------
self.onmessage = async (ev) => {
  const { id, cmd, args = {} } = ev.data;
  const reply = (msg) => self.postMessage({ id, ...msg });
  try {
    let result;
    switch (cmd) {
      case 'status': result = await installed(args.base); break;
      case 'download': result = await download(args.pack, args.base, (p) => reply({ progress: p })); break;
      case 'delete': await removeAll(); result = true; break;
      case 'route': result = route(await ensureGraph(args.pack), args.from, args.to); break;
      case 'search': result = search(await ensureIndex(args.pack), args.q, args.bias); break;
      case 'reverse': result = reverse(await ensureIndex(args.pack), args.lng, args.lat); break;
      case 'warm': ensureGraph(args.pack).catch(() => {}); ensureIndex(args.pack).catch(() => {}); result = true; break;
      default: throw new Error('Неизвестная команда ' + cmd);
    }
    reply({ result });
  } catch (e) {
    reply({ error: e.message || String(e) });
  }
};
