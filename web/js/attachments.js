// Fotos de recetas, órdenes y resultados. Se comprimen y se guardan en la base de datos
// (así no se necesita el plan pago de Firebase Storage).
import { html, ic, openSheet, toast, confirmSheet, registerActions, esc } from './ui.js';
import { db, canEdit } from './store.js';

const MAX_BYTES = 900 * 1024; // límite de un documento de Firestore ≈ 1 MB

function readAsDataURL(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
}

async function compressImage(file, maxSide = 1600, quality = 0.72) {
  const bmp = await createImageBitmap(file).catch(() => null);
  let img = bmp;
  if (!img) {
    img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  }
  const w0 = img.width, h0 = img.height;
  for (let side = maxSide, q = quality; side >= 640; side = Math.round(side * 0.8), q = Math.max(0.5, q - 0.06)) {
    const s = Math.min(1, side / Math.max(w0, h0));
    const c = document.createElement('canvas');
    c.width = Math.round(w0 * s); c.height = Math.round(h0 * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if (url.length * 0.75 < MAX_BYTES) return url;
  }
  throw new Error('La imagen es demasiado grande');
}

export async function saveFiles(files, parentType, parentId) {
  let ok = 0;
  for (const f of files) {
    try {
      let dataUrl;
      if (f.type.startsWith('image/')) dataUrl = await compressImage(f);
      else if (f.type === 'application/pdf') {
        if (f.size > MAX_BYTES) { toast(`"${f.name}" pesa más de 900 KB. Sácale una foto en su lugar.`, { kind: 'error' }); continue; }
        dataUrl = await readAsDataURL(f);
      } else continue;
      await db.add('attachments', { parentType, parentId, name: f.name || 'foto.jpg', mime: dataUrl.slice(5, dataUrl.indexOf(';')), dataUrl });
      ok++;
    } catch (e) { console.error(e); toast(`No se pudo adjuntar "${f.name}"`, { kind: 'error' }); }
  }
  if (ok) toast(ok === 1 ? 'Adjunto guardado' : `${ok} adjuntos guardados`);
}

export async function deleteAttachmentsOf(parentId) {
  for (const a of await db.query('attachments', 'parentId', parentId)) await db.remove('attachments', a.id);
}

// Sección "Adjuntos" para las fichas de detalle. Se carga aparte para no hacer pesada la app.
const cache = new Map();
export function attachmentsBlock(parentType, parentId) {
  setTimeout(() => load(parentType, parentId), 0);
  return html`<div class="att" data-att="${parentId}" data-att-type="${parentType}">
    <div class="thumbs"><div class="thumb skeleton"></div></div>
    ${canEdit() ? html`<label class="add-row file-add">${ic('camera')} Agregar foto o PDF
      <input type="file" accept="image/*,application/pdf" multiple hidden data-att-input /></label>` : ''}
  </div>`;
}

async function load(parentType, parentId, force = false) {
  const box = document.querySelector(`[data-att="${parentId}"]`);
  if (!box) return;
  parentType = parentType || box.dataset.attType;
  let list = !force && cache.get(parentId);
  if (!list) { list = await db.query('attachments', 'parentId', parentId); cache.set(parentId, list); }
  const th = box.querySelector('.thumbs');
  th.innerHTML = list.length
    ? list.map((a) => `<button class="thumb" data-action="att-open" data-id="${a.id}" data-parent="${parentId}">${a.mime?.startsWith('image/') ? `<img src="${a.dataUrl}" alt="${esc(a.name)}" loading="lazy">` : '<span class="pdf">PDF</span>'}</button>`).join('')
    : '<p class="muted small">Sin adjuntos todavía.</p>';
  const input = box.querySelector('[data-att-input]');
  if (input && !input.dataset.bound) {
    input.dataset.bound = 1;
    input.addEventListener('change', async () => {
      const files = [...input.files]; input.value = '';
      th.insertAdjacentHTML('beforeend', '<div class="thumb skeleton"></div>');
      await saveFiles(files, parentType, parentId);
      load(parentType, parentId, true);
    });
  }
}

registerActions({
  'att-open'(el) {
    const a = (cache.get(el.dataset.parent) || []).find((x) => x.id === el.dataset.id);
    if (!a) return;
    const isImg = a.mime?.startsWith('image/');
    openSheet({
      title: a.name || 'Adjunto', wide: true,
      body: isImg ? html`<img class="viewer" src="${a.dataUrl}" alt="">` : html`<p>Documento PDF.</p>`,
      footer: html`${canEdit() ? html`<button class="btn ghost danger-text" data-del>${ic('trash')} Eliminar</button>` : ''}<span class="grow"></span>
        <a class="btn primary" href="${a.dataUrl}" download="${a.name || 'adjunto'}">${ic('download')} Descargar</a>`,
      onMount(sheet, close) {
        sheet.querySelector('[data-del]')?.addEventListener('click', async () => {
          if (!(await confirmSheet({ title: 'Eliminar adjunto', message: 'Esta acción no se puede deshacer.', ok: 'Eliminar', danger: true }))) return;
          await db.remove('attachments', a.id);
          await close();
          load('', el.dataset.parent, true);
        });
      },
    });
  },
});
