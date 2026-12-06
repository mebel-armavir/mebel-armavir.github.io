// Реальная геолокация устройства. Направление: из GPS, а если его нет — по смещению между точками
import { distance, bearing } from './geo.js';

export function startGps(onFix, onError) {
  if (!('geolocation' in navigator)) {
    onError({ code: 0 });
    return () => {};
  }
  let anchor = null;   // точка, от которой последний раз считали направление
  let heading = null;
  let prev = null;

  const id = navigator.geolocation.watchPosition((p) => {
    const c = p.coords;
    const fix = { lng: c.longitude, lat: c.latitude, acc: c.accuracy, t: p.timestamp, speed: null, heading: null };

    // Скорость: из GPS, иначе по двум последним точкам
    if (c.speed != null && !Number.isNaN(c.speed)) fix.speed = c.speed;
    else if (prev && fix.t > prev.t) fix.speed = distance(prev, fix) / ((fix.t - prev.t) / 1000);

    if (c.heading != null && !Number.isNaN(c.heading) && (fix.speed ?? 0) > 1) {
      heading = c.heading;
      anchor = fix;
    } else if (!anchor) {
      anchor = fix;
    } else if (distance(anchor, fix) > Math.max(6, (fix.acc || 0) * 0.6)) {
      heading = bearing(anchor, fix);
      anchor = fix;
    }
    fix.heading = heading;
    prev = fix;
    onFix(fix);
  }, onError, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });

  return () => navigator.geolocation.clearWatch(id);
}

export function gpsErrorText(err) {
  if (!window.isSecureContext) return 'GPS работает только по защищённой ссылке https://';
  switch (err?.code) {
    case 0: return 'Это устройство не поддерживает геолокацию';
    case 1: return 'Нет доступа к геопозиции. Разреши его в настройках браузера';
    case 2: return 'Не получается определить местоположение';
    case 3: return 'GPS долго не отвечает, продолжаю искать';
    default: return 'Ошибка GPS';
  }
}
