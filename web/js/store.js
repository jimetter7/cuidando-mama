// Estado central de la app: se mantiene sincronizado en vivo con la base de datos.
import { addDays, today } from './dates.js';

export const state = {
  backend: null,
  user: null,          // { uid, email, name, photo }
  role: 'viewer',      // admin | editor | viewer
  members: [], professionals: [], medications: [], doseLogs: [], therapies: [], sessions: [],
  appointments: [], exams: [], logs: [], reminders: [], therapyPlans: [],
  emergency: {}, appConfig: {}, serverConfig: {}, me: {},
  ready: false,
};

const listeners = new Set();
let timer = null;
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { clearTimeout(timer); timer = setTimeout(() => listeners.forEach((f) => f()), 30); }

let unsubs = [];
export function startSync(backend, user, onError) {
  state.backend = backend; state.user = user;
  stopSync();
  const L = (col, opts, key = col) => unsubs.push(backend.listen(col, opts, (list) => { state[key] = list; emit(); }, onError));
  const D = (col, id, key) => unsubs.push(backend.listenDoc(col, id, (d) => { state[key] = d || {}; emit(); }, onError));
  L('members'); L('professionals'); L('medications'); L('therapies'); L('appointments'); L('exams'); L('reminders'); L('therapyPlans');
  L('doseLogs', { where: ['date', '>=', addDays(today(), -35)] });
  L('sessions', { where: ['date', '>=', addDays(today(), -400)] });
  L('logs', { where: ['date', '>=', addDays(today(), -400)] });
  D('emergency', 'info', 'emergency');
  D('config', 'app', 'appConfig');
  D('config', 'server', 'serverConfig');
  D('users', user.uid, 'me');
  state.ready = true;
}
export function stopSync() { unsubs.forEach((u) => u()); unsubs = []; }

// ---------- Permisos ----------
export const canEdit = () => state.role === 'admin' || state.role === 'editor';
export const isAdmin = () => state.role === 'admin';

// ---------- Escritura (agrega quién y cuándo) ----------
const by = () => ({ uid: state.user?.uid || '', name: state.user?.name || '' });
export const db = {
  add: (col, data) => state.backend.add(col, { ...data, createdBy: by() }),
  set: (col, id, data, opts) => state.backend.set(col, id, { ...data, updatedBy: by() }, opts),
  update: (col, id, patch) => state.backend.update(col, id, { ...patch, updatedBy: by() }),
  remove: (col, id) => state.backend.remove(col, id),
  query: (col, f, v) => state.backend.query(col, f, v),
  get: (col, id) => state.backend.getDoc(col, id),
  range: (col, f, from, to) => state.backend.range(col, f, from, to),
};

// ---------- Lecturas útiles ----------
export const patientName = () => state.appConfig.patientName || self.APP_CONFIG?.patientName || 'Mamá';
export const pro = (id) => state.professionals.find((p) => p.id === id);
export const proName = (id) => pro(id)?.name || '';
export const byId = (col, id) => state[col].find((x) => x.id === id);
export const memberName = (email) => state.members.find((m) => m.id === email)?.name || email || '';
export const firstName = (n) => (n || '').split(' ')[0];
