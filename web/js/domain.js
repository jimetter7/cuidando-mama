// Reglas del dominio: qué toca hoy, qué viene, qué está atrasado.
import { state, proName, byId } from './store.js';
import { today, addDays, diffDays, weekday, toMin, nowTime, fmt } from './dates.js';

export const TYPES = {
  med: { label: 'Medicamento', color: 'med', icon: 'pill' },
  pickup: { label: 'Retiro', color: 'med', icon: 'box' },
  appt: { label: 'Control', color: 'appt', icon: 'steth' },
  exam: { label: 'Examen', color: 'exam', icon: 'flask' },
  ther: { label: 'Terapia', color: 'ther', icon: 'therapy' },
  log: { label: 'Bitácora', color: 'log', icon: 'book' },
  rem: { label: 'Recordatorio', color: 'rem', icon: 'bell' },
};

// ---------- Recordatorios varios ----------
export const REM_TYPES = {
  licencia: { label: 'Licencia médica', icon: 'doc', ph: 'Ej. Licencia de mamá, licencia para cuidarla' },
  tramite: { label: 'Trámite', icon: 'folder', ph: 'Ej. Renovar credencial de discapacidad, COMPIN' },
  pago: { label: 'Pago', icon: 'wallet', ph: 'Ej. Pagar Isapre, cuota de la cuidadora' },
  receta: { label: 'Receta / orden', icon: 'edit', ph: 'Ej. Renovar receta retenida, pedir orden' },
  vacuna: { label: 'Vacuna', icon: 'syringe', ph: 'Ej. Vacuna influenza' },
  insumos: { label: 'Compras / insumos', icon: 'cart', ph: 'Ej. Comprar pañales, guantes, suplemento' },
  otro: { label: 'Otro', icon: 'bell', ph: 'Ej. Llamar al CESFAM' },
};
export const remType = (r) => REM_TYPES[r.type] || REM_TYPES.otro;
export const REPEAT = { none: 'No se repite', weekly: 'Cada semana', monthly: 'Cada mes', yearly: 'Cada año' };
export const ADVANCE = { 0: 'El mismo día', 1: '1 día antes', 3: '3 días antes', 7: '1 semana antes', 14: '2 semanas antes' };

/** Siguiente fecha de un recordatorio que se repite (los meses cortos usan su último día). */
export function nextDate(date, repeat, anchorDay) {
  if (repeat === 'weekly') return addDays(date, 7);
  const [y, m] = date.split('-').map(Number);
  const day = anchorDay || Number(date.slice(8));
  const [ny, nm] = repeat === 'yearly' ? [y + 1, m] : repeat === 'monthly' ? (m === 12 ? [y + 1, 1] : [y, m + 1]) : [y, m];
  if (ny === y && nm === m) return date;
  const last = new Date(ny, nm, 0).getDate();
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
}
export const licenseEnd = (r) => (r.startDate && r.days > 0 ? addDays(r.startDate, r.days - 1) : '');
export const remDate = (r) => (r.type === 'licencia' && licenseEnd(r)) || r.date || '';
export function remStatus(r) {
  const date = remDate(r);
  if (r.done) return { key: 'done', level: 'ok', label: 'Hecho' };
  if (!date) return { key: 'nodate', level: '', label: 'Sin fecha' };
  const d = diffDays(today(), date);
  if (d < 0) return { key: 'late', level: 'danger', label: 'Atrasado', days: d };
  if (d <= Math.max(Number(r.advance) || 0, 1)) return { key: 'soon', level: 'warn', label: d === 0 ? 'Hoy' : d === 1 ? 'Mañana' : `En ${d} días`, days: d };
  return { key: 'next', level: 'info', label: `En ${d} días`, days: d };
}
export const remTitle = (r) => r.title || remType(r).label;

export const APPT_STATUS = { programado: 'Programado', realizado: 'Realizado', cancelado: 'Cancelado' };
export const EXAM_STATUS = { pendiente: 'Por agendar', agendado: 'Agendado', realizado: 'Realizado', resultado: 'Con resultado' };
export const SESSION_STATUS = { realizada: 'Realizada', cancelada: 'Cancelada', ausente: 'No vino' };

// ---------- Medicamentos ----------
export function isMedActive(m, date = today()) {
  if (m.active === false) return false;
  if (m.startDate && m.startDate > date) return false;
  if (m.endDate && m.endDate < date) return false;
  return true;
}
export const activeMeds = (date) => state.medications.filter((m) => isMedActive(m, date)).sort((a, b) => a.name.localeCompare(b.name));
export const doseId = (date, medId, time) => `${date}_${medId}_${time.replace(':', '')}`;
export const doseLog = (date, medId, time) => state.doseLogs.find((l) => l.id === doseId(date, medId, time));

