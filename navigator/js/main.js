// Точка входа: связывает карту, GPS, поиск, маршрут, ведение и голос
import { CONFIG } from './config.js';
import { createMap, drawRoute, clearRoute, createCarMarker, setDestMarker } from './map.js';
import { startGps, gpsErrorText } from './gps.js';
import { initSearch, reverseGeocode } from './search.js';
import { fetchRoute } from './route.js';
import { createNav } from './nav.js';
import { bounds } from './geo.js';
import * as voice from './voice.js';
import * as assistant from './assistant.js';
import * as prefs from './settings.js';
import { ITEMS } from './phrases.js';
import * as pack from './voicepack.js';
import * as offline from './offline/packs.js';
import * as ui from './ui.js';

const S = {
  me: null,          // последняя точка GPS
  dest: null,        // куда едем
  route: null,       // текущий маршрут
  mode: 'browse',    // browse | preview | nav
  follow: true,      // камера следит за машиной
  firstFix: true,
  req: null,         // текущий запрос маршрута
  lastReroute: 0,
  lastFixAt: 0,      // когда пришла последняя точка GPS
  gpsLost: false,
};

// Есть скачанная офлайн-карта — рисуем из памяти телефона, интернет не нужен
const offStyle = await offline.offlineStyle().catch(() => null);
const map = createMap('map', offStyle || undefined);
if (!offStyle && !navigator.onLine) ui.toast('Нет интернета. Офлайн-карту можно скачать в настройках, пока есть связь', 8000);
if (offStyle && !navigator.onLine) offline.warm();
window.addEventListener('offline', () => { offline.warm(); });
const mapReady = new Promise((res) => map.once('load', res));
let car = null;

// ---------- GPS ----------
if (!window.isSecureContext) ui.toast(gpsErrorText(), 8000);

startGps(onFix, (err) => ui.toast(gpsErrorText(err), 6000));

function onFix(fix) {
  S.me = fix;
  S.lastFixAt = Date.now();
  if (S.gpsLost) { S.gpsLost = false; if (S.mode === 'nav') assistant.gpsBack(); }
  if (!car) car = createCarMarker(map, CONFIG.car.color);
  car.setLngLat([fix.lng, fix.lat]);
  if (fix.heading != null) car.setRotation(fix.heading);

  if (S.firstFix) {
    S.firstFix = false;
    if (S.mode === 'browse') map.flyTo({ center: [fix.lng, fix.lat], zoom: 15.5, duration: 2200 });
    ui.setLocateActive(true);
  } else if (S.follow) {
    camera(fix);
  }
  if (S.mode === 'nav') nav.update(fix);
}

function camera(fix) {
  if (S.mode === 'nav') {
    const v = fix.speed ?? 0;
    map.easeTo({
      center: [fix.lng, fix.lat],
      bearing: fix.heading ?? map.getBearing(),
      pitch: 55,
      zoom: v > 22 ? 15 : v > 11 ? 16 : 17,
      padding: { top: Math.round(window.innerHeight * 0.38), bottom: 0, left: 0, right: 0 },
      duration: 950,
      easing: (t) => t,
    });
  } else {
    map.easeTo({ center: [fix.lng, fix.lat], duration: 600 });
  }
}

// Любое касание карты пальцем отключает слежение
map.on('movestart', (e) => {
  if (e.originalEvent) { S.follow = false; ui.setLocateActive(false); }
});

ui.el.locate.addEventListener('click', () => {
  if (!S.me) { ui.toast('Ищу спутники…'); return; }
  S.follow = true;
  ui.setLocateActive(true);
  if (S.mode === 'nav') camera(S.me);
  else map.flyTo({ center: [S.me.lng, S.me.lat], zoom: Math.max(map.getZoom(), 15.5), bearing: 0, pitch: 0, duration: 900 });
});

// ---------- Голос ----------
ui.setVoiceButton(voice.isEnabled());
ui.el.voice.addEventListener('click', () => {
  if (!voice.isSupported()) { ui.toast('Этот браузер не умеет говорить'); return; }
  const on = !voice.isEnabled();
  voice.setEnabled(on);
  ui.setVoiceButton(on);
  if (on) { voice.unlock(); voice.say('Голосовые подсказки включены'); }
  else ui.toast('Звук выключен. Нажми ещё раз, чтобы включить');
});

// ---------- Поиск ----------
const search = initSearch({
  form: ui.el.search,
  input: ui.el.q,
  list: ui.el.results,
  clearBtn: ui.el.clearQ,
  getBias: () => S.me || map.getCenter(),
  onPick: setDestination,
});

// Долгое нажатие на карту — точка назначения
let lpTimer = null;
let lpStart = null;
map.on('touchstart', (e) => {
  if (S.mode === 'nav' || e.originalEvent.touches.length !== 1) return;
  lpStart = e.point;
  const lngLat = e.lngLat;
  lpTimer = setTimeout(() => pickPoint(lngLat), 600);
});
map.on('touchmove', (e) => {
  if (lpStart && (Math.abs(e.point.x - lpStart.x) > 10 || Math.abs(e.point.y - lpStart.y) > 10)) clearTimeout(lpTimer);
});
map.on('touchend', () => clearTimeout(lpTimer));
map.on('touchcancel', () => clearTimeout(lpTimer));
map.on('contextmenu', (e) => { if (S.mode !== 'nav') pickPoint(e.lngLat); });

