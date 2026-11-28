import { html, ic, registerActions, toast, empty, section } from '../ui.js';
import { state, db, canEdit, patientName, firstName } from '../store.js';
import { today, fmt, dayLabel, nowTime, toMin, greeting } from '../dates.js';
import { doseSlots, doseLog, doseId, doseProgress, upcoming, alerts, TYPES } from '../domain.js';
import { quickLog } from './log.js';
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
  return {
    title: 'Hoy', root: true,
    body: html`
      <div class="hello">
        <p class="muted">${fmt(today(), { long: true })}</p>
        <h1>${greeting()}${name ? `, ${name}` : ''}</h1>
        <p class="lead">Así va el cuidado de <b>${patientName()}</b> hoy.</p>
      </div>
      ${al.length ? html`<div class="alerts">${al.map((a) => html`<a class="alert ${a.level}" href="${a.href}">${ic(a.icon)}<span><b>${a.title}</b><small>${a.text}</small></span>${ic('chev', 'chev')}</a>`)}</div>` : ''}
      ${askCards({ home: true })}
      ${canEdit() ? html`<div class="quick">
        <button data-action="quick-bp">${ic('activity')}<span>Presión</span></button>
        <button data-action="quick-session">${ic('therapy')}<span>Visita terapia</span></button>
        <button data-action="quick-appt">${ic('steth')}<span>Control</span></button>
        <button data-action="rem-new">${ic('bell')}<span>Recordar</span></button>
        <button data-action="quick-note">${ic('book')}<span>Nota</span></button>
      </div>` : ''}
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
  'quick-session'() {
    const active = state.therapies.filter((t) => t.active !== false);
    if (!active.length) return toast('Primero agrega una terapia en la pestaña Terapias');
    newSession(active.length === 1 ? active[0].id : null);
  },
  'quick-appt': () => editAppointment(),
});