export function doseSlots(date = today()) {
  const slots = {};
  for (const m of activeMeds(date)) for (const t of m.times || []) (slots[t] ||= []).push(m);
  return Object.keys(slots).sort().map((time) => ({ time, meds: slots[time] }));
}
export function doseProgress(date = today()) {
  let total = 0, done = 0;
  for (const s of doseSlots(date)) for (const m of s.meds) { total++; if (doseLog(date, m.id, s.time)) done++; }
  return { total, done };
}
export function pickupStatus(m) {
  if (!m.nextPickupDate) return null;
  const d = diffDays(today(), m.nextPickupDate);
  return { days: d, level: d < 0 ? 'danger' : d <= 3 ? 'warn' : 'ok' };
}

// ---------- Terapias ----------
export const therapyWho = (t) => t.label || proName(t.professionalId) || '';
export const therapyTitle = (t) => `${t.type || 'Terapia'}${therapyWho(t) ? ' · ' + therapyWho(t) : ''}`;

// ---------- Planes por especialidad ("le toca kine de lunes a viernes") ----------
export const normType = (s) => (s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const planOn = (p, date) => p.active !== false && (p.days || []).map(Number).includes(weekday(date)) && !(p.startDate && p.startDate > date);
export const planItems = (p) => state.therapies.filter((t) => t.active !== false && normType(t.type) === normType(p.type));
export const planSkipId = (date, planId) => `${date}_plan_${planId}`;
export const planOf = (type) => (state.therapyPlans || []).find((p) => normType(p.type) === normType(type));
/** Sesiones de ese día que responden al plan (una visita de cualquiera de sus opciones, o "no le tocaba"). */
export function planAnswers(p, date) {
  const ids = new Set(state.therapies.filter((t) => normType(t.type) === normType(p.type)).map((t) => t.id));
  return state.sessions.filter((s) => s.date === date && (s.planId === p.id || ids.has(s.therapyId)));
}
/** Días (de hoy hacia atrás) en que le tocaba terapia y nadie registró nada. */
export function pendingPlanDays(back = 7) {
  const out = [];
  const t = today();
  for (let i = 0; i <= back; i++) {
    const date = addDays(t, -i);
    for (const p of state.therapyPlans || []) if (planOn(p, date) && !planAnswers(p, date).length) out.push({ plan: p, date });
  }
  return out;
}
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export function daysText(days = []) {
  const s = [...new Set(days.map(Number))].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
  const key = s.join(',');
  if (key === '1,2,3,4,5') return 'de lunes a viernes';
  if (key === '1,2,3,4,5,6') return 'de lunes a sábado';
  if (s.length === 7) return 'todos los días';
  if (!s.length) return 'sin días definidos';
  return s.map((d) => ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d]).join(', ');
}
export function therapyOn(t, date) {
  if (t.active === false) return [];
  if (t.startDate && t.startDate > date) return [];
  if (t.endDate && t.endDate < date) return [];
  const wd = weekday(date);
  return (t.slots || []).filter((s) => Number(s.day) === wd);
}
export const sessionsOf = (tid) => state.sessions.filter((s) => s.therapyId === tid).sort((a, b) => (b.date + (b.start || '')).localeCompare(a.date + (a.start || '')));

// ---------- Próximos eventos (para "Hoy" y la agenda) ----------
export function upcoming(from = today(), days = 14) {
  const to = addDays(from, days);
  const out = [];
  for (const a of state.appointments) {
    if (a.status === 'cancelado' || a.status === 'realizado' || !a.date || a.date < from || a.date > to) continue;
    out.push({ type: 'appt', date: a.date, time: a.time, title: a.specialty || 'Control médico', sub: [proName(a.professionalId), a.place].filter(Boolean).join(' · '), href: `#/control/${a.id}` });
  }
  for (const e of state.exams) {
    if (e.status !== 'agendado' || !e.scheduledDate || e.scheduledDate < from || e.scheduledDate > to) continue;
    out.push({ type: 'exam', date: e.scheduledDate, time: e.scheduledTime, title: e.name, sub: [e.place, e.preparation ? 'Requiere preparación' : ''].filter(Boolean).join(' · '), href: `#/examen/${e.id}` });
  }
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const fixed = new Set();
    for (const t of state.therapies) for (const s of therapyOn(t, d)) {
      fixed.add(normType(t.type));
      out.push({ type: 'ther', date: d, time: s.start, end: s.end, title: t.type || 'Terapia', sub: therapyWho(t), href: `#/terapia/${t.id}` });
    }
    // Planes sin horario fijo: "le toca kine" (si ese día no hay ya una visita con horario)
    for (const p of state.therapyPlans || []) {
      if (!planOn(p, d) || fixed.has(normType(p.type))) continue;
      const done = planAnswers(p, d);
      if (d === today() && done.length) continue;
      out.push({ type: 'ther', date: d, title: p.type, sub: planItems(p).map(therapyWho).filter(Boolean).join(' o ') || 'Le toca terapia', href: '#/terapias' });
    }
  }
  const pick = {};
  for (const m of activeMeds()) if (m.nextPickupDate && m.nextPickupDate >= from && m.nextPickupDate <= to) (pick[m.nextPickupDate] ||= []).push(m);
  for (const [date, meds] of Object.entries(pick)) {
    out.push({ type: 'pickup', date, title: 'Retirar medicamentos', sub: meds.map((m) => m.name).join(', '), href: '#/remedios' });
  }
  for (const r of state.reminders || []) {
    const date = remDate(r);
    if (r.done || !date || date < from || date > to) continue;
    out.push({ type: 'rem', icon: remType(r).icon, date, time: r.time, title: r.type === 'licencia' ? `Termina: ${remTitle(r)}` : remTitle(r), sub: [remType(r).label, r.repeat && r.repeat !== 'none' ? REPEAT[r.repeat] : ''].filter(Boolean).join(' · '), href: `#/recordatorio/${r.id}` });
  }
  return out.sort((a, b) => (a.date + (a.time || '00:00')).localeCompare(b.date + (b.time || '00:00')));
}

