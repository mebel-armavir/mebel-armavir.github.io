// Озвучка. Два источника:
//  1) записи владельца голоса (сделаны в studio.html с его согласием) — склеиваются из коротких фраз;
//  2) голос телефона — если записей нет, какой-то фразы не хватает или так выбрано в настройках.
// Важные подсказки перебивают болтовню, болтовня никогда не перебивает подсказки.
import { getClip, clipIds } from './voicepack.js';
import { get as prefs } from './settings.js';

const KEY = 'nav.voice';
let enabled = true;
try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* приватный режим */ }

const ttsOk = 'speechSynthesis' in window;
let ruVoice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices();
  ruVoice = vs.find((v) => v.lang?.toLowerCase().startsWith('ru') && v.localService) ||
            vs.find((v) => v.lang?.toLowerCase().startsWith('ru')) || null;
}
if (ttsOk) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }

let ctx = null;
function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  return ctx;
}

// Какие записи есть на телефоне — знаем заранее, чтобы не ждать базу в момент нажатия
let available = new Set();
export async function refreshAvailable() {
  try { available = new Set(await clipIds()); } catch { available = new Set(); }
}
refreshAvailable();

// Звук как у плеера: играет даже при беззвучном режиме iPhone (Safari 17+)
function playbackSession() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* старый iOS */ }
}

// iPhone разрешает звук только после нажатия — вызывать из обработчика кнопки
let unlockedAt = 0;
export function unlock() {
  playbackSession();
  if (ttsOk && !unlockedAt) {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    speechSynthesis.speak(u);
  }
  unlockedAt = Date.now();
  const c = audio();
  if (c) {
    c.resume?.();
    const s = c.createBufferSource();
    s.buffer = c.createBuffer(1, 1, 22050);
    s.connect(c.destination);
    s.start(0);
  }
}

const cache = new Map();
export function clearCache() { cache.clear(); refreshAvailable(); }

async function buffer(id) {
  if (cache.has(id)) return cache.get(id);
  const data = await getClip(id).catch(() => null);
  if (!data || !audio()) return null;
  const b = await new Promise((res) => ctx.decodeAudioData(data.slice(0), res, () => res(null)));
  if (b) cache.set(id, b);
  return b;
}

let current = null;   // {priority, stop()}
let lastEnd = 0;
export const lastSpokeAt = () => (current ? Date.now() : lastEnd);

function finish(job, res) {
  if (current === job) { current = null; lastEnd = Date.now(); }
  res();
}

function playBuffers(bufs, priority) {
  return new Promise((res) => {
    ctx.resume?.();
    let t = ctx.currentTime + 0.05;
    const nodes = bufs.map((b) => {
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(t);
      t += b.duration + 0.07;
      return s;
    });
    const job = { priority, stop() { nodes.forEach((n) => { try { n.stop(); } catch { /* уже */ } }); finish(job, res); } };
    nodes[nodes.length - 1].onended = () => finish(job, res);
    current = job;
  });
}

let keepRef = null; // Safari теряет фразу, если на неё нет ссылки
function playTts(text, priority) {
  return new Promise((res) => {
    if (!ttsOk || !text) { res(); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ru-RU';
    if (ruVoice) u.voice = ruVoice;
    u.rate = 1.03;
    keepRef = u;
    const job = { priority, stop() { speechSynthesis.cancel(); finish(job, res); } };
    u.onend = u.onerror = () => finish(job, res);
    setTimeout(() => finish(job, res), 15000); // страховка, если onend не пришёл
    current = job;
    const busy = speechSynthesis.speaking || speechSynthesis.pending;
    if (!busy || Date.now() - unlockedAt < 1500) {
      // Сразу, в том же нажатии. Пустую «разблокирующую» фразу не отменяем:
      // после cancel() Safari пропускает следующую фразу
      speechSynthesis.speak(u);
    } else {
      speechSynthesis.cancel();
      setTimeout(() => speechSynthesis.speak(u), 150);
    }
  });
}

// ids — фразы из каталога; text — то же самое словами для голоса телефона
// priority: 0 болтовня, 1 прощание, 2 подсказка, 3 манёвр прямо сейчас
export async function speak({ ids = [], text = '', priority = 2 }) {
  if (!enabled) return;
  if (current) {
    if (priority === 0 || priority < current.priority) return;
    current.stop();
  }
  // Записи — только если есть все нужные; иначе сразу голос телефона, без ожидания базы
  if (prefs().source === 'mine' && ids.length && ids.every((id) => available.has(id)) && audio()) {
    const bufs = await Promise.all(ids.map(buffer));
    if (bufs.every(Boolean)) {
      // пока грузились записи, могла начаться другая фраза
      if (current) {
        if (current.priority > priority || priority === 0) return;
        current.stop();
      }
      return playBuffers(bufs, priority);
    }
  }
  if (current) {
    if (current.priority > priority || priority === 0) return;
    current.stop();
  }
  return playTts(text, priority);
}

// Простая фраза голосом телефона (служебные сообщения)
export function say(text) { return speak({ text, priority: 2 }); }

export const isEnabled = () => enabled && (ttsOk || !!(window.AudioContext || window.webkitAudioContext));
export const isSupported = () => ttsOk || !!(window.AudioContext || window.webkitAudioContext);

export function setEnabled(on) {
  enabled = on;
  if (!on) current?.stop();
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ок */ }
}
