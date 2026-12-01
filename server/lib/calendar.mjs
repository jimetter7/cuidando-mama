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

// Qué se manda a Google Calendar (se elige en la app: Ajustes → Google Calendar)
export const CAL_DEFAULTS = { appt: true, exam: true, ther: true, pick: true, rem: true, dose: false };
const on = (ctx, k) => ({ ...CAL_DEFAULTS, ...(ctx.cats || {}) })[k] === true;
const norm = (s) => (s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function apptEvent(a, ctx) {
  if (!on(ctx, 'appt') || !a.date || a.status === 'pendiente') return null;
  const pro = ctx.pro(a.professionalId);
  const where = a.modality === 'tele' ? 'Teleconsulta' : a.modality === 'domicilio' ? 'A domicilio' : a.place || '';
  const mark = a.status === 'realizado' ? '✓ ' : a.status === 'cancelado' ? '✗ Cancelado: ' : '';
  return {
    summary: `${mark}🩺 ${a.specialty || 'Control médico'}${pro ? ' – ' + pro.name : ''}`,
    location: where,
    description: lines(pro?.phone && `Tel: ${pro.phone}`, a.reason && `Motivo: ${a.reason}`, a.companion && `Acompaña: ${ctx.memberName(a.companion)}`, a.outcome && `Indicaciones: ${a.outcome}`, ctx.link(`#/control/${a.id}`)),
    colorId: COLORS.appt, ...timed(a.date, a.time, null, 60, ctx.tz),
  };
}

export function examEvent(e, ctx) {
  if (!on(ctx, 'exam') || !e.scheduledDate || e.status === 'pendiente') return null;
  return {
    summary: `${e.status === 'agendado' ? '' : '✓ '}🧪 ${e.name}`,
    location: e.place || '',
    description: lines(e.preparation && `Preparación: ${e.preparation}`, e.orderedById && `Lo pidió: ${ctx.pro(e.orderedById)?.name || ''}`, ctx.link(`#/examen/${e.id}`)),
    colorId: COLORS.exam, ...timed(e.scheduledDate, e.scheduledTime, null, 60, ctx.tz),
  };
}

/**
 * Terapias día por día (entre from y to), cada una con su estado:
 *  ✓ realizada · ✗ cancelada / no vino · ❔ sin registrar · agendada / "le toca".
 * Claves: ther_AAAA-MM-DD_s_<visita> | ther_AAAA-MM-DD_t_<terapia>_<hora> | ther_AAAA-MM-DD_p_<plan>
 */
export function therapyDayEvents({ therapies, sessions = [], therapyPlans = [] }, ctx, from, to) {
  const out = {};
  if (!on(ctx, 'ther')) return out;
  const byId = Object.fromEntries(therapies.map((t) => [t.id, t]));
  const who = (t) => (t ? t.label || ctx.pro(t.professionalId)?.name || '' : '');
  const place = (t) => (t?.modality === 'centro' ? t.place || '' : 'En casa');
  const desc = (t, extra) => { const pro = t && ctx.pro(t.professionalId); return lines(extra, pro?.phone && `Tel: ${pro.phone}`, t?.goals && `Objetivos: ${t.goals}`, ctx.link(t ? `#/terapia/${t.id}` : '#/terapias')); };
  const typeOf = (s) => norm(byId[s.therapyId]?.type || therapyPlans.find((p) => p.id === s.planId)?.type);
  const sessByDate = {};
  for (const s of sessions) if (s.date >= from && s.date <= to) (sessByDate[s.date] ||= []).push(s);
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const ss = sessByDate[d] || [];
    const past = d < ctx.today;
    const doneTypes = new Set(ss.map(typeOf));
    for (const s of ss) {
      if (s.status === 'sinterapia') continue; // "no le tocaba": no va al calendario
      const t = byId[s.therapyId];
      const name = `${t?.type || 'Terapia'}${who(t) ? ' – ' + who(t) : ''}`;
      const mark = { realizada: '✓ ', cancelada: '✗ Cancelada: ', ausente: '✗ No vino: ' }[s.status] ?? (past ? '❔ ' : '');
      out[`ther_${d}_s_${s.id}`] = {
        summary: `${mark}🧑‍⚕️ ${name}${s.status === 'programada' && past ? ' (¿se hizo?)' : ''}`,
        location: place(t), description: desc(t, s.notes && `Qué trabajaron: ${s.notes}`),
        colorId: COLORS.ther, ...timed(d, s.start, s.end, 60, ctx.tz),
      };
    }
    const fixed = new Set();
    for (const t of therapies) {
      if (t.active === false || (t.startDate && t.startDate > d) || (t.endDate && t.endDate < d)) continue;
      for (const sl of (t.slots || []).filter((x) => Number(x.day) === weekday(d) && x.start)) {
        fixed.add(norm(t.type));
        if (doneTypes.has(norm(t.type))) continue;
        out[`ther_${d}_t_${t.id}_${sl.start.replace(':', '')}`] = {
          summary: `${past ? '❔ ' : ''}🧑‍⚕️ ${t.type || 'Terapia'}${who(t) ? ' – ' + who(t) : ''}${past ? ' (sin registrar)' : ''}`,
          location: place(t), description: desc(t), colorId: COLORS.ther, ...timed(d, sl.start, sl.end, 60, ctx.tz),
        };
      }
    }
    for (const p of therapyPlans) {
      if (p.active === false || !(p.days || []).map(Number).includes(weekday(d)) || (p.startDate && p.startDate > d)) continue;
      if (fixed.has(norm(p.type)) || doneTypes.has(norm(p.type))) continue;
      const opts = therapies.filter((t) => t.active !== false && norm(t.type) === norm(p.type)).map(who).filter(Boolean);
      out[`ther_${d}_p_${p.id}`] = {
        summary: past ? `❔ 🧑‍⚕️ ${p.type} sin registrar` : `🧑‍⚕️ Le toca ${(p.type || 'terapia').toLowerCase()}`,
        location: '', description: lines(opts.length && `Con: ${opts.join(' o ')}`, ctx.link('#/terapias')),
        colorId: COLORS.ther, start: { date: d }, end: { date: addDays(d, 1) },
      };
    }
  }
  return out;
}

