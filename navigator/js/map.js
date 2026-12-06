// Карта: MapLibre GL + векторные тайлы OpenStreetMap. Маршрут, машина, точка назначения.
import { CONFIG } from './config.js';

export function createMap(container, style = CONFIG.styleUrl) {
  const map = new maplibregl.Map({
    container,
    style,
    center: CONFIG.startCenter,
    zoom: CONFIG.startZoom,
    attributionControl: false,
    maxPitch: 70,
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
  map.once('load', () => russianLabels(map));
  return map;
}

// Подписи на русском, где есть перевод; иначе местное название
function russianLabels(map) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== 'symbol') continue;
    const tf = map.getLayoutProperty(layer.id, 'text-field');
    if (!tf || !JSON.stringify(tf).includes('name')) continue;
    map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:ru'], ['get', 'name']]);
  }
}

function firstSymbolLayer(map) {
  return map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
}

const EMPTY = { type: 'FeatureCollection', features: [] };

export function drawRoute(map, coords) {
  const data = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } };
  const src = map.getSource('route');
  if (src) { src.setData(data); return; }
  map.addSource('route', { type: 'geojson', data });
  const before = firstSymbolLayer(map);
  const w = (a, b, c) => ['interpolate', ['linear'], ['zoom'], 5, a, 12, b, 17, c];
  map.addLayer({
    id: 'route-casing', type: 'line', source: 'route',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#0a3a8f', 'line-width': w(5, 10, 18) },
  }, before);
  map.addLayer({
    id: 'route-line', type: 'line', source: 'route',
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#3d8bff', 'line-width': w(3, 6.5, 12) },
  }, before);
}

export function clearRoute(map) {
  map.getSource('route')?.setData(EMPTY);
}

// Машина сверху. Цвет из настроек заказчика — на следующем этапе здесь будет его модель авто
export function createCarMarker(map, color) {
  const el = document.createElement('div');
  el.className = 'car';
  el.innerHTML = `<svg viewBox="0 0 40 70" width="34" height="60" aria-hidden="true">
    <rect x="5" y="4" width="30" height="62" rx="11" fill="${color}"/>
    <rect x="5" y="4" width="30" height="62" rx="11" fill="url(#shine)"/>
    <defs><linearGradient id="shine" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".25"/><stop offset=".45" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient></defs>
    <path d="M9 22Q20 15 31 22L29 31Q20 27.5 11 31Z" fill="#16202b"/>
    <rect x="10.5" y="32" width="19" height="17" rx="4" fill="${color}" stroke="rgba(0,0,0,.25)"/>
    <path d="M11 51Q20 54 29 51L28 58Q20 60 12 58Z" fill="#16202b"/>
    <rect x="8" y="5.5" width="7" height="3" rx="1.5" fill="#fff6c8"/>
    <rect x="25" y="5.5" width="7" height="3" rx="1.5" fill="#fff6c8"/>
    <rect x="8" y="62.5" width="6" height="2.5" rx="1" fill="#ff2a2a"/>
    <rect x="26" y="62.5" width="6" height="2.5" rx="1" fill="#ff2a2a"/>
  </svg>`;
  return new maplibregl.Marker({ element: el, rotationAlignment: 'map', pitchAlignment: 'map' })
    .setLngLat(CONFIG.startCenter)
    .addTo(map);
}

let destMarker = null;
export function setDestMarker(map, lngLat) {
  if (!lngLat) { destMarker?.remove(); destMarker = null; return; }
  if (!destMarker) {
    const el = document.createElement('div');
    el.className = 'pin';
    el.innerHTML = `<svg viewBox="0 0 36 48" width="36" height="48" aria-hidden="true">
      <path d="M18 47C18 47 33 29 33 17A15 15 0 0 0 3 17C3 29 18 47 18 47Z" fill="#ff5a36" stroke="#fff" stroke-width="2.5"/>
      <circle cx="18" cy="17" r="6" fill="#fff"/></svg>`;
    destMarker = new maplibregl.Marker({ element: el, anchor: 'bottom' });
  }
  destMarker.setLngLat(lngLat).addTo(map);
}
