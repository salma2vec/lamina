import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getTemplate, defaultValues, cleanValues } from '../src/templates/index.js';
import { levelCounts } from '../src/cane/quantise.js';
import { OUTSIDE } from '../src/cane/morph.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
const ctx = (t, o = {}) => ({ G: 160, size: 80, length: 150, density: 1.9, waste: 10, shape: t.outline.shape, aspect: t.outline.aspect, ...o });

test('osteon: core mix grams follow canal, count, length and rice husk share', () => {
  const t = getTemplate('osteon');
  const v = defaultValues(t);
  const a = t.generate(v, ctx(t)).assembly;
  const rc = v.canal / 2;
  const vol = (a.osteons * Math.PI * rc * rc * 150) / 1000;
  close(a.core.clay, vol * (1 - v.husk / 100) * 1.9 * 1.1, 1e-9);
  close(a.core.husk, vol * (v.husk / 100) * 0.1 * 1.1, 1e-9);
  assert.ok(a.parts.some((p) => /Core mix/.test(p.name) && /rice husk/.test(p.size)));
  const none = t.generate({ ...v, husk: 0 }, ctx(t)).assembly;
  assert.equal(none.core.husk, 0);
  assert.ok(!none.steps.some((s) => /burns out/.test(s)));
});

test('osteon: more osteons, more canals; choices set the clays', () => {
  const t = getTemplate('osteon');
  const v = defaultValues(t);
  const core = (vals) => levelCounts(t.generate(vals, ctx(t)).labels, 5)[4];
  assert.ok(core({ ...v, count: 7 }) > core({ ...v, count: 3 }));
  const c = levelCounts(t.generate({ ...v, cement: 'maroon', inter: 'porcelain' }, ctx(t)).labels, 5);
  assert.equal(c[2], 0, 'no black when the cement line is maroon');
  assert.equal(c[3], 0, 'no sandalwood when the fill is porcelain');
});

test('osteon: random packing is deterministic and places every osteon that fits', () => {
  const t = getTemplate('osteon');
  const v = { ...defaultValues(t), packing: 'random', count: 5 };
  const a = t.generate(v, ctx(t)), b = t.generate(v, ctx(t));
  assert.deepEqual(a.labels, b.labels);
  assert.equal(a.assembly.osteons, 5);
});

test('banded iron: parts in stacking order, seams on by default', () => {
  const t = getTemplate('banded-iron');
  assert.equal(t.seams, true);
  const v = defaultValues(t);
  const a = t.generate(v, ctx(t)).assembly;
  const layerParts = a.parts.filter((p) => /^Layer/.test(p.name));
  assert.deepEqual(layerParts.map((p) => p.clay), v.layers.map((l) => l.clay));
  assert.ok(layerParts.every((p) => p.qty === v.repeat));
  assert.deepEqual(a.stack.filter((q) => !q.cap).map((q) => q.t), Array(v.repeat).fill(v.layers.map((l) => l.t)).flat());
  const period = v.layers.reduce((s, l) => s + l.t, 0);
  close(a.height, a.stack.reduce((s, q) => s + q.t, 0), 1e-9);
  assert.ok(a.height >= period * v.repeat);
  assert.ok(a.flat >= a.width, 'folded sheets start wider than the block');
});

test('banded iron: flat cut gives horizontal bands; thicker layer, more clay', () => {
  const t = getTemplate('banded-iron');
  const v = { ...defaultValues(t), angle: 0, folds: 0 };
  const G = 160;
  const { labels } = t.generate(v, ctx(t));
  for (let j = 0; j < G; j++) {
    const row = [...labels.slice(j * G, (j + 1) * G)].filter((l) => l !== OUTSIDE);
    assert.ok(new Set(row).size <= 1, `row ${j} is one clay`);
  }
  const thin = levelCounts(t.generate(v, ctx(t)).labels, 3)[2];
  const thickLayers = v.layers.map((l) => (l.clay === 2 ? { ...l, t: 4 } : l));
  const thick = levelCounts(t.generate({ ...v, layers: thickLayers }, ctx(t)).labels, 3)[2];
  assert.ok(thick > thin);
});

test('banded iron: layer lists are checked', () => {
  const t = getTemplate('banded-iron');
  const v = cleanValues(t, { layers: [{ clay: 7, t: 40 }, { clay: 1, t: 0.1 }, 'x'], repeat: 99 });
  assert.deepEqual(v.layers, [{ clay: 0, t: 10 }, { clay: 1, t: 0.5 }]);
  assert.equal(v.repeat, 12);
  assert.deepEqual(cleanValues(t, { layers: [] }).layers, defaultValues(t).layers);
});

test('trilobite: one axial ring and two pleurae per segment, each its own region', async () => {
  const { components } = await import('../src/cane/morph.js');
  const t = getTemplate('trilobite');
  assert.equal(t.seams, true);
  const v = defaultValues(t);
  const regions = (vals, clay) => {
    const { labels } = t.generate(vals, ctx(t));
    const only = labels.map((l) => (l === clay ? 1 : OUTSIDE));
    return components(only, 160, 160).sizes.filter((s) => s > 4).length;
  };
  const few = regions({ ...v, segments: 6 }, 2), many = regions({ ...v, segments: 10 }, 2);
  assert.ok(many > few, `${many} axial regions for 10 segments, ${few} for 6`);
  const a = t.generate(v, ctx(t)).assembly;
  assert.equal(a.parts.find((p) => p.name === 'Axial ring').qty, v.segments);
  assert.equal(a.parts.find((p) => p.name === 'Pleura').qty, 2 * v.segments);
  assert.ok(!a.steps.some((s) => /thinner than/.test(s)));
});

test('trilobite: spines and eyes add clay; thin segments are flagged', () => {
  const t = getTemplate('trilobite');
  const v = defaultValues(t);
  const count = (vals, clay) => levelCounts(t.generate(vals, ctx(t)).labels, 4)[clay];
  assert.ok(count({ ...v, spines: 0.4 }, 3) > count({ ...v, spines: 0 }, 3), 'spines are pleura clay');
  assert.ok(count({ ...v, eyes: 'yes' }, 1) > count({ ...v, eyes: 'no' }, 1), 'eyes are furrow clay');
  const noSpine = t.generate({ ...v, spines: 0, eyes: 'no' }, ctx(t)).assembly;
  assert.ok(!noSpine.parts.some((p) => /spine|Eye/.test(p.name)));
  const thin = t.generate({ ...v, segments: 16, furrow: 3 }, ctx(t)).assembly;
  assert.match(thin.steps[0], /thinner than the 3\.0 mm furrow sheet/);
});

test('trilobite: gold leaf on the axis gives a numbered piece per ring', async () => {
  const { finishGrid } = await import('../src/sheet/finish.js');
  const { leafSheet } = await import('../src/sheet/leaf.js');
  const t = getTemplate('trilobite');
  const v = defaultValues(t);
  const G = 320;
  const { labels } = t.generate(v, { ...ctx(t), G, size: 120 });
  const leaf = leafSheet({ finishes: finishGrid(labels, ['raw', 'raw', 'leaf', 'raw']), clays: labels, G, target: 60, swatches: t.clays });
  // Rings, occipital ring, glabella and tail rings.
  assert.ok(leaf.pieces.length >= v.segments + 2, `${leaf.pieces.length} pieces`);
  assert.ok(leaf.lost <= 1, 'at most the tip of the tail axis is too narrow for the margin');
});