async function pickPoint(lngLat) {
  navigator.vibrate?.(30);
  const place = await reverseGeocode(lngLat);
  ui.el.q.value = place.name;
  ui.el.clearQ.hidden = false;
  setDestination(place);
}

// ---------- Маршрут ----------
function setDestination(place) {
  S.dest = place;
  S.mode = 'preview';
  S.follow = false;
  ui.setLocateActive(false);
  setDestMarker(map, [place.lng, place.lat]);
  buildRoute();
}

async function buildRoute({ silent = false } = {}) {
  if (!S.dest) return null;
  let from = S.me;
  if (!from) {
    const c = map.getCenter();
    from = { lng: c.lng, lat: c.lat };
    ui.toast('GPS ещё не найден — маршрут от центра карты');
  }
  S.req?.abort();
  const ac = new AbortController();
  S.req = ac;
  if (!silent) ui.sheetLoading(S.dest);

  try {
    const route = await fetchRoute(from, S.dest, ac.signal);
    route.fromGps = !!S.me;
    await mapReady;
    if (ac.signal.aborted || !S.dest) return null;
    S.route = route;
    drawRoute(map, route.coords);
    if (S.mode === 'nav') {
      nav.load(route);
    } else {
      ui.showPreview(S.dest, route);
      fitRoute(route);
    }
    return route;
  } catch (e) {
    if (e.name === 'AbortError') return null;
    ui.toast(e.message || 'Не удалось построить маршрут', 5000);
    if (!silent) ui.sheetError();
    return null;
  }
}

function fitRoute(route) {
  const sheetH = ui.el.sheet.getBoundingClientRect().height || 220;
  const wide = window.innerWidth >= 720;
  map.fitBounds(bounds(route.coords), {
    padding: {
      top: 70,
      bottom: wide ? 60 : sheetH + 110,
      left: wide ? 480 : 40,
      right: wide ? 100 : 40,
    },
    bearing: 0, pitch: 0, duration: 900, maxZoom: 16,
  });
}

// ---------- Ведение ----------
const nav = createNav({
  onUpdate: (p) => {
    ui.showManeuver(p.step, p.toNext);
    ui.setStats(p.remaining, p.timeLeft);
    assistant.tick(p);
  },
  onReroute: async () => {
    if (Date.now() - S.lastReroute < CONFIG.rerouteCooldownMs) return;
    S.lastReroute = Date.now();
    assistant.reroute();
    await buildRoute({ silent: true });
  },
  onArrive: () => {
    ui.toast('Вы на месте', 5000);
    stopNav();
  },
});

ui.el.go.addEventListener('click', async () => {
  if (!S.route) return;
  if (!S.me) { ui.toast('Нужна геопозиция, чтобы вести по маршруту', 5000); return; }
  voice.unlock();
  if (!S.route.fromGps) {
    ui.toast('Перестраиваю от твоего местоположения');
    if (!(await buildRoute())) return;
  }
  S.mode = 'nav';
  S.follow = true;
  search.hide();
  ui.navMode(true);
  ui.setLocateActive(true);
  nav.load(S.route);
  keepAwake(true);
  assistant.start();
  nav.update(S.me);
  camera(S.me);
});

ui.el.cancel.addEventListener('click', () => {
  if (S.mode === 'nav') stopNav();
  else resetRoute();
});

function stopNav() {
  nav.stop();
  keepAwake(false);
  ui.navMode(false);
  resetRoute();
  if (S.me) {
    S.follow = true;
    map.easeTo({ center: [S.me.lng, S.me.lat], zoom: 15.5, pitch: 0, bearing: 0,
      padding: { top: 0, bottom: 0, left: 0, right: 0 }, duration: 900 });
  }
}

function resetRoute() {
  S.req?.abort();
  S.mode = 'browse';
  S.dest = null;
  S.route = null;
  clearRoute(map);
  setDestMarker(map, null);
  search.clear();
  ui.hideSheet();
}

// Экран не гаснет во время поездки (где поддерживается)
let wake = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) wake = await navigator.wakeLock.request('screen');
    else if (!on && wake) { await wake.release(); wake = null; }
  } catch { /* не критично */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && S.mode === 'nav') keepAwake(true);
});

// Сигнал GPS пропал больше чем на 15 секунд во время поездки — говорим об этом (это реальное событие)
setInterval(() => {
  if (S.mode === 'nav' && !S.gpsLost && S.lastFixAt && Date.now() - S.lastFixAt > 15000) {
    S.gpsLost = true;
    assistant.gpsLost();
  }
}, 5000);

// ---------- Настройки голоса ----------
const st = {
  panel: document.getElementById('settings'),
  open: document.getElementById('btnSettings'),
  close: document.getElementById('btnCloseSettings'),
  personal: document.getElementById('optPersonal'),
  chatter: document.getElementById('optChatter'),
  info: document.getElementById('packInfo'),
  test: document.getElementById('btnTest'),
  file: document.getElementById('packFile'),
  src: [...document.querySelectorAll('[data-src]')],
};

