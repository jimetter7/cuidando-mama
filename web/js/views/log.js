import { html, ic, registerActions, toast, empty, section, confirmSheet } from '../ui.js';
import { state, db, canEdit, byId, firstName } from '../store.js';
import { today, nowTime, dayLabel, addDays } from '../dates.js';
import { formSheet } from '../forms.js';
import { lineChart } from '../charts.js';

export const LOG_TYPES = {
  presion: { label: 'Presión', unit: 'mmHg', emoji: '🩺' },
  glucosa: { label: 'Glucosa', unit: 'mg/dL', emoji: '🩸' },
  peso: { label: 'Peso', unit: 'kg', emoji: '⚖️' },
  temperatura: { label: 'Temperatura', unit: '°C', emoji: '🌡️' },
  saturacion: { label: 'Saturación', unit: '%', emoji: '🫁' },
  animo: { label: 'Ánimo', unit: '', emoji: '🙂' },
  caida: { label: 'Caída / incidente', unit: '', emoji: '⚠️' },
  avance: { label: 'Avance', unit: '', emoji: '🌱' },
  nota: { label: 'Nota', unit: '', emoji: '📝' },
};
const MOODS = ['😣', '🙁', '😐', '🙂', '😄'];
const MOOD_TXT = ['Muy mal', 'Mal', 'Regular', 'Bien', 'Muy bien'];

const fields = [
  { name: 'type', label: 'Qué registrar', type: 'chips', required: true, default: 'presion', options: Object.entries(LOG_TYPES).map(([value, t]) => ({ value, label: `${t.emoji} ${t.label}` })) },
  { name: 'date', label: 'Fecha', type: 'date', required: true, half: true, default: () => today() },
  { name: 'time', label: 'Hora', type: 'time', half: true, default: () => nowTime() },
  { name: 'sys', label: 'Sistólica (alta)', type: 'number', inputmode: 'numeric', half: true, placeholder: '120', showIf: (v) => v.type === 'presion' },
  { name: 'dia', label: 'Diastólica (baja)', type: 'number', inputmode: 'numeric', half: true, placeholder: '80', showIf: (v) => v.type === 'presion' },
  { name: 'pulse', label: 'Pulso', type: 'number', inputmode: 'numeric', placeholder: 'lpm', showIf: (v) => v.type === 'presion' },
  { name: 'value', label: 'Valor', type: 'number', step: 'any', inputmode: 'decimal', showIf: (v) => ['glucosa', 'peso', 'temperatura', 'saturacion'].includes(v.type) },
  { name: 'mood', label: '¿Cómo está?', type: 'chips', options: MOODS.map((m, i) => ({ value: String(i + 1), label: `${m} ${MOOD_TXT[i]}` })), showIf: (v) => v.type === 'animo' },
  { name: 'notes', label: 'Comentario', type: 'textarea', rows: 3, placeholder: 'Ej. Durmió bien. Logró caminar hasta la esquina con andador.' },
];

