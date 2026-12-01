// Calendario mensual (tipo Google Calendar): al tocar un día se abre el resumen de todo lo que hubo ese día.
import { html, ic, registerActions, openSheet, section, empty } from '../ui.js';
import { state, db, canEdit, onChange, firstName } from '../store.js';
import { today, addDays, weekday, dayLabel, monthLabel, nowTime, DAYS_SHORT } from '../dates.js';
import { calendarEvents, dayEvents, doseSlots, TYPES, askFrom } from '../domain.js';
import { dosesCard } from './home.js';
import { askCard, newSession, editTherapy } from './therapies.js';
import { LOG_TYPES, valueText, quickLog } from './log.js';
import { editAppointment } from './citas.js';
import { editReminder } from './reminders.js';

let cur = null; // mes que se está mirando, 'AAAA-MM'
const thisMonth = () => today().slice(0, 7);
const shiftMonth = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // la semana parte el lunes
const DOSE_DAYS = 35; // la app mantiene en vivo las dosis de los últimos 35 días; las anteriores se traen al abrir el día

function logsOn(date) {
  return state.logs.filter((l) => l.date === date).sort((a, b) => (a.time || '').localeCompare(b.time || ''));
}

function cell(date, key, evs) {
  const t = today();
  const other = date.slice(0, 7) !== key;
  const span = evs.find((e) => e.span);
  const list = evs.filter((e) => !e.span);
  const hasLog = state.logs.some((l) => l.date === date);
  const shown = list.slice(0, 3);
  const more = list.length - shown.length;
  const types = [...new Set(list.map((e) => e.type))];
  if (hasLog) types.push('log');
  return html`<button class="cal-cell ${other ? 'other' : ''} ${date === t ? 'today' : ''} ${date < t ? 'past' : ''}" data-action="cal-day" data-date="${date}" aria-label="${dayLabel(date)}${list.length ? `, ${list.length} evento${list.length > 1 ? 's' : ''}` : ''}">
    <span class="cal-num">${Number(date.slice(8))}</span>
    ${span ? html`<span class="cal-span c-rem" title="${span.title}"></span>` : ''}
    <span class="cal-evs">${shown.map((e) => html`<span class="cal-ev c-${TYPES[e.type].color} ${e.off ? 'off' : ''}">${e.time ? html`<i>${e.time}</i> ` : ''}${e.title}</span>`)}${more > 0 ? html`<span class="cal-more">+${more} más</span>` : ''}</span>
    <span class="cal-dots">${types.slice(0, 5).map((ty) => html`<i class="c-${TYPES[ty].color}"></i>`)}</span>
  </button>`;
}

export function calendarBody() {
  const key = cur || thisMonth();
  const first = `${key}-01`;
  const start = addDays(first, -((weekday(first) + 6) % 7));
  const nextFirst = `${shiftMonth(key, 1)}-01`;
  const weeks = Math.ceil((((weekday(first) + 6) % 7) + (Math.round((new Date(nextFirst) - new Date(first)) / 86400000))) / 7);
  const end = addDays(start, weeks * 7 - 1);
  const map = calendarEvents(start, end);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  return html`
    <div class="cal-bar">
      <button class="icon-btn" data-action="cal-move" data-n="-1" aria-label="Mes anterior">${ic('back')}</button>
      <h2 class="cal-title">${monthLabel(key)}</h2>
      <button class="icon-btn" data-action="cal-move" data-n="1" aria-label="Mes siguiente">${ic('chev')}</button>
      <span class="grow"></span>
      ${key !== thisMonth() ? html`<button class="chip-btn" data-action="cal-today">Hoy</button>` : ''}
      <a class="chip-btn" href="#/citas/lista">${ic('list')} Lista</a>
    </div>
    <div class="card cal">
      <div class="cal-head">${WEEK.map((d) => html`<span>${DAYS_SHORT[d]}</span>`)}</div>
      <div class="cal-grid">${days.map((d) => cell(d, key, map.get(d) || []))}</div>
    </div>
    <div class="cal-legend">${['appt', 'exam', 'ther', 'pickup', 'rem', 'log'].map((ty) => html`<span><i class="c-${TYPES[ty].color}"></i>${ty === 'pickup' ? 'Remedios' : TYPES[ty].label}</span>`)}</div>
    <p class="muted small center">Toca un día para ver todo lo que hubo: controles, exámenes, terapias, remedios y bitácora.</p>`;
}

// ---------- Resumen de un día ----------
const oldDoses = new Map(); // fecha → registros de dosis traídos aparte (días antiguos)

function evRow(e) {
  const t = TYPES[e.type];
  const open = e.action ? html`<button class="tl-item c-${t.color} ${e.off ? 'off' : ''}" data-action="${e.action}" data-id="${e.id}">` : html`<a class="tl-item c-${t.color} ${e.off ? 'off' : ''}" href="${e.href}">`;
  return html`${open}
    <span class="tl-ic">${ic(e.icon || t.icon)}</span>
    <span class="tl-main"><b>${e.title}</b>${e.sub ? html`<small>${e.sub}</small>` : ''}</span>
    <span class="tl-time">${e.time ? html`${e.time}${e.end ? html`<small>${e.end}</small>` : ''}` : ''}${e.tag ? html`<span class="tag ${e.tag[1]}">${e.tag[0]}</span>` : e.time ? '' : html`<small>${t.label}</small>`}</span>
  ${e.action ? html`</button>` : html`</a>`}`;
}

