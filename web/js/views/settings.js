import { html, ic, registerActions, toast, section, confirmSheet, openSheet, closeTop, go } from '../ui.js';
import { today, fmt, toStr } from '../dates.js';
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

// Qué se manda a Google Calendar (lo lee el robot desde config/app.calendar)
export const CAL_CATS = {
  appt: { label: 'Controles médicos', desc: 'Con ✓ si se realizó y ✗ si se canceló', def: true },
  exam: { label: 'Exámenes', desc: 'Agendados y realizados', def: true },
  ther: { label: 'Terapias', desc: 'Agendadas, "le toca", ✓ realizadas, ✗ canceladas y ❔ sin registrar', def: true },
  pick: { label: 'Retiros de remedios', desc: 'Próximos y ✓ ya retirados', def: true },
  rem: { label: 'Recordatorios y licencias', desc: 'Trámites, pagos, resultados, licencias…', def: true },
  dose: { label: 'Horario de cada remedio', desc: 'Un evento diario por cada hora de remedios (puede llenar mucho el calendario)', def: false },
};
const calCat = (k) => state.appConfig.calendar?.[k] ?? CAL_CATS[k].def;
function calCatsBlock() {
  const admin = isAdmin();
  return html`<h4 class="mt">Qué se anota en el calendario</h4>
    <div class="list">${Object.entries(CAL_CATS).map(([k, c]) => html`
      <label class="li switch-row"><span class="li-main"><b>${c.label}</b><small>${c.desc}</small></span>
        <span class="switch"><input type="checkbox" data-calcat="${k}" ${calCat(k) ? 'checked' : ''} ${admin ? '' : 'disabled'} /><span class="track"><span class="knob"></span></span></span></label>`)}
    </div>
    <p class="muted small">${admin ? 'Vale para todos. Los cambios llegan al calendario en unos 15 minutos.' : 'Solo quien administra la app puede cambiar esto.'}</p>`;
}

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
        ${demo ? html`<p class="muted">En la versión real, lo que elijas abajo aparece solo en un calendario compartido <b>"Salud ${patientName()}"</b> en el Google Calendar de cada usuario.</p>${calCatsBlock()}`
          : sc.calendarId ? html`<p class="row">${ic('checkCircle', 'ok-ic')} <b>Calendario "Salud ${patientName()}" conectado</b></p>
            <p class="muted small">Última sincronización: ${fmtTs(sc.lastCalendarSync)}</p>
            ${sc.calendarError ? html`<div class="callout warn"><p>${sc.calendarError}</p></div>` : ''}
            <a class="btn soft block mt" href="${calUrl}" target="_blank" rel="noopener">${ic('calPlus')} Agregar a mi Google Calendar</a>
            ${calCatsBlock()}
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
      ${isAdmin() ? dataSection() : ''}
      ${section('Historial', html`<a class="card li li-link" href="#/historial"><span class="li-ic">${ic('clock')}</span><span class="li-main"><b>Historial de cambios</b><small>Lo que se hizo en los últimos 3 días, para deshacer algo que se apretó sin querer</small></span>${ic('chev', 'chev')}</a>`)}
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
  async 'backup-export'(el) {
    el.disabled = true;
    try { const n = await exportBackup(); toast(`Copia descargada (${n} registros)`); }
    catch (e) { console.error(e); toast('No se pudo crear la copia', { kind: 'error' }); }
    el.disabled = false;
  },
  'factory-reset': () => factoryReset(),
  async 'demo-reset'() {
    if (!(await confirmSheet({ title: 'Reiniciar demo', message: 'Se borrarán los cambios hechos en la demo y se cargarán los datos de ejemplo.', ok: 'Reiniciar', danger: true }))) return;
    const { localBackend } = await import('../backend-local.js');
    localBackend.clearAll(); location.reload();
  },
});

// ================= Copia de seguridad y restablecer de fábrica =================
// Colecciones con los datos de cuidado (las mismas que permiten las reglas de Firestore)
const DATA_COLS = {
  medications: 'remedios', doseLogs: 'dosis marcadas', appointments: 'controles', exams: 'exámenes',
  therapies: 'terapias', therapyPlans: 'días de terapia', sessions: 'visitas de terapia', logs: 'bitácora',
  reminders: 'recordatorios', professionals: 'profesionales', emergency: 'ficha de emergencia', attachments: 'fotos y documentos',
};
const ROLES_OK = ['admin', 'editor', 'viewer'];

function dataSection() {
  return section('Datos', html`<div class="card list">
    <button class="li li-link" data-action="backup-export"><span class="li-ic">${ic('download')}</span><span class="li-main"><b>Descargar copia de seguridad</b><small>Un archivo con todo lo registrado, para guardarlo</small></span></button>
    <label class="li li-link" role="button"><span class="li-ic">${ic('upload')}</span><span class="li-main"><b>Restaurar desde una copia</b><small>Vuelve a cargar un archivo descargado antes</small></span>
      <input type="file" accept="application/json,.json" hidden data-restore /></label>
  </div>
  <div class="card list danger-zone">
    <button class="li li-link" data-action="factory-reset"><span class="li-ic">${ic('trash')}</span><span class="li-main"><b>Restablecer de fábrica</b><small>Borra todos los datos y deja la app como recién instalada</small></span></button>
  </div>`);
}

async function exportBackup() {
  const b = state.backend;
  const data = {};
  let count = 0;
  for (const col of [...Object.keys(DATA_COLS), 'members']) { data[col] = await b.getAll(col); count += data[col].length; }
  data.config = [{ id: 'app', patientName: state.appConfig.patientName || '' }];
  const json = JSON.stringify({ app: 'cuidando-mama', version: 1, exportedAt: new Date().toISOString(), data });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = `cuidando-mama-copia-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return count;
}

