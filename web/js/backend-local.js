// Backend de demostración: guarda todo en este dispositivo (localStorage).
const KEY = 'mama-demo:';
const subs = new Set();
const read = (col) => { try { return JSON.parse(localStorage.getItem(KEY + col)) || {}; } catch { return {}; } };
const write = (col, obj) => {
  try { localStorage.setItem(KEY + col, JSON.stringify(obj)); }
  catch { alert('El almacenamiento de la demo está lleno. Borra adjuntos o datos de prueba.'); }
  subs.forEach((s) => s.col === col && s.fire());
};
const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const OPS = { '==': (a, b) => a === b, '>=': (a, b) => a >= b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '<': (a, b) => a < b };

function filterList(list, where) {
  if (!where) return list;
  const [f, op, v] = where;
  return list.filter((d) => d[f] != null && OPS[op](d[f], v));
}

export const localBackend = {
  kind: 'local',
  isEmpty: () => !localStorage.getItem(KEY + 'medications'),
  clearAll: () => Object.keys(localStorage).filter((k) => k.startsWith(KEY)).forEach((k) => localStorage.removeItem(k)),
  listen(col, opts, cb) {
    const s = { col, fire: () => cb(filterList(Object.entries(read(col)).map(([id, d]) => ({ id, ...d })), opts?.where)) };
    subs.add(s); s.fire();
    return () => subs.delete(s);
  },
  listenDoc(col, id, cb) {
    const s = { col, fire: () => { const d = read(col)[id]; cb(d ? { id, ...d } : null); } };
    subs.add(s); s.fire();
    return () => subs.delete(s);
  },
  async getDoc(col, id) { const d = read(col)[id]; return d ? { id, ...d } : null; },
  async add(col, data) {
    const all = read(col); const id = newId();
    all[id] = { ...data, createdAt: Date.now(), updatedAt: Date.now() }; write(col, all); return id;
  },
  async set(col, id, data, { merge = false } = {}) {
    const all = read(col);
    all[id] = merge ? { ...(all[id] || {}), ...data, updatedAt: Date.now() } : { ...data, createdAt: all[id]?.createdAt || Date.now(), updatedAt: Date.now() };
    write(col, all);
  },
  async update(col, id, patch) { const all = read(col); if (!all[id]) return; all[id] = { ...all[id], ...patch, updatedAt: Date.now() }; write(col, all); },
  async remove(col, id) { const all = read(col); delete all[id]; write(col, all); },
  async query(col, field, value) { return Object.entries(read(col)).map(([id, d]) => ({ id, ...d })).filter((d) => d[field] === value); },
  async range(col, field, from, to) { return Object.entries(read(col)).map(([id, d]) => ({ id, ...d })).filter((d) => d[field] >= from && d[field] <= to); },
  async getAll(col) { return Object.entries(read(col)).map(([id, d]) => ({ id, ...d })); },
  async bulkSet(col, docs, onStep) { const all = read(col); for (const { id, ...d } of docs) all[id] = { ...d, updatedAt: Date.now() }; write(col, all); onStep?.(docs.length); },
  async clear(col, { except = [] } = {}, onStep) {
    const all = read(col); let n = 0;
    for (const id of Object.keys(all)) if (!except.includes(id)) { delete all[id]; n++; }
    write(col, all); onStep?.(n); return n;
  },
  // Para cargar los datos de ejemplo sin disparar mil re-render
  seed(col, docs) { const all = read(col); docs.forEach((d) => { const { id = newId(), ...rest } = d; all[id] = { createdAt: Date.now(), updatedAt: Date.now(), ...rest }; }); localStorage.setItem(KEY + col, JSON.stringify(all)); },
};
