// Офлайн-маршруты: граф дорог из пакета, поиск пути A*, подсказки в формате, как у OSRM.
// Без внешних зависимостей — работает в воркере и в node (для тестов).

const R = 6371008.8;
const RAD = Math.PI / 180;
const MAX_SPEED = 115 / 3.6; // для эвристики A* (не меньше самой быстрой дороги)

export function parseGraph(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'NAVG') throw new Error('Неверный файл графа');
  const hLen = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hLen)));
  const base = 8 + hLen;
  const T = { i32: Int32Array, u32: Uint32Array, u8: Uint8Array };
  const g = { names: header.names, cell: header.cell, N: header.nodes, E: header.edges };
  for (const a of header.arrays) g[a.name] = new T[a.type](buf, base + a.offset, a.length);
  return g;
}

// ---------- геометрия ----------
const toDeg = (v) => v / 1e7;

function edgePoints(g, e, reversed) {
  const pts = [[g.nodeLon[g.edgeU[e]], g.nodeLat[g.edgeU[e]]]];
  for (let s = g.shapeOff[e]; s < g.shapeOff[e + 1]; s++) pts.push([g.shapes[2 * s], g.shapes[2 * s + 1]]);
  pts.push([g.nodeLon[g.edgeV[e]], g.nodeLat[g.edgeV[e]]]);
  return reversed ? pts.reverse() : pts;
}

function meters(a, b) { // a,b в 1e-7 градуса
  const kx = Math.cos(((a[1] + b[1]) / 2e7) * RAD);
  return Math.hypot((b[0] - a[0]) * kx, b[1] - a[1]) * 1e-7 * RAD * R;
}

function bearing(a, b) {
  const kx = Math.cos(((a[1] + b[1]) / 2e7) * RAD);
  return (Math.atan2((b[0] - a[0]) * kx, b[1] - a[1]) / RAD + 360) % 360;
}

// Точка на ломаной на расстоянии d от начала
function pointAt(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const s = meters(pts[i - 1], pts[i]);
    if (d <= s || i === pts.length - 1) {
      const t = s ? Math.min(1, d / s) : 0;
      return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
    }
    d -= s;
  }
  return pts[pts.length - 1];
}

// ---------- привязка точки к дороге ----------
export function snap(g, lng, lat) {
  const p = [Math.round(lng * 1e7), Math.round(lat * 1e7)];
  const cx = Math.floor(lng * g.cell), cy = Math.floor(lat * g.cell);
  for (const radius of [1, 3, 8]) {
    let best = null;
    const seen = new Set();
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const key = ((cx + dx) << 16) | ((cy + dy) & 0xffff);
        const ci = findCell(g, key);
        if (ci < 0) continue;
        for (let k = g.cellStart[ci]; k < g.cellStart[ci + 1]; k++) {
          const e = g.cellEdges[k];
          if (seen.has(e)) continue;
          seen.add(e);
          const r = projectOnEdge(g, e, p);
          if (!best || r.dist < best.dist) best = r;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

function findCell(g, key) {
  let lo = 0, hi = g.cellKey.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const v = g.cellKey[mid];
    if (v === key) return mid;
    if (v < key) lo = mid + 1; else hi = mid - 1;
  }
  return -1;
}

function projectOnEdge(g, e, p) {
  const pts = edgePoints(g, e, false);
  const kx = Math.cos((p[1] / 1e7) * RAD);
  let best = { e, dist: Infinity, along: 0, point: pts[0] };
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const ax = (a[0] - p[0]) * kx, ay = a[1] - p[1];
    const dx = (b[0] - a[0]) * kx, dy = b[1] - a[1];
    const L = dx * dx + dy * dy;
    let t = L ? -(ax * dx + ay * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(ax + t * dx, ay + t * dy) * 1e-7 * RAD * R;
    const seg = meters(a, b);
    if (d < best.dist) {
      best = { e, dist: d, along: acc + seg * t, point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], seg: i };
    }
    acc += seg;
  }
  best.total = acc;
  best.frac = acc ? best.along / acc : 0;
  return best;
}

// ---------- бинарная куча ----------
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v;
    const top = v[0], topK = k[0];
    const lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    this.lastKey = topK;
    return top;
  }
  peekKey() { return this.k[0]; }
}

