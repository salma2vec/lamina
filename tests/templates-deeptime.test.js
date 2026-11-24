import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getTemplate, defaultValues } from '../src/templates/index.js';
import { levelCounts } from '../src/cane/quantise.js';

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
