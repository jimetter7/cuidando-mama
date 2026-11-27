import { html, ic, registerActions, toast, section, confirmSheet, initials } from '../ui.js';
import { state, db, isAdmin } from '../store.js';
import { formSheet } from '../forms.js';

export const ROLES = {
  admin: { label: 'Administrador/a', desc: 'Ve y edita todo, y administra los usuarios.' },
  editor: { label: 'Editor/a', desc: 'Ve y edita todo (remedios, citas, terapias…).' },
  viewer: { label: 'Solo lectura', desc: 'Puede ver todo y recibir avisos, pero no modificar.' },
};

const fields = (isNew) => [
  ...(isNew ? [{ name: 'email', label: 'Correo Gmail', type: 'email', required: true, placeholder: 'nombre@gmail.com', hint: 'Debe ser la cuenta Google con la que esa persona va a ingresar.' }] : []),
  { name: 'name', label: 'Nombre', required: true, placeholder: 'Ej. Caro (hermana)' },
  { name: 'role', label: 'Permiso', type: 'chips', required: true, default: 'editor', options: Object.entries(ROLES).map(([value, r]) => ({ value, label: r.label })) },
  { name: 'relation', label: 'Relación', placeholder: 'Ej. Hija, cuidadora, sobrino' },
];

function editMember(m) {
  formSheet({
    title: m ? 'Editar usuario' : 'Invitar usuario', fields: fields(!m), values: m || {},
    saveLabel: m ? 'Guardar' : 'Invitar',
    async onSave(v) {
      const email = (m?.id || v.email).toLowerCase().trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Correo no válido');
      if (m && m.id === state.user.email && v.role !== 'admin' && state.members.filter((x) => x.role === 'admin').length < 2) throw new Error('Debe quedar al menos un administrador');
      const { email: _e, ...rest } = v;
      await db.set('members', email, { ...rest, email }, { merge: true });
      toast(m ? 'Usuario actualizado' : 'Usuario invitado. Comparte el enlace de la app.');
    },
    onDelete: m && m.id !== state.user.email && (async () => {
      if (!(await confirmSheet({ title: `Quitar acceso a ${m.name || m.id}`, message: 'Ya no podrá ver ni editar la información.', ok: 'Quitar acceso', danger: true }))) return false;
      await db.remove('members', m.id); toast('Acceso quitado'); return true;
    }),
  });
}

export function render() {
  const list = [...state.members].sort((a, b) => Object.keys(ROLES).indexOf(a.role) - Object.keys(ROLES).indexOf(b.role) || (a.name || '').localeCompare(b.name || ''));
  const url = location.href.split('#')[0];
  return {
    title: 'Usuarios', back: '#/mas',
    fab: isAdmin() ? { action: 'member-new', label: 'Invitar' } : null,
    body: html`
      <p class="lead">Las personas que agregues entran con su cuenta Google y ven todo en tiempo real.</p>
      <div class="card list">${list.map((m) => html`<button class="li li-link" data-action="member-edit" data-id="${m.id}" ${!isAdmin() ? 'disabled' : ''}>
        <span class="avatar">${initials(m.name || m.id)}</span>
        <span class="li-main"><b>${m.name || m.id}${m.id === state.user.email ? ' (tú)' : ''}</b><small>${m.id}${m.relation ? ' · ' + m.relation : ''}</small></span>
        <span class="tag ${m.role === 'admin' ? 'info' : m.role === 'editor' ? 'ok' : ''}">${ROLES[m.role]?.label || m.role}</span>
      </button>`)}</div>
      ${section('Permisos', html`<div class="card kv">${Object.values(ROLES).map((r) => html`<div><span>${r.label}</span><b>${r.desc}</b></div>`)}</div>`)}
      ${isAdmin() ? section('Cómo invitar', html`<div class="card">
        <ol class="steps"><li>Toca <b>Invitar</b> y escribe su correo Gmail.</li><li>Envíale este enlace: <code class="copy" data-action="copy" data-text="${url}">${url}</code></li><li>Ingresa con Google y la instala en su celular (Ajustes → Instalar).</li></ol>
      </div>`) : ''}
    `,
  };
}

registerActions({
  'member-new': () => editMember(),
  'member-edit': (el) => isAdmin() && editMember(state.members.find((m) => m.id === el.dataset.id)),
  async copy(el) { try { await navigator.clipboard.writeText(el.dataset.text); toast('Enlace copiado'); } catch { toast(el.dataset.text); } },
});