// ---------- штраф за повороты (чтобы маршрут не петлял лесенкой) ----------
// Точка ребра рядом с узлом: для въезда в узел — предпоследняя, для выезда — вторая
function nearPoint(g, code, atEnd) {
  const e = code >>> 1, rev = code & 1;
  const s0 = g.shapeOff[e], s1 = g.shapeOff[e + 1];
  // направление движения U->V (rev=0) или V->U (rev=1)
  const fromStart = rev ? atEnd : !atEnd;
  if (s1 > s0) {
    const s = fromStart ? s0 : s1 - 1;
    return [g.shapes[2 * s], g.shapes[2 * s + 1]];
  }
  const n = fromStart ? g.edgeV[e] : g.edgeU[e];
  return [g.nodeLon[n], g.nodeLat[n]];
}

function turnCost(g, inCode, outCode) {
  const ie = inCode >>> 1, oe = outCode >>> 1;
  if ((g.edgeFlag[ie] & 4) && (g.edgeFlag[oe] & 4)) return 0; // внутри кольца
  const node = inCode & 1 ? g.edgeU[ie] : g.edgeV[ie];
  const n = [g.nodeLon[node], g.nodeLat[node]];
  const a = nearPoint(g, inCode, true), b = nearPoint(g, outCode, false);
  const kx = Math.cos((n[1] / 1e7) * RAD);
  const b1 = Math.atan2((n[0] - a[0]) * kx, n[1] - a[1]);
  const b2 = Math.atan2((b[0] - n[0]) * kx, b[1] - n[1]);
  let t = (b2 - b1) / RAD;
  if (t > 180) t -= 360;
  if (t <= -180) t += 360;
  if (t < -150 || t > 150) return 45; // разворот
  if (t < -45) return 12;              // налево — через встречку, дольше
  if (t > 45) return 5;                // направо
  return 0;
}

// ---------- поиск пути ----------
let gScore = null, prevEdge = null, done = null;

export function route(g, from, to) {
  const a = snap(g, from.lng, from.lat);
  const b = snap(g, to.lng, to.lat);
  if (!a || !b) throw new Error('Рядом с точкой нет дорог из офлайн-карты');
  if (a.dist > 3000 || b.dist > 3000) throw new Error('Точка вне офлайн-карты');

  const N = g.N;
  if (!gScore || gScore.length !== N) {
    gScore = new Float64Array(N); prevEdge = new Int32Array(N); done = new Uint8Array(N);
  }
  gScore.fill(Infinity); prevEdge.fill(-1); done.fill(0);

  const time = (e) => g.edgeTime[e] / 10; // секунды
  const fl = g.edgeFlag;
  const tLon = b.point[0], tLat = b.point[1];
  const kx = Math.cos((tLat / 1e7) * RAD);
  const h = (n) => Math.hypot((g.nodeLon[n] - tLon) * kx, g.nodeLat[n] - tLat) * 1e-7 * RAD * R / MAX_SPEED;

  // Конец пути: из узла по ребру цели до точки цели
  const finish = new Map(); // node -> {cost, reversed}
  const eb = b.e;
  if (fl[eb] & 1) finish.set(g.edgeU[eb], { cost: time(eb) * b.frac, reversed: false });
  if (fl[eb] & 2) {
    const c = time(eb) * (1 - b.frac);
    const ex = finish.get(g.edgeV[eb]);
    if (!ex || c < ex.cost) finish.set(g.edgeV[eb], { cost: c, reversed: true });
  }

  const heap = new Heap();
  const ea = a.e;
  // Начало: от точки по ребру старта к его концам
  const starts = [];
  if (fl[ea] & 1) starts.push([g.edgeV[ea], time(ea) * (1 - a.frac), false]);
  if (fl[ea] & 2) starts.push([g.edgeU[ea], time(ea) * a.frac, true]);
  if (!starts.length) throw new Error('Не получилось выехать с этой дороги');
  for (const [n, c, rev] of starts) {
    if (c < gScore[n]) { gScore[n] = c; prevEdge[n] = -2 - (rev ? 1 : 0); heap.push(c + h(n), n); }
  }

  // Та же дорога: можно доехать, не заезжая на перекрёсток
  let best = Infinity, bestEnd = -1, direct = null;
  if (ea === eb) {
    if ((fl[ea] & 1) && b.frac >= a.frac) { best = time(ea) * (b.frac - a.frac); direct = false; }
    if ((fl[ea] & 2) && b.frac <= a.frac && time(ea) * (a.frac - b.frac) < best) { best = time(ea) * (a.frac - b.frac); direct = true; }
  }

  let pops = 0;
  while (heap.size) {
    if (heap.peekKey() >= best) break;
    const n = heap.pop();
    if (done[n]) continue;
    done[n] = 1;
    pops++;
    const gn = gScore[n];
    const f = finish.get(n);
    if (f && gn + f.cost < best) { best = gn + f.cost; bestEnd = n; direct = null; }
    for (let k = g.adjStart[n]; k < g.adjStart[n + 1]; k++) {
      const code = g.adj[k];
      const e = code >>> 1, rev = code & 1;
      const m = rev ? g.edgeU[e] : g.edgeV[e];
      if (done[m]) continue;
      // запрет мгновенного разворота на том же ребре
      const pe = prevEdge[n];
      if (pe >= 0 && (pe >>> 1) === e) continue;
      const c = gn + g.edgeTime[e] / 10 + (pe >= 0 ? turnCost(g, pe, code) : 0);
      if (c < gScore[m]) { gScore[m] = c; prevEdge[m] = code; heap.push(c + h(m), m); }
    }
  }
  if (best === Infinity) throw new Error('Не удалось проложить маршрут по офлайн-карте');

  // ---------- сборка пути ----------
  const legs = []; // [edge, reversed, fromFrac, toFrac]
  if (bestEnd < 0) {
    legs.push([ea, direct, a.frac, b.frac]);
  } else {
    const chain = [];
    let n = bestEnd;
    while (prevEdge[n] >= 0) {
      const code = prevEdge[n];
      chain.push(code);
      const e = code >>> 1;
      n = code & 1 ? g.edgeV[e] : g.edgeU[e];
    }
    const startRev = prevEdge[n] === -3;
    legs.push([ea, startRev, a.frac, startRev ? 0 : 1]);
    for (let i = chain.length - 1; i >= 0; i--) {
      const code = chain[i];
      const rev = !!(code & 1);
      legs.push([code >>> 1, rev, rev ? 1 : 0, rev ? 0 : 1]);
    }
    const f = finish.get(bestEnd);
    legs.push([eb, f.reversed, f.reversed ? 1 : 0, b.frac]);
  }
  return build(g, legs, best, from, to, pops);
}

