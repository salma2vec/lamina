/** True-scale SVG export of a cane cross-section. */
import { outlinePolygon, outlineHeight } from '../cane/outline.js';
import { traceContours, simplifyLoop, levelField } from '../cane/vectorise.js';
import { levelCounts } from '../cane/quantise.js';

/** Escape text for XML. */
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

const f2 = (v) => (Math.round(v * 100) / 100).toString();

/** Seam line colour: bronze. */
export const SEAM_INK = '#9a6b2f';

/** Ruler length in mm. */
export const RULER = 100;

/**
 * A 100 mm ruler with millimetre ticks, labelled every 10 mm.
 * @param {number} x left end, mm
 * @param {number} y baseline, mm
 * @param {string} ink
 */
function rulerSVG(x, y, ink) {
  let ticks = '';
  for (let i = 0; i <= RULER; i++) {
    const h = i % 10 === 0 ? 2.6 : i % 5 === 0 ? 1.8 : 1;
    ticks += `M${f2(x + i)} ${f2(y)}v${h}`;
  }
  const labels = [];
  for (let i = 0; i <= RULER; i += 10) {
    labels.push(`<text x="${f2(x + i)}" y="${f2(y + 5.4)}" text-anchor="middle" font-family="Menlo, monospace" font-size="2.2" fill="${ink}">${i}</text>`);
  }
  return `<g id="scale-bar"><path d="M${f2(x)} ${f2(y)}H${f2(x + RULER)}${ticks}" stroke="${ink}" stroke-width="0.15" fill="none"/>${labels.join('')}` +
    `<text x="${f2(x + RULER + 2)}" y="${f2(y + 2.4)}" font-family="Menlo, monospace" font-size="2.6" fill="${ink}">mm</text></g>`;
}

/**
 * Build an SVG document in millimetres at 1:1 scale.
 * @param {Object} p
 * @param {Uint8Array} p.labels G x G label image (255 = outside)
 * @param {number} p.G
 * @param {number} p.levels
 * @param {string[]} p.colours colour per level
 * @param {string} p.shape
 * @param {number} p.aspect
 * @param {number} p.size cane size D in mm
 * @param {Object} [p.sheet] computeSheet result, for the key
 * @param {string} [p.title]
 * @param {boolean} [p.standalone] include XML prolog
 * @param {boolean} [p.key] draw the clay key (default true)
 * @param {boolean} [p.compact] for the printed sheet: small margins and no title, since the page has both
 * @param {{pts:number[], closed:boolean}[]} [p.seams] seam lines in grid pixels, drawn on their own layer
 * @returns {{svg:string, width:number, height:number}}
 */
