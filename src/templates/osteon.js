/**
 * Osteon: a cross-section of compact (Haversian) bone. Each osteon is a
 * central canal in concentric lamellae, bounded by a thin cement line.
 * Interstitial bone fills the space between osteons.
 *
 * Build: a core rod of porcelain with rice husk (it burns out to a porous
 * canal), wrapped in ring sheets and a cement-line sheet; the osteon canes
 * are bundled and packed with interstitial clay.
 */
import { insideOutline, outlineArea } from '../cane/outline.js';
import { levelCounts } from '../cane/quantise.js';
import { rasterise, dropSlivers, hash01, mm } from './common.js';

const PORCELAIN = 0, MAROON = 1, BLACK = 2, SANDAL = 3, CORE = 4;

/** Loose rice husk, g/cm^3. Typical value; it varies with the husk and how it packs. */
export const HUSK_DENSITY = 0.1;

const CLAY_CHOICES = [
  { id: 'porcelain', name: 'Porcelain', clay: PORCELAIN },
  { id: 'maroon', name: 'Maroon', clay: MAROON },
  { id: 'black', name: 'Volcanic black', clay: BLACK },
  { id: 'sandalwood', name: 'Sandalwood', clay: SANDAL },
];
const clayOf = (id) => (CLAY_CHOICES.find((c) => c.id === id) || CLAY_CHOICES[2]).clay;

/**
 * Osteon centres in mm, nearest the middle first.
 * @returns {{x:number, y:number}[]}
 */
export function osteonCentres(n, spacing, R, packing, D, shape, aspect) {
  if (packing === 'random') return randomCentres(n, spacing, R, D, shape, aspect);
  const pts = [];
  const k = Math.ceil(Math.sqrt(n)) + 3;
  for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) {
    const x = (i + j / 2) * spacing, y = j * (Math.sqrt(3) / 2) * spacing;
    pts.push({ x, y, d: Math.hypot(x, y), a: Math.atan2(y, x) });
  }
  pts.sort((p, q) => p.d - q.d || p.a - q.a);
  return pts.slice(0, n).map(({ x, y }) => ({ x, y }));
}

/**
 * Random sequential placement: candidates in a fixed pseudo-random order,
 * each kept if it does not overlap the osteons already placed. Osteons that
 * fit inside the outline are tried first; if too few fit, the rest may be
 * cut by the outline.
 */
function randomCentres(n, spacing, R, D, shape, aspect) {
  const out = [];
  const fits = (x, y, r) => {
    for (let a = 0; a < 16; a++) {
      const t = (a / 16) * 2 * Math.PI;
      if (!insideOutline(shape, (x + r * Math.cos(t)) / D, (y + r * Math.sin(t)) / D, aspect)) return false;
    }
    return insideOutline(shape, x / D, y / D, aspect);
  };
  for (const r of [R, 0]) {
    for (let a = 0; a < 6000 && out.length < n; a++) {
      const x = (hash01(a, 11) - 0.5) * D, y = (hash01(a, 23) - 0.5) * D;
      if (!fits(x, y, r)) continue;
      if (out.every((p) => Math.hypot(p.x - x, p.y - y) >= spacing)) out.push({ x, y });
    }
  }
  return out.sort((p, q) => Math.hypot(p.x, p.y) - Math.hypot(q.x, q.y));
}

/** Words for a hexagonal cluster of n canes: one in the middle, then rings of 6 and 12. */
function hexRings(n) {
  if (n <= 1) return 'one cane';
  if (n <= 7) return `one in the middle and ${n - 1} around it`;
  return `one in the middle, six around it and ${n - 7} in the next ring`;
}

