// Характер помощника: что сказать и когда.
// Правила: подсказки короткие; шутки только на длинных прямых и никогда рядом с манёвром;
// никакой рекламы и никакой выдуманной дорожной обстановки — только то, что есть в маршруте и GPS.
import { ITEM, isDistance } from './phrases.js';
import { get as prefs } from './settings.js';
import { speak } from './voice.js';
import { spokenDistance, phrase, lowerFirst } from './instructions.js';

const BUCKETS = [[100, 'd100'], [200, 'd200'], [300, 'd300'], [500, 'd500'], [1000, 'd1k'], [2000, 'd2k']];
function bucket(d) {
  let best = BUCKETS[0];
  for (const b of BUCKETS) if (Math.abs(b[0] - d) < Math.abs(best[0] - d)) best = b;
  return best[1];
}

// «Мешок» без повторов: фразы идут в случайном порядке, одна и та же не звучит дважды подряд
const bags = new Map();
function pick(key, ids) {
  const P = prefs().personal;
  const pool = ids.filter((id) => P || !ITEM[id].p);
  const list = pool.length ? pool : ids;
  let b = bags.get(key);
  if (!b || !b.left.length || b.sig !== list.join()) {
    const left = [...list].sort(() => Math.random() - 0.5);
    if (b && left.length > 1 && left[0] === b.last) left.push(left.shift());
    b = { left, last: b?.last, sig: list.join() };
    bags.set(key, b);
  }
  b.last = b.left.shift();
  return b.last;
}

const chance = (p) => Math.random() < p;

function textOf(ids, d) {
  const parts = [];
  ids.forEach((id, i) => {
    if (isDistance(id)) { parts.push(`Через ${spokenDistance(d)}`); return; }
    const t = ITEM[id].text;
    parts.push(i > 0 && isDistance(ids[i - 1]) ? lowerFirst(t) : t);
  });
  return parts.join(' ');
}

function out(ids, { d = 0, step = null, withName = false, priority = 2 } = {}) {
  let text = textOf(ids, d);
  // Название улицы произносит только голос телефона — записать все улицы России нельзя
  if (withName && step?.name) text += `, ${step.name}`;
  return speak({ ids, text, priority });
}

const MOD = {
  right: 'right', left: 'left', 'slight right': 'sright', 'slight left': 'sleft',
  'sharp right': 'hright', 'sharp left': 'hleft', uturn: 'uturn', straight: 'straight',
};

function actionIds(s) {
  const L = (s.modifier || '').includes('left');
  switch (s.type) {
    case 'roundabout':
    case 'rotary': return s.exit >= 1 && s.exit <= 5 ? ['ring', `x${s.exit}`] : null;
    case 'exit roundabout':
    case 'exit rotary': return ['ring_out'];
    case 'fork': return [L ? 'fork_l' : 'fork_r'];
    case 'merge': return [L ? 'merge_l' : 'merge_r'];
    case 'on ramp':
    case 'off ramp': return [L ? 'ramp_l' : 'ramp_r'];
    default: return [MOD[s.modifier] || 'straight'];
  }
}

const JUNCTION = new Set(['turn', 'end of road']);

// stage: far — заранее, near — ближе, now — прямо сейчас
export function maneuver(step, d, stage) {
  const act = actionIds(step);
  if (!act) { // экзотика (6-й съезд с кольца и т.п.) — голосом телефона
    const t = phrase(step);
    return speak({ text: stage === 'now' ? t : `Через ${spokenDistance(d)} ${lowerFirst(t)}`, priority: 2 });
  }
  const P = prefs().personal;
  const k = act[0];
  let ids;

  if (stage === 'far') {
    if (P && JUNCTION.has(step.type) && (k === 'right' || k === 'left') && chance(0.6)) {
      ids = [k === 'right' ? 'p_soon_r' : 'p_soon_l'];
    } else {
      ids = [bucket(d), ...act];
    }
    // Добавка только к повороту на перекрёстке — там перекрёсток точно есть
    if (P && JUNCTION.has(step.type) && ['right', 'left', 'hright', 'hleft'].includes(k)) {
      const r = Math.random();
      if (r < 0.2) ids.push('p_dontmiss');
      else if (r < 0.35) ids.push('p_cross');
    }
  } else if (stage === 'near') {
    ids = [bucket(d), ...act];
  } else {
    if (k === 'uturn' || k === 'hright' || k === 'hleft') ids = ['attention', ...act];
    else if (P && (k === 'sright' || k === 'merge_r') && chance(0.5)) ids = ['p_keep_r'];
    else if (P && (k === 'sleft' || k === 'merge_l') && chance(0.5)) ids = ['p_keep_l'];
    else if (k === 'fork_r' && chance(0.5)) ids = ['p_fork_r'];
    else if (k === 'fork_l' && chance(0.5)) ids = ['p_fork_l'];
    else if (k === 'straight') ids = ['p_straight'];
    else ids = act;
  }
  return out(ids, { d, step, withName: stage !== 'far', priority: stage === 'now' ? 3 : 2 });
}

export function arriveNear(d) {
  return out(prefs().personal ? ['a_near'] : [bucket(d), 'dest'], { d });
}

// Сторона берётся из маршрута (OSRM), а не придумывается
export async function arrived(step) {
  const m = step?.modifier || '';
  const side = m.includes('right') ? ['a_right'] : m.includes('left') ? ['a_left'] : [];
  await out([...side, pick('arrive', ['arr1', 'arr2', 'arr_n'])], { priority: 3 });
  if (prefs().personal) out([pick('bye', ['b1', 'b2'])], { priority: 1 });
}

let lastChat = 0;
export function start() {
  lastChat = Date.now() - 5 * 60e3; // первая шутка не раньше чем через 5 минут
  return out([pick('greet', ['g1', 'g2', 'g3', 'g5', 'g4'])]);
}

export const reroute = () => out([pick('reroute', ['r1', 'r2', 'r3'])]);
export const gpsLost = () => out([prefs().personal ? 'gps_lost_p' : 'gps_lost']);
export const gpsBack = () => out(['gps_ok']);

// Вызывается на каждом обновлении ведения
export function tick({ toNext }) {
  if (!prefs().chatter) return;
  const now = Date.now();
  if (toNext < 2000 || now - lastChat < 10 * 60e3) return;
  lastChat = now;
  out([pick('chat', ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'])], { priority: 0 });
}

// Кнопка «Проверить голос»
export async function test() {
  await out([pick('greet', ['g1', 'g2', 'g3', 'g5', 'g4'])]);
  await out(['d200', 'right'], { d: 200 });
}
