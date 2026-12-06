// Тексты подсказок на русском и форматирование расстояний/времени

const TURN = {
  'uturn': 'Развернитесь',
  'sharp right': 'Резко поверните направо',
  'right': 'Поверните направо',
  'slight right': 'Держитесь правее',
  'straight': 'Двигайтесь прямо',
  'slight left': 'Держитесь левее',
  'left': 'Поверните налево',
  'sharp left': 'Резко поверните налево',
};

const ORD = ['первый', 'второй', 'третий', 'четвёртый', 'пятый', 'шестой', 'седьмой', 'восьмой'];
const side = (m) => (m.includes('left') ? 'левее' : 'правее');

// Только действие: «Поверните направо»
export function action(s) {
  const m = s.modifier;
  switch (s.type) {
    case 'arrive': return 'Вы прибыли';
    case 'depart': return 'Начинаем маршрут';
    case 'roundabout':
    case 'rotary': return s.exit ? `На кольце ${ORD[s.exit - 1] || s.exit + '-й'} съезд` : 'Проезжайте по кольцу';
    case 'exit roundabout':
    case 'exit rotary': return 'Съезжайте с кольца';
    case 'fork': return `На развилке держитесь ${side(m)}`;
    case 'merge': return `Перестройтесь ${side(m)}`;
    case 'on ramp': return `Держитесь ${side(m)} на съезд`;
    case 'off ramp': return `Съезжайте ${m.includes('left') ? 'налево' : 'направо'}`;
    case 'end of road': return `В конце дороги ${(TURN[m] || 'поверните').toLowerCase()}`;
    case 'continue':
    case 'new name': return !m || m === 'straight' ? 'Продолжайте прямо' : TURN[m] || 'Продолжайте прямо';
    default: return TURN[m] || 'Продолжайте прямо';
  }
}

// Действие + куда: «Поверните направо, Тверская улица»
export function phrase(s) {
  const a = action(s);
  return s.name && s.type !== 'arrive' ? `${a}, ${s.name}` : a;
}

export const lowerFirst = (t) => t.charAt(0).toLowerCase() + t.slice(1);

function plural(n, one, few, many) {
  const n10 = n % 10, n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
  return many;
}

// Для голоса: «350 метров», «1,5 километра», «12 километров»
export function spokenDistance(m) {
  if (m < 1000) {
    const r = m < 100 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 50) * 50;
    if (r < 1000) return `${r} метров`;
  }
  const km = m < 10000 ? Math.round(m / 100) / 10 : Math.round(m / 1000);
  if (Number.isInteger(km)) return `${km} ${plural(km, 'километр', 'километра', 'километров')}`;
  return `${String(km).replace('.', ',')} километра`;
}

// Для экрана: «350 м», «1,5 км»
export function displayDistance(m) {
  if (m < 1000) {
    const r = m < 100 ? Math.round(m / 10) * 10 : Math.round(m / 50) * 50;
    if (r < 1000) return `${r} м`;
  }
  const km = m < 10000 ? Math.round(m / 100) / 10 : Math.round(m / 1000);
  return `${String(km).replace('.', ',')} км`;
}

export function displayDuration(sec) {
  const min = Math.max(1, Math.round(sec / 60));
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60), mm = min % 60;
  return mm ? `${h} ч ${mm} мин` : `${h} ч`;
}

export function arrivalClock(sec) {
  const d = new Date(Date.now() + sec * 1000);
  return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}