export function quickLog(type, entry, preset = {}) {
  formSheet({
    title: entry ? 'Editar registro' : 'Nuevo registro', fields, values: entry || { type, ...preset },
    async onSave(v) {
      const data = { ...v, byName: state.user?.name || '' };
      if (entry) await db.update('logs', entry.id, data); else await db.add('logs', data);
      toast('Registro guardado');
    },
    onDelete: entry && (async () => {
      if (!(await confirmSheet({ title: 'Eliminar registro', message: '¿Seguro?', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('logs', entry.id); return true;
    }),
  });
}

const bpLevel = (s, d) => (s >= 160 || d >= 100 ? 'danger' : s >= 140 || d >= 90 ? 'warn' : s < 90 ? 'warn' : 'ok');
export function valueText(l) {
  const t = LOG_TYPES[l.type] || LOG_TYPES.nota;
  if (l.type === 'presion' && l.sys) return html`<span class="tag ${bpLevel(l.sys, l.dia)}">${l.sys}/${l.dia}</span>${l.pulse ? html` <span class="muted small">♥ ${l.pulse}</span>` : ''}`;
  if (l.value != null && l.value !== '') return html`<span class="tag">${l.value} ${t.unit}</span>`;
  if (l.type === 'animo' && l.mood) return html`<span class="tag">${MOODS[l.mood - 1]} ${MOOD_TXT[l.mood - 1]}</span>`;
  return '';
}

export function render({ tab = 'todo' } = {}) {
  const tabs = [['todo', 'Todo'], ['presion', 'Presión'], ['glucosa', 'Glucosa'], ['peso', 'Peso'], ['animo', 'Ánimo'], ['notas', 'Notas']];
  let list = [...state.logs].sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  if (tab === 'notas') list = list.filter((l) => ['nota', 'avance', 'caida'].includes(l.type));
  else if (tab !== 'todo') list = list.filter((l) => l.type === tab);
  const from = addDays(today(), -30);
  const recent = (type) => list.filter((l) => l.type === type && l.date >= from).reverse();
  let chart = '';
  if (tab === 'presion') {
    const r = recent('presion').filter((l) => l.sys);
    chart = lineChart([
      { label: 'Sistólica', cls: 's1', points: r.map((l) => ({ x: l.date, t: l.time, y: l.sys })) },
      { label: 'Diastólica', cls: 's2', points: r.map((l) => ({ x: l.date, t: l.time, y: l.dia })) },
    ], { bands: [{ from: 60, to: 80, cls: 'ok' }, { from: 90, to: 130, cls: 'ok' }], unit: 'mmHg · 30 días' });
  } else if (['glucosa', 'peso', 'animo'].includes(tab)) {
    const r = recent(tab).filter((l) => (tab === 'animo' ? l.mood : l.value != null));
    chart = lineChart([{ label: LOG_TYPES[tab].label, cls: 's1', points: r.map((l) => ({ x: l.date, t: l.time, y: Number(tab === 'animo' ? l.mood : l.value) })) }], { unit: `${LOG_TYPES[tab].unit} · 30 días` });
  }
  let last = '';
  return {
    title: 'Bitácora', back: '#/mas',
    fab: canEdit() ? { action: 'log-new', label: 'Registro', data: tab } : null,
    body: html`
      <p class="lead">Presión, glucosa, ánimo, avances y todo lo que conviene mostrar en el próximo control.</p>
      <div class="pills">${tabs.map(([k, l]) => html`<a class="pill ${k === tab ? 'on' : ''}" href="#/bitacora/${k}">${l}</a>`)}</div>
      ${chart ? html`<div class="card">${chart}</div>` : ''}
      ${!list.length ? html`<div class="card">${empty('book', 'Sin registros', 'Anota aquí la presión, el ánimo o los avances de cada día.', canEdit() ? html`<button class="btn primary" data-action="log-new" data-tab="${tab}">${ic('plus')} Nuevo registro</button>` : '')}</div>` : html`
      <div class="card list">${list.slice(0, 120).map((l) => {
        const head = l.date !== last ? html`<div class="list-day">${dayLabel(l.date)}</div>` : '';
        last = l.date;
        const t = LOG_TYPES[l.type] || LOG_TYPES.nota;
        return html`${head}<button class="li li-link" data-action="log-edit" data-id="${l.id}" ${!canEdit() ? 'disabled' : ''}>
          <span class="li-ic c-log emoji">${t.emoji}</span>
          <span class="li-main"><b>${t.label} ${valueText(l)}</b>${l.notes ? html`<small class="pre">${l.notes}</small>` : ''}<small class="muted">${l.time || ''} ${l.byName ? '· ' + firstName(l.byName) : ''}</small></span>
        </button>`;
      })}</div>`}
    `,
  };
}

registerActions({
  'log-new': (el) => { const t = el.dataset.data || el.dataset.tab; quickLog(t && LOG_TYPES[t] ? t : t === 'notas' ? 'nota' : 'presion'); },
  'log-edit': (el) => { const l = byId('logs', el.dataset.id); quickLog(l.type, l); },
});
