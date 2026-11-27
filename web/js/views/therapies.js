import { html, ic, registerActions, toast, empty, section, confirmSheet, go, phoneLinks, money, openSheet } from '../ui.js';
import { state, db, canEdit, proName, pro, byId } from '../store.js';
import { today, fmt, monthKey, monthLabel, DAYS_SHORT, nowTime, toMin } from '../dates.js';
import { formSheet } from '../forms.js';
import { sessionsOf, therapyOn, SESSION_STATUS, therapyTitle } from '../domain.js';

const TYPES = ['Kinesiología', 'Fonoaudiología', 'Terapia ocupacional', 'Psicología', 'Enfermería', 'Masoterapia', 'Cuidadora'];

const fields = [
  { name: 'type', label: 'Tipo de terapia', type: 'datalist', options: TYPES, required: true, placeholder: 'Ej. Kinesiología' },
  { name: 'professionalId', label: 'Profesional', type: 'pro', hint: 'Elige o agrega a la profesional que viene a la casa.' },
  { name: 'slots', label: 'Días y horario', type: 'slots', hint: 'Para recordatorios y para el calendario compartido.' },
  { name: 'modality', label: 'Dónde', type: 'chips', default: 'casa', options: [{ value: 'casa', label: 'En casa' }, { value: 'centro', label: 'En un centro' }] },
  { name: 'place', label: 'Dirección del centro', showIf: (v) => v.modality === 'centro' },
  { name: 'fee', label: 'Valor por sesión (opcional)', type: 'number', min: 0, inputmode: 'numeric', placeholder: 'Ej. 25000', hint: 'Si es particular, la app suma lo que se debe cada mes.' },
  { name: 'startDate', label: 'Desde', type: 'date', half: true, default: () => today() },
  { name: 'endDate', label: 'Hasta', type: 'date', half: true },
  { name: 'goals', label: 'Objetivos / indicaciones', type: 'textarea', rows: 2, placeholder: 'Ej. Marcha con bastón, fortalecer brazo derecho' },
  { name: 'active', label: 'Activa', type: 'toggle', text: 'La terapia está en curso', default: true },
];