// Кусок ребра от доли f1 до f2 (доли считаются от U к V)
function piece(g, e, f1, f2) {
  const pts = edgePoints(g, e, false);
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += meters(pts[i - 1], pts[i]);
  const lo = Math.min(f1, f2) * total, hi = Math.max(f1, f2) * total;
  const out = [pointAt(pts, lo)];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += meters(pts[i - 1], pts[i]);
    if (acc > lo && acc < hi) out.push(pts[i]);
  }
  out.push(pointAt(pts, hi));
  if (f1 > f2) out.reverse();
  return { pts: out, len: Math.abs(hi - lo) };
}

function build(g, legs, seconds, from, to, pops) {
  const coords = [];
  const junctions = []; // где начинается каждый участок: вершина, ребро, узел графа
  let distance = 0;
  for (const [e, rev, f1, f2] of legs) {
    const p = piece(g, e, f1, f2);
    if (p.len < 0.05 && legs.length > 1) continue;
    junctions.push({ idx: coords.length ? coords.length - 1 : 0, e, node: rev ? g.edgeV[e] : g.edgeU[e] });
    for (const pt of p.pts) {
      const last = coords[coords.length - 1];
      if (last && last[0] === pt[0] && last[1] === pt[1]) continue;
      coords.push(pt);
    }
    distance += p.len;
  }
  if (!coords.length) throw new Error('Пустой маршрут');
  if (coords.length < 2) coords.push(coords[0]);

  const steps = instructions(g, coords, junctions, to);
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + meters(coords[i - 1], coords[i]));
  for (let i = 0; i < steps.length; i++) {
    const a = steps[i]._idx, b = i + 1 < steps.length ? steps[i + 1]._idx : coords.length - 1;
    steps[i].distance = cum[b] - cum[a];
    steps[i].loc = [toDeg(coords[a][0]), toDeg(coords[a][1])];
    delete steps[i]._idx;
  }
  return {
    coords: coords.map((c) => [toDeg(c[0]), toDeg(c[1])]),
    distance,
    duration: seconds,
    steps,
    offline: true,
    explored: pops,
  };
}

const roadName = (g, e) => g.names[g.edgeName[e]] || '';
const isRing = (g, e) => (g.edgeFlag[e] & 4) !== 0;
const isLink = (g, e) => (g.edgeFlag[e] & 8) !== 0;

