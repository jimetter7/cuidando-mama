import { html, ic, registerActions, toast, empty, section } from '../ui.js';
import { state, db, canEdit, patientName, firstName } from '../store.js';
import { today, fmt, dayLabel, nowTime, toMin, greeting } from '../dates.js';
import { doseSlots, doseLog, doseId, doseProgress, upcoming, alerts, TYPES, activeLicenses, pendingReminders, remStatus } from '../domain.js';
import { quickLog, LOG_TYPES } from './log.js';
import { remRow } from './reminders.js';
import { openSheet } from '../ui.js';

// ---------- Accesos rápidos de "Hoy" (cada persona elige los suyos) ----------
export const QUICK = {
  presion: { label: 'Presión', icon: 'activity', action: 'quick-bp' },
  session: { label: 'Visita terapia', icon: 'therapy', action: 'quick-session' },
  appt: { label: 'Control', icon: 'steth', action: 'quick-appt' },
  rem: { label: 'Recordar', icon: 'bell', action: 'rem-new' },
  nota: { label: 'Nota', icon: 'book', action: 'quick-note' },
  recordatorios: { label: 'Recordatorios', icon: 'list', href: '#/recordatorios' },
  calendario: { label: 'Calendario', icon: 'calendar', href: '#/citas' },
  glucosa: { label: 'Glucosa', emoji: LOG_TYPES.glucosa.emoji, log: 'glucosa' },
  peso: { label: 'Peso', emoji: LOG_TYPES.peso.emoji, log: 'peso' },
  temperatura: { label: 'Temperatura', emoji: LOG_TYPES.temperatura.emoji, log: 'temperatura' },
  saturacion: { label: 'Saturación', emoji: LOG_TYPES.saturacion.emoji, log: 'saturacion' },
  animo: { label: 'Ánimo', emoji: LOG_TYPES.animo.emoji, log: 'animo' },
  avance: { label: 'Avance', emoji: LOG_TYPES.avance.emoji, log: 'avance' },
  caida: { label: 'Caída', emoji: LOG_TYPES.caida.emoji, log: 'caida' },
  exam: { label: 'Examen', icon: 'flask', action: 'exam-new' },
  med: { label: 'Remedio', icon: 'pill', action: 'med-new' },
  bitacora: { label: 'Bitácora', icon: 'book', href: '#/bitacora' },
  ficha: { label: 'Ficha urgencia', icon: 'idcard', href: '#/ficha' },
  profesionales: { label: 'Profesionales', icon: 'users', href: '#/profesionales' },
};
const QUICK_DEFAULT = ['presion', 'session', 'appt', 'rem', 'nota'];
const QUICK_MAX = 8;
const myQuick = () => (state.me?.prefs?.quick || QUICK_DEFAULT).filter((k) => QUICK[k]);

function quickButton(k) {
  const q = QUICK[k];
  const inner = html`${q.emoji ? html`<span class="q-emoji">${q.emoji}</span>` : ic(q.icon)}<span>${q.label}</span>`;
  if (q.href) return html`<a href="${q.href}">${inner}</a>`;
  if (q.log) return html`<button data-action="quick-log" data-type="${q.log}">${inner}</button>`;
  return html`<button data-action="${q.action}">${inner}</button>`;
}

function editQuick() {
  let sel = myQuick();
  const body = () => html`<p class="muted">Elige hasta ${QUICK_MAX} accesos para la pantalla Hoy. Aparecen en el orden en que los marques.</p>
    <div class="quick-pick">${Object.entries(QUICK).map(([k, q]) => html`<button class="qp ${sel.includes(k) ? 'on' : ''}" data-k="${k}">
      ${q.emoji ? html`<span class="q-emoji">${q.emoji}</span>` : ic(q.icon)}<span>${q.label}</span>${sel.includes(k) ? html`<i>${sel.indexOf(k) + 1}</i>` : ''}</button>`)}</div>`;
  openSheet({
    title: 'Accesos de Hoy', body: body(),
    footer: html`<button class="btn ghost" data-reset>Volver a los de siempre</button><button class="btn primary" data-save>Guardar</button>`,
    onMount(el, close) {
      const paint = () => { el.querySelector('.sheet-body').innerHTML = body().s; };
      el.querySelector('.sheet-body').addEventListener('click', (e) => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        const k = b.dataset.k;
        if (sel.includes(k)) sel = sel.filter((x) => x !== k);
        else if (sel.length >= QUICK_MAX) return toast(`Máximo ${QUICK_MAX} accesos`);
        else sel = [...sel, k];
        paint();
      });
      el.querySelector('[data-reset]').onclick = () => { sel = [...QUICK_DEFAULT]; paint(); };
      el.querySelector('[data-save]').onclick = async () => {
        try { await db.set('users', state.user.uid, { prefs: { ...(state.me?.prefs || {}), quick: sel } }, { merge: true }); toast('Accesos guardados'); close(); }
        catch { toast('No se pudo guardar', { kind: 'error' }); }
      };
    },
  });
}

