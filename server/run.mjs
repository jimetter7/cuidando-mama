// Nota: el repositorio es público y los registros (logs) de GitHub Actions también.
// Por eso aquí NUNCA se imprimen nombres, remedios, correos ni textos de los avisos.
// 🤖 Robot de la app: corre cada 15 minutos en GitHub Actions.
//  1) Envía las notificaciones push que correspondan.
//  2) Sincroniza el Google Calendar compartido.
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { computeReminders } from './lib/reminders.mjs';
import { calendarClient, apptEvent, examEvent, therapyEvents, pickupEvents, reminderEvents, upsert, remove } from './lib/calendar.mjs';
import { localDate, addDays } from './lib/time.mjs';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) { console.log('⚠️  Falta el secreto FIREBASE_SERVICE_ACCOUNT. Revisa el README, paso 5. (No se hizo nada)'); process.exit(0); }
const sa = JSON.parse(raw);
initializeApp({ credential: cert(sa) });
const db = getFirestore();
const TZ = process.env.TZ_APP || 'America/Santiago';
const repo = process.env.GITHUB_REPOSITORY || '';
const APP_URL = process.env.APP_URL || (repo ? `https://${repo.split('/')[0].toLowerCase()}.github.io/${repo.split('/')[1]}/` : '');
const now = Date.now();
const today = localDate(now, TZ);
const log = (...a) => console.log(...a);

const all = async (col) => (await db.collection(col).get()).docs.map((d) => ({ id: d.id, ...d.data() }));
const where = async (col, f, op, v) => (await db.collection(col).where(f, op, v).get()).docs.map((d) => ({ id: d.id, ...d.data() }));

