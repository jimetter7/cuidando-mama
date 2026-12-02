import { html, ic, registerActions, toast, empty, section, confirmSheet, go, phoneLinks, money, openSheet, initials } from '../ui.js';
import { state, db, canEdit, proName, pro, byId, patientName } from '../store.js';
import { today, fmt, monthKey, monthLabel, DAYS_SHORT, nowTime, toMin, dayLabel, addDays } from '../dates.js';
import { formSheet } from '../forms.js';
import { pickPeriods } from '../periods.js';
import { sessionsOf, therapyOn, SESSION_STATUS, therapyTitle, therapyWho, normType, planOf, planItems, planOn, planSkipId, pendingPlanDays, daysText, cycleOf, cycleLabel, cyclesOf, isCalendarMonth, cycleText, visitSummary, isPaidTherapy, sessFee } from '../domain.js';

const TYPES = ['Kinesiología', 'Fonoaudiología', 'Terapia ocupacional', 'Psicología', 'Enfermería', 'Masoterapia', 'Cuidadora'];

const fields = [
  { name: 'type', label: 'Especialidad', type: 'datalist', options: TYPES, required: true, placeholder: 'Ej. Kinesiología' },
  { name: 'label', label: 'Nombre para reconocerla', placeholder: 'Ej. María Ignacia, Kine del consultorio', hint: 'Así aparece cuando la app pregunta con quién tuvo terapia.' },
  { name: 'professionalId', label: 'Profesional (opcional)', type: 'pro', hint: 'Para tener su teléfono a mano.' },
  { name: 'slots', label: 'Días y horario fijos (opcional)', type: 'slots', hint: 'Solo si viene en días y horas fijos: así llega un aviso 1 hora antes.' },
  { name: 'modality', label: 'Dónde', type: 'chips', default: 'casa', options: [{ value: 'casa', label: 'En casa' }, { value: 'centro', label: 'En un centro' }] },
  { name: 'place', label: 'Dirección del centro', showIf: (v) => v.modality === 'centro' },
  { name: 'fee', label: 'Valor por visita (si la pagan ustedes)', type: 'number', min: 0, inputmode: 'numeric', placeholder: 'Ej. 30000', half: true },
  { name: 'cycleMode', label: 'Ciclo de contratación (cada cuánto se paga)', type: 'chips', default: 'mes', required: true, showIf: (v) => Number(v.fee) > 0,
    options: [{ value: 'mes', label: 'Cada mes' }, { value: 'dias', label: 'Cada cierta cantidad de días' }, { value: 'manual', label: 'Elegir en el calendario' }] },
  { name: 'periods', label: 'Intervalos de pago', type: 'periods', required: true, hint: 'Pueden tener largos distintos (ej. dos intervalos de 15 días en un mes). Después del último, la app sigue sola con ciclos del mismo largo.', showIf: (v) => Number(v.fee) > 0 && v.cycleMode === 'manual' },
  { name: 'cycleDay', label: 'Empieza el día del mes', type: 'number', min: 1, max: 31, inputmode: 'numeric', placeholder: '1', hint: 'Ej. si les pagan del 15 al 14 del mes siguiente, pon 15.', showIf: (v) => Number(v.fee) > 0 && (v.cycleMode || 'mes') === 'mes' },
  { name: 'cycleDays', label: 'Dura (días)', type: 'number', min: 1, max: 366, inputmode: 'numeric', placeholder: 'Ej. 30', required: true, half: true, showIf: (v) => Number(v.fee) > 0 && v.cycleMode === 'dias' },
  { name: 'cycleStart', label: 'Empezó el', type: 'date', required: true, half: true, default: () => today(), hint: 'Primer día de un ciclo. Ej. 30 días desde el 15 nov: 15 nov–14 dic, 15 dic–13 ene…', showIf: (v) => Number(v.fee) > 0 && v.cycleMode === 'dias' },
  { name: 'termNote', type: 'note', label: 'Tiempo total de la terapia (o de la contratación de esta profesional): desde cuándo viene y, si ya se sabe, hasta cuándo. No es el ciclo de pago. Si sigue sin fecha de término, deja "Hasta" vacío.' },
  { name: 'startDate', label: 'Desde (inicio)', type: 'date', half: true, default: () => today() },
  { name: 'endDate', label: 'Hasta (término)', type: 'date', half: true },
  { name: 'goals', label: 'Objetivos / indicaciones', type: 'textarea', rows: 2, placeholder: 'Ej. Marcha con bastón, fortalecer brazo derecho' },
  { name: 'active', label: 'Activa', type: 'toggle', text: 'La terapia está en curso', default: true },
];

