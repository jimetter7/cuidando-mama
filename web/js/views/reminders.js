// Recordatorios varios: licencias médicas, trámites, pagos, recetas, vacunas, compras…
import { html, ic, registerActions, toast, empty, section, confirmSheet, go, openSheet } from '../ui.js';
import { state, db, canEdit, proName, byId, memberName, firstName } from '../store.js';
import { today, fmt, addDays, toStr, diffDays } from '../dates.js';
import { formSheet } from '../forms.js';
import { REM_TYPES, REPEAT, ADVANCE, remType, remDate, remStatus, remTitle, licenseEnd, nextDate, gcalLink } from '../domain.js';
import { attachmentsBlock, saveFiles, deleteAttachmentsOf } from '../attachments.js';

const isLic = (v) => v.type === 'licencia';
const fields = [
  { name: 'type', label: 'Tipo de recordatorio', type: 'chips', required: true, default: 'otro', options: Object.entries(REM_TYPES).filter(([k]) => k !== 'licencia').map(([value, t]) => ({ value, label: t.label })) },
  { name: 'title', label: 'Qué hay que recordar', placeholder: 'Ej. Pagar Isapre, vacuna influenza, renovar licencia' },
  // Licencia médica: se calcula cuándo termina
  { name: 'startDate', label: 'Inicio de la licencia', type: 'date', half: true, required: true, showIf: isLic, default: () => today() },
  { name: 'days', label: 'Días de licencia', type: 'number', half: true, required: true, min: 1, inputmode: 'numeric', showIf: isLic, placeholder: 'Ej. 15' },
  { name: 'folio', label: 'N° de folio (opcional)', showIf: isLic, inputmode: 'numeric', hint: 'La app calcula cuándo termina la licencia y avisa antes, para alcanzar a renovarla.' },
  // Resto de los tipos
  { name: 'date', label: 'Fecha', type: 'date', half: true, required: true, showIf: (v) => !isLic(v) },
  { name: 'time', label: 'Hora (opcional)', type: 'time', half: true, showIf: (v) => !isLic(v) },
  { name: 'repeat', label: 'Se repite', type: 'chips', default: 'none', required: true, showIf: (v) => !isLic(v), options: Object.entries(REPEAT).map(([value, label]) => ({ value, label })) },
  { name: 'advance', label: 'Avisar', type: 'chips', default: '1', required: true, options: Object.entries(ADVANCE).map(([value, label]) => ({ value, label })), hint: 'Además del aviso que elijas, llega uno el mismo día.' },
  { name: 'professionalId', label: 'Profesional relacionado (opcional)', type: 'pro' },
  { name: 'assignedTo', label: 'Quién se encarga', type: 'member' },
  { name: 'notes', label: 'Notas', type: 'textarea', rows: 3, placeholder: 'Ej. Llevar carnet y la última licencia; pagar antes del día 10' },
  { name: 'files', label: 'Adjuntar foto o documento', type: 'files' },
];

// Licencia médica (se agrega desde la herramienta "Licencia" de Hoy o desde Recordatorios)
const LIC_ADVANCE = { 1: '1 día antes', 3: '3 días antes', 5: '5 días antes', 7: '1 semana antes' };
const licFields = [
  { name: 'title', label: 'Nombre', placeholder: 'Ej. Licencia para cuidar a la mamá' },
  { name: 'startDate', label: 'Primer día', type: 'date', half: true, required: true, default: () => today() },
  { name: 'days', label: 'Cuántos días', type: 'number', half: true, required: true, min: 1, inputmode: 'numeric', placeholder: 'Ej. 30' },
  { name: 'folio', label: 'N° de folio (opcional)', inputmode: 'numeric' },
  { name: 'showHome', type: 'toggle', default: true, text: 'Mostrar los días en Hoy', hint: 'Junto a la fecha aparece, por ejemplo, "(día 3 de 30 de licencia médica)".' },
  { name: 'remind', type: 'toggle', default: true, text: 'Avisarme cuando queden pocos días, para renovarla' },
  { name: 'advance', label: 'Avisar', type: 'chips', default: '3', required: true, showIf: (v) => v.remind, options: Object.entries(LIC_ADVANCE).map(([value, label]) => ({ value, label })), hint: 'Llega una notificación ese día y otra el último día de la licencia.' },
  { name: 'professionalId', label: 'Médico que la dio (opcional)', type: 'pro' },
  { name: 'assignedTo', label: 'Quién se encarga de renovarla', type: 'member' },
  { name: 'notes', label: 'Notas', type: 'textarea', rows: 3, placeholder: 'Ej. Llevar copia a la oficina y al COMPIN' },
  { name: 'files', label: 'Adjuntar foto de la licencia', type: 'files' },
];

