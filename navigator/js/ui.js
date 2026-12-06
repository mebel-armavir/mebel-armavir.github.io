// Работа с экраном: нижняя карточка, панель манёвра, уведомления
import { maneuverIcon, speakerOn, speakerOff } from './icons.js';
import { phrase, displayDistance, displayDuration, arrivalClock } from './instructions.js';

const $ = (id) => document.getElementById(id);
export const el = {
  sheet: $('sheet'), destName: $('destName'), destAddr: $('destAddr'),
  sTime: $('sTime'), sDist: $('sDist'), sArrive: $('sArrive'),
  go: $('btnGo'), cancel: $('btnCancel'),
  maneuver: $('maneuver'), mIcon: $('mIcon'), mDist: $('mDist'), mName: $('mName'),
  search: $('searchForm'), q: $('q'), clearQ: $('clearQ'), results: $('results'), hint: $('hint'),
  voice: $('btnVoice'), locate: $('btnLocate'), toast: $('toast'),
};

let toastTimer = null;
export function toast(text, ms = 3500) {
  el.toast.textContent = text;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.toast.hidden = true; }, ms);
}

export function setStats(dist, sec) {
  el.sTime.textContent = displayDuration(sec);
  el.sDist.textContent = displayDistance(dist);
  el.sArrive.textContent = arrivalClock(sec);
}

export function sheetLoading(dest) {
  el.sheet.hidden = false;
  el.sheet.classList.add('loading');
  el.destName.textContent = dest.name;
  el.destAddr.textContent = dest.addr || '';
  el.sTime.textContent = el.sDist.textContent = el.sArrive.textContent = '…';
  el.go.disabled = true;
  el.hint.hidden = true;
}

export function showPreview(dest, route) {
  el.sheet.hidden = false;
  el.sheet.classList.remove('loading', 'nav');
  el.destName.textContent = dest.name;
  el.destAddr.textContent = dest.addr || '';
  setStats(route.distance, route.duration);
  el.go.disabled = false;
  el.cancel.textContent = 'Отмена';
}

export function sheetError() {
  el.sheet.classList.remove('loading');
  el.sTime.textContent = el.sDist.textContent = el.sArrive.textContent = '—';
  el.go.disabled = true;
}

export function hideSheet() {
  el.sheet.hidden = true;
  el.sheet.classList.remove('nav', 'loading');
  el.hint.hidden = false;
}

export function navMode(on) {
  el.sheet.classList.toggle('nav', on);
  el.search.hidden = on;
  el.results.hidden = true;
  el.hint.hidden = true;
  el.maneuver.hidden = !on;
  el.cancel.textContent = on ? 'Завершить' : 'Отмена';
}

export function showManeuver(step, dist) {
  el.mIcon.innerHTML = maneuverIcon(step);
  el.mDist.textContent = displayDistance(dist);
  el.mName.textContent = phrase(step);
}

export function setVoiceButton(on) {
  el.voice.innerHTML = on ? speakerOn : speakerOff;
  el.voice.classList.toggle('off', !on);
  el.voice.setAttribute('aria-pressed', String(on));
}

export function setLocateActive(on) {
  el.locate.classList.toggle('active', on);
}
