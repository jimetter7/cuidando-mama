// Constructor de formularios: describe los campos y obtén un formulario listo para celular.
import { html, raw, esc, ic, openSheet, toast } from './ui.js';
import { state, db } from './store.js';
import { DAYS_SHORT } from './dates.js';
import { pickPeriods, periodsSummary } from './periods.js';

const DAY_OPTS = [1, 2, 3, 4, 5, 6, 0];
let uid = 0;

function control(f, v) {
  const id = `f${++uid}`;
  const req = f.required ? 'required' : '';
  const ph = f.placeholder ? `placeholder="${esc(f.placeholder)}"` : '';
  switch (f.type) {
    case 'textarea':
      return html`<textarea id="${id}" name="${f.name}" rows="${f.rows || 3}" ${raw(ph)} ${raw(req)}>${v ?? ''}</textarea>`;
    case 'select':
      return html`<div class="select"><select id="${id}" name="${f.name}" ${raw(req)}>
        ${f.required ? '' : html`<option value="">—</option>`}
        ${f.options.map((o) => html`<option value="${o.value}" ${raw(String(o.value) === String(v ?? '') ? 'selected' : '')}>${o.label}</option>`)}
      </select></div>`;
    case 'chips':
      return html`<div class="chips" data-chips="${f.name}" role="radiogroup">
        ${f.options.map((o) => html`<button type="button" class="chip ${o.cls || ''} ${String(o.value) === String(v ?? '') ? 'on' : ''}" data-chip="${o.value}" role="radio" aria-checked="${String(o.value) === String(v ?? '')}">${o.label}</button>`)}
        <input type="hidden" name="${f.name}" value="${v ?? ''}" />
      </div>`;
    case 'toggle':
      return html`<label class="switch"><input type="checkbox" name="${f.name}" ${raw(v ? 'checked' : '')} /><span class="track"><span class="knob"></span></span><span class="switch-label">${f.text || ''}</span></label>`;
    case 'datalist': {
      const lid = `${id}-l`;
      return html`<input id="${id}" name="${f.name}" value="${v ?? ''}" list="${lid}" autocomplete="off" ${raw(ph)} ${raw(req)} />
        <datalist id="${lid}">${f.options.map((o) => html`<option value="${o}"></option>`)}</datalist>`;
    }
    case 'pro': {
      const list = state.professionals.filter((p) => p.kind !== 'contacto' || p.id === v).sort((a, b) => a.name.localeCompare(b.name));
      return html`<div class="select"><select id="${id}" name="${f.name}" data-pro>
          <option value="">— Sin asignar —</option>
          ${list.map((p) => html`<option value="${p.id}" ${raw(p.id === v ? 'selected' : '')}>${p.name}${p.specialty ? ' · ' + p.specialty : ''}</option>`)}
          <option value="__new">＋ Agregar profesional nuevo…</option>
        </select></div>
        <div class="newpro" hidden>
          <input name="${f.name}__name" placeholder="Nombre (ej. Dra. Carolina Muñoz)" />
          <div class="row2"><input name="${f.name}__spec" placeholder="Especialidad" value="${f.defaultSpecialty || ''}" />
          <input name="${f.name}__phone" type="tel" placeholder="Teléfono" /></div>
        </div>`;
    }
    case 'member': {
      return html`<div class="select"><select id="${id}" name="${f.name}">
        <option value="">—</option>
        ${state.members.map((m) => html`<option value="${m.id}" ${raw(m.id === v ? 'selected' : '')}>${m.name || m.id}</option>`)}
      </select></div>`;
    }
    case 'times':
      return html`<div class="multi" data-times="${f.name}">
        ${(v || []).map((t) => timeRow(t))}
        <button type="button" class="add-row" data-add-time>${ic('plus')} Agregar horario</button>
      </div>`;
    case 'slots':
      return html`<div class="multi" data-slots="${f.name}">
        ${(v || []).map((s) => slotRow(s))}
        <button type="button" class="add-row" data-add-slot>${ic('plus')} Agregar día</button>
      </div>`;
    case 'weekdays': {
      const sel = new Set((v || []).map(Number));
      return html`<div class="weekdays" data-weekdays="${f.name}" role="group">
        ${DAY_OPTS.map((d) => html`<button type="button" class="wd ${sel.has(d) ? 'on' : ''}" data-wd="${d}" aria-pressed="${sel.has(d) ? 'true' : 'false'}">${DAYS_SHORT[d]}</button>`)}
      </div>`;
    }
    case 'periods':
      return html`<div class="periods-field" data-periods="${f.name}">
        <input type="hidden" name="${f.name}" value="${JSON.stringify(v || [])}" />
        <div class="periods-sum">${periodsSummary(v || [])}</div>
        <button type="button" class="btn soft" data-pick-periods>${ic('calendar')} Elegir en el calendario</button>
      </div>`;
    case 'files':
      return html`<div class="files" data-files="${f.name}">
        <div class="thumbs"></div>
        <label class="add-row file-add">${ic('camera')} Agregar foto o PDF
          <input type="file" accept="image/*,application/pdf" multiple hidden />
        </label>
      </div>`;
    default:
      return html`<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${v ?? ''}" ${raw(ph)} ${raw(req)}
        ${raw(f.step ? `step="${f.step}"` : '')} ${raw(f.min != null ? `min="${f.min}"` : '')} ${raw(f.max != null ? `max="${f.max}"` : '')}
        ${raw(f.inputmode ? `inputmode="${f.inputmode}"` : '')} />`;
  }
}
const timeRow = (t = '') => html`<div class="mrow"><input type="time" value="${t}" required /><button type="button" class="icon-btn sm" data-del-row aria-label="Quitar">${ic('x')}</button></div>`;
const slotRow = (s = { day: 1, start: '', end: '' }) => html`<div class="mrow slot">
  <div class="select"><select>${DAY_OPTS.map((d) => html`<option value="${d}" ${raw(Number(s.day) === d ? 'selected' : '')}>${DAYS_SHORT[d]}</option>`)}</select></div>
  <input type="time" value="${s.start || ''}" aria-label="Desde" required /><span class="muted">a</span><input type="time" value="${s.end || ''}" aria-label="Hasta" />
  <button type="button" class="icon-btn sm" data-del-row aria-label="Quitar">${ic('x')}</button></div>`;