export const osteon = {
  id: 'osteon',
  name: 'Osteon',
  summary: 'Haversian bone: canals in concentric rings, bundled.',
  outline: { shape: 'circle', aspect: 0.6 },
  clays: [
    { name: 'Porcelain', colour: '#efeae0', shrinkage: 13, white: true },
    { name: 'Maroon (iron red)', colour: '#6e2a22', shrinkage: 12.5 },
    { name: 'Volcanic black', colour: '#2a2622', shrinkage: 12 },
    { name: 'Sandalwood (grogged)', colour: '#c9a27a', shrinkage: 12 },
    { name: 'Core mix (porcelain + rice husk)', colour: '#9a8f80', shrinkage: 13, white: true },
  ],
  params: [
    { key: 'count', label: 'Osteons', type: 'range', min: 1, max: 19, step: 1, default: 7 },
    { key: 'rings', label: 'Rings per osteon', type: 'range', min: 2, max: 8, step: 1, default: 4 },
    { key: 'ring', label: 'Ring sheet', type: 'range', min: 0.8, max: 4, step: 0.1, unit: 'mm', default: 1.5 },
    { key: 'canal', label: 'Canal', type: 'range', min: 2, max: 12, step: 0.5, unit: 'mm', default: 4 },
    { key: 'cement', label: 'Cement line clay', type: 'choice', options: CLAY_CHOICES.map(({ id, name }) => ({ id, name })), default: 'black' },
    { key: 'inter', label: 'Interstitial clay', type: 'choice', options: CLAY_CHOICES.map(({ id, name }) => ({ id, name })), default: 'sandalwood' },
    { key: 'packing', label: 'Packing', type: 'choice', options: [{ id: 'hex', name: 'Hexagonal' }, { id: 'random', name: 'Random' }], default: 'hex' },
    { key: 'husk', label: 'Burnout core', type: 'range', min: 0, max: 30, step: 1, unit: '% rice husk', default: 15 },
  ],

  generate(v, ctx) {
    const { G, size: D, shape, aspect } = ctx;
    const L = ctx.length ?? 150, rho = ctx.density ?? 1.9, waste = ctx.waste ?? 10;
    const n = Math.round(v.count), rings = Math.round(v.rings), t = v.ring;
    const rc = v.canal / 2;
    // Cement line: three quarters of a ring sheet, at least 1 mm so it survives reduction.
    const ct = Math.max(1, 0.75 * t);
    const rr = rc + rings * t;
    const R = rr + ct;
    // Osteons nearly touch, as in compact bone; the gap holds one cement-line thickness of interstitial clay.
    const spacing = 2 * R + ct;
    const cementClay = clayOf(v.cement), interClay = clayOf(v.inter);
    const centres = osteonCentres(n, spacing, R, v.packing, D, shape, aspect);

    const labelAt = (ux, uy) => {
      const x = ux * D, y = uy * D;
      let best = Infinity;
      for (const c of centres) {
        const d = (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y);
        if (d < best) best = d;
      }
      const d = Math.sqrt(best);
      if (d < rc) return CORE;
      if (d < rr) return Math.floor((d - rc) / t) % 2 === 0 ? PORCELAIN : MAROON;
      if (d < R) return cementClay;
      return interClay;
    };
    let labels = rasterise(labelAt, { G, shape, aspect, levels: 5 });
    labels = dropSlivers(labels, G, Math.min(t, ct), D);

    // Osteons cut by the outline are trimmed with the bundle.
    let cut = 0;
    for (const c of centres) {
      for (let a = 0; a < 24; a++) {
        const th = (a / 24) * 2 * Math.PI;
        if (!insideOutline(shape, (c.x + R * Math.cos(th)) / D, (c.y + R * Math.sin(th)) / D, aspect)) { cut++; break; }
      }
    }
    const placed = centres.length;

    // Core mix: rice husk by volume of the core, the rest porcelain.
    const coreVol = placed * Math.PI * rc * rc * L / 1000; // cm^3
    const k = 1 + waste / 100;
    const huskG = coreVol * (v.husk / 100) * HUSK_DENSITY * k;
    const clayG = coreVol * (1 - v.husk / 100) * rho * k;
    const counts = levelCounts(labels, 5);
    const inside = counts.reduce((a, b) => a + b, 0) || 1;
    const interArea = (counts[interClay] / inside) * outlineArea(shape, D, aspect);
    const cname = osteon.clays[cementClay].name, iname = osteon.clays[interClay].name;

    const parts = [
      { name: 'Core rod', clay: CORE, qty: placed, size: `Ø ${mm(2 * rc)} × ${mm(L)}` },
      { name: 'Core mix, all rods', clay: CORE, size: `${Math.round(clayG + huskG)} g: ${Math.round(clayG)} g porcelain + ${huskG.toFixed(1)} g rice husk (${v.husk} % by volume)` },
    ];
    for (let r = 0; r < rings; r++) {
      const mid = rc + (r + 0.5) * t;
      parts.push({ name: `Ring ${r + 1} sheet`, clay: r % 2 === 0 ? PORCELAIN : MAROON, qty: placed, size: `${mm(t)} × ${mm(2 * Math.PI * mid)} × ${mm(L)}` });
    }
    parts.push({ name: 'Cement-line sheet', clay: cementClay, qty: placed, size: `${mm(ct)} × ${mm(2 * Math.PI * (R - ct / 2))} × ${mm(L)}` });
    parts.push({ name: 'Interstitial fill', clay: interClay, size: `${Math.round(interArea)} mm² of section × ${mm(L)}` });

    const steps = [
      v.husk > 0
        ? `Wedge ${v.husk} % rice husk by volume into porcelain for the core mix. Roll ${placed} core rods ${mm(2 * rc)} across.`
        : `Roll ${placed} porcelain core rods ${mm(2 * rc)} across.`,
      `Roll the ring sheets ${mm(t)} thick. Wrap each core rod in ${rings} sheets from the inside out, porcelain first, then maroon, alternating. Butt the ends of each sheet; do not overlap them.`,
      `Wrap each osteon in a ${mm(ct)} sheet of ${cname}. This is the cement line.`,
      v.packing === 'hex'
        ? `Bundle the osteons in a hexagonal cluster: ${hexRings(placed)}. Turn each one so the sheet joins point in different directions.`
        : 'Lay the osteons out as on the template. Turn each one so the sheet joins point in different directions.',
      `Pack ${iname} into the gaps between the osteons and wrap the bundle with it.${cut ? ` ${cut} of the osteons cross the outline: trim them with the bundle.` : ''}${placed < n ? ` Only ${placed} of ${n} osteons fit at this size.` : ''}`,
      'Rest the cane until all clays are equally firm, then reduce from the middle outwards.',
      ...(v.husk > 0 ? ['In the bisque firing the rice husk burns out and leaves pores in the canals. Vent the kiln and stay out of the room while it smokes.'] : []),
    ];
    return { labels, levels: 5, assembly: { parts, steps, osteons: placed, cut, core: { clay: clayG, husk: huskG } } };
  },
};
