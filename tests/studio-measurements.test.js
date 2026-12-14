import test from 'node:test';
import assert from 'node:assert/strict';
import {shrinkage, compareBars, coldFit, planInsert} from '../src/studio/measurements.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);
test('sequential losses use their own starting lengths, not summed percentages', () => {
  const r = shrinkage({wetMM: 100, dryMM: 90, firedMM: 81});
  close(r.drying, 10); close(r.firing, 10); close(r.total, 19); close(r.sequentialTotal, 19);
  assert.equal(r.state, 'measured');
});
test('unequal gauge lengths give normalized, not raw length, comparisons', () => {
  const r = compareBars({wetMM: 100, dryMM: 95, firedMM: 90}, {wetMM: 50, dryMM: 47.5, firedMM: 44});
  close(r.totalDifference, -2); close(r.firedDifference, 2);
  close(r.firedSizeA, 90); close(r.firedSizeB, 88);
});
test('missing dry readings still permit a measured total, not inferred intermediate losses', () => {
  const r = shrinkage({wetMM: 100, firedMM: 87});
  close(r.total, 13); assert.equal(r.drying, null); assert.equal(r.firing, null);
  assert.equal(r.state, 'partial'); assert.equal(r.sequentialTotal, null);
});
test('empty measurements remain unknown', () => {
  assert.equal(shrinkage().state, 'unknown');
  assert.equal(shrinkage({wetMM: ''}).total, null);
  assert.equal(compareBars({}, {}).firedDifference, null);
});
test('expansion is retained with its sign', () => {
  const r = shrinkage({wetMM: 100, dryMM: 95, firedMM: 98});
  assert.ok(r.firing < 0); close(r.total, 2); assert.equal(r.expansion, true);
});
for (const value of [0, -1, NaN, Infinity, '100', 1e7]) {
  test(`invalid length is rejected: ${value}`, () => assert.throws(() => shrinkage({wetMM: value}), RangeError));
}
test('scale invariance across deterministic measurement triples', () => {
  for (let i = 1; i <= 100; i++) {
    const a = shrinkage({wetMM: i, dryMM: i * .93, firedMM: i * .87});
    close(a.total, 13); close(a.total, a.sequentialTotal);
  }
});
test('diametric and per-side cold fit distinguish an interference fit', () => {
  assert.deepEqual(coldFit(40, 39), {state: 'measured', diametricMM: 1, perSideMM: .5});
  assert.equal(coldFit(40, 41).perSideMM, -.5);
  assert.equal(coldFit(40, null).state, 'unknown');
});
test('planned insert uses the insert bar ratio, separate from measured clearance', () => {
  const result = planInsert(40, .5, {wetMM: 100, firedMM: 90});
  close(result.wetDiameterMM, 39 / .9); assert.equal(result.state, 'planned');
  assert.equal(planInsert(40, .5, {}), null);
  assert.throws(() => planInsert(40, 20, {}), /no insert/);
  assert.throws(() => planInsert(40, -1, {}), /positive/);
});