export function caneSVG(p) {
  const D = p.size, G = p.G;
  const m = p.compact ? 3 : 12;
  const hFrac = outlineHeight(p.shape, p.aspect);
  const caneH = D * hFrac;
  // Room on the right for the height dimension of non-square outlines.
  const side = hFrac !== 1 ? 22 : 0;
  const inner = Math.max(D + side, RULER + 10);
  const pageW = inner + 2 * m;
  const caneX = m + (inner - side - D) / 2;
  const caneTop = m + (p.compact ? 5 : 9);
  const cx = caneX + D / 2, cy = caneTop + caneH / 2;
  const gx = cx - D / 2, gy = cy - D / 2;
  const k = D / G;
  const poly = outlinePolygon(p.shape, p.aspect).map(([x, y]) => [cx + x * D, cy - y * D]);
  const polyD = 'M' + poly.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(' L') + ' Z';
  const counts = levelCounts(p.labels, p.levels);
  let dominant = 0;
  counts.forEach((c, i) => { if (c > counts[dominant]) dominant = i; });
  const ink = '#1b1a18';
  const parts = [];
  parts.push(`<defs><clipPath id="cane-clip"><path d="${polyD}"/></clipPath></defs>`);
  if (!p.compact) parts.push(`<text x="${f2(m)}" y="${f2(m + 3)}" font-family="Helvetica, Arial, sans-serif" font-weight="500" font-size="4.2" fill="${ink}">${esc(p.title || 'Cane cross-section')}</text>`);
  parts.push(`<text x="${f2(m)}" y="${f2(p.compact ? m + 2.6 : m + 7)}" font-family="Helvetica, Arial, sans-serif" font-size="2.6" fill="${ink}">Scale 1:1. Print at 100%. Dimensions in mm, wet, at build.</text>`);
  parts.push(`<g id="clays" inkscape:groupmode="layer" inkscape:label="Clays" clip-path="url(#cane-clip)">`);
  parts.push(`<path d="${polyD}" fill="${p.colours[dominant] || '#ccc'}"/>`);
  for (let l = 0; l < p.levels; l++) {
    if (l === dominant || !counts[l]) continue;
    const loops = traceContours(levelField(p.labels, G, G, l), G, G, 0.5);
    if (!loops.length) continue;
    const d = loops.map((loop) => {
      const s = simplifyLoop(loop, 0.35);
      let out = '';
      for (let i = 0; i < s.length; i += 2) out += (i ? 'L' : 'M') + f2(gx + s[i] * k) + ' ' + f2(gy + s[i + 1] * k);
      return out + 'Z';
    }).join('');
    parts.push(`<path d="${d}" fill="${p.colours[l]}" fill-rule="evenodd" data-level="${l}"/>`);
  }
  parts.push('</g>');
  if (p.seams && p.seams.length) {
    const d = p.seams.map((l) => {
      let out = '';
      for (let i = 0; i < l.pts.length; i += 2) out += (i ? 'L' : 'M') + f2(gx + l.pts[i] * k) + ' ' + f2(gy + l.pts[i + 1] * k);
      return out + (l.closed ? 'Z' : '');
    }).join('');
    parts.push(`<g id="seams" inkscape:groupmode="layer" inkscape:label="Seams"><path d="${d}" fill="none" stroke="${SEAM_INK}" stroke-width="0.5" stroke-linecap="round" stroke-linejoin="round"/></g>`);
  }
  parts.push(`<path id="cane-outline" d="${polyD}" fill="none" stroke="${ink}" stroke-width="0.2"/>`);
  // Width dimension line.
  let y = caneTop + caneH + 6;
  const x0 = cx - D / 2, x1 = cx + D / 2;
  parts.push(`<g stroke="${ink}" stroke-width="0.2" fill="none"><path d="M${f2(x0)} ${f2(y - 2)}V${f2(y + 2)}M${f2(x1)} ${f2(y - 2)}V${f2(y + 2)}M${f2(x0)} ${f2(y)}H${f2(x1)}"/></g>`);
  parts.push(`<text x="${f2(cx)}" y="${f2(y - 1)}" text-anchor="middle" font-family="Menlo, monospace" font-size="2.8" fill="${ink}">${f2(D)} mm</text>`);
  if (hFrac !== 1) {
    const xh = x1 + 5;
    parts.push(`<g stroke="${ink}" stroke-width="0.2" fill="none"><path d="M${f2(xh - 2)} ${f2(caneTop)}H${f2(xh + 2)}M${f2(xh - 2)} ${f2(caneTop + caneH)}H${f2(xh + 2)}M${f2(xh)} ${f2(caneTop)}V${f2(caneTop + caneH)}"/></g>`);
    parts.push(`<text x="${f2(xh + 2.5)}" y="${f2(cy + 1)}" font-family="Menlo, monospace" font-size="2.8" fill="${ink}">${f2(caneH)} mm</text>`);
  }
  // Ruler: long enough that a print scaled by 1 % is off by a millimetre you can see.
  y += 7;
  parts.push(rulerSVG(m, y, ink));
  y += 7.5;
  // Key.
  const clays = p.sheet && p.key !== false ? p.sheet.clays : [];
  if (clays.length) y += 3.5;
  clays.forEach((c) => {
    parts.push(`<rect x="${f2(m)}" y="${f2(y)}" width="6" height="6" fill="${c.colour}" stroke="${ink}" stroke-width="0.15"/>`);
    parts.push(`<text x="${f2(m + 9)}" y="${f2(y + 4.2)}" font-family="Helvetica, Arial, sans-serif" font-size="3" fill="${ink}">${esc(c.name)}</text>`);
    parts.push(`<text x="${f2(pageW - m)}" y="${f2(y + 4.2)}" text-anchor="end" font-family="Menlo, monospace" font-size="3" fill="${ink}">${(c.fraction * 100).toFixed(1)}%  ${c.mass.toFixed(0)} g  ${c.shrinkage}% shrink${c.measured ? ' (measured)' : ''}</text>`);
    y += 8;
  });
  const pageH = y + m - (clays.length ? 2 : 0);
  const svg = `${p.standalone ? '<?xml version="1.0" encoding="UTF-8"?>\n' : ''}<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${f2(pageW)}mm" height="${f2(pageH)}mm" viewBox="0 0 ${f2(pageW)} ${f2(pageH)}">\n<rect width="100%" height="100%" fill="#ffffff"/>\n${parts.join('\n')}\n</svg>\n`;
  return { svg, width: pageW, height: pageH };
}

/**
 * Finish map for the build sheet: each region filled with an approximate
 * preview of its finish, raw regions to wax hatched. Drawn at a fixed width,
 * not to scale.
 * @param {Object} p
 * @param {Uint8Array} p.code finish * 8 + clay per pixel, 255 outside
 * @param {Uint8Array} p.wax 1 where a raw region needs wax
 * @param {number} p.G
 * @param {string} p.shape
 * @param {number} p.aspect
 * @param {(code:number) => string} p.fill preview colour for a code
 * @param {number} [p.width] drawing width in mm
 * @returns {string} SVG markup
 */
