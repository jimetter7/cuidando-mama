import { icon } from './icons.js';

// ---------- Plantillas HTML seguras ----------
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function fmtVal(v) {
  if (v == null || v === false || v === true) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(fmtVal).join('');
  return esc(v);
}
export function html(strings, ...vals) {
  let out = strings[0];
  for (let i = 0; i < vals.length; i++) out += fmtVal(vals[i]) + strings[i + 1];
  return new Raw(out);
}
export const ic = (name, cls) => raw(icon(name, cls));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- Acciones (clics delegados con data-action) ----------
const actions = {};
export function registerActions(map) { Object.assign(actions, map); }
document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (fn) { ev.preventDefault(); fn(el, ev); }
});

// ---------- Mantener apretado (long press) ----------
// onLongPress(selector, fn): al mantener el dedo ~0,5 s sobre un elemento que calce, llama fn(el)
// y se anula el toque normal que vendría después.
const lpHandlers = [];
export function onLongPress(selector, fn) { lpHandlers.push([selector, fn]); }
let lp = null, lpFired = false;
const lpCancel = () => { if (lp) { clearTimeout(lp.t); lp = null; } };
document.addEventListener('pointerdown', (e) => {
  lpFired = false; lpCancel();
  if (e.button > 0) return;
  const h = lpHandlers.find(([s]) => e.target.closest(s));
  if (!h) return;
  const el = e.target.closest(h[0]);
  el.classList.add('pressing');
  lp = { x: e.clientX, y: e.clientY, el, t: setTimeout(() => { el.classList.remove('pressing'); lp = null; lpFired = true; if (navigator.vibrate) navigator.vibrate(25); h[1](el); }, 480) };
});
const lpEnd = () => { lp?.el.classList.remove('pressing'); lpCancel(); };
document.addEventListener('pointerup', lpEnd);
document.addEventListener('pointercancel', lpEnd);
document.addEventListener('pointermove', (e) => { if (lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10) lpEnd(); });
document.addEventListener('click', (e) => { if (lpFired) { lpFired = false; e.stopPropagation(); e.preventDefault(); } }, true);
document.addEventListener('contextmenu', (e) => { if (lpHandlers.some(([s]) => e.target.closest(s))) e.preventDefault(); });

export const go = (hash) => { if (location.hash !== hash) location.hash = hash; };

// ---------- Avisos breves ----------
export function toast(msg, { undo, kind = '' } = {}) {
  const root = $('#toast-root');
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button class="toast-btn">Deshacer</button>' : ''}`;
  root.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  const close = () => { t.classList.remove('show'); setTimeout(() => t.remove(), 250); };
  if (undo) t.querySelector('button').onclick = () => { undo(); close(); };
  setTimeout(close, undo ? 5000 : 2600);
}

// ---------- Hojas inferiores (modales) ----------
let sheetStack = [];
export function openSheet({ title, body, footer, onMount, wide = false, onClose }) {
  const root = $('#sheet-root');
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-backdrop"></div>
    <div class="sheet ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title || '')}">
      <div class="sheet-grip"></div>
      <header class="sheet-head">
        <h2>${esc(title || '')}</h2>
        <button class="icon-btn" data-close aria-label="Cerrar">${icon('x')}</button>
      </header>
      <div class="sheet-body">${body instanceof Raw ? body.s : body || ''}</div>
      ${footer ? `<footer class="sheet-foot">${footer instanceof Raw ? footer.s : footer}</footer>` : ''}
    </div>`;
  root.appendChild(wrap);
  document.body.classList.add('no-scroll');
  const entry = { wrap, onClose };
  sheetStack.push(entry);
  history.pushState({ sheet: sheetStack.length }, '');
  const close = () => closeTop();
  wrap.querySelector('.sheet-backdrop').onclick = close;
  wrap.querySelector('[data-close]').onclick = close;
  requestAnimationFrame(() => wrap.classList.add('open'));
  onMount?.(wrap.querySelector('.sheet'), close);
  return { el: wrap.querySelector('.sheet'), close };
}
function removeSheet(entry) {
  entry.wrap.classList.remove('open');
  setTimeout(() => entry.wrap.remove(), 260);
  entry.onClose?.();
  if (!sheetStack.length) document.body.classList.remove('no-scroll');
}
let pendingClose = [];
// Cierra la hoja de arriba. Devuelve una promesa que se cumple cuando ya cerró
// (útil antes de navegar a otra pantalla).
export function closeTop() {
  if (!sheetStack.length) return Promise.resolve();
  return new Promise((res) => { pendingClose.push(res); history.back(); });
}
export function closeAllSheets() { while (sheetStack.length) removeSheet(sheetStack.pop()); }
window.addEventListener('popstate', () => {
  if (sheetStack.length) removeSheet(sheetStack.pop());
  const p = pendingClose; pendingClose = []; p.forEach((r) => r());
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTop(); });

export function confirmSheet({ title, message, ok = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    openSheet({
      title,
      body: html`<p class="muted">${message}</p>`,
      footer: html`<button class="btn ghost" data-no>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${ok}</button>`,
      onMount(el, close) {
        el.querySelector('[data-yes]').onclick = async () => { answered = true; await close(); resolve(true); };
        el.querySelector('[data-no]').onclick = () => close();
      },
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}

// ---------- Piezas visuales reutilizables ----------
export const initials = (name = '?') => name.trim().split(/\s+/).filter((w) => !/^(dr|dra|sr|sra)\.?$/i.test(w)).map((w) => w.replace(/[^\p{L}]/gu, '')).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';

export function empty(iconName, title, text, btn) {
  return html`<div class="empty">
    <div class="empty-ic">${ic(iconName)}</div>
    <h3>${title}</h3>
    ${text ? html`<p>${text}</p>` : ''}
    ${btn || ''}
  </div>`;
}

export function section(title, content, extra = '') {
  return html`<section class="sec"><div class="sec-head"><h2>${title}</h2>${extra}</div>${content}</section>`;
}

export const money = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CL');

export function phoneLinks(phone) {
  if (!phone) return '';
  const digits = phone.replace(/[^\d+]/g, '');
  const wa = digits.replace(/^\+/, '').replace(/^9(\d{8})$/, '569$1');
  return html`<a class="chip-btn" href="tel:${digits}">${ic('phone')} Llamar</a>
    <a class="chip-btn" href="https://wa.me/${wa}" target="_blank" rel="noopener">${ic('chat')} WhatsApp</a>`;
}
