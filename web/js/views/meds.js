import { html, ic, registerActions, toast, empty, section, confirmSheet, go } from '../ui.js';
import { state, db, canEdit, proName, byId } from '../store.js';
import { today, addDays, fmt, rel, DAYS_LETTER, weekday } from '../dates.js';
import { formSheet } from '../forms.js';
import { isMedActive, pickupStatus, doseLog, gcalLink, medState, medsToReview, MED_STATE } from '../domain.js';
import { attachmentsBlock, saveFiles, deleteAttachmentsOf } from '../attachments.js';

let picksOpen = false; // "Próximos retiros" parte cerrado

const FORMS = ['comprimido', 'cápsula', 'gotas', 'jarabe', 'sobre', 'inyección', 'parche', 'inhalador', 'crema', 'otro'];

const fields = [
  { name: 'name', label: 'Medicamento', required: true, placeholder: 'Ej. Losartán' },
  { name: 'dose', label: 'Dosis / concentración', placeholder: 'Ej. 50 mg', half: true },
  { name: 'amount', label: 'Cantidad por toma', placeholder: 'Ej. 1 comprimido', half: true },
  { name: 'form', label: 'Presentación', type: 'select', options: FORMS.map((f) => ({ value: f, label: f[0].toUpperCase() + f.slice(1) })) },
  { name: 'times', label: 'Horarios del día', type: 'times', hint: 'Si es "solo si necesita" (SOS), deja sin horarios.' },
  { name: 'withFood', label: 'Cómo tomarlo', type: 'chips', options: [{ value: 'indiferente', label: 'Indiferente' }, { value: 'con comida', label: 'Con comida' }, { value: 'en ayunas', label: 'En ayunas' }] },
  { name: 'instructions', label: 'Indicaciones', type: 'textarea', rows: 2, placeholder: 'Ej. Molido en compota. No con jugo de pomelo.' },
  { name: 'importantNote', label: 'Nota importante (opcional)', placeholder: 'Ej. Pedir receta renovada antes del próximo retiro', hint: 'Aparece destacada con ⚠️ en la lista de Remedios, y llega un aviso una semana antes del retiro.' },
  { name: 'prescriberId', label: 'Quién lo recetó', type: 'pro' },
  { type: 'heading', label: 'Retiro en consultorio / farmacia' },
  { name: 'pickupPlace', label: 'Dónde se retira', type: 'datalist', options: ['CESFAM', 'Consultorio', 'Farmacia del hospital', 'Farmacia', 'Se compra'], placeholder: 'Ej. CESFAM Los Castaños' },
  { name: 'nextPickupDate', label: 'Próximo retiro', type: 'date', half: true },
  { name: 'pickupEveryDays', label: 'Cada cuántos días', type: 'number', min: 1, inputmode: 'numeric', placeholder: '30', half: true },
  { name: 'pickupNotes', label: 'Qué llevar / notas del retiro', placeholder: 'Ej. Carnet, receta, cuaderno de controles' },
  { type: 'heading', label: 'Tratamiento' },
  { name: 'startDate', label: 'Desde', type: 'date', half: true },
  { name: 'endDate', label: 'Hasta (si es temporal)', type: 'date', half: true },
  { name: 'status', label: 'Estado', type: 'chips', required: true, default: 'uso', options: [{ value: 'uso', label: 'Se lo está dando' }, { value: 'revisar', label: 'Terminó: revisar si sigue' }, { value: 'suspendido', label: 'Suspendido' }],
    hint: '"Terminó: revisar si sigue" es para cuando se cumplió el tiempo indicado y hay que preguntarle al profesional si se lo siguen dando.' },
  { name: 'reviewAtEnd', label: 'Al terminar', type: 'toggle', text: 'Recordarme revisar con el profesional si se sigue dando', default: true, showIf: (v) => v.endDate && v.status === 'uso' },
  { name: 'notes', label: 'Notas', type: 'textarea', rows: 2 },
  { name: 'files', label: 'Foto de la receta o la caja', type: 'files' },
];

