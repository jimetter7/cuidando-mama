// Sincroniza la app con un Google Calendar compartido ("Salud Mamá").
// El calendario pertenece a la cuenta de servicio de Firebase y se comparte
// (solo lectura) con cada usuario de la app.
import crypto from 'node:crypto';
import { JWT } from 'google-auth-library';
import { addDays, weekday, toMin, fromMin, zoned } from './time.mjs';
import { REM_EMOJI, REM_LABEL } from './reminders.mjs';

const API = 'https://www.googleapis.com/calendar/v3';
const COLORS = { appt: '9', exam: '3', ther: '6', pick: '10', rem: '7' };
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

export function calendarClient(serviceAccount) {
  const jwt = new JWT({ email: serviceAccount.client_email, key: serviceAccount.private_key, scopes: ['https://www.googleapis.com/auth/calendar'] });
  async function call(method, path, body, okStatuses = []) {
    const { token } = await jwt.getAccessToken();
    const res = await fetch(API + path, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    if (res.ok || okStatuses.includes(res.status)) return res.status === 204 ? null : res.json().catch(() => null).then((j) => ({ status: res.status, ...j }));
    const txt = await res.text();
    const err = new Error(`Calendar ${method} ${path} → ${res.status}: ${txt.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return { call };
}

const hash = (o) => crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex').slice(0, 16);
export const eventId = (key) => 'ev' + crypto.createHash('sha1').update(key).digest('hex'); // solo 0-9a-f: válido para Calendar

// ---------- Construcción de eventos ----------
function timed(date, time, endTime, minutes, tz) {
  if (!time) return { start: { date }, end: { date: addDays(date, 1) } };
  const endMin = endTime && toMin(endTime) > toMin(time) ? toMin(endTime) : toMin(time) + minutes;
  return { start: { dateTime: `${date}T${time}:00`, timeZone: tz }, end: { dateTime: `${date}T${fromMin(Math.min(endMin, 23 * 60 + 59))}:00`, timeZone: tz } };
}
const lines = (...xs) => xs.filter(Boolean).join('\n');

export function apptEvent(a, ctx) {
  if (!a.date || a.status === 'cancelado') return null;
  const pro = ctx.pro(a.professionalId);
  const where = a.modality === 'tele' ? 'Teleconsulta' : a.modality === 'domicilio' ? 'A domicilio' : a.place || '';
  return {
    summary: `${a.status === 'realizado' ? '✓ ' : ''}🩺 ${a.specialty || 'Control médico'}${pro ? ' – ' + pro.name : ''}`,
    location: where,
    description: lines(pro?.phone && `Tel: ${pro.phone}`, a.reason && `Motivo: ${a.reason}`, a.companion && `Acompaña: ${ctx.memberName(a.companion)}`, a.outcome && `Indicaciones: ${a.outcome}`, ctx.link(`#/control/${a.id}`)),
    colorId: COLORS.appt, ...timed(a.date, a.time, null, 60, ctx.tz),
  };
}

export function examEvent(e, ctx) {
  if (!e.scheduledDate || e.status === 'pendiente') return null;
  return {
    summary: `${e.status === 'agendado' ? '' : '✓ '}🧪 ${e.name}`,
    location: e.place || '',
    description: lines(e.preparation && `Preparación: ${e.preparation}`, e.orderedById && `Lo pidió: ${ctx.pro(e.orderedById)?.name || ''}`, ctx.link(`#/examen/${e.id}`)),
    colorId: COLORS.exam, ...timed(e.scheduledDate, e.scheduledTime, null, 60, ctx.tz),
  };
}

/** Una serie semanal por cada horario distinto de la terapia. Devuelve { key: event } */
export function therapyEvents(t, ctx) {
  const out = {};
  if (t.active === false) return out;
  const groups = {};
  for (const s of t.slots || []) if (s.start) (groups[`${s.start}_${s.end || ''}`] ||= { start: s.start, end: s.end, days: [] }).days.push(Number(s.day));
  const pro = ctx.pro(t.professionalId);
  for (const [gk, g] of Object.entries(groups)) {
    let first = t.startDate || ctx.today;
    for (let i = 0; i < 7 && !g.days.includes(weekday(first)); i++) first = addDays(first, 1);
    let rule = `RRULE:FREQ=WEEKLY;BYDAY=${[...new Set(g.days)].map((d) => BYDAY[d]).join(',')}`;
    if (t.endDate) rule += `;UNTIL=${new Date(zoned(addDays(t.endDate, 1), '00:00', ctx.tz)).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`;
    out[`ther_${t.id}_${gk}`] = {
      summary: `🧑‍⚕️ ${t.type || 'Terapia'}${pro ? ' – ' + pro.name : ''}`,
      location: t.modality === 'centro' ? t.place || '' : 'En casa',
      description: lines(pro?.phone && `Tel: ${pro.phone}`, t.goals && `Objetivos: ${t.goals}`, ctx.link(`#/terapia/${t.id}`)),
      colorId: COLORS.ther, ...timed(first, g.start, g.end, 60, ctx.tz), recurrence: [rule],
    };
  }
  return out;
}

/** Un evento de día completo por cada fecha de retiro (agrupa los remedios). */
export function pickupEvents(meds, ctx) {
  const by = {};
  for (const m of meds) if (m.active !== false && m.nextPickupDate) (by[m.nextPickupDate] ||= []).push(m);
  const out = {};
  for (const [date, list] of Object.entries(by)) {
    out[`pick_${date}`] = {
      summary: `📦 Retirar remedios: ${list.map((m) => m.name).join(', ')}`,
      location: [...new Set(list.map((m) => m.pickupPlace).filter(Boolean))].join(' / '),
      description: lines([...new Set(list.map((m) => m.pickupNotes).filter(Boolean))].join('. ') && `Llevar: ${[...new Set(list.map((m) => m.pickupNotes).filter(Boolean))].join('. ')}`, ctx.link('#/remedios')),
      colorId: COLORS.pick, start: { date }, end: { date: addDays(date, 1) },
    };
  }
  return out;
}

/** Recordatorios varios: un evento por recordatorio (la licencia ocupa todos sus días). */
export function reminderEvents(list, ctx) {
  const out = {};
  for (const r of list) {
    if (!r.date) continue;
    const name = r.title || REM_LABEL[r.type] || 'Recordatorio';
    const em = REM_EMOJI[r.type] || '🔔';
    const done = r.done ? '✓ ' : '';
    const base = { location: '', colorId: COLORS.rem, description: lines(r.notes, r.assignedTo && `Se encarga: ${ctx.memberName(r.assignedTo)}`, ctx.link(`#/recordatorio/${r.id}`)) };
    if (r.type === 'licencia' && r.startDate && r.startDate <= r.date) {
      out[`rem_${r.id}`] = { ...base, summary: `${done}${em} ${name}${r.days ? ` (${r.days} días)` : ''}`, start: { date: r.startDate }, end: { date: addDays(r.date, 1) } };
    } else {
      out[`rem_${r.id}`] = { ...base, summary: `${done}${em} ${name}`, ...timed(r.date, r.time, null, 30, ctx.tz) };
    }
  }
  return out;
}

// ---------- Sincronización ----------
export async function upsert(cal, calendarId, key, event, map, log) {
  const h = hash(event);
  if (map[key]?.h === h) return false;
  const id = eventId(key);
  const body = { ...event, id, status: 'confirmed', reminders: { useDefault: true } };
  const p = `/calendars/${encodeURIComponent(calendarId)}/events`;
  if (map[key]) {
    const r = await cal.call('PUT', `${p}/${id}`, body, [404]);
    if (r?.status === 404) await cal.call('POST', p, body);
  } else {
    const r = await cal.call('POST', p, body, [409]);
    if (r?.status === 409) await cal.call('PUT', `${p}/${id}`, body); // ya existía (p. ej. borrado antes)
  }
  map[key] = { h };
  log(`  ✎ ${key.split('_')[0]}`);
  return true;
}

export async function remove(cal, calendarId, key, map, log) {
  await cal.call('DELETE', `/calendars/${encodeURIComponent(calendarId)}/events/${eventId(key)}`, null, [404, 410]);
  delete map[key];
  log(`  ✗ ${key.split('_')[0]}`);
}