export function editTherapy(t, preset = {}) {
  formSheet({
    title: t ? 'Editar opción de terapia' : 'Nueva opción de terapia', fields, values: t || preset,
    async onSave(v) {
      if (!v.label && !v.professionalId) throw new Error('Escribe un nombre para reconocerla o elige la profesional');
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

/** Si ese día estaba anotado "no le tocaba" para esa especialidad y se registra una visita, se quita el "no le tocaba". */
async function clearSkip(type, date) {
  const p = planOf(type);
  if (!p || !date) return;
  const id = planSkipId(date, p.id);
  if (state.sessions.some((x) => x.id === id && x.status === 'sinterapia')) await db.remove('sessions', id);
}

/** Corregir un "no le tocaba": elegir con quién tuvo terapia, o quitarlo. */
export function editSkip(id) {
  const s = byId('sessions', id);
  if (!s) return;
  const plan = byId('therapyPlans', s.planId);
  const type = plan?.type || 'Terapia';
  const items = plan ? planItems(plan) : [];
  openSheet({
    title: `${type} · ${dayLabel(s.date)}`,
    body: html`<p class="muted">Está anotado que ese día <b>no le tocaba ${type.toLowerCase()}</b>. Si sí tuvo, elige con quién; o quita la anotación para que la app vuelva a preguntar.</p>
      ${canEdit() ? html`<div class="ask-opts mt">${items.map((t) => html`<button class="opt" data-pick="${t.id}">
        <span class="avatar sm c-ther">${initials(therapyWho(t) || t.type)}</span><span><b>Sí, con ${therapyWho(t) || t.type}</b></span></button>`)}
        <button class="opt skip" data-unskip>Quitar "no le tocaba"</button></div>` : ''}`,
    onMount(el, close) {
      el.querySelector('[data-unskip]')?.addEventListener('click', async () => {
        await db.remove('sessions', s.id); await close();
        toast('Listo, se quitó "no le tocaba"', { undo: () => db.set('sessions', s.id, { planId: s.planId, therapyId: '', date: s.date, status: 'sinterapia' }) });
      });
      el.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', async () => {
        const t = byId('therapies', b.dataset.pick);
        const slot = therapyOn(t, s.date)[0];
        await close();
        newSession(t.id, null, { date: s.date });
      }));
    },
  });
}

export function newSession(therapyId, s, { date = today() } = {}) {
  const t = therapyId ? byId('therapies', therapyId) : null;
  const slot = t && therapyOn(t, date)[0];
  const defaults = s || { therapyId, date, start: slot?.start || '', end: slot?.end || (slot || date !== today() ? '' : nowTime()), status: date > today() ? 'programada' : 'realizada' };
  formSheet({
    title: s ? 'Editar visita' : `${date > today() ? 'Agendar terapia' : 'Registrar visita'}${t ? ' · ' + (t.type || '') : ''}`,
    fields: sessionFields(t), values: defaults,
    async onSave(v) {
      const tid = therapyId || v.therapyId;
      const th = byId('therapies', tid);
      const data = { ...v, therapyId: tid, professionalId: th?.professionalId || '', fee: th?.fee || null };
      if (s) await db.update('sessions', s.id, data); else await db.add('sessions', data);
      if (data.status !== 'cancelada') await clearSkip(th?.type, data.date);
      toast(s ? 'Visita actualizada' : 'Visita registrada');
    },
    onDelete: s && (async () => {
      if (!(await confirmSheet({ title: 'Eliminar visita', message: '¿Seguro?', ok: 'Eliminar', danger: true }))) return false;
      await db.remove('sessions', s.id); return true;
    }),
  });
}

// ================= Días que le toca cada especialidad =================
const planFields = [
  { name: 'type', label: 'Especialidad', type: 'datalist', options: TYPES, required: true, placeholder: 'Ej. Kinesiología' },
  { name: 'days', label: 'Días que le toca', type: 'weekdays', required: true, default: [1, 2, 3, 4, 5] },
  { name: 'askAt', label: 'Si nadie lo registró, preguntar a las', type: 'time', default: '19:00', half: true, hint: 'Llega un aviso al celular preguntando con quién tuvo terapia.' },
  { name: 'startDate', label: 'Desde', type: 'date', half: true, default: () => today() },
  { name: 'active', label: 'Activo', type: 'toggle', text: 'Preguntar todos estos días', default: true },
];

export function editPlan(p, preset = {}) {
  formSheet({
    title: p ? `Días de ${p.type}` : 'Días de terapia', fields: planFields, values: p || preset,
    async onSave(v) {
      const other = planOf(v.type);
      if (other && other.id !== p?.id) throw new Error(`${other.type} ya tiene sus días definidos`);
      if (p) await db.update('therapyPlans', p.id, v); else await db.add('therapyPlans', v);
      toast('Días guardados');
    },
    onDelete: p && (async () => {
      if (!(await confirmSheet({ title: 'Quitar días', message: `La app dejará de preguntar por ${p.type}. Las visitas registradas se conservan.`, ok: 'Quitar', danger: true }))) return false;
      await db.remove('therapyPlans', p.id); return true;
    }),
  });
}

/** Tarjeta "¿Con quién tuvo kinesiología hoy?" */
export function askCard({ plan, date }) {
  const items = planItems(plan);
  const when = date === today() ? 'hoy' : `el ${fmt(date, { long: true })}`;
  return html`<div class="card ask c-ther">
    <div class="ask-head"><span class="li-ic">${ic('therapy')}</span>
      <div><b>¿Con quién tuvo ${plan.type.toLowerCase()} ${when}?</b><small>Le toca ${daysText(plan.days)}${date !== today() ? ' · quedó sin registrar' : ''}</small></div></div>
    ${canEdit() ? html`<div class="ask-opts">
      ${items.map((t) => html`<button class="opt" data-action="plan-pick" data-plan="${plan.id}" data-date="${date}" data-ther="${t.id}">
        <span class="avatar sm c-ther">${initials(therapyWho(t) || t.type)}</span>
        <span><b>${therapyWho(t) || t.type}</b><small>${[t.label && proName(t.professionalId) !== t.label ? proName(t.professionalId) : '', t.fee ? money(t.fee) + ' por sesión' : ''].filter(Boolean).join(' · ') || (t.modality === 'centro' ? 'En un centro' : 'En casa')}</small></span>
      </button>`)}
      <button class="opt add" data-action="ther-new" data-type="${plan.type}">${ic('plus')} <span><b>Otra persona</b><small>Agregar una opción de ${plan.type.toLowerCase()}</small></span></button>
      <button class="opt skip" data-action="plan-skip" data-plan="${plan.id}" data-date="${date}">${date === today() ? 'Hoy no le tocaba' : 'Ese día no le tocaba'}</button>
    </div>` : html`<p class="muted small">Quien edita la app puede registrarlo.</p>`}
  </div>`;
}
/** Preguntas pendientes: hoy primero y luego los días anteriores sin registrar (máx. 4). */
export function askCards({ home = false } = {}) {
  const pend = pendingPlanDays(7);
  if (!home) return pend.slice(0, 4).map(askCard);
  // En "Hoy": solo la pregunta de hoy, y un aviso corto por los días anteriores
  // De madrugada (antes de las 6) se sigue preguntando por el día anterior, con su fecha a la vista
  const early = nowTime() < '06:00';
  const todays = pend.filter((x) => x.date === today() || (early && x.date === addDays(today(), -1)));
  const past = pend.length - todays.length;
  return html`${todays.map(askCard)}${past ? html`<div class="alerts"><a class="alert warn" href="#/terapias">${ic('therapy')}<span><b>${past === 1 ? 'Falta registrar 1 día de terapia' : `Faltan registrar ${past} días de terapia`}</b><small>Toca para indicar con quién tuvo terapia</small></span>${ic('chev', 'chev')}</a></div>` : ''}`;
}

const schedText = (t) => {
  const g = {};
  for (const s of t.slots || []) (g[`${s.start}${s.end ? '–' + s.end : ''}`] ||= []).push(Number(s.day));
  return Object.entries(g).map(([h, days]) => `${days.sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map((d) => DAYS_SHORT[d]).join(' · ')} ${h}`).join('  |  ') || 'Sin horario fijo';
};

/** "este mes" si el ciclo es el mes calendario; si no, "este ciclo". */
export const cycleWord = (t) => (isCalendarMonth(t) ? 'este mes' : 'este ciclo');
/** Nombre de un ciclo: "Diciembre 2026" si va del 1 a fin de mes, o "15 nov – 14 dic". */
export const cycleName = (t, c) => (isCalendarMonth(t) ? monthLabel(monthKey(c.start)) : cycleLabel(c));

function therapyCard(t) {
  const p = pro(t.professionalId);
  const last = sessionsOf(t.id).find((s) => s.status === 'realizada');
  const ms = visitSummary(t, cycleOf(t));
  const owedAll = isPaidTherapy(t) ? visitSummary(t).owed : 0;
  const todaySlot = therapyOn(t, today())[0];
  return html`<a class="card ther-card ${t.active === false ? 'inactive' : ''}" href="#/terapia/${t.id}">
    <div class="row-between">
      <div class="row"><span class="avatar c-ther">${ic('therapy')}</span>
      <div><h3>${therapyWho(t) || t.type || 'Terapia'}</h3><p class="muted small">${[t.type, t.label && p ? p.name : '', t.modality === 'centro' ? 'en centro' : 'en casa'].filter(Boolean).join(' · ')}</p></div></div>
      ${ic('chev', 'chev')}
    </div>
    ${t.slots?.length ? html`<p class="sched">${ic('clock')} ${schedText(t)}</p>` : ''}
    <div class="row-wrap">
      ${todaySlot ? html`<span class="tag info">Hoy ${todaySlot.start}</span>` : ''}
      <span class="tag">${ms.done.length} ${ms.done.length === 1 ? 'visita' : 'visitas'} ${cycleWord(t)}</span>
      ${owedAll ? html`<span class="tag warn">Por pagar ${money(owedAll)}</span>` : ''}
      ${last ? html`<span class="tag">Última: ${fmt(last.date)}</span>` : ''}
    </div>
  </a>`;
}

function specialtyBlock(type, items) {
  const plan = planOf(type);
  const head = html`<div class="spec-head">
    <div><h2>${type}</h2><p class="muted small">${plan && plan.active !== false ? html`${ic('calendar')} Le toca ${daysText(plan.days)}` : 'Sin días definidos'}</p></div>
    ${canEdit() ? html`<button class="chip-btn" data-action="${plan ? 'plan-edit' : 'plan-new'}" data-id="${plan?.id || ''}" data-type="${type}">${ic('calendar')} ${plan ? 'Días' : 'Definir días'}</button>` : ''}
  </div>`;
  return html`<section class="spec">${head}
    <div class="stack">${items.map(therapyCard)}</div>
    ${canEdit() ? html`<button class="add-row" data-action="ther-new" data-type="${type}">${ic('plus')} Agregar otra opción de ${type.toLowerCase()}</button>` : ''}
  </section>`;
}

export function render() {
  const all = state.therapies;
  const active = all.filter((t) => t.active !== false);
  const inactive = all.filter((t) => t.active === false);
  // Agrupar por especialidad (incluye especialidades con días definidos pero sin opciones aún)
  const groups = {};
  for (const p of state.therapyPlans || []) groups[normType(p.type)] = { type: p.type, items: [] };
  for (const t of active) (groups[normType(t.type)] ||= { type: t.type || 'Terapia', items: [] }).items.push(t);
  const asks = askCards();
  return {
    title: 'Terapias', root: true,
    fab: canEdit() ? { action: 'ther-new', label: 'Terapia' } : null,
    body: html`
      ${asks}
      ${!all.length && !(state.therapyPlans || []).length ? html`<div class="card">${empty('therapy', 'Sin terapias', `Agrega cada especialidad (kine, fono, terapia ocupacional…) con las personas que la hacen: por ejemplo "María Ignacia" y "Kine del consultorio". Luego define qué días le tocan a ${patientName()} y la app te preguntará con quién tuvo terapia.`, canEdit() ? html`<button class="btn primary" data-action="ther-new">${ic('plus')} Agregar terapia</button>` : '')}</div>` : ''}
      ${payLink()}
      ${active.length && canEdit() ? html`<button class="btn soft block" data-action="session-new">${ic('check')} Registrar una visita</button>` : ''}
      ${Object.values(groups).map((g) => specialtyBlock(g.type, g.items))}
      ${inactive.length ? html`<details class="more-block"><summary>Terminadas (${inactive.length})</summary><div class="stack">${inactive.map(therapyCard)}</div></details>` : ''}
    `,
  };
}

/** Acceso a "Pagos a terapeutas" con el total por pagar. */
function payLink() {
  const paid = state.therapies.filter(isPaidTherapy);
  if (!paid.length) return '';
  const owed = paid.reduce((a, t) => a + visitSummary(t).owed, 0);
  return html`<a class="card li li-link pay-link" href="#/pagos"><span class="li-ic c-ther">${ic('wallet')}</span>
    <span class="li-main"><b>Pagos a terapeutas</b><small>${owed ? `Por pagar: ${money(owed)}` : 'Todo pagado'} · visitas y ciclos de pago</small></span>${ic('chev', 'chev')}</a>`;
}

export function renderDetail({ id }) {
  const t = byId('therapies', id);
  if (!t) return { title: 'Terapia', back: '#/terapias', body: empty('therapy', 'No encontrada', '') };
  const p = pro(t.professionalId);
  const ss = sessionsOf(t.id);
  // Visitas agrupadas por ciclo de pago (si el ciclo empieza el 1, es el mes calendario)
  const cycles = ss.length ? cyclesOf(t).map((c) => ({ c, list: ss.filter((s) => s.date >= c.start && s.date <= c.end) })).filter((x) => x.list.length) : [];
  const paid = isPaidTherapy(t);
  const owedAll = paid ? visitSummary(t).owed : 0;
  return {
    title: t.type || 'Terapia', back: '#/terapias',
    actions: canEdit() ? html`<button class="icon-btn" data-action="ther-edit" data-id="${t.id}" aria-label="Editar">${ic('edit')}</button>` : '',
    body: html`
      <div class="hero c-ther"><div class="hero-ic">${ic('therapy')}</div>
        <div><h1>${therapyWho(t) || t.type || 'Terapia'}</h1><p>${[t.type, t.label && p ? p.name : ''].filter(Boolean).join(' · ')}</p>
        <p class="small">${t.slots?.length ? schedText(t) : planOf(t.type) ? `Le toca ${daysText(planOf(t.type).days)}` : 'Sin horario fijo'}</p></div>
      </div>
      <div class="row-wrap">
        ${canEdit() ? html`<button class="btn primary" data-action="session-new" data-id="${t.id}">${ic('check')} Registrar visita</button>` : ''}
        ${p?.phone ? phoneLinks(p.phone) : ''}
        ${p ? html`<a class="chip-btn" href="#/profesional/${p.id}">${ic('user')} Ficha</a>` : ''}
      </div>
      ${paid ? html`<div class="card kv">
        <div><span>Valor por visita</span><b>${money(t.fee)}</b></div>
        <div><span>Ciclo de pago</span><b>${cycleText(t)}</b></div>
        <div><span>Ciclo actual</span><b>${cycleLabel(cycleOf(t))}</b></div>
        <div><span>Por pagar</span><b class="${owedAll ? 'warn-text' : ''}">${owedAll ? money(owedAll) : 'Nada, todo pagado'}</b></div>
      </div>` : canEdit() ? html`<p class="muted small">¿Es particular? Anota el valor por visita (botón editar) y la app suma lo que se le debe en cada ciclo de pago.</p>` : ''}
      ${t.goals ? html`<div class="card callout"><b>Objetivos</b><p class="pre">${t.goals}</p></div>` : ''}
      ${!ss.length ? section('Visitas', html`<p class="muted pad">Todavía no hay visitas registradas.</p>`) : ''}
      ${cycles.map(({ c, list }) => {
        const v = visitSummary(t, c);
        const now = c.start <= today() && c.end >= today();
        return section(`${cycleName(t, c)}${now ? ' · en curso' : ''}`, html`
          <div class="card">
            <div class="month-sum">
              <div><b>${v.done.length}</b><small>${v.done.length === 1 ? 'visita' : 'visitas'}</small></div>
              <div><b>${v.missed.length}</b><small>canceladas</small></div>
              ${paid ? html`<div><b>${money(v.total)}</b><small>total</small></div>
              <div class="${v.owed ? 'warn' : 'ok'}"><b>${money(v.owed)}</b><small>por pagar</small></div>` : ''}
            </div>
            ${paid && v.unpaid.length && canEdit() ? html`<button class="btn soft sm" data-action="ther-paycycle" data-id="${t.id}" data-start="${c.start}" data-end="${c.end}">${ic('wallet')} Pagué este ciclo (${money(v.owed)})</button>` : ''}
            <div class="list">${list.map((s) => html`<button class="li li-link" data-action="session-edit" data-id="${s.id}" ${!canEdit() ? 'disabled' : ''}>
              <span class="date-box c-ther ${s.status}"><b>${s.date.slice(8)}</b><small>${DAYS_SHORT[new Date(s.date + 'T12:00').getDay()]}</small></span>
              <span class="li-main"><b>${s.start ? `${s.start}${s.end ? '–' + s.end : ''}` : SESSION_STATUS[s.status]}</b><small>${s.notes || (s.createdBy?.name ? 'Registró ' + s.createdBy.name : '')}</small></span>
              ${s.status !== 'realizada' ? html`<span class="tag">${SESSION_STATUS[s.status] || 'No le tocaba'}</span>` : paid ? html`<span class="tag ${s.paid ? 'ok' : 'warn'}">${s.paid ? 'Pagada' : money(sessFee(s, t))}</span>` : ''}
            </button>`)}</div>
          </div>`);
      })}
    `,
  };
}

/** Marca como pagadas las visitas de un ciclo (con confirmación y opción de deshacer). */
export async function payCycle(t, c) {
  const v = visitSummary(t, c);
  if (!v.unpaid.length) return toast('Ese ciclo ya está pagado');
  const who = therapyWho(t) || t.type;
  if (!(await confirmSheet({ title: `Pago a ${who}`, message: `${v.unpaid.length} ${v.unpaid.length === 1 ? 'visita' : 'visitas'} del ciclo ${cycleLabel(c)}: ${money(v.owed)}.`, ok: 'Marcar pagado' }))) return;
  const ids = v.unpaid.map((x) => x.id);
  for (const id of ids) await db.update('sessions', id, { paid: true, paidAt: today() });
  toast(`Pago registrado: ${money(v.owed)} a ${who}`, { undo: () => Promise.all(ids.map((id) => db.update('sessions', id, { paid: false, paidAt: null }))) });
}

registerActions({
  'ther-new': (el) => editTherapy(null, el?.dataset?.type ? { type: el.dataset.type } : {}),
  'plan-new': (el) => editPlan(null, { type: el.dataset.type || '' }),
  'plan-edit': (el) => editPlan(byId('therapyPlans', el.dataset.id)),
  async 'plan-pick'(el) {
    const { plan, date, ther } = el.dataset;
    const t = byId('therapies', ther);
    const slot = therapyOn(t, date)[0];
    el.disabled = true;
    try {
      // Si esa visita estaba agendada, se marca como realizada en vez de crear otra
      const sched = state.sessions.find((s) => s.therapyId === t.id && s.date === date && s.status === 'programada');
      let undo;
      await clearSkip(t.type, date);
      if (sched) {
        await db.update('sessions', sched.id, { status: 'realizada', planId: plan });
        undo = () => db.update('sessions', sched.id, { status: 'programada' });
      } else {
        const id = await db.add('sessions', { therapyId: t.id, planId: plan, date, status: 'realizada', start: slot?.start || '', end: slot?.end || '', notes: '', professionalId: t.professionalId || '', fee: t.fee || null });
        undo = () => db.remove('sessions', id);
      }
      if (navigator.vibrate) navigator.vibrate(15);
      toast(`Registrado: ${t.type} con ${therapyWho(t) || 'la terapeuta'}`, { undo });
    } catch (e) { el.disabled = false; toast('No se pudo guardar', { kind: 'error' }); }
  },
  async 'plan-skip'(el) {
    const { plan, date } = el.dataset;
    const id = planSkipId(date, plan);
    try {
      await db.set('sessions', id, { planId: plan, therapyId: '', date, status: 'sinterapia' });
      toast(date === today() ? 'Anotado: hoy no le tocaba' : 'Anotado', { undo: () => db.remove('sessions', id) });
    } catch (e) { toast('No se pudo guardar', { kind: 'error' }); }
  },
  'skip-edit': (el) => editSkip(el.dataset.id),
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
  async 'ther-periods'(el) {
    const t = byId('therapies', el.dataset.id);
    const list = await pickPeriods({ periods: t.cycleMode === 'manual' ? t.periods : [], title: `Ciclos de pago · ${therapyWho(t) || t.type}` });
    if (!list) return;
    if (!list.length) return toast('No elegiste intervalos: el ciclo quedó como estaba');
    const prev = { cycleMode: t.cycleMode || 'mes', periods: t.periods || [] };
    await db.update('therapies', t.id, { cycleMode: 'manual', periods: list });
    toast('Ciclos de pago guardados', { undo: () => db.update('therapies', t.id, prev) });
  },
  'ther-paycycle': (el) => payCycle(byId('therapies', el.dataset.id), { start: el.dataset.start, end: el.dataset.end }),
});
