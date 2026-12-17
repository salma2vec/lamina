/**
 * Gold leaf under glaze (yūri-kinsai): the pieces of leaf to cut, numbered,
 * and the figures for buying leaf. Pure; no DOM.
 *
 * The leaf goes on after the glaze firing, so every size here is a fired
 * size. Each piece is inset from the edge of its region by a margin, so the
 * leaf and the low-fire clear over it stay off the seams and off any bronze.
 */
import { OUTSIDE, components, distanceTransform } from '../cane/morph.js';
import { shrinkageOf } from '../cane/palette.js';
import { FINISHES } from './finish.js';

/**
 * margin: inset from each region edge, fired mm. sheet: side of one square
 * leaf, mm. waste: leaf bought per unit of leaf laid, for offcuts.
 * small: pieces under this area, fired mm², are hard to cut and place.
 */
export const LEAF = { margin: 0.5, sheet: 80, waste: 1.5, small: 1 };

/** Index of the leaf finish. */
export const LEAF_INDEX = FINISHES.findIndex((f) => f.id === 'leaf');

/**
 * Numbered leaf pieces for one slice.
 * @param {Object} p
 * @param {Uint8Array} p.finishes finish index per pixel, OUTSIDE outside
 * @param {Uint8Array} p.clays clay index per pixel
 * @param {number} p.G grid size
 * @param {number} p.target reduced size, mm
 * @param {{name:string, shrinkage:number, bar?:Object}[]} p.swatches
 * @param {number} [p.margin] fired mm
 * @param {number} [p.sheet] leaf side, mm
 * @returns {null|{pieces:{n:number, area:number, w:number, h:number, x:number, y:number}[], area:number,
 *   per100:number, sheetsPerSlice:number, sheetsPer100:number, margin:number, sheet:number, lost:number,
 *   small:number, shrinkage:number, mmPx:number, firedWidth:number, mask:Uint8Array, warnings:{text:string}[]}}
 *   null when no pixel carries leaf. Piece x, y: label position in grid pixels.
 */
export function leafSheet(p) {
  const { finishes, clays, G } = p;
  const n = G * G;
  const margin = p.margin ?? LEAF.margin, sheet = p.sheet ?? LEAF.sheet;
  const mask = new Uint8Array(n);
  let leafPx = 0, inside = 0, sum = 0;
  for (let i = 0; i < n; i++) {
    if (finishes[i] === OUTSIDE) continue;
    inside++;
    if (finishes[i] !== LEAF_INDEX) continue;
    mask[i] = 1;
    leafPx++;
    sum += shrinkageOf(p.swatches[clays[i]] || p.swatches[0]);
  }
  if (!leafPx) return null;
  const shrinkage = sum / leafPx;
  const mmPx = (p.target / G) * (1 - shrinkage / 100);

  // Inset each region by the margin: keep pixels whose centre is at least margin from the edge.
  const dt = distanceTransform(mask, G, G);
  const kept = new Uint8Array(n).fill(OUTSIDE), whole = new Uint8Array(n).fill(OUTSIDE);
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue;
    whole[i] = 1;
    if ((dt[i] - 0.5) * mmPx >= margin) kept[i] = 1;
  }
  const cc = components(kept, G, G);
  const stats = cc.sizes.map(() => ({ px: 0, x0: G, x1: -1, y0: G, y1: -1, sx: 0, sy: 0, best: -1, bx: 0, by: 0 }));
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const c = cc.comp[y * G + x];
    if (c < 0) continue;
    const s = stats[c];
    s.px++; s.sx += x; s.sy += y;
    s.x0 = Math.min(s.x0, x); s.x1 = Math.max(s.x1, x); s.y0 = Math.min(s.y0, y); s.y1 = Math.max(s.y1, y);
    const d = dt[y * G + x];
    if (d > s.best) { s.best = d; s.bx = x; s.by = y; }
  }
  // Number in reading order: bands down the slice, left to right in each band.
  const band = Math.max(1, Math.round(G / 12));
  const order = stats.map((s, i) => ({ s, i, cy: s.sy / s.px, cx: s.sx / s.px }))
    .sort((a, b) => Math.floor(a.cy / band) - Math.floor(b.cy / band) || a.cx - b.cx);
  const pieces = order.map((o, k) => ({
    n: k + 1,
    area: o.s.px * mmPx * mmPx,
    w: (o.s.x1 - o.s.x0 + 1) * mmPx,
    h: (o.s.y1 - o.s.y0 + 1) * mmPx,
    x: o.s.bx + 0.5,
    y: o.s.by + 0.5,
  }));

  // Regions that the margin leaves with no leaf at all.
  const all = components(whole, G, G);
  const reached = new Uint8Array(all.sizes.length);
  for (let i = 0; i < n; i++) if (kept[i] === 1) reached[all.comp[i]] = 1;
  const lost = reached.reduce((t, r) => t + (r ? 0 : 1), 0);

  const area = pieces.reduce((t, q) => t + q.area, 0);
  const firedSlice = inside * mmPx * mmPx;
  const per100 = firedSlice > 0 ? (area / firedSlice) * 10000 : 0;
  const small = pieces.filter((q) => q.area < LEAF.small).length;
  const warnings = [];
  if (lost) warnings.push({ text: `${lost} leaf region${lost === 1 ? ' is' : 's are'} narrower than twice the ${margin} mm margin and get${lost === 1 ? 's' : ''} no leaf. Build larger or reduce less.` });
  if (small) warnings.push({ text: `${small} piece${small === 1 ? ' is' : 's are'} under ${LEAF.small} mm² fired. Pieces this small are hard to cut and place; build larger or reduce less.` });
  if (finishes.some((f) => FINISHES[f] && FINISHES[f].id === 'sdb')) {
    warnings.push({ text: 'The leaf firing heats the sang de boeuf again, in oxygen. Copper red can fade or go patchy. Fire a red test tile through the leaf firing first, or keep leaf and sang de boeuf on separate pieces.' });
  }
  return {
    pieces, area, per100,
    sheetsPerSlice: (area * LEAF.waste) / (sheet * sheet),
    sheetsPer100: (per100 * LEAF.waste) / (sheet * sheet),
    margin, sheet, lost, small, shrinkage, mmPx,
    firedWidth: G * mmPx,
    mask: kept,
    warnings,
  };
}
