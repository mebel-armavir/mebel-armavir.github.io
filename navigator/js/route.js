// Построение автомобильного маршрута по дорогам OSM (OSRM)
import { CONFIG } from './config.js';
import * as offline from './offline/packs.js';

// Сначала онлайн (там учтены запреты поворотов), без интернета — офлайн-карта в телефоне
export async function fetchRoute(from, to, signal) {
  const hasPack = await offline.ready();
  if (navigator.onLine || !hasPack) {
    const t = new AbortController();
    const stop = () => t.abort();
    signal?.addEventListener('abort', stop);
    const timer = setTimeout(stop, hasPack ? 7000 : 20000);
    try {
      return await onlineRoute(from, to, t.signal);
    } catch (e) {
      if (signal?.aborted) throw e;
      if (!hasPack) throw e.name === 'AbortError' ? new Error('Сервер маршрутов не отвечает') : e;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
  }
  if (!offline.inside(from) && !offline.inside(to)) throw new Error('Нет интернета, а эта точка вне скачанной офлайн-карты');
  const r = await offline.route(from, to);
  if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
  return r;
}

async function onlineRoute(from, to, signal) {
  const url = `${CONFIG.router}${from.lng},${from.lat};${to.lng},${to.lat}` +
    '?overview=full&geometries=geojson&steps=true&alternatives=false';
  let r;
  try {
    r = await fetch(url, { signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('Нет связи с сервером маршрутов');
  }
  if (r.status === 429) throw new Error('Сервер маршрутов перегружен, попробуй через минуту');
  if (!r.ok) throw new Error('Сервер маршрутов ответил ошибкой ' + r.status);
  const j = await r.json();
  if (j.code !== 'Ok' || !j.routes?.length) throw new Error('Не удалось проложить маршрут по дорогам');

  const route = j.routes[0];
  const steps = route.legs.flatMap((l) => l.steps).map((s) => ({
    type: s.maneuver.type,
    modifier: s.maneuver.modifier || '',
    exit: s.maneuver.exit || null,
    loc: s.maneuver.location,
    name: s.name || s.ref || '',
    distance: s.distance,
  }));

  return {
    coords: route.geometry.coordinates,
    distance: route.distance, // метры
    duration: route.duration, // секунды
    steps,
  };
}