// ---------- Licencia en curso: qué día vamos ----------
function licenseCards() {
  return activeLicenses().map(({ r, day, total, left, end }) => html`<a class="card lic c-rem" href="#/recordatorio/${r.id}">
    <div class="lic-head"><span class="li-ic">${ic('doc')}</span>
      <div class="li-main"><b>${r.title || 'Licencia médica'}</b><small>Termina el ${fmt(end, { long: true })}</small></div>
      <div class="lic-day"><b>Día ${day}</b><small>de ${total}</small></div></div>
    <div class="lic-bar"><i style="width:${Math.round((day / total) * 100)}%"></i></div>
    <p class="small ${left <= 2 ? 'warn-txt' : 'muted'}">${left === 0 ? 'Hoy es el último día' : left === 1 ? 'Queda 1 día (mañana es el último)' : `Quedan ${left} días`}${left <= 3 && !r.done ? ' · ¿hay que renovarla?' : ''}</p>
  </a>`);
}

// ---------- Para recordar ----------
function remindersCard() {
  const list = pendingReminders();
  const top = list.slice(0, 4);
  return section('Para recordar', top.length ? html`<div class="card list">${top.map(remRow)}</div>` : html`<div class="card"><p class="muted">No hay nada pendiente por recordar 🎉</p></div>`,
    html`<a class="link" href="#/recordatorios">${list.length > top.length ? `Ver todos (${list.length})` : 'Ver todos'}</a>`);
}
import { newSession, askCards } from './therapies.js';
import { editAppointment } from './citas.js';

export function ring(done, total, size = 64) {
  const r = (size - 8) / 2, c = 2 * Math.PI * r, p = total ? done / total : 0;
  return html`<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-label="${done} de ${total}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-bg"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="ring-fg" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle">${done}/${total}</text>
  </svg>`;
}

/** Checklist de dosis de un día. `logs` (opcional): registros traídos aparte para días antiguos; en ese caso es solo lectura. */
export function dosesCard(date = today(), { logs } = {}) {
  const slots = doseSlots(date);
  const find = logs ? (medId, time) => logs.find((l) => l.id === doseId(date, medId, time)) : (medId, time) => doseLog(date, medId, time);
  let total = 0, done = 0;
  for (const s of slots) for (const m of s.meds) { total++; if (find(m.id, s.time)) done++; }
  if (!total) return html`<div class="card">${empty('pill', 'Sin horarios de remedios', 'Agrega medicamentos con sus horarios para ver aquí el checklist del día.', html`<a class="btn soft" href="#/remedios">Ir a Remedios</a>`)}</div>`;
  const now = toMin(nowTime());
  const isToday = date === today();
  return html`<div class="card doses">
    <div class="doses-head">
      ${ring(done, total)}
      <div><h3>${done === total ? (isToday ? '¡Todo al día!' : 'Todas las dosis marcadas') : isToday ? 'Remedios de hoy' : 'Remedios de ese día'}</h3>
      <p class="muted">${done === total ? (isToday ? 'Todas las dosis marcadas.' : `Se marcaron las ${total} dosis.`) : isToday ? `Faltan ${total - done} dosis por marcar.` : `Quedaron ${total - done} de ${total} dosis sin marcar.`}</p></div>
    </div>
    ${slots.map((s) => {
      const allDone = s.meds.every((m) => find(m.id, s.time));
      const late = !allDone && (date < today() || (isToday && toMin(s.time) + 60 < now));
      return html`<div class="slot ${allDone ? 'done' : ''} ${late ? 'late' : ''}">
        <div class="slot-time">${s.time}${late && isToday ? html`<span class="tag danger">atrasada</span>` : ''}</div>
        <div class="slot-meds">${s.meds.map((m) => {
          const log = find(m.id, s.time);
          return html`<button class="dose ${log ? 'on' : ''}" data-action="dose" data-date="${date}" data-med="${m.id}" data-time="${s.time}" ${!canEdit() || logs ? 'disabled' : ''} aria-pressed="${log ? 'true' : 'false'}">
            <span class="dose-check">${ic('check')}</span>
            <span class="dose-txt"><b>${m.name}</b> <span>${[m.dose, m.amount].filter(Boolean).join(' · ')}</span>
            ${log ? html`<small>✓ ${firstName(log.byName)} ${log.at ? new Date(log.at).toTimeString().slice(0, 5) : ''}</small>` : m.withFood && m.withFood !== 'indiferente' ? html`<small>${m.withFood}</small>` : ''}</span>
          </button>`;
        })}</div>
      </div>`;
    })}
  </div>`;
}