async function showPackInfo() {
  let meta = null;
  let ids = [];
  try { meta = await pack.getMeta(); ids = await pack.clipIds(); } catch { /* нет IndexedDB */ }
  const req = ITEMS.filter((i) => i.req);
  const reqDone = req.filter((i) => ids.includes(i.id)).length;
  if (!meta?.consent || !ids.length) {
    st.info.textContent = 'Записей пока нет — звучит голос телефона. Запиши фразы в студии или загрузи файл.';
  } else {
    st.info.textContent = `Голос: ${meta.owner}. Записано ${ids.length} из ${ITEMS.length}, для навигации ${reqDone} из ${req.length}.` +
      (reqDone < req.length ? ' Недостающие подсказки скажет голос телефона.' : '');
  }
}

function syncSettings() {
  const p = prefs.get();
  st.src.forEach((b) => b.classList.toggle('on', b.dataset.src === p.source));
  st.personal.checked = p.personal;
  st.chatter.checked = p.chatter;
  st.chatter.disabled = false;
}

st.open.addEventListener('click', () => {
  syncSettings();
  showPackInfo();
  showOffline();
  st.panel.hidden = false;
});

// ---------- Офлайн-карта ----------
const off = {
  info: document.getElementById('offInfo'),
  prog: document.getElementById('offProg'),
  bar: document.getElementById('offBar'),
  dl: document.getElementById('btnOffDl'),
  del: document.getElementById('btnOffDel'),
};
const mb = (b) => `${Math.round(b / 1e6)} МБ`;
let offPack = null;
let downloading = false;

async function showOffline() {
  if (downloading) return;
  off.prog.hidden = true;
  if (await offline.ready()) {
    const p = offline.current();
    const d = new Date(p.installedAt).toLocaleDateString('ru-RU');
    off.info.textContent = `${p.name}: ${p.regions.join(', ')}. Скачано ${d}, ${mb(p.size)}. Карта, поиск и маршруты работают без интернета.`;
    off.dl.hidden = true;
    off.del.hidden = false;
    return;
  }
  off.del.hidden = true;
  try {
    const list = await offline.manifest();
    offPack = list[0];
    if (!offPack) throw new Error('Офлайн-карты пока не готовы');
    off.info.textContent = `${offPack.name}: ${offPack.regions.join(', ')}. Размер ${mb(offPack.size)} — лучше качать по Wi-Fi и не закрывать навигатор, пока идёт загрузка.`;
    off.dl.textContent = `Скачать ${mb(offPack.size)}`;
    off.dl.hidden = false;
  } catch (e) {
    off.info.textContent = navigator.onLine ? e.message : 'Чтобы скачать офлайн-карту, нужен интернет';
    off.dl.hidden = true;
  }
}

off.dl.addEventListener('click', async () => {
  if (!offPack || downloading) return;
  downloading = true;
  off.dl.disabled = true;
  off.prog.hidden = false;
  keepAwake(true);
  try {
    await offline.download(offPack, ({ done, total }) => {
      off.bar.style.width = `${Math.min(100, (done / total) * 100).toFixed(1)}%`;
      off.info.textContent = `Скачиваю: ${mb(done)} из ${mb(total)}. Не закрывай навигатор.`;
    });
    off.info.textContent = 'Готово! Перезапускаю карту…';
    if (S.mode !== 'nav') setTimeout(() => location.reload(), 1200);
    else ui.toast('Офлайн-карта скачана, включится после поездки', 5000);
  } catch (e) {
    off.info.textContent = `${e.message || 'Загрузка прервалась'}. Нажми «Скачать» ещё раз — продолжит с места.`;
  } finally {
    downloading = false;
    off.dl.disabled = false;
    if (S.mode !== 'nav') keepAwake(false);
  }
});

off.del.addEventListener('click', async () => {
  if (!window.confirm('Удалить офлайн-карту с телефона? Без интернета навигатор работать не будет.')) return;
  await offline.remove();
  location.reload();
});
st.close.addEventListener('click', () => { st.panel.hidden = true; });
st.src.forEach((b) => b.addEventListener('click', () => { prefs.set({ source: b.dataset.src }); syncSettings(); }));
st.personal.addEventListener('change', () => prefs.set({ personal: st.personal.checked }));
st.chatter.addEventListener('change', () => prefs.set({ chatter: st.chatter.checked }));
st.test.addEventListener('click', () => {
  voice.unlock();
  if (!voice.isEnabled()) { voice.setEnabled(true); ui.setVoiceButton(true); }
  assistant.test();
});
st.file.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    const n = await pack.importPack(f);
    voice.clearCache();
    prefs.set({ source: 'mine' });
    syncSettings();
    await showPackInfo();
    ui.toast(`Голос загружен: ${n} фраз`);
  } catch (err) {
    ui.toast(err.message, 5000);
  }
  e.target.value = '';
});

// ---------- Офлайн-оболочка ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
