// Построение автомобильного маршрута по дорогам OSM (OSRM)
import { CONFIG } from './config.js';

export async function fetchRoute(from, to, signal) {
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
