// Calcula qué recordatorios corresponde enviar ahora. Función pura: fácil de probar.
import { zoned, localDate, addDays, weekday, toMin, fromMin, fmtDate } from './time.mjs';

export const LOOKBACK_MS = 3 * 3600e3; // si el robot se atrasa, igual envía lo de las últimas 3 h

const isActive = (m, date) => m.active !== false && !(m.startDate && m.startDate > date) && !(m.endDate && m.endDate < date);
const doseKey = (date, medId, time) => `${date}_${medId}_${time.replace(':', '')}`;
const medLabel = (m) => [m.name, m.dose].filter(Boolean).join(' ');

/**
 * data: { medications, therapies, appointments, exams, doseLogs, sessions, professionals, patientName }
 * Devuelve [{ key, at, category, title, body, url }]
 */
export function computeReminders(data, now, tz) {
  const out = [];
  const pname = data.patientName || 'Mamá';
  const proName = (id) => data.professionals.find((p) => p.id === id)?.name || '';
  const taken = new Set(data.doseLogs.map((l) => l.id));
  const today = localDate(now, tz);
  const days = [addDays(today, -1), today, addDays(today, 1)];
  const add = (r) => { if (r.at <= now && r.at > now - LOOKBACK_MS) out.push(r); };

  // ---- Remedios: a la hora de cada dosis, y aviso si quedó sin marcar ----
  for (const date of days) {
    const slots = {};
    for (const m of data.medications) if (isActive(m, date)) for (const t of m.times || []) (slots[t] ||= []).push(m);
    for (const [time, meds] of Object.entries(slots)) {
      const pending = meds.filter((m) => !taken.has(doseKey(date, m.id, time)));
      if (!pending.length) continue;
      add({ key: `dose:${date}:${time}`, at: zoned(date, time, tz), category: 'doses', url: './#/hoy',
        title: `💊 Remedios de las ${time}`, body: pending.map((m) => [medLabel(m), m.amount].filter(Boolean).join(' · ')).join('\n') + '\nToca para marcarlos.' });
      add({ key: `dosemiss:${date}:${time}`, at: zoned(date, time, tz) + 60 * 60e3, category: 'doses', url: './#/hoy',
        title: `⚠️ Falta marcar remedios de las ${time}`, body: `${pending.map((m) => m.name).join(', ')}. Si ya se los dieron, márcalos en la app.` });
    }
  }

  // ---- Retiro de remedios ----
  const byPickup = {};
  for (const m of data.medications) if (isActive(m, today) && m.nextPickupDate) (byPickup[m.nextPickupDate] ||= []).push(m);
  for (const [date, meds] of Object.entries(byPickup)) {
    const names = meds.map((m) => m.name).join(', ');
    const places = [...new Set(meds.map((m) => m.pickupPlace).filter(Boolean))].join(' / ');
    const notes = [...new Set(meds.map((m) => m.pickupNotes).filter(Boolean))].join('. ');
    add({ key: `pick:${date}:d2`, at: zoned(addDays(date, -2), '10:00', tz), category: 'pickups', url: './#/remedios',
      title: `📦 Retiro de remedios el ${fmtDate(date)}`, body: `${names}${places ? ' · ' + places : ''}` });
    add({ key: `pick:${date}:d0`, at: zoned(date, '08:00', tz), category: 'pickups', url: './#/remedios',
      title: '📦 Hoy toca retirar remedios', body: `${names}${places ? ' en ' + places : ''}${notes ? '. Llevar: ' + notes : ''}` });
    add({ key: `pick:${date}:late`, at: zoned(addDays(date, 1), '10:00', tz), category: 'pickups', url: './#/remedios',
      title: '📦 ¿Se retiraron los remedios?', body: `Ayer tocaba retirar ${names}. Márcalo como "Retirado" en la app.` });
  }

  // ---- Controles médicos ----
  for (const a of data.appointments) {
    if (a.status !== 'programado' || !a.date) continue;
    const what = `${a.specialty || 'Control médico'}`;
    const detail = [a.time, proName(a.professionalId), a.modality === 'tele' ? 'Teleconsulta' : a.modality === 'domicilio' ? 'A domicilio' : a.place].filter(Boolean).join(' · ');
    const comp = a.companion ? `\nAcompaña: ${(data.members || []).find((m) => m.id === a.companion)?.name || a.companion}` : '';
    add({ key: `appt:${a.id}:${a.date}:d1`, at: zoned(addDays(a.date, -1), '19:00', tz), category: 'appointments', url: `./#/control/${a.id}`,
      title: `🩺 Mañana: ${what}`, body: `${detail}${comp}${a.reason ? '\n' + a.reason : ''}` });
    const at = a.time ? zoned(a.date, a.time, tz) - 2 * 3600e3 : zoned(a.date, '08:00', tz);
    add({ key: `appt:${a.id}:${a.date}:${a.time || 'day'}:h2`, at, category: 'appointments', url: `./#/control/${a.id}`,
      title: a.time ? `🩺 A las ${a.time}: ${what}` : `🩺 Hoy: ${what}`, body: detail });
  }

  // ---- Exámenes ----
  for (const e of data.exams) {
    if (e.status === 'agendado' && e.scheduledDate) {
      const detail = [e.scheduledTime, e.place].filter(Boolean).join(' · ');
      add({ key: `exam:${e.id}:${e.scheduledDate}:d1`, at: zoned(addDays(e.scheduledDate, -1), '19:00', tz), category: 'exams', url: `./#/examen/${e.id}`,
        title: `🧪 Mañana: ${e.name}`, body: `${detail}${e.preparation ? '\nPreparación: ' + e.preparation : ''}` });
      const at = e.scheduledTime ? zoned(e.scheduledDate, e.scheduledTime, tz) - 2 * 3600e3 : zoned(e.scheduledDate, '07:00', tz);
      add({ key: `exam:${e.id}:${e.scheduledDate}:${e.scheduledTime || 'day'}:h2`, at, category: 'exams', url: `./#/examen/${e.id}`,
        title: `🧪 Hoy: ${e.name}`, body: `${detail}${e.preparation ? '\nPreparación: ' + e.preparation : ''}` });
    }
    if (e.status === 'pendiente' && e.dueBy) {
      for (const n of [7, 2]) {
        add({ key: `examdue:${e.id}:${e.dueBy}:${n}`, at: zoned(addDays(e.dueBy, -n), '10:00', tz), category: 'exams', url: `./#/examen/${e.id}`,
          title: `🧪 Falta agendar: ${e.name}`, body: `Hay que hacerlo antes del ${fmtDate(e.dueBy)}.${e.orderedById ? ' Lo pidió ' + proName(e.orderedById) + '.' : ''}` });
      }
    }
  }
  // Lunes: resumen de exámenes pendientes sin fecha límite
  const noDue = data.exams.filter((e) => e.status === 'pendiente' && !e.dueBy);
  if (noDue.length && weekday(today) === 1) {
    add({ key: `examweekly:${today}`, at: zoned(today, '10:00', tz), category: 'exams', url: './#/citas/examenes',
      title: `🧪 ${noDue.length} examen${noDue.length > 1 ? 'es' : ''} por agendar`, body: noDue.map((e) => e.name).join(', ') });
  }

  // ---- Terapias: 1 hora antes, y recordatorio para registrar la visita ----
  for (const t of data.therapies) {
    if (t.active === false) continue;
    for (const date of days) {
      if ((t.startDate && t.startDate > date) || (t.endDate && t.endDate < date)) continue;
      for (const s of (t.slots || []).filter((s) => Number(s.day) === weekday(date) && s.start)) {
        const who = proName(t.professionalId);
        add({ key: `ther:${t.id}:${date}:${s.start}`, at: zoned(date, s.start, tz) - 3600e3, category: 'therapies', url: `./#/terapia/${t.id}`,
          title: `🧑‍⚕️ ${s.start}: ${t.type || 'Terapia'}`, body: `${who ? 'Viene ' + who : 'Terapia de ' + pname}${s.end ? ` (${s.start}–${s.end})` : ''}` });
        const logged = (data.sessions || []).some((x) => x.therapyId === t.id && x.date === date);
        if (!logged) {
          const end = s.end ? toMin(s.end) + 30 : toMin(s.start) + 90;
          add({ key: `thervisit:${t.id}:${date}:${s.start}`, at: zoned(date, fromMin(end), tz), category: 'therapies', url: `./#/terapia/${t.id}`,
            title: `¿Cómo estuvo ${t.type || 'la terapia'}?`, body: `Registra la visita${who ? ' de ' + who : ''} (o márcala como cancelada).` });
        }
      }
    }
  }
  return out;
}
