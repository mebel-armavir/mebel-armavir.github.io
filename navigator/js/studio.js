// Студия: согласие владельца голоса, запись каждой фразы, обрезка тишины, выравнивание громкости
import { GROUPS, ITEMS } from './phrases.js';
import * as pack from './voicepack.js';

const $ = (id) => document.getElementById(id);
const RATE = 24000;
let meta = null;
let have = new Set();
let ctx = null;
let stream = null;
let rec = null;       // {id, recorder, chunks, btn, timer}

const audio = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());

let tTimer = null;
function toast(t, ms = 3000) {
  $('toast').textContent = t;
  $('toast').hidden = false;
  clearTimeout(tTimer);
  tTimer = setTimeout(() => { $('toast').hidden = true; }, ms);
}

const MIC_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="12" cy="12" r="7"/></svg>';
const recLabel = (done) => `${MIC_ICON}<span>${done ? 'Перезаписать' : 'Записать'}</span>`;
const STOP = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><span>Стоп</span>';
const DEL = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';

function render() {
  const root = $('groups');
  root.replaceChildren();
  for (const grp of GROUPS) {
    const h = document.createElement('h2');
    h.textContent = grp.title;
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = grp.note;
    const card = document.createElement('section');
    card.className = 'card';
    const ul = document.createElement('ul');
    for (const it of grp.items) {
      const li = document.createElement('li');
      li.dataset.id = it.id;
      li.classList.toggle('done', have.has(it.id));
      const txt = document.createElement('div');
      txt.className = 'txt';
      txt.textContent = it.text;
      if (it.req) {
        const s = document.createElement('small');
        s.innerHTML = '<span class="req">нужна для навигации</span>';
        txt.append(s);
      }
      const rb = document.createElement('button');
      rb.className = 'rec';
      rb.type = 'button';
      rb.innerHTML = recLabel(have.has(it.id));
      rb.setAttribute('aria-label', 'Записать: ' + it.text);
      rb.disabled = !meta;
      rb.addEventListener('click', () => toggleRec(it.id, rb, li));
      const pb = document.createElement('button');
      pb.className = 'play';
      pb.type = 'button';
      pb.innerHTML = PLAY;
      pb.setAttribute('aria-label', 'Послушать');
      pb.hidden = !have.has(it.id);
      pb.addEventListener('click', () => play([it.id]));
      const db = document.createElement('button');
      db.className = 'del';
      db.type = 'button';
      db.innerHTML = DEL;
      db.setAttribute('aria-label', 'Удалить запись: ' + it.text);
      db.hidden = !have.has(it.id);
      db.addEventListener('click', async () => {
        await pack.delClip(it.id);
        have.delete(it.id);
        li.classList.remove('done');
        pb.hidden = true;
        db.hidden = true;
        rb.innerHTML = recLabel(false);
        stats();
        toast('Запись удалена. Нажми красную кнопку, чтобы записать заново');
      });
      li.append(txt, rb, pb, db);
      ul.append(li);
    }
    card.append(ul);
    root.append(h, note, card);
  }
}

function stats() {
  const req = ITEMS.filter((i) => i.req);
  const reqDone = req.filter((i) => have.has(i.id)).length;
  $('packStat').textContent =
    `Записано ${have.size} из ${ITEMS.length}. Обязательных для навигации: ${reqDone} из ${req.length}.`;
  $('bar').style.width = `${Math.round((have.size / ITEMS.length) * 100)}%`;
}

async function refresh() {
  meta = await pack.getMeta();
  have = new Set(await pack.clipIds());
  $('consentCard').hidden = !!meta?.consent;
  $('packCard').hidden = !meta?.consent;
  if (meta?.consent) {
    const d = new Date(meta.consentAt).toLocaleDateString('ru-RU');
    $('packOwner').textContent = `Голос: ${meta.owner} · согласие от ${d}`;
    stats();
  }
  render();
}

// ---------- Согласие ----------
const syncConsentBtn = () => { $('btnConsent').disabled = !($('consent').checked && $('owner').value.trim()); };
$('consent').addEventListener('change', syncConsentBtn);
$('owner').addEventListener('input', syncConsentBtn);
$('btnConsent').addEventListener('click', async () => {
  await pack.setMeta({
    owner: $('owner').value.trim(),
    consent: true,
    consentAt: Date.now(),
    consentText: 'Это мой голос. Я разрешаю использовать эти записи только для голосовых подсказок в этом навигаторе. Я могу удалить их в любой момент.',
  });
  await refresh();
  toast('Готово. Нажимай красную кнопку и читай фразу');
});

$('btnWipe').addEventListener('click', async () => {
  if (!window.confirm('Удалить все записи и согласие с этого телефона?')) return;
  await pack.wipe();
  await refresh();
  toast('Голос удалён');
});

// ---------- Запись ----------
let busy = false; // пока ждём микрофон или сохраняем — повторные касания не ломают запись