function modifierOf(turn) {
  const a = Math.abs(turn);
  const side = turn > 0 ? 'right' : 'left';
  if (a < 20) return 'straight';
  if (a < 45) return `slight ${side}`;
  if (a < 135) return side;
  if (a < 170) return `sharp ${side}`;
  return 'uturn';
}

function angle(a, b) {
  let t = b - a;
  if (t > 180) t -= 360;
  if (t <= -180) t += 360;
  return t;
}

function dirAt(coords, idx, dir) { // направление на ~25 м от вершины
  let j = idx, d = 0;
  while (d < 25) {
    const nj = j + dir;
    if (nj < 0 || nj >= coords.length) break;
    d += meters(coords[j], coords[nj]);
    j = nj;
  }
  if (j === idx) return null;
  return dir > 0 ? bearing(coords[idx], coords[j]) : bearing(coords[j], coords[idx]);
}

// Сколько вариантов, куда ехать с узла, кроме разворота назад по своей дороге
function choices(g, node, cameBy) {
  let n = 0;
  for (let k = g.adjStart[node]; k < g.adjStart[node + 1]; k++) if ((g.adj[k] >>> 1) !== cameBy) n++;
  return n;
}

// Есть ли с узла кольца съезд наружу
function ringExit(g, node) {
  for (let k = g.adjStart[node]; k < g.adjStart[node + 1]; k++) if (!isRing(g, g.adj[k] >>> 1)) return true;
  return false;
}

function instructions(g, coords, junctions, to) {
  const steps = [{ type: 'depart', modifier: '', name: roadName(g, junctions[0].e), _idx: 0 }];
  for (let j = 1; j < junctions.length; j++) {
    const { idx, e, node } = junctions[j];
    const prev = junctions[j - 1].e;
    if (e === prev) continue;
    const bin = dirAt(coords, idx, -1), bout = dirAt(coords, idx, 1);
    if (bin == null || bout == null) continue;
    const turn = angle(bin, bout);
    const nm = roadName(g, e);

    if (isRing(g, e) && !isRing(g, prev)) {
      // въезд на кольцо: считаем съезды до нашего
      let exit = 0, m = j + 1, outName = nm, endIdx = coords.length - 1;
      for (; m < junctions.length; m++) {
        if (ringExit(g, junctions[m].node)) exit++;
        if (!isRing(g, junctions[m].e)) { outName = roadName(g, junctions[m].e); endIdx = junctions[m].idx; break; }
      }
      const after = dirAt(coords, endIdx, 1);
      const total = after != null ? angle(bin, after) : 0;
      steps.push({ type: 'roundabout', modifier: modifierOf(total), exit: Math.max(1, exit), name: outName, _idx: idx });
      j = Math.min(m, junctions.length - 1);
      continue;
    }
    if (isRing(g, e)) continue;

    const opts = choices(g, node, prev);
    const mod = modifierOf(turn);
    if (isLink(g, e) && !isLink(g, prev) && Math.abs(turn) < 60 && opts > 1) {
      steps.push({ type: 'off ramp', modifier: turn >= 0 ? 'slight right' : 'slight left', name: nm, _idx: idx });
    } else if (isLink(g, prev) && !isLink(g, e) && Math.abs(turn) < 45) {
      steps.push({ type: 'merge', modifier: turn >= 0 ? 'slight right' : 'slight left', name: nm, _idx: idx });
    } else if (mod === 'straight') {
      if (opts > 1 && nm && nm !== roadName(g, prev)) steps.push({ type: 'new name', modifier: 'straight', name: nm, _idx: idx });
    } else if (opts > 1 || Math.abs(turn) >= 60) {
      steps.push({ type: Math.abs(turn) < 45 && opts > 1 ? 'fork' : 'turn', modifier: mod, name: nm, _idx: idx });
    }
  }
  // сторона прибытия: где цель относительно направления движения
  const n = coords.length - 1;
  const last = dirAt(coords, n, -1);
  let side = '';
  if (last != null && to) {
    const tgt = [Math.round(to.lng * 1e7), Math.round(to.lat * 1e7)];
    if (meters(coords[n], tgt) > 8) {
      const d = angle(last, bearing(coords[n], tgt));
      side = d > 20 && d < 160 ? 'right' : d < -20 && d > -160 ? 'left' : '';
    }
  }
  steps.push({ type: 'arrive', modifier: side, name: '', _idx: n });
  return steps;
}