// Hoja con barra de progreso para tareas largas
function progressSheet(title) {
  const { el } = openSheet({ title, body: html`<p class="muted" data-msg>Preparando…</p><div class="progress"><i data-bar></i></div><p class="muted small">No cierres la app hasta que termine.</p>` });
  return {
    step(msg, frac) { el.querySelector('[data-msg]').textContent = msg; el.querySelector('[data-bar]').style.width = `${Math.round(frac * 100)}%`; },
    done: () => closeTop(),
  };
}

async function restoreBackup(file) {
  let j;
  try { j = JSON.parse(await file.text()); } catch { return toast('Ese archivo no es una copia de la app', { kind: 'error' }); }
  if (j?.app !== 'cuidando-mama' || !j.data || typeof j.data !== 'object') return toast('Ese archivo no es una copia de la app', { kind: 'error' });
  const valid = (d) => d && typeof d === 'object' && typeof d.id === 'string' && d.id && !d.id.includes('/');
  const plan = [];
  for (const col of Object.keys(DATA_COLS)) if (Array.isArray(j.data[col])) plan.push([col, j.data[col].filter(valid)]);
  if (Array.isArray(j.data.members)) plan.push(['members', j.data.members.filter((m) => valid(m) && ROLES_OK.includes(m.role)).map((m) => ({ ...m, id: m.id.toLowerCase() }))]);
  const total = plan.reduce((n, [, l]) => n + l.length, 0);
  const when = j.exportedAt ? fmt(toStr(new Date(j.exportedAt)), { long: true, year: true }) : 'fecha desconocida';
  if (!(await confirmSheet({ title: 'Restaurar copia', message: `Copia del ${when} con ${total} registros. Se cargan sobre los datos actuales: lo que tenga el mismo registro se reemplaza y lo demás se mantiene.`, ok: 'Restaurar' }))) return;
  const pg = progressSheet('Restaurando copia');
  try {
    let n = 0;
    for (const [col, docs] of plan) {
      pg.step(`Cargando ${DATA_COLS[col] || 'usuarios'}…`, n / (total || 1));
      if (docs.length) await state.backend.bulkSet(col, docs, (k) => pg.step(`Cargando ${DATA_COLS[col] || 'usuarios'}…`, (n + k) / (total || 1)));
      n += docs.length;
    }
    const name = j.data.config?.find?.((c) => c.id === 'app')?.patientName;
    if (name) await db.set('config', 'app', { patientName: String(name) }, { merge: true });
    await pg.done();
    toast(`Copia restaurada: ${total} registros`);
  } catch (e) {
    console.error(e); await pg.done();
    toast('No se pudo terminar de restaurar: ' + (e.code || e.message || e), { kind: 'error' });
  }
}

