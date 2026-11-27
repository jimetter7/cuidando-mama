// Utilidades de fecha/hora con zona horaria (sin librerías).
const pad = (n) => String(n).padStart(2, '0');

function parts(ms, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
  const o = {};
  for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value;
  return o;
}
function offsetMs(ms, tz) {
  const p = parts(ms, tz);
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}

/** 'AAAA-MM-DD' + 'HH:MM' en la zona tz → milisegundos UTC */
export function zoned(date, time = '00:00', tz) {
  const [Y, M, D] = date.split('-').map(Number);
  const [h, m] = (time || '00:00').split(':').map(Number);
  const guess = Date.UTC(Y, M - 1, D, h, m);
  const o1 = offsetMs(guess - offsetMs(guess, tz), tz);
  return guess - o1;
}
export function localDate(ms, tz) { const p = parts(ms, tz); return `${p.year}-${p.month}-${p.day}`; }
export function localTime(ms, tz) { const p = parts(ms, tz); return `${pad(+p.hour % 24)}:${p.minute}`; }
export function addDays(s, n) { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); }
export function weekday(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }
export const toMin = (t) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
export const fromMin = (n) => `${pad(Math.floor(n / 60) % 24)}:${pad(n % 60)}`;

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function fmtDate(s) { const [, m, d] = s.split('-').map(Number); return `${DAYS[weekday(s)]} ${d} de ${MONTHS[m - 1]}`; }
