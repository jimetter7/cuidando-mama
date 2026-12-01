import { html, ic, registerActions, toast, empty, section, confirmSheet, go, phoneLinks, initials } from '../ui.js';
import { state, db, canEdit, byId } from '../store.js';
import { fmt } from '../dates.js';
import { formSheet } from '../forms.js';
import { relatedOf, isPaidTherapy } from '../domain.js';
import { payCard } from './payments.js';

const fields = [
  { name: 'name', label: 'Nombre', required: true, placeholder: 'Ej. Dra. Carolina Muñoz' },
  { name: 'specialty', label: 'Especialidad / rol', type: 'datalist', options: ['Neurología', 'Fisiatría', 'Medicina general', 'Kinesiología', 'Fonoaudiología', 'Terapia ocupacional', 'Enfermería', 'Nutrición', 'Psicología', 'Cardiología', 'Geriatría', 'Químico farmacéutico'], placeholder: 'Ej. Neuróloga' },
  { name: 'phone', label: 'Teléfono / WhatsApp', type: 'tel', placeholder: '+56 9 1234 5678' },
  { name: 'email', label: 'Correo', type: 'email' },
  { name: 'institution', label: 'Centro / institución', placeholder: 'Ej. CESFAM, Hospital, particular' },
  { name: 'notes', label: 'Notas', type: 'textarea', rows: 2, placeholder: 'Ej. Atiende martes y jueves. Pedir hora por WhatsApp.' },
];

export function editPro(p) {
  formSheet({
    title: p ? 'Editar profesional' : 'Nuevo profesional', fields, values: p || {},
    async onSave(v) { if (p) await db.update('professionals', p.id, v); else await db.add('professionals', v); toast('Guardado'); },
    onDelete: p && (async () => {
      const r = relatedOf(p.id);
      const n = r.meds.length + r.appts.length + r.exams.length + r.ther.length;
      if (!(await confirmSheet({ title: `Eliminar a ${p.name}`, message: n ? `Aparece en ${n} registros, que quedarán "sin asignar".` : '¿Seguro?', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('professionals', p.id);
      return () => go('#/profesionales');
    }),
  });
}

export function render({ q = '' } = {}) {
  const list = state.professionals.filter((p) => p.kind !== 'contacto').sort((a, b) => (a.specialty || 'zzz').localeCompare(b.specialty || 'zzz') || a.name.localeCompare(b.name));
  return {
    title: 'Profesionales', back: '#/mas',
    fab: canEdit() ? { action: 'pro-new', label: 'Profesional' } : null,
    body: html`
      ${list.length > 5 ? html`<div class="search">${ic('search')}<input type="search" placeholder="Buscar por nombre o especialidad" data-filter=".pro-row" /></div>` : ''}
      ${!list.length ? html`<div class="card">${empty('users', 'Sin profesionales', 'Se agregan solos cuando los escribes en un control, terapia o medicamento, o aquí directamente.', canEdit() ? html`<button class="btn primary" data-action="pro-new">${ic('plus')} Agregar</button>` : '')}</div>` : html`
      <div class="card list">${list.map((p) => html`<a class="li li-link pro-row" href="#/profesional/${p.id}" data-text="${(p.name + ' ' + (p.specialty || '') + ' ' + (p.institution || '')).toLowerCase()}">
        <span class="avatar">${initials(p.name)}</span>
        <span class="li-main"><b>${p.name}</b><small>${[p.specialty, p.institution].filter(Boolean).join(' · ')}</small></span>
        ${ic('chev', 'chev')}
      </a>`)}</div>`}
    `,
  };
}

export function renderDetail({ id }) {
  const p = byId('professionals', id);
  if (!p) return { title: 'Profesional', back: '#/profesionales', body: empty('user', 'No encontrado', '') };
  const r = relatedOf(p.id);
  const rows = [
    ...r.ther.map((t) => ({ href: `#/terapia/${t.id}`, ic: 'therapy', c: 'ther', t: t.type || 'Terapia', s: t.active === false ? 'Terminada' : 'En curso' })),
    ...r.meds.map((m) => ({ href: `#/remedio/${m.id}`, ic: 'pill', c: 'med', t: m.name, s: m.dose || '' })),
    ...r.appts.sort((a, b) => b.date.localeCompare(a.date)).map((a) => ({ href: `#/control/${a.id}`, ic: 'steth', c: 'appt', t: a.specialty || 'Control', s: fmt(a.date) })),
    ...r.exams.map((e) => ({ href: `#/examen/${e.id}`, ic: 'flask', c: 'exam', t: e.name, s: e.orderDate ? 'Orden ' + fmt(e.orderDate) : '' })),
  ];
  return {
    title: p.name, back: '#/profesionales',
    actions: canEdit() ? html`<button class="icon-btn" data-action="pro-edit" data-id="${p.id}" aria-label="Editar">${ic('edit')}</button>` : '',
    body: html`
      <div class="hero"><span class="avatar lg">${initials(p.name)}</span>
        <div><h1>${p.name}</h1><p>${[p.specialty, p.institution].filter(Boolean).join(' · ')}</p></div></div>
      <div class="row-wrap">${phoneLinks(p.phone)}${p.email ? html`<a class="chip-btn" href="mailto:${p.email}">${ic('mail')} Correo</a>` : ''}</div>
      ${p.phone || p.email || p.notes ? html`<div class="card kv">
        ${p.phone ? html`<div><span>Teléfono</span><b>${p.phone}</b></div>` : ''}
        ${p.email ? html`<div><span>Correo</span><b>${p.email}</b></div>` : ''}
        ${p.notes ? html`<div><span>Notas</span><b class="pre">${p.notes}</b></div>` : ''}
      </div>` : ''}
      ${r.ther.filter(isPaidTherapy).length ? section('Contratación, visitas y pagos', html`<div class="stack">${r.ther.filter(isPaidTherapy).map((t) => payCard(t))}</div>`) : ''}
      ${canEdit() && r.ther.length && !r.ther.some(isPaidTherapy) ? html`<p class="muted small">¿Le pagan ustedes? Edita su terapia (${r.ther.map((t) => t.type).join(', ')}) y anota el valor por visita y el ciclo de pago.</p>` : ''}
      ${section('Relacionado', rows.length ? html`<div class="card list">${rows.map((x) => html`<a class="li li-link" href="${x.href}"><span class="li-ic c-${x.c}">${ic(x.ic)}</span><span class="li-main"><b>${x.t}</b><small>${x.s}</small></span>${ic('chev', 'chev')}</a>`)}</div>` : html`<p class="muted pad">Sin registros asociados.</p>`)}
    `,
  };
}

registerActions({
  'pro-new': () => editPro(),
  'pro-edit': (el) => editPro(byId('professionals', el.dataset.id)),
});

// Filtro de búsqueda en vivo
document.addEventListener('input', (e) => {
  const sel = e.target.dataset?.filter;
  if (!sel) return;
  const q = e.target.value.toLowerCase().trim();
  document.querySelectorAll(sel).forEach((el) => { el.hidden = q && !el.dataset.text.includes(q); });
});
