// Datos de ejemplo para el modo demo (inventados).
import { today, addDays, weekday } from './dates.js';

export function seedDemo(b) {
  const t = today();
  const d = (n) => addDays(t, n);
  b.seed('members', [
    { id: 'demo@local', name: 'Tú (demo)', role: 'admin', relation: 'Hija', email: 'demo@local' },
    { id: 'hermana@gmail.com', name: 'Hermana', role: 'editor', relation: 'Hija', email: 'hermana@gmail.com' },
    { id: 'cuidadora@gmail.com', name: 'Cuidadora', role: 'viewer', relation: 'Cuidadora', email: 'cuidadora@gmail.com' },
  ]);
  b.seed('professionals', [
    { id: 'p1', name: 'Dra. Carolina Muñoz', specialty: 'Neurología', phone: '+56 9 1111 2222', institution: 'Hospital (ejemplo)' },
    { id: 'p2', name: 'Paula Rojas', specialty: 'Kinesiología', phone: '+56 9 3333 4444', institution: 'Particular' },
    { id: 'p3', name: 'Daniela Pérez', specialty: 'Fonoaudiología', phone: '+56 9 5555 6666', institution: 'Particular' },
    { id: 'p4', name: 'Dr. Andrés Soto', specialty: 'Medicina general', institution: 'CESFAM (ejemplo)' },
  ]);
  b.seed('medications', [
    { id: 'm1', name: 'Losartán', dose: '50 mg', amount: '1 comprimido', form: 'comprimido', times: ['08:00', '20:00'], withFood: 'indiferente', prescriberId: 'p4', pickupPlace: 'CESFAM', nextPickupDate: d(2), pickupEveryDays: 30, pickupNotes: 'Carnet y receta', importantNote: 'Pedir receta renovada al médico antes del próximo retiro', active: true },
    { id: 'm9', name: 'Amoxicilina', dose: '500 mg', amount: '1 cápsula', form: 'cápsula', times: ['09:00', '21:00'], prescriberId: 'p4', startDate: d(-12), endDate: d(-3), status: 'uso', active: true },
    { id: 'm2', name: 'Aspirina', dose: '100 mg', amount: '1 comprimido', form: 'comprimido', times: ['14:00'], withFood: 'con comida', prescriberId: 'p1', pickupPlace: 'CESFAM', nextPickupDate: d(2), pickupEveryDays: 30, active: true },
    { id: 'm3', name: 'Atorvastatina', dose: '20 mg', amount: '1 comprimido', form: 'comprimido', times: ['20:00'], prescriberId: 'p1', pickupPlace: 'CESFAM', nextPickupDate: d(16), pickupEveryDays: 30, active: true },
    { id: 'm4', name: 'Omeprazol', dose: '20 mg', amount: '1 cápsula', form: 'cápsula', times: ['08:00'], withFood: 'en ayunas', prescriberId: 'p4', pickupPlace: 'Farmacia', active: true },
    { id: 'm5', name: 'Paracetamol', dose: '500 mg', amount: '1 a 2 comprimidos', form: 'comprimido', times: [], instructions: 'Solo si tiene dolor, máximo cada 8 horas', active: true },
  ]);
  const logs = [];
  for (let i = 1; i <= 3; i++) for (const [m, ts] of [['m1', ['08:00', '20:00']], ['m2', ['14:00']], ['m3', ['20:00']], ['m4', ['08:00']]]) for (const tm of ts) {
    if (i === 2 && m === 'm3') continue;
    logs.push({ id: `${d(-i)}_${m}_${tm.replace(':', '')}`, date: d(-i), medId: m, time: tm, status: 'taken', at: Date.now() - i * 864e5, byName: i % 2 ? 'Tú (demo)' : 'Hermana' });
  }
  logs.push({ id: `${t}_m1_0800`, date: t, medId: 'm1', time: '08:00', status: 'taken', at: Date.now() - 3600e3, byName: 'Hermana' });
  b.seed('doseLogs', logs);
  const wd = weekday(t);
  b.seed('therapies', [
    { id: 't1', type: 'Kinesiología', professionalId: 'p2', modality: 'casa', fee: 25000, slots: [{ day: 1, start: '10:00', end: '11:00' }, { day: 3, start: '10:00', end: '11:00' }, { day: 5, start: '10:00', end: '11:00' }], goals: 'Marcha con andador y fortalecer lado derecho', startDate: d(-40), active: true },
    { id: 't2', type: 'Fonoaudiología', professionalId: 'p3', modality: 'casa', fee: 22000, slots: [{ day: 2, start: '15:00', end: '15:45' }, { day: 4, start: '15:00', end: '15:45' }, { day: wd === 2 || wd === 4 ? 6 : wd, start: '17:00', end: '17:45' }], startDate: d(-30), active: true },
    { id: 't3', type: 'Kinesiología', label: 'Kine del consultorio', modality: 'centro', place: 'CESFAM (ejemplo)', startDate: d(-10), active: true },
  ]);
  b.seed('therapyPlans', [{ id: 'pl1', type: 'Kinesiología', days: [1, 2, 3, 4, 5], askAt: '19:00', startDate: d(-1), active: true }]);
  const ss = [];
  for (let i = 1; i <= 24; i++) {
    const date = d(-i), w = weekday(date);
    if ([1, 3, 5].includes(w)) ss.push({ therapyId: 't1', professionalId: 'p2', fee: 25000, date, start: '10:05', end: '11:00', status: i === 9 ? 'cancelada' : 'realizada', paid: i > 8, notes: i === 1 ? 'Caminó 15 metros con andador. Tarea: pararse 10 veces de la silla.' : '' });
    if ([2, 4].includes(w)) ss.push({ therapyId: 't2', professionalId: 'p3', fee: 22000, date, start: '15:00', end: '15:45', status: 'realizada', paid: i > 10, notes: i === 2 ? 'Ejercicios de deglución y lectura en voz alta.' : '' });
  }
  b.seed('sessions', ss);
  b.seed('appointments', [
    { id: 'a1', specialty: 'Neurología', professionalId: 'p1', date: d(5), time: '10:30', modality: 'presencial', place: 'Hospital (ejemplo), box 12', reason: 'Control post ACV. Preguntar por mareos de la tarde.', companion: 'hermana@gmail.com', status: 'programado' },
    { id: 'a2', specialty: 'Fisiatría', date: d(12), time: '09:00', modality: 'presencial', place: 'Centro de rehabilitación (ejemplo)', status: 'programado' },
    { id: 'a3', specialty: 'Medicina general', professionalId: 'p4', date: d(-20), time: '11:00', modality: 'presencial', place: 'CESFAM', status: 'realizado', outcome: 'Subir Losartán a 50 mg cada 12 h. Pedir perfil lipídico.' },
  ]);
  b.seed('exams', [
    { id: 'e1', name: 'Perfil lipídico y hemograma', category: 'sangre', orderedById: 'p4', orderDate: d(-20), dueBy: d(4), status: 'pendiente', preparation: 'Ayuno de 8 horas' },
    { id: 'e2', name: 'TAC de cerebro', category: 'imagen', orderedById: 'p1', orderDate: d(-30), status: 'agendado', scheduledDate: d(3), scheduledTime: '08:15', place: 'Imagenología (ejemplo)', preparation: 'Llevar orden, carnet y TAC anterior' },
    { id: 'e3', name: 'Electrocardiograma', category: 'cardio', orderedById: 'p1', orderDate: d(-45), status: 'resultado', scheduledDate: d(-35), results: 'Normal' },
  ]);
  const L = [];
  for (let i = 0; i < 18; i++) {
    const s = 128 + Math.round(Math.sin(i / 2) * 9 + (i % 3) * 3), di = 80 + Math.round(Math.cos(i / 3) * 5);
    L.push({ type: 'presion', date: d(-i), time: '09:00', sys: s, dia: di, pulse: 70 + (i % 5), byName: i % 2 ? 'Hermana' : 'Tú (demo)' });
  }
  L.push({ type: 'avance', date: d(-1), time: '18:00', notes: 'Hoy dijo varias frases completas y se rió con las fotos. 💚', byName: 'Hermana' });
  L.push({ type: 'animo', date: d(-1), time: '20:00', mood: '4', byName: 'Hermana' });
  b.seed('logs', L);
  const day = (n) => Number(d(n).slice(8));
  b.seed('reminders', [
    { id: 'r1', type: 'licencia', title: 'Licencia para cuidar a mamá', startDate: d(-12), days: 15, date: d(2), folio: '12345678', professionalId: 'p4', assignedTo: 'demo@local', advance: 3, repeat: 'none', done: false, notes: 'Llevar copia a la oficina y al COMPIN.' },
    { id: 'r2', type: 'pago', title: 'Pagar a la kinesióloga', date: d(5), repeat: 'monthly', anchorDay: day(5), advance: 1, assignedTo: 'hermana@gmail.com', done: false },
    { id: 'r3', type: 'tramite', title: 'Renovar credencial de discapacidad', date: d(-2), advance: 7, repeat: 'none', done: false, notes: 'Pedir hora en el COMPIN.' },
    { id: 'r4', type: 'vacuna', title: 'Vacuna influenza', date: d(20), time: '10:00', advance: 3, repeat: 'yearly', anchorDay: day(20), done: false, notes: 'En el CESFAM, llevar carnet.' },
    { id: 'r5', type: 'insumos', title: 'Comprar pañales y guantes', date: d(-6), advance: 1, repeat: 'none', done: true, doneAt: Date.now() - 5 * 864e5, doneBy: 'Hermana' },
  ]);
  b.seed('emergency', [{ id: 'info', fullName: 'Nombre de ejemplo', rut: '11.111.111-1', bloodType: 'O+', insurance: 'Fonasa B', stroke: 'ACV isquémico (fecha de ejemplo)', diagnoses: 'Hipertensión arterial\nDislipidemia', allergies: 'Penicilina', condition: 'Hemiparesia derecha leve, afasia leve. Camina con andador. Dieta blanda.', hospital: 'Hospital (ejemplo)', contacts: 'Hija 1 +56 9 1234 5678\nHija 2 +56 9 8765 4321' }]);
  b.seed('config', [{ id: 'app', patientName: self.APP_CONFIG?.patientName || 'Mamá' }]);
}
