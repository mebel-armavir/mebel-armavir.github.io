// Хранилище записей голоса на устройстве (IndexedDB) + файл для передачи на другой телефон
const FORMAT = 'navvoice/1';
let dbp = null;

function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('navvoice', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('clips');
      r.result.createObjectStore('meta');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}

// Записи храним как ArrayBuffer WAV — это надёжнее Blob в Safari
export async function getClip(id) {
  const r = await tx('clips', 'readonly', (s) => s.get(id));
  return r?.data || null;
}
export const putClip = (id, data, dur = 0) => tx('clips', 'readwrite', (s) => s.put({ data, dur, at: Date.now() }, id));
export const delClip = (id) => tx('clips', 'readwrite', (s) => s.delete(id));
export const clipIds = () => tx('clips', 'readonly', (s) => s.getAllKeys());
export const getMeta = () => tx('meta', 'readonly', (s) => s.get('pack'));
export const setMeta = (m) => tx('meta', 'readwrite', (s) => s.put(m, 'pack'));

export async function wipe() {
  await tx('clips', 'readwrite', (s) => s.clear());
  await tx('meta', 'readwrite', (s) => s.clear());
}

function toB64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}

export async function exportPack() {
  const meta = await getMeta();
  if (!meta?.consent) throw new Error('Сначала подтверди согласие на использование голоса');
  const clips = {};
  for (const id of await clipIds()) clips[id] = toB64(await getClip(id));
  return new Blob([JSON.stringify({ format: FORMAT, meta, clips })], { type: 'application/json' });
}

export async function importPack(file) {
  let j;
  try { j = JSON.parse(await file.text()); } catch { throw new Error('Файл не читается'); }
  if (j.format !== FORMAT || !j.clips) throw new Error('Это не голосовой файл навигатора');
  if (!j.meta?.consent) throw new Error('В файле нет согласия владельца голоса — загружать нельзя');
  await wipe();
  await setMeta({ ...j.meta, importedAt: Date.now() });
  for (const [id, b64] of Object.entries(j.clips)) await putClip(id, fromB64(b64));
  return Object.keys(j.clips).length;
}
