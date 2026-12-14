import test from 'node:test';
import assert from 'node:assert/strict';
import {createNotebook, validateNotebook, parseNotebook, serializeNotebook, sampleState, captureDesign, GROUPS} from '../src/studio/notebook.js';
import {loadNotebook, saveNotebook, STORAGE_KEY} from '../src/studio/storage.js';

test('exact thirty-sample design has stable IDs and two repeats per surface condition', () => {
  const n = createNotebook();
  assert.equal(n.samples.length, 30); assert.equal(new Set(n.samples.map(s => s.id)).size, 30);
  for (const g of GROUPS) assert.equal(n.samples.filter(s => s.group === g.id).length, g.count);
  for (const g of GROUPS.slice(1)) {
    const rows = n.samples.filter(s => s.group === g.id);
    assert.equal(new Set(rows.map(s => `${s.condition}/${s.repeat}`)).size, 4);
    assert.deepEqual(rows.map(s => s.repeat), [1, 1, 2, 2]);
  }
});
test('fresh notebooks are independent with no invented measurements', () => {
  const a = createNotebook(), b = createNotebook(); a.samples[0].wetMM = 100;
  assert.equal(b.samples[0].wetMM, null); assert.equal(sampleState(b.samples[0]), 'planned');
  assert.equal(sampleState(a.samples[0]), 'observed');
});
test('round trip preserves observations, leading-zero cones and independent components', () => {
  const n = createNotebook(); n.samples[0].observations = '<b>actual mark</b>';
  n.components[1].stages[0].plannedCone = '06'; n.components[2].stages[0].plannedCone = '6';
  assert.deepEqual(parseNotebook(serializeNotebook(n)), n);
});
test('import returns an independent object', () => {
  const n = createNotebook(), clone = validateNotebook(n); clone.title = 'Other';
  assert.notEqual(n.title, clone.title);
});
for (const [name, change] of [
  ['unknown version', n => n.version = 2],
  ['missing samples', n => n.samples.pop()],
  ['duplicate IDs', n => n.samples[1].id = n.samples[0].id],
  ['changed slot', n => n.samples[0].repeat = 2],
  ['extra fields', n => n.samples[0].fake = true],
  ['negative length', n => n.samples[0].wetMM = -1],
  ['string length', n => n.samples[0].dryMM = '90'],
  ['unknown component', n => n.samples[0].component = 'hot'],
  ['unknown cone', n => n.components[0].stages[0].plannedCone = '0006'],
  ['invalid date', n => n.components[0].stages[0].observedDate = '2026-02-30'],
  ['oversized notes', n => n.samples[0].observations = 'a'.repeat(2001)],
  ['wrong fit bar', n => n.fit.barId = 'DGN-BURN-01'],
]) test(`import rejects ${name} instead of silently losing data`, () => {
  const n = createNotebook(); change(n); assert.throws(() => validateNotebook(n));
});
test('unknown data and oversized files do not become blank defaults', () => {
  assert.throws(() => parseNotebook('{}')); assert.throws(() => parseNotebook('x'.repeat(2_000_001)));
});
test('a cane snapshot contains design colours and dimensions, never measured shrinkage', () => {
  const snapshot = captureDesign({cane: {size: 60, target: 20}, palette: {swatches: [{name: 'Pink', colour: '#ffddee', shrinkage: 13}]}}, {name: 'Ammonite'}, '2026-12-15');
  assert.deepEqual(snapshot.clays, [{name: 'Pink', colour: '#ffddee'}]);
  assert.equal(snapshot.buildMM, 60);
});
test('corrupt autosave remains available for recovery and is not overwritten on load', () => {
  const data = new Map([[STORAGE_KEY, '{bad']]);
  const storage = {getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)};
  const result = loadNotebook(storage);
  assert.equal(result.status, 'blocked'); assert.equal(result.raw, '{bad');
  assert.equal(data.get(STORAGE_KEY), '{bad');
});
test('storage quota and privacy errors are surfaced without claiming a save', () => {
  const storage = {getItem() { throw new Error('disabled'); }, setItem() { throw new Error('quota'); }};
  assert.equal(loadNotebook(storage).status, 'unavailable');
  assert.deepEqual(saveNotebook(storage, createNotebook()), {ok: false, message: 'quota'});
});
test('saved data reloads without depending on a server', () => {
  const data = new Map(); const storage = {getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)};
  const n = createNotebook(); n.samples[0].wetMM = 100;
  assert.equal(loadNotebook(storage).status, 'new'); assert.equal(saveNotebook(storage, n).ok, true);
  assert.equal(loadNotebook(storage).notebook.samples[0].wetMM, 100);
});
test('a stale tab cannot overwrite a newer saved record', () => {
  const data = new Map(); const storage = {getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)};
  const a = createNotebook(), b = createNotebook(); a.title = 'First tab'; b.title = 'Second tab';
  const first = saveNotebook(storage, a, null); assert.equal(first.ok, true);
  const stale = saveNotebook(storage, b, null);
  assert.equal(stale.conflict, true); assert.equal(parseNotebook(data.get(STORAGE_KEY)).title, 'First tab');
  const chosen = saveNotebook(storage, b, first.raw); assert.equal(chosen.ok, true);
  assert.equal(parseNotebook(chosen.raw).title, 'Second tab');
});
