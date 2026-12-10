/**
 * Deterministic synthetic study volumes. Each generator is procedural and
 * seeded; none is derived from a real specimen. Values are 8-bit.
 */

/** Specimen catalogue: id, display name, one-line description, default plane and crop. */
export const SPECIMENS = [
  {
    id: 'osteon',
    name: 'Osteon bone',
    description: 'Cortical bone. Packed Haversian systems with concentric lamellae, central canals and cement lines.',
    plane: { axis: 'xy', offset: 0, tiltA: 0, tiltB: 0 },
    crop: { zoom: 1.9, rotation: 0, ox: 0, oy: 0 },
    levels: 3,
  },
  {
    id: 'ammonite',
    name: 'Ammonite',
    description: 'Log-spiral shell. Chambers divided by frilled septa; the body chamber is filled with sediment.',
    plane: { axis: 'xy', offset: 2, tiltA: 0, tiltB: 0 },
    crop: { zoom: 1.04, rotation: 0, ox: 0, oy: 0 },
    levels: 3,
  },
  {
    id: 'stromatolite',
    name: 'Stromatolite',
    description: 'Microbial mat growth. Crinkly laminae stacked into domes and columns, sand between, a calcite vein across.',
    plane: { axis: 'xz', offset: 0, tiltA: 0, tiltB: 0 },
    crop: { zoom: 1.6, rotation: 0, ox: -5, oy: -12 },
    levels: 3,
  },
  {
    id: 'wood',
    name: 'Petrified wood',
    description: 'Silicified conifer stem. Radial files of cells, growth rings and rays.',
    plane: { axis: 'xy', offset: 0, tiltA: 0, tiltB: 0 },
    crop: { zoom: 2, rotation: 0, ox: 12, oy: 10 },
    levels: 3,
  },
  {
    id: 'frond',
    name: 'Rangeomorph frond',
    description: 'Ediacaran frond. Self-similar fractal branching, preserved in fine sediment.',
    plane: { axis: 'xz', offset: 0, tiltA: 0, tiltB: 0 },
    crop: { zoom: 1.05, rotation: 0, ox: 0, oy: 0 },
    levels: 3,
  },
];

/** Seeded PRNG (mulberry32). Returns a function giving floats in [0,1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer hash to [0,1). */
function hash3(x, y, z, s) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(s, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Seeded 3D value noise in [-1,1], using a permutation table. */
function makeNoise(seed) {
  const rnd = mulberry32(seed * 977 + 13);
  const P = new Uint8Array(512);
  const V = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; V[i] = rnd() * 2 - 1; }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  return (x, y, z) => {
    const xf = Math.floor(x), yf = Math.floor(y), zf = Math.floor(z);
    const xi = xf & 255, yi = yf & 255, zi = zf & 255;
    const fx = x - xf, fy = y - yf, fz = z - zf;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
    const a = P[xi] + yi, b = P[xi + 1] + yi;
    const aa = P[a] + zi, ab = P[a + 1] + zi, ba = P[b] + zi, bb = P[b + 1] + zi;
    const x00 = V[P[aa]] + (V[P[ba]] - V[P[aa]]) * ux;
    const x10 = V[P[ab]] + (V[P[bb]] - V[P[ab]]) * ux;
    const x01 = V[P[aa + 1]] + (V[P[ba + 1]] - V[P[aa + 1]]) * ux;
    const x11 = V[P[ab + 1]] + (V[P[bb + 1]] - V[P[ab + 1]]) * ux;
    const y0 = x00 + (x10 - x00) * uy;
    return y0 + (x01 + (x11 - x01) * uy - y0) * uz;
  };
}

function makeFbm(seed, octaves = 4) {
  const n = makeNoise(seed);
  return (x, y, z) => {
    let s = 0, a = 0.5, f = 1;
    for (let o = 0; o < octaves; o++) { s += a * n(x * f, y * f, z * f); a *= 0.5; f *= 2.03; }
    return s;
  };
}

const hyp = (a, b) => Math.sqrt(a * a + b * b);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

/**
 * Generate a synthetic volume.
 * @param {string} id specimen id
 * @param {number} [size] edge length in voxels
 * @param {number} [seed]
 * @param {(p:number)=>void} [onProgress]
 * @returns {{dims:number[], spacing:number[], spacingKnown:boolean, data:Uint8Array, scale:number}}
 */
