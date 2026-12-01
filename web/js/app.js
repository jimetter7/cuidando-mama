// Punto de entrada: ingreso, rutas y marco de la app.
import { html, ic, esc, toast, closeAllSheets, registerActions } from './ui.js';
import { state, startSync, onChange, patientName, patientPhoto } from './store.js';
import { syncTheme } from './theme.js';
import { localBackend } from './backend-local.js';
import { seedDemo } from './demo.js';
import { refreshPushToken } from './push.js';
import * as home from './views/home.js';
import * as meds from './views/meds.js';
import * as citas from './views/citas.js';
import * as therapies from './views/therapies.js';
import * as more from './views/more.js';
import * as log from './views/log.js';
import * as pros from './views/pros.js';
import * as emergency from './views/emergency.js';
import * as users from './views/users.js';
import * as settings from './views/settings.js';
import * as reminders from './views/reminders.js';
import * as history from './views/history.js';
import * as phones from './views/phones.js';
import * as payments from './views/payments.js';

const cfg = self.APP_CONFIG || {};
// Modo demo: sin Firebase configurado, o abriendo la dirección con ?demo (datos de ejemplo solo en ese dispositivo)
const DEMO = !cfg.firebase?.apiKey || new URLSearchParams(location.search).has('demo');
const app = document.getElementById('app');

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));

// ---------------- Rutas ----------------
const ROUTES = [
  [/^(hoy)?$/, () => home.render(), 'hoy'],
  [/^remedios$/, () => meds.render(), 'remedios'],
  [/^remedio\/(.+)$/, (m) => meds.renderDetail({ id: m[1] }), 'remedios'],
  [/^citas$/, () => citas.render({ tab: 'agenda' }), 'citas'],
  [/^citas\/lista$/, () => citas.render({ tab: 'lista' }), 'citas'],
  [/^citas\/controles$/,() => citas.render({ tab: 'controles' }), 'citas'],
  [/^citas\/examenes$/, () => citas.render({ tab: 'examenes' }), 'citas'],
  [/^control\/(.+)$/, (m) => citas.renderAppt({ id: m[1] }), 'citas'],
  [/^examen\/(.+)$/, (m) => citas.renderExam({ id: m[1] }), 'citas'],
  [/^terapias$/, () => therapies.render(), 'terapias'],
  [/^terapia\/(.+)$/, (m) => therapies.renderDetail({ id: m[1] }), 'terapias'],
  [/^mas$/, () => more.render(), 'mas'],
  [/^bitacora(?:\/(.+))?$/, (m) => log.render({ tab: m[1] || 'todo' }), 'mas'],
  [/^profesionales$/, () => pros.render(), 'mas'],
  [/^profesional\/(.+)$/, (m) => pros.renderDetail({ id: m[1] }), 'mas'],
  [/^recordatorios(?:\/(.+))?$/, (m) => reminders.render({ type: m[1] || 'todos' }), 'mas'],
  [/^recordatorio\/(.+)$/, (m) => reminders.renderDetail({ id: m[1] }), 'mas'],
  [/^ficha$/, () => emergency.render(), 'mas'],
  [/^usuarios$/, () => users.render(), 'mas'],
  [/^ajustes$/, () => settings.render(), 'mas'],
  [/^historial$/, () => history.render(), 'mas'],
  [/^telefonos$/, () => phones.render(), 'mas'],
  [/^pagos$/, () => payments.render(), 'terapias'],
];
const TABS = [
  ['hoy', 'home', 'Hoy'], ['remedios', 'pill', 'Remedios'], ['citas', 'calendar', 'Citas'],
  ['terapias', 'therapy', 'Terapias'], ['mas', 'grid', 'Más'],
];

function resolve() {
  const path = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  for (const [re, fn, tab] of ROUTES) { const m = path.match(re); if (m) return { view: fn(m), tab, path }; }
  return { view: home.render(), tab: 'hoy', path: 'hoy' };
}

let lastPath = null;
function render() {
  if (!state.ready) return;
  let r;
  try { r = resolve(); } catch (e) { console.error(e); r = { view: { title: 'Error', body: html`<div class="card"><p>Ocurrió un error al mostrar esta pantalla.</p><pre class="small">${String(e.stack || e)}</pre></div>` }, tab: 'hoy', path: '?' }; }
  const { view, tab, path } = r;
  const changed = path !== lastPath;
  const scroll = window.scrollY;
  document.title = `${view.title} · ${patientName()}`;
  app.innerHTML = html`
    <div class="shell">
      <nav class="tabbar" aria-label="Secciones">
        <div class="rail-brand">${patientPhoto() ? home.patientAvatar(38, { cls: 'brand-photo' }) : html`<span class="brand-mark">${ic('heart')}</span>`}<b>${patientName()}</b></div>
        ${TABS.map(([k, i, l]) => html`<a href="#/${k}" class="${tab === k ? 'on' : ''}" aria-current="${tab === k ? 'page' : 'false'}">${ic(i)}<span>${l}</span></a>`)}
      </nav>
      <main class="main ${view.wide ? 'wide' : ''}">
        ${DEMO ? html`<div class="demo-bar">Modo demo · datos de ejemplo solo en este dispositivo</div>` : ''}
        <header class="topbar ${view.root ? 'root' : ''}">
          ${view.back ? html`<a class="icon-btn" href="${view.back}" aria-label="Volver">${ic('back')}</a>` : ''}
          <h1 class="top-title">${view.title}</h1>
          <div class="top-actions">${view.actions || ''}</div>
        </header>
        <div class="view ${changed ? 'enter' : ''}">${view.body}</div>
      </main>
      ${view.fab ? html`<button class="fab" data-action="${view.fab.action}" data-data="${view.fab.data || ''}">${ic('plus')}<span>${view.fab.label}</span></button>` : ''}
    </div>`.s;
  if (changed) { window.scrollTo(0, 0); lastPath = path; } else window.scrollTo(0, scroll);
}

