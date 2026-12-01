import { html, ic, registerActions, toast, empty, section, openSheet, onLongPress, go, initials } from '../ui.js';
import { state, db, canEdit, patientName, patientPhoto, firstName } from '../store.js';
import { today, fmt, dayLabel, nowTime, toMin, greeting, addDays } from '../dates.js';
import { doseSlots, doseLog, doseId, doseProgress, upcoming, alerts, TYPES, activeLicenses } from '../domain.js';
import { quickLog, LOG_TYPES } from './log.js';
import { pendingReminders, remStatus } from '../domain.js';

// ---------- Herramientas de "Hoy": 4 fijas (cada persona elige) + el botón "+" con todas ----------
export const QUICK = {
  presion: { label: 'Presión', icon: 'activity', action: 'quick-bp' },
  session: { label: 'Visita terapia', icon: 'therapy', action: 'quick-session' },
  appt: { label: 'Control', icon: 'steth', action: 'quick-appt' },
  rem: { label: 'Recordar', icon: 'bell', action: 'rem-new' },
  nota: { label: 'Nota', icon: 'book', action: 'quick-note' },
  licencia: { label: 'Licencia', icon: 'doc', action: 'lic-tool' },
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
  telefonos: { label: 'Teléfonos', icon: 'phone', href: '#/telefonos' },
  pagos: { label: 'Pagos terapeutas', icon: 'wallet', href: '#/pagos' },
};
const QUICK_DEFAULT = ['presion', 'session', 'appt', 'rem'];
const PINS = 4;
const usable = (k) => QUICK[k] && (canEdit() || QUICK[k].href);
const myPins = () => (state.me?.prefs?.quick || QUICK_DEFAULT).filter(usable).slice(0, PINS);
const qInner = (q) => html`${q.emoji ? html`<span class="q-emoji">${q.emoji}</span>` : ic(q.icon)}<span>${q.label}</span>`;

function quickButton(k) {
  const q = QUICK[k];
  if (q.href) return html`<a href="${q.href}" data-k="${k}">${qInner(q)}</a>`;
  if (q.log) return html`<button data-action="quick-log" data-type="${q.log}" data-k="${k}">${qInner(q)}</button>`;
  return html`<button data-action="${q.action}" data-k="${k}">${qInner(q)}</button>`;
}
function quickBar() {
  const pins = myPins();
  const holes = Array.from({ length: PINS - pins.length }, () => html`<button class="q-hole" data-action="quick-more" aria-label="Elegir herramienta">${ic('plus')}</button>`);
  return html`<div class="quick">${pins.map(quickButton)}${holes}<button class="q-more" data-action="quick-more" aria-label="Más herramientas">${ic('plus')}<span>Más</span></button></div>`;
}

/** Ejecuta una herramienta como si se hubiera tocado su botón. */
function runQuick(k) {
  const q = QUICK[k];
  if (q.href) return go(q.href);
  if (q.log) return quickLog(q.log);
  const b = document.createElement('button');
  b.dataset.action = q.action; b.hidden = true;
  document.body.append(b); b.click(); b.remove();
}

async function savePins(pins) {
  try { await db.set('users', state.user.uid, { prefs: { ...(state.me?.prefs || {}), quick: pins } }, { merge: true }); }
  catch { toast('No se pudo guardar', { kind: 'error' }); }
}

