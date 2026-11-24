/**
 * Seams: the boundary lines between clay bodies in a cane section.
 * Lines are traced on a smoothed indicator field (as for the SVG export),
 * then each contour segment is kept only if the clays on its two sides are
 * a selected pair. Pure; no DOM.
 */
import { OUTSIDE } from './morph.js';
import { traceContours, levelField } from './vectorise.js';

/**
 * Clay index per pixel from level labels and the level-to-clay mapping.
 * @param {Uint8Array} labels
 * @param {number[]} mapping swatch index per level
 * @returns {Uint8Array} swatch index per pixel, OUTSIDE outside the outline
 */
export function clayGrid(labels, mapping) {
  const out = new Uint8Array(labels.length);
  for (let i = 0; i < labels.length; i++) {
    const l = labels[i];
    out[i] = l === OUTSIDE ? OUTSIDE : mapping[l] ?? l;
  }
  return out;
}

/** Key of an unordered clay pair, smaller index first: "0|3". */
export const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Pairs of clays that touch somewhere in the grid, with the number of
 * touching pixel edges. Pairs with OUTSIDE are not seams.
 * @param {Uint8Array} grid
 * @param {number} w
 * @param {number} h
 * @returns {Map<string, number>}
 */
export function touchingPairs(grid, w, h) {
  const m = new Map();
  const add = (a, b) => {
    if (a === b || a === OUTSIDE || b === OUTSIDE) return;
    const k = pairKey(a, b);
    m.set(k, (m.get(k) || 0) + 1);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const a = grid[y * w + x];
    if (x + 1 < w) add(a, grid[y * w + x + 1]);
    if (y + 1 < h) add(a, grid[(y + 1) * w + x]);
  }
  return m;
}

/**
 * Boundary lines between values of a grid.
 * @param {Uint8Array} grid
 * @param {number} w
 * @param {number} h
 * @param {(a:number, b:number) => boolean} accept called with a < b; OUTSIDE is never passed
 * @returns {{a:number, b:number, pts:number[], closed:boolean}[]} polylines in
 *   pixel units, pixel (x, y) centred at (x + 0.5, y + 0.5)
 */
export function boundaryLines(grid, w, h, accept) {
  const values = new Set();
  for (let i = 0; i < grid.length; i++) if (grid[i] !== OUTSIDE) values.add(grid[i]);
  const at = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y);
    return i < 0 || j < 0 || i >= w || j >= h ? OUTSIDE : grid[j * w + i];
  };
  const lines = [];
  for (const a of [...values].sort((p, q) => p - q)) {
    // Trace a's regions; a segment is a seam if the other side is a larger value b.
    const loops = traceContours(levelField(grid, w, h, a), w, h, 0.5);
    for (const loop of loops) {
      const n = loop.length / 2;
      const other = new Int16Array(n).fill(-1);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const x0 = loop[i * 2], y0 = loop[i * 2 + 1], x1 = loop[j * 2], y1 = loop[j * 2 + 1];
        const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
        const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        const nx = -dy / L, ny = dx / L;
        const e = 0.9;
        const s1 = at(mx + nx * e, my + ny * e), s2 = at(mx - nx * e, my - ny * e);
        const b = s1 === a ? s2 : s2 === a ? s1 : -1;
        if (b > a && b !== OUTSIDE && accept(a, b)) other[i] = b;
      }
      for (const run of runs(other)) {
        const pts = [];
        for (let k = 0; k <= run.count; k++) {
          if (run.closed && k === run.count) break;
          const i = (run.start + k) % n;
          pts.push(loop[i * 2], loop[i * 2 + 1]);
        }
        if (pts.length >= 4) lines.push({ a, b: run.b, pts, closed: run.closed });
      }
    }
  }
  return lines;
}

/**
 * Runs of equal non-negative values around a closed loop of segments.
 * @param {Int16Array} v other-side value per segment, -1 for none
 * @returns {{start:number, count:number, b:number, closed:boolean}[]} count = segments in the run
 */
function runs(v) {
  const n = v.length;
  if (v.every((x) => x === v[0])) return v[0] >= 0 ? [{ start: 0, count: n, b: v[0], closed: true }] : [];
  // Start just after a change so no run wraps across the start.
  let s = 0;
  while (v[s] === v[(s + n - 1) % n]) s++;
  const out = [];
  let i = 0;
  while (i < n) {
    const k = (s + i) % n, b = v[k];
    let c = 1;
    while (i + c < n && v[(s + i + c) % n] === b) c++;
    if (b >= 0) out.push({ start: k, count: c, b, closed: false });
    i += c;
  }
  return out;
}

/** Length of a polyline in its own units. */
export function lineLength(pts, closed) {
  let L = 0;
  const n = pts.length / 2;
  for (let i = 1; i < n; i++) L += Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
  if (closed && n > 2) L += Math.hypot(pts[0] - pts[n * 2 - 2], pts[1] - pts[n * 2 - 1]);
  return L;
}

/**
 * Douglas-Peucker simplification of an open polyline (closed lines go
 * through simplifyLoop in vectorise.js).
 * @param {number[]} pts flat coordinates
 * @param {number} tol
 */
export function simplifyLine(pts, tol) {
  const n = pts.length / 2;
  if (n < 3 || tol <= 0) return pts;
  const keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = pts[a * 2], ay = pts[a * 2 + 1], dx = pts[b * 2] - ax, dy = pts[b * 2 + 1] - ay;
    const L = Math.hypot(dx, dy) || 1e-9;
    let md = -1, mi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i * 2] - ax) * dy - (pts[i * 2 + 1] - ay) * dx) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1]);
  return out;
}

/**
 * Seam lines between selected clay pairs.
 * @param {Uint8Array} labels level labels
 * @param {number[]} mapping swatch index per level
 * @param {number} G grid size
 * @param {'all'|string[]} pairs 'all' for every boundary between two clays, or pair keys like "2|3"
 * @param {number} [tol] simplification tolerance, pixels
 * @returns {{a:number, b:number, pts:number[], closed:boolean, length:number}[]} length in pixels
 */
export function seamLines(labels, mapping, G, pairs, tol = 0.35) {
  const grid = clayGrid(labels, mapping);
  const want = pairs === 'all' ? null : new Set(pairs);
  const raw = boundaryLines(grid, G, G, (a, b) => !want || want.has(pairKey(a, b)));
  return raw.map((l) => {
    const pts = l.closed ? simplifyClosed(l.pts, tol) : simplifyLine(l.pts, tol);
    return { a: l.a, b: l.b, pts, closed: l.closed, length: lineLength(pts, l.closed) };
  });
}

function simplifyClosed(pts, tol) {
  // Split at the far point so both halves are open lines.
  const n = pts.length / 2;
  if (n < 8) return pts;
  const mid = n >> 1;
  const a = simplifyLine(pts.slice(0, mid * 2 + 2), tol);
  const b = simplifyLine(pts.slice(mid * 2).concat(pts.slice(0, 2)), tol);
  return a.slice(0, -2).concat(b.slice(0, -2));
}
