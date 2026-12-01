import { html, ic, registerActions, toast, empty, section, confirmSheet, go, phoneLinks } from '../ui.js';
import { state, db, canEdit, proName, pro, byId, memberName } from '../store.js';
import { today, fmt, rel, diffDays } from '../dates.js';
import { formSheet } from '../forms.js';
import { APPT_STATUS, EXAM_STATUS, gcalLink, mapsLink, upcoming } from '../domain.js';
import { timeline } from './home.js';
import { attachmentsBlock, saveFiles, deleteAttachmentsOf } from '../attachments.js';
import { calendarBody } from './calendar.js';
import { editReminder, remRow } from './reminders.js';
import { medsToReview } from '../domain.js';
import { addDays } from '../dates.js';

// Recordatorios ligados a un examen o control (ej. retirar resultados), con su aviso al celular
function linkedReminders(col, id, presets) {
  const list = state.reminders.filter((r) => r.linkCol === col && r.linkId === id).sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (a.date || '').localeCompare(b.date || ''));
  return section('Recordatorios', html`${list.length ? html`<div class="card list">${list.map(remRow)}</div>` : html`<p class="muted small pad">Ej. retirar los resultados, revisarlos en línea o pedir hora. Avisa al celular el día que elijas.</p>`}
    ${canEdit() ? html`<div class="row-wrap">${presets.map((x, i) => html`<button class="chip-btn" data-action="link-rem" data-col="${col}" data-id="${id}" data-i="${i}">${ic('bell')} ${x.btn}</button>`)}</div>` : ''}`);
}
const examPresets = (e) => {
  const base = addDays(e.scheduledDate && e.scheduledDate > today() ? e.scheduledDate : today(), 7);
  return [
    { btn: 'Retirar resultados', type: 'resultados', title: `Retirar resultados: ${e.name}`, date: base, notes: e.place ? `Lugar: ${e.place}` : '' },
    { btn: 'Revisar resultados en línea', type: 'resultados', title: `Revisar resultados en línea: ${e.name}`, date: base },
    { btn: 'Otro', type: 'otro', title: '', date: base },
  ].map((x) => ({ ...x, professionalId: e.orderedById || '', advance: '0' }));
};
const apptPresets = (a) => {
  const base = addDays(a.date > today() ? a.date : today(), 7);
  return [
    { btn: 'Pedir hora próximo control', type: 'tramite', title: `Pedir hora: ${a.specialty || 'control'}`, date: base },
    { btn: 'Resultados / informe', type: 'resultados', title: `Retirar informe: ${a.specialty || 'control'}`, date: base },
    { btn: 'Otro', type: 'otro', title: '', date: base },
  ].map((x) => ({ ...x, professionalId: a.professionalId || '', advance: '1' }));
};

const SPECIALTIES = ['Neurología', 'Fisiatría', 'Medicina general', 'Medicina interna', 'Cardiología', 'Geriatría', 'Nutrición', 'Psiquiatría', 'Psicología', 'Urología', 'Oftalmología', 'Odontología', 'Traumatología', 'Endocrinología', 'Enfermería', 'Dental'];

