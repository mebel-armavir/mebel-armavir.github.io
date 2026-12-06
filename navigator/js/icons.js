// Стрелки манёвров для верхней панели (статичные SVG)
const ANGLE = {
  'straight': 0, 'slight right': 40, 'right': 90, 'sharp right': 135,
  'slight left': -40, 'left': -90, 'sharp left': -135,
};

const wrap = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export function maneuverIcon(s) {
  if (s.type === 'arrive') {
    return wrap('<path d="M6 21V4"/><path d="M6 4h11l-2.5 4L17 12H6" fill="rgba(255,255,255,.25)"/>');
  }
  if (s.type === 'roundabout' || s.type === 'rotary') {
    return wrap('<circle cx="12" cy="10" r="4.5"/><path d="M12 22v-7.5"/><path d="M16 7l3.5-3.5"/><path d="M15.5 3.5h4v4"/>');
  }
  if (s.modifier === 'uturn') {
    return wrap('<path d="M15 22V10a4 4 0 0 0-8 0v5"/><path d="M4 12l3 3 3-3"/>');
  }
  const a = ANGLE[s.modifier] ?? 0;
  return wrap(`<path d="M12 22v-9"/><g transform="rotate(${a} 12 13)"><path d="M12 13V4"/><path d="M8 8l4-4 4 4"/></g>`);
}

export const speakerOn = wrap('<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>').replace('stroke="#fff"', 'stroke="currentColor"');
export const speakerOff = wrap('<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/>').replace('stroke="#fff"', 'stroke="currentColor"');
