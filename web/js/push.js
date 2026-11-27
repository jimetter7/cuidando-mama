// Notificaciones push: registra este dispositivo para recibir los avisos del robot.
import { state, db } from './store.js';

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function pushSupport() {
  if (!('serviceWorker' in navigator)) return { ok: false, why: 'Este navegador no permite notificaciones.' };
  if (isIOS() && !isStandalone()) return { ok: false, why: 'En iPhone primero instala la app: botón Compartir → "Agregar a pantalla de inicio", y ábrela desde ese ícono.' };
  if (!('Notification' in window) || !('PushManager' in window)) return { ok: false, why: 'Este navegador no permite notificaciones push. Usa Chrome en Android o Safari (iOS 16.4+).' };
  return { ok: true };
}

export const permission = () => ('Notification' in window ? Notification.permission : 'unsupported');

async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

const LS = 'mama-push-token';

export async function enablePush() {
  const sup = pushSupport();
  if (!sup.ok) throw new Error(sup.why);
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('No diste permiso para notificaciones. Actívalo en la configuración del navegador para este sitio.');
  const reg = await navigator.serviceWorker.ready;
  if (state.backend.kind === 'local') {
    await reg.showNotification('¡Listo! 🔔', { body: 'Así se verán los recordatorios (modo demo).', icon: './icons/icon-192.png' });
    localStorage.setItem(LS, 'demo');
    return;
  }
  const cfg = self.APP_CONFIG;
  if (!cfg.vapidKey) throw new Error('Falta la "vapidKey" en config.js (ver README).');
  const { firebaseApp, CDN_BASE } = await import('./backend-firebase.js');
  const M = await import(`${CDN_BASE}/firebase-messaging.js`);
  if (!(await M.isSupported())) throw new Error('Este navegador no es compatible con Firebase Messaging.');
  const messaging = M.getMessaging(firebaseApp());
  const token = await M.getToken(messaging, { vapidKey: cfg.vapidKey, serviceWorkerRegistration: reg });
  if (!token) throw new Error('No se obtuvo el token de notificaciones.');
  const id = await sha(token);
  await db.set('pushTokens', id, { token, uid: state.user.uid, email: state.user.email, ua: navigator.userAgent.slice(0, 160), platform: isIOS() ? 'ios' : /android/i.test(navigator.userAgent) ? 'android' : 'web' }, { merge: true });
  localStorage.setItem(LS, id);
}

export async function disablePush() {
  const id = localStorage.getItem(LS);
  if (id && id !== 'demo' && state.backend.kind !== 'local') await db.remove('pushTokens', id).catch(() => {});
  localStorage.removeItem(LS);
}

export const pushEnabledHere = () => !!localStorage.getItem(LS) && permission() === 'granted';

export async function testPush() {
  const reg = await navigator.serviceWorker.ready;
  await reg.showNotification('Prueba de aviso 🔔', { body: 'Si ves esto, este dispositivo puede mostrar notificaciones.', icon: './icons/icon-192.png', tag: 'test' });
}

// Si el token cambió (pasa a veces), se re-registra en silencio al abrir la app.
export async function refreshPushToken() {
  if (pushEnabledHere() && state.backend.kind !== 'local') { try { await enablePush(); } catch (e) { console.warn('push refresh', e); } }
}
