/**
 * Finish zones: which glaze or surface goes on which part of a slice face,
 * the rules that flag bad combinations, areas and the wax plan. Pure; no DOM.
 *
 * A finish is set per clay. A painted mask can override it pixel by pixel.
 * Preview colours are approximate: real results depend on the glaze, its
 * thickness, the clay under it and the kiln.
 */
import { OUTSIDE, components } from '../cane/morph.js';
import { isWhite, isChrome, hexToRgb } from '../cane/palette.js';
import { boundaryLines, lineLength } from '../cane/seams.js';

/**
 * Finishes in a fixed order; a finish index is a position in this list.
 * whiteOnly: the glaze needs a white body. zinc: the glaze carries zinc.
 * leaf: gold leaf, cut piece by piece after the glaze firing.
 * mix: approximate preview colour and how much it covers the clay (0..1).
 */
export const FINISHES = [
  { id: 'raw', name: 'Raw', glaze: false },
  { id: 'celadon', name: 'Celadon', glaze: true, whiteOnly: true, mix: ['#a8c2a4', 0.72] },
  { id: 'sdb', name: 'Sang de boeuf', glaze: true, whiteOnly: true, mix: ['#7c1a19', 0.9] },
  { id: 'bronze', name: 'Bronze', glaze: true, mix: ['#6f5532', 0.94] },
  { id: 'ash', name: 'Wood ash', glaze: true, mix: ['#9c8648', 0.68] },
  { id: 'crackle', name: 'Crackle', glaze: true, mix: ['#efe9dc', 0.35] },
  { id: 'crystalline', name: 'Crystalline', glaze: true, whiteOnly: true, zinc: true, disabled: true, note: 'Planned for 2027', mix: ['#5f8a8c', 0.85] },
  // Yūri-kinsai: gold leaf on the fired glaze, sealed under low-fire clear in a third firing (src/sheet/leaf.js).
  { id: 'leaf', name: 'Gold leaf', glaze: true, leaf: true, mix: ['#c9a54a', 0.9] },
];

export const NO_OVERRIDE = 255;

/** Index of a finish id, or 0 (raw) for an unknown or disabled id. */
export function finishIndex(id) {
  const i = FINISHES.findIndex((f) => f.id === id);
  return i < 0 || FINISHES[i].disabled ? 0 : i;
}

/**
 * Finish index per pixel.
 * @param {Uint8Array} clays clay index per pixel (clayGrid)
 * @param {string[]} byClay finish id per clay
 * @param {Uint8Array|null} [mask] finish index per pixel, NO_OVERRIDE where the clay's finish applies
 * @returns {Uint8Array} OUTSIDE outside the outline
 */
export function finishGrid(clays, byClay, mask) {
  const per = byClay.map(finishIndex);
  const out = new Uint8Array(clays.length);
  for (let i = 0; i < clays.length; i++) {
    const c = clays[i];
    if (c === OUTSIDE) { out[i] = OUTSIDE; continue; }
    const m = mask ? mask[i] : NO_OVERRIDE;
    out[i] = m !== NO_OVERRIDE && m < FINISHES.length ? m : per[c] ?? 0;
  }
  return out;
}

/**
 * Pixel count per clay and finish.
 * @returns {Map<string, number>} key "clay|finish"
 */