export function renderFields(fields, values = {}) {
  return html`${fields.map((f) => {
    if (f.type === 'heading') return html`<h3 class="form-h" data-field="${f.name || ''}">${f.label}</h3>`;
    if (f.type === 'note') return html`<p class="form-note" data-field="${f.name || ''}">${ic('info')} <span>${f.label}</span></p>`;
    const v = values[f.name] ?? (typeof f.default === 'function' ? f.default() : f.default);
    return html`<div class="field ${f.half ? 'half' : ''}" data-field="${f.name}">
      ${f.type !== 'toggle' ? html`<label>${f.label}${f.required ? html`<span class="req">*</span>` : ''}</label>` : ''}
      ${control(f, v)}
      ${f.hint ? html`<small class="hint">${f.hint}</small>` : ''}
    </div>`;
  })}`;
}

export function mountForm(form, fields) {
  const staged = {}; // archivos por campo
  const byName = Object.fromEntries(fields.filter((f) => f.name).map((f) => [f.name, f]));

  form.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-chip]');
    if (chip) {
      const box = chip.closest('[data-chips]');
      const input = box.querySelector('input');
      const already = chip.classList.contains('on');
      box.querySelectorAll('.chip').forEach((c) => { c.classList.remove('on'); c.setAttribute('aria-checked', 'false'); });
      if (!(already && !byName[box.dataset.chips]?.required)) { chip.classList.add('on'); chip.setAttribute('aria-checked', 'true'); input.value = chip.dataset.chip; }
      else input.value = '';
      refresh();
    }
    const wd = e.target.closest('[data-wd]');
    if (wd) { const on = wd.classList.toggle('on'); wd.setAttribute('aria-pressed', on ? 'true' : 'false'); refresh(); }
    if (e.target.closest('[data-add-time]')) { e.target.closest('[data-add-time]').insertAdjacentHTML('beforebegin', timeRow().s); }
    if (e.target.closest('[data-add-slot]')) {
      const btn = e.target.closest('[data-add-slot]');
      const prev = btn.parentElement.querySelectorAll('.mrow');
      const last = prev[prev.length - 1];
      const s = last ? { day: (Number(last.querySelector('select').value) % 7) + 1, start: last.querySelectorAll('input')[0].value, end: last.querySelectorAll('input')[1].value } : undefined;
      btn.insertAdjacentHTML('beforebegin', slotRow(s).s);
    }
    if (e.target.closest('[data-del-row]')) e.target.closest('.mrow').remove();
    const pp = e.target.closest('[data-pick-periods]');
    if (pp) {
      const box = pp.closest('[data-periods]');
      const input = box.querySelector('input');
      pickPeriods({ periods: JSON.parse(input.value || '[]'), title: byName[box.dataset.periods]?.label }).then((list) => {
        if (!list) return;
        input.value = JSON.stringify(list);
        box.querySelector('.periods-sum').innerHTML = periodsSummary(list).s;
        refresh();
      });
    }
    const rm = e.target.closest('[data-rm-file]');
    if (rm) { const box = rm.closest('[data-files]'); staged[box.dataset.files].splice(Number(rm.dataset.rmFile), 1); drawThumbs(box); }
  });
  form.addEventListener('change', (e) => {
    if (e.target.matches('[data-pro]')) e.target.closest('.field').querySelector('.newpro').hidden = e.target.value !== '__new';
    if (e.target.type === 'file') {
      const box = e.target.closest('[data-files]');
      (staged[box.dataset.files] ||= []).push(...e.target.files);
      e.target.value = '';
      drawThumbs(box);
    }
    refresh();
  });
  form.addEventListener('input', refresh);

  function drawThumbs(box) {
    const list = staged[box.dataset.files] || [];
    box.querySelector('.thumbs').innerHTML = list.map((f, i) => `<div class="thumb">${f.type.startsWith('image/') ? `<img src="${URL.createObjectURL(f)}" alt="">` : `<span class="pdf">PDF</span>`}<button type="button" data-rm-file="${i}" aria-label="Quitar">×</button></div>`).join('');
  }

  function read() {
    const fd = new FormData(form);
    const out = {};
    for (const f of fields) {
      if (!f.name || f.type === 'heading' || f.type === 'note') continue;
      if (f.type === 'toggle') out[f.name] = !!form.querySelector(`[name="${f.name}"]`)?.checked;
      else if (f.type === 'times') out[f.name] = [...form.querySelectorAll(`[data-times="${f.name}"] input`)].map((i) => i.value).filter(Boolean).sort();
      else if (f.type === 'slots') out[f.name] = [...form.querySelectorAll(`[data-slots="${f.name}"] .mrow`)].map((r) => { const [a, b] = r.querySelectorAll('input'); return { day: Number(r.querySelector('select').value), start: a.value, end: b.value }; }).filter((s) => s.start);
      else if (f.type === 'files') out[f.name] = staged[f.name] || [];
      else if (f.type === 'periods') { try { out[f.name] = JSON.parse(form.querySelector(`[name="${f.name}"]`)?.value || '[]'); } catch { out[f.name] = []; } }
      else if (f.type === 'weekdays') out[f.name] = [...form.querySelectorAll(`[data-weekdays="${f.name}"] .wd.on`)].map((b) => Number(b.dataset.wd));
      else if (f.type === 'number') { const v = fd.get(f.name); out[f.name] = v === '' || v == null ? null : Number(v); }
      else if (f.type === 'pro') {
        const v = fd.get(f.name);
        out[f.name] = v === '__new' ? { __new: { name: (fd.get(`${f.name}__name`) || '').trim(), specialty: (fd.get(`${f.name}__spec`) || '').trim(), phone: (fd.get(`${f.name}__phone`) || '').trim() } } : v || '';
      } else out[f.name] = (fd.get(f.name) ?? '').toString().trim();
    }
    return out;
  }
  function refresh() {
    const v = read();
    for (const f of fields) {
      if (!f.showIf) continue;
      const el = form.querySelector(`[data-field="${f.name}"]`);
      if (el) el.hidden = !f.showIf(v);
    }
  }
  function validate() {
    const v = read();
    for (const f of fields) {
      const el = form.querySelector(`[data-field="${f.name}"]`);
      if (!f.required || (el && el.hidden)) continue;
      const val = v[f.name];
      if (val == null || val === '' || (Array.isArray(val) && !val.length)) {
        el?.classList.add('invalid'); el?.querySelector('input,select,textarea')?.focus();
        toast(`Falta completar: ${f.label}`, { kind: 'error' });
        return false;
      }
      el?.classList.remove('invalid');
    }
    return true;
  }
  refresh();
  return { read, validate };
}

