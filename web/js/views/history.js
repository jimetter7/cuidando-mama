// Historial de cambios de los últimos 3 días (Ajustes → Historial), con opción de deshacer cada uno.
import { html, ic, registerActions, toast, empty, confirmSheet } from '../ui.js';
import { state, canEdit, firstName, undoHistory, HISTORY_DAYS } from '../store.js';
import { dayLabel, toStr, fmt } from '../dates.js';

const COL = {
  medications: 'Remedio', doseLogs: 'Dosis', appointments: 'Control', exams: 'Examen', therapies: 'Terapia',
  therapyPlans: 'Días de terapia', sessions: 'Visita de terapia', logs: 'Bitácora', reminders: 'Recordatorio',
  professionals: 'Profesional', emergency: 'Ficha de emergencia', members: 'Usuario', config: 'Configuración',
};
const FIELD = {
  name: 'nombre', dose: 'dosis', amount: 'cantidad', times: 'horarios', nextPickupDate: 'próximo retiro', pickupEveryDays: 'frecuencia de retiro',
  status: 'estado', date: 'fecha', time: 'hora', start: 'hora', end: 'hora de término', notes: 'notas', importantNote: 'nota importante',
  endDate: 'fecha de término', startDate: 'fecha de inicio', place: 'lugar', professionalId: 'profesional', paid: 'pago', done: 'hecho',
  title: 'título', type: 'tipo', days: 'días', active: 'activo', scheduledDate: 'fecha del examen', results: 'resultado', outcome: 'indicaciones',
  dueBy: 'plazo', cycleDay: 'inicio del ciclo de pago', cycleDays: 'duración del ciclo', cycleStart: 'inicio del ciclo', cycleMode: 'tipo de ciclo', periods: 'intervalos de pago', phone: 'teléfono', kind: 'tipo de contacto', category: 'grupo',
  specialty: 'especialidad', label: 'nombre', fee: 'valor', slots: 'horario', role: 'permiso', patientName: 'nombre de la paciente', calendar: 'calendario', patientFullName: 'nombre', patientPhoto: 'foto', showHome: 'mostrar en Hoy', remind: 'aviso',
};
const SESSION = { realizada: 'realizada', programada: 'agendada', cancelada: 'cancelada', ausente: 'no vino', sinterapia: '"no le tocaba"' };

let cache = null; // { list, at }
let loading = false;

async function load() {
  if (loading) return;
  loading = true;
  try {
    const from = Date.now() - HISTORY_DAYS * 864e5;
    const list = await state.backend.range('history', 'at', from, Date.now() + 864e5);
    cache = { list: list.sort((a, b) => b.at - a.at), at: Date.now() };
  } catch (e) { console.error(e); cache = { list: [], error: e.code || e.message || String(e) }; }
  loading = false;
  window.dispatchEvent(new Event('rerender'));
}

function medName(id) { return state.medications.find((m) => m.id === id)?.name || 'remedio'; }
function nameOf(e) {
  const d = { ...(e.before || {}), ...(e.data || {}) };
  if (e.col === 'sessions') { const t = state.therapies.find((x) => x.id === d.therapyId); return t ? [t.type, t.label].filter(Boolean).join(' · ') : 'Terapia'; }
  if (e.col === 'exams' || e.col === 'medications' || e.col === 'professionals') return d.name || '';
  if (e.col === 'appointments') return [d.specialty, d.date ? fmt(d.date) : ''].filter(Boolean).join(' · ');
  if (e.col === 'logs') return d.type || '';
  return d.title || d.label || d.type || d.name || d.specialty || '';
}

