import { html, ic, registerActions, toast, empty } from '../ui.js';
import { state, db, canEdit, patientName, patientPhoto, proName } from '../store.js';
import { patientAvatar } from './home.js';
import { fmt, age } from '../dates.js';
import { formSheet } from '../forms.js';
import { activeMeds } from '../domain.js';

const fields = [
  { name: 'fullName', label: 'Nombre completo', placeholder: 'Nombre y apellidos' },
  { name: 'rut', label: 'RUT / documento', half: true },
  { name: 'birthDate', label: 'Fecha de nacimiento', type: 'date', half: true },
  { name: 'bloodType', label: 'Grupo sanguíneo', type: 'select', half: true, options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'No sé'].map((v) => ({ value: v, label: v })) },
  { name: 'insurance', label: 'Previsión', half: true, type: 'datalist', options: ['Fonasa A', 'Fonasa B', 'Fonasa C', 'Fonasa D', 'Isapre'], placeholder: 'Ej. Fonasa B' },
  { name: 'stroke', label: 'ACV', placeholder: 'Ej. ACV isquémico, 14 de agosto de 2026, hemisferio izquierdo' },
  { name: 'diagnoses', label: 'Diagnósticos / enfermedades', type: 'textarea', rows: 3, placeholder: 'Uno por línea. Ej. Hipertensión\nDiabetes tipo 2' },
  { name: 'allergies', label: 'Alergias', type: 'textarea', rows: 2, placeholder: 'Ej. Penicilina. Si no tiene, escribe "Ninguna conocida".' },
  { name: 'condition', label: 'Estado actual / cuidados', type: 'textarea', rows: 3, placeholder: 'Ej. Hemiparesia derecha, afasia leve. Se moviliza en silla de ruedas. Dieta blanda.' },
  { name: 'hospital', label: 'Centro de salud de preferencia', placeholder: 'Ej. Hospital del Salvador / CESFAM …' },
  { name: 'contacts', label: 'Contactos de emergencia', type: 'textarea', rows: 3, placeholder: 'Uno por línea. Ej. Juli (hija) +56 9 1234 5678' },
  { name: 'notes', label: 'Otras notas', type: 'textarea', rows: 2 },
];

const lines = (s) => (s || '').split('\n').map((x) => x.trim()).filter(Boolean);

export function render() {
  const e = state.emergency || {};
  const meds = activeMeds();
  const has = Object.keys(e).some((k) => fields.find((f) => f.name === k) && e[k]);
  const a = age(e.birthDate);
  return {
    title: 'Ficha de emergencia', back: '#/mas',
    actions: html`${canEdit() ? html`<button class="icon-btn" data-action="emg-edit" aria-label="Editar">${ic('edit')}</button>` : ''}<button class="icon-btn" data-action="emg-print" aria-label="Imprimir">${ic('printer')}</button>`,
    body: html`
      ${!has ? html`<div class="card">${empty('idcard', 'Completa la ficha', 'Con esto a mano, en urgencias o con un médico nuevo tienes todo lo importante en una sola pantalla. También se puede imprimir.', canEdit() ? html`<button class="btn primary" data-action="emg-edit">${ic('edit')} Completar ficha</button>` : '')}</div>` : ''}
      <article class="emg printable">
        <header class="emg-head">
          ${patientPhoto() ? patientAvatar(60, { cls: 'emg-photo' }) : html`<div class="emg-badge">${ic('heart')}</div>`}
          <div><h1>${e.fullName || patientName()}</h1>
          <p>${[e.rut, a != null ? `${a} años` : '', e.birthDate ? `nac. ${fmt(e.birthDate, { weekday: false, year: true })}` : ''].filter(Boolean).join(' · ')}</p></div>
          ${e.bloodType ? html`<div class="blood"><small>Sangre</small><b>${e.bloodType}</b></div>` : ''}
        </header>
        ${e.allergies ? html`<div class="emg-alert">${ic('alert')}<div><small>ALERGIAS</small><b>${e.allergies}</b></div></div>` : ''}
        <div class="emg-grid">
          ${e.stroke ? html`<div class="emg-box wide"><small>ACV</small><b>${e.stroke}</b></div>` : ''}
          ${lines(e.diagnoses).length ? html`<div class="emg-box"><small>Diagnósticos</small><ul>${lines(e.diagnoses).map((d) => html`<li>${d}</li>`)}</ul></div>` : ''}
          ${e.condition ? html`<div class="emg-box"><small>Estado actual</small><b class="pre">${e.condition}</b></div>` : ''}
          ${e.insurance ? html`<div class="emg-box"><small>Previsión</small><b>${e.insurance}</b></div>` : ''}
          ${e.hospital ? html`<div class="emg-box"><small>Centro de salud</small><b>${e.hospital}</b></div>` : ''}
        </div>
        <div class="emg-box wide">
          <small>Medicamentos actuales (${meds.length})</small>
          ${meds.length ? html`<table class="emg-meds"><tbody>${meds.map((m) => html`<tr><td><b>${m.name}</b> ${m.dose || ''}</td><td>${(m.times || []).join(' · ') || 'SOS'}</td></tr>`)}</tbody></table>` : html`<p class="muted">Sin medicamentos registrados.</p>`}
        </div>
        ${lines(e.contacts).length ? html`<div class="emg-box wide"><small>Contactos de emergencia</small>
          <ul class="contacts">${lines(e.contacts).map((c) => { const ph = (c.match(/\+?\d[\d\s-]{7,}/) || [''])[0]; return html`<li>${ph ? html`<a href="tel:${ph.replace(/[\s-]/g, '')}">${ic('phone')} ${c}</a>` : c}</li>`; })}</ul></div>` : ''}
        ${e.notes ? html`<div class="emg-box wide"><small>Notas</small><b class="pre">${e.notes}</b></div>` : ''}
        <p class="muted small center">Actualizado desde la app de cuidados · ${fmt(new Date().toISOString().slice(0, 10), { long: true })}</p>
      </article>
    `,
  };
}

registerActions({
  'emg-edit': () => formSheet({
    title: 'Ficha de emergencia', fields, values: state.emergency || {},
    async onSave(v) { await db.set('emergency', 'info', v, { merge: true }); toast('Ficha guardada'); },
  }),
  'emg-print': () => window.print(),
});