export function editTherapy(t) {
  formSheet({
    title: t ? 'Editar terapia' : 'Nueva terapia', fields, values: t || {},
    async onSave(v) {
      if (t) await db.update('therapies', t.id, v); else await db.add('therapies', v);
      toast(t ? 'Terapia actualizada' : 'Terapia agregada');
    },
    onDelete: t && (async () => {
      if (!(await confirmSheet({ title: 'Eliminar terapia', message: 'Se eliminará la terapia (las visitas registradas se conservan). Si terminó, mejor desmarca "Activa".', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('therapies', t.id);
      return () => go('#/terapias');
    }),
  });
}

const sessionFields = (t) => [
  ...(t ? [] : [{ name: 'therapyId', label: 'Terapia', type: 'select', required: true, options: state.therapies.filter((x) => x.active !== false).map((x) => ({ value: x.id, label: therapyTitle(x) })) }]),
  { name: 'date', label: 'Día', type: 'date', required: true, default: () => today() },
  { name: 'start', label: 'Llegó', type: 'time', half: true },
  { name: 'end', label: 'Se fue', type: 'time', half: true },
  { name: 'status', label: 'Estado', type: 'chips', required: true, default: 'realizada', options: Object.entries(SESSION_STATUS).map(([value, label]) => ({ value, label })) },
  { name: 'notes', label: '¿Qué trabajaron?', type: 'textarea', rows: 3, placeholder: 'Ej. Ejercicios de marcha, tarea: caminar 10 min dos veces al día' },
  ...(!t || t.fee ? [{ name: 'paid', label: 'Pagado', type: 'toggle', text: 'Esta sesión ya está pagada', showIf: (v) => v.status === 'realizada' && (t ? true : !!byId('therapies', v.therapyId)?.fee) }] : []),
];

export function newSession(therapyId, s) {
  const t = therapyId ? byId('therapies', therapyId) : null;
  const slot = t && therapyOn(t, today())[0];
  const defaults = s || { therapyId, date: today(), start: slot?.start || '', end: slot?.end || (slot ? '' : nowTime()), status: 'realizada' };
  formSheet({
    title: s ? 'Editar visita' : `Registrar visita${t ? ' · ' + (t.type || '') : ''}`,
    fields: sessionFields(t), values: defaults,
    async onSave(v) {
      const tid = therapyId || v.therapyId;
      const th = byId('therapies', tid);
      const data = { ...v, therapyId: tid, professionalId: th?.professionalId || '', fee: th?.fee || null };
      if (s) await db.update('sessions', s.id, data); else await db.add('sessions', data);
      toast(s ? 'Visita actualizada' : 'Visita registrada');
    },
    onDelete: s && (async () => {
      if (!(await confirmSheet({ title: 'Eliminar visita', message: '¿Seguro?', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('sessions', s.id); return true;
    }),
  });
}

const schedText = (t) => {
  const g = {};
  for (const s of t.slots || []) (g[`${s.start}${s.end ? '–' + s.end : ''}`] ||= []).push(Number(s.day));
  return Object.entries(g).map(([h, days]) => `${days.sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAYS_SHORT[d]).join(' · ')} ${h}`).join('  |  ') || 'Sin horario fijo';
};

function monthSummary(t, key = monthKey(today())) {
  const ss = sessionsOf(t.id).filter((s) => monthKey(s.date) === key && s.status === 'realizada');
  const owed = ss.filter((s) => !s.paid).length;
  return { count: ss.length, total: ss.length * (t.fee || 0), owed: owed * (t.fee || 0), owedCount: owed };
}

function therapyCard(t) {
  const p = pro(t.professionalId);
  const last = sessionsOf(t.id).find((s) => s.status === 'realizada');
  const ms = monthSummary(t);
  const todaySlot = therapyOn(t, today())[0];
  return html`<a class="card ther-card ${t.active === false ? 'inactive' : ''}" href="#/terapia/${t.id}">
    <div class="row-between">
      <div class="row"><span class="avatar c-ther">${ic('therapy')}</span>
      <div><h3>${t.type || 'Terapia'}</h3><p class="muted small">${p ? p.name : 'Sin profesional'}${t.modality === 'centro' ? ' · en centro' : ' · en casa'}</p></div></div>
      ${ic('chev', 'chev')}
    </div>
    <p class="sched">${ic('clock')} ${schedText(t)}</p>
    <div class="row-wrap">
      ${todaySlot ? html`<span class="tag info">Hoy ${todaySlot.start}</span>` : ''}
      <span class="tag">${ms.count} sesiones este mes</span>
      ${t.fee && ms.owed ? html`<span class="tag warn">Por pagar ${money(ms.owed)}</span>` : ''}
      ${last ? html`<span class="tag">Última: ${fmt(last.date)}</span>` : ''}
    </div>
  </a>`;
}

export function render() {
  const all = state.therapies;
  const active = all.filter((t) => t.active !== false);
  const inactive = all.filter((t) => t.active === false);
  return {
    title: 'Terapias', root: true,
    fab: canEdit() ? { action: 'ther-new', label: 'Terapia' } : null,
    body: html`
      ${!all.length ? html`<div class="card">${empty('therapy', 'Sin terapias', 'Agrega las terapias en casa (kine, fono, terapia ocupacional…) con la profesional y sus horarios. Después registras cada visita con un toque.', canEdit() ? html`<button class="btn primary" data-action="ther-new">${ic('plus')} Agregar terapia</button>` : '')}</div>` : ''}
      ${active.length && canEdit() ? html`<button class="btn primary block" data-action="session-new">${ic('check')} Registrar visita de hoy</button>` : ''}
      ${active.length ? html`<div class="stack">${active.map(therapyCard)}</div>` : ''}
      ${inactive.length ? html`<details class="more-block"><summary>Terminadas (${inactive.length})</summary><div class="stack">${inactive.map(therapyCard)}</div></details>` : ''}
    `,
  };
}

export function renderDetail({ id }) {
  const t = byId('therapies', id);
  if (!t) return { title: 'Terapia', back: '#/terapias', body: empty('therapy', 'No encontrada', '') };
  const p = pro(t.professionalId);
  const ss = sessionsOf(t.id);
  const months = {};
  for (const s of ss) (months[monthKey(s.date)] ||= []).push(s);
  return {
    title: t.type || 'Terapia', back: '#/terapias',
    actions: canEdit() ? html`<button class="icon-btn" data-action="ther-edit" data-id="${t.id}" aria-label="Editar">${ic('edit')}</button>` : '',
    body: html`
      <div class="hero c-ther"><div class="hero-ic">${ic('therapy')}</div>
        <div><h1>${t.type || 'Terapia'}</h1><p>${p ? p.name : 'Sin profesional asignada'}</p>
        <p class="small">${schedText(t)}</p></div>
      </div>
      <div class="row-wrap">
        ${canEdit() ? html`<button class="btn primary" data-action="session-new" data-id="${t.id}">${ic('check')} Registrar visita</button>` : ''}
        ${p?.phone ? phoneLinks(p.phone) : ''}
        ${p ? html`<a class="chip-btn" href="#/profesional/${p.id}">${ic('user')} Ficha</a>` : ''}
      </div>
      ${t.goals ? html`<div class="card callout"><b>Objetivos</b><p class="pre">${t.goals}</p></div>` : ''}
      ${!ss.length ? section('Visitas', html`<p class="muted pad">Todavía no hay visitas registradas.</p>`) : ''}
      ${Object.entries(months).map(([k, list]) => {
        const done = list.filter((s) => s.status === 'realizada');
        const unpaid = done.filter((s) => !s.paid);
        return section(monthLabel(k), html`
          <div class="card">
            <div class="month-sum">
              <div><b>${done.length}</b><small>realizadas</small></div>
              <div><b>${list.length - done.length}</b><small>canceladas</small></div>
              ${t.fee ? html`<div><b>${money(done.length * t.fee)}</b><small>total</small></div>
              <div class="${unpaid.length ? 'warn' : 'ok'}"><b>${money(unpaid.length * t.fee)}</b><small>por pagar</small></div>` : ''}
            </div>
            ${t.fee && unpaid.length && canEdit() ? html`<button class="btn soft sm" data-action="ther-payall" data-id="${t.id}" data-month="${k}">${ic('wallet')} Marcar ${unpaid.length} como pagadas</button>` : ''}
            <div class="list">${list.map((s) => html`<button class="li li-link" data-action="session-edit" data-id="${s.id}" ${!canEdit() ? 'disabled' : ''}>
              <span class="date-box c-ther ${s.status}"><b>${s.date.slice(8)}</b><small>${DAYS_SHORT[new Date(s.date + 'T12:00').getDay()]}</small></span>
              <span class="li-main"><b>${s.start ? `${s.start}${s.end ? '–' + s.end : ''}` : SESSION_STATUS[s.status]}</b><small>${s.notes || (s.createdBy?.name ? 'Registró ' + s.createdBy.name : '')}</small></span>
              ${s.status !== 'realizada' ? html`<span class="tag">${SESSION_STATUS[s.status]}</span>` : t.fee ? html`<span class="tag ${s.paid ? 'ok' : 'warn'}">${s.paid ? 'Pagada' : 'Por pagar'}</span>` : ''}
            </button>`)}</div>
          </div>`);
      })}
    `,
  };
}

registerActions({
  'ther-new': () => editTherapy(),
  'ther-edit': (el) => editTherapy(byId('therapies', el.dataset.id)),
  'session-new': (el) => {
    if (el.dataset.id) return newSession(el.dataset.id);
    const active = state.therapies.filter((t) => t.active !== false);
    // Si hoy toca una terapia, se elige esa directamente
    const todayOnes = active.filter((t) => therapyOn(t, today()).length);
    if (active.length === 1) return newSession(active[0].id);
    if (todayOnes.length === 1) return newSession(todayOnes[0].id);
    newSession(null);
  },
  'session-edit': (el) => { const s = byId('sessions', el.dataset.id); newSession(s.therapyId, s); },
  async 'ther-payall'(el) {
    const t = byId('therapies', el.dataset.id);
    const list = sessionsOf(t.id).filter((s) => monthKey(s.date) === el.dataset.month && s.status === 'realizada' && !s.paid);
    if (!(await confirmSheet({ title: 'Registrar pago', message: `${list.length} sesiones de ${monthLabel(el.dataset.month)} por ${money(list.length * t.fee)}.`, ok: 'Marcar pagadas' }))) return;
    for (const s of list) await db.update('sessions', s.id, { paid: true, paidAt: today() });
    toast('Pago registrado');
  },
});