export function editLicense(r, preset = {}, { onCreated } = {}) {
  const values = r ? { ...r, showHome: r.showHome !== false, remind: r.remind !== false, advance: String(r.advance ?? 3) } : { advance: '3', ...preset };
  formSheet({
    title: r ? 'Editar licencia médica' : 'Agregar licencia médica', fields: licFields, values,
    async onSave(v) {
      const { files, ...data } = v;
      data.type = 'licencia';
      data.title = data.title || 'Licencia médica';
      data.days = Math.max(1, Math.round(data.days || 1));
      data.advance = data.remind ? Number(data.advance) || 3 : 0;
      data.date = licenseEnd(data); data.time = ''; data.repeat = 'none';
      data.anchorDay = Number(data.date.slice(8));
      if (!r) data.done = false;
      else if (r.done && data.date !== remDate(r) && data.date >= today()) data.done = false;
      let id = r?.id;
      if (id) await db.update('reminders', id, data); else id = await db.add('reminders', data);
      if (files.length) await saveFiles(files, 'reminder', id);
      if (!r) await onCreated?.(id);
      toast(r ? 'Licencia actualizada' : 'Licencia agregada');
    },
    onDelete: r && (async () => {
      if (!(await confirmSheet({ title: 'Eliminar licencia', message: 'Se borrarán también sus adjuntos.', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('reminders', r.id); await deleteAttachmentsOf(r.id);
      return () => go('#/recordatorios');
    }),
  });
}

/** Herramienta "Licencia": si hay licencias vigentes o por venir las muestra; si no, abre el formulario. */
export function licenseTool() {
  const t = today();
  const list = state.reminders.filter((r) => r.type === 'licencia' && licenseEnd(r) && licenseEnd(r) >= t).sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (!list.length) return editLicense(null);
  openSheet({
    title: 'Licencias médicas',
    body: html`<div class="list">${list.map((r) => {
      const end = licenseEnd(r);
      const now = r.startDate <= t;
      const day = now ? diffDays(r.startDate, t) + 1 : 0;
      return html`<a class="li li-link" href="#/recordatorio/${r.id}" data-close-sheet>
        <span class="li-ic c-rem">${ic('doc')}</span>
        <span class="li-main"><b>${remTitle(r)}</b><small>${now ? `Día ${day} de ${r.days} · termina ${fmt(end)}` : `Empieza ${fmt(r.startDate)} · ${r.days} días`}</small></span>${ic('chev', 'chev')}</a>`;
    })}</div>`,
    footer: canEdit() ? html`<button class="btn primary block" data-new>${ic('plus')} Agregar licencia médica</button>` : '',
    onMount(el, close) {
      el.querySelector('[data-new]')?.addEventListener('click', async () => { await close(); editLicense(null); });
      el.querySelectorAll('[data-close-sheet]').forEach((a) => a.addEventListener('click', async (e) => { e.preventDefault(); await close(); go(a.getAttribute('href')); }));
    },
  });
}

export function editReminder(r, preset = {}, { onCreated } = {}) {
  if (r?.type === 'licencia' || (!r && preset.type === 'licencia')) return editLicense(r, preset, { onCreated });
  formSheet({
    title: r ? 'Editar recordatorio' : 'Nuevo recordatorio', fields, values: r || preset,
    async onSave(v) {
      const { files, ...data } = v;
      data.advance = Number(data.advance) || 0;
      if (isLic(data)) {
        data.days = Math.max(1, Math.round(data.days || 1));
        data.date = licenseEnd(data); data.time = ''; data.repeat = 'none';
      } else {
        data.startDate = ''; data.days = null; data.folio = '';
      }
      data.anchorDay = Number(data.date.slice(8));
      if (!r) { data.done = false; if (preset.linkId) { data.linkCol = preset.linkCol; data.linkId = preset.linkId; } }
      else if (r.done && data.date !== remDate(r) && data.date >= today()) data.done = false; // nueva fecha: vuelve a estar pendiente
      let id = r?.id;
      if (id) await db.update('reminders', id, data); else id = await db.add('reminders', data);
      if (files.length) await saveFiles(files, 'reminder', id);
      if (!r) await onCreated?.(id);
      toast(r ? 'Recordatorio actualizado' : 'Recordatorio creado');
    },
    onDelete: r && (async () => {
      if (!(await confirmSheet({ title: 'Eliminar recordatorio', message: 'Se borrarán también sus adjuntos.', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('reminders', r.id); await deleteAttachmentsOf(r.id);
      return () => go('#/recordatorios');
    }),
  });
}

function when(r) {
  const d = remDate(r);
  if (!d) return 'Sin fecha';
  return (r.type === 'licencia' ? 'Termina ' : '') + fmt(d) + (r.time ? ' · ' + r.time : '');
}

export function remRow(r) { return row(r); }
const linkOf = (r) => {
  if (!r.linkId) return null;
  if (r.linkCol === 'exams') { const e = byId('exams', r.linkId); return e && { href: `#/examen/${e.id}`, label: `Examen: ${e.name}` }; }
  if (r.linkCol === 'appointments') { const a = byId('appointments', r.linkId); return a && { href: `#/control/${a.id}`, label: `Control: ${a.specialty || 'médico'}${a.date ? ` (${fmt(a.date)})` : ' (por agendar)'}` }; }
  return null;
};
function row(r) {
  const s = remStatus(r);
  const t = remType(r);
  const sub = [when(r), t.label, r.repeat && r.repeat !== 'none' ? REPEAT[r.repeat] : '', r.assignedTo ? firstName(memberName(r.assignedTo)) : ''].filter(Boolean).join(' · ');
  return html`<a class="li li-link" href="#/recordatorio/${r.id}">
    <span class="li-ic c-rem">${ic(t.icon)}</span>
    <span class="li-main"><b>${remTitle(r)}</b><small>${sub}</small></span>
    <span class="tag ${s.level}">${s.label}</span>
  </a>`;
}

export function render({ type = 'todos' } = {}) {
  const used = Object.keys(REM_TYPES).filter((k) => state.reminders.some((r) => (r.type || 'otro') === k));
  const list = state.reminders.filter((r) => type === 'todos' || (r.type || 'otro') === type);
  const byDate = (a, b) => (remDate(a) + (a.time || '')).localeCompare(remDate(b) + (b.time || ''));
  const st = (k) => list.filter((r) => remStatus(r).key === k);
  const late = st('late').sort(byDate);
  const next = [...st('soon'), ...st('next')].sort(byDate);
  const nodate = st('nodate');
  const done = st('done').sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  return {
    title: 'Recordatorios', back: '#/mas',
    fab: canEdit() ? { action: 'rem-new', label: 'Recordatorio', data: type } : null,
    body: html`
      <p class="lead">Licencias médicas, trámites, pagos, recetas, vacunas, compras… La app avisa al celular con la anticipación que elijas.</p>
      ${canEdit() ? html`<div class="row-wrap"><button class="chip-btn" data-action="lic-new">${ic('doc')} Agregar licencia médica</button></div>` : ''}
      ${used.length > 1 ? html`<div class="pills">
        <a class="pill ${type === 'todos' ? 'on' : ''}" href="#/recordatorios">Todos</a>
        ${used.map((k) => html`<a class="pill ${k === type ? 'on' : ''}" href="#/recordatorios/${k}">${REM_TYPES[k].label}</a>`)}
      </div>` : ''}
      ${!list.length ? html`<div class="card">${empty('bell', 'Sin recordatorios', 'Crea uno para la licencia médica, el pago de la Isapre, la vacuna o lo que no se pueda olvidar.', canEdit() ? html`<button class="btn primary" data-action="rem-new">${ic('plus')} Nuevo recordatorio</button>` : '')}</div>` : html`
        ${late.length ? section('Atrasados', html`<div class="card list">${late.map(row)}</div>`) : ''}
        ${section('Próximos', next.length ? html`<div class="card list">${next.map(row)}</div>` : html`<p class="muted pad">Nada pendiente 🎉</p>`)}
        ${nodate.length ? section('Sin fecha', html`<div class="card list">${nodate.map(row)}</div>`) : ''}
        ${done.length ? section('Hechos', html`<div class="card list">${done.slice(0, 30).map(row)}</div>`) : ''}`}
    `,
  };
}

/** Barra de avance de una licencia: qué día vamos y cuántos quedan. */
function licProgress(r) {
  const t = today(), end = licenseEnd(r);
  if (!end || !r.startDate) return '';
  if (r.startDate > t) return html`<div class="card lic c-rem"><p class="muted">Empieza el ${fmt(r.startDate, { long: true })} (en ${diffDays(t, r.startDate)} días).</p></div>`;
  if (end < t) return '';
  const day = diffDays(r.startDate, t) + 1, total = Number(r.days), left = diffDays(t, end);
  return html`<div class="card lic c-rem">
    <div class="lic-head"><div class="li-main"><b>Día ${day} de ${total}</b><small>Termina el ${fmt(end, { long: true })}</small></div></div>
    <div class="lic-bar"><i style="width:${Math.round((day / total) * 100)}%"></i></div>
    <p class="small ${left <= 2 ? 'warn-txt' : 'muted'}">${left === 0 ? 'Hoy es el último día' : left === 1 ? 'Queda 1 día (mañana es el último)' : `Quedan ${left} días`}</p>
  </div>`;
}

export function renderDetail({ id }) {
  const r = byId('reminders', id);
  if (!r) return { title: 'Recordatorio', back: '#/recordatorios', body: empty('bell', 'No encontrado', '') };
  const t = remType(r);
  const s = remStatus(r);
  const lic = r.type === 'licencia';
  const repeats = r.repeat && r.repeat !== 'none';
  const date = remDate(r);
  return {
    title: t.label, back: '#/recordatorios',
    actions: canEdit() ? html`<button class="icon-btn" data-action="rem-edit" data-id="${r.id}" aria-label="Editar">${ic('edit')}</button>` : '',
    body: html`
      <div class="hero c-rem"><div class="hero-ic">${ic(t.icon)}</div>
        <div><h1>${remTitle(r)}</h1>
        <p>${date ? (lic ? `Termina el ${fmt(date, { long: true })}` : fmt(date, { long: true }) + (r.time ? ' · ' + r.time : '')) : 'Sin fecha'}</p>
        <span class="tag ${s.level}">${s.label}</span></div>
      </div>
      ${lic ? licProgress(r) : ''}
      ${canEdit() && !r.done ? html`<div class="card callout">
        <p>${lic ? html`<b>¿Hay que renovarla?</b> Si el médico da otra licencia, agrégala para que la app siga avisando.` : repeats ? html`Al marcarlo como hecho, pasa solo a la próxima fecha (<b>${fmt(nextDate(date, r.repeat, r.anchorDay))}</b>).` : html`¿Ya está listo? Márcalo como hecho para que deje de avisar.`}</p>
        <div class="row-wrap">
          <button class="btn primary" data-action="rem-done" data-id="${r.id}">${ic('check')} ${lic ? 'Ya está gestionada' : 'Marcar hecho'}</button>
          ${lic ? html`<button class="btn ghost" data-action="rem-renew" data-id="${r.id}">${ic('plus')} Agregar siguiente licencia</button>` : ''}
        </div></div>` : ''}
      ${canEdit() && r.done ? html`<button class="btn soft block" data-action="rem-reopen" data-id="${r.id}">${ic('undo')} Volver a dejar pendiente</button>` : ''}
      <div class="card kv">
        <div><span>Tipo</span><b>${t.label}</b></div>
        ${linkOf(r) ? html`<div><span>Relacionado</span><b><a href="${linkOf(r).href}">${linkOf(r).label}</a></b></div>` : ''}
        ${lic && r.startDate ? html`<div><span>Inicio</span><b>${fmt(r.startDate, { long: true })}</b></div>` : ''}
        ${lic && r.days ? html`<div><span>Duración</span><b>${r.days} día${r.days > 1 ? 's' : ''}</b></div>` : ''}
        ${lic && r.folio ? html`<div><span>Folio</span><b>${r.folio}</b></div>` : ''}
        ${repeats ? html`<div><span>Se repite</span><b>${REPEAT[r.repeat]}</b></div>` : ''}
        ${lic ? html`<div><span>En Hoy</span><b>${r.showHome !== false ? 'Se muestra junto a la fecha' : 'No se muestra'}</b></div>` : ''}
        ${lic && r.remind === false ? html`<div><span>Aviso</span><b>Sin aviso</b></div>` : html`<div><span>Aviso</span><b>${ADVANCE[r.advance ?? 1] || `${r.advance} días antes`}${Number(r.advance) ? (lic ? ' y el último día' : ' y el mismo día') : ''}</b></div>`}
        ${r.assignedTo ? html`<div><span>Se encarga</span><b>${memberName(r.assignedTo)}</b></div>` : ''}
        ${r.professionalId ? html`<div><span>Profesional</span><b><a href="#/profesional/${r.professionalId}">${proName(r.professionalId)}</a></b></div>` : ''}
        ${r.lastDone ? html`<div><span>Última vez</span><b>${fmt(r.lastDone)}${r.lastDoneBy ? ' · ' + firstName(r.lastDoneBy) : ''}</b></div>` : ''}
        ${r.done && r.doneBy ? html`<div><span>Hecho por</span><b>${r.doneBy}${r.doneAt ? ' · ' + fmt(toStr(new Date(r.doneAt))) : ''}</b></div>` : ''}
        ${r.notes ? html`<div><span>Notas</span><b class="pre">${r.notes}</b></div>` : ''}
      </div>
      ${date ? html`<div class="row-wrap">
        <a class="chip-btn" target="_blank" rel="noopener" href="${gcalLink({ title: lic ? `Termina licencia: ${remTitle(r)}` : remTitle(r), date, time: r.time, details: r.notes || '' })}">${ic('calPlus')} A mi Calendar</a>
      </div>` : ''}
      ${section('Adjuntos', attachmentsBlock('reminder', r.id))}
    `,
  };
}

registerActions({
  'rem-new': (el) => editReminder(null, el?.dataset?.data && REM_TYPES[el.dataset.data] ? { type: el.dataset.data } : {}),
  'lic-new': () => editLicense(null),
  'lic-tool': () => licenseTool(),
  'rem-edit': (el) => editReminder(byId('reminders', el.dataset.id)),
  async 'rem-done'(el) {
    const r = byId('reminders', el.dataset.id);
    const by = state.user?.name || '';
    const prev = { date: r.date || '', done: !!r.done, lastDone: r.lastDone || '', lastDoneBy: r.lastDoneBy || '', doneAt: r.doneAt || null, doneBy: r.doneBy || '' };
    if (r.repeat && r.repeat !== 'none' && r.type !== 'licencia') {
      const nd = nextDate(r.date, r.repeat, r.anchorDay);
      await db.update('reminders', r.id, { date: nd, lastDone: r.date, lastDoneBy: by });
      toast(`Listo. Próximo: ${fmt(nd)}`, { undo: () => db.update('reminders', r.id, prev) });
    } else {
      await db.update('reminders', r.id, { done: true, doneAt: Date.now(), doneBy: by });
      toast('Marcado como hecho', { undo: () => db.update('reminders', r.id, prev) });
    }
  },
  async 'rem-reopen'(el) { await db.update('reminders', el.dataset.id, { done: false }); toast('Vuelve a estar pendiente'); },
  'rem-renew'(el) {
    const r = byId('reminders', el.dataset.id);
    const end = licenseEnd(r) || today();
    editReminder(null, { type: 'licencia', title: r.title, startDate: addDays(end, 1), days: r.days, professionalId: r.professionalId, assignedTo: r.assignedTo, advance: String(r.advance || 3), showHome: r.showHome !== false, remind: r.remind !== false }, {
      onCreated: () => db.update('reminders', r.id, { done: true, doneAt: Date.now(), doneBy: state.user?.name || '' }),
    });
  },
});