let sheetCtl = null; // hoja de herramientas abierta
function quickMore() {
  let pins = myPins();
  let replacing = null; // herramienta que espera a qué fija reemplazar
  const all = Object.keys(QUICK).filter(usable);
  const tile = (k, extra = '') => html`<button class="qp ${extra}" data-qt="${k}">${qInner(QUICK[k])}</button>`;
  const body = () => html`
    <p class="muted small">${replacing ? html`Toca cuál de las fijas quieres cambiar por <b>${QUICK[replacing].label}</b>.` : html`Toca una herramienta para usarla. <b>Mantén apretado</b> el ícono para dejarla fija en Hoy (caben ${PINS}), o para sacarla de las fijas.`}</p>
    <h4 class="qp-h">Fijas en Hoy</h4>
    <div class="quick-pick pins ${replacing ? 'replacing' : ''}">${pins.map((k) => tile(k, 'on'))}${Array.from({ length: PINS - pins.length }, () => html`<span class="qp hole">Libre</span>`)}</div>
    <h4 class="qp-h">Todas las herramientas</h4>
    <div class="quick-pick">${all.filter((k) => !pins.includes(k)).map((k) => tile(k, replacing === k ? 'sel' : ''))}</div>`;
  openSheet({
    title: 'Herramientas', body: body(),
    onMount(el, close) {
      const paint = () => { el.querySelector('.sheet-body').innerHTML = body().s; };
      const set = (next, msg) => { pins = next; replacing = null; paint(); savePins(pins); if (msg) toast(msg); };
      sheetCtl = {
        longPress(k) {
          if (pins.includes(k)) return set(pins.filter((x) => x !== k), `${QUICK[k].label} ya no está fija`);
          if (pins.length < PINS) return set([...pins, k], `${QUICK[k].label} quedó fija en Hoy`);
          replacing = k; paint();
        },
      };
      el.querySelector('.sheet-body').addEventListener('click', async (e) => {
        const b = e.target.closest('[data-qt]');
        if (!b) { if (replacing) { replacing = null; paint(); } return; }
        const k = b.dataset.qt;
        if (replacing) {
          if (pins.includes(k)) return set(pins.map((x) => (x === k ? replacing : x)), `${QUICK[replacing].label} quedó fija en lugar de ${QUICK[k].label}`);
          replacing = null; return paint();
        }
        await close(); runQuick(k);
      });
    },
    onClose() { sheetCtl = null; },
  });
}
onLongPress('[data-qt]', (el) => sheetCtl?.longPress(el.dataset.qt));
onLongPress('.quick [data-k], .quick .q-hole', () => { if (!sheetCtl) quickMore(); });

// ---------- Licencia en curso: "(día 3 de 30 de licencia médica)" junto a la fecha ----------
function licText() {
  return activeLicenses().filter(({ r }) => r.showHome !== false).map(({ r, day, total, left }) =>
    html` <a class="lic-inline ${left <= 3 ? 'warn' : ''}" href="#/recordatorio/${r.id}">(día ${day} de ${total} de licencia médica${left === 0 ? ' · último día' : ''})</a>`);
}

// ---------- La paciente: foto y cariño ----------
/** Foto redonda de la paciente (o su inicial si no hay foto). */
export function patientAvatar(size = 64, { tap = false, cls = '' } = {}) {
  const photo = patientPhoto();
  const inner = photo ? html`<img src="${photo}" alt="${patientName()}" />` : html`<span>${initials(patientName())}</span>`;
  const style = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px`;
  return tap ? html`<button class="pt-photo ${cls}" style="${style}" data-action="pt-love" aria-label="Un cariño para ${patientName()}">${inner}</button>`
    : html`<span class="pt-photo ${cls}" style="${style}">${inner}</span>`;
}
const CARINO = [
  (n) => `Team ${n} en acción 💪`,
  (n) => `${n} agradece cada cuidadito 💜`,
  (n) => `Pasito a pasito, ${n} avanza 🌱`,
  (n) => `Hoy también es buen día para hacer reír a ${n} 😄`,
  (n) => `${n} + ustedes = el mejor equipo 🫶`,
  (n) => `Un abrazo de ${n} para quien la cuida hoy 🤗`,
  (n) => `Con paciencia y cariño, ${n} sigue adelante ✨`,
  (n) => `¿Ya le dijeron a ${n} lo linda que está hoy? 🌸`,
  (n) => `Modo ${n}: activado 🔋`,
  (n) => `${n} es la jefa, nosotros solo ayudamos 👑`,
];
const dayIndex = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
const carino = () => CARINO[dayIndex() % CARINO.length](patientName());
function hearts(from) {
  const r = from.getBoundingClientRect();
  for (let i = 0; i < 10; i++) {
    const h = document.createElement('span');
    h.className = 'heart-fly';
    h.textContent = ['💜', '❤️', '💖', '🌸', '✨'][i % 5];
    h.style.left = `${r.left + r.width / 2}px`; h.style.top = `${r.top + r.height / 2}px`;
    h.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 160)}px`);
    h.style.setProperty('--dy', `${-80 - Math.round(Math.random() * 110)}px`);
    h.style.animationDelay = `${i * 40}ms`;
    document.body.append(h);
    setTimeout(() => h.remove(), 1600);
  }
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