/** Texto legible de un cambio. */
export function describe(e) {
  if (e.undoOf) return { title: `Deshizo: ${e.undoOf}`, sub: '' };
  const d = e.data || {};
  const b = e.before || {};
  const what = COL[e.col] || e.col;
  const name = nameOf(e);
  if (e.col === 'medications' && d.lastPickupDate && d.pickups) return { title: `Marcó retirado: ${name}`, sub: d.nextPickupDate ? `Próximo retiro pasó a ${fmt(d.nextPickupDate)}` : '' };
  if (e.col === 'doseLogs') {
    const x = e.op === 'remove' ? b : d;
    return { title: `${e.op === 'remove' ? 'Desmarcó' : 'Marcó'} dosis: ${medName(x.medId)} ${x.time || ''}`, sub: x.date ? fmt(x.date) : '' };
  }
  if (e.col === 'sessions' && d.status && e.op !== 'remove') return { title: `${what} ${SESSION[d.status] || d.status}: ${name}`, sub: d.date ? fmt(d.date) : '' };
  if (e.col === 'reminders' && (d.done === true || d.lastDone)) return { title: `Marcó hecho: ${name}`, sub: '' };
  const verb = e.op === 'add' ? 'Agregó' : e.op === 'remove' ? 'Borró' : 'Editó';
  const changed = e.op === 'update' || e.op === 'set'
    ? [...new Set(Object.keys(d).filter((k) => FIELD[k] && JSON.stringify(d[k]) !== JSON.stringify(b[k])).map((k) => FIELD[k]))]
    : [];
  return { title: `${verb} ${what.toLowerCase()}${name ? ': ' + name : ''}`, sub: changed.length ? `Cambió: ${changed.join(', ')}` : '' };
}

export function render() {
  if (!cache || Date.now() - (cache.at || 0) > 4000) load(); // siempre fresco al entrar
  const list = cache?.list || [];
  const edit = canEdit();
  let last = '';
  return {
    title: 'Historial de cambios', back: '#/ajustes',
    actions: html`<button class="icon-btn" data-action="hist-reload" aria-label="Actualizar">${ic('repeat')}</button>`,
    body: html`
      <p class="lead">Todo lo que se hizo en la app en los últimos ${HISTORY_DAYS} días. Si algo se apretó sin querer, toca <b>Deshacer</b> y vuelve a quedar como estaba.</p>
      ${!cache ? html`<div class="card"><p class="muted">Cargando…</p></div>`
        : cache.error ? html`<div class="card callout warn"><p>No se pudo cargar el historial (${cache.error}).</p></div>`
        : !list.length ? html`<div class="card">${empty('clock', 'Sin cambios', `No hay movimientos en los últimos ${HISTORY_DAYS} días.`)}</div>`
        : html`<div class="card list">${list.map((e) => {
          const date = toStr(new Date(e.at));
          const head = date !== last ? html`<div class="list-day">${dayLabel(date)}</div>` : '';
          last = date;
          const t = describe(e);
          const time = new Date(e.at).toTimeString().slice(0, 5);
          return html`${head}<div class="li hist ${e.undone ? 'undone' : ''}">
            <span class="hist-time">${time}</span>
            <span class="li-main"><b>${t.title}</b><small>${[t.sub, firstName(e.by?.name)].filter(Boolean).join(' · ')}${e.undone ? ` · deshecho${e.undoneBy ? ' por ' + firstName(e.undoneBy) : ''}` : ''}</small></span>
            ${e.undone ? html`<span class="tag">Deshecho</span>` : edit ? html`<button class="btn sm soft" data-action="hist-undo" data-id="${e.id}">${ic('undo')} Deshacer</button>` : ''}
          </div>`;
        })}</div>
        <p class="muted small center">Los cambios de más de ${HISTORY_DAYS} días se borran solos.</p>`}
    `,
  };
}

registerActions({
  'hist-reload': () => { cache = null; load(); },
  async 'hist-undo'(el) {
    const e = cache?.list.find((x) => x.id === el.dataset.id);
    if (!e) return;
    const t = describe(e);
    // ¿Hubo cambios posteriores en ese mismo registro? Se perderían al volver atrás.
    const later = cache.list.filter((x) => x.col === e.col && x.docId === e.docId && x.at > e.at && !x.undone);
    const msg = e.op === 'add' ? 'Se borrará lo que se agregó.' : e.op === 'remove' ? 'Se recuperará lo que se borró.' : 'Volverá a quedar como estaba antes de este cambio.';
    if (!(await confirmSheet({ title: `Deshacer: ${t.title}`, message: `${msg}${later.length ? ` Ojo: después hubo ${later.length} cambio${later.length > 1 ? 's' : ''} más en este mismo registro, que también se perderá${later.length > 1 ? 'n' : ''}.` : ''}`, ok: 'Deshacer' }))) return;
    try {
      await undoHistory(e, t.title);
      toast('Listo, se deshizo el cambio');
      cache = null; load();
    } catch (err) { console.error(err); toast('No se pudo deshacer: ' + (err.code || err.message), { kind: 'error' }); }
  },
});
