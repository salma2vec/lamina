/**
 * Trilobite: the dorsal shield seen from above, lying along the cane with
 * the head to the right. The head (cephalon) carries a glabella, an
 * occipital ring, eyes and genal spines. The thorax is a row of segments,
 * each an axial ring between two pleurae that sweep back towards the tail.
 * The tail (pygidium) has a few fused rings on its axis.
 *
 * Every piece is wrapped in a furrow sheet, so each segment is a region of
 * its own. Seams run along both sides of every furrow, and a finish such as
 * gold leaf can be cut and numbered piece by piece.
 */
import { outlineHeight } from '../cane/outline.js';
import { OUTSIDE, distanceTransform } from '../cane/morph.js';
import { rasterise, dropSlivers, mm } from './common.js';

const MATRIX = 0, FURROW = 1, AXIS = 2, PLEURA = 3;

/** Region ids. Tail rings are 7 to 9. Thorax segment k has ring 10 + 3k and pleurae 11 + 3k (upper) and 12 + 3k (lower). */
const R = { MATRIX: 0, CHEEKS: 1, GLABELLA: 2, OCCIPITAL: 3, EYE_UP: 4, EYE_DOWN: 5, TAIL: 6, TAIL_RING: 7, THORAX: 10 };
/** Thorax taper from the head to the tail, as a share of the half width. */
const TAPER = 0.2;

/** Clay of each region. */
function regionClay(r) {
  if (r === R.MATRIX) return MATRIX;
  if (r === R.EYE_UP || r === R.EYE_DOWN) return FURROW;
  if (r === R.CHEEKS || r === R.TAIL) return PLEURA;
  if (r === R.GLABELLA || r === R.OCCIPITAL || (r >= R.TAIL_RING && r < R.THORAX)) return AXIS;
  return (r - R.THORAX) % 3 === 0 ? AXIS : PLEURA;
}

/**
 * Shield geometry in unit coordinates (1 = cane width D), x along the body
 * with the head towards +x, y across it.
 * @param {Object} v template values
 * @param {{shape:string, aspect:number, size:number}} ctx
 */
export function trilobiteGeometry(v, ctx) {
  const Hout = outlineHeight(ctx.shape, ctx.aspect);
  const Lb = v.length;
  // Keep the shield and its spines inside the outline height.
  const W = Math.min((v.width * Lb) / 2, 0.44 * Hout);
  const N = Math.round(v.segments);
  const hc = v.head * Lb, hp = v.tail * Lb;
  const front = Lb / 2, back = -Lb / 2;
  const sc = front - hc, sp = back + hp;
  const ht = sc - sp, pitch = ht / N;
  const We = W * (1 - TAPER);
  const wT = (s) => W * (1 - (TAPER * (sc - s)) / ht);
  const a = (s) => v.axis * wT(s);
  const g0 = v.axis * W;
  const occ = 0.18 * hc;
  const glabEnd = 0.88 * hc;
  const glab = (s) => {
    const u = (s - sc - occ) / (glabEnd - occ);
    if (u < 0 || u > 1) return 0;
    const cap = Math.max(0, (u - 0.55) / 0.45);
    return g0 * (0.95 + 0.35 * u) * Math.sqrt(Math.max(0, 1 - cap * cap));
  };
  const gMid = g0 * 1.12;
  const eye = { s: sc + 0.45 * hc, t: gMid + 0.3 * (W - gMid), rs: 0.2 * hc, rt: 0.07 * W };
  const spine = v.spines > 0 ? { s0: sc + 0.05 * Lb, s1: sc - v.spines * Lb, b: 0.055 * Lb, out: 0.05 * Lb } : null;
  // Tail rings: as many as fit with a furrow between each, up to three.
  const tailAxis = 0.85 * hp;
  const tailRings = Math.max(1, Math.min(3, Math.floor((tailAxis * ctx.size) / (2.5 * v.furrow))));
  return { Lb, W, We, N, hc, hp, front, back, sc, sp, ht, pitch, wT, a, g0, occ, glabEnd, glab, eye, spine, tailAxis, tailRings };
}

