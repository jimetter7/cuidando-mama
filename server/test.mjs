// Pruebas rápidas (sin internet): node test.mjs
import assert from 'node:assert/strict';
import { computeReminders } from './lib/reminders.mjs';
import { zoned, localDate, localTime } from './lib/time.mjs';
import { apptEvent, therapyDayEvents, pickupEvents, doseEvents, reminderEvents, eventId } from './lib/calendar.mjs';

const TZ = 'America/Santiago';
// zonas horarias
const t = zoned('2026-11-27', '08:00', TZ);
assert.equal(localDate(t, TZ), '2026-11-27');
assert.equal(localTime(t, TZ), '08:00');
assert.equal(localTime(zoned('2026-07-15', '19:30', TZ), TZ), '19:30'); // invierno

const base = {
  medications: [
    { id: 'm1', name: 'Losartán', dose: '50 mg', times: ['08:00', '20:00'], nextPickupDate: '2026-11-29', pickupPlace: 'CESFAM' },
    { id: 'm2', name: 'Aspirina', dose: '100 mg', times: ['08:00'], active: false },
  ],
  therapies: [{ id: 't1', type: 'Kinesiología', professionalId: 'p1', slots: [{ day: 5, start: '10:00', end: '11:00' }] }],
  appointments: [{ id: 'a1', specialty: 'Neurología', date: '2026-11-28', time: '10:30', status: 'programado', professionalId: 'p2' }],
  exams: [{ id: 'e1', name: 'TAC', status: 'agendado', scheduledDate: '2026-11-28', scheduledTime: '08:00', preparation: 'Ayuno' },
          { id: 'e2', name: 'Perfil lipídico', status: 'pendiente', dueBy: '2026-11-29' }],
  doseLogs: [], sessions: [], members: [],
  professionals: [{ id: 'p1', name: 'Paula Rojas' }, { id: 'p2', name: 'Dra. Muñoz' }],
};
const at = (d, h) => zoned(d, h, TZ);
const keys = (now, data = base) => computeReminders(data, now, TZ).map((r) => r.key).sort();

// Viernes 27-nov 08:05 → dosis de las 08:00 (solo Losartán, Aspirina está suspendida)
let r = computeReminders(base, at('2026-11-27', '08:05'), TZ);
const dose = r.find((x) => x.key === 'dose:2026-11-27:08:00');
assert.ok(dose && dose.body.includes('Losartán') && !dose.body.includes('Aspirina'));
// Si ya se marcó, no avisa
assert.ok(!keys(at('2026-11-27', '08:05'), { ...base, doseLogs: [{ id: '2026-11-27_m1_0800' }] }).includes('dose:2026-11-27:08:00'));
// 08:16 → "¿ya le dieron los remedios?" (15 min después) y ya no el aviso de la hora
assert.ok(keys(at('2026-11-27', '08:16')).includes('dosemiss:2026-11-27:08:00'));
assert.ok(!keys(at('2026-11-27', '08:16')).includes('dose:2026-11-27:08:00'));
assert.ok(!keys(at('2026-11-27', '08:10')).includes('dosemiss:2026-11-27:08:00'));
// Si se marcó, no pregunta
assert.ok(!keys(at('2026-11-27', '08:16'), { ...base, doseLogs: [{ id: '2026-11-27_m1_0800' }] }).includes('dosemiss:2026-11-27:08:00'));
// 09:10 → la kine (10:00) avisa 1 h antes
assert.ok(keys(at('2026-11-27', '09:10')).includes('dosemiss:2026-11-27:08:00'));
assert.ok(keys(at('2026-11-27', '09:10')).includes('ther:t1:2026-11-27:10:00'));
// 10:05 → retiro en 2 días; 11:35 → registrar la visita
assert.ok(keys(at('2026-11-27', '10:05')).includes('pick:2026-11-29:d2'));
assert.ok(keys(at('2026-11-27', '10:05')).includes('examdue:e2:2026-11-29:2'));
assert.ok(keys(at('2026-11-27', '11:35')).includes('thervisit:t1:2026-11-27:10:00'));
// 19:05 → control y examen de mañana
const ev = keys(at('2026-11-27', '19:05'));
assert.ok(ev.includes('appt:a1:2026-11-28:d1') && ev.includes('exam:e1:2026-11-28:d1'));
// Sábado 08:31 → control a las 10:30 (2 h antes)
assert.ok(keys(at('2026-11-28', '08:31')).includes('appt:a1:2026-11-28:10:30:h2'));
// Control por agendar: avisa 14, 7 y 2 días antes del plazo
const pa = { ...base, appointments: [{ id: 'a9', specialty: 'Fisiatría', status: 'pendiente', dueBy: '2026-12-04' }] };
assert.ok(keys(at('2026-11-27', '10:05'), pa).includes('apptdue:a9:2026-12-04:7'));
assert.ok(!keys(at('2026-11-27', '10:05'), pa).some((k) => k.startsWith('appt:')));
assert.equal(apptEvent({ id: 'a9', status: 'pendiente', date: '' }, { tz: TZ, cats: { appt: true }, pro: () => null, memberName: (e) => e, link: () => '' }), null);
// Nada antiguo (> 3 h)
assert.ok(!keys(at('2026-11-27', '23:59')).includes('dose:2026-11-27:08:00'));

