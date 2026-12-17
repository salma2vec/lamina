/**
 * Drawings for the wheel planner: the finished form with its bands and
 * bronze lines, and the lump as stacked on the wheel. Pure SVG strings.
 */
import { radiusAt } from './stack.js';
import { luminance } from '../cane/palette.js';

export const BRONZE = '#a8783a';
const f1 = (x) => (Math.round(x * 10) / 10).toString();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * Band edges in cm from the foot, and whether each carries a bronze line.
 * @param {{share:number, seam?:boolean}[]} bands foot to rim
 * @param {number} height
 */
export function bandEdges(bands, height) {
  const total = bands.reduce((t, b) => t + Math.max(0, b.share), 0) || 1;
  let z = 0;
  return bands.map((b) => {
    const z0 = z;
    z += (Math.max(0, b.share) / total) * height;
    return { z0, z1: z, seam: !!b.seam };
  });
}

/**
 * Elevation of the finished form, bands painted foot to rim.
 * @param {Object} p
 * @param {Object} p.form fired sizes
 * @param {{clay:number, share:number, seam?:boolean}[]} p.bands foot to rim
 * @param {{name:string, colour:string}[]} p.swatches
 * @param {number} [p.width] px
 * @param {string} [p.id] id for the clip path, unique in the page
 */
export function potSVG(p) {
  const { form, bands, swatches } = p;
  const clip = p.id ?? 'pot-clip';
  const width = p.width ?? 280, pad = 10;
  const wide = Math.max(form.widest, form.foot, form.rim);
  const s = (width - 2 * pad) / wide;
  const height = form.height * s + 2 * pad;
  const cx = width / 2;
  const y = (z) => pad + (form.height - z) * s;
  const n = 120;
  const right = [], left = [];
  for (let i = 0; i <= n; i++) {
    const z = (form.height * i) / n, r = radiusAt(form, i / n) * s;
    right.push(`${f1(cx + r)} ${f1(y(z))}`);
    left.unshift(`${f1(cx - r)} ${f1(y(z))}`);
  }
  const outline = `M${right.join(' L')} L${left.join(' L')} Z`;
  const edges = bandEdges(bands, form.height);
  const join = form.joined ? form.widestAt * form.height : null;
  const amp = 0.018 * wide * s;
  // A thrown boundary wanders; the join between two bowls is a straight line.
  const wave = (z, k) => {
    const flat = join !== null && Math.abs(z - join) < 1e-6;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const x = (width * i) / 40;
      const dy = flat ? 0 : amp * Math.sin((x / width) * Math.PI * 3 + k * 1.7) + 0.5 * amp * Math.sin((x / width) * Math.PI * 7 + k);
      pts.push(`${f1(x)} ${f1(y(z) + dy)}`);
    }
    return pts;
  };
  let fills = '', lines = '';
  edges.forEach((e, k) => {
    const colour = (swatches[bands[k].clay] || swatches[0]).colour;
    const lower = k === 0 ? [`0 ${f1(height)}`, `${f1(width)} ${f1(height)}`] : wave(e.z0, k);
    fills += `<path d="M${lower.join(' L')} L${f1(width)} 0 L0 0 Z" fill="${colour}"/>`;
    if (e.seam && k < edges.length - 1) lines += `<path d="M${wave(e.z1, k + 1).join(' L')}" fill="none" stroke="${BRONZE}" stroke-width="${f1(Math.max(1.6, 0.012 * wide * s))}"/>`;
  });
  if (join !== null && !edges.some((e) => e.seam && Math.abs(e.z1 - join) < 1e-6)) {
    lines += `<line x1="0" x2="${width}" y1="${f1(y(join))}" y2="${f1(y(join))}" stroke="#00000066" stroke-width="0.8"/>`;
  }
  const names = bands.map((b) => (swatches[b.clay] || {}).name || '').join(', ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f1(width)} ${f1(height)}" width="${f1(width)}" height="${f1(height)}" role="img" aria-label="${esc(`${form.name || 'Form'} with bands, foot to rim: ${names}`)}">` +
    `<defs><clipPath id="${clip}"><path d="${outline}"/></clipPath></defs>` +
    `<g clip-path="url(#${clip})">${fills}${lines}</g><path d="${outline}" fill="none" stroke="#8a8173" stroke-width="1"/></svg>`;
}

/**
 * Side view of a lump as stacked, layers numbered bottom first.
 * @param {{name:string, layers:{clay:number, z0:number, z1:number}[], lump:{base:number, height:number}}} t
 * @param {{colour:string}[]} swatches
 * @param {number} scale px per cm, shared by every lump of a plan
 */
export function lumpSVG(t, swatches, scale) {
  const pad = 6;
  const w = t.lump.base * scale + 2 * pad, h = t.lump.height * scale + 2 * pad;
  const R = t.lump.base / 2, H = t.lump.height;
  const cx = w / 2, y = (z) => h - pad - z * scale;
  const half = (z) => R * Math.sqrt(Math.max(0, 1 - z / H)) * scale;
  let out = '';
  t.layers.forEach((l, i) => {
    const pts = [];
    const n = 24;
    for (let j = 0; j <= n; j++) { const z = l.z0 + ((l.z1 - l.z0) * j) / n; pts.push(`${f1(cx + half(z))} ${f1(y(z))}`); }
    for (let j = n; j >= 0; j--) { const z = l.z0 + ((l.z1 - l.z0) * j) / n; pts.push(`${f1(cx - half(z))} ${f1(y(z))}`); }
    const colour = (swatches[l.clay] || swatches[0]).colour;
    out += `<path d="M${pts.join(' L')} Z" fill="${colour}" stroke="#00000033" stroke-width="0.5"/>`;
    const th = (l.z1 - l.z0) * scale;
    if (th >= 12) {
      const ink = luminance(colour) > 0.5 ? '#1b1a18' : '#f4f1ea';
      out += `<text x="${f1(cx)}" y="${f1(y((l.z0 + l.z1) / 2) + 4)}" text-anchor="middle" font-size="11" font-family="system-ui, sans-serif" fill="${ink}">${i + 1}</text>`;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f1(w)} ${f1(h)}" width="${f1(w)}" height="${f1(h)}" role="img" aria-label="${esc(`${t.name}: lump of ${t.layers.length} layers, bottom first`)}">${out}</svg>`;
}
