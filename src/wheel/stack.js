/**
 * Wheel stacks for thrown agateware: how much of each clay to stack on the
 * wheel, in what order, so the bands land at the heights you want on the
 * thrown form. Pure; no DOM.
 *
 * Model. Throwing keeps the order of horizontal layers: the bottom of the
 * lump becomes the foot and the floor, the top becomes the rim. Each layer's
 * share of the wall follows its share of the clay. So a band's weight is the
 * volume of wall it covers (outer surface × wall thickness), the floor goes
 * to the first layer, and a throwing allowance covers slurry and trimming.
 * Opening pushes the top of the lump down into the floor, so the inside
 * shows more of the upper clays than the outside does. The model is a first
 * estimate: throw a test, measure the bands and enter them to correct the
 * next stack.
 *
 * Units: cm, g. Sizes in a form are fired; the stack is worked out at thrown
 * (wet) size from the mean shrinkage of the clays used.
 */
import { shrinkageOf } from '../cane/palette.js';

/** Wet plastic clay, g/cm³. */
export const DENSITY = 1.9;

/**
 * Forms. Sizes in fired cm: height, widest diameter, foot, rim (mouth for a
 * moon jar), the height of the widest point as a share of the height, wall
 * and floor thickness (thrown, after trimming). joined: thrown as two bowls
 * joined rim to rim at the widest point. round: the curves are arcs of an
 * ellipse centred on the widest point (a full belly, as on a moon jar);
 * otherwise they are parabolas (a softer shoulder).
 */
export const FORMS = {
  mug: { name: 'Mug or cylinder', height: 10, widest: 8.5, foot: 8, rim: 8.5, widestAt: 0.5, wall: 0.6, floor: 0.8 },
  bowl: { name: 'Bowl', height: 8, widest: 18, foot: 7.5, rim: 18, widestAt: 1, wall: 0.7, floor: 0.9, round: true },
  vase: { name: 'Vase or jar', height: 24, widest: 16, foot: 9, rim: 9, widestAt: 0.55, wall: 0.8, floor: 1 },
  moonjar: { name: 'Moon jar', height: 30, widest: 30, foot: 12, rim: 12, widestAt: 0.5, wall: 0.9, floor: 1.1, joined: true, round: true },
};

/**
 * Outer radius at height share u (0 foot, 1 rim) for a form of the given
 * diameters. Curves out from the foot to the widest point, then in to the rim,
 * level at the widest point.
 * @param {{widest:number, foot:number, rim:number, widestAt:number, round?:boolean}} f
 * @param {number} u
 */
export function radiusAt(f, u) {
  const b = Math.min(1, Math.max(0, f.widestAt));
  const R = f.widest / 2, F = f.foot / 2, M = f.rim / 2;
  // Round: an ellipse centred on the widest point that passes through the foot (or rim).
  const curve = (end, q) => (f.round
    ? R * Math.sqrt(Math.max(0, 1 - q * q * (1 - (end / R) ** 2)))
    : end + (R - end) * (1 - q * q));
  if (u <= b && b > 0) return curve(F, 1 - u / b);
  if (b >= 1) return R;
  return curve(M, (u - b) / (1 - b));
}

/**
 * Wall volume between two heights, by the outer surface times the wall thickness.
 * @param {Object} f form at thrown size (cm)
 * @param {number} z0 cm from the foot
 * @param {number} z1
 */
export function wallVolume(f, z0, z1) {
  if (z1 <= z0) return 0;
  const n = Math.max(8, Math.ceil(((z1 - z0) / f.height) * 400));
  let v = 0;
  for (let i = 0; i < n; i++) {
    const za = z0 + ((z1 - z0) * i) / n, zb = z0 + ((z1 - z0) * (i + 1)) / n;
    const ra = radiusAt(f, za / f.height), rb = radiusAt(f, zb / f.height);
    const ds = Math.hypot(zb - za, rb - ra);
    // Mid-wall radius: the outer radius less half the wall.
    v += 2 * Math.PI * (Math.max(f.wall / 2, (ra + rb) / 2 - f.wall / 2)) * f.wall * ds;
  }
  return v;
}

