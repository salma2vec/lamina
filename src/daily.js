/** Date-seeded daily study selection (same for everyone on a given local date). */
import { SPECIMENS, mulberry32 } from './volume/synthetic.js';

/** Local date as YYYY-MM-DD. */
export function localDateString(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** FNV-1a hash of a string to a 32-bit seed. */
export function hashSeed(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

/**
 * Pick a specimen, plane and section window from a seed.
 * Offsets are in voxels for the 128-voxel synthetic volumes.
 * @param {number} seed
 * @param {{plane?:'random'|'cross'|'lengthwise'}} [opt] cross cuts across the
 *   specimen's long (z) axis; lengthwise cuts along it; random may do either, tilted
 */
export function pickStudy(seed, opt = {}) {
  const r = mulberry32(seed);
  const spec = SPECIMENS[Math.floor(r() * SPECIMENS.length)];
  const axes = ['xy', 'xz', 'yz'];
  const keepAxis = r() < 0.65;
  let axis = keepAxis ? spec.plane.axis : axes[Math.floor(r() * 3)];
  const fixed = opt.plane === 'cross' || opt.plane === 'lengthwise';
  const tilt = fixed ? 12 : 40;
  if (opt.plane === 'cross') axis = 'xy';
  else if (opt.plane === 'lengthwise' && axis === 'xy') axis = r() < 0.5 ? 'xz' : 'yz';
  // A random pick keeps the specimen's own window only when it kept its axis.
  const same = fixed ? axis === spec.plane.axis : keepAxis;
  const plane = {
    axis,
    offset: Math.round(((same ? spec.plane.offset : 0) + (r() - 0.5) * 24) * 2) / 2,
    tiltA: Math.round((r() - 0.5) * tilt),
    tiltB: Math.round((r() - 0.5) * tilt),
  };
  const crop = {
    zoom: Math.round(spec.crop.zoom * (0.9 + r() * 0.35) * 100) / 100,
    rotation: Math.round(r() * 360 - 180),
    ox: same ? spec.crop.ox : 0,
    oy: same ? spec.crop.oy : 0,
  };
  return { id: spec.id, spec, plane, crop };
}

/**
 * Pick a template and parameter values from a seed. Each range parameter
 * moves from its default by up to 30 % of its range, on its step grid, so the
 * study stays a buildable cane; each choice takes one of its options.
 * @param {number} seed
 * @param {{id:string, params:Object[]}[]} templates
 * @returns {{id:string, values:Object}}
 */
export function pickTemplateStudy(seed, templates) {
  const r = mulberry32(seed);
  const t = templates[Math.floor(r() * templates.length)];
  const values = {};
  for (const q of t.params) {
    if (q.type === 'choice') values[q.key] = q.options[Math.floor(r() * q.options.length)].id;
    else if (q.type === 'layers') values[q.key] = q.default.map((l) => ({ ...l }));
    else {
      const span = (q.max - q.min) * 0.3;
      const v = Math.min(q.max, Math.max(q.min, q.default + (r() * 2 - 1) * span));
      values[q.key] = +(q.min + Math.round((v - q.min) / q.step) * q.step).toFixed(6);
    }
  }
  return { id: t.id, values };
}