/**
 * Region id at a point.
 * @param {ReturnType<typeof trilobiteGeometry>} g
 * @param {Object} v
 * @param {number} s along the body
 * @param {number} t across the body
 */
function regionAt(g, v, s, t) {
  const at = Math.abs(t);
  // Head.
  if (s >= g.sc) {
    const e = (s - g.sc) / g.hc;
    if (e * e + (t / g.W) ** 2 <= 1) {
      if (s < g.sc + g.occ && at <= g.g0) return R.OCCIPITAL;
      if (at <= g.glab(s)) return R.GLABELLA;
      if (v.eyes === 'yes' && ((s - g.eye.s) / g.eye.rs) ** 2 + ((at - g.eye.t) / g.eye.rt) ** 2 <= 1) return t > 0 ? R.EYE_UP : R.EYE_DOWN;
      return R.CHEEKS;
    }
  }
  // Genal spines: tapered horns from the back corners of the head, along the thorax.
  const sp = g.spine;
  if (sp && s <= sp.s0 && s >= sp.s1) {
    const q = (sp.s0 - s) / (sp.s0 - sp.s1);
    const mid = g.W - 0.4 * sp.b + q * (0.4 * sp.b + sp.out);
    if (Math.abs(at - mid) <= sp.b * (1 - q) ** 0.8) {
      // Inside the thorax the segments win; the spine lies outside them.
      if (!(s < g.sc && s >= g.sp && at <= g.wT(s))) return R.CHEEKS;
    }
  }
  // Thorax.
  if (s < g.sc && s >= g.sp) {
    const w = g.wT(s), ax = g.a(s);
    if (at > w) return R.MATRIX;
    const q = at > ax ? Math.min(1, (at - ax) / (w - ax)) : 0;
    const sEff = s + v.sweep * g.pitch * q ** 1.6;
    const k = Math.min(g.N - 1, Math.max(0, Math.floor((g.sc - sEff) / g.pitch)));
    if (at <= ax) return R.THORAX + 3 * k;
    return R.THORAX + 3 * k + (t > 0 ? 1 : 2);
  }
  // Tail.
  if (s < g.sp) {
    const e = (s - g.sp) / g.hp;
    if (e * e + (t / g.We) ** 2 > 1) return R.MATRIX;
    const d = g.sp - s;
    const ap = v.axis * g.We * (1 - d / g.tailAxis);
    if (ap > 0 && at <= ap) return R.TAIL_RING + Math.min(g.tailRings - 1, Math.floor(d / (g.tailAxis / g.tailRings)));
    return R.TAIL;
  }
  return R.MATRIX;
}

