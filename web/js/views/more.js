import { html, ic, initials } from '../ui.js';
import { state, isAdmin, patientName } from '../store.js';
import { ROLES } from './users.js';
import { remStatus } from '../domain.js';

export function render() {
  const pend = state.exams.filter((e) => e.status === 'pendiente').length;
  const remPend = state.reminders.filter((r) => ['late', 'soon'].includes(remStatus(r).key)).length;
  const tiles = [
    { href: '#/recordatorios', icon: 'bell', c: 'rem', t: 'Recordatorios', s: remPend ? `${remPend} pendiente${remPend > 1 ? 's' : ''} pronto` : 'Licencias, trámites, pagos' },
    { href: '#/bitacora', icon: 'book', c: 'log', t: 'Bitácora', s: 'Presión, ánimo, avances' },
    { href: '#/ficha', icon: 'idcard', c: 'danger', t: 'Ficha de emergencia', s: 'Para urgencias, imprimible' },
    { href: '#/telefonos', icon: 'phone', c: 'rem', t: 'Agenda telefónica', s: 'Familia, salud, emergencias' },
    { href: '#/profesionales', icon: 'users', c: 'appt', t: 'Profesionales', s: `${state.professionals.filter((p) => p.kind !== 'contacto').length} registrados` },
    ...(state.therapies.some((t) => Number(t.fee) > 0) ? [{ href: '#/pagos', icon: 'wallet', c: 'ther', t: 'Pagos a terapeutas', s: 'Visitas y ciclos de pago' }] : []),
    { href: '#/citas/examenes', icon: 'flask', c: 'exam', t: 'Exámenes', s: pend ? `${pend} por agendar` : 'Órdenes y resultados' },
    { href: '#/usuarios', icon: 'users', c: 'med', t: 'Usuarios', s: isAdmin() ? 'Invitar y permisos' : 'Quién tiene acceso' },
    { href: '#/ajustes', icon: 'sliders', c: 'ther', t: 'Ajustes', s: 'Avisos, Calendar, instalar' },
  ];
  return {
    title: 'Más', root: true,
    body: html`
      <a class="card me" href="#/ajustes">
        ${state.user?.photo ? html`<img class="avatar lg" src="${state.user.photo}" alt="" referrerpolicy="no-referrer">` : html`<span class="avatar lg">${initials(state.user?.name || '?')}</span>`}
        <div><h3>${state.user?.name || ''}</h3><p class="muted small">${state.user?.email || ''}</p><span class="tag info">${ROLES[state.role]?.label}</span></div>
      </a>
      <div class="tiles">${tiles.map((t) => html`<a class="tile" href="${t.href}"><span class="tile-ic c-${t.c}">${ic(t.icon)}</span><b>${t.t}</b><small>${t.s}</small></a>`)}</div>
      <p class="muted small center">Cuidando a ${patientName()} · hecho con cariño 💚</p>
    `,
  };
}