// ---------- Alertas para la portada ----------
export function alerts() {
  const out = [];
  const t = today();
  const late = activeMeds().filter((m) => m.nextPickupDate && m.nextPickupDate < t);
  if (late.length) out.push({ level: 'danger', icon: 'box', title: 'Retiro de remedios atrasado', text: late.map((m) => m.name).join(', '), href: '#/remedios' });
  const soon = activeMeds().filter((m) => m.nextPickupDate && m.nextPickupDate >= t && diffDays(t, m.nextPickupDate) <= 3);
  if (soon.length) {
    const d = soon.map((m) => m.nextPickupDate).sort()[0];
    const n = diffDays(t, d);
    out.push({ level: 'warn', icon: 'box', title: n === 0 ? 'Hoy toca retirar remedios' : n === 1 ? 'Mañana toca retirar remedios' : `Retiro de remedios en ${n} días`, text: soon.map((m) => m.name).join(', '), href: '#/remedios' });
  }
  const pend = state.exams.filter((e) => e.status === 'pendiente');
  if (pend.length) {
    const urgent = pend.filter((e) => e.dueBy && diffDays(t, e.dueBy) <= 14);
    out.push({ level: urgent.length ? 'warn' : 'info', icon: 'flask', title: `${pend.length} examen${pend.length > 1 ? 'es' : ''} por agendar`, text: pend.map((e) => e.name).join(', '), href: '#/citas/examenes' });
  }
  const rems = (state.reminders || []).map((r) => ({ r, s: remStatus(r) }));
  const lateR = rems.filter((x) => x.s.key === 'late');
  if (lateR.length) out.push({ level: 'danger', icon: 'bell', title: lateR.length === 1 ? `Atrasado: ${remTitle(lateR[0].r)}` : `${lateR.length} recordatorios atrasados`, text: lateR.length === 1 ? `Era para el ${fmt(remDate(lateR[0].r))}. Márcalo como hecho o cambia la fecha.` : lateR.map((x) => remTitle(x.r)).join(', '), href: lateR.length === 1 ? `#/recordatorio/${lateR[0].r.id}` : '#/recordatorios' });
  for (const { r, s } of rems.filter((x) => x.s.key === 'soon').sort((a, b) => a.s.days - b.s.days).slice(0, 3)) {
    out.push({ level: 'warn', icon: remType(r).icon, title: r.type === 'licencia' ? `${remTitle(r)}: termina ${s.label.toLowerCase()}` : `${s.label}: ${remTitle(r)}`, text: [remType(r).label, r.time, r.notes].filter(Boolean).join(' · '), href: `#/recordatorio/${r.id}` });
  }
  // Dosis de hoy que ya pasaron hace más de 1 hora y no se marcaron
  const now = toMin(nowTime());
  const missed = [];
  for (const s of doseSlots(t)) if (toMin(s.time) + 60 < now) for (const m of s.meds) if (!doseLog(t, m.id, s.time)) missed.push(`${m.name} (${s.time})`);
  if (missed.length) out.push({ level: 'danger', icon: 'pill', title: 'Dosis sin marcar', text: missed.join(', '), href: '#/hoy' });
  return out;
}

// ---------- Enlaces externos ----------
export function gcalLink({ title, date, time, end, minutes = 60, details = '', location = '' }) {
  const tz = self.APP_CONFIG?.timeZone || 'America/Santiago';
  const d = date.replace(/-/g, '');
  let dates;
  if (time) {
    const [h, m] = time.split(':').map(Number);
    const endMin = end ? toMin(end) : h * 60 + m + minutes;
    const pad = (n) => String(n).padStart(2, '0');
    dates = `${d}T${pad(h)}${pad(m)}00/${d}T${pad(Math.floor(endMin / 60) % 24)}${pad(endMin % 60)}00`;
  } else {
    dates = `${d}/${addDays(date, 1).replace(/-/g, '')}`;
  }
  const p = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, details, location, ctz: tz });
  return `https://calendar.google.com/calendar/render?${p}`;
}
export const mapsLink = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

export function relatedOf(proId) {
  return {
    meds: state.medications.filter((m) => m.prescriberId === proId),
    appts: state.appointments.filter((a) => a.professionalId === proId),
    exams: state.exams.filter((e) => e.orderedById === proId),
    ther: state.therapies.filter((t) => t.professionalId === proId),
  };
}
export { byId };
