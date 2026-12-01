// Agenda telefónica: profesionales, familia, farmacia, servicios y números de emergencia en un solo lugar.
// Los contactos que no son profesionales se guardan junto a los profesionales, marcados con kind: 'contacto'.
import { html, ic, registerActions, toast, empty, section, confirmSheet, initials } from '../ui.js';
import { state, db, canEdit, byId } from '../store.js';
import { formSheet } from '../forms.js';
import { editPro } from './pros.js';

export const isContact = (p) => p?.kind === 'contacto';
export const CATS = {
  familia: { label: 'Familia y cercanos', icon: 'heart' },
  urgencias: { label: 'Urgencias', icon: 'alert' },
  salud: { label: 'Salud', icon: 'steth' },
  farmacia: { label: 'Farmacia e insumos', icon: 'pill' },
  servicios: { label: 'Servicios y trámites', icon: 'folder' },
  otro: { label: 'Otros', icon: 'phone' },
};
// Números de emergencia de Chile (siempre visibles)
const FIXED = [
  { name: 'SAMU (ambulancia)', phone: '131' },
  { name: 'Bomberos', phone: '132' },
  { name: 'Carabineros', phone: '133' },
  { name: 'Salud Responde', phone: '600 360 7777', note: 'Orientación de salud las 24 horas' },
];

const digits = (p) => (p || '').replace(/[^\d+]/g, '');
const waLink = (p) => `https://wa.me/${digits(p).replace(/^\+/, '').replace(/^9(\d{8})$/, '569$1')}`;
const canWa = (p) => digits(p).replace(/^\+/, '').length >= 9;

const fields = [
  { name: 'name', label: 'Nombre', required: true, placeholder: 'Ej. Tía Juli, Farmacia Ahumada, Isapre' },
  { name: 'category', label: 'Grupo', type: 'chips', default: 'familia', required: true, options: Object.entries(CATS).map(([value, c]) => ({ value, label: c.label })) },
  { name: 'relation', label: 'Quién es', placeholder: 'Ej. hermana, vecina, cuidadora de turno' },
  { name: 'phone', label: 'Teléfono / WhatsApp', type: 'tel', required: true, placeholder: '+56 9 1234 5678' },
  { name: 'phone2', label: 'Otro teléfono (opcional)', type: 'tel' },
  { name: 'notes', label: 'Notas', type: 'textarea', rows: 2, placeholder: 'Ej. Atiende de 9 a 18. Pedir con el RUT de la paciente.' },
];