// ================= CONTROLES =================
const apptFields = [
  { name: 'specialty', label: 'Especialidad', type: 'datalist', options: SPECIALTIES, required: true, placeholder: 'Ej. Neurología' },
  { name: 'professionalId', label: 'Profesional', type: 'pro' },
  { name: 'status', label: 'Estado', type: 'chips', default: 'programado', required: true, options: Object.entries(APPT_STATUS).map(([value, label]) => ({ value, label })) },
  { name: 'dueBy', label: 'Hacer antes de (opcional)', type: 'date', hint: 'Ej. "control en 3 meses": la app te recuerda pedir la hora a tiempo.', showIf: (v) => v.status === 'pendiente' },
  { name: 'date', label: 'Fecha', type: 'date', required: true, half: true, showIf: (v) => v.status !== 'pendiente' },
  { name: 'time', label: 'Hora', type: 'time', half: true, showIf: (v) => v.status !== 'pendiente' },
  { name: 'modality', label: 'Modalidad', type: 'chips', default: 'presencial', options: [{ value: 'presencial', label: 'Presencial' }, { value: 'domicilio', label: 'A domicilio' }, { value: 'tele', label: 'Teleconsulta' }] },
  { name: 'place', label: 'Lugar', placeholder: 'Ej. Hospital del Salvador, box 12', showIf: (v) => v.modality !== 'tele' && v.modality !== 'domicilio' },
  { name: 'reason', label: 'Motivo / qué preguntar', type: 'textarea', rows: 2, placeholder: 'Ej. Control post ACV, preguntar por la presión alta de la tarde' },
  { name: 'companion', label: 'Quién la acompaña', type: 'member', showIf: (v) => v.status !== 'pendiente' },
  { name: 'outcome', label: 'Indicaciones del médico', type: 'textarea', rows: 3, placeholder: 'Cambios de remedios, exámenes pedidos, próximo control…', showIf: (v) => v.status === 'realizado' },
  { name: 'files', label: 'Adjuntar orden o documento', type: 'files' },
];

