/** Build-sheet arithmetic: reduction, clay masses and shrinkage. */
import { outlineArea } from '../cane/outline.js';
import { shrinkageOf, isMeasured } from '../cane/palette.js';

/** Default and allowed range of the shrinkage compatibility limit, percentage points. */
export const SHRINK_LIMIT = { default: 1.5, min: 0.5, max: 3 };

/** Linear reduction ratio from build size to reduced size. */
export function reductionRatio(buildSize, reducedSize) {
  return reducedSize > 0 ? buildSize / reducedSize : NaN;
}

/**
 * Wet clay mass in grams.
 * @param {number} areaMm2 cross-section area of this clay
 * @param {number} lengthMm cane length at build
 * @param {number} density wet density, g/cm^3
 * @param {number} wastePct allowance for trimming and loss, percent
 */
export function clayMass(areaMm2, lengthMm, density, wastePct) {
  return ((areaMm2 * lengthMm) / 1000) * density * (1 + wastePct / 100);
}

/** Size after firing for a linear shrinkage in percent. */
export function firedSize(size, shrinkPct) {
  return size * (1 - shrinkPct / 100);
}

/**
 * Shrinkage spread between clays and whether it exceeds the limit.
 * @param {number[]} shrinkages percent values of the clays used
 * @param {number} [limit] percentage points
 */
export function compatibility(shrinkages, limit = SHRINK_LIMIT.default) {
  if (shrinkages.length < 2) return { spread: 0, warn: false, limit };
  const spread = Math.max(...shrinkages) - Math.min(...shrinkages);
  return { spread: Math.round(spread * 100) / 100, warn: spread > limit + 1e-9, limit };
}

/**
 * Full build sheet.
 * @param {Object} p
 * @param {number[]} p.counts pixel count per level inside the outline
 * @param {number[]} p.mapping swatch index per level
 * @param {{name:string, colour:string, shrinkage:number, bar?:Object}[]} p.swatches
 *   shrinkage is the typical value; a filled-in shrinkage bar replaces it
 * @param {string} p.shape
 * @param {number} p.aspect
 * @param {number} p.size cane size at build, mm
 * @param {number} p.length cane length at build, mm
 * @param {number} p.target reduced size, mm
 * @param {number} p.density g/cm^3
 * @param {number} p.waste percent
 * @param {number} p.minFeature minimum buildable feature after reduction, mm
 * @param {number|null} p.smallestPx thinnest region width in grid pixels
 * @param {number} p.grid grid pixels across the cane size
 * @param {number} [p.shrinkLimit] percentage points
 */
export function computeSheet(p) {
  const area = outlineArea(p.shape, p.size, p.aspect);
  const total = p.counts.reduce((a, b) => a + b, 0) || 1;
  const byClay = new Map();
  p.counts.forEach((c, level) => {
    const si = p.mapping[level];
    if (si === undefined || !p.swatches[si]) return;
    byClay.set(si, (byClay.get(si) || 0) + c);
  });
  const clays = [...byClay.entries()].filter(([, c]) => c > 0).sort((a, b) => a[0] - b[0]).map(([si, c]) => {
    const sw = p.swatches[si];
    const fraction = c / total;
    const a = fraction * area;
    const shrinkage = shrinkageOf(sw);
    return {
      index: si,
      name: sw.name,
      colour: sw.colour,
      shrinkage,
      measured: isMeasured(sw),
      fraction,
      area: a,
      volume: (a * p.length) / 1000,
      mass: clayMass(a, p.length, p.density, p.waste),
      fired: firedSize(p.target, shrinkage),
    };
  });
  const ratio = reductionRatio(p.size, p.target);
  const mmPerPx = p.size / p.grid;
  const smallestBuild = p.smallestPx != null ? p.smallestPx * mmPerPx : null;
  const smallestReduced = smallestBuild != null ? smallestBuild / ratio : null;
  const compat = compatibility(clays.map((c) => c.shrinkage), p.shrinkLimit ?? SHRINK_LIMIT.default);
  const fired = clays.map((c) => c.fired);
  const maxShrink = clays.length ? Math.max(...clays.map((c) => c.shrinkage)) : 0;
  return {
    area,
    clays,
    totalMass: clays.reduce((a, c) => a + c.mass, 0),
    ratio,
    reducedLength: p.length * ratio * ratio,
    smallestBuild,
    smallestReduced,
    smallestFired: smallestReduced != null ? firedSize(smallestReduced, maxShrink) : null,
    featureWarn: smallestReduced != null && smallestReduced < p.minFeature,
    // Minimum feature at build size that keeps every region at minFeature after reduction.
    minBuildFeature: p.minFeature * ratio,
    firedMin: fired.length ? Math.min(...fired) : NaN,
    firedMax: fired.length ? Math.max(...fired) : NaN,
    compat,
  };
}

