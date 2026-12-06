// Голосовые подсказки. Сейчас — встроенный синтез речи телефона (бесплатно, работает офлайн).
// Следующий этап «свой голос»: say() будет проигрывать фразы, записанные человеком с его согласия.
const KEY = 'nav.voice';
let enabled = true;
let ruVoice = null;

try { enabled = localStorage.getItem(KEY) !== 'off'; } catch { /* приватный режим */ }

const supported = 'speechSynthesis' in window;

function pickVoice() {
  const voices = speechSynthesis.getVoices();
  ruVoice = voices.find((v) => v.lang?.toLowerCase().startsWith('ru') && v.localService) ||
            voices.find((v) => v.lang?.toLowerCase().startsWith('ru')) || null;
}
if (supported) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

// iPhone разрешает звук только после нажатия — вызываем из обработчика кнопки
export function unlock() {
  if (!supported) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0;
  speechSynthesis.speak(u);
}

export function say(text) {
  if (!enabled || !supported || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ru-RU';
  if (ruVoice) u.voice = ruVoice;
  u.rate = 1.03;
  speechSynthesis.speak(u);
}

export const isEnabled = () => enabled && supported;
export const isSupported = () => supported;

export function setEnabled(on) {
  enabled = on;
  if (!on && supported) speechSynthesis.cancel();
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ок */ }
}
