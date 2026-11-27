// Reglas del dominio: qué toca hoy, qué viene, qué está atrasado.
import { state, proName, byId } from './store.js';
import { today, addDays, diffDays, weekday, toMin, nowTime } from './dates.js';

export const TYPES = {
  med: { label: 'Medicamento', color: 'med', icon: 'pill' },
  pickup: { label: 'Retiro', color: 'med', icon: 'box' },
  appt: { label: 'Control', color: 'appt', icon: 'steth' },
  exam: { label: 'Examen', color: 'exam', icon: 'flask' },
  ther: { label: 'Terapia', color: 'ther', icon: 'therapy' },
  log: { label: 'Bitácora', color: 'log', icon: 'book' },
};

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
export const therapyTitle = (t) => `${t.type || 'Terapia'}${t.professionalId ? ' · ' + proName(t.professionalId) : ''}`;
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
    for (const t of state.therapies) for (const s of therapyOn(t, d)) {
      out.push({ type: 'ther', date: d, time: s.start, end: s.end, title: t.type || 'Terapia', sub: proName(t.professionalId), href: `#/terapia/${t.id}` });
    }
  }
  const pick = {};
  for (const m of activeMeds()) if (m.nextPickupDate && m.nextPickupDate >= from && m.nextPickupDate <= to) (pick[m.nextPickupDate] ||= []).push(m);
  for (const [date, meds] of Object.entries(pick)) {
    out.push({ type: 'pickup', date, title: 'Retirar medicamentos', sub: meds.map((m) => m.name).join(', '), href: '#/remedios' });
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