export function editAppointment(a, preset = {}) {
  formSheet({
    title: a ? 'Editar control' : 'Nuevo control médico', fields: apptFields, values: a || preset,
    async onSave(v) {
      const { files, ...data } = v;
      if (data.status === 'pendiente') { data.date = ''; data.time = ''; } else data.dueBy = '';
      let id = a?.id;
      if (id) await db.update('appointments', id, data); else id = await db.add('appointments', data);
      if (files.length) await saveFiles(files, 'appointment', id);
      toast(data.status === 'pendiente' ? 'Control anotado: por agendar' : a ? 'Control actualizado' : 'Control agendado');
    },
    onDelete: a && (async () => {
      if (!(await confirmSheet({ title: 'Eliminar control', message: 'Si no se hizo, puedes marcarlo como "Cancelado" en vez de borrarlo.', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('appointments', a.id); await deleteAttachmentsOf(a.id);
      return () => go('#/citas/controles');
    }),
  });
}

function apptRow(a) {
  if (a.status === 'pendiente') {
    const urgent = a.dueBy && diffDays(today(), a.dueBy) <= 7;
    return html`<a class="li li-link" href="#/control/${a.id}">
      <span class="li-ic c-appt">${ic('steth')}</span>
      <span class="li-main"><b>${a.specialty || 'Control'}</b><small>${[a.dueBy ? `Antes del ${fmt(a.dueBy)}` : 'Sin fecha límite', proName(a.professionalId)].filter(Boolean).join(' · ')}</small></span>
      <span class="tag ${urgent ? 'danger' : 'warn'}">${urgent ? 'Urgente' : 'Por agendar'}</span>
    </a>`;
  }
  const past = a.date < today();
  return html`<a class="li li-link" href="#/control/${a.id}">
    <span class="date-box c-appt ${a.status}"><b>${a.date.slice(8)}</b><small>${fmt(a.date, { weekday: false }).split(' ')[1]}</small></span>
    <span class="li-main"><b>${a.specialty || 'Control'}</b><small>${[a.time, proName(a.professionalId), a.modality === 'tele' ? 'Teleconsulta' : a.modality === 'domicilio' ? 'A domicilio' : a.place].filter(Boolean).join(' · ')}</small></span>
    ${a.status === 'cancelado' ? html`<span class="tag">Cancelado</span>` : a.status === 'realizado' ? html`<span class="tag ok">Realizado</span>` : past ? html`<span class="tag warn">¿Se hizo?</span>` : html`<span class="tag info">${rel(a.date)}</span>`}
  </a>`;
}

function controlesBody() {
  const list = [...state.appointments].sort((a, b) => ((a.date || '') + (a.time || '')).localeCompare((b.date || '') + (b.time || '')));
  const pend = list.filter((a) => a.status === 'pendiente').sort((a, b) => (a.dueBy || '9999').localeCompare(b.dueBy || '9999'));
  const next = list.filter((a) => a.status === 'programado' && a.date >= today());
  const check = list.filter((a) => a.status === 'programado' && a.date < today());
  const past = list.filter((a) => a.status === 'realizado' || a.status === 'cancelado').reverse();
  if (!list.length) return html`<div class="card">${empty('steth', 'Sin controles registrados', 'Agenda los controles con cada especialidad y la app te los recordará.', canEdit() ? html`<button class="btn primary" data-action="appt-new">${ic('plus')} Nuevo control</button>` : '')}</div>`;
  return html`
    ${pend.length ? section(`Por agendar (${pend.length})`, html`<div class="card list">${pend.map(apptRow)}</div>`) : ''}
    ${check.length ? section('Por confirmar', html`<div class="card list">${check.map(apptRow)}</div>`) : ''}
    ${section('Próximos', next.length ? html`<div class="card list">${next.map(apptRow)}</div>` : html`<p class="muted pad">No hay controles próximos.</p>`)}
    ${past.length ? section('Historial', html`<div class="card list">${past.slice(0, 30).map(apptRow)}</div>`) : ''}`;
}

export function renderAppt({ id }) {
  const a = byId('appointments', id);
  if (!a) return { title: 'Control', back: '#/citas/controles', body: empty('steth', 'No encontrado', '') };
  const p = pro(a.professionalId);
  const where = a.modality === 'tele' ? 'Teleconsulta' : a.modality === 'domicilio' ? 'A domicilio' : a.place;
  return {
    title: a.specialty || 'Control', back: '#/citas/controles',
    actions: canEdit() ? html`<button class="icon-btn" data-action="appt-edit" data-id="${a.id}" aria-label="Editar">${ic('edit')}</button>` : '',
    body: html`
      <div class="hero c-appt"><div class="hero-ic">${ic('steth')}</div>
        <div><h1>${a.specialty || 'Control médico'}</h1>
        <p>${a.status === 'pendiente' ? (a.dueBy ? `Pedir hora antes del ${fmt(a.dueBy, { long: true })}` : 'Falta pedir la hora') : fmt(a.date, { long: true }) + (a.time ? ' · ' + a.time : '')}</p>
        <span class="tag ${a.status === 'realizado' ? 'ok' : a.status === 'cancelado' ? '' : a.status === 'pendiente' ? 'warn' : 'info'}">${APPT_STATUS[a.status] || ''}${a.status === 'programado' ? ' · ' + rel(a.date) : ''}</span></div>
      </div>
      ${a.status === 'pendiente' && canEdit() ? html`<button class="btn primary block" data-action="appt-schedule" data-id="${a.id}">${ic('calendar')} Ya pedí la hora: poner fecha</button>` : ''}
      ${a.status === 'programado' && a.date <= today() && canEdit() ? html`<div class="card callout"><p><b>¿Cómo resultó el control?</b> Anota las indicaciones para no olvidarlas.</p>
        <div class="row-wrap"><button class="btn primary" data-action="appt-done" data-id="${a.id}">${ic('check')} Marcar realizado</button><button class="btn ghost" data-action="appt-cancel" data-id="${a.id}">No se hizo</button></div></div>` : ''}
      <div class="card kv">
        ${p ? html`<div><span>Profesional</span><b><a href="#/profesional/${p.id}">${p.name}</a></b></div>` : ''}
        ${where ? html`<div><span>Lugar</span><b>${where}</b></div>` : ''}
        ${a.companion ? html`<div><span>Acompaña</span><b>${memberName(a.companion)}</b></div>` : ''}
        ${a.reason ? html`<div><span>Motivo</span><b class="pre">${a.reason}</b></div>` : ''}
        ${a.outcome ? html`<div><span>Indicaciones</span><b class="pre">${a.outcome}</b></div>` : ''}
      </div>
      <div class="row-wrap">
        ${p?.phone ? phoneLinks(p.phone) : ''}
        ${a.place && a.modality !== 'tele' ? html`<a class="chip-btn" target="_blank" rel="noopener" href="${mapsLink(a.place)}">${ic('pin')} Cómo llegar</a>` : ''}
        ${a.date ? html`<a class="chip-btn" target="_blank" rel="noopener" href="${gcalLink({ title: `Control ${a.specialty || ''}`, date: a.date, time: a.time, details: [proName(a.professionalId), a.reason].filter(Boolean).join('\n'), location: a.place || '' })}">${ic('calPlus')} A mi Calendar</a>` : ''}
        ${canEdit() && a.status !== 'pendiente' ? html`<button class="chip-btn" data-action="appt-next" data-id="${a.id}">${ic('plus')} Agendar próximo</button>` : ''}
      </div>
      ${(a.status === 'programado' || a.status === 'pendiente') && medsToReview().length ? html`<div class="card callout warn">${ic('pill')}<p><b>Para preguntar en este control:</b> si se siguen dando ${medsToReview().map((m) => m.name).join(', ')} (terminó el tiempo indicado).</p></div>` : ''}
      ${linkedReminders('appointments', a.id, apptPresets(a))}
      ${section('Adjuntos', attachmentsBlock('appointment', a.id))}
    `,
  };
}

// ================= EXÁMENES =================
const examFields = [
  { name: 'name', label: 'Examen', required: true, placeholder: 'Ej. Perfil lipídico, TAC de cerebro' },
  { name: 'category', label: 'Tipo', type: 'chips', options: [{ value: 'sangre', label: 'Sangre / orina' }, { value: 'imagen', label: 'Imagen' }, { value: 'cardio', label: 'Cardiológico' }, { value: 'otro', label: 'Otro' }] },
  { name: 'orderedById', label: 'Lo pidió', type: 'pro' },
  { name: 'orderDate', label: 'Fecha de la orden', type: 'date', half: true, default: () => today() },
  { name: 'dueBy', label: 'Hacer antes de', type: 'date', half: true, hint: 'Ej. antes del próximo control' },
  { name: 'status', label: 'Estado', type: 'chips', required: true, default: 'pendiente', options: Object.entries(EXAM_STATUS).map(([value, label]) => ({ value, label })) },
  { name: 'scheduledDate', label: 'Fecha del examen', type: 'date', half: true, showIf: (v) => v.status !== 'pendiente' },
  { name: 'scheduledTime', label: 'Hora', type: 'time', half: true, showIf: (v) => v.status !== 'pendiente' },
  { name: 'place', label: 'Lugar', placeholder: 'Ej. Laboratorio CESFAM, Clínica…', showIf: (v) => v.status !== 'pendiente' },
  { name: 'preparation', label: 'Preparación', type: 'textarea', rows: 2, placeholder: 'Ej. Ayuno de 8 horas, llevar orden y carnet' },
  { name: 'results', label: 'Resultado / comentarios', type: 'textarea', rows: 3, showIf: (v) => v.status === 'realizado' || v.status === 'resultado' },
  { name: 'files', label: 'Foto de la orden o del resultado', type: 'files' },
];

export function editExam(e) {
  formSheet({
    title: e ? 'Editar examen' : 'Nuevo examen', fields: examFields, values: e || {},
    async onSave(v) {
      const { files, ...data } = v;
      if (data.status === 'pendiente') { data.scheduledDate = ''; data.scheduledTime = ''; }
      let id = e?.id;
      if (id) await db.update('exams', id, data); else id = await db.add('exams', data);
      if (files.length) await saveFiles(files, 'exam', id);
      toast(e ? 'Examen actualizado' : 'Examen agregado');
    },
    onDelete: e && (async () => {
      if (!(await confirmSheet({ title: 'Eliminar examen', message: 'Se borrarán también sus adjuntos.', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('exams', e.id); await deleteAttachmentsOf(e.id);
      return () => go('#/citas/examenes');
    }),
  });
}

const EXAM_TAG = { pendiente: 'warn', agendado: 'info', realizado: '', resultado: 'ok' };
function examRow(e) {
  const sub = e.status === 'pendiente'
    ? [e.dueBy ? `Antes del ${fmt(e.dueBy)}` : 'Sin fecha límite', proName(e.orderedById)].filter(Boolean).join(' · ')
    : [e.scheduledDate ? fmt(e.scheduledDate) + (e.scheduledTime ? ' ' + e.scheduledTime : '') : '', e.place].filter(Boolean).join(' · ');
  const urgent = e.status === 'pendiente' && e.dueBy && diffDays(today(), e.dueBy) <= 7;
  return html`<a class="li li-link" href="#/examen/${e.id}">
    <span class="li-ic c-exam">${ic('flask')}</span>
    <span class="li-main"><b>${e.name}</b><small>${sub}</small></span>
    <span class="tag ${urgent ? 'danger' : EXAM_TAG[e.status]}">${urgent ? 'Urgente' : e.status === 'agendado' && e.scheduledDate ? rel(e.scheduledDate) : EXAM_STATUS[e.status]}</span>
  </a>`;
}

function examenesBody() {
  const L = state.exams;
  if (!L.length) return html`<div class="card">${empty('flask', 'Sin exámenes', 'Anota los exámenes que piden los médicos: la app te avisa cuando hay que agendarlos y te recuerda la preparación.', canEdit() ? html`<button class="btn primary" data-action="exam-new">${ic('plus')} Nuevo examen</button>` : '')}</div>`;
  const by = (s) => L.filter((e) => e.status === s);
  const pend = by('pendiente').sort((a, b) => (a.dueBy || '9999').localeCompare(b.dueBy || '9999'));
  const sched = by('agendado').sort((a, b) => (a.scheduledDate || '').localeCompare(b.scheduledDate || ''));
  const done = [...by('realizado'), ...by('resultado')].sort((a, b) => (b.scheduledDate || b.orderDate || '').localeCompare(a.scheduledDate || a.orderDate || ''));
  return html`
    ${section(`Por agendar (${pend.length})`, pend.length ? html`<div class="card list">${pend.map(examRow)}</div>` : html`<p class="muted pad">Nada pendiente 🎉</p>`)}
    ${sched.length ? section('Agendados', html`<div class="card list">${sched.map(examRow)}</div>`) : ''}
    ${done.length ? section('Realizados', html`<div class="card list">${done.slice(0, 40).map(examRow)}</div>`) : ''}`;
}

export function renderExam({ id }) {
  const e = byId('exams', id);
  if (!e) return { title: 'Examen', back: '#/citas/examenes', body: empty('flask', 'No encontrado', '') };
  return {
    title: e.name, back: '#/citas/examenes',
    actions: canEdit() ? html`<button class="icon-btn" data-action="exam-edit" data-id="${e.id}" aria-label="Editar">${ic('edit')}</button>` : '',
    body: html`
      <div class="hero c-exam"><div class="hero-ic">${ic('flask')}</div>
        <div><h1>${e.name}</h1>
        <p>${e.status === 'pendiente' ? (e.dueBy ? `Hacer antes del ${fmt(e.dueBy, { long: true })}` : 'Falta agendar') : e.scheduledDate ? fmt(e.scheduledDate, { long: true }) + (e.scheduledTime ? ' · ' + e.scheduledTime : '') : ''}</p>
        <span class="tag ${EXAM_TAG[e.status]}">${EXAM_STATUS[e.status]}</span></div>
      </div>
      ${canEdit() && e.status === 'pendiente' ? html`<button class="btn primary block" data-action="exam-schedule" data-id="${e.id}">${ic('calendar')} Ya lo agendé: poner fecha</button>` : ''}
      ${canEdit() && e.status === 'agendado' && e.scheduledDate && e.scheduledDate <= today() ? html`<button class="btn primary block" data-action="exam-done" data-id="${e.id}">${ic('check')} Marcar realizado</button>` : ''}
      ${e.preparation ? html`<div class="card callout warn"><b>${ic('alert')} Preparación</b><p class="pre">${e.preparation}</p></div>` : ''}
      <div class="card kv">
        ${e.orderedById ? html`<div><span>Lo pidió</span><b><a href="#/profesional/${e.orderedById}">${proName(e.orderedById)}</a></b></div>` : ''}
        ${e.orderDate ? html`<div><span>Orden</span><b>${fmt(e.orderDate)}</b></div>` : ''}
        ${e.place ? html`<div><span>Lugar</span><b>${e.place}</b></div>` : ''}
        ${e.results ? html`<div><span>Resultado</span><b class="pre">${e.results}</b></div>` : ''}
      </div>
      <div class="row-wrap">
        ${e.place ? html`<a class="chip-btn" target="_blank" rel="noopener" href="${mapsLink(e.place)}">${ic('pin')} Cómo llegar</a>` : ''}
        ${e.scheduledDate ? html`<a class="chip-btn" target="_blank" rel="noopener" href="${gcalLink({ title: `Examen: ${e.name}`, date: e.scheduledDate, time: e.scheduledTime, details: e.preparation || '', location: e.place || '' })}">${ic('calPlus')} A mi Calendar</a>` : ''}
      </div>
      ${linkedReminders('exams', e.id, examPresets(e))}
      ${section('Orden y resultados', attachmentsBlock('exam', e.id))}
    `,
  };
}

// ================= Agenda (todo junto, 30 días) =================
function agendaBody() {
  const items = upcoming(today(), 30);
  return html`<div class="cal-bar"><p class="lead grow">Controles, exámenes, terapias, retiros y recordatorios de los próximos 30 días.</p><a class="chip-btn" href="#/citas">${ic('calendar')} Mes</a></div>${timeline(items)}`;
}

// ================= Pestaña "Citas" =================
export function render({ tab = 'agenda' } = {}) {
  const isExam = tab === 'examenes';
  const isAgenda = tab === 'agenda' || tab === 'lista';
  const pendCount = state.exams.filter((e) => e.status === 'pendiente').length;
  const apptPend = state.appointments.filter((a) => a.status === 'pendiente').length;
  return {
    title: 'Citas', root: true, wide: tab === 'agenda',
    fab: canEdit() ? { action: isExam ? 'exam-new' : 'appt-new', label: isExam ? 'Examen' : 'Control' } : null,
    body: html`
      <div class="segmented" role="tablist">
        <a role="tab" href="#/citas" class="${isAgenda ? 'on' : ''}">${ic('calendar')} Calendario</a>
        <a role="tab" href="#/citas/controles" class="${tab === 'controles' ? 'on' : ''}">${ic('steth')} Controles ${apptPend ? html`<span class="count">${apptPend}</span>` : ''}</a>
        <a role="tab" href="#/citas/examenes" class="${isExam ? 'on' : ''}">${ic('flask')} Exámenes ${pendCount ? html`<span class="count">${pendCount}</span>` : ''}</a>
      </div>
      ${tab === 'agenda' ? calendarBody() : isAgenda ? agendaBody() : isExam ? examenesBody() : controlesBody()}`,
  };
}

registerActions({
  'appt-new': () => editAppointment(),
  'appt-edit': (el) => editAppointment(byId('appointments', el.dataset.id)),
  'appt-schedule': (el) => editAppointment({ ...byId('appointments', el.dataset.id), status: 'programado' }),
  'appt-done': (el) => editAppointment({ ...byId('appointments', el.dataset.id), status: 'realizado' }),
  async 'appt-cancel'(el) { await db.update('appointments', el.dataset.id, { status: 'cancelado' }); toast('Marcado como cancelado'); },
  'appt-next'(el) {
    const a = byId('appointments', el.dataset.id);
    editAppointment(null, { specialty: a.specialty, professionalId: a.professionalId, place: a.place, modality: a.modality, status: 'pendiente' });
  },
  'link-rem'(el) {
    const { col, id, i } = el.dataset;
    const doc = byId(col, id);
    const { btn, ...preset } = (col === 'exams' ? examPresets(doc) : apptPresets(doc))[Number(i)];
    editReminder(null, { ...preset, linkCol: col, linkId: id });
  },
  'exam-new': () => editExam(),
  'exam-edit': (el) => editExam(byId('exams', el.dataset.id)),
  'exam-schedule': (el) => editExam({ ...byId('exams', el.dataset.id), status: 'agendado' }),
  'exam-done': (el) => editExam({ ...byId('exams', el.dataset.id), status: 'realizado' }),
});
