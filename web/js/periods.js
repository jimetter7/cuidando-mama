// Selector visual de intervalos (ciclos de pago) en un calendario: se toca el primer y el último día de cada uno.
import { html, ic, openSheet, toast } from './ui.js';
import { today, addDays, weekday, monthLabel, diffDays, fmt, DAYS_SHORT } from './dates.js';
import { cleanPeriods, periodCycle } from './domain.js';

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const shiftMonth = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const len = (p) => diffDays(p.start, p.end) + 1;
const rangeText = (p) => `${fmt(p.start, { weekday: false })} – ${fmt(p.end, { weekday: false })}`;

/** Resumen corto de los intervalos (para el formulario). */
export function periodsSummary(list) {
  const P = cleanPeriods(list);
  if (!P.length) return html`<p class="muted small">Todavía no eliges ningún intervalo.</p>`;
  return html`<div class="period-chips">${P.map((p, i) => html`<span class="period-chip p${i % 2}">${rangeText(p)} <small>${len(p)} días</small></span>`)}</div>`;
}

/**
 * Abre el calendario para elegir intervalos. Devuelve una promesa con la lista nueva,
 * o null si se cerró sin guardar.
 */
export function pickPeriods({ periods = [], title = 'Intervalos de pago' } = {}) {
  let P = cleanPeriods(periods).map((p) => ({ start: p.start, end: p.end }));
  let pending = null; // primer día tocado, esperando el último
  let month = (P.length ? P[P.length - 1].start : today()).slice(0, 7);
  let result = null;

  const body = () => {
    const first = `${month}-01`;
    const start = addDays(first, -((weekday(first) + 6) % 7));
    const next = `${shiftMonth(month, 1)}-01`;
    const weeks = Math.ceil((diffDays(start, next)) / 7);
    const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
    const cell = (d) => {
      const c = periodCycle(P, d);
      const chosen = c && c.idx >= 0;
      const cls = [
        d.slice(0, 7) !== month ? 'other' : '',
        d === today() ? 'today' : '',
        chosen ? `in p${c.idx % 2}` : c ? 'auto' : '',
        c && d === c.start ? 'ps' : '', c && d === c.end ? 'pe' : '',
        pending === d ? 'pending' : '',
      ].filter(Boolean).join(' ');
      return html`<button type="button" class="pk-day ${cls}" data-day="${d}">${Number(d.slice(8))}</button>`;
    };
    return html`
      <p class="muted small">${pending ? html`Ahora toca el <b>último día</b> del intervalo que empieza el ${fmt(pending, { weekday: false })} (o el mismo día si dura 1 día).` : html`Toca el <b>primer día</b> y luego el <b>último día</b> de cada intervalo. Puedes elegir varios y de distinto largo.`}</p>
      <div class="pk-bar">
        <button type="button" class="icon-btn" data-mv="-1" aria-label="Mes anterior">${ic('back')}</button>
        <b>${monthLabel(month)}</b>
        <button type="button" class="icon-btn" data-mv="1" aria-label="Mes siguiente">${ic('chev')}</button>
      </div>
      <div class="pk-head">${WEEK.map((d) => html`<span>${DAYS_SHORT[d]}</span>`)}</div>
      <div class="pk-grid">${days.map(cell)}</div>
      <div class="pk-legend"><span><i class="p0"></i>Elegidos</span><span><i class="auto"></i>Calculados solos (siguen el largo del más cercano)</span></div>
      ${P.length ? html`<div class="pk-list">${P.map((p, i) => html`<div class="pk-item"><i class="p${i % 2}"></i><span><b>${rangeText(p)}</b><small>${len(p)} días</small></span>
        <button type="button" class="icon-btn sm" data-rm="${i}" aria-label="Quitar intervalo">${ic('x')}</button></div>`)}</div>` : ''}`;
  };

  return new Promise((resolve) => {
    openSheet({
      title, body: body(),
      footer: html`<button class="btn ghost" data-clear>Borrar todos</button><span class="grow"></span><button class="btn primary" data-ok>Listo</button>`,
      onMount(el, close) {
        const paint = () => { el.querySelector('.sheet-body').innerHTML = body().s; };
        el.querySelector('.sheet-body').addEventListener('click', (e) => {
          const mv = e.target.closest('[data-mv]');
          if (mv) { month = shiftMonth(month, Number(mv.dataset.mv)); return paint(); }
          const rm = e.target.closest('[data-rm]');
          if (rm) { P.splice(Number(rm.dataset.rm), 1); return paint(); }
          const day = e.target.closest('[data-day]')?.dataset.day;
          if (!day) return;
          if (!pending) {
            if (P.some((p) => p.start <= day && p.end >= day)) return toast('Ese día ya está en un intervalo. Quítalo abajo si quieres cambiarlo.');
            pending = day; return paint();
          }
          const p = { start: pending < day ? pending : day, end: pending < day ? day : pending };
          if (P.some((x) => x.start <= p.end && x.end >= p.start)) { toast('Se cruza con otro intervalo', { kind: 'error' }); return; }
          P = cleanPeriods([...P, p]); pending = null;
          if (navigator.vibrate) navigator.vibrate(15);
          paint();
        });
        el.querySelector('[data-clear]').onclick = () => { P = []; pending = null; paint(); };
        el.querySelector('[data-ok]').onclick = async () => {
          if (pending) { P = cleanPeriods([...P, { start: pending, end: pending }]); pending = null; }
          result = P; await close();
        };
      },
      onClose() { resolve(result); },
    });
  });
}
