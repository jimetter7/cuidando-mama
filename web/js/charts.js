// Gráfico de líneas simple en SVG (sin librerías).
import { html, raw } from './ui.js';
import { parse, MONTHS_SHORT } from './dates.js';

/**
 * series: [{ label, cls, points: [{ x:'AAAA-MM-DD', y:number }] }]
 * bands: [{ from, to, cls }] zonas de referencia (ej. presión normal)
 */
export function lineChart(series, { height = 180, bands = [], unit = '' } = {}) {
  const pts = series.flatMap((s) => s.points);
  if (pts.length < 2) return html`<p class="muted small pad">Se necesitan al menos 2 registros para ver el gráfico.</p>`;
  const W = 340, H = height, L = 34, R = 10, T = 12, B = 24;
  const xs = pts.map((p) => parse(p.x).getTime() + (p.t ? Number(p.t.slice(0, 2)) * 3600e3 : 0));
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  let y0 = Math.min(...pts.map((p) => p.y), ...bands.map((b) => b.from));
  let y1 = Math.max(...pts.map((p) => p.y), ...bands.map((b) => b.to));
  const pad = (y1 - y0) * 0.12 || 5; y0 = Math.floor(y0 - pad); y1 = Math.ceil(y1 + pad);
  const sx = (t) => L + ((t - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(y0 + f * (y1 - y0)));
  const xt = [x0, (x0 + x1) / 2, x1].map((t) => { const d = new Date(t); return { t, label: `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}` }; });
  const pathOf = (s) => s.points.map((p, i) => `${i ? 'L' : 'M'}${sx(parse(p.x).getTime() + (p.t ? Number(p.t.slice(0, 2)) * 3600e3 : 0)).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  return html`<div class="chart">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico">
      ${bands.map((b) => raw(`<rect x="${L}" width="${W - L - R}" y="${sy(b.to)}" height="${sy(b.from) - sy(b.to)}" class="band ${b.cls || ''}"/>`))}
      ${ticks.map((v) => raw(`<line x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}" class="grid"/><text x="${L - 6}" y="${sy(v) + 4}" class="ax" text-anchor="end">${v}</text>`))}
      ${xt.map((x, i) => raw(`<text x="${sx(x.t)}" y="${H - 6}" class="ax" text-anchor="${i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}">${x.label}</text>`))}
      ${series.map((s) => raw(`<path d="${pathOf(s)}" class="line ${s.cls}" fill="none"/>` + s.points.map((p) => `<circle cx="${sx(parse(p.x).getTime() + (p.t ? Number(p.t.slice(0, 2)) * 3600e3 : 0))}" cy="${sy(p.y)}" r="3" class="dot ${s.cls}"/>`).join('')))}
    </svg>
    ${series.length > 1 || unit ? html`<div class="legend">${series.map((s) => html`<span><i class="${s.cls}"></i>${s.label}</span>`)}${unit ? html`<span class="muted">${unit}</span>` : ''}</div>` : ''}
  </div>`;
}