export function finishMapSVG(p) {
  const W = p.width || 60, G = p.G, k = W / G;
  const hFrac = outlineHeight(p.shape, p.aspect);
  const H = W * hFrac, top = (W - H) / 2;
  const poly = outlinePolygon(p.shape, p.aspect).map(([x, y]) => [W / 2 + x * W, W / 2 - y * W - top]);
  const polyD = 'M' + poly.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(' L') + ' Z';
  const values = [...new Set(p.code)].filter((v) => v !== 255);
  const parts = [`<defs><clipPath id="fm-clip"><path d="${polyD}"/></clipPath>` +
    '<pattern id="fm-wax" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V1.6" stroke="#1b1a18" stroke-width="0.25"/></pattern></defs>'];
  parts.push('<g clip-path="url(#fm-clip)">');
  const path = (field, tol) => traceContours(field, G, G, 0.5).map((loop) => {
    const s = simplifyLoop(loop, tol);
    let out = '';
    for (let i = 0; i < s.length; i += 2) out += (i ? 'L' : 'M') + f2(s[i] * k) + ' ' + f2(s[i + 1] * k - top);
    return out + 'Z';
  }).join('');
  // Largest region first as the ground, the rest on top.
  const count = (v) => p.code.reduce((a, c) => a + (c === v ? 1 : 0), 0);
  values.sort((a, b) => count(b) - count(a));
  values.forEach((v, i) => {
    if (i === 0) { parts.push(`<path d="${polyD}" fill="${p.fill(v)}"/>`); return; }
    parts.push(`<path d="${path(levelField(p.code, G, G, v), 0.35)}" fill="${p.fill(v)}" fill-rule="evenodd"/>`);
  });
  if (p.wax && p.wax.some((x) => x)) parts.push(`<path d="${path(levelField(p.wax, G, G, 1), 0.35)}" fill="url(#fm-wax)" fill-rule="evenodd"/>`);
  parts.push('</g>');
  parts.push(`<path d="${polyD}" fill="none" stroke="#1b1a18" stroke-width="0.2"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f2(W)}mm" height="${f2(H)}mm" viewBox="0 0 ${f2(W)} ${f2(H)}">${parts.join('')}</svg>`;
}

/** Leaf colour on the leaf map. */
export const LEAF_INK = '#d4b45a';

/**
 * Numbered leaf map for the build sheet: the slice outline, each leaf piece
 * filled and numbered as in the piece list.
 * @param {Object} p
 * @param {Uint8Array} p.mask 1 where leaf is laid, 255 elsewhere
 * @param {{n:number, w:number, h:number, x:number, y:number}[]} p.pieces label positions in grid pixels, sizes in fired mm
 * @param {number} p.G
 * @param {string} p.shape
 * @param {number} p.aspect
 * @param {number} p.width drawing width in mm
 * @param {number} p.firedWidth fired width of the slice in mm, to size the numbers
 * @returns {string} SVG markup
 */
export function leafMapSVG(p) {
  const W = p.width, G = p.G, k = W / G;
  const hFrac = outlineHeight(p.shape, p.aspect);
  const H = W * hFrac, top = (W - H) / 2;
  const poly = outlinePolygon(p.shape, p.aspect).map(([x, y]) => [W / 2 + x * W, W / 2 - y * W - top]);
  const polyD = 'M' + poly.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(' L') + ' Z';
  const d = traceContours(levelField(p.mask, G, G, 1), G, G, 0.5).map((loop) => {
    const s = simplifyLoop(loop, 0.35);
    let out = '';
    for (let i = 0; i < s.length; i += 2) out += (i ? 'L' : 'M') + f2(s[i] * k) + ' ' + f2(s[i + 1] * k - top);
    return out + 'Z';
  }).join('');
  const scale = W / p.firedWidth;
  const labels = p.pieces.map((q) => {
    const fs = Math.min(3, Math.max(1.1, 0.7 * Math.min(q.w, q.h) * scale));
    return `<text x="${f2(q.x * k)}" y="${f2(q.y * k - top + fs * 0.35)}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${f2(fs)}" fill="#1b1a18">${q.n}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f2(W)}mm" height="${f2(H)}mm" viewBox="0 0 ${f2(W)} ${f2(H)}">` +
    `<path d="${polyD}" fill="#f6f3ec"/><path d="${d}" fill="${LEAF_INK}" fill-rule="evenodd" stroke="#1b1a18" stroke-width="0.1"/>${labels}` +
    `<path d="${polyD}" fill="none" stroke="#1b1a18" stroke-width="0.2"/></svg>`;
}
