// Pagos a terapeutas particulares: visitas de cada ciclo de pago y cuánto se les debe.
import { html, ic, empty, money, initials } from '../ui.js';
import { state, canEdit } from '../store.js';
import { fmt, DAYS_SHORT, parse } from '../dates.js';
import { therapyWho, cycleOf, cycleLabel, cyclesOf, visitSummary, isPaidTherapy } from '../domain.js';
import { cycleWord, cycleName } from './therapies.js';

const dayChip = (s) => html`<span class="vday ${s.paid ? 'paid' : ''}" title="${s.paid ? 'Pagada' : 'Por pagar'}">${DAYS_SHORT[parse(s.date).getDay()]} ${Number(s.date.slice(8))}</span>`;

/** Tarjeta de una terapeuta: ciclo actual, días que vino y lo que se le debe (incluye ciclos anteriores sin pagar). */
export function payCard(t, { link = true } = {}) {
  const cur = cycleOf(t);
  const v = visitSummary(t, cur);
  const owedOld = cyclesOf(t).filter((c) => c.start < cur.start).map((c) => ({ c, v: visitSummary(t, c) })).filter((x) => x.v.owed);
  const all = visitSummary(t);
  const lastPaid = all.done.filter((s) => s.paid && s.paidAt).map((s) => s.paidAt).sort().pop();
  return html`<div class="card pay-card ${t.active === false ? 'inactive' : ''}">
    <div class="row-between">
      <a class="row" href="#/terapia/${t.id}"><span class="avatar c-ther">${initials(therapyWho(t) || t.type)}</span>
        <div><h3>${therapyWho(t) || t.type}</h3><p class="muted small">${t.type} · ${money(t.fee)} por visita</p></div></a>
      ${canEdit() ? html`<span class="row"><button class="chip-btn" data-action="ther-periods" data-id="${t.id}">${ic('calendar')} Ciclos</button><button class="icon-btn sm" data-action="ther-edit" data-id="${t.id}" aria-label="Editar contratación">${ic('edit')}</button></span>` : ''}
    </div>
    <p class="small muted mt">Ciclo ${cycleWord(t) === 'este mes' ? 'del mes' : 'actual'}: <b>${cycleLabel(cur)}</b></p>
    <div class="month-sum four">
      <div><b>${v.done.length}</b><small>${v.done.length === 1 ? 'visita' : 'visitas'}</small></div>
      <div><b>${money(v.total)}</b><small>total ${cycleWord(t)}</small></div>
      <div class="${v.owed ? 'warn' : 'ok'}"><b>${money(v.owed)}</b><small>por pagar ${cycleWord(t)}</small></div>
      <div><b>${v.missed.length}</b><small>canceladas</small></div>
    </div>
    ${v.done.length ? html`<div class="vdays">${v.done.map(dayChip)}</div>` : html`<p class="muted small">Todavía no hay visitas registradas en este ciclo.</p>`}
    ${canEdit() && v.unpaid.length ? html`<button class="btn soft sm mt" data-action="ther-paycycle" data-id="${t.id}" data-start="${cur.start}" data-end="${cur.end}">${ic('wallet')} Pagué este ciclo (${money(v.owed)})</button>` : ''}
    ${owedOld.map(({ c, v: o }) => html`<div class="callout warn pay-old">
      <p><b>Falta pagar ${cycleName(t, c)}:</b> ${o.unpaid.length} ${o.unpaid.length === 1 ? 'visita' : 'visitas'}, ${money(o.owed)}</p>
      ${canEdit() ? html`<button class="btn soft sm" data-action="ther-paycycle" data-id="${t.id}" data-start="${c.start}" data-end="${c.end}">${ic('wallet')} Pagado</button>` : ''}
    </div>`)}
    <p class="muted small mt">${lastPaid ? `Último pago anotado: ${fmt(lastPaid)} · ` : all.done.some((s) => s.paid) ? '' : 'Aún no hay pagos anotados · '}${link ? html`<a class="link" href="#/terapia/${t.id}">Ver todas las visitas</a>` : ''}</p>
  </div>`;
}

export function render() {
  const list = state.therapies.filter(isPaidTherapy).sort((a, b) => (a.active === false) - (b.active === false) || (therapyWho(a) || '').localeCompare(therapyWho(b) || ''));
  const owed = list.reduce((a, t) => a + visitSummary(t).owed, 0);
  const cur = list.filter((t) => t.active !== false).reduce((a, t) => a + visitSummary(t, cycleOf(t)).total, 0);
  return {
    title: 'Pagos a terapeutas', back: '#/terapias',
    body: html`
      ${!list.length ? html`<div class="card">${empty('wallet', 'Sin terapeutas particulares', 'En Terapias, edita a cada terapeuta que pagan ustedes y anota el valor por visita y el día en que empieza su ciclo de pago (por ejemplo, del 15 al 14). Aquí verás cuántas veces vino y cuánto se le debe.', html`<a class="btn primary" href="#/terapias">Ir a Terapias</a>`)}</div>` : html`
      <div class="card pay-total"><div class="month-sum">
        <div class="${owed ? 'warn' : 'ok'}"><b>${money(owed)}</b><small>por pagar en total</small></div>
        <div><b>${money(cur)}</b><small>suma de los ciclos en curso</small></div>
      </div></div>
      <p class="muted small">Cada visita marcada como "realizada" en Terapias suma su valor. Al pagar, toca "Pagué este ciclo".</p>
      <div class="stack">${list.map((t) => payCard(t))}</div>`}
    `,
  };
}

