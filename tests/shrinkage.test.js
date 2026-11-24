import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, barShrinkage, shrinkageOf, isMeasured, isWhite, isChrome } from '../src/cane/palette.js';
import { computeSheet, compatibility, SHRINK_LIMIT } from '../src/sheet/quantities.js';
import { defaultParams, toSession, fromSession } from '../src/state.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
// Shrinkage

test('shrinkage bar: (wet - fired) / wet x 100', () => {
  assert.equal(barShrinkage(100, 87), 13);
  assert.equal(barShrinkage(120, 104.4), 13);
  assert.equal(barShrinkage(100, 100), 0);
  assert.equal(barShrinkage(100, 88.25), 11.75);
  assert.equal(barShrinkage(100, 101), null, 'fired longer than wet');
  assert.equal(barShrinkage(0, 0), null);
  assert.equal(barShrinkage(100, 60), null, 'over 30 %');
  assert.equal(barShrinkage(100, NaN), null);
});

test('a filled-in bar replaces the typical shrinkage and marks the clay measured', () => {
  const typical = { name: 'Porcelain', colour: '#efeae0', shrinkage: 13 };
  assert.equal(shrinkageOf(typical), 13);
  assert.equal(isMeasured(typical), false);
  const measured = { ...typical, bar: { wet: 100, fired: 88.6 } };
  close(shrinkageOf(measured), 11.4, 1e-9);
  assert.equal(isMeasured(measured), true);
  const empty = { ...typical, bar: { wet: 100, fired: 0 } };
  assert.equal(shrinkageOf(empty), 13, 'an unfilled bar keeps the typical value');
  assert.equal(isMeasured(empty), false);
});

test('Deep Time presets carry the series bodies', () => {
  const d = PRESETS.deeptime.swatches;
  assert.deepEqual(d.map((s) => [s.colour, s.shrinkage]), [['#efeae0', 13], ['#c9a27a', 12], ['#6e2a22', 12.5], ['#2a2622', 12]]);
  assert.match(PRESETS.deeptime.note, /Typical values/);
  assert.equal(PRESETS.porcelainbase.swatches.length, 4);
  assert.ok(isWhite(d[0]) && !isWhite(d[1]) && !isWhite(d[2]) && !isWhite(d[3]));
  assert.ok(isChrome(PRESETS.stained.swatches.find((s) => /Chrome/.test(s.name))));
  assert.ok(!isChrome(d[2]));
});

test('build sheet uses measured shrinkage and the compatibility limit', () => {
  const swatches = [
    { name: 'A', colour: '#efeae0', shrinkage: 13, bar: { wet: 100, fired: 88 } },
    { name: 'B', colour: '#2a2622', shrinkage: 12 },
  ];
  const base = { counts: [50, 50], mapping: [0, 1], swatches, shape: 'square', aspect: 1, size: 60, length: 100, target: 20, density: 1.9, waste: 0, minFeature: 1, smallestPx: 10, grid: 100 };
  const s = computeSheet(base);
  assert.equal(s.clays[0].shrinkage, 12);
  assert.equal(s.clays[0].measured, true);
  assert.equal(s.clays[1].measured, false);
  close(s.clays[0].fired, 20 * 0.88, 1e-9);
  assert.equal(s.compat.spread, 0);
  swatches[0].bar.fired = 86; // 14 %, 2 points from B
  assert.equal(computeSheet(base).compat.warn, true);
  assert.equal(computeSheet({ ...base, shrinkLimit: 3 }).compat.warn, false);
  assert.equal(computeSheet({ ...base, shrinkLimit: 3 }).compat.limit, 3);
  assert.equal(compatibility([12, 13], 0.5).warn, true);
  assert.equal(compatibility([12, 13], 1).warn, false);
});

test('sessions keep shrinkage bars and clamp the compatibility limit', () => {
  const p = defaultParams();
  assert.equal(p.cane.shrinkLimit, SHRINK_LIMIT.default);
  p.palette.swatches[0].bar = { wet: 100, fired: 87.5 };
  p.cane.shrinkLimit = 9;
  const back = fromSession(JSON.parse(JSON.stringify(toSession(p, null)))).params;
  assert.deepEqual(back.palette.swatches[0].bar, { wet: 100, fired: 87.5 });
  assert.equal(back.cane.shrinkLimit, SHRINK_LIMIT.max);
  p.cane.shrinkLimit = 0.1;
  assert.equal(fromSession(JSON.parse(JSON.stringify(toSession(p, null)))).params.cane.shrinkLimit, SHRINK_LIMIT.min);
});