export function timeline(items, { showDay = true } = {}) {
  if (!items.length) return html`<div class="card">${empty('calendar', 'Nada agendado', 'En los próximos días no hay controles, exámenes, terapias ni recordatorios.')}</div>`;
  let last = '';
  return html`<div class="timeline">${items.map((it) => {
    const head = showDay && it.date !== last ? html`<div class="tl-day">${dayLabel(it.date)}</div>` : '';
    last = it.date;
    const t = TYPES[it.type];
    return html`${head}<a class="tl-item c-${t.color}" href="${it.href}">
      <span class="tl-ic">${ic(it.icon || t.icon)}</span>
      <span class="tl-main"><b>${it.title}</b>${it.sub ? html`<small>${it.sub}</small>` : ''}</span>
      <span class="tl-time">${it.time ? it.time : t.label}${it.end ? html`<small>${it.end}</small>` : ''}</span>
    </a>`;
  })}</div>`;
}

export function render() {
  const al = alerts();
  const name = firstName(state.user?.name) || '';
  const quick = myQuick().filter((k) => canEdit() || QUICK[k].href);
  const remCount = pendingReminders().filter((r) => ['late', 'soon'].includes(remStatus(r).key)).length;
  return {
    title: 'Hoy', root: true,
    actions: html`<a class="icon-btn badge-btn" href="#/recordatorios" aria-label="Recordatorios${remCount ? `, ${remCount} pendientes pronto` : ''}">${ic('bell')}${remCount ? html`<span class="badge">${remCount}</span>` : ''}</a>`,
    body: html`
      <div class="hello">
        <p class="muted">${fmt(today(), { long: true })}</p>
        <h1>${greeting()}${name ? `, ${name}` : ''}</h1>
        <p class="lead">Así va el cuidado de <b>${patientName()}</b> hoy.</p>
      </div>
      ${licenseCards()}
      ${al.length ? html`<div class="alerts">${al.map((a) => html`<a class="alert ${a.level}" href="${a.href}">${ic(a.icon)}<span><b>${a.title}</b><small>${a.text}</small></span>${ic('chev', 'chev')}</a>`)}</div>` : ''}
      ${askCards({ home: true })}
      <div class="quick" style="grid-template-columns:repeat(${quick.length <= 5 ? Math.max(quick.length, 1) : quick.length === 6 ? 3 : 4}, 1fr)">${quick.map(quickButton)}</div>
      <div class="quick-edit"><button class="link-btn" data-action="quick-edit">${ic('edit')} Cambiar accesos</button></div>
      ${remindersCard()}
      ${section('Remedios', dosesCard())}
      ${(() => { const up = upcoming(today(), 7); return section('Próximos 7 días', html`${timeline(up.slice(0, 10))}${up.length > 10 ? html`<p class="muted small center mt">y ${up.length - 10} más esta semana</p>` : ''}`, html`<a class="link" href="#/citas">Ver agenda</a>`); })()}
    `,
  };
}

registerActions({
  async dose(el) {
    const { date, med, time } = el.dataset;
    const id = doseId(date, med, time);
    const existing = doseLog(date, med, time);
    try {
      if (existing) {
        await db.remove('doseLogs', id);
        toast('Dosis desmarcada', { undo: () => db.set('doseLogs', id, existing) });
      } else {
        await db.set('doseLogs', id, { date, medId: med, time, status: 'taken', at: Date.now(), byName: state.user?.name || '' });
        if (navigator.vibrate) navigator.vibrate(15);
      }
    } catch (e) { toast('No se pudo guardar', { kind: 'error' }); }
  },
  'quick-bp': () => quickLog('presion'),
  'quick-note': () => quickLog('nota'),
  'quick-log': (el) => quickLog(el.dataset.type),
  'quick-edit': () => editQuick(),
  'quick-session'() {
    const active = state.therapies.filter((t) => t.active !== false);
    if (!active.length) return toast('Primero agrega una terapia en la pestaña Terapias');
    newSession(active.length === 1 ? active[0].id : null);
  },
  'quick-appt': () => editAppointment(),
});