const stateOf = (m) => m.status || (m.active === false ? 'suspendido' : 'uso');
export function editMed(m, preset = {}) {
  formSheet({
    title: m ? 'Editar medicamento' : 'Nuevo medicamento', fields, values: m ? { ...m, status: stateOf(m), ...preset } : preset,
    async onSave(v) {
      const { files, ...data } = v;
      data.active = data.status === 'uso';
      if (!m || stateOf(m) !== data.status) data.statusSince = today();
      let id = m?.id;
      if (id) await db.update('medications', id, data); else id = await db.add('medications', data);
      if (files.length) await saveFiles(files, 'medication', id);
      toast(m ? 'Cambios guardados' : 'Medicamento agregado');
    },
    onDelete: m && (async () => {
      if (!(await confirmSheet({ title: `¿Eliminar ${m.name}?`, message: 'Si solo dejó de tomarlo, mejor desmarca "Activo" para conservar el historial.', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('medications', m.id); await deleteAttachmentsOf(m.id);
      toast('Medicamento eliminado');
      return () => go('#/remedios');
    }),
  });
}

function adherence(m) {
  const days = [...Array(7)].map((_, i) => addDays(today(), i - 6));
  if (!(m.times || []).length) return '';
  return html`<div class="adh" title="Últimos 7 días">${days.map((d) => {
    const total = m.times.length, done = m.times.filter((t) => doseLog(d, m.id, t)).length;
    const cls = !isMedActive(m, d) ? 'na' : done === total ? 'full' : done ? 'part' : d === today() ? 'today' : 'none';
    return html`<span class="adh-d ${cls}"><i></i><small>${DAYS_LETTER[weekday(d)]}</small></span>`;
  })}</div>`;
}

function pickupBadge(m) {
  const p = pickupStatus(m);
  if (!p) return '';
  const txt = p.days < 0 ? `Retiro atrasado ${-p.days} d` : p.days === 0 ? 'Retirar hoy' : `Retiro ${rel(m.nextPickupDate)}`;
  return html`<span class="tag ${p.level}">${ic('box')} ${txt}</span>`;
}

const noteLine = (m) => (m.importantNote ? html`<p class="med-note">${ic('alert')} <span>${m.importantNote}</span></p>` : '');
function reviewCard(m) {
  const who = proName(m.prescriberId);
  return html`<div class="card med-card review">
    <a class="row-between" href="#/remedio/${m.id}">
      <div><h3>${m.name} <span class="muted">${m.dose || ''}</span></h3>
        <p class="muted small">${m.endDate ? `Terminó el ${fmt(m.endDate)}` : 'Marcado para revisar'} · Preguntar ${who ? 'a ' + who : 'al profesional'} si sigue</p></div>
      ${ic('chev', 'chev')}
    </a>
    ${noteLine(m)}
    ${canEdit() ? html`<div class="row-wrap"><button class="btn sm soft" data-action="med-continue" data-id="${m.id}">${ic('check')} Sigue dándose</button><button class="btn sm ghost" data-action="med-stop" data-id="${m.id}">Se suspendió</button></div>` : ''}
  </div>`;
}
function medCard(m) {
  const st = medState(m);
  return html`<a class="card med-card ${isMedActive(m) ? '' : 'inactive'}" href="#/remedio/${m.id}">
    <div class="row-between">
      <div><h3>${m.name} <span class="muted">${m.dose || ''}</span></h3>
        <p class="muted small">${[m.amount, m.withFood && m.withFood !== 'indiferente' ? m.withFood : ''].filter(Boolean).join(' · ') || (m.form || '')}</p></div>
      ${ic('chev', 'chev')}
    </div>
    <div class="row-wrap">
      ${(m.times || []).length ? m.times.map((t) => html`<span class="tag time">${ic('clock')} ${t}</span>`) : html`<span class="tag">SOS / según necesidad</span>`}
      ${isMedActive(m) ? pickupBadge(m) : html`<span class="tag">${MED_STATE[st]}</span>`}
    </div>
    ${noteLine(m)}
    ${isMedActive(m) ? adherence(m) : ''}
  </a>`;
}

export function render() {
  const all = [...state.medications].sort((a, b) => a.name.localeCompare(b.name));
  const active = all.filter((m) => isMedActive(m));
  const review = medsToReview();
  const inactive = all.filter((m) => !isMedActive(m) && !review.includes(m));
  const picks = active.filter((m) => m.nextPickupDate).sort((a, b) => a.nextPickupDate.localeCompare(b.nextPickupDate));
  return {
    title: 'Remedios', root: true,
    fab: canEdit() ? { action: 'med-new', label: 'Medicamento' } : null,
    body: html`
      ${!all.length ? html`<div class="card">${empty('pill', 'Aún no hay medicamentos', 'Agrega cada remedio con su dosis, horarios y fecha de retiro en el consultorio.', canEdit() ? html`<button class="btn primary" data-action="med-new">${ic('plus')} Agregar medicamento</button>` : '')}</div>` : ''}
      ${picks.length ? (() => {
        const first = picks[0];
        const late = picks.filter((m) => pickupStatus(m)?.days < 0).length;
        const notes = picks.filter((m) => m.importantNote).length;
        return html`<div class="card fold ${picksOpen ? 'open' : ''}">
          <button class="fold-head" data-action="picks-toggle" aria-expanded="${picksOpen ? 'true' : 'false'}">
            <span class="li-ic c-med">${ic('box')}</span>
            <span class="li-main"><b>Próximos retiros (${picks.length})</b><small>${late ? `${late} atrasado${late > 1 ? 's' : ''} · ` : ''}El más cercano: ${fmt(first.nextPickupDate)} (${rel(first.nextPickupDate)})${notes ? ` · ⚠️ ${notes} con nota` : ''}</small></span>
            ${ic('chev', 'chev fold-chev')}
          </button>
          ${picksOpen ? html`<div class="list">${picks.map((m) => html`
            <div class="li">
              <span class="li-main"><b>${m.name}</b><small>${fmt(m.nextPickupDate)} · ${m.pickupPlace || 'Sin lugar'}</small>${m.importantNote ? html`<small class="warn-txt">${ic('alert')} ${m.importantNote}</small>` : ''}<span class="mt-xs">${pickupBadge(m)}</span></span>
              ${canEdit() ? html`<button class="btn sm ghost" data-action="med-picked" data-id="${m.id}">${ic('check')} Retirado</button>` : ''}
            </div>`)}</div>` : ''}
        </div>`;
      })() : ''}
      ${review.length ? section(`Por revisar con el profesional (${review.length})`, html`<p class="muted small pad">Se cumplió el tiempo indicado. Pregunta si se siguen dando y márcalo.</p><div class="stack">${review.map(reviewCard)}</div>`) : ''}
      ${active.length ? section(`En tratamiento (${active.length})`, html`<div class="stack">${active.map(medCard)}</div>`) : ''}
      ${inactive.length ? html`<details class="more-block"><summary>Suspendidos o terminados (${inactive.length})</summary><div class="stack">${inactive.map(medCard)}</div></details>` : ''}
    `,
  };
}

export function renderDetail({ id }) {
  const m = byId('medications', id);
  if (!m) return { title: 'Medicamento', back: '#/remedios', body: empty('pill', 'No encontrado', 'Puede que se haya eliminado.') };
  const hist = [...(m.pickups || [])].reverse();
  return {
    title: m.name, back: '#/remedios',
    actions: canEdit() ? html`<button class="icon-btn" data-action="med-edit" data-id="${m.id}" aria-label="Editar">${ic('edit')}</button>` : '',
    body: html`
      <div class="hero c-med">
        <div class="hero-ic">${ic('pill')}</div>
        <div><h1>${m.name} <span>${m.dose || ''}</span></h1>
        <p>${[m.amount, m.form].filter(Boolean).join(' · ')}</p>
        ${!isMedActive(m) ? html`<span class="tag ${medState(m) === 'revisar' ? 'warn' : ''}">${MED_STATE[medState(m)]}</span>` : ''}</div>
      </div>
      ${m.importantNote ? html`<div class="card callout warn">${ic('alert')}<p><b>Importante:</b> ${m.importantNote}</p></div>` : ''}
      ${medState(m) === 'revisar' ? html`<div class="card callout"><p><b>Se cumplió el tiempo indicado${m.endDate ? ` (${fmt(m.endDate)})` : ''}.</b> Pregunta ${proName(m.prescriberId) ? 'a ' + proName(m.prescriberId) : 'al profesional'} si se lo siguen dando.</p>
        ${canEdit() ? html`<div class="row-wrap"><button class="btn primary" data-action="med-continue" data-id="${m.id}">${ic('check')} Sigue dándose</button><button class="btn ghost" data-action="med-stop" data-id="${m.id}">Se suspendió</button></div>` : ''}</div>` : ''}
      <div class="card kv">
        <div><span>Horarios</span><b>${(m.times || []).length ? m.times.join(' · ') : 'Según necesidad'}</b></div>
        ${m.withFood ? html`<div><span>Cómo tomarlo</span><b>${m.withFood}</b></div>` : ''}
        ${m.instructions ? html`<div><span>Indicaciones</span><b>${m.instructions}</b></div>` : ''}
        ${m.prescriberId ? html`<div><span>Recetado por</span><b><a href="#/profesional/${m.prescriberId}">${proName(m.prescriberId)}</a></b></div>` : ''}
        ${m.startDate || m.endDate ? html`<div><span>Tratamiento</span><b>${m.startDate ? 'desde ' + fmt(m.startDate) : ''} ${m.endDate ? 'hasta ' + fmt(m.endDate) : ''}</b></div>` : ''}
        ${m.notes ? html`<div><span>Notas</span><b>${m.notes}</b></div>` : ''}
      </div>
      ${isMedActive(m) && (m.times || []).length ? section('Últimos 7 días', html`<div class="card">${adherence(m)}</div>`) : ''}
      ${section('Retiro', html`<div class="card">
        <div class="kv flat">
          <div><span>Lugar</span><b>${m.pickupPlace || '—'}</b></div>
          <div><span>Próximo retiro</span><b>${m.nextPickupDate ? `${fmt(m.nextPickupDate, { long: true })} (${rel(m.nextPickupDate)})` : '—'}</b></div>
          ${m.pickupEveryDays ? html`<div><span>Frecuencia</span><b>cada ${m.pickupEveryDays} días</b></div>` : ''}
          ${m.pickupNotes ? html`<div><span>Llevar</span><b>${m.pickupNotes}</b></div>` : ''}
        </div>
        <div class="row-wrap mt">
          ${canEdit() ? html`<button class="btn primary" data-action="med-picked" data-id="${m.id}">${ic('check')} Marcar retirado hoy</button>` : ''}
          ${m.nextPickupDate ? html`<a class="btn soft" target="_blank" rel="noopener" href="${gcalLink({ title: `Retirar ${m.name}`, date: m.nextPickupDate, details: m.pickupNotes || '', location: m.pickupPlace || '' })}">${ic('calPlus')} A mi Calendar</a>` : ''}
        </div>
        ${hist.length ? html`<h4 class="mt">Historial de retiros</h4><ul class="plain">${hist.slice(0, 8).map((p) => html`<li>${fmt(p.date)} <span class="muted">· ${p.by || ''}</span></li>`)}</ul>` : ''}
      </div>`)}
      ${section('Receta y fotos', attachmentsBlock('medication', m.id))}
    `,
  };
}

registerActions({
  'med-new': () => editMed(),
  'med-edit': (el) => editMed(byId('medications', el.dataset.id)),
  // El profesional dijo que sigue: se vuelve a "en uso" (sin fecha de término o con una nueva)
  'med-continue': (el) => editMed(byId('medications', el.dataset.id), { status: 'uso', endDate: '' }),
  async 'med-stop'(el) {
    const m = byId('medications', el.dataset.id);
    const prev = { status: m.status || 'uso', active: m.active !== false, statusSince: m.statusSince || null };
    await db.update('medications', m.id, { status: 'suspendido', active: false, statusSince: m.endDate && m.endDate < today() ? addDays(m.endDate, 1) : today() });
    toast(`${m.name}: suspendido`, { undo: () => db.update('medications', m.id, prev) });
  },
  'picks-toggle'() { picksOpen = !picksOpen; window.dispatchEvent(new Event('rerender')); },
  async 'med-picked'(el) {
    const m = byId('medications', el.dataset.id);
    const t = today();
    const next = m.pickupEveryDays ? addDays(t, m.pickupEveryDays) : null;
    // Se confirma antes, para no marcarlo sin querer
    if (!(await confirmSheet({ title: `¿Se retiró ${m.name}?`, message: `Se anota como retirado hoy${next ? ` y el próximo retiro pasa al ${fmt(next, { long: true })}` : ''}.`, ok: 'Sí, se retiró' }))) return;
    const prev = { nextPickupDate: m.nextPickupDate || null, lastPickupDate: m.lastPickupDate || null, pickups: m.pickups || [] };
    await db.update('medications', m.id, { nextPickupDate: next, lastPickupDate: t, pickups: [...(m.pickups || []), { date: t, by: state.user?.name || '' }].slice(-24) });
    toast(next ? `Retirado. Próximo: ${fmt(next)}` : 'Retiro registrado', { undo: () => db.update('medications', m.id, prev) });
    if (!next) editMed({ ...m, nextPickupDate: '' });
  },
});
