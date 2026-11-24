import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS } from '../src/cane/palette.js';
import { FINISHES, finishIndex, finishGrid, finishWarnings, usage, usedPairs, finishSheet, encodeMask, decodeMask, NO_OVERRIDE, finishColour } from '../src/sheet/finish.js';
import { OUTSIDE } from '../src/cane/morph.js';
import { grid } from './helpers.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
test('finish rules: white-only glazes and zinc over chrome', () => {
  const sw = PRESETS.deeptime.swatches;
  const ix = (id) => FINISHES.findIndex((f) => f.id === id);
  assert.equal(finishWarnings(sw, [[0, ix('celadon')], [0, ix('sdb')], [3, ix('bronze')], [1, ix('ash')]]).length, 0);
  const w = finishWarnings(sw, [[2, ix('celadon')], [3, ix('sdb')]]);
  assert.equal(w.length, 2);
  assert.match(w[0].text, /Celadon is on Maroon/);
  const chrome = PRESETS.stained.swatches.findIndex((s) => /Chrome/.test(s.name));
  const z = finishWarnings(PRESETS.stained.swatches, [[chrome, ix('crystalline')]]);
  assert.ok(z.some((x) => /zinc/.test(x.text)));
  assert.ok(z.some((x) => /white body/.test(x.text)));
  assert.equal(finishIndex('crystalline'), 0, 'crystalline is reserved and falls back to raw');
  assert.equal(finishIndex('nope'), 0);
});

test('finish grid: per clay, with a painted mask on top', () => {
  const clays = Uint8Array.from([0, 0, 1, OUTSIDE]);
  const mask = Uint8Array.from([NO_OVERRIDE, finishIndex('bronze'), NO_OVERRIDE, 3]);
  const f = finishGrid(clays, ['celadon', 'raw'], mask);
  assert.deepEqual([...f], [finishIndex('celadon'), finishIndex('bronze'), 0, OUTSIDE]);
  assert.deepEqual(usedPairs(usage(clays, f)).sort(), [[0, 1], [0, 3], [1, 0]]);
});

test('finish areas and wax plan', () => {
  const G = 100;
  // Left half porcelain with celadon, right half black left raw.
  const clays = grid(G, (x) => (x < 50 ? 0 : 3));
  const f = finishGrid(clays, ['celadon', 'raw', 'raw', 'raw']);
  const r = finishSheet({ clays, finishes: f, G, size: 60, target: 20, sliceArea: 3600, swatches: PRESETS.deeptime.swatches });
  const byId = Object.fromEntries(r.areas.map((a) => [a.id, a]));
  close(byId.celadon.reduced, 200, 1e-9);
  close(byId.raw.reduced, 200, 1e-9);
  close(byId.celadon.per100, 5000, 1e-9);
  assert.equal(r.wax.length, 1);
  assert.equal(r.wax[0].name, 'Volcanic black');
  assert.equal(r.wax[0].next, 'Celadon');
  close(r.waxEdge, 20, 0.5); // the 20 mm edge of the reduced slice
  close(r.waxArea, 200, 1e-9);
  // Nothing glazed: no wax.
  const none = finishSheet({ clays, finishes: finishGrid(clays, ['raw']), G, size: 60, target: 20, sliceArea: 3600, swatches: PRESETS.deeptime.swatches });
  assert.equal(none.wax.length, 0);
  assert.equal(none.waxArea, 0);
});

test('finish mask run-length text round-trips and rejects bad input', () => {
  const m = new Uint8Array(1000).fill(NO_OVERRIDE);
  m.fill(1, 100, 300);
  m.fill(3, 900);
  const t = encodeMask(m);
  assert.equal(t, '255:100,1:200,255:600,3:100');
  assert.deepEqual(decodeMask(t, 1000), m);
  assert.equal(decodeMask(t, 999), null);
  assert.equal(decodeMask('6:1000', 1000), null, 'crystalline is not allowed yet');
  assert.equal(decodeMask('1:x', 1000), null);
  assert.equal(decodeMask('', 1000), null);
});

test('finish preview colours mix toward the glaze', () => {
  assert.equal(finishColour('#efeae0', 0), '#efeae0');
  assert.notEqual(finishColour('#efeae0', finishIndex('celadon')), '#efeae0');
});