export const trilobite = {
  id: 'trilobite',
  name: 'Trilobite',
  summary: 'A trilobite shield seen from above. Head, thorax segments and tail, each piece wrapped in a furrow sheet.',
  outline: { shape: 'rectangle', aspect: 0.66 },
  seams: true,
  medium: 'Porcelain, sandalwood stoneware, iron-red and volcanic black clays',
  clays: [
    { name: 'Matrix (volcanic black)', colour: '#2a2622', shrinkage: 12 },
    { name: 'Furrow (maroon)', colour: '#6e2a22', shrinkage: 12 },
    { name: 'Axis (porcelain)', colour: '#efeae0', shrinkage: 13, white: true },
    { name: 'Pleurae (sandalwood)', colour: '#c9a27a', shrinkage: 12 },
  ],
  params: [
    { key: 'segments', label: 'Thorax segments', type: 'range', min: 6, max: 16, step: 1, default: 10 },
    { key: 'length', label: 'Shield length', type: 'range', min: 0.5, max: 0.95, step: 0.01, default: 0.86, unit: '× cane' },
    { key: 'width', label: 'Shield width', type: 'range', min: 0.4, max: 0.8, step: 0.01, default: 0.62, unit: '× length' },
    { key: 'axis', label: 'Axial lobe', type: 'range', min: 0.2, max: 0.5, step: 0.01, default: 0.32, unit: '× width' },
    { key: 'head', label: 'Head', type: 'range', min: 0.2, max: 0.4, step: 0.01, default: 0.28, unit: '× length' },
    { key: 'tail', label: 'Tail', type: 'range', min: 0.1, max: 0.28, step: 0.01, default: 0.17, unit: '× length' },
    { key: 'sweep', label: 'Rib sweep', type: 'range', min: 0, max: 1.5, step: 0.05, default: 0.6, unit: '× segment' },
    { key: 'spines', label: 'Genal spines', type: 'range', min: 0, max: 0.5, step: 0.01, default: 0.3, unit: '× length' },
    { key: 'furrow', label: 'Furrow sheet', type: 'range', min: 0.5, max: 3, step: 0.1, default: 1.2, unit: 'mm' },
    { key: 'eyes', label: 'Eyes', type: 'choice', default: 'yes', options: [{ id: 'yes', name: 'Eyes' }, { id: 'no', name: 'No eyes' }] },
  ],

  /**
   * @param {Object} v parameter values
   * @param {{G:number, size:number, shape:string, aspect:number, length?:number}} ctx size = cane width D in mm
   */
  generate(v, ctx) {
    const { G, size: D, shape, aspect } = ctx;
    const L = ctx.length ?? 150;
    const g = trilobiteGeometry(v, ctx);
    const regions = R.THORAX + 3 * g.N;
    const reg = rasterise((x, y) => regionAt(g, v, x, y), { G, shape, aspect, levels: regions });

    // Furrows: a full sheet round the outside of the shield, half a sheet each side of every inner boundary.
    const f = (v.furrow / D) * G;
    const body = new Uint8Array(G * G), notEdge = new Uint8Array(G * G).fill(1);
    for (let i = 0; i < G * G; i++) body[i] = reg[i] !== OUTSIDE && reg[i] !== R.MATRIX ? 1 : 0;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const i = y * G + x;
      if (!body[i]) continue;
      const n = [x > 0 ? i - 1 : -1, x < G - 1 ? i + 1 : -1, y > 0 ? i - G : -1, y < G - 1 ? i + G : -1];
      if (n.some((j) => j >= 0 && body[j] && reg[j] !== reg[i])) notEdge[i] = 0;
    }
    const toMatrix = distanceTransform(body, G, G);
    const toEdge = distanceTransform(notEdge, G, G);
    let labels = new Uint8Array(G * G);
    for (let i = 0; i < G * G; i++) {
      const r = reg[i];
      if (r === OUTSIDE) { labels[i] = OUTSIDE; continue; }
      if (r === R.MATRIX) { labels[i] = MATRIX; continue; }
      labels[i] = toMatrix[i] < f + 0.5 || toEdge[i] < f / 2 - 0.5 ? FURROW : regionClay(r);
    }
    // Parts at build size.
    const u = (x) => x * D;
    const fm = v.furrow;
    const seg = u(g.pitch) - fm;
    // Segments can be thinner than the furrow sheet; keep them.
    labels = dropSlivers(labels, G, Math.max(0.3, Math.min(fm, seg)), D);

    const a0 = u(g.a(g.sc)), a1 = u(g.a(g.sp));
    const w0 = u(g.W), w1 = u(g.We);
    const furrowPx = labels.reduce((n, l) => n + (l === FURROW ? 1 : 0), 0);
    const furrowWidth = (furrowPx * (D / G) ** 2) / fm;
    const tailRing = u(g.tailAxis / g.tailRings) - fm;
    const parts = [
      { name: 'Furrow sheet', clay: FURROW, qty: 1, size: `${mm(fm)} thick, about ${Math.round(furrowWidth)} mm wide in all × ${mm(L)}` },
      { name: 'Axial ring', clay: AXIS, qty: g.N, size: `${mm(seg)} × ${mm(2 * a0)} at the head to ${mm(2 * a1)} at the tail × ${mm(L)}` },
      { name: 'Pleura', clay: PLEURA, qty: 2 * g.N, size: `${mm(seg)} × ${mm(w0 - a0 - fm)} to ${mm(w1 - a1 - fm)} × ${mm(L)}` },
      { name: 'Occipital ring', clay: AXIS, qty: 1, size: `${mm(u(g.occ) - fm)} × ${mm(2 * u(g.g0))} × ${mm(L)}` },
      { name: 'Glabella', clay: AXIS, qty: 1, size: `${mm(u(g.glabEnd - g.occ))} long, ${mm(2 * u(g.g0) * 1.3)} wide at the front × ${mm(L)}` },
      { name: 'Head shield', clay: PLEURA, qty: 1, size: `half-moon ${mm(u(g.hc))} × ${mm(2 * w0)} × ${mm(L)}` },
    ];
    if (v.eyes === 'yes') parts.push({ name: 'Eye', clay: FURROW, qty: 2, size: `oval roll ${mm(2 * u(g.eye.rs))} × ${mm(2 * u(g.eye.rt))} × ${mm(L)}` });
    if (g.spine) parts.push({ name: 'Genal spine', clay: PLEURA, qty: 2, size: `${mm(2 * u(g.spine.b))} at the base, ${mm(u(g.spine.s0 - g.spine.s1))} long, tapered × ${mm(L)}` });
    parts.push(
      { name: 'Tail ring', clay: AXIS, qty: g.tailRings, size: `${mm(tailRing)} × up to ${mm(2 * u(v.axis * g.We))}, tapering × ${mm(L)}` },
      { name: 'Tail shield', clay: PLEURA, qty: 1, size: `half-moon ${mm(u(g.hp))} × ${mm(2 * w1)} × ${mm(L)}` },
      { name: 'Matrix', clay: MATRIX, qty: 1, size: 'packed around the shield to the outline' },
    );
    const sweepMm = v.sweep * u(g.pitch);
    const steps = [
      `Roll the furrow sheet first, ${mm(fm)} thick, and keep it covered. It goes between every two pieces and round the whole shield, and becomes the dark line of each furrow.`,
      `Thorax axis: stack the ${g.N} axial rings from the head end with a furrow sheet between each. Wrap the stack along both sides in furrow sheet for the axial furrows.`,
      `Each side: stack ${g.N} pleurae with a furrow sheet between each.${sweepMm > 0.2 ? ` Bend the outer end of each pleura about ${mm(sweepMm)} towards the tail, so the ribs sweep back.` : ''} Set the two stacks against the axis, segment to segment.`,
      `Head: wrap the occipital ring and the glabella in furrow sheet and fit the head shield round them${v.eyes === 'yes' ? '. Press an eye into the shield on each side of the glabella' : ''}.${g.spine ? ' Lay a genal spine from each back corner of the head along the side of the thorax.' : ''}`,
      `Tail: ${g.tailRings > 1 ? `stack the ${g.tailRings} tail rings on the axis line with furrow sheet between them, narrowest last,` : 'set the tail ring on the axis line'} and fit the tail shield round ${g.tailRings > 1 ? 'them' : 'it'}.`,
      'Join head, thorax and tail with a furrow sheet between each. Wrap the whole shield in furrow sheet, then pack matrix clay round it to the outline.',
      'Rest until all clays are equally firm. Reduce by pressing on all four sides, not by rolling: a rolled figure twists.',
      'Each segment is its own region, so a finish can go on the axis or the pleurae alone. With gold leaf on a clay, the build sheet numbers every piece to cut.',
    ];
    if (seg < fm) steps.unshift(`At this size each segment is ${mm(Math.max(0, seg))}, thinner than the ${mm(fm)} furrow sheet. Use fewer segments, a thinner furrow sheet or a larger cane.`);
    return {
      labels, levels: 4,
      assembly: { parts, steps, segments: g.N, pitch: u(g.pitch), length: u(g.Lb), width: 2 * w0 },
    };
  },
};