export function usage(clays, finishes) {
  const m = new Map();
  for (let i = 0; i < clays.length; i++) {
    if (clays[i] === OUTSIDE) continue;
    const k = `${clays[i]}|${finishes[i]}`;
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

/**
 * Warnings for finish and clay combinations that fail.
 * @param {{name:string, colour:string, white?:boolean, chrome?:boolean}[]} swatches
 * @param {Iterable<[number, number]>} pairs [clay, finish index] pairs in use
 * @returns {{clay:number, finish:number, text:string}[]}
 */
export function finishWarnings(swatches, pairs) {
  const out = [];
  for (const [c, f] of pairs) {
    const s = swatches[c], fin = FINISHES[f];
    if (!s || !fin) continue;
    if (fin.whiteOnly && !isWhite(s)) {
      out.push({ clay: c, finish: f, text: `${fin.name} is on ${s.name}. ${fin.name} needs a white body: over iron and dark clays it fires muddy or brown. Put it on white clay only.` });
    }
    if (fin.zinc && isChrome(s)) {
      out.push({ clay: c, finish: f, text: `${fin.name} is on ${s.name}. The zinc in crystalline glaze turns chrome stains brown. Use a clay without chrome under it.` });
    }
  }
  return out;
}

/** [clay, finish] pairs in use, from a usage map. */
export const usedPairs = (u) => [...u.keys()].map((k) => k.split('|').map(Number));

/**
 * Areas per finish and the wax plan.
 * The wax plan lists raw regions that touch a glazed region: wax them before
 * glazing so the glaze edge stays crisp. Edge lengths are on the reduced
 * slice face, where you glaze.
 * @param {Object} p
 * @param {Uint8Array} p.clays clay index per pixel
 * @param {Uint8Array} p.finishes finish index per pixel
 * @param {number} p.G
 * @param {number} p.size cane size at build, mm
 * @param {number} p.target reduced size, mm
 * @param {number} p.sliceArea cross-section area at build, mm^2
 * @param {{name:string}[]} p.swatches
 */
export function finishSheet(p) {
  const { clays, finishes, G } = p;
  const ratio = p.size / p.target;
  let inside = 0;
  const count = new Array(FINISHES.length).fill(0);
  for (let i = 0; i < finishes.length; i++) if (finishes[i] !== OUTSIDE) { count[finishes[i]]++; inside++; }
  const reducedArea = p.sliceArea / (ratio * ratio);
  const areas = FINISHES.map((f, i) => ({
    index: i, id: f.id, name: f.name,
    fraction: inside ? count[i] / inside : 0,
    reduced: inside ? (count[i] / inside) * reducedArea : 0,
    per100: inside ? (count[i] / inside) * 10000 : 0,
  })).filter((a) => a.fraction > 0);

  // Combined code: finish * 8 + clay, so edges know both sides.
  const code = new Uint8Array(clays.length);
  for (let i = 0; i < clays.length; i++) code[i] = clays[i] === OUTSIDE ? OUTSIDE : finishes[i] * 8 + clays[i];
  const isRaw = (v) => !FINISHES[v >> 3].glaze;
  const lines = boundaryLines(code, G, G, (a, b) => isRaw(a) !== isRaw(b));
  const mmReduced = p.size / G / ratio;
  const edges = new Map();
  for (const l of lines) {
    const [r, g] = isRaw(l.a) ? [l.a, l.b] : [l.b, l.a];
    const k = `${r & 7}|${g >> 3}`;
    edges.set(k, (edges.get(k) || 0) + lineLength(l.pts, l.closed) * mmReduced);
  }
  const wax = [...edges.entries()].map(([k, length]) => {
    const [clay, finish] = k.split('|').map(Number);
    return { clay, finish, name: p.swatches[clay]?.name ?? `Clay ${clay + 1}`, next: FINISHES[finish].name, length };
  }).sort((a, b) => b.length - a.length);

  // Raw regions that touch glaze, for the map and the wax area.
  const rawMask = new Uint8Array(finishes.length);
  for (let i = 0; i < finishes.length; i++) rawMask[i] = finishes[i] === OUTSIDE ? OUTSIDE : FINISHES[finishes[i]].glaze ? 1 : 0;
  const cc = components(rawMask, G, G);
  const touch = new Uint8Array(cc.sizes.length);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const i = y * G + x;
    if (rawMask[i] !== 0) continue;
    const n = [x > 0 ? i - 1 : -1, x < G - 1 ? i + 1 : -1, y > 0 ? i - G : -1, y < G - 1 ? i + G : -1];
    if (n.some((j) => j >= 0 && rawMask[j] === 1)) touch[cc.comp[i]] = 1;
  }
  const waxMask = new Uint8Array(finishes.length);
  let waxPx = 0;
  for (let i = 0; i < finishes.length; i++) {
    const c = cc.comp[i];
    if (c >= 0 && rawMask[i] === 0 && touch[c]) { waxMask[i] = 1; waxPx++; }
  }
  return {
    areas,
    wax,
    waxEdge: wax.reduce((t, w) => t + w.length, 0),
    waxArea: inside ? (waxPx / inside) * reducedArea : 0,
    waxMask,
  };
}

/** Approximate preview colour of a finish over a clay colour. */
export function finishColour(clayHex, finish) {
  const f = FINISHES[finish];
  if (!f || !f.mix) return clayHex;
  const [hex, k] = f.mix;
  const a = hexToRgb(clayHex), b = hexToRgb(hex);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/**
 * Run-length text for a finish mask, for session files: "value:count,...".
 * @param {Uint8Array} mask
 */
export function encodeMask(mask) {
  const out = [];
  let v = mask[0], n = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] === v) n++;
    else { out.push(`${v}:${n}`); v = mask[i]; n = 1; }
  }
  out.push(`${v}:${n}`);
  return out.join(',');
}

/**
 * Read a run-length mask. Returns null if the text is malformed, the size is
 * wrong or a value is not a finish index or NO_OVERRIDE.
 * @param {string} text
 * @param {number} length
 */
export function decodeMask(text, length) {
  if (typeof text !== 'string' || !text || text.length > 2e6) return null;
  const out = new Uint8Array(length);
  let i = 0;
  for (const run of text.split(',')) {
    const m = /^(\d{1,3}):(\d{1,7})$/.exec(run);
    if (!m) return null;
    const v = +m[1], n = +m[2];
    if ((v !== NO_OVERRIDE && (v >= FINISHES.length || FINISHES[v].disabled)) || i + n > length) return null;
    out.fill(v, i, i + n);
    i += n;
  }
  return i === length ? out : null;
}