const medNote = (list) => [...new Set(list.map((m) => m.importantNote).filter(Boolean))].map((n) => `⚠️ ${n}`).join('\n');

/** Un evento de día completo por cada fecha de retiro (agrupa los remedios). Los retiros hechos quedan con ✓. */
export function pickupEvents(meds, ctx, from = ctx.today) {
  const out = {};
  if (!on(ctx, 'pick')) return out;
  const by = {}, done = {};
  for (const m of meds) {
    if (m.active !== false && m.nextPickupDate) (by[m.nextPickupDate] ||= []).push(m);
    for (const p of m.pickups || []) if (p.date >= from && p.date <= ctx.today) (done[p.date] ||= []).push(m);
  }
  for (const [date, list] of Object.entries(done)) {
    out[`pick_${date}`] = {
      summary: `✓ 📦 Retirados: ${list.map((m) => m.name).join(', ')}`, location: [...new Set(list.map((m) => m.pickupPlace).filter(Boolean))].join(' / '),
      description: ctx.link('#/remedios'), colorId: COLORS.pick, start: { date }, end: { date: addDays(date, 1) },
    };
  }
  for (const [date, list] of Object.entries(by)) {
    const notes = [...new Set(list.map((m) => m.pickupNotes).filter(Boolean))].join('. ');
    out[`pick_${date}`] = {
      summary: `📦 Retirar remedios: ${list.map((m) => m.name).join(', ')}`,
      location: [...new Set(list.map((m) => m.pickupPlace).filter(Boolean))].join(' / '),
      description: lines(medNote(list), notes && `Llevar: ${notes}`, ctx.link('#/remedios')),
      colorId: COLORS.pick, start: { date }, end: { date: addDays(date, 1) },
    };
  }
  return out;
}

/** Horarios de remedios (opcional): una serie diaria por cada hora. ctx.since(key) da el día en que empezó la serie. */
export function doseEvents(meds, ctx) {
  const out = {};
  if (!on(ctx, 'dose')) return out;
  const slots = {};
  for (const m of meds) {
    if (m.active === false || (m.endDate && m.endDate < ctx.today)) continue;
    for (const t of m.times || []) (slots[t] ||= []).push(m);
  }
  for (const [time, list] of Object.entries(slots)) {
    const key = `dose_${time.replace(':', '')}`;
    const start = ctx.since?.(key) || ctx.today;
    const ends = list.map((m) => m.endDate);
    let rule = 'RRULE:FREQ=DAILY';
    if (ends.every(Boolean)) rule += `;UNTIL=${new Date(zoned(addDays(ends.sort().at(-1), 1), '00:00', ctx.tz)).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')}`;
    out[key] = {
      summary: `💊 ${time} ${list.map((m) => m.name).join(', ')}`, location: '',
      description: lines(list.map((m) => `• ${[m.name, m.dose, m.amount].filter(Boolean).join(' ')}${m.withFood && m.withFood !== 'indiferente' ? ' (' + m.withFood + ')' : ''}`).join('\n'), ctx.link('#/hoy')),
      colorId: COLORS.pick, ...timed(start, time, null, 15, ctx.tz), recurrence: [rule],
    };
  }
  return out;
}

/** Recordatorios varios: un evento por recordatorio (la licencia ocupa todos sus días). */
export function reminderEvents(list, ctx) {
  const out = {};
  if (!on(ctx, 'rem')) return out;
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
  map[key] = { ...(map[key] || {}), h };
  log(`  ✎ ${key.split('_')[0]}`);
  return true;
}

export async function remove(cal, calendarId, key, map, log) {
  await cal.call('DELETE', `/calendars/${encodeURIComponent(calendarId)}/events/${eventId(key)}`, null, [404, 410]);
  delete map[key];
  log(`  ✗ ${key.split('_')[0]}`);
}
