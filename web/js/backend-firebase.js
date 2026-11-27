// Backend real: Firebase (Auth con Google + Firestore). Plan gratuito "Spark".
const V = '13.4.0';
const CDN = `https://www.gstatic.com/firebasejs/${V}`;

let fb, auth, db, A, F;

export async function initFirebase(config) {
  const appMod = await import(`${CDN}/firebase-app.js`);
  A = await import(`${CDN}/firebase-auth.js`);
  F = await import(`${CDN}/firebase-firestore.js`);
  fb = appMod.initializeApp(config.firebase);
  auth = A.getAuth(fb);
  auth.languageCode = 'es';
  try {
    db = F.initializeFirestore(fb, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch {
    db = F.getFirestore(fb);
  }
  return { app: fb, auth, db };
}

export const firebaseApp = () => fb;
export const CDN_BASE = CDN;

export function onAuth(cb) { return A.onAuthStateChanged(auth, cb); }

export async function signIn() {
  const provider = new A.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    return await A.signInWithPopup(auth, provider);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
      return A.signInWithRedirect(auth, provider);
    }
    throw e;
  }
}
export const signOut = () => A.signOut(auth);

const snapList = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
const clean = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v === undefined ? null : v)));
// Colecciones que se sincronizan con Google Calendar: al borrar dejan una "lápida"
// para que el robot también borre el evento del calendario.
const TOMBSTONE = new Set(['appointments', 'exams']);

export const firebaseBackend = {
  kind: 'firebase',
  listen(col, opts, cb, onError) {
    let q = F.collection(db, col);
    if (opts?.where) q = F.query(q, F.where(...opts.where));
    return F.onSnapshot(q, (s) => cb(snapList(s)), (e) => { console.error(col, e); onError?.(e); });
  },
  listenDoc(col, id, cb, onError) {
    return F.onSnapshot(F.doc(db, col, id), (d) => cb(d.exists() ? { id: d.id, ...d.data() } : null), (e) => { console.error(col, id, e); onError?.(e); });
  },
  async getDoc(col, id) { const d = await F.getDoc(F.doc(db, col, id)); return d.exists() ? { id: d.id, ...d.data() } : null; },
  async add(col, data) {
    const ref = await F.addDoc(F.collection(db, col), { ...clean(data), createdAt: Date.now(), updatedAt: F.serverTimestamp() });
    return ref.id;
  },
  async set(col, id, data, { merge = false } = {}) {
    const body = { ...clean(data), updatedAt: F.serverTimestamp() };
    if (!merge && body.createdAt == null) body.createdAt = Date.now();
    await F.setDoc(F.doc(db, col, id), body, { merge });
  },
  async update(col, id, patch) { await F.updateDoc(F.doc(db, col, id), { ...clean(patch), updatedAt: F.serverTimestamp() }); },
  async remove(col, id) {
    const b = F.writeBatch(db);
    b.delete(F.doc(db, col, id));
    if (TOMBSTONE.has(col)) b.set(F.doc(db, 'deletions', `${col}_${id}`), { col, docId: id, at: F.serverTimestamp() });
    await b.commit();
  },
  async query(col, field, value) { return snapList(await F.getDocs(F.query(F.collection(db, col), F.where(field, '==', value)))); },
};
