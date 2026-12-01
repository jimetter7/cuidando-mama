// Temas de color de la app (cada persona elige el suyo; se recuerda en el dispositivo y en su cuenta).
const KEY = 'cm-theme';

// Cada tema cambia el color principal y tiñe un poco el fondo. "bosque" es el original (sin cambios).
export const THEMES = {
  bosque: { label: 'Bosque', emoji: '🌿', sw: ['#2E6B5A', '#DCEBE4'] },
  lavanda: {
    label: 'Lavanda', emoji: '💜', sw: ['#6B4FA0', '#ECE4F7'],
    light: { primary: '#6B4FA0', 'primary-2': '#5A4089', 'primary-soft': '#ECE4F7', bg: '#F6F3FA', 'surface-2': '#EDE7F4', line: '#E2DAEC' },
    dark: { primary: '#B79CE8', 'primary-2': '#C7B1EF', 'primary-soft': '#2F2642', 'on-primary': '#1C1429', bg: '#16131B', surface: '#1F1B26', 'surface-2': '#292432', line: '#352E40' },
  },
  oceano: {
    label: 'Océano', emoji: '🌊', sw: ['#1F6390', '#DCEBF6'],
    light: { primary: '#1F6390', 'primary-2': '#185178', 'primary-soft': '#DCEBF6', bg: '#F2F6F9', 'surface-2': '#E6EEF4', line: '#D9E3EB' },
    dark: { primary: '#79B8E6', 'primary-2': '#93C7EC', 'primary-soft': '#1B3346', 'on-primary': '#0C1D2A', bg: '#11161B', surface: '#1A2128', 'surface-2': '#232C34', line: '#2E3943' },
  },
  durazno: {
    label: 'Durazno', emoji: '🍑', sw: ['#C0533A', '#FBE3DA'],
    light: { primary: '#B84E36', 'primary-2': '#9E422D', 'primary-soft': '#FBE3DA', bg: '#FBF4EF', 'surface-2': '#F5E9E1', line: '#ECDDD2' },
    dark: { primary: '#F0957C', 'primary-2': '#F4AB97', 'primary-soft': '#42261E', 'on-primary': '#2A140D', bg: '#1A1412', surface: '#241C19', 'surface-2': '#2E2521', line: '#3B2F2A' },
  },
  rosa: {
    label: 'Rosa', emoji: '🌸', sw: ['#B03F72', '#F8DDEA'],
    light: { primary: '#B03F72', 'primary-2': '#96345F', 'primary-soft': '#F8DDEA', bg: '#FBF3F6', 'surface-2': '#F5E7EE', line: '#EDD9E3' },
    dark: { primary: '#EE8DB8', 'primary-2': '#F2A6C8', 'primary-soft': '#42202F', 'on-primary': '#2A0F1B', bg: '#1A1316', surface: '#241B1F', 'surface-2': '#2E2429', line: '#3B2E34' },
  },
  girasol: {
    label: 'Girasol', emoji: '🌻', sw: ['#8A6410', '#F8EBC9'],
    light: { primary: '#8A6410', 'primary-2': '#74540D', 'primary-soft': '#F8EBC9', bg: '#FBF7EC', 'surface-2': '#F3ECDA', line: '#E9DFC8' },
    dark: { primary: '#E8BE5C', 'primary-2': '#EFCD7E', 'primary-soft': '#3D3118', 'on-primary': '#241A05', bg: '#18160F', surface: '#221F17', 'surface-2': '#2C2820', line: '#39342A' },
  },
  noche: {
    label: 'Noche', emoji: '🌙', sw: ['#4F5BD5', '#E3E6FA'],
    light: { primary: '#4652C4', 'primary-2': '#3A45A8', 'primary-soft': '#E3E6FA', bg: '#F3F4FA', 'surface-2': '#E8EAF5', line: '#DCDFEE' },
    dark: { primary: '#9AA4F5', 'primary-2': '#B1B9F8', 'primary-soft': '#262B4D', 'on-primary': '#121530', bg: '#111320', surface: '#1A1D2C', 'surface-2': '#232738', line: '#2E3346' },
  },
};
export const MODES = { auto: 'Automático', light: 'Claro', dark: 'Oscuro' };
const ALL_VARS = ['primary', 'primary-2', 'primary-soft', 'on-primary', 'bg', 'surface', 'surface-2', 'line'];

export function readTheme() {
  try { const t = JSON.parse(localStorage.getItem(KEY) || '{}'); return { theme: THEMES[t.theme] ? t.theme : 'bosque', mode: MODES[t.mode] ? t.mode : 'auto' }; }
  catch { return { theme: 'bosque', mode: 'auto' }; }
}

const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
export function applyTheme(t = readTheme()) {
  const root = document.documentElement;
  if (t.mode === 'auto') root.removeAttribute('data-mode'); else root.dataset.mode = t.mode;
  const dark = t.mode === 'dark' || (t.mode === 'auto' && !!mq?.matches);
  ALL_VARS.forEach((v) => root.style.removeProperty('--' + v));
  const pal = THEMES[t.theme]?.[dark ? 'dark' : 'light'];
  if (pal) Object.entries(pal).forEach(([k, v]) => root.style.setProperty('--' + k, v));
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg));
}
mq?.addEventListener?.('change', () => applyTheme());

export function saveTheme(t) {
  localStorage.setItem(KEY, JSON.stringify(t));
  applyTheme(t);
}

/** Si la cuenta tiene otro tema guardado (elegido en otro dispositivo), lo aplica aquí. */
export function syncTheme(prefs = {}) {
  if (!prefs.theme && !prefs.mode) return;
  const cur = readTheme();
  const t = { theme: THEMES[prefs.theme] ? prefs.theme : cur.theme, mode: MODES[prefs.mode] ? prefs.mode : cur.mode };
  if (t.theme !== cur.theme || t.mode !== cur.mode) saveTheme(t);
}

applyTheme();
