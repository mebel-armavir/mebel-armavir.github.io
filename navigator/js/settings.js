// Настройки голоса, хранятся на телефоне
const KEY = 'nav.settings';
const DEF = {
  source: 'mine',   // mine — записи владельца голоса, tts — голос телефона
  personal: true,   // обращения «мам», «мамуль»
  chatter: true,    // шутки на длинных прямых
};

let cur = { ...DEF };
try { cur = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* нет хранилища */ }

export const get = () => cur;
export function set(patch) {
  cur = { ...cur, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* ок */ }
}
