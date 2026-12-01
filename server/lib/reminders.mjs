// Calcula qué recordatorios corresponde enviar ahora. Función pura: fácil de probar.
import { zoned, localDate, addDays, weekday, toMin, fromMin, fmtDate } from './time.mjs';

export const LOOKBACK_MS = 3 * 3600e3; // si el robot se atrasa, igual envía lo de las últimas 3 h
export const DOSE_CHECK_MIN = 15;      // minutos después de la hora del remedio: "¿ya se los dieron?"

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
  // until: después de esa hora el aviso ya no sirve (lo reemplaza otro más nuevo)
  const add = (r) => { if (r.at <= now && r.at > now - LOOKBACK_MS && !(r.until && now >= r.until)) { delete r.until; out.push(r); } };

  // ---- Remedios: a la hora de cada dosis, y 15 min después si nadie la marcó ----
  for (const date of days) {
    const slots = {};
    for (const m of data.medications) if (isActive(m, date)) for (const t of m.times || []) (slots[t] ||= []).push(m);
    for (const [time, meds] of Object.entries(slots)) {
      const pending = meds.filter((m) => !taken.has(doseKey(date, m.id, time)));
      if (!pending.length) continue;
      const at = zoned(date, time, tz), check = at + DOSE_CHECK_MIN * 60e3;
      add({ key: `dose:${date}:${time}`, at, until: check, category: 'doses', url: './#/hoy',
        title: `💊 Remedios de las ${time}`, body: pending.map((m) => [medLabel(m), m.amount].filter(Boolean).join(' · ')).join('\n') + '\nToca para marcarlos.' });
      add({ key: `dosemiss:${date}:${time}`, at: check, category: 'doses', url: './#/hoy',
        title: `⏰ ¿Ya le dieron los remedios de las ${time}?`, body: `Falta marcar: ${pending.map((m) => m.name).join(', ')}.\nSi ya se los dieron, márcalos en la app.` });
    }
  }

  // ---- Retiro de remedios ----
  const byPickup = {};
  for (const m of data.medications) if (isActive(m, today) && m.nextPickupDate) (byPickup[m.nextPickupDate] ||= []).push(m);
  for (const [date, meds] of Object.entries(byPickup)) {
    const names = meds.map((m) => m.name).join(', ');
    const places = [...new Set(meds.map((m) => m.pickupPlace).filter(Boolean))].join(' / ');
    const notes = [...new Set(meds.map((m) => m.pickupNotes).filter(Boolean))].join('. ');
    // Notas importantes (ej. "pedir receta renovada antes del retiro"): se avisan con una semana de anticipación
    const important = meds.filter((m) => m.importantNote).map((m) => `${m.name}: ${m.importantNote}`);
    const imp = important.length ? '\n⚠️ ' + important.join('\n⚠️ ') : '';
    if (important.length) add({ key: `pick:${date}:note7`, at: zoned(addDays(date, -7), '10:00', tz), category: 'pickups', url: './#/remedios',
      title: `⚠️ Antes del retiro del ${fmtDate(date)}`, body: important.join('\n') });
    add({ key: `pick:${date}:d2`, at: zoned(addDays(date, -2), '10:00', tz), category: 'pickups', url: './#/remedios',
      title: `📦 Retiro de remedios el ${fmtDate(date)}`, body: `${names}${places ? ' · ' + places : ''}${imp}` });
    add({ key: `pick:${date}:d0`, at: zoned(date, '08:00', tz), category: 'pickups', url: './#/remedios',
      title: '📦 Hoy toca retirar remedios', body: `${names}${places ? ' en ' + places : ''}${notes ? '. Llevar: ' + notes : ''}${imp}` });
    add({ key: `pick:${date}:late`, at: zoned(addDays(date, 1), '10:00', tz), category: 'pickups', url: './#/remedios',
      title: '📦 ¿Se retiraron los remedios?', body: `Ayer tocaba retirar ${names}. Márcalo como "Retirado" en la app.` });
  }

  // ---- Remedios cuyo tratamiento terminó: revisar con el profesional si se sigue dando ----
  for (const m of data.medications) {
    const review = m.status === 'revisar' || (m.active !== false && m.status !== 'suspendido' && m.endDate && m.endDate < today && m.reviewAtEnd !== false);
    if (!review) continue;
    const since = m.status === 'revisar' ? m.statusSince || today : addDays(m.endDate, 1);
    const who = proName(m.prescriberId);
    for (const n of [0, 7]) {
      add({ key: `medreview:${m.id}:${since}:${n}`, at: zoned(addDays(since, n), '10:00', tz), category: 'pickups', url: `./#/remedio/${m.id}`,
        title: `💊 Revisar si sigue: ${m.name}`, body: `${n ? 'Sigue pendiente: ' : ''}Terminó el tiempo indicado. Pregunta${who ? ' a ' + who : ' al profesional'} si se lo siguen dando, y márcalo en la app.` });
    }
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

  // Controles por agendar ("control en 3 meses"): recordar pedir la hora antes del plazo
  for (const a of data.appointments) {
    if (a.status !== 'pendiente' || !a.dueBy) continue;
    for (const n of [14, 7, 2]) {
      add({ key: `apptdue:${a.id}:${a.dueBy}:${n}`, at: zoned(addDays(a.dueBy, -n), '10:00', tz), category: 'appointments', url: `./#/control/${a.id}`,
        title: `🩺 Falta pedir hora: ${a.specialty || 'control médico'}`, body: `El control debería ser antes del ${fmtDate(a.dueBy)}.${a.professionalId ? ' Con ' + proName(a.professionalId) + '.' : ''}` });
    }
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
        const logged = (data.sessions || []).some((x) => x.therapyId === t.id && x.date === date && x.status !== 'programada');
        if (!logged) {
          const end = s.end ? toMin(s.end) + 30 : toMin(s.start) + 90;
          add({ key: `thervisit:${t.id}:${date}:${s.start}`, at: zoned(date, fromMin(end), tz), category: 'therapies', url: `./#/terapia/${t.id}`,
            title: `¿Cómo estuvo ${t.type || 'la terapia'}?`, body: `Registra la visita${who ? ' de ' + who : ''} (o márcala como cancelada).` });
        }
      }
    }
  }
  // ---- Visitas de terapia agendadas para un día puntual ----
  for (const s of data.sessions || []) {
    if (s.status !== 'programada' || !s.date || !days.includes(s.date)) continue;
    const t = data.therapies.find((x) => x.id === s.therapyId);
    const name = t?.type || 'Terapia';
    const who = t ? t.label || proName(t.professionalId) : '';
    if (s.start) add({ key: `sess:${s.id}:${s.date}:${s.start}`, at: zoned(s.date, s.start, tz) - 3600e3, category: 'therapies', url: `./#/terapia/${s.therapyId}`,
      title: `🧑‍⚕️ ${s.start}: ${name}`, body: who ? `Con ${who}` : `Terapia de ${pname}` });
    const end = s.end ? toMin(s.end) + 30 : s.start ? toMin(s.start) + 90 : toMin('19:00');
    add({ key: `sessvisit:${s.id}:${s.date}`, at: zoned(s.date, fromMin(Math.min(end, 23 * 60)), tz), category: 'therapies', url: `./#/terapia/${s.therapyId}`,
      title: `¿Cómo estuvo ${name.toLowerCase()}?`, body: `Marca en la app si se hizo${who ? ' con ' + who : ''} o si se canceló.` });
  }
  // ---- Días de terapia por especialidad: "¿con quién tuvo kine hoy?" si nadie lo registró ----
  const norm = (s) => (s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const p of data.therapyPlans || []) {
    if (p.active === false) continue;
    const ids = new Set(data.therapies.filter((t) => norm(t.type) === norm(p.type)).map((t) => t.id));
    for (const date of days.slice(0, 2)) { // ayer y hoy
      if (!(p.days || []).map(Number).includes(weekday(date)) || (p.startDate && p.startDate > date)) continue;
      const answered = (data.sessions || []).some((s) => s.date === date && s.status !== 'programada' && (s.planId === p.id || ids.has(s.therapyId)));
      if (answered) continue;
      const who = data.therapies.filter((t) => t.active !== false && ids.has(t.id)).map((t) => t.label || proName(t.professionalId)).filter(Boolean);
      add({ key: `plan:${p.id}:${date}`, at: zoned(date, p.askAt || '19:00', tz), category: 'therapies', url: './#/terapias',
        title: `🧑‍⚕️ ¿Con quién tuvo ${(p.type || 'terapia').toLowerCase()} hoy?`,
        body: `${who.length ? who.join(', ') + ' u otra persona.' : ''} Márcalo en la app, o "Hoy no le tocaba".`.trim() });
    }
  }

  // ---- Recordatorios varios (licencias, trámites, pagos…) ----
  for (const r of data.reminders || []) {
    if (r.done || !r.date) continue;
    const em = REM_EMOJI[r.type] || '🔔';
    const name = r.title || REM_LABEL[r.type] || 'Recordatorio';
    const lic = r.type === 'licencia';
    if (lic && r.remind === false) continue; // licencia sin aviso (solo se muestra en la app)
    const url = `./#/recordatorio/${r.id}`;
    const who = r.assignedTo ? (data.members || []).find((m) => m.id === r.assignedTo)?.name || '' : '';
    const extra = [who && `Se encarga: ${who}`, r.notes].filter(Boolean).join('\n');
    const adv = Math.max(0, Number(r.advance) || 0);
    for (const n of [...new Set([adv, 0])]) {
      const at = n === 0 ? (r.time ? zoned(r.date, r.time, tz) - 3600e3 : zoned(r.date, '09:00', tz)) : zoned(addDays(r.date, -n), '10:00', tz);
      const when = n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`;
      add(lic
        ? { key: `rem:${r.id}:${r.date}:${n}`, at, category: 'reminders', url,
          title: `${em} La licencia termina ${when}`, body: `${name} · ${fmtDate(r.date)}. Si hay que renovarla, pide la nueva a tiempo.${extra ? '\n' + extra : ''}` }
        : { key: `rem:${r.id}:${r.date}:${n}`, at, category: 'reminders', url,
          title: `${em} ${when[0].toUpperCase() + when.slice(1)}: ${name}`, body: [n ? fmtDate(r.date) + (r.time ? ' a las ' + r.time : '') : r.time && `A las ${r.time}`, extra].filter(Boolean).join('\n') || 'Toca para ver el detalle.' });
    }
    add({ key: `rem:${r.id}:${r.date}:late`, at: zoned(addDays(r.date, 1), '10:00', tz), category: 'reminders', url,
      title: lic ? `${em} Ayer terminó la licencia` : `${em} ¿Se hizo? ${name}`,
      body: lic ? `${name}. Si se renovó, agrega la nueva licencia en la app; si no, márcala como gestionada.` : `Era para el ${fmtDate(r.date)}. Márcalo como hecho en la app (o cambia la fecha).` });
  }
  return out;
}

export const REM_EMOJI = { licencia: '📄', resultados: '🧪', tramite: '🗂️', pago: '💳', receta: '📝', vacuna: '💉', insumos: '🛒', otro: '🔔' };
export const REM_LABEL = { licencia: 'Licencia médica', resultados: 'Resultados', tramite: 'Trámite', pago: 'Pago', receta: 'Receta / orden', vacuna: 'Vacuna', insumos: 'Compras / insumos', otro: 'Recordatorio' };
