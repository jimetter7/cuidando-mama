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
  resultados: { label: 'Resultados', icon: 'flask', ph: 'Ej. Retirar resultados del examen, revisar resultados en línea' },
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

export const APPT_STATUS = { pendiente: 'Por agendar', programado: 'Programado', realizado: 'Realizado', cancelado: 'Cancelado' };
export const EXAM_STATUS = { pendiente: 'Por agendar', agendado: 'Agendado', realizado: 'Realizado', resultado: 'Con resultado' };
export const SESSION_STATUS = { realizada: 'Realizada', programada: 'Agendada', cancelada: 'Cancelada', ausente: 'No vino' };

// ---------- Medicamentos ----------
// Estado: 'uso' | 'revisar' (terminó: preguntar al profesional si sigue) | 'suspendido' | 'terminado'
export function medState(m, date = today()) {
  const st = m.status || (m.active === false ? 'suspendido' : 'uso');
  if (st !== 'uso') return st;
  if (m.endDate && m.endDate < date) return m.reviewAtEnd === false ? 'terminado' : 'revisar';
  return 'uso';
}
export const MED_STATE = { uso: 'En uso', revisar: 'Por revisar', suspendido: 'Suspendido', terminado: 'Terminado' };
export function isMedActive(m, date = today()) {
  if (m.startDate && m.startDate > date) return false;
  if (m.endDate && m.endDate < date) return false;
  // Si se dejó de dar (suspendido o por revisar), se conserva como activo en los días anteriores a ese cambio
  if (m.active === false || (m.status && m.status !== 'uso')) return !!(m.statusSince && date < m.statusSince);
  return true;
}
export const medsToReview = () => state.medications.filter((m) => medState(m) === 'revisar').sort((a, b) => a.name.localeCompare(b.name));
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
  return state.sessions.filter((s) => s.date === date && s.status !== 'programada' && (s.planId === p.id || ids.has(s.therapyId)));
}
/** Desde qué hora se pregunta por la terapia de hoy (a medianoche no tiene sentido preguntar por el día que recién empieza). */
export const askFrom = (p) => { const a = p.askAt || '19:00'; return a < '12:00' ? a : '12:00'; };
/** Días (de hoy hacia atrás) en que le tocaba terapia y nadie registró nada. */
export function pendingPlanDays(back = 7) {
  const out = [];
  const t = today();
  for (let i = 0; i <= back; i++) {
    const date = addDays(t, -i);
    for (const p of state.therapyPlans || []) {
      if (i === 0 && nowTime() < askFrom(p)) continue;
      if (planOn(p, date) && !planAnswers(p, date).length) out.push({ plan: p, date });
    }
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
    // Visitas agendadas para ese día puntual
    for (const s of state.sessions) {
      if (s.date !== d || s.status !== 'programada') continue;
      const t = byId('therapies', s.therapyId);
      fixed.add(normType(t?.type));
      out.push({ type: 'ther', date: d, time: s.start, end: s.end, title: t?.type || 'Terapia', sub: [t ? therapyWho(t) : '', 'Agendada'].filter(Boolean).join(' · '), href: t ? `#/terapia/${t.id}` : '#/terapias' });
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

// ---------- Calendario: todo lo que hubo o habrá cada día ----------
// Devuelve un Map 'AAAA-MM-DD' → lista de eventos (pasados y futuros) entre from y to.
// Cada evento: { type, icon?, time?, end?, title, sub, href, tag?: [texto, clase], off?, plan?, span? }
export function calendarEvents(from, to) {
  const map = new Map();
  const t = today();
  const add = (date, it) => { if (!date || date < from || date > to) return; if (!map.has(date)) map.set(date, []); map.get(date).push({ date, ...it }); };

  for (const a of state.appointments) {
    if (a.status === 'pendiente') { if (a.dueBy) add(a.dueBy, { type: 'appt', title: `Plazo: ${a.specialty || 'control médico'}`, sub: 'Control por agendar', href: `#/control/${a.id}`, tag: ['Por agendar', 'warn'] }); continue; }
    const tag = a.status === 'realizado' ? ['Realizado', 'ok'] : a.status === 'cancelado' ? ['Cancelado', ''] : a.date < t ? ['¿Se hizo?', 'warn'] : null;
    add(a.date, { type: 'appt', time: a.time, title: a.specialty || 'Control médico', sub: [proName(a.professionalId), a.modality === 'tele' ? 'Teleconsulta' : a.modality === 'domicilio' ? 'A domicilio' : a.place].filter(Boolean).join(' · '), href: `#/control/${a.id}`, tag, off: a.status === 'cancelado' });
  }
  for (const e of state.exams) {
    if (e.status !== 'pendiente' && e.scheduledDate) add(e.scheduledDate, { type: 'exam', time: e.scheduledTime, title: e.name, sub: [e.place, e.status === 'agendado' && e.preparation ? 'Requiere preparación' : ''].filter(Boolean).join(' · '), href: `#/examen/${e.id}`, tag: e.status === 'agendado' ? (e.scheduledDate < t ? ['¿Se hizo?', 'warn'] : null) : [EXAM_STATUS[e.status], 'ok'] });
    else if (e.status === 'pendiente' && e.dueBy) add(e.dueBy, { type: 'exam', title: `Plazo: ${e.name}`, sub: 'Examen por agendar', href: `#/examen/${e.id}`, tag: ['Por agendar', 'warn'] });
  }

  // Terapias registradas
  const sessByDate = {};
  for (const s of state.sessions) {
    if (!s.date || s.date < from || s.date > to) continue;
    (sessByDate[s.date] ||= []).push(s);
    const th = byId('therapies', s.therapyId);
    if (s.status === 'sinterapia') {
      const p = (state.therapyPlans || []).find((x) => x.id === s.planId);
      // Si igual hubo una visita de esa especialidad ese día, el "no le tocaba" no se muestra
      const real = p && state.sessions.some((x) => x.date === s.date && x.status !== 'sinterapia' && x.status !== 'cancelada' && normType(byId('therapies', x.therapyId)?.type) === normType(p.type));
      if (!real) add(s.date, { type: 'ther', title: p?.type || 'Terapia', sub: 'Anotado: ese día no le tocaba · toca para corregir', href: '#/terapias', action: 'skip-edit', id: s.id, tag: ['No le tocaba', ''], off: true });
      continue;
    }
    add(s.date, {
      type: 'ther', time: s.start, end: s.end, title: th?.type || 'Terapia',
      sub: [th ? therapyWho(th) : '', s.notes].filter(Boolean).join(' · '),
      href: th ? `#/terapia/${th.id}` : '#/terapias',
      tag: s.status === 'realizada' ? (s.fee || th?.fee ? (s.paid ? ['Pagada', 'ok'] : ['Por pagar', 'warn']) : ['Realizada', 'ok']) : s.status === 'programada' ? (s.date < t ? ['¿Se hizo?', 'warn'] : ['Agendada', 'info']) : [SESSION_STATUS[s.status] || s.status, ''],
      off: s.status !== 'realizada' && s.status !== 'programada',
    });
  }
  // Terapias programadas (horario fijo o "le toca") que aún no tienen registro
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const ss = sessByDate[d] || [];
    // Especialidades que ya tienen algo registrado ese día (con cualquiera de sus opciones, o "no le tocaba")
    const doneTypes = new Set(ss.map((s) => normType(byId('therapies', s.therapyId)?.type || (state.therapyPlans || []).find((p) => p.id === s.planId)?.type)));
    const fixed = new Set();
    for (const th of state.therapies) for (const sl of therapyOn(th, d)) {
      fixed.add(normType(th.type));
      if (doneTypes.has(normType(th.type))) continue;
      add(d, { type: 'ther', time: sl.start, end: sl.end, title: th.type || 'Terapia', sub: therapyWho(th), href: `#/terapia/${th.id}`, tag: d < t ? ['Sin registrar', 'warn'] : null });
    }
    for (const p of state.therapyPlans || []) {
      if (!planOn(p, d) || fixed.has(normType(p.type)) || doneTypes.has(normType(p.type))) continue;
      add(d, { type: 'ther', title: p.type, sub: planItems(p).map(therapyWho).filter(Boolean).join(' o ') || 'Le toca terapia', href: '#/terapias', plan: p, tag: d < t ? ['Sin registrar', 'warn'] : d === t ? ['Por registrar', 'warn'] : null });
    }
  }

  // Remedios: inicio/fin de tratamientos y retiros (hechos, próximos y los siguientes calculados)
  const pick = {}, picked = {};
  for (const m of state.medications) {
    if (m.startDate && m.endDate) add(m.startDate, { type: 'med', icon: 'pill', title: `Empieza: ${m.name}`, sub: [m.dose, `hasta el ${fmt(m.endDate)}`].filter(Boolean).join(' · '), href: `#/remedio/${m.id}` });
    if (m.endDate) add(m.endDate, { type: 'med', icon: 'pill', title: `Último día: ${m.name}`, sub: m.dose || '', href: `#/remedio/${m.id}` });
    for (const p of m.pickups || []) if (p.date >= from && p.date <= to) (picked[p.date] ||= []).push({ m, by: p.by });
    if (!isMedActive(m) || !m.nextPickupDate) continue;
    let d = m.nextPickupDate;
    for (let i = 0; i < 24 && d <= to; i++) {
      if (d >= from) (pick[d] ||= []).push({ m, first: i === 0 });
      if (!(Number(m.pickupEveryDays) > 0)) break;
      d = addDays(d, Number(m.pickupEveryDays));
    }
  }
  for (const [date, list] of Object.entries(picked)) {
    const by = [...new Set(list.map((x) => x.by).filter(Boolean))].join(', ');
    add(date, { type: 'pickup', title: 'Retiró medicamentos', sub: [list.map((x) => x.m.name).join(', '), by].filter(Boolean).join(' · '), href: '#/remedios', tag: ['Hecho', 'ok'] });
  }
  for (const [date, list] of Object.entries(pick)) {
    add(date, { type: 'pickup', title: 'Retirar medicamentos', sub: list.map((x) => x.m.name).join(', '), href: '#/remedios', tag: date < t ? ['Atrasado', 'danger'] : list.every((x) => !x.first) ? ['Estimado', ''] : null });
  }

  // Recordatorios (con sus repeticiones futuras) y licencias (todos los días que dura)
  for (const r of state.reminders || []) {
    const rt = remType(r);
    const href = `#/recordatorio/${r.id}`;
    const date = remDate(r);
    if (r.type === 'licencia' && r.startDate && date) {
      add(r.startDate, { type: 'rem', icon: rt.icon, title: `Empieza: ${remTitle(r)}`, sub: `${r.days} días, hasta el ${fmt(date)}`, href });
      const a = r.startDate > from ? addDays(r.startDate, 1) : from;
      for (let d = a; d < date && d <= to; d = addDays(d, 1)) add(d, { type: 'rem', icon: rt.icon, span: true, title: remTitle(r), sub: `Día ${diffDays(r.startDate, d) + 1} de ${r.days}`, href });
    }
    if (date) add(date, { type: 'rem', icon: rt.icon, time: r.time, title: r.type === 'licencia' ? `Termina: ${remTitle(r)}` : remTitle(r), sub: [rt.label, r.repeat && r.repeat !== 'none' ? REPEAT[r.repeat] : ''].filter(Boolean).join(' · '), href, tag: r.done ? ['Hecho', 'ok'] : date < t ? ['Atrasado', 'danger'] : null });
    if (r.lastDone && r.lastDone !== date) add(r.lastDone, { type: 'rem', icon: rt.icon, title: remTitle(r), sub: [rt.label, r.lastDoneBy ? firstWord(r.lastDoneBy) : ''].filter(Boolean).join(' · '), href, tag: ['Hecho', 'ok'] });
    if (!r.done && date && r.repeat && r.repeat !== 'none') {
      let d = nextDate(date, r.repeat, r.anchorDay);
      for (let i = 0; i < 60 && d && d <= to; i++, d = nextDate(d, r.repeat, r.anchorDay)) add(d, { type: 'rem', icon: rt.icon, time: r.time, title: remTitle(r), sub: [rt.label, REPEAT[r.repeat]].join(' · '), href });
    }
  }

  const order = (x) => (x.span ? '0' : x.time ? '2' + x.time : '1');
  for (const list of map.values()) list.sort((a, b) => order(a).localeCompare(order(b)));
  return map;
}
const firstWord = (s) => (s || '').split(' ')[0];
export const dayEvents = (date) => calendarEvents(date, date).get(date) || [];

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
  const rev = medsToReview();
  if (rev.length) out.push({ level: 'warn', icon: 'pill', title: rev.length === 1 ? `Revisar si sigue: ${rev[0].name}` : `${rev.length} remedios por revisar`, text: 'Terminó el tiempo indicado: pregunta al profesional si se siguen dando.', href: rev.length === 1 ? `#/remedio/${rev[0].id}` : '#/remedios' });
  const pa = state.appointments.filter((a) => a.status === 'pendiente');
  if (pa.length) {
    const urgent = pa.filter((a) => a.dueBy && diffDays(t, a.dueBy) <= 14);
    out.push({ level: urgent.length ? 'warn' : 'info', icon: 'steth', title: `${pa.length} control${pa.length > 1 ? 'es' : ''} por agendar`, text: pa.map((a) => a.specialty || 'Control').join(', '), href: pa.length === 1 ? `#/control/${pa[0].id}` : '#/citas/controles' });
  }
  const pend = state.exams.filter((e) => e.status === 'pendiente');
  if (pend.length) {
    const urgent = pend.filter((e) => e.dueBy && diffDays(t, e.dueBy) <= 14);
    out.push({ level: urgent.length ? 'warn' : 'info', icon: 'flask', title: `${pend.length} examen${pend.length > 1 ? 'es' : ''} por agendar`, text: pend.map((e) => e.name).join(', '), href: '#/citas/examenes' });
  }
  const rems = (state.reminders || []).map((r) => ({ r, s: remStatus(r) }));
  const lateR = rems.filter((x) => x.s.key === 'late');
  if (lateR.length) out.push({ level: 'danger', icon: 'bell', title: lateR.length === 1 ? `Atrasado: ${remTitle(lateR[0].r)}` : `${lateR.length} recordatorios atrasados`, text: lateR.length === 1 ? `Era para el ${fmt(remDate(lateR[0].r))}. Márcalo como hecho o cambia la fecha.` : lateR.map((x) => remTitle(x.r)).join(', '), href: lateR.length === 1 ? `#/recordatorio/${lateR[0].r.id}` : '#/recordatorios' });
  // (Las dosis sin marcar se muestran arriba en "Hoy", listas para marcar)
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

// ---------- Licencias en curso (para "Hoy": qué día de la licencia vamos) ----------
export function activeLicenses(date = today()) {
  return (state.reminders || [])
    .filter((r) => r.type === 'licencia' && r.startDate && licenseEnd(r) && r.startDate <= date && licenseEnd(r) >= date)
    .map((r) => ({ r, day: diffDays(r.startDate, date) + 1, total: Number(r.days), left: diffDays(date, licenseEnd(r)), end: licenseEnd(r) }));
}
/** Recordatorios pendientes, los más urgentes primero (atrasados, luego por fecha; sin fecha al final). */
export function pendingReminders() {
  return (state.reminders || []).filter((r) => !r.done).sort((a, b) => (remDate(a) || '9999').localeCompare(remDate(b) || '9999'));
}

// ---------- Terapeutas particulares: ciclo de pago, visitas y cuánto se les debe ----------
const pad2 = (n) => String(n).padStart(2, '0');
const cycleStartIn = (y, m, D) => `${y}-${pad2(m)}-${pad2(Math.min(D, new Date(y, m, 0).getDate()))}`;
export const cycleDayOf = (t) => Math.min(Math.max(Math.round(Number(t?.cycleDay)) || 1, 1), 31);
/** Ciclo por cantidad de días (ej. cada 30 días desde el 15 nov), en vez de mensual. */
export const cycleByDays = (t) => t?.cycleMode === 'dias' && Math.round(Number(t.cycleDays)) > 0 && !!t.cycleStart;
/** Intervalos de pago elegidos a mano en el calendario (pueden tener largos distintos). */
export const cleanPeriods = (list) => (Array.isArray(list) ? list : []).filter((p) => p && p.start && p.end && p.start <= p.end).sort((a, b) => a.start.localeCompare(b.start));
export const cycleManual = (t) => t?.cycleMode === 'manual' && cleanPeriods(t.periods).length > 0;
const spanDays = (p) => diffDays(p.start, p.end) + 1;
/**
 * Ciclo que contiene la fecha según los intervalos elegidos. Fuera de ellos:
 * antes del primero y después del último se repite el largo del intervalo más cercano;
 * entre dos intervalos, el espacio que queda es su propio ciclo.
 * Devuelve { start, end, idx } (idx = número del intervalo elegido, o -1 si es calculado).
 */
export function periodCycle(list, date) {
  const P = cleanPeriods(list);
  if (!P.length) return null;
  const i = P.findIndex((p) => p.start <= date && p.end >= date);
  if (i >= 0) return { start: P[i].start, end: P[i].end, idx: i };
  const first = P[0], last = P[P.length - 1];
  if (date < first.start) {
    const n = spanDays(first), k = Math.ceil(diffDays(date, first.start) / n);
    const start = addDays(first.start, -k * n);
    return { start, end: addDays(start, n - 1), idx: -1 };
  }
  if (date > last.end) {
    const n = spanDays(last), from = addDays(last.end, 1);
    const start = addDays(from, Math.floor(diffDays(from, date) / n) * n);
    return { start, end: addDays(start, n - 1), idx: -1 };
  }
  const j = P.findIndex((p) => p.start > date); // hueco entre P[j-1] y P[j]
  return { start: addDays(P[j - 1].end, 1), end: addDays(P[j].start, -1), idx: -1 };
}
/** El ciclo es el mes calendario (del 1 a fin de mes). */
export const isCalendarMonth = (t) => !cycleByDays(t) && !cycleManual(t) && cycleDayOf(t) === 1;
/** Cómo se describe el ciclo de pago de una terapeuta. */
export function cycleText(t) {
  if (cycleManual(t)) {
    const P = cleanPeriods(t.periods), last = P[P.length - 1];
    return `${P.length === 1 ? '1 intervalo elegido' : `${P.length} intervalos elegidos`} en el calendario; después del ${fmt(last.end, { weekday: false })} sigue cada ${spanDays(last)} días`;
  }
  if (cycleByDays(t)) return `Cada ${Math.round(Number(t.cycleDays))} días, contando desde el ${fmt(t.cycleStart, { weekday: false, year: true })}`;
  const D = cycleDayOf(t);
  return D === 1 ? 'Mensual, del 1 a fin de mes' : `Mensual, del ${D} de cada mes al ${D - 1} del siguiente`;
}
/** Ciclo de pago que contiene la fecha. Mensual (ej. del 15 al 14) o cada N días desde una fecha. */
export function cycleOf(t, date = today()) {
  if (cycleManual(t)) { const c = periodCycle(t.periods, date); return { start: c.start, end: c.end }; }
  if (cycleByDays(t)) {
    const n = Math.round(Number(t.cycleDays));
    const start = addDays(t.cycleStart, Math.floor(diffDays(t.cycleStart, date) / n) * n);
    return { start, end: addDays(start, n - 1) };
  }
  const D = cycleDayOf(t);
  const [y, m] = date.split('-').map(Number);
  let [sy, sm] = [y, m];
  if (date < cycleStartIn(y, m, D)) [sy, sm] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const [ny, nm] = sm === 12 ? [sy + 1, 1] : [sy, sm + 1];
  return { start: cycleStartIn(sy, sm, D), end: addDays(cycleStartIn(ny, nm, D), -1) };
}
export const cycleLabel = (c) => `${fmt(c.start, { weekday: false })} – ${fmt(c.end, { weekday: false })}`;
export const isPaidTherapy = (t) => Number(t?.fee) > 0;
export const sessFee = (s, t) => Number(s.fee) || Number(t?.fee) || 0;
/** Resumen de las visitas de una terapia entre dos fechas (o todas). */
export function visitSummary(t, { start = '', end = '9999' } = {}) {
  const list = state.sessions.filter((s) => s.therapyId === t.id && s.date >= start && s.date <= end);
  const done = list.filter((s) => s.status === 'realizada').sort((a, b) => a.date.localeCompare(b.date));
  const unpaid = done.filter((s) => !s.paid);
  const sum = (l) => l.reduce((a, s) => a + sessFee(s, t), 0);
  return { list, done, unpaid, missed: list.filter((s) => s.status === 'cancelada' || s.status === 'ausente'), total: sum(done), owed: sum(unpaid) };
}
/** Ciclos (del más nuevo al más antiguo) en que hubo visitas, empezando por el actual. */
export function cyclesOf(t) {
  const out = [];
  const seen = new Set();
  const add = (c) => { if (!seen.has(c.start)) { seen.add(c.start); out.push(c); } };
  add(cycleOf(t));
  for (const s of state.sessions) if (s.therapyId === t.id && s.date) add(cycleOf(t, s.date));
  return out.sort((a, b) => b.start.localeCompare(a.start));
}
