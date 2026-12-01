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

// ---------- Historial de cambios (se guarda 3 días, para deshacer errores) ----------
// Cada escritura deja un registro con cómo estaba el documento antes, para poder volver atrás.
export const HISTORY_DAYS = 3;
const NO_HISTORY = new Set(['attachments', 'users', 'history', 'pushTokens', 'deletions']);
const strip = (d) => { if (!d) return d; const { id, updatedAt, ...rest } = d; return rest; };
/** Cómo está el documento ahora: null si no existe, undefined si no se pudo saber. */
async function snapshot(col, id) {
  if (NO_HISTORY.has(col)) return undefined;
  const local = Array.isArray(state[col]) ? state[col].find((x) => x.id === id) : null;
  if (local) return strip(JSON.parse(JSON.stringify(local)));
  try { return strip(await state.backend.getDoc(col, id)) ?? null; } catch { return undefined; }
}
let undoing = null; // texto del cambio que se está deshaciendo
function record(col, docId, op, before, data) {
  if (NO_HISTORY.has(col) || before === undefined) return;
  const small = data && Object.fromEntries(Object.entries(data).filter(([k, v]) => !['createdBy', 'updatedBy'].includes(k) && !(typeof v === 'string' && v.length > 2000)));
  state.backend.add('history', { at: Date.now(), by: by(), col, docId, op: before === null ? 'add' : op, before, data: small || null, undone: false, ...(undoing ? { undoOf: undoing } : {}) })
    .catch((e) => console.warn('historial', e.code || e));
}
/** Deshace un registro del historial: vuelve el documento a como estaba antes de ese cambio. */
export async function undoHistory(e, label = '') {
  undoing = label || 'un cambio';
  try {
    if (e.op === 'add') await db.remove(e.col, e.docId);
    else if (e.before) await db.set(e.col, e.docId, e.before);
  } finally { undoing = null; }
  await state.backend.update('history', e.id, { undone: true, undoneBy: state.user?.name || '' });
}

export const db = {
  async add(col, data) { const id = await state.backend.add(col, { ...data, createdBy: by() }); record(col, id, 'add', null, data); return id; },
  async set(col, id, data, opts) { const before = await snapshot(col, id); await state.backend.set(col, id, { ...data, updatedBy: by() }, opts); record(col, id, opts?.merge ? 'update' : 'set', before, data); },
  async update(col, id, patch) { const before = await snapshot(col, id); await state.backend.update(col, id, { ...patch, updatedBy: by() }); record(col, id, 'update', before, patch); },
  async remove(col, id) { const before = await snapshot(col, id); await state.backend.remove(col, id); if (before) record(col, id, 'remove', before, null); },
  query: (col, f, v) => state.backend.query(col, f, v),
  get: (col, id) => state.backend.getDoc(col, id),
  range: (col, f, from, to) => state.backend.range(col, f, from, to),
};

// ---------- Lecturas útiles ----------
export const patientName = () => state.appConfig.patientName || self.APP_CONFIG?.patientName || 'Mamá';
export const patientPhoto = () => state.appConfig.patientPhoto || '';
export const pro = (id) => state.professionals.find((p) => p.id === id);
export const proName = (id) => pro(id)?.name || '';
export const byId = (col, id) => state[col].find((x) => x.id === id);
export const memberName = (email) => state.members.find((m) => m.id === email)?.name || email || '';
export const firstName = (n) => (n || '').split(' ')[0];