/** Floor volume of a throw whose foot has outer diameter d. */
const floorVolume = (d, wall, floor) => Math.PI * Math.max(0, d / 2 - wall) ** 2 * floor;

/**
 * Split bands into the throws that make the form.
 * @param {{clay:number, share:number, seam?:boolean, measured?:number}[]} bands foot to rim; share of the height
 * @param {Object} f form
 * @returns {{name:string, inverted:boolean, z0:number, z1:number, foot:number, parts:{band:number, clay:number, z0:number, z1:number, seam:boolean}[]}[]}
 *   heights in cm from the foot of the finished form; parts listed from the bottom of the lump up
 */
export function throwsFor(bands, f) {
  const total = bands.reduce((t, b) => t + Math.max(0, b.share), 0) || 1;
  let z = 0;
  const spans = bands.map((b, i) => {
    const h = (Math.max(0, b.share) / total) * f.height;
    const s = { band: i, clay: b.clay, z0: z, z1: z + h, seam: !!b.seam };
    z += h;
    return s;
  });
  if (!f.joined) {
    return [{ name: 'One throw', inverted: false, z0: 0, z1: f.height, foot: f.foot, parts: spans.filter((s) => s.z1 > s.z0) }];
  }
  const join = f.widestAt * f.height;
  // A band split by the join keeps its line only on the part that holds its top edge.
  const cut = (s, a, b) => ({ ...s, z0: Math.max(s.z0, a), z1: Math.min(s.z1, b), seam: s.seam && s.z1 <= b + 1e-9 });
  const lower = spans.map((s) => cut(s, 0, join)).filter((s) => s.z1 - s.z0 > 1e-9);
  const upper = spans.map((s) => cut(s, join, f.height)).filter((s) => s.z1 - s.z0 > 1e-9).reverse();
  return [
    { name: 'Lower bowl', inverted: false, z0: 0, z1: join, foot: f.foot, parts: lower },
    { name: 'Upper bowl', inverted: true, z0: join, z1: f.height, foot: f.rim, parts: upper },
  ];
}

/**
 * Lump layers: thickness and diameters of each layer when the lump is a
 * dome (a paraboloid) whose height is `aspect` times its base diameter.
 * @param {number[]} grams layer weights, bottom first
 * @param {number} aspect height / base diameter
 * @returns {{base:number, height:number, layers:{z0:number, z1:number, d0:number, d1:number}[]}} cm
 */
export function domeLayers(grams, aspect = 0.6) {
  const V = grams.reduce((t, g) => t + g, 0) / DENSITY;
  // Volume of the dome: π R² h / 2 with h = 2 aspect R.
  const R = Math.cbrt(V / (Math.PI * aspect));
  const h = 2 * aspect * R;
  const dAt = (z) => 2 * R * Math.sqrt(Math.max(0, 1 - z / h));
  let cum = 0, z = 0;
  const layers = grams.map((g) => {
    cum += g / DENSITY;
    const x = Math.min(1, (2 * cum) / (Math.PI * R * R * h));
    const z1 = h * (1 - Math.sqrt(Math.max(0, 1 - x)));
    const l = { z0: z, z1, d0: dAt(z), d1: dAt(z1) };
    z = z1;
    return l;
  });
  return { base: 2 * R, height: h, layers };
}

/**
 * The full stack plan.
 * @param {Object} p
 * @param {Object} p.form fired sizes, as in FORMS
 * @param {{clay:number, share:number, seam?:boolean, measured?:number}[]} p.bands foot to rim; measured: band height on a test pot, cm, any scale
 * @param {{name:string, colour:string, shrinkage:number, bar?:Object}[]} p.swatches
 * @param {number} [p.allowance] extra clay for slurry and trimming, share (0.3 = 30 %)
 * @param {number} [p.aspect] lump height / base diameter
 */
