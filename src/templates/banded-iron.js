/**
 * Banded iron: a banded iron formation, the striped red, black and white rock
 * laid down about 2.5 billion years ago. Thin sheets are stacked in a
 * repeating sequence, pushed together into micro-folds and cut at an angle.
 * Every boundary is a seam, so the seam layer is on by default.
 */
import { outlinePolygon, outlineArea } from '../cane/outline.js';
import { rasterise, dropSlivers, mm } from './common.js';

const JASPER = 0, IRON = 1, CHERT = 2;

/** Fold profile: a sine with a little second harmonic, so folds lean like real ones. */
const profile = (t) => Math.sin(t) + 0.25 * Math.sin(2 * t + 0.6);
const PEAK = (() => {
  let m = 0;
  for (let i = 0; i < 2000; i++) m = Math.max(m, Math.abs(profile((i / 2000) * 2 * Math.PI)));
  return m;
})();

/**
 * Geometry of the stack for a section: block width across the bands, extent
 * along the band normal, fold function and caps.
 * @param {Object} v template values
 * @param {{size:number, shape:string, aspect:number}} ctx
 */
export function stackGeometry(v, ctx) {
  const D = ctx.size;
  const th = (v.angle * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const poly = outlinePolygon(ctx.shape, ctx.aspect).map(([x, y]) => [x * D, y * D]);
  let umin = Infinity, umax = -Infinity, vmin = Infinity, vmax = -Infinity;
  for (const [x, y] of poly) {
    const u = x * c + y * s, w = -x * s + y * c;
    umin = Math.min(umin, u); umax = Math.max(umax, u);
    vmin = Math.min(vmin, w); vmax = Math.max(vmax, w);
  }
  const width = umax - umin;
  const period = v.layers.reduce((a, l) => a + l.t, 0);
  const T = period * Math.round(v.repeat);
  const A = v.folds > 0 ? v.amp : 0;
  const n = Math.round(v.folds);
  const fold = (u, w) => (A ? (A * profile((2 * Math.PI * n * (u - umin)) / width + (0.9 * w) / (vmax - vmin || 1))) / PEAK : 0);
  // Flat width: the arc length of a folded band, so pushing the ends in makes the folds.
  let flat = width;
  if (A) {
    flat = 0;
    const N = 2000, du = width / N;
    for (let i = 0; i < N; i++) {
      const u = umin + (i + 0.5) * du;
      const dz = fold(u + du / 2, 0) - fold(u - du / 2, 0);
      flat += Math.hypot(du, dz);
    }
  }
  return {
    c, s, umin, umax, vmin, vmax, width, flat, period, T, A, n, fold,
    capBottom: Math.max(0, -T / 2 - (vmin - A)),
    capTop: Math.max(0, vmax + A - T / 2),
  };
}

export const bandedIron = {
  id: 'banded-iron',
  name: 'Banded Iron',
  summary: 'Stacked red, black and white sheets, micro-folded and cut at an angle.',
  outline: { shape: 'rectangle', aspect: 0.5 },
  seams: true,
  clays: [
    { name: 'Maroon (iron red)', colour: '#6e2a22', shrinkage: 12.5 },
    { name: 'Volcanic black', colour: '#2a2622', shrinkage: 12 },
    { name: 'Porcelain', colour: '#efeae0', shrinkage: 13, white: true },
  ],
  params: [
    {
      key: 'layers', label: 'Layer sequence', type: 'layers', min: 0.5, max: 10, step: 0.5, unit: 'mm', clays: 3, maxItems: 12,
      default: [{ clay: JASPER, t: 3 }, { clay: IRON, t: 1.5 }, { clay: CHERT, t: 2 }, { clay: IRON, t: 1.5 }],
    },
    { key: 'repeat', label: 'Repeats', type: 'range', min: 1, max: 12, step: 1, default: 5 },
    { key: 'amp', label: 'Fold amplitude', type: 'range', min: 0, max: 6, step: 0.1, unit: 'mm', default: 1.5 },
    { key: 'folds', label: 'Folds across', type: 'range', min: 0, max: 12, step: 1, default: 3 },
    { key: 'angle', label: 'Cut angle', type: 'range', min: 0, max: 60, step: 1, unit: '°', default: 10 },
  ],

  generate(v, ctx) {
    const { G, size: D, shape, aspect } = ctx;
    const L = ctx.length ?? 150;
    const g = stackGeometry(v, ctx);
    const layers = v.layers;
    const bottom = layers[0].clay, top = layers[layers.length - 1].clay;
    // Cumulative thickness at the top of each layer in one period.
    const tops = [];
    layers.reduce((a, l) => { tops.push(a + l.t); return a + l.t; }, 0);
    const labelAt = (ux, uy) => {
      const x = ux * D, y = uy * D;
      const u = x * g.c + y * g.s, w = -x * g.s + y * g.c;
      const z = w - g.fold(u, w) + g.T / 2;
      if (z < 0) return bottom;
      if (z >= g.T) return top;
      const zz = z % g.period;
      for (let i = 0; i < tops.length; i++) if (zz < tops[i]) return layers[i].clay;
      return top;
    };
    let labels = rasterise(labelAt, { G, shape, aspect, levels: 3 });
    labels = dropSlivers(labels, G, Math.min(...layers.map((l) => l.t)), D);

    const name = (i) => bandedIron.clays[i].name;
    const sheet = (t) => `${mm(t)} × ${mm(g.flat)} × ${mm(L)}`;
    const parts = [];
    if (g.capBottom > 0.05) parts.push({ name: 'Bottom cap', clay: bottom, qty: 1, size: sheet(g.capBottom) });
    layers.forEach((l, i) => parts.push({ name: `Layer ${i + 1}`, clay: l.clay, qty: Math.round(v.repeat), size: sheet(l.t) }));
    if (g.capTop > 0.05) parts.push({ name: 'Top cap', clay: top, qty: 1, size: sheet(g.capTop) });

    // Sheet list in stacking order, bottom first.
    const stack = [];
    if (g.capBottom > 0.05) stack.push({ clay: bottom, t: g.capBottom, cap: true });
    for (let r = 0; r < Math.round(v.repeat); r++) for (const l of layers) stack.push({ clay: l.clay, t: l.t });
    if (g.capTop > 0.05) stack.push({ clay: top, t: g.capTop, cap: true });
    const height = stack.reduce((a, q) => a + q.t, 0);

    const seq = layers.map((l) => `${mm(l.t)} ${name(l.clay).split(' (')[0].toLowerCase()}`).join(', ');
    const outlineName = shape === 'rectangle' ? 'loaf' : shape;
    const steps = [
      'Roll all the sheets on the same day so they are equally firm. The parts list gives each thickness.',
      `Stack from the bottom${g.capBottom > 0.05 ? `: a ${mm(g.capBottom)} cap, then` : ':'} ${seq}, ${Math.round(v.repeat)} times${g.capTop > 0.05 ? `, then a ${mm(g.capTop)} cap` : ''}. The stack is ${mm(height)} high. Roll each sheet down onto the one below to push out air.`,
      g.A
        ? `Cut the stack ${mm(g.flat)} wide. Push the two ends in between boards until it is ${mm(g.width)} wide; it buckles into about ${g.n} folds. Press a row of dowels across the top first to start the folds where you want them.`
        : `Cut the stack ${mm(g.width)} wide.`,
      `Cut the block at ${v.angle}° to the layers and trim it to the ${outlineName} outline.`,
      'Every boundary between clays is a seam. For a raised bronze line, press a thin coil along the seams at leather-hard; set the coil width on the build sheet to get its length and weight.',
      'Rest the cane until all clays are equally firm, then reduce by pressing and rolling along the length.',
    ];
    return {
      labels, levels: 3,
      assembly: { parts, steps, stack, height, width: g.width, flat: g.flat, area: outlineArea(shape, D, aspect) },
    };
  },
};
