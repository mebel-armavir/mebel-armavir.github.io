// Ведение по маршруту: где я на линии, какой следующий манёвр, когда говорить, съехал ли я
import { CONFIG } from './config.js';
import { snap, cumulative, distance } from './geo.js';
import { phrase, lowerFirst, spokenDistance } from './instructions.js';
import { say } from './voice.js';

export function createNav({ onUpdate, onReroute, onArrive }) {
  let r = null;
  let cum = null;
  let stepAt = [];      // индекс вершины линии, где начинается каждый манёвр
  let lastI = 0;
  let offCount = 0;
  let spoken = new Map();
  let active = false;

  function load(route) {
    r = route;
    cum = cumulative(route.coords);
    lastI = 0;
    offCount = 0;
    spoken = new Map();
    // Точки манёвров OSRM совпадают с вершинами линии — ищем их по порядку
    let from = 0;
    stepAt = route.steps.map((s) => {
      const p = { lng: s.loc[0], lat: s.loc[1] };
      for (let j = from; j < route.coords.length; j++) {
        const c = route.coords[j];
        if (Math.abs(c[0] - p.lng) < 1e-6 && Math.abs(c[1] - p.lat) < 1e-6) { from = j; return j; }
      }
      const sn = snap(route.coords, p, from);
      from = sn.t > 0.5 ? sn.i + 1 : sn.i;
      return from;
    });
    active = true;
  }

  function stop() { active = false; }

  function update(fix) {
    if (!active || !r) return;
    const n = r.coords.length;
    if (n < 2) return;

    let best = snap(r.coords, fix, Math.max(0, lastI - 10), Math.min(n - 1, lastI + 400));
    if (best.dist > 60) {
      const full = snap(r.coords, fix);
      if (full.dist < best.dist) best = full;
    }
    lastI = best.i;

    const total = cum[n - 1];
    const along = cum[best.i] + best.t * (cum[best.i + 1] - cum[best.i]);
    const remaining = Math.max(0, total - along);

    // Съезд с маршрута: три точки подряд дальше допуска
    const tol = Math.max(CONFIG.offRouteMeters, (fix.acc || 0) * 1.2);
    offCount = best.dist > tol ? offCount + 1 : 0;
    if (offCount >= 3) {
      offCount = 0;
      onReroute(fix);
      return;
    }

    // Прибытие
    const end = r.coords[n - 1];
    if (remaining < CONFIG.arriveMeters || distance(fix, { lng: end[0], lat: end[1] }) < CONFIG.arriveMeters) {
      active = false;
      say('Вы прибыли');
      onArrive();
      return;
    }

    // Следующий манёвр — первый, который ещё впереди
    let k = -1;
    for (let j = 1; j < r.steps.length; j++) {
      if (cum[stepAt[j]] > along + 3) { k = j; break; }
    }
    if (k < 0) k = r.steps.length - 1;
    const step = r.steps[k];
    const toNext = Math.max(0, cum[stepAt[k]] - along);

    announce(k, step, toNext, fix.speed);

    onUpdate({
      step,
      toNext,
      remaining,
      timeLeft: r.duration * (total ? remaining / total : 0),
      offRoute: best.dist > tol,
    });
  }

  function announce(k, step, d, speed) {
    const f = spoken.get(k) || {};
    spoken.set(k, f);
    const v = speed ?? 10;

    if (step.type === 'arrive') {
      if (!f.near && d <= (v > 15 ? 600 : 250)) {
        f.near = true;
        say(`Через ${spokenDistance(d)} пункт назначения`);
      }
      return;
    }
    // «Продолжайте прямо» на смене названия улицы — не болтаем
    if ((step.type === 'new name' || step.type === 'continue') && (!step.modifier || step.modifier === 'straight')) return;

    const far = v > 22 ? 1500 : 600;   // трасса / город
    const near = v > 22 ? 450 : 200;
    const now = Math.max(35, v * 3.5);
    const text = phrase(step);

    if (d <= now) {
      if (!f.now) { f.now = f.near = f.far = true; say(text); }
    } else if (d <= near) {
      if (!f.near) { f.near = f.far = true; say(`Через ${spokenDistance(d)} ${lowerFirst(text)}`); }
    } else if (d <= far) {
      if (!f.far) { f.far = true; say(`Через ${spokenDistance(d)} ${lowerFirst(text)}`); }
    }
  }

  return { load, update, stop, isActive: () => active };
}