// Crea los profesionales nuevos escritos dentro del formulario y deja su id.
export async function resolvePros(values) {
  for (const [k, v] of Object.entries(values)) {
    if (v && typeof v === 'object' && v.__new) {
      if (!v.__new.name) { values[k] = ''; continue; }
      values[k] = await db.add('professionals', v.__new);
    }
  }
  return values;
}

/**
 * Abre un formulario en hoja inferior.
 * onSave(values) debe guardar; si lanza error se muestra y no se cierra.
 */
export function formSheet({ title, fields, values = {}, onSave, onDelete, saveLabel = 'Guardar' }) {
  openSheet({
    title,
    body: html`<form class="form" novalidate>${renderFields(fields, values)}</form>`,
    footer: html`${onDelete ? html`<button class="btn ghost danger-text" data-del>${ic('trash')} Eliminar</button>` : ''}<span class="grow"></span><button class="btn primary" data-save>${saveLabel}</button>`,
    onMount(el, close) {
      const form = el.querySelector('form');
      const api = mountForm(form, fields);
      const save = async () => {
        if (!api.validate()) return;
        const btn = el.querySelector('[data-save]');
        btn.disabled = true; btn.classList.add('loading');
        try {
          const v = await resolvePros(api.read());
          const after = await onSave(v);
          await close();
          after?.();
        } catch (e) {
          console.error(e); toast('No se pudo guardar: ' + (e.message || e), { kind: 'error' });
          btn.disabled = false; btn.classList.remove('loading');
        }
      };
      el.querySelector('[data-save]').onclick = save;
      form.addEventListener('submit', (e) => { e.preventDefault(); save(); });
      el.querySelector('[data-del]')?.addEventListener('click', async () => { const r = await onDelete(); if (r) { await close(); if (typeof r === 'function') r(); } });
      if (matchMedia('(pointer: fine)').matches) setTimeout(() => form.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea')?.focus({ preventScroll: true }), 300);
    },
  });
}