function setBtn(btn, state, done) {
  btn.classList.toggle('on', state === 'rec');
  btn.classList.toggle('wait', state === 'wait');
  if (state === 'rec') btn.innerHTML = STOP;
  else if (state === 'wait') btn.innerHTML = '<span>Секунду…</span>';
  else btn.innerHTML = recLabel(done);
}

async function toggleRec(id, btn, li) {
  if (rec) {
    const same = rec.id === id;
    if (rec.recorder.state === 'recording') rec.recorder.stop();
    if (same) return;
  }
  if (busy) return;
  busy = true;
  navigator.vibrate?.(15);
  setBtn(btn, 'wait');   // сразу видно, что нажатие прошло
  try {
    stream ??= await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch {
    busy = false;
    setBtn(btn, 'idle', have.has(id));
    toast('Нет доступа к микрофону. Разреши его в настройках браузера', 5000);
    return;
  }
  audio().resume?.();
  const recorder = new MediaRecorder(stream);
  const chunks = [];
  const cur = { id, recorder, btn, timer: 0 };
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = async () => {
    clearTimeout(cur.timer);
    if (rec === cur) rec = null;
    setBtn(btn, 'wait');
    try {
      const raw = await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer();
      const decoded = await new Promise((res, rej) => audio().decodeAudioData(raw, res, rej));
      const { wav, dur } = await clean(decoded);
      if (dur < 0.25) { toast('Ничего не слышно, попробуй ещё раз ближе к микрофону'); return; }
      await pack.putClip(id, wav, dur);
      have.add(id);
      li.classList.add('done');
      li.querySelector('.play').hidden = false;
      li.querySelector('.del').hidden = false;
      stats();
      play([id]);
    } catch {
      toast('Не получилось сохранить запись, попробуй ещё раз');
    } finally {
      setBtn(btn, 'idle', have.has(id));
    }
  };
  recorder.start();
  cur.timer = setTimeout(() => recorder.state === 'recording' && recorder.stop(), 8000);
  rec = cur;
  busy = false;
  setBtn(btn, 'rec');
}

// Моно 24 кГц, обрезка тишины по краям, громкость к одному уровню, мягкие края
async function clean(buf) {
  const len = Math.max(1, Math.ceil(buf.duration * RATE));
  const off = new OfflineAudioContext(1, len, RATE);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start();
  const x = (await off.startRendering()).getChannelData(0);

  const win = Math.round(RATE * 0.01);
  const rms = [];
  for (let i = 0; i < x.length; i += win) {
    let s = 0;
    const e = Math.min(x.length, i + win);
    for (let j = i; j < e; j++) s += x[j] * x[j];
    rms.push(Math.sqrt(s / (e - i)));
  }
  const peakRms = Math.max(...rms, 1e-6);
  const thr = Math.max(0.008, peakRms * 0.08);
  let a = rms.findIndex((v) => v > thr);
  let b = rms.length - 1 - [...rms].reverse().findIndex((v) => v > thr);
  if (a < 0) return { wav: null, dur: 0 };
  a = Math.max(0, a * win - Math.round(RATE * 0.08));
  b = Math.min(x.length, (b + 1) * win + Math.round(RATE * 0.12));
  const y = x.slice(a, b);

  let peak = 1e-6;
  for (const v of y) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(8, 0.89 / peak);
  const fade = Math.round(RATE * 0.01);
  for (let i = 0; i < y.length; i++) {
    let g = gain;
    if (i < fade) g *= i / fade;
    if (i > y.length - fade) g *= (y.length - i) / fade;
    y[i] *= g;
  }
  return { wav: toWav(y), dur: y.length / RATE };
}

function toWav(samples) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE');
  w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buf;
}

async function play(ids) {
  const c = audio();
  c.resume?.();
  let t = c.currentTime + 0.05;
  for (const id of ids) {
    const data = await pack.getClip(id);
    if (!data) continue;
    const b = await new Promise((res) => c.decodeAudioData(data.slice(0), res, () => res(null)));
    if (!b) continue;
    const s = c.createBufferSource();
    s.buffer = b;
    s.connect(c.destination);
    s.start(t);
    t += b.duration + 0.07;
  }
}

$('btnSample').addEventListener('click', () => {
  const need = ['d200', 'right'];
  if (!need.every((id) => have.has(id))) { toast('Запиши «Через двести метров» и «Поверните направо»'); return; }
  play(need);
});

// ---------- Передача на мамин телефон ----------
$('btnShare').addEventListener('click', async () => {
  try {
    const blob = await pack.exportPack();
    const file = new File([blob], 'golos-dlya-navigatora.json', { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Голос для навигатора' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast(e.message || 'Не получилось', 4000);
  }
});

$('importFile').addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    const n = await pack.importPack(f);
    await refresh();
    toast(`Голос загружен: ${n} фраз`);
  } catch (err) {
    toast(err.message, 5000);
  }
  e.target.value = '';
});

refresh();
