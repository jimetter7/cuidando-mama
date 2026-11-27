import { html, ic, registerActions, toast, section, confirmSheet } from '../ui.js';
import { state, db, isAdmin, patientName } from '../store.js';
import { formSheet } from '../forms.js';
import { pushSupport, permission, enablePush, disablePush, pushEnabledHere, testPush, isIOS, isStandalone } from '../push.js';

export const PREFS = {
  doses: { label: 'Horario de remedios', desc: 'A la hora de cada dosis y si queda sin marcar' },
  pickups: { label: 'Retiro de remedios', desc: '2 días antes y el mismo día' },
  appointments: { label: 'Controles médicos', desc: 'El día anterior y 2 horas antes' },
  exams: { label: 'Exámenes', desc: 'Preparación el día anterior; aviso si falta agendar' },
  therapies: { label: 'Terapias', desc: '1 hora antes de cada visita' },
  reminders: { label: 'Recordatorios', desc: 'Licencias, trámites, pagos y otros, con la anticipación elegida' },
};

let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; window.dispatchEvent(new Event('installable')); });
export const canInstall = () => !!installEvt;

const fmtTs = (t) => { if (!t) return '—'; const d = t.toDate ? t.toDate() : new Date(t); return d.toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' }); };

export function render() {
  const sup = pushSupport();
  const prefs = state.me?.prefs || {};
  const sc = state.serverConfig || {};
  const demo = state.backend.kind === 'local';
  const pushOn = pushEnabledHere();
  const calUrl = sc.calendarId ? `https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(sc.calendarId)}` : '';
  return {
    title: 'Ajustes', back: '#/mas',
    body: html`
      ${section('Notificaciones en este dispositivo', html`<div class="card">
        ${!sup.ok ? html`<div class="callout warn">${ic('alert')} <p>${sup.why}</p></div>`
          : pushOn ? html`<p class="row">${ic('checkCircle', 'ok-ic')} <b>Activadas en este dispositivo</b></p>
            <div class="row-wrap mt"><button class="btn soft" data-action="push-test">${ic('bell')} Probar</button><button class="btn ghost" data-action="push-off">Desactivar</button></div>`
          : html`<p class="muted">Recibe avisos de remedios, retiros, controles y terapias aunque la app esté cerrada.</p>
            ${permission() === 'denied' ? html`<div class="callout warn"><p>Bloqueaste las notificaciones para este sitio. Actívalas en la configuración del navegador (ícono 🔒 junto a la dirección → Permisos → Notificaciones).</p></div>` : ''}
            <button class="btn primary block mt" data-action="push-on">${ic('bell')} Activar notificaciones</button>`}
      </div>`)}
      ${section('Qué avisos quiero recibir', html`<div class="card list">${Object.entries(PREFS).map(([k, p]) => html`
        <label class="li switch-row"><span class="li-main"><b>${p.label}</b><small>${p.desc}</small></span>
          <span class="switch"><input type="checkbox" data-pref="${k}" ${prefs[k] !== false ? 'checked' : ''} /><span class="track"><span class="knob"></span></span></span></label>`)}
      </div><p class="muted small pad">Cada persona elige sus propios avisos. Los envía un robot cada 15 minutos.</p>`)}
      ${section('Google Calendar', html`<div class="card">
        ${demo ? html`<p class="muted">En la versión real, todo lo que agendes aquí (controles, exámenes, terapias y retiros) aparece solo en un calendario compartido <b>"Salud ${patientName()}"</b> en el Google Calendar de cada usuario.</p>`
          : sc.calendarId ? html`<p class="row">${ic('checkCircle', 'ok-ic')} <b>Calendario "Salud ${patientName()}" conectado</b></p>
            <p class="muted small">Última sincronización: ${fmtTs(sc.lastCalendarSync)}</p>
            ${sc.calendarError ? html`<div class="callout warn"><p>${sc.calendarError}</p></div>` : ''}
            <a class="btn soft block mt" href="${calUrl}" target="_blank" rel="noopener">${ic('calPlus')} Agregar a mi Google Calendar</a>
            <p class="muted small mt">Tip: en Google Calendar → Configuración → "Salud ${patientName()}" → Notificaciones, elige "30 minutos antes" para tener un segundo recordatorio.</p>`
          : html`<p class="muted">Aún no se crea el calendario. Se crea solo cuando el robot de GitHub corre por primera vez (ver README, paso 5).</p>
            ${sc.calendarError ? html`<div class="callout warn"><p>${sc.calendarError}</p></div>` : ''}`}
      </div>`)}
      ${section('Instalar la app', html`<div class="card">
        ${isStandalone() ? html`<p class="row">${ic('checkCircle', 'ok-ic')} <b>Ya estás usando la app instalada</b></p>`
          : isIOS() ? html`<ol class="steps"><li>Abre esta página en <b>Safari</b>.</li><li>Toca el botón <b>Compartir</b> ${ic('share')}.</li><li>Elige <b>"Agregar a pantalla de inicio"</b>.</li><li>Abre la app desde el nuevo ícono y activa las notificaciones.</li></ol>`
          : canInstall() ? html`<button class="btn primary block" data-action="install">${ic('download')} Instalar en este dispositivo</button>`
          : html`<p class="muted">En Chrome (Android): menú ⋮ → <b>"Instalar app"</b> o "Agregar a la pantalla principal".</p>`}
      </div>`)}
      ${isAdmin() ? section('Paciente', html`<div class="card li li-link" role="button" data-action="patient-edit"><span class="li-main"><b>${patientName()}</b><small>Nombre que se muestra en la app y el calendario</small></span>${ic('edit')}</div>`) : ''}
      ${section('Cuenta', html`<div class="card list">
        ${demo ? html`<button class="li li-link" data-action="demo-reset"><span class="li-ic">${ic('undo')}</span><span class="li-main"><b>Reiniciar datos de ejemplo</b><small>Modo demo: los datos están solo en este dispositivo</small></span></button>`
          : html`<button class="li li-link" data-action="logout"><span class="li-ic">${ic('logout')}</span><span class="li-main"><b>Cerrar sesión</b><small>${state.user?.email}</small></span></button>`}
      </div>`)}
      <p class="muted small center">Versión 1.0</p>
    `,
  };
}

registerActions({
  async 'push-on'(el) {
    el.disabled = true;
    try { await enablePush(); toast('Notificaciones activadas 🔔'); window.dispatchEvent(new Event('rerender')); }
    catch (e) { toast(e.message || 'No se pudo activar', { kind: 'error' }); el.disabled = false; }
  },
  async 'push-off'() { await disablePush(); toast('Notificaciones desactivadas'); window.dispatchEvent(new Event('rerender')); },
  'push-test': () => testPush().catch((e) => toast(e.message, { kind: 'error' })),
  async install() { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; window.dispatchEvent(new Event('rerender')); },
  'patient-edit': () => formSheet({
    title: 'Paciente', fields: [{ name: 'patientName', label: 'Cómo la llamamos en la app', required: true, placeholder: 'Ej. Mamá, Mami, Rosa' }],
    values: { patientName: patientName() },
    async onSave(v) { await db.set('config', 'app', v, { merge: true }); toast('Guardado'); },
  }),
  async logout() {
    if (!(await confirmSheet({ title: 'Cerrar sesión', message: 'Dejarás de recibir avisos en este dispositivo hasta que vuelvas a ingresar.', ok: 'Cerrar sesión' }))) return;
    await disablePush();
    const { signOut } = await import('../backend-firebase.js');
    await signOut(); location.hash = '#/hoy'; location.reload();
  },
  async 'demo-reset'() {
    if (!(await confirmSheet({ title: 'Reiniciar demo', message: 'Se borrarán los cambios hechos en la demo y se cargarán los datos de ejemplo.', ok: 'Reiniciar', danger: true }))) return;
    const { localBackend } = await import('../backend-local.js');
    localBackend.clearAll(); location.reload();
  },
});

document.addEventListener('change', async (e) => {
  const k = e.target.dataset?.pref;
  if (!k) return;
  const prefs = { ...(state.me?.prefs || {}), [k]: e.target.checked };
  try { await db.set('users', state.user.uid, { prefs }, { merge: true }); toast('Preferencia guardada'); }
  catch { toast('No se pudo guardar', { kind: 'error' }); }
});