function daySummary(date) {
  const t = today();
  const evs = dayEvents(date);
  const asks = canEdit() ? evs.filter((e) => e.plan && (date < t || (date === t && nowTime() >= askFrom(e.plan)))) : [];
  const rest = evs.filter((e) => !asks.includes(e));
  const logs = logsOn(date);
  const slots = doseSlots(date);
  const recent = date >= addDays(t, -DOSE_DAYS);
  let doses = '';
  if (slots.length) {
    if (date > t) doses = html`<div class="card list">${slots.map((s) => html`<div class="li"><span class="li-ic c-med">${ic('pill')}</span><span class="li-main"><b>${s.time}</b><small>${s.meds.map((m) => [m.name, m.dose].filter(Boolean).join(' ')).join(' · ')}</small></span></div>`)}</div>`;
    else if (recent) doses = dosesCard(date);
    else if (oldDoses.has(date)) doses = oldDoses.get(date).length ? dosesCard(date, { logs: oldDoses.get(date) }) : html`<div class="card"><p class="muted">Ese día no se marcó ninguna dosis en la app.</p></div>`;
    else doses = html`<div class="card"><p class="muted">Cargando las dosis de ese día…</p></div>`;
  }
  const edit = canEdit();
  const adds = edit ? html`<div class="row-wrap day-adds">
    <button class="chip-btn" data-action="cal-add" data-what="appt" data-date="${date}">${ic('steth')} Control</button>
    <button class="chip-btn" data-action="cal-add" data-what="session" data-date="${date}">${ic('therapy')} Terapia</button>
    <button class="chip-btn" data-action="cal-add" data-what="presion" data-date="${date}">${ic('activity')} Presión</button>
    <button class="chip-btn" data-action="cal-add" data-what="nota" data-date="${date}">${ic('book')} Nota</button>
    <button class="chip-btn" data-action="cal-add" data-what="rem" data-date="${date}">${ic('bell')} Recordatorio</button>
  </div>` : '';
  const nothing = !evs.length && !logs.length && !slots.length;
  return html`
    ${asks.map((e) => askCard({ plan: e.plan, date }))}
    ${nothing ? html`<div class="card">${empty('calendar', date < t ? 'No hay nada registrado' : 'Nada agendado', date < t ? 'Ese día no se anotaron controles, terapias, remedios ni notas.' : 'Puedes agendar algo para este día con los botones de abajo.')}</div>` : ''}
    ${rest.length ? section(date < t ? 'Lo que hubo' : date === t ? 'Agenda de hoy' : 'Lo que hay agendado', html`<div class="timeline">${rest.map(evRow)}</div>`) : ''}
    ${doses ? section('Remedios', doses) : ''}
    ${logs.length ? section('Bitácora', html`<div class="card list">${logs.map((l) => {
      const lt = LOG_TYPES[l.type] || LOG_TYPES.nota;
      return html`<button class="li li-link" data-action="log-edit" data-id="${l.id}" ${!edit ? 'disabled' : ''}>
        <span class="li-ic c-log emoji">${lt.emoji}</span>
        <span class="li-main"><b>${lt.label} ${valueText(l)}</b>${l.notes ? html`<small class="pre">${l.notes}</small>` : ''}<small class="muted">${l.time || ''} ${l.byName ? '· ' + firstName(l.byName) : ''}</small></span>
      </button>`;
    })}</div>`) : ''}
    ${edit ? section('Agregar a este día', adds) : ''}`;
}

export function openDay(date) {
  const t = today();
  const title = dayLabel(date);
  const sheet = openSheet({ title, wide: true, body: daySummary(date) });
  const body = sheet.el.querySelector('.sheet-body');
  const refresh = () => { if (body.isConnected) body.innerHTML = daySummary(date).s; };
  // Se actualiza solo mientras está abierto (al marcar una dosis, registrar una terapia, etc.)
  const off = onChange(refresh);
  const prevClose = sheet.el.closest('.sheet-wrap');
  const obs = new MutationObserver(() => { if (!prevClose.isConnected) { off(); obs.disconnect(); } });
  obs.observe(document.getElementById('sheet-root'), { childList: true });
  // Días antiguos: las dosis se traen de la base de datos solo para ese día
  if (date < addDays(t, -DOSE_DAYS) && doseSlots(date).length && !oldDoses.has(date)) {
    db.range('doseLogs', 'date', date, date).then((list) => { oldDoses.set(date, list); refresh(); }).catch(() => { oldDoses.set(date, []); refresh(); });
  }
}

registerActions({
  'cal-move'(el) { cur = shiftMonth(cur || thisMonth(), Number(el.dataset.n)); window.dispatchEvent(new Event('rerender')); },
  'cal-today'() { cur = thisMonth(); window.dispatchEvent(new Event('rerender')); },
  'cal-day': (el) => openDay(el.dataset.date),
  'cal-add'(el) {
    const { what, date } = el.dataset;
    const time = date === today() ? nowTime() : '';
    if (what === 'appt') return editAppointment(null, { date, status: 'programado' });
    if (what === 'rem') return editReminder(null, { date });
    if (what === 'session') {
      const active = state.therapies.filter((x) => x.active !== false);
      // Sin terapias todavía: primero se crea la opción (ej. "Kinesiología · María Ignacia")
      if (!active.length) return editTherapy(null, {});
      return newSession(active.length === 1 ? active[0].id : null, null, { date });
    }
    quickLog(what, null, { date, time });
  },
});