async function main() {
  const serverRef = db.doc('config/server');
  const [appCfg, serverCfg] = await Promise.all([db.doc('config/app').get(), serverRef.get()]);
  const patientName = appCfg.data()?.patientName || 'Mamá';
  const S = serverCfg.data() || {};

  const [medications, therapies, professionals, members, users, tokens, reminders, therapyPlans, apptsSoon, exams, doseLogs, sessions] = await Promise.all([
    all('medications'), all('therapies'), all('professionals'), all('members'), all('users'), all('pushTokens'), all('reminders'), all('therapyPlans'),
    where('appointments', 'date', '>=', addDays(today, -1)),
    where('exams', 'status', 'in', ['pendiente', 'agendado']),
    where('doseLogs', 'date', '>=', addDays(today, -1)),
    where('sessions', 'date', '>=', addDays(today, -1)),
  ]);
  log(`📅 ${today} · ${medications.length} remedios · ${therapies.length} terapias · ${apptsSoon.length} controles próximos · ${reminders.length} recordatorios · ${tokens.length} dispositivos`);

  // =============== 1) NOTIFICACIONES ===============
  try {
    const due = computeReminders({ medications, therapies, appointments: apptsSoon, exams, doseLogs, sessions, professionals, members, reminders, therapyPlans, patientName }, now, TZ);
    if (due.length && tokens.length) {
      const refs = due.map((r) => db.doc(`notifSent/${r.key.replace(/\//g, '-')}`));
      const sent = await db.getAll(...refs);
      const fresh = due.filter((_, i) => !sent[i].exists);
      const prefsByUid = Object.fromEntries(users.map((u) => [u.id, u.prefs || {}]));
      const memberEmails = new Set(members.map((m) => m.id));
      const validTokens = tokens.filter((t) => memberEmails.has((t.email || '').toLowerCase()));
      const dead = new Set();
      for (const r of fresh) {
        const targets = validTokens.filter((t) => prefsByUid[t.uid]?.[r.category] !== false);
        if (!targets.length) continue;
        const url = APP_URL ? new URL(r.url.replace(/^\.\//, ''), APP_URL).href : r.url;
        const res = await getMessaging().sendEach(targets.map((t) => ({
          token: t.token,
          data: { title: r.title, body: r.body, url, tag: r.key.split(':').slice(0, 2).join(':') },
          webpush: { headers: { Urgency: 'high', TTL: String(6 * 3600) } },
        })));
        res.responses.forEach((x, i) => {
          if (!x.success && ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'].includes(x.error?.code)) dead.add(targets[i].id);
        });
        log(`🔔 aviso de ${r.category} → ${res.successCount}/${targets.length} dispositivos`);
        await db.doc(`notifSent/${r.key.replace(/\//g, '-')}`).set({ at: Timestamp.now(), title: r.title });
      }
      for (const id of dead) await db.doc(`pushTokens/${id}`).delete();
      if (dead.size) log(`🧹 ${dead.size} dispositivos dados de baja`);
    } else log('🔕 Nada que notificar ahora.');
    // Limpieza semanal del registro de envíos
    if (new Date(now).getUTCDay() === 0 && new Date(now).getUTCHours() === 8 && new Date(now).getUTCMinutes() < 15) {
      const old = await db.collection('notifSent').where('at', '<', Timestamp.fromMillis(now - 40 * 864e5)).limit(400).get();
      const b = db.batch(); old.docs.forEach((d) => b.delete(d.ref)); await b.commit();
    }
  } catch (e) { console.error('Error en notificaciones:', e); process.exitCode = 1; }

  // =============== 2) GOOGLE CALENDAR ===============
  const upd = { lastRun: Timestamp.now() };
  try {
    const cal = calendarClient(sa);
    let calendarId = S.calendarId;
    if (calendarId) {
      const r = await cal.call('GET', `/calendars/${encodeURIComponent(calendarId)}`, null, [404]);
      if (r?.status === 404) calendarId = null;
    }
    const mapRef = db.doc('calendarSync/map');
    let map = (await mapRef.get()).data()?.entries || {};
    let wm = S.wm || {};
    if (!calendarId) {
      const c = await cal.call('POST', '/calendars', { summary: `Salud ${patientName}`, description: `Controles, exámenes, terapias y retiros de remedios de ${patientName}. Se actualiza solo desde la app.${APP_URL ? '\n' + APP_URL : ''}`, timeZone: TZ });
      calendarId = c.id; map = {}; wm = {}; upd.acl = [];
      log('🗓️  Calendario creado');
    }
    upd.calendarId = calendarId;

    // Compartir con cada usuario (solo lectura)
    const want = new Set(members.map((m) => m.id.toLowerCase()).filter((e) => e.includes('@')));
    const have = new Set(upd.acl || S.acl || []);
    for (const email of want) if (!have.has(email)) {
      await cal.call('POST', `/calendars/${encodeURIComponent(calendarId)}/acl?sendNotifications=true`, { role: 'reader', scope: { type: 'user', value: email } });
      have.add(email); log('👥 Calendario compartido con una persona nueva');
    }
    for (const email of [...have]) if (!want.has(email)) {
      await cal.call('DELETE', `/calendars/${encodeURIComponent(calendarId)}/acl/${encodeURIComponent('user:' + email)}`, null, [404]);
      have.delete(email); log('👥 Acceso al calendario quitado a una persona');
    }
    upd.acl = [...have];

    const ctx = {
      tz: TZ, today,
      pro: (id) => professionals.find((p) => p.id === id),
      memberName: (e) => members.find((m) => m.id === e)?.name || e,
      link: (hash) => (APP_URL ? `Abrir en la app: ${APP_URL}${hash}` : ''),
    };
    let changes = 0;

    // Controles y exámenes: solo los que cambiaron desde la última vez
    for (const [col, prefix, build] of [['appointments', 'appt', apptEvent], ['exams', 'exam', examEvent]]) {
      let q = db.collection(col);
      if (wm[col]) q = q.where('updatedAt', '>', wm[col]);
      const snap = await q.get();
      for (const d of snap.docs) {
        const doc = { id: d.id, ...d.data() };
        const key = `${prefix}_${d.id}`;
        const ev = build(doc, ctx);
        if (ev) changes += await upsert(cal, calendarId, key, ev, map, log); else if (map[key]) { await remove(cal, calendarId, key, map, log); changes++; }
        if (doc.updatedAt && (!wm[col] || doc.updatedAt > wm[col])) wm[col] = doc.updatedAt;
      }
    }
    // Borrados
    for (const d of await all('deletions')) {
      const key = `${d.col === 'appointments' ? 'appt' : 'exam'}_${d.docId}`;
      if (map[key]) { await remove(cal, calendarId, key, map, log); changes++; }
      await db.doc(`deletions/${d.id}`).delete();
    }
    // Terapias, retiros y recordatorios: se recalculan completos (son pocos)
    const desired = { ...pickupEvents(medications, ctx), ...reminderEvents(reminders, ctx) };
    for (const t of therapies) Object.assign(desired, therapyEvents(t, ctx));
    for (const [key, ev] of Object.entries(desired)) changes += await upsert(cal, calendarId, key, ev, map, log);
    for (const key of Object.keys(map)) if ((key.startsWith('ther_') || key.startsWith('pick_') || key.startsWith('rem_')) && !desired[key]) { await remove(cal, calendarId, key, map, log); changes++; }

    await mapRef.set({ entries: map });
    upd.wm = wm; upd.lastCalendarSync = Timestamp.now(); upd.calendarError = FieldValue.delete();
    log(changes ? `🗓️  ${changes} cambios en el calendario` : '🗓️  Calendario al día');
  } catch (e) {
    console.error('Error en Google Calendar:', e.message);
    upd.calendarError = e.status === 403 && /accessNotConfigured|has not been used|disabled/i.test(e.message)
      ? 'Falta habilitar la "Google Calendar API" en Google Cloud (README, paso 5).'
      : `Error al sincronizar el calendario: ${e.message.slice(0, 200)}`;
    process.exitCode = 1;
  }
  await serverRef.set(upd, { merge: true });
}

main().catch((e) => { console.error(e); process.exit(1); });