window.addEventListener('hashchange', () => { closeAllSheets(); render(); });
window.addEventListener('rerender', render);
window.addEventListener('installable', render);
onChange(() => { updateRole(); syncTheme(state.me?.prefs); render(); });
// Al volver a la app (p.ej. al día siguiente) se refresca "hoy"
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
setInterval(render, 5 * 60e3);

// ---------------- Permisos en vivo ----------------
function updateRole() {
  if (DEMO || !state.user) return;
  const m = state.members.find((x) => x.id === state.user.email);
  if (m) state.role = m.role || 'viewer';
  else if (state.members.length) { noAccess(state.user.email); state.ready = false; }
}

// ---------------- Pantallas de ingreso ----------------
function loginScreen(error = '') {
  app.innerHTML = html`<div class="login">
    <div class="login-art"><span class="brand-mark xl">${ic('heart')}</span></div>
    <h1>Cuidando a ${cfg.patientName || 'Mamá'}</h1>
    <p class="lead">Remedios, controles, exámenes y terapias en un solo lugar, compartido con la familia.</p>
    <button class="btn google block" data-action="login">${ic('google')} Ingresar con Google</button>
    ${error ? html`<p class="error">${error}</p>` : ''}
    <p class="muted small">Solo pueden entrar las personas invitadas por quien administra la app.</p>
  </div>`.s;
}
function noAccess(email) {
  app.innerHTML = html`<div class="login">
    <div class="login-art"><span class="brand-mark xl warn">${ic('user')}</span></div>
    <h1>Aún no tienes acceso</h1>
    <p class="lead">Ingresaste como <b>${email}</b>. Pídele a quien administra la app que te invite con este correo desde <b>Más → Usuarios</b>.</p>
    <button class="btn soft block" data-action="logout-now">Usar otra cuenta</button>
  </div>`.s;
}
registerActions({
  async login(el) {
    el.disabled = true;
    try { const fbm = await import('./backend-firebase.js'); await fbm.signIn(); }
    catch (e) { console.error(e); loginScreen(e.code === 'auth/unauthorized-domain' ? 'Este dominio no está autorizado en Firebase (ver README, paso 2).' : e.code === 'auth/popup-closed-by-user' ? '' : 'No se pudo ingresar: ' + (e.message || e)); }
  },
  async 'logout-now'() { const fbm = await import('./backend-firebase.js'); await fbm.signOut(); location.reload(); },
});

// ---------------- Arranque ----------------
async function boot() {
  if (DEMO) {
    if (localBackend.isEmpty()) seedDemo(localBackend);
    state.role = 'admin';
    startSync(localBackend, { uid: 'demo', email: 'demo@local', name: 'Tú (demo)' });
    render();
    return;
  }
  const fbm = await import('./backend-firebase.js');
  try { await fbm.initFirebase(cfg); }
  catch (e) { console.error(e); app.innerHTML = `<div class="login"><h1>Sin conexión</h1><p class="lead">No se pudo cargar la app. Revisa tu internet y vuelve a intentar.</p><button class="btn primary" onclick="location.reload()">Reintentar</button></div>`; return; }
  let errShown = false;
  fbm.onAuth(async (u) => {
    if (!u) return loginScreen();
    const email = (u.email || '').toLowerCase();
    const user = { uid: u.uid, email, name: u.displayName || email.split('@')[0], photo: u.photoURL || '' };
    let member = null;
    try { member = await fbm.firebaseBackend.getDoc('members', email); } catch (e) { console.warn('member', e.code); }
    if (!member) {
      // ¿Es la cuenta principal? Solo las reglas de Firestore lo saben (así el correo no queda en la web pública):
      // si las reglas permiten crear su propio usuario como admin, lo es.
      const me = { email, name: user.name, role: 'admin', relation: '' };
      try { await fbm.firebaseBackend.set('members', email, me); member = me; } catch (e) { console.warn('owner?', e.code); }
    }
    if (!member) return noAccess(email);
    state.role = member.role || 'viewer';
    fbm.firebaseBackend.set('users', u.uid, { name: user.name, email, photo: user.photo, lastSeen: Date.now() }, { merge: true }).catch(() => {});
    startSync(fbm.firebaseBackend, user, (e) => {
      if (errShown) return; errShown = true;
      toast(e.code === 'permission-denied' ? 'Sin permiso para leer datos. Revisa las reglas de Firestore.' : 'Problema de conexión con la base de datos.', { kind: 'error' });
    });
    render();
    refreshPushToken();
  });
}
boot();