// Calendario
const ctx = { tz: TZ, today: '2026-11-27', pro: (id) => base.professionals.find((p) => p.id === id), memberName: (e) => e, link: () => '' };
const ae = apptEvent(base.appointments[0], ctx);
assert.equal(ae.start.dateTime, '2026-11-28T10:30:00');
assert.equal(ae.end.dateTime, '2026-11-28T11:30:00');
// Terapias día por día, con su estado
const thPlans = [{ id: 'pl1', type: 'Fonoaudiología', days: [1, 2, 3, 4, 5], startDate: '2026-11-20' }];
const thTher = [...base.therapies, { id: 't5', type: 'Fonoaudiología', label: 'Daniela' }];
const tev = (sessions, c = ctx) => therapyDayEvents({ therapies: thTher, sessions, therapyPlans: thPlans }, c, '2026-11-20', '2026-12-04');
let tv = tev([]);
assert.equal(tv['ther_2026-11-27_t_t1_1000'].start.dateTime, '2026-11-27T10:00:00');      // viernes de hoy: agendada
assert.ok(tv['ther_2026-11-20_t_t1_1000'].summary.startsWith('❔'));                        // viernes pasado sin registrar
assert.equal(tv['ther_2026-12-01_p_pl1'].summary, '🧑‍⚕️ Le toca fonoaudiología');            // plan: día completo
assert.ok(!tv['ther_2026-11-28_p_pl1']);                                                     // sábado no
tv = tev([{ id: 's1', therapyId: 't1', date: '2026-11-20', status: 'realizada', start: '10:05', end: '11:00' },
  { id: 's2', therapyId: 't5', date: '2026-11-24', status: 'cancelada' },
  { id: 's3', planId: 'pl1', therapyId: '', date: '2026-11-25', status: 'sinterapia' },
  { id: 's4', therapyId: 't5', date: '2026-12-02', status: 'programada', start: '15:00' }]);
assert.ok(tv['ther_2026-11-20_s_s1'].summary.startsWith('✓') && !tv['ther_2026-11-20_t_t1_1000']);
assert.ok(tv['ther_2026-11-24_s_s2'].summary.startsWith('✗ Cancelada') && !tv['ther_2026-11-24_p_pl1']);
assert.ok(!tv['ther_2026-11-25_s_s3'] && !tv['ther_2026-11-25_p_pl1']);                     // "no le tocaba": nada
assert.equal(tv['ther_2026-12-02_s_s4'].start.dateTime, '2026-12-02T15:00:00');
assert.deepEqual(tev([], { ...ctx, cats: { ther: false } }), {});                            // desactivado
// Controles cancelados quedan marcados; categorías apagadas no se mandan
assert.ok(apptEvent({ ...base.appointments[0], status: 'cancelado' }, ctx).summary.startsWith('✗ Cancelado'));
assert.equal(apptEvent(base.appointments[0], { ...ctx, cats: { appt: false } }), null);
// Retiros: próximos y hechos (con ✓); nota importante en la descripción
const pmeds = [{ ...base.medications[0], importantNote: 'Pedir receta nueva', pickups: [{ date: '2026-11-10' }] }];
const pe = pickupEvents(pmeds, ctx, '2026-11-01');
assert.ok(pe['pick_2026-11-29'].description.includes('⚠️ Pedir receta nueva'));
assert.ok(pe['pick_2026-11-10'].summary.startsWith('✓'));
// Horarios de remedios: apagado por defecto; encendido = una serie diaria por hora
assert.deepEqual(doseEvents(base.medications, ctx), {});
const de = doseEvents(base.medications, { ...ctx, cats: { dose: true }, since: () => '2026-11-01' });
assert.deepEqual(Object.keys(de).sort(), ['dose_0800', 'dose_2000']);
assert.ok(de.dose_0800.summary.includes('Losartán') && !de.dose_0800.summary.includes('Aspirina'));
assert.equal(de.dose_0800.start.dateTime, '2026-11-01T08:00:00');
assert.equal(de.dose_0800.recurrence[0], 'RRULE:FREQ=DAILY');
assert.match(eventId('appt_x'), /^[0-9a-v]{5,1024}$/);

