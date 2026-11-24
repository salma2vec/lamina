import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seamLines, touchingPairs, clayGrid, lineLength, simplifyLine } from '../src/cane/seams.js';
import { seamSheet, clayMass } from '../src/sheet/quantities.js';
import { defaultParams, toSession, fromSession } from '../src/state.js';
import { OUTSIDE } from '../src/cane/morph.js';
import { grid } from './helpers.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
const ident = [0, 1, 2, 3];
const total = (lines) => lines.reduce((a, l) => a + l.length, 0);

test('seam along a straight boundary has the boundary length', () => {
  const G = 100;
  const labels = grid(G, (x) => (x < 50 ? 0 : 1));
  const lines = seamLines(labels, ident, G, 'all');
  close(total(lines), G, 2);
  assert.ok(lines.every((l) => l.a === 0 && l.b === 1));
});

test('seam around a disc has its circumference', () => {
  const G = 200, r = 40;
  const labels = grid(G, (x, y) => (Math.hypot(x - 100, y - 100) < r ? 1 : 0));
  const L = total(seamLines(labels, ident, G, 'all'));
  close(L, 2 * Math.PI * r, 0.02 * 2 * Math.PI * r);
  const lines = seamLines(labels, ident, G, 'all');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].closed, true);
});

test('seams follow the selected pairs and skip the outline', () => {
  const G = 120;
  // Three vertical stripes inside a disc: 0 | 1 | 2.
  const labels = grid(G, (x, y) => (Math.hypot(x - 60, y - 60) > 55 ? OUTSIDE : x < 40 ? 0 : x < 80 ? 1 : 2));
  const all = seamLines(labels, ident, G, 'all');
  const only12 = seamLines(labels, ident, G, ['1|2']);
  assert.ok(only12.length && only12.every((l) => l.a === 1 && l.b === 2));
  // Chord at x = 40 or 80 in a radius 55 circle.
  const chord = 2 * Math.sqrt(55 * 55 - 20 * 20);
  close(total(only12), chord, 3);
  close(total(all), 2 * chord, 6);
  assert.deepEqual([...touchingPairs(labels, G, G).keys()].sort(), ['0|1', '1|2']);
});

test('seam pairs are between clays, not levels', () => {
  const G = 60;
  const labels = grid(G, (x) => (x < 20 ? 0 : x < 40 ? 1 : 2));
  // Levels 0 and 1 are the same clay: only one seam remains.
  const lines = seamLines(labels, [3, 3, 1], G, 'all');
  assert.ok(lines.every((l) => l.a === 1 && l.b === 3));
  close(total(lines), G, 2);
  assert.equal(clayGrid(labels, [3, 3, 1])[0], 3);
});

test('polyline length and simplification', () => {
  assert.equal(lineLength([0, 0, 3, 4], false), 5);
  assert.equal(lineLength([0, 0, 3, 0, 3, 4], true), 12);
  const s = simplifyLine([0, 0, 1, 0.01, 2, 0, 3, 0], 0.1);
  assert.deepEqual(s, [0, 0, 3, 0]);
});

test('seam lengths: build, reduced, fired, per pattern area and coil', () => {
  const swatches = [{ name: 'A', shrinkage: 12 }, { name: 'B', shrinkage: 13 }];
  const s = seamSheet({
    lines: [{ a: 0, b: 1, length: 100 }], swatches, grid: 200, size: 60, target: 20, sliceArea: 3600, coil: 3, density: 1.9, waste: 10,
  });
  close(s.build, 30, 1e-9); // 100 px x 60/200 mm
  close(s.reduced, 10, 1e-9); // 3:1
  close(s.fired, 10 * (1 - 0.125), 1e-9); // mean shrinkage of the pair
  // Reduced slice is 20 x 20 = 400 mm^2: 10 mm of seam per 400 mm^2 -> 250 mm per 100 cm^2.
  close(s.perAreaReduced, 250, 1e-9);
  close(s.perAreaFired, (8.75 / (400 * 0.875 ** 2)) * 10000, 1e-9);
  close(s.coil.length, 10, 1e-9);
  close(s.coil.grams, clayMass((Math.PI * 9) / 4, 10, 1.9, 10), 1e-12);
  close(s.coil.perAreaGrams, clayMass((Math.PI * 9) / 4, 250, 1.9, 10), 1e-12);
  assert.equal(seamSheet({ lines: [], swatches, grid: 200, size: 60, target: 20, sliceArea: 3600 }).coil, null);
});

test('sessions keep valid seam pairs only', () => {
  const p = defaultParams();
  p.seams = { show: true, pairs: ['0|2', '2|1', '0|9', 'x'], coil: 40 };
  const back = fromSession(JSON.parse(JSON.stringify(toSession(p, null)))).params.seams;
  assert.deepEqual(back, { show: true, pairs: ['0|2'], coil: 10 });
});