function factoryReset() {
  const demo = state.backend.kind === 'local';
  openSheet({
    title: 'Restablecer de fábrica',
    body: html`
      <div class="callout warn"><p>Se borra <b>todo</b> lo registrado de ${patientName()}: remedios y dosis, controles, exámenes, terapias y visitas, bitácora, recordatorios, profesionales, ficha de emergencia, fotos y el nombre de la paciente. ${demo ? '' : `También desaparece de los celulares de todos y, en unos minutos, del calendario "Salud ${patientName()}".`} <b>No se puede deshacer.</b></p></div>
      <label class="check-row"><input type="checkbox" data-opt="backup" checked /><span><b>Descargar antes una copia de seguridad</b><br><small class="muted">Recomendado: con ella puedes recuperar todo después.</small></span></label>
      <label class="check-row"><input type="checkbox" data-opt="members" /><span><b>Quitar también el acceso a las personas invitadas</b><br><small class="muted">Tú sigues entrando como administrador/a.</small></span></label>
      <p class="mt">Para confirmar, escribe <b>BORRAR</b>:</p>
      <input class="confirm-word" data-word autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="BORRAR" />`,
    footer: html`<button class="btn ghost" data-close-reset>Cancelar</button><button class="btn danger" data-go disabled>${ic('trash')} Borrar todo</button>`,
    onMount(el, close) {
      const goBtn = el.querySelector('[data-go]');
      const word = el.querySelector('[data-word]');
      word.addEventListener('input', () => { goBtn.disabled = word.value.trim().toUpperCase() !== 'BORRAR'; });
      el.querySelector('[data-close-reset]').onclick = () => close();
      goBtn.onclick = async () => {
        const backup = el.querySelector('[data-opt="backup"]').checked;
        const members = el.querySelector('[data-opt="members"]').checked;
        await close();
        runReset({ backup, members });
      };
    },
  });
}

async function runReset({ backup, members }) {
  const b = state.backend;
  if (backup) {
    try { const n = await exportBackup(); toast(`Copia descargada (${n} registros)`); }
    catch (e) { console.error(e); if (!(await confirmSheet({ title: 'No se pudo descargar la copia', message: '¿Quieres borrar igual, sin copia?', ok: 'Borrar sin copia', danger: true }))) return; }
  }
  const cols = Object.keys(DATA_COLS);
  const pg = progressSheet('Borrando datos');
  try {
    for (let i = 0; i < cols.length; i++) {
      pg.step(`Borrando ${DATA_COLS[cols[i]]}…`, i / (cols.length + 1));
      await b.clear(cols[i]);
    }
    pg.step('Últimos ajustes…', cols.length / (cols.length + 1));
    if (members) await b.clear('members', { except: [state.user.email] });
    await b.remove('config', 'app');
    pg.step('Listo', 1);
    await pg.done();
    toast('Listo: la app quedó como recién instalada');
    go('#/hoy');
  } catch (e) {
    console.error(e); await pg.done();
    toast('Se borró solo una parte: ' + (e.code || e.message || e) + '. Vuelve a intentarlo.', { kind: 'error' });
  }
}

document.addEventListener('change', async (e) => {
  if (e.target.matches?.('[data-restore]')) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (f) restoreBackup(f);
    return;
  }
  const cat = e.target.dataset?.calcat;
  if (cat) {
    const calendar = Object.fromEntries(Object.keys(CAL_CATS).map((k) => [k, calCat(k)]));
    calendar[cat] = e.target.checked;
    try { await db.set('config', 'app', { calendar }, { merge: true }); toast('Guardado: se aplica en el calendario en unos minutos'); }
    catch { toast('No se pudo guardar', { kind: 'error' }); e.target.checked = !e.target.checked; }
    return;
  }
  const k = e.target.dataset?.pref;
  if (!k) return;
  const prefs = { ...(state.me?.prefs || {}), [k]: e.target.checked };
  try { await db.set('users', state.user.uid, { prefs }, { merge: true }); toast('Preferencia guardada'); }
  catch { toast('No se pudo guardar', { kind: 'error' }); }
});