// Recordatorios varios
const rems = { ...base, reminders: [
  { id: 'r1', type: 'licencia', title: 'Licencia', startDate: '2026-11-20', days: 10, date: '2026-11-29', advance: 3, done: false },
  { id: 'r2', type: 'pago', title: 'Isapre', date: '2026-11-28', time: '12:00', advance: 1, done: false },
  { id: 'r3', type: 'otro', title: 'Hecho', date: '2026-11-27', advance: 0, done: true },
] };
const rk = (now) => computeReminders(rems, now, TZ).map((r) => r.key);
assert.ok(rk(at('2026-11-26', '10:05')).includes('rem:r1:2026-11-29:3'));      // licencia: 3 días antes a las 10:00
assert.ok(rk(at('2026-11-27', '10:05')).includes('rem:r2:2026-11-28:1'));      // pago: 1 día antes
assert.ok(rk(at('2026-11-28', '11:05')).includes('rem:r2:2026-11-28:0'));      // el mismo día, 1 h antes
assert.ok(rk(at('2026-11-29', '09:05')).includes('rem:r1:2026-11-29:0'));
assert.ok(rk(at('2026-11-30', '10:05')).includes('rem:r1:2026-11-29:late'));   // día siguiente si no se marcó
assert.ok(!rk(at('2026-11-27', '09:05')).some((k) => k.startsWith('rem:r3')));  // los hechos no avisan
const lic = computeReminders(rems, at('2026-11-26', '10:05'), TZ).find((r) => r.key === 'rem:r1:2026-11-29:3');
assert.equal(lic.title, '📄 La licencia termina en 3 días');
const quiet = { ...base, reminders: [{ ...rems.reminders[0], remind: false }] };   // licencia sin aviso
assert.equal(computeReminders(quiet, at('2026-11-26', '10:05'), TZ).filter((r) => r.key.startsWith('rem:')).length, 0);
const re = reminderEvents(rems.reminders, ctx);
assert.deepEqual(re.rem_r1.start, { date: '2026-11-20' });
assert.deepEqual(re.rem_r1.end, { date: '2026-11-30' });
assert.equal(re.rem_r2.start.dateTime, '2026-11-28T12:00:00');
assert.ok(re.rem_r3.summary.startsWith('✓'));

// Planes de terapia ("le toca kine de lunes a viernes")
const plans = { ...base, therapies: [...base.therapies, { id: 't9', type: 'kinesiologia', label: 'Kine del consultorio' }],
  therapyPlans: [{ id: 'pl1', type: 'Kinesiología', days: [1, 2, 3, 4, 5], askAt: '19:00', startDate: '2026-11-20' }] };
const pk = (now, d = plans) => computeReminders(d, now, TZ).map((r) => r.key);
assert.ok(pk(at('2026-11-26', '19:05')).includes('plan:pl1:2026-11-26'));                    // jueves sin registrar
assert.ok(!pk(at('2026-11-28', '19:05')).includes('plan:pl1:2026-11-28'));                   // sábado: no le toca
assert.ok(!pk(at('2026-11-26', '19:05'), { ...plans, sessions: [{ therapyId: 't9', date: '2026-11-26' }] }).includes('plan:pl1:2026-11-26'));
assert.ok(!pk(at('2026-11-26', '19:05'), { ...plans, sessions: [{ planId: 'pl1', date: '2026-11-26', status: 'sinterapia' }] }).includes('plan:pl1:2026-11-26'));
assert.ok(computeReminders(plans, at('2026-11-26', '19:05'), TZ).find((r) => r.key === 'plan:pl1:2026-11-26').body.includes('Kine del consultorio'));
// Visita agendada para un día puntual: aviso 1 h antes y luego "¿cómo estuvo?"; no cuenta como respuesta del plan
const prog = { ...plans, sessions: [{ id: 'sp', therapyId: 't9', date: '2026-11-26', status: 'programada', start: '16:00', end: '17:00' }] };
assert.ok(pk(at('2026-11-26', '15:05'), prog).includes('sess:sp:2026-11-26:16:00'));
assert.ok(pk(at('2026-11-26', '17:35'), prog).includes('sessvisit:sp:2026-11-26'));
assert.ok(pk(at('2026-11-26', '19:05'), prog).includes('plan:pl1:2026-11-26'));
// Nota importante del remedio: aviso una semana antes del retiro
const noted = { ...base, medications: [{ ...base.medications[0], importantNote: 'Pedir receta renovada' }] };
const n7 = computeReminders(noted, at('2026-11-22', '10:05'), TZ).find((x) => x.key === 'pick:2026-11-29:note7');
assert.ok(n7 && n7.body.includes('Pedir receta renovada'));
// Remedio que terminó: avisa revisar con el profesional (el día siguiente y una semana después)
const ended = { ...base, medications: [{ id: 'm7', name: 'Amoxicilina', endDate: '2026-11-25', prescriberId: 'p2' }] };
const rv = computeReminders(ended, at('2026-11-26', '10:05'), TZ).find((x) => x.key === 'medreview:m7:2026-11-26:0');
assert.ok(rv && rv.body.includes('Dra. Muñoz'));
assert.ok(!computeReminders({ ...ended, medications: [{ ...ended.medications[0], reviewAtEnd: false }] }, at('2026-11-26', '10:05'), TZ).some((x) => x.key.startsWith('medreview')));
console.log('✅ Todas las pruebas pasaron');