export function editContact(c, preset = {}) {
  formSheet({
    title: c ? 'Editar contacto' : 'Nuevo contacto', fields, values: c || preset,
    async onSave(v) {
      const data = { ...v, kind: 'contacto' };
      if (c) await db.update('professionals', c.id, data); else await db.add('professionals', data);
      toast('Contacto guardado');
    },
    onDelete: c && (async () => {
      if (!(await confirmSheet({ title: `Eliminar a ${c.name}`, message: 'Se quita de la agenda telefónica.', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('professionals', c.id); return true;
    }),
  });
}

/** Contactos de la ficha de emergencia (texto libre, uno por línea): se saca el número si lo hay. */
function fichaContacts() {
  return (state.emergency?.contacts || '').split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = line.match(/\+?\d[\d\s.-]{6,}\d/);
    return { name: m ? line.replace(m[0], '').replace(/[\s,:;-]+$/, '').trim() || line : line, phone: m ? m[0].trim() : '' };
  });
}

function callBtns(phone) {
  if (!phone) return '';
  return html`<span class="call-btns">
    ${canWa(phone) ? html`<a class="icon-btn sm wa" href="${waLink(phone)}" target="_blank" rel="noopener" aria-label="WhatsApp">${ic('chat')}</a>` : ''}
    <a class="icon-btn sm call" href="tel:${digits(phone)}" aria-label="Llamar">${ic('phone')}</a>
  </span>`;
}
function row({ name, sub, phone, phone2, action, id, href, cls = '' }) {
  const text = [name, sub, phone, phone2].filter(Boolean).join(' ').toLowerCase();
  const main = html`<span class="avatar ${cls}">${initials(name)}</span><span class="li-main"><b>${name}</b><small>${[sub, phone, phone2].filter(Boolean).join(' · ')}</small></span>`;
  const open = href ? html`<a class="tel-open" href="${href}">${main}</a>`
    : action && canEdit() ? html`<button class="tel-open" data-action="${action}" data-id="${id}">${main}</button>`
    : html`<span class="tel-open">${main}</span>`;
  return html`<div class="li tel-row" data-text="${text}">${open}${callBtns(phone)}</div>`;
}

export function render() {
  const all = state.professionals;
  const contacts = all.filter(isContact);
  const pros = all.filter((p) => !isContact(p));
  const byCat = (k) => contacts.filter((c) => (CATS[c.category] ? c.category : 'otro') === k).sort((a, b) => a.name.localeCompare(b.name));
  const cRow = (c) => row({ name: c.name, sub: c.relation, phone: c.phone, phone2: c.phone2, action: 'contact-edit', id: c.id, cls: 'c-rem' });
  const prosWith = pros.filter((p) => p.phone).sort((a, b) => a.name.localeCompare(b.name));
  const prosWithout = pros.filter((p) => !p.phone).sort((a, b) => a.name.localeCompare(b.name));
  const ficha = fichaContacts();
  const total = contacts.length + prosWith.length;
  return {
    title: 'Agenda telefónica', back: '#/mas',
    fab: canEdit() ? { action: 'contact-new', label: 'Contacto' } : null,
    body: html`
      ${total + ficha.length > 6 ? html`<div class="search">${ic('search')}<input type="search" placeholder="Buscar nombre o número" data-filter=".tel-row" /></div>` : ''}
      ${!total && !ficha.length ? html`<div class="card">${empty('phone', 'Tus números importantes, a mano', 'Agrega familia, cuidadoras, farmacia, la Isapre o el CESFAM. Los profesionales con teléfono aparecen aquí solos.', canEdit() ? html`<button class="btn primary" data-action="contact-new">${ic('plus')} Agregar contacto</button>` : '')}</div>` : ''}
      ${byCat('familia').length ? section(CATS.familia.label, html`<div class="card list">${byCat('familia').map(cRow)}</div>`) : ''}
      ${ficha.length ? section('De la ficha de emergencia', html`<div class="card list">${ficha.map((f) => row({ name: f.name, phone: f.phone, href: '#/ficha', cls: 'c-danger' }))}</div>`) : ''}
      ${prosWith.length || byCat('salud').length ? section('Profesionales y salud', html`<div class="card list">
        ${prosWith.map((p) => row({ name: p.name, sub: [p.specialty, p.institution].filter(Boolean).join(' · '), phone: p.phone, href: `#/profesional/${p.id}`, cls: 'c-appt' }))}
        ${byCat('salud').map(cRow)}</div>`) : ''}
      ${['farmacia', 'servicios', 'otro'].map((k) => (byCat(k).length ? section(CATS[k].label, html`<div class="card list">${byCat(k).map(cRow)}</div>`) : ''))}
      ${section('Emergencias', html`<div class="card list">
        ${byCat('urgencias').map(cRow)}
        ${FIXED.map((f) => row({ name: f.name, sub: f.note, phone: f.phone, cls: 'c-danger' }))}</div>`)}
      ${prosWithout.length && canEdit() ? html`<details class="more-block"><summary>Profesionales sin teléfono anotado (${prosWithout.length})</summary>
        <div class="card list">${prosWithout.map((p) => html`<button class="li li-link" data-action="pro-phone" data-id="${p.id}"><span class="avatar c-appt">${initials(p.name)}</span><span class="li-main"><b>${p.name}</b><small>${p.specialty || ''} · toca para agregar su teléfono</small></span>${ic('plus')}</button>`)}</div></details>` : ''}
    `,
  };
}

registerActions({
  'contact-new': () => editContact(),
  'contact-edit': (el) => editContact(byId('professionals', el.dataset.id)),
  'pro-phone': (el) => editPro(byId('professionals', el.dataset.id)),
});
