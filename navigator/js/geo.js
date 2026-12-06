// Геометрия на сфере: расстояния, азимуты, привязка точки к линии маршрута
const R = 6371008.8;
const RAD = Math.PI / 180;

export function distance(a, b) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearing(a, b) {
  const y = Math.sin((b.lng - a.lng) * RAD) * Math.cos(b.lat * RAD);
  const x = Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) -
    Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lng - a.lng) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

const pt = (c) => ({ lng: c[0], lat: c[1] });

// Накопленная длина линии до каждой вершины, в метрах
export function cumulative(coords) {
  const cum = new Float64Array(coords.length);
  for (let i = 1; i < coords.length; i++) cum[i] = cum[i - 1] + distance(pt(coords[i - 1]), pt(coords[i]));
  return cum;
}

// Ближайшая точка линии к p на отрезках [from, to]. Возвращает {i, t, dist}
export function snap(coords, p, from = 0, to = coords.length - 1) {
  const kx = Math.cos(p.lat * RAD) * R * RAD;
  const ky = R * RAD;
  let best = { i: Math.max(0, from), t: 0, dist: Infinity };
  const end = Math.min(to, coords.length - 1);
  for (let i = Math.max(0, from); i < end; i++) {
    const ax = (coords[i][0] - p.lng) * kx, ay = (coords[i][1] - p.lat) * ky;
    const bx = (coords[i + 1][0] - p.lng) * kx, by = (coords[i + 1][1] - p.lat) * ky;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let t = L ? -(ax * dx + ay * dy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < best.dist) best = { i, t, dist: d };
  }
  return best;
}

export function bounds(coords) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of coords) {
    if (x < w) w = x; if (x > e) e = x;
    if (y < s) s = y; if (y > n) n = y;
  }
  return [[w, s], [e, n]];
}