export function stackPlan(p) {
  const { swatches, bands } = p;
  const allowance = p.allowance ?? 0.3, aspect = p.aspect ?? 0.6;
  const used = [...new Set(bands.filter((b) => b.share > 0).map((b) => b.clay))];
  const shrink = used.length ? used.reduce((t, c) => t + shrinkageOf(swatches[c] || swatches[0]), 0) / used.length : 0;
  const k = 1 / (1 - shrink / 100);
  const f = { ...p.form, height: p.form.height * k, widest: p.form.widest * k, foot: p.form.foot * k, rim: p.form.rim * k };

  // Calibration: scale each band by target share / measured share on the test pot.
  const total = bands.reduce((t, b) => t + Math.max(0, b.share), 0) || 1;
  const measuredTotal = bands.reduce((t, b) => t + (b.measured > 0 ? b.measured : 0), 0);
  const calibrated = bands.every((b) => b.share <= 0 || b.measured > 0) && measuredTotal > 0;
  const factor = bands.map((b) => (calibrated && b.share > 0 ? (b.share / total) / (b.measured / measuredTotal) : 1));

  const throws = throwsFor(bands, f).map((t) => {
    const layers = t.parts.map((s, i) => {
      // Heights within the throw, from its own foot.
      const a = t.inverted ? t.z1 - s.z1 : s.z0 - t.z0, b = t.inverted ? t.z1 - s.z0 : s.z1 - t.z0;
      let vol = wallVolume(f, s.z0, s.z1);
      if (i === 0) vol += floorVolume(t.foot, f.wall, f.floor);
      return { band: s.band, clay: s.clay, seam: s.seam, from: a, to: b, at: [s.z0, s.z1], wall: s.z1 - s.z0, raw: vol * DENSITY * (1 + allowance) };
    });
    const rawTotal = layers.reduce((s, l) => s + l.raw, 0);
    const scaled = layers.map((l) => l.raw * factor[l.band]);
    const norm = rawTotal / (scaled.reduce((s, g) => s + g, 0) || 1);
    layers.forEach((l, i) => { l.grams = scaled[i] * norm; });
    const grams = layers.reduce((s, l) => s + l.grams, 0);
    const dome = domeLayers(layers.map((l) => l.grams), aspect);
    layers.forEach((l, i) => Object.assign(l, dome.layers[i]));
    return { ...t, layers, grams, lump: { base: dome.base, height: dome.height } };
  });

  // Clay to wedge, per body.
  const perClay = new Map();
  for (const t of throws) for (const l of t.layers) perClay.set(l.clay, (perClay.get(l.clay) || 0) + l.grams);

  const warnings = [];
  for (const t of throws) for (const l of t.layers) {
    const name = (swatches[l.clay] || {}).name || `Clay ${l.clay + 1}`;
    if (l.z1 - l.z0 < 0.8) warnings.push({ text: `${t.name}: the ${name} layer is ${(l.z1 - l.z0).toFixed(1)} cm thick in the lump. Layers under about 1 cm smear into their neighbours; give that band more height, or expect a blend.` });
  }
  const sh = used.map((c) => shrinkageOf(swatches[c] || swatches[0]));
  if (sh.length > 1 && Math.max(...sh) - Math.min(...sh) > 1.5) {
    warnings.push({ text: `The clays differ by ${(Math.max(...sh) - Math.min(...sh)).toFixed(1)} % in shrinkage. Throwing pulls hard on every join: throw a small test cylinder before a full piece.` });
  }
  return {
    form: f, shrinkage: shrink, scale: k, calibrated, allowance, aspect,
    throws,
    total: throws.reduce((s, t) => s + t.grams, 0),
    perClay: [...perClay.entries()].map(([clay, grams]) => ({ clay, grams })),
    joinDiameter: f.joined ? 2 * radiusAt(f, f.widestAt) : null,
    warnings,
  };
}

/** A starting band list for a form, foot to rim, using a palette's clays. */
export function defaultBands(formId, n) {
  const c = (i) => Math.min(n - 1, i);
  if (formId === 'moonjar' && n >= 5) {
    // Darkest at the foot, palest at the mouth; bronze at the join and one boundary below it.
    return [
      { clay: c(4), share: 17 }, { clay: c(3), share: 17, seam: true }, { clay: c(2), share: 16, seam: true },
      { clay: c(1), share: 20 }, { clay: c(0), share: 30 },
    ];
  }
  const k = Math.min(n, 4);
  return Array.from({ length: k }, (_, i) => ({ clay: c(n - 1 - i), share: 100 / k }));
}