/**
 * Seam lengths and the optional raised seam coil.
 * Lengths are per slice face. "Build" is at cane size, "reduced" after
 * reduction (the face you work on at leather-hard), "fired" after firing.
 * Per pattern area assumes slices laid edge to edge with no gaps.
 * @param {Object} p
 * @param {{a:number, b:number, length:number}[]} p.lines seam lines, length in grid pixels
 * @param {{name:string, shrinkage:number, bar?:Object}[]} p.swatches
 * @param {number} p.grid grid pixels across the cane size
 * @param {number} p.size cane size at build, mm
 * @param {number} p.target reduced size, mm
 * @param {number} p.sliceArea cross-section area at build, mm^2
 * @param {number} [p.coil] raised coil diameter, mm; 0 for none
 * @param {number} [p.density] g/cm^3
 * @param {number} [p.waste] percent
 */
export function seamSheet(p) {
  const ratio = reductionRatio(p.size, p.target);
  const mmPerPx = p.size / p.grid;
  const byPair = new Map();
  for (const l of p.lines) {
    const k = `${l.a}|${l.b}`;
    byPair.set(k, (byPair.get(k) || 0) + l.length * mmPerPx);
  }
  const pairs = [...byPair.entries()].map(([k, build]) => {
    const [a, b] = k.split('|').map(Number);
    const s = (shrinkageOf(p.swatches[a]) + shrinkageOf(p.swatches[b])) / 2;
    const reduced = build / ratio;
    return { a, b, names: [p.swatches[a].name, p.swatches[b].name], build, reduced, fired: firedSize(reduced, s), shrinkage: s };
  }).sort((x, y) => y.build - x.build);
  const sum = (f) => pairs.reduce((t, q) => t + q[f], 0);
  const build = sum('build'), reduced = sum('reduced'), fired = sum('fired');
  // Fired slice area with the mean shrinkage of the seam clays.
  const sMean = build > 0 ? pairs.reduce((t, q) => t + q.shrinkage * q.build, 0) / build : 0;
  const reducedArea = p.sliceArea / (ratio * ratio);
  const firedArea = reducedArea * (1 - sMean / 100) ** 2;
  const PER = 10000; // 100 cm^2 in mm^2
  const out = {
    pairs, build, reduced, fired,
    perAreaReduced: reducedArea > 0 ? (reduced / reducedArea) * PER : 0,
    perAreaFired: firedArea > 0 ? (fired / firedArea) * PER : 0,
    coil: null,
  };
  const w = p.coil || 0;
  if (w > 0) {
    // The coil goes on at leather-hard, so its length is the reduced seam length.
    const area = (Math.PI * w * w) / 4;
    const grams = (L) => clayMass(area, L, p.density ?? 1.9, p.waste ?? 10);
    out.coil = { width: w, length: reduced, grams: grams(reduced), perAreaLength: out.perAreaReduced, perAreaGrams: grams(out.perAreaReduced) };
  }
  return out;
}
