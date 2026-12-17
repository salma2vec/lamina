import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMS, DENSITY, radiusAt, wallVolume, throwsFor, domeLayers, stackPlan, defaultBands } from '../src/wheel/stack.js';
import { PRESETS } from '../src/cane/palette.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
const flat = (shrinkage) => [0, 1, 2].map((i) => ({ name: `C${i}`, colour: '#888888', shrinkage }));

test('profiles: foot, widest point and rim', () => {
  const f = FORMS.vase;
  close(radiusAt(f, 0), f.foot / 2, 1e-12);
  close(radiusAt(f, f.widestAt), f.widest / 2, 1e-12);
  close(radiusAt(f, 1), f.rim / 2, 1e-12);
  const bowl = FORMS.bowl;
  close(radiusAt(bowl, 1), bowl.widest / 2, 1e-12, 'a bowl is widest at the rim');
});

test('a straight cylinder wall has the volume of a tube', () => {
  const f = { height: 10, widest: 8, foot: 8, rim: 8, widestAt: 0.5, wall: 0.5 };
  const tube = Math.PI * (4 ** 2 - 3.5 ** 2) * 10;
  close(wallVolume(f, 0, 10), tube, 1e-6);
  close(wallVolume(f, 0, 4) + wallVolume(f, 4, 10), tube, 1e-6);
});

test('cylinder plan: floor on the first layer, allowance on all, order kept', () => {
  const form = { name: 'Test', height: 10, widest: 8, foot: 8, rim: 8, widestAt: 0.5, wall: 0.5, floor: 1 };
  const plan = stackPlan({ form, bands: [{ clay: 0, share: 1 }, { clay: 1, share: 1 }], swatches: flat(0), allowance: 0.2 });
  assert.equal(plan.throws.length, 1);
  const [a, b] = plan.throws[0].layers;
  const half = Math.PI * (4 ** 2 - 3.5 ** 2) * 5;
  const floor = Math.PI * 3.5 ** 2 * 1;
  close(a.grams, (half + floor) * DENSITY * 1.2, 1e-3);
  close(b.grams, half * DENSITY * 1.2, 1e-3);
  assert.deepEqual([a.clay, b.clay], [0, 1]);
  close(a.from, 0, 1e-9); close(a.to, 5, 1e-9); close(b.to, 10, 1e-9);
});

test('sizes are fired: the stack is worked out at thrown size', () => {
  const form = { name: 'Test', height: 10, widest: 8, foot: 8, rim: 8, widestAt: 0.5, wall: 0.5, floor: 1 };
  const plan = stackPlan({ form, bands: [{ clay: 0, share: 1 }], swatches: flat(12) });
  close(plan.scale, 1 / 0.88, 1e-12);
  close(plan.form.height, 10 / 0.88, 1e-9);
  assert.equal(plan.form.wall, 0.5, 'wall thickness is already a thrown size');
});

test('a moon jar is two throws; the upper bowl is stacked mouth first', () => {
  const sw = PRESETS.redvelvet.swatches;
  const bands = defaultBands('moonjar', sw.length);
  const t = throwsFor(bands, { ...FORMS.moonjar });
  assert.deepEqual(t.map((x) => x.name), ['Lower bowl', 'Upper bowl']);
  assert.deepEqual(t[0].parts.map((p) => p.clay), [4, 3, 2], 'foot to join');
  assert.deepEqual(t[1].parts.map((p) => p.clay), [0, 1], 'mouth to join');
  assert.ok(t[0].parts[2].seam, 'bronze line at the join');
  assert.ok(t[0].parts[1].seam, 'bronze line between maroon and sandalwood');
  assert.ok(!t[1].parts.some((p) => p.seam));
});

test('a band across the join is split, and keeps its line only at its top', () => {
  const form = { ...FORMS.moonjar };
  const t = throwsFor([{ clay: 0, share: 40 }, { clay: 1, share: 20, seam: true }, { clay: 2, share: 40 }], form);
  assert.deepEqual(t[0].parts.map((p) => p.clay), [0, 1]);
  assert.deepEqual(t[1].parts.map((p) => p.clay), [2, 1]);
  assert.equal(t[0].parts[1].seam, false, 'the lower part ends at the join, not at the band top');
  assert.equal(t[1].parts[1].seam, true);
});