function doseBtn(date, m, time, log, disabled) {
  return html`<button class="dose ${log ? 'on' : ''}" data-action="dose" data-date="${date}" data-med="${m.id}" data-time="${time}" ${disabled ? 'disabled' : ''} aria-pressed="${log ? 'true' : 'false'}">
    <span class="dose-check">${ic('check')}</span>
    <span class="dose-txt"><b>${m.name}</b> <span>${[m.dose, m.amount].filter(Boolean).join(' · ')}</span>
    ${log ? html`<small>✓ ${firstName(log.byName)} ${log.at ? new Date(log.at).toTimeString().slice(0, 5) : ''}</small>` : m.withFood && m.withFood !== 'indiferente' ? html`<small>${m.withFood}</small>` : ''}</span>
  </button>`;
}

/** Dosis cuya hora ya llegó (últimas 12 h, incluidas las de anoche) y que nadie marcó. */
export function dueDoses() {
  const now = Date.now();
  const out = [];
  for (const date of [addDays(today(), -1), today()]) {
    for (const s of doseSlots(date)) {
      const at = new Date(`${date}T${s.time}:00`).getTime();
      if (at > now || at <= now - 12 * 3600e3) continue;
      const meds = s.meds.filter((m) => !doseLog(date, m.id, s.time));
      if (meds.length) out.push({ date, time: s.time, meds, mins: Math.floor((now - at) / 6e4) });
    }
  }
  return out;
}
const ago = (n) => (n < 1 ? 'ahora' : n < 60 ? `hace ${n} min` : `hace ${Math.floor(n / 60)} h${n % 60 >= 10 ? ' ' + (n % 60) + ' min' : ''}`);