export function generate(id, size = 128, seed = 1, onProgress) {
  const gen = GENERATORS[id];
  if (!gen) throw new Error(`Unknown synthetic specimen "${id}".`);
  const N = size;
  const data = new Uint8Array(N * N * N);
  const field = gen(seed, N);
  for (let k = 0; k < N; k++) {
    const z = ((k + 0.5) / N) * 2 - 1;
    const slice = field.slice ? field.slice(z) : null;
    for (let j = 0; j < N; j++) {
      const y = ((j + 0.5) / N) * 2 - 1;
      for (let i = 0; i < N; i++) {
        const x = ((i + 0.5) / N) * 2 - 1;
        let v = field.at(x, y, z, slice);
        v += 0.05 * (hash3(i, j, k, seed) - 0.5);
        data[i + j * N + k * N * N] = clamp01(v) * 255;
      }
    }
    if (onProgress && (k & 3) === 0) onProgress(k / N);
  }
  return { dims: [N, N, N], spacing: [1, 1, 1], spacingKnown: false, data, scale: 1 / 255 };
}

const GENERATORS = {
  osteon(seed) {
    const rnd = mulberry32(seed * 101 + 1);
    const fbm = makeFbm(seed + 11, 3);
    const lac = makeNoise(seed + 23);
    const os = [];
    // Poisson-disk-like dart throwing over a margin-extended square.
    for (let tries = 0; tries < 6000 && os.length < 220; tries++) {
      const x = rnd() * 2.6 - 1.3, y = rnd() * 2.6 - 1.3;
      const R = 0.13 + rnd() * 0.08;
      if (os.some((o) => hyp(o.x - x, o.y - y) < (o.R + R) * 0.72)) continue;
      os.push({
        x, y, R,
        rc: R * (0.16 + rnd() * 0.12),
        lam: 3 + Math.floor(rnd() * 3),
        dx: (rnd() - 0.5) * 0.18, dy: (rnd() - 0.5) * 0.18,
        ph: rnd() * 6.28, order: rnd(),
      });
    }
    os.sort((a, b) => a.order - b.order);
    const volk = Array.from({ length: 2 }, () => ({
      y: rnd() * 1.6 - 0.8, z: rnd() * 1.6 - 0.8, a: (rnd() - 0.5) * 1.2,
    }));
    const theta = rnd() * Math.PI;
    const CELL = 0.4, GN = 10, G0 = 2;
    return {
      slice(z) {
        const grid = Array.from({ length: GN * GN }, () => []);
        const cs = os.map((o, idx) => {
          const cx = o.x + o.dx * z + 0.02 * Math.sin(z * 3 + o.ph);
          const cy = o.y + o.dy * z + 0.02 * Math.cos(z * 2.5 + o.ph);
          const gx = Math.floor(cx / CELL) + G0, gy = Math.floor(cy / CELL) + G0;
          if (gx >= 0 && gy >= 0 && gx < GN && gy < GN) grid[gy * GN + gx].push(idx);
          return { cx, cy };
        });
        return { grid, cs };
      },
      at(x, y, z, s) {
        let best = -1, br = 0;
        const gx = Math.floor(x / CELL) + G0, gy = Math.floor(y / CELL) + G0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const xx = gx + a, yy = gy + b;
          if (xx < 0 || yy < 0 || xx >= GN || yy >= GN) continue;
          const l = s.grid[yy * GN + xx];
          for (const idx of l) {
            if (idx < best) continue;
            const o = os[idx];
            const ddx = x - s.cs[idx].cx, ddy = y - s.cs[idx].cy;
            const r2 = ddx * ddx + ddy * ddy;
            if (r2 < o.R * o.R) { best = idx; br = Math.sqrt(r2); }
          }
        }
        let v;
        const dots = lac(x * 24, y * 24, z * 10);
        if (best >= 0) {
          const o = os[best];
          if (br < o.rc) v = 0.07 + 0.04 * fbm(x * 9, y * 9, z * 9);
          else if (o.R - br < 0.018) v = 0.3;
          else {
            const ph = (br - o.rc) / ((o.R - o.rc) / o.lam);
            v = 0.66 + 0.11 * Math.cos(ph * 2 * Math.PI) + 0.04 * fbm(x * 6, y * 6, z * 3);
            if (dots > 0.62 && Math.abs(Math.cos(ph * Math.PI)) > 0.6) v -= 0.3;
          }
        } else {
          const t = (x * Math.cos(theta) + y * Math.sin(theta)) + 0.25 * fbm(x * 2, y * 2, z * 2);
          v = 0.58 + 0.1 * Math.cos((t / 0.07) * 2 * Math.PI) + 0.05 * fbm(x * 5, y * 5, z * 5);
          if (dots > 0.66) v -= 0.28;
        }
        for (const c of volk) {
          const yy = c.y + c.a * x;
          if (hyp(y - yy, z - c.z) < 0.018) { v = 0.08; break; }
        }
        return v;
      },
    };
  },

  ammonite(seed) {
    const rnd = mulberry32(seed * 131 + 7);
    const fbm = makeFbm(seed + 31, 4);
    const crys = makeNoise(seed + 41);
    const W = 2.25 + rnd() * 0.2;
    const b = Math.log(W) / (2 * Math.PI);
    const c = ((W - 1) / (W + 1)) * 0.97;
    const thMax = 4.3 * 2 * Math.PI;
    const rOut = 0.64;
    const a = rOut / Math.exp(b * thMax);
    const thMin = 0.6 * 2 * Math.PI;
    const zs = 0.82;
    const body = 1.3 * Math.PI;
    const nSept = 11 + Math.floor(rnd() * 3);
    const dTh = (2 * Math.PI) / nSept;
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6];
    const fold = (psi) => (
      0.55 * Math.sin(5 * psi + ph[0]) + 0.25 * Math.sin(11 * psi + ph[1]) +
      0.13 * Math.sin(23 * psi + ph[2]) + 0.07 * Math.sin(47 * psi + ph[3])
    );
    return {
      at(x, y, z) {
        const rho = hyp(x, y);
        const phi = Math.atan2(y, x);
        let v = 0.22 + 0.07 * fbm(x * 3, y * 3, z * 3);
        for (let k = 0; k < 7; k++) {
          const th = phi + Math.PI + 2 * Math.PI * k;
          if (th < thMin || th > thMax) continue;
          const r = a * Math.exp(b * th);
          const w = c * r;
          const dr = rho - r;
          const dz = z / zs;
          const q = hyp(dr, dz) / w;
          if (q >= 1) continue;
          const t = Math.max(0.006, 0.075 * w);
          const psi = Math.atan2(dz, dr);
          if (q > 1 - t / w) return 0.9 + 0.04 * fbm(x * 20, y * 20, z * 20);
          // Siphuncle near the venter.
          if (hyp(dr - 0.78 * w, dz) < 0.07 * w) return 0.42;
          if (th > thMax - body) {
            return 0.36 + 0.09 * fbm(x * 7, y * 7, z * 7);
          }
          const curve = 0.22 * (dr / w) * (dr / w) - 0.12 * (dr / w);
          const sPos = (thMax - body - th + dTh * (curve + 0.3 * fold(psi) * q ** 3)) / dTh;
          const dist = Math.abs(sPos - Math.round(sPos)) * dTh * r;
          if (dist < Math.max(0.004, 0.035 * w)) return 0.86;
          const cr = crys(x * 30, y * 30, z * 30);
          return 0.56 + 0.08 * cr + 0.04 * fbm(x * 9, y * 9, z * 9);
        }
        return v;
      },
    };
  },

  stromatolite(seed, N) {
    const rnd = mulberry32(seed * 151 + 3);
    const fbm = makeFbm(seed + 51, 3);
    const fine = makeNoise(seed + 52);
    const grain = makeNoise(seed + 53);
    const base = -0.72;
    // Dome centres on a jittered hex lattice.
    const domes = [];
    for (let gy = -3; gy <= 3; gy++) for (let gx = -3; gx <= 3; gx++) {
      domes.push({ x: gx * 0.55 + (gy & 1) * 0.275 + (rnd() - 0.5) * 0.26, y: gy * 0.48 + (rnd() - 0.5) * 0.24, r: 0.2 + rnd() * 0.16 });
    }
    // Dome field in 0..1 over the bedding plane: the highest bump at each point.
    const dome = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N) * 2 - 1, y = ((j + 0.5) / N) * 2 - 1;
      let m = 0;
      for (const d of domes) {
        const q = ((x - d.x) ** 2 + (y - d.y) ** 2) / (d.r * d.r);
        // Flat-topped bump: rounded crests, steep sides.
        if (q < 6) m = Math.max(m, Math.exp(-(q ** 1.6)));
      }
      dome[j * N + i] = m + 0.05 * fbm(x * 4, y * 4, 0.37);
    }
    // Laminae in growth order: light carbonate and dark organic couplets,
    // with an occasional bright band and a few mid-tone groups.
    const t0 = [], tone = [];
    for (let t = 0, k = 0; t < 3; k++) {
      t0.push(t);
      if (k % 2 === 0) { tone.push(rnd() < 0.16 ? 0.94 : rnd() < 0.3 ? 0.6 : 0.78); t += 0.05 + rnd() * 0.05; }
      else { tone.push(rnd() < 0.5 ? 0.22 : 0.42); t += 0.025 + rnd() * 0.03; }
    }
    const STEP = 0.002, lut = new Float32Array(Math.ceil(3 / STEP));
    for (let i = 0, k = 0; i < lut.length; i++) { while (k + 1 < t0.length && t0[k + 1] <= i * STEP) k++; lut[i] = tone[k]; }
    const toneAt = (t) => lut[Math.max(0, Math.min(lut.length - 1, Math.floor(t / STEP)))];
    const RELIEF = 0.8;
    return {
      at(x, y, z) {
        const i = Math.max(0, Math.min(N - 1, Math.floor(((x + 1) / 2) * N)));
        const j = Math.max(0, Math.min(N - 1, Math.floor(((y + 1) / 2) * N)));
        const D = dome[j * N + i];
        // Flat laminated mat under the domes.
        if (z < base) return toneAt(2.2 + (base - z) * 0.9 + 0.01 * fine(x * 18, y * 18, z * 4));
        // Growth time: laminae are level sets, thicker over the crests.
        let t = (z - base) / (1 + RELIEF * D);
        t += 0.015 * fine(x * 24, y * 24, t * 9) + 0.022 * fbm(x * 6, y * 6, t * 3);
        // Sandy sediment fills the troughs as the domes grow into columns, and buries the top.
        const trough = 0.5 * smooth(0.25, 1.1, t);
        const edge = D - trough;
        const sand = 0.34 + 0.07 * grain(x * 38, y * 38, z * 38) + 0.04 * fbm(x * 9, y * 9, z * 9);
        if (t > 1.3 || edge < 0) return sand;
        let v = toneAt(t);
        // Small voids (fenestrae) in the light laminae.
        if (v > 0.7 && grain(x * 15 + 7, y * 15, z * 15) > 0.66) v = 0.3;
        // A calcite vein cuts across everything.
        const vein = 0.6 * x - 0.24 * y + 0.76 * z - 0.12 + 0.03 * fbm(x * 5, y * 5, z * 5);
        if (Math.abs(vein) < 0.02 * (1 + 0.6 * fine(x * 9, y * 9, z * 9))) v = 0.97;
        // Soft contact with the sediment.
        return edge < 0.02 ? sand + (v - sand) * (edge / 0.02) : v;
      },
    };
  },

  wood(seed) {
    const rnd = mulberry32(seed * 171 + 5);
    const fbm = makeFbm(seed + 61, 3);
    const cx = -0.6, cy = -0.5;
    const rings = [0.08];
    while (rings[rings.length - 1] < 3) rings.push(rings[rings.length - 1] + 0.3 + rnd() * 0.16);
    const tang = 0.068;
    const files = rings.map((r, i) => Math.round((2 * Math.PI * ((r + (rings[i + 1] || r + 0.3)) / 2)) / tang));
    const se = 0.075, sl = 0.032;
    // Cumulative radial cell count inside a ring, as a 64-step table.
    const lut = new Float32Array(65);
    for (let i = 1; i <= 64; i++) {
      const t = (i - 0.5) / 64;
      lut[i] = lut[i - 1] + 1 / 64 / (se + (sl - se) * t ** 2.5);
    }
    return {
      at(x, y, z) {
        const dx = x - cx, dy = y - cy;
        const r = hyp(dx, dy) + 0.02 * fbm(x * 1.5, y * 1.5, z * 0.4);
        const phi = Math.atan2(dy, dx) + 0.05 * z + Math.PI;
        if (r < 0.08) return 0.45 + 0.08 * fbm(x * 20, y * 20, z * 4);
        let ri = 0;
        while (ri < rings.length - 2 && rings[ri + 1] <= r) ri++;
        const w = rings[ri + 1] - rings[ri];
        const t = (r - rings[ri]) / w;
        const li = Math.min(63, Math.floor(t * 64));
        const u = (lut[li] + (lut[li + 1] - lut[li]) * (t * 64 - li)) * w;
        const ft = (phi / (2 * Math.PI)) * files[ri];
        const file = Math.floor(ft);
        const fu = u - Math.floor(u);
        const fv = ft - file;
        const late = t ** 2.5;
        const isRay = hash3(file, ri, 0, seed) < 0.12 && hash3(file, Math.floor((z + 1) / 0.12), 1, seed) < 0.7;
        const wall = 0.14 + 0.2 * late;
        if (t > 0.985) return 0.9;
        if (isRay) {
          const ru = u * 0.4 - Math.floor(u * 0.4);
          return fv < 0.16 || fv > 0.84 || ru < 0.1 ? 0.84 : 0.6 + 0.04 * fbm(x * 9, y * 9, z * 9);
        }
        if (fu < wall || fv < wall * 0.8) return 0.84 + 0.03 * fbm(x * 9, y * 9, z * 2);
        const fill = hash3(file, Math.floor(u), ri, seed + 9) < 0.06;
        return (fill ? 0.56 : 0.15 + 0.1 * late) + 0.04 * fbm(x * 12, y * 12, z * 3);
      },
    };
  },

  frond(seed, N) {
    const rnd = mulberry32(seed * 191 + 9);
    const fbm = makeFbm(seed + 71, 3);
    const fine = makeNoise(seed + 72);
    const R = 256;
    const M = new Float32Array(R * R);
    const toPx = (p) => ((p + 1) / 2) * R;
    const stamp = (x0, z0, x1, z1, rad, val) => {
      const ax = toPx(x0), az = toPx(z0), bx = toPx(x1), bz = toPx(z1), rp = (rad / 2) * R + 0.6;
      const minx = Math.max(0, Math.floor(Math.min(ax, bx) - rp - 1)), maxx = Math.min(R - 1, Math.ceil(Math.max(ax, bx) + rp + 1));
      const minz = Math.max(0, Math.floor(Math.min(az, bz) - rp - 1)), maxz = Math.min(R - 1, Math.ceil(Math.max(az, bz) + rp + 1));
      const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1e-9;
      for (let j = minz; j <= maxz; j++) for (let i = minx; i <= maxx; i++) {
        const px = i + 0.5, pz = j + 0.5;
        const t = Math.max(0, Math.min(1, ((px - ax) * ex + (pz - az) * ez) / L2));
        const d = hyp(px - (ax + ex * t), pz - (az + ez * t));
        const cov = clamp01(rp - d + 0.5) * val;
        if (cov > M[j * R + i]) M[j * R + i] = cov;
      }
    };
    const branch = (x, z, ang, len, wid, depth) => {
      const segs = 10;
      const n = depth === 0 ? 16 : depth === 1 ? 9 : 0;
      let px = x, pz = z;
      const bend = (rnd() - 0.5) * 0.25;
      const pts = [];
      for (let s = 1; s <= segs; s++) {
        const t = s / segs;
        const a = ang + bend * t;
        const nx = x + Math.cos(a) * len * t, nz = z + Math.sin(a) * len * t;
        stamp(px, pz, nx, nz, wid * (1 - 0.55 * t), [1, 0.78, 0.6][depth]);
        pts.push([nx, nz, a]);
        px = nx; pz = nz;
      }
      if (depth >= 2) return;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.7) / (n + 0.4);
        const k = Math.min(segs - 1, Math.floor(t * segs));
        const [bx, bz, a] = pts[k];
        const side = i % 2 ? 1 : -1;
        const envelope = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.7);
        const sub = len * (depth === 0 ? 0.36 : 0.42) * envelope;
        if (sub * R < 3) continue;
        branch(bx, bz, a + side * (0.9 + 0.12 * rnd()), sub, wid * 0.55, depth + 1);
      }
    };
    branch(0.02, -0.9, Math.PI / 2, 1.72, 0.05, 0);
    // Light blur for soft tissue edges.
    const B = new Float32Array(R * R);
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) {
      let s = 0, c = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const ii = i + a, jj = j + b;
        if (ii >= 0 && jj >= 0 && ii < R && jj < R) { s += M[jj * R + ii]; c++; }
      }
      B[j * R + i] = s / c;
    }
    const sample = (x, z) => {
      const i = Math.min(R - 1, Math.max(0, Math.floor(((x + 1) / 2) * R)));
      const j = Math.min(R - 1, Math.max(0, Math.floor(((z + 1) / 2) * R)));
      return B[j * R + i];
    };
    void N;
    return {
      at(x, y, z) {
        const m = sample(x, z);
        const ys = 0.1 * x * x - 0.04 + 0.03 * fine(x * 1.5, 0, z * 1.5);
        const half = 0.03 + 0.12 * Math.sqrt(m);
        if (m > 0.05 && Math.abs(y - ys) < half) return 0.3 + 0.55 * m + 0.04 * fine(x * 18, y * 18, z * 18);
        return 0.24 + 0.07 * fbm(x * 6, y * 6, z * 6) + 0.035 * Math.sin(y * 70 + 3 * fine(x * 2, y * 2, z * 2));
      },
    };
  },
};