test('dome layers fill the lump in order, thinner at the base', () => {
  const d = domeLayers([1000, 1000, 1000], 0.6);
  close(d.height, 0.6 * d.base, 1e-9);
  close(Math.PI * (d.base / 2) ** 2 * d.height / 2, 3000 / DENSITY, 1e-6, 'dome volume');
  close(d.layers[2].z1, d.height, 1e-9);
  close(d.layers[0].d0, d.base, 1e-9);
  assert.ok(d.layers[0].z1 - d.layers[0].z0 < d.layers[2].z1 - d.layers[2].z0, 'equal weights stack thicker towards the top');
});

test('calibration moves clay to bands that came out short', () => {
  const form = { name: 'Test', height: 10, widest: 8, foot: 8, rim: 8, widestAt: 0.5, wall: 0.5, floor: 0 };
  const bands = [{ clay: 0, share: 50 }, { clay: 1, share: 50 }];
  const before = stackPlan({ form, bands, swatches: flat(0) });
  // The test pot came out 3 cm of the first clay and 7 cm of the second.
  const after = stackPlan({ form, bands: [{ ...bands[0], measured: 3 }, { ...bands[1], measured: 7 }], swatches: flat(0) });
  assert.ok(after.calibrated && !before.calibrated);
  close(after.total, before.total, 1e-6, 'same total clay');
  const r0 = after.throws[0].layers[0].grams / after.throws[0].layers[1].grams;
  close(r0, (0.5 / 0.3) / (0.5 / 0.7), 1e-9);
});

test('warnings: thin lump layers and clays far apart in shrinkage', () => {
  const form = FORMS.mug;
  const thin = stackPlan({ form, bands: [{ clay: 0, share: 45 }, { clay: 1, share: 5 }, { clay: 2, share: 50 }], swatches: flat(12) });
  assert.ok(thin.warnings.some((w) => /smear/.test(w.text)));
  const sw = [{ name: 'A', colour: '#fff', shrinkage: 10 }, { name: 'B', colour: '#000', shrinkage: 13 }];
  const far = stackPlan({ form, bands: [{ clay: 0, share: 50 }, { clay: 1, share: 50 }], swatches: sw });
  assert.ok(far.warnings.some((w) => /test cylinder/.test(w.text)));
});

test('every form gives a finite plan with default bands', () => {
  for (const [id, form] of Object.entries(FORMS)) {
    const plan = stackPlan({ form, bands: defaultBands(id, 5), swatches: PRESETS.redvelvet.swatches });
    assert.ok(plan.total > 100 && Number.isFinite(plan.total), id);
    for (const t of plan.throws) for (const l of t.layers) assert.ok(Number.isFinite(l.grams) && l.grams > 0 && Number.isFinite(l.d0), id);
    assert.equal(plan.perClay.reduce((s, c) => s + c.grams, 0).toFixed(6), plan.total.toFixed(6));
  }
});

test('round forms have a fuller belly than soft ones', () => {
  const base = { widest: 30, foot: 12, rim: 12, widestAt: 0.5 };
  assert.ok(radiusAt({ ...base, round: true }, 0.2) > radiusAt(base, 0.2));
  close(radiusAt({ ...base, round: true }, 0), 6, 1e-12);
  close(radiusAt({ ...base, round: true }, 0.5), 15, 1e-12);
});

test('drawings: bands, bronze lines and the lump', async () => {
  const { potSVG, lumpSVG, BRONZE, bandEdges } = await import('../src/wheel/draw.js');
  const sw = PRESETS.redvelvet.swatches;
  const bands = defaultBands('moonjar', sw.length);
  const svg = potSVG({ form: FORMS.moonjar, bands, swatches: sw, id: 'x' });
  assert.equal((svg.match(new RegExp(`stroke="${BRONZE}"`, 'g')) || []).length, 2, 'two bronze lines');
  assert.match(svg, /clipPath id="x"/);
  const edges = bandEdges(bands, 30);
  close(edges[2].z1, 15, 1e-9, 'the third band ends at the join');
  const plan = stackPlan({ form: FORMS.moonjar, bands, swatches: sw });
  const lump = lumpSVG(plan.throws[0], sw, 5);
  assert.equal((lump.match(/<path /g) || []).length, 3);
});
