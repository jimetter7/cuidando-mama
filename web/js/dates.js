// Fechas como texto 'AAAA-MM-DD' y horas 'HH:MM' (hora local).
const pad = (n) => String(n).padStart(2, '0');
export const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const DAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const DAYS_LETTER = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const toStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const today = () => toStr(new Date());
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return toStr(d); };
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000); // b - a
export const weekday = (s) => parse(s).getDay();
export const monthKey = (s) => s.slice(0, 7);
export const toMin = (t) => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };

export function fmt(s, { long = false, year = false, weekday: wd = true } = {}) {
  if (!s) return '';
  const d = parse(s);
  const showYear = year || d.getFullYear() !== new Date().getFullYear();
  if (long) return `${wd ? DAYS[d.getDay()] + ' ' : ''}${d.getDate()} de ${MONTHS[d.getMonth()]}${showYear ? ' de ' + d.getFullYear() : ''}`;
  return `${wd ? DAYS_SHORT[d.getDay()] + ' ' : ''}${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${showYear ? ' ' + d.getFullYear() : ''}`;
}

export function rel(s) {
  if (!s) return '';
  const n = diffDays(today(), s);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  if (n > 1) return n < 14 ? `en ${n} días` : n < 60 ? `en ${Math.round(n / 7)} semanas` : `en ${Math.round(n / 30)} meses`;
  const m = -n;
  return m < 14 ? `hace ${m} días` : m < 60 ? `hace ${Math.round(m / 7)} semanas` : `hace ${Math.round(m / 30)} meses`;
}

export function dayLabel(s) {
  const n = diffDays(today(), s);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  const t = fmt(s, { long: true });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export const fmtTime = (t) => t || '';
export const monthLabel = (key) => { const [y, m] = key.split('-').map(Number); const t = `${MONTHS[m - 1]} ${y}`; return t[0].toUpperCase() + t.slice(1); };
export const age = (birth) => { if (!birth) return null; const b = parse(birth), n = new Date(); let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return a; };
export const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches'; };
