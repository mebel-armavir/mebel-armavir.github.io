// Поиск городов и адресов по данным OpenStreetMap (Photon)
import { CONFIG } from './config.js';
import * as offline from './offline/packs.js';

export function toPlace(f) {
  const p = f.properties || {};
  const [lng, lat] = f.geometry.coordinates;
  const street = [p.street, p.housenumber].filter(Boolean).join(', ');
  const name = p.name || street || p.city || p.county || 'Точка на карте';
  const addr = [
    p.name ? street : '',
    p.district && p.district !== name ? p.district : '',
    p.city && p.city !== name ? p.city : '',
    p.state && p.state !== p.city && p.state !== name ? p.state : '',
    p.country && p.country !== 'Россия' && p.countrycode !== 'RU' ? p.country : '',
  ].filter(Boolean).join(' · ');
  return { lng, lat, name, addr };
}

export function initSearch({ form, input, list, clearBtn, getBias, onPick, onOpen }) {
  let timer = null;
  let ac = null;

  input.addEventListener('input', () => {
    clearBtn.hidden = !input.value;
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { hide(); return; }
    timer = setTimeout(() => run(q), 300);
  });

  input.addEventListener('focus', () => onOpen?.());

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const first = list.querySelector('button');
    if (first) first.click();
    else if (input.value.trim().length >= 2) run(input.value.trim());
  });

  clearBtn.addEventListener('click', () => { clear(); input.focus(); });

  async function run(q) {
    ac?.abort();
    ac = new AbortController();
    const my = ac;
    const b = getBias();
    const bias = b ? { lng: b.lng, lat: b.lat } : null;
    const hasPack = await offline.ready();
    if (navigator.onLine || !hasPack) {
      let url = `${CONFIG.geocoder}?q=${encodeURIComponent(q)}&limit=8`;
      if (bias) url += `&lat=${bias.lat.toFixed(5)}&lon=${bias.lng.toFixed(5)}`;
      const timer = hasPack ? setTimeout(() => my.abort(), 5000) : 0;
      try {
        const r = await fetch(url, { signal: my.signal });
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        clearTimeout(timer);
        render((j.features || []).map(toPlace));
        return;
      } catch (e) {
        clearTimeout(timer);
        if (ac !== my) return; // уже идёт новый поиск
        if (!hasPack) { if (e.name !== 'AbortError') message('Поиск недоступен. Проверь интернет'); return; }
      }
    }
    try {
      message('Ищу в офлайн-карте…');
      const places = await offline.search(q, bias);
      if (ac === my) render(places);
    } catch (e) {
      if (ac === my) message(e.message || 'Офлайн-поиск недоступен');
    }
  }

  function render(places) {
    list.replaceChildren();
    if (!places.length) { message('Ничего не найдено'); return; }
    for (const place of places) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      const b = document.createElement('b');
      b.textContent = place.name;
      const s = document.createElement('span');
      s.textContent = place.addr;
      btn.append(b, s);
      btn.addEventListener('click', () => {
        hide();
        input.value = place.name;
        clearBtn.hidden = false;
        input.blur();
        onPick(place);
      });
      li.append(btn);
      list.append(li);
    }
    list.hidden = false;
  }

  function message(text) {
    list.replaceChildren();
    const li = document.createElement('li');
    li.className = 'msg';
    li.textContent = text;
    list.append(li);
    list.hidden = false;
  }

  function hide() { list.hidden = true; list.replaceChildren(); }
  function clear() { input.value = ''; clearBtn.hidden = true; hide(); }

  return { hide, clear };
}

export async function reverseGeocode({ lng, lat }) {
  if (navigator.onLine) {
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 5000);
      const r = await fetch(`${CONFIG.reverse}?lon=${lng}&lat=${lat}`, { signal: ac.signal });
      clearTimeout(timer);
      const j = await r.json();
      if (j.features?.length) return { ...toPlace(j.features[0]), lng, lat };
    } catch { /* нет сети — попробуем офлайн */ }
  }
  if (await offline.ready()) {
    try {
      const p = await offline.reverse({ lng, lat });
      if (p) return p;
    } catch { /* нет индекса */ }
  }
  return { lng, lat, name: 'Точка на карте', addr: `${lat.toFixed(5)}, ${lng.toFixed(5)}` };
}