/** Arriba en "Hoy": los remedios que ya tocaban y esperan que alguien los marque. */
function dueCard() {
  const due = dueDoses();
  if (!due.length) return '';
  const n = due.reduce((a, s) => a + s.meds.length, 0);
  return html`<div class="card doses due">
    <div class="due-head"><span class="li-ic c-med">${ic('pill')}</span>
      <div><b>${n === 1 ? 'Falta marcar 1 remedio' : `Faltan marcar ${n} remedios`}</b><small>Ya pasó la hora. Tócalos cuando se los den.</small></div></div>
    ${due.map((s) => html`<div class="slot ${s.mins >= 60 ? 'late' : ''}">
      <div class="slot-time">${s.date !== today() ? html`<small class="muted">ayer</small>` : ''}${s.time}<span class="tag ${s.mins >= 60 ? 'danger' : 'warn'}">${ago(s.mins)}</span></div>
      <div class="slot-meds">${s.meds.map((m) => doseBtn(s.date, m, s.time, null, !canEdit()))}
        ${s.meds.length > 1 && canEdit() ? html`<button class="btn soft sm" data-action="dose-all" data-date="${s.date}" data-time="${s.time}">${ic('check')} Marcar las ${s.meds.length} de las ${s.time}</button>` : ''}</div>
    </div>`)}
  </div>`;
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
      <div><h3>${done === total ? (isToday ? `¡${patientName()} tiene todo al día! 🎉` : 'Todas las dosis marcadas') : isToday ? 'Remedios de hoy' : 'Remedios de ese día'}</h3>
      <p class="muted">${done === total ? (isToday ? 'Todas las dosis marcadas.' : `Se marcaron las ${total} dosis.`) : isToday ? `Faltan ${total - done} dosis por marcar.` : `Quedaron ${total - done} de ${total} dosis sin marcar.`}</p></div>
    </div>
    ${slots.map((s) => {
      const allDone = s.meds.every((m) => find(m.id, s.time));
      const late = !allDone && (date < today() || (isToday && toMin(s.time) + 60 < now));
      return html`<div class="slot ${allDone ? 'done' : ''} ${late ? 'late' : ''}">
        <div class="slot-time">${s.time}${late && isToday ? html`<span class="tag danger">atrasada</span>` : ''}</div>
        <div class="slot-meds">${s.meds.map((m) => doseBtn(date, m, s.time, find(m.id, s.time), !canEdit() || logs))}</div>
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
  const remCount = pendingReminders().filter((r) => ['late', 'soon'].includes(remStatus(r).key)).length;
  return {
    title: 'Hoy', root: true,
    actions: html`<a class="icon-btn badge-btn" href="#/recordatorios" aria-label="Recordatorios${remCount ? `, ${remCount} pendientes pronto` : ''}">${ic('bell')}${remCount ? html`<span class="badge">${remCount}</span>` : ''}</a>`,
    body: html`
      <div class="hello">
        <p class="muted hello-date">${fmt(today(), { long: true })}${licText()}</p>
        <div class="hello-row">
          <div class="grow"><h1>${greeting()}${name ? `, ${name}` : ''}</h1>
          <p class="lead">Así va el cuidado de <b>${patientName()}</b> hoy.</p>
          <p class="carino">${carino()}</p></div>
          ${patientAvatar(76, { tap: true, cls: 'hello-photo' })}
        </div>
      </div>
      ${quickBar()}
      ${dueCard()}
      ${al.length ? html`<div class="alerts">${al.map((a) => html`<a class="alert ${a.level}" href="${a.href}">${ic(a.icon)}<span><b>${a.title}</b><small>${a.text}</small></span>${ic('chev', 'chev')}</a>`)}</div>` : ''}
      ${askCards({ home: true })}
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
  async 'dose-all'(el) {
    const { date, time } = el.dataset;
    const slot = dueDoses().find((s) => s.date === date && s.time === time);
    if (!slot) return;
    el.disabled = true;
    const ids = [];
    try {
      for (const m of slot.meds) {
        const id = doseId(date, m.id, time);
        await db.set('doseLogs', id, { date, medId: m.id, time, status: 'taken', at: Date.now(), byName: state.user?.name || '' });
        ids.push(id);
      }
      if (navigator.vibrate) navigator.vibrate(15);
      toast(`Marcados los remedios de las ${time}`, { undo: () => Promise.all(ids.map((id) => db.remove('doseLogs', id))) });
    } catch (e) { el.disabled = false; toast('No se pudo guardar', { kind: 'error' }); }
  },
  'quick-bp': () => quickLog('presion'),
  'quick-note': () => quickLog('nota'),
  'quick-log': (el) => quickLog(el.dataset.type),
  'quick-more': () => quickMore(),
  'pt-love'(el) {
    hearts(el);
    if (navigator.vibrate) navigator.vibrate([15, 40, 15]);
    toast(CARINO[Math.floor(Math.random() * CARINO.length)](patientName()));
  },
  'quick-session'() {
    const active = state.therapies.filter((t) => t.active !== false);
    if (!active.length) return toast('Primero agrega una terapia en la pestaña Terapias');
    newSession(active.length === 1 ? active[0].id : null);
  },
  'quick-appt': () => editAppointment(),
});
