// Офлайн-поиск по индексу из пакета: города, улицы, адреса, места.
// Строки индекса: вид \t ранг \t название \t уточнение \t lon \t lat

export const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^0-9a-zа-я]+/g, ' ').trim();

export function parseIndex(text) {
  const lines = text.split('\n');
  const n = lines.length;
  const name = new Array(n), sub = new Array(n), rank = new Uint8Array(n), kind = new Array(n);
  const lon = new Float64Array(n), lat = new Float64Array(n);
  const offsets = new Uint32Array(n + 1);
  const big = [];
  let pos = 0, k = 0;
  for (const line of lines) {
    if (!line) continue;
    const c = line.split('\t');
    kind[k] = c[0]; rank[k] = +c[1]; name[k] = c[2]; sub[k] = c[3]; lon[k] = +c[4]; lat[k] = +c[5];
    const t = norm(c[2] + ' ' + c[3]) + '\n';
    offsets[k] = pos;
    big.push(t);
    pos += t.length;
    k++;
  }
  offsets[k] = pos;
  return { count: k, name, sub, rank, kind, lon, lat, offsets, text: big.join(''), grid: null };
}

function entryAt(ix, pos) {
  let lo = 0, hi = ix.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ix.offsets[mid] <= pos) lo = mid; else hi = mid - 1;
  }
  return lo;
}

const SKIP = new Set(['г', 'д', 'дом', 'город', 'край', 'область', 'россия']);

export function search(ix, query, bias, limit = 8) {
  const tokens = norm(query).split(' ').filter((t) => t && !SKIP.has(t));
  if (!tokens.length) return [];
  const key = tokens.reduce((a, b) => (b.length > a.length ? b : a));
  const found = new Map();
  let from = 0;
  while (found.size < 3000) {
    const at = ix.text.indexOf(key, from);
    if (at < 0) break;
    const i = entryAt(ix, at);
    from = ix.offsets[i + 1]; // дальше — со следующей записи
    const words = ' ' + ix.text.slice(ix.offsets[i], ix.offsets[i + 1] - 1);
    if (tokens.every((t) => words.includes(' ' + t))) found.set(i, words);
  }
  const kx = bias ? Math.cos((bias.lat * Math.PI) / 180) : 1;
  const scored = [];
  for (const [i, words] of found) {
    let score = ix.rank[i] * 3;
    if (norm(ix.name[i]).startsWith(tokens[0])) score -= 4;
    if (words.length < 30) score -= 1;
    if (bias) {
      const km = Math.hypot((ix.lon[i] - bias.lng) * kx, ix.lat[i] - bias.lat) * 111;
      score += Math.log2(1 + km) * 1.5;
    }
    scored.push([score, i]);
  }
  scored.sort((a, b) => a[0] - b[0]);
  return scored.slice(0, limit).map(([, i]) => place(ix, i));
}

function place(ix, i) {
  return { lng: ix.lon[i], lat: ix.lat[i], name: ix.name[i], addr: ix.sub[i], kind: ix.kind[i] };
}

// Ближайший адрес/место к точке (для долгого нажатия на карту)
export function reverse(ix, lng, lat) {
  if (!ix.grid) {
    ix.grid = new Map();
    for (let i = 0; i < ix.count; i++) {
      if (ix.kind[i] === 'p') continue;
      const c = `${Math.floor(ix.lon[i] * 200)}:${Math.floor(ix.lat[i] * 200)}`;
      let a = ix.grid.get(c);
      if (!a) ix.grid.set(c, (a = []));
      a.push(i);
    }
  }
  const cx = Math.floor(lng * 200), cy = Math.floor(lat * 200);
  const kx = Math.cos((lat * Math.PI) / 180);
  let best = -1, bd = Infinity;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (const i of ix.grid.get(`${cx + dx}:${cy + dy}`) || []) {
        const d = Math.hypot((ix.lon[i] - lng) * kx, ix.lat[i] - lat) * 111000 + (ix.kind[i] === 's' ? 40 : 0);
        if (d < bd) { bd = d; best = i; }
      }
    }
  }
  if (best < 0 || bd > 250) return null;
  return { ...place(ix, best), lng, lat };
}
