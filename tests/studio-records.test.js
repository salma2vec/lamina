import test from 'node:test';
import assert from 'node:assert/strict';
import {createNotebook} from '../src/studio/notebook.js';
import {appendStage, stageState, sampleFiring, compareSamples, notebookProgress, benchCards} from '../src/studio/records.js';

test('separate body and insert never inherit each other’s schedule or observations', () => {
  let n = createNotebook(); n.components[1].stages[1].plannedCone = '010';
  n.components[2].stages[1].plannedCone = '10'; n.components[2].stages[1].observedPeakC = 1300;
  n = appendStage(n, 'B-body');
  assert.equal(n.components[1].stages.length, 3); assert.equal(n.components[2].stages.length, 2);
  assert.equal(n.components[1].stages[1].observedPeakC, null);
  assert.equal(n.components[2].stages[1].plannedCone, '10');
});
test('a planned cone or schedule is never counted as an observed firing', () => {
  const n = createNotebook(); n.components[0].stages[0].plannedCone = '06';
  n.components[0].stages[0].schedule = 'My approved studio schedule';
  assert.equal(stageState(n.components[0].stages[0]), 'planned');
  assert.equal(notebookProgress(n).observedStages, 0);
});
test('observed zero is an observation; empty is not', () => {
  const n = createNotebook(); n.components[0].stages[0].observedPeakC = 0;
  assert.equal(stageState(n.components[0].stages[0]), 'observed');
});
test('ambiguous firing IDs are surfaced rather than selecting the first stage', () => {
  const n = createNotebook(), s = n.samples[0]; s.component = 'A-body'; s.firingId = 'K1';
  assert.equal(sampleFiring(n, s).status, 'unlinked');
  n.components[0].stages[0].firingId = 'K1'; assert.equal(sampleFiring(n, s).status, 'linked');
  n.components[0].stages[1].firingId = 'K1'; assert.equal(sampleFiring(n, s).status, 'ambiguous');
  assert.equal(sampleFiring(n, s).stage, null);
});
test('a same-named firing on another component does not link', () => {
  const n = createNotebook(); n.samples[0].component = 'B-body'; n.samples[0].firingId = 'K1';
  n.components[2].stages[0].firingId = 'K1'; assert.equal(sampleFiring(n, n.samples[0]).status, 'unlinked');
});
test('sample comparison distinguishes unknown, changed and matching contexts', () => {
  const n = createNotebook(), [a, b] = n.samples;
  assert.equal(compareSamples(a, b).sameFiring, false);
  a.firingId = b.firingId = 'Kiln-001'; a.baseBody = b.baseBody = 'Batch P';
  assert.equal(compareSamples(a, b).sameFiring, true); assert.equal(compareSamples(a, b).sameBase, true);
  b.firingId = 'Kiln-002'; assert.equal(compareSamples(a, b).sameFiring, false);
});
test('print preserves all thirty identities and missing readings', () => {
  const n = createNotebook(), cards = benchCards(n);
  assert.equal((cards.match(/class="bench-card"/g) || []).length, 30);
  assert.ok(cards.includes('DGN-REDH-04')); assert.ok(cards.includes('________________'));
  assert.ok(cards.includes('total unknown'));
  assert.equal((benchCards(n, 'BAR').match(/class="bench-card"/g) || []).length, 6);
});
test('print escapes imported text, preserves Unicode, and labels observed versus planned fields', () => {
  const n = createNotebook(); n.samples[0].observations = '<img src=x onerror=alert(1)> Å shell';
  n.samples[0].component = 'A-body'; n.samples[0].firingId = 'K1';
  n.components[0].stages[0].firingId = 'K1'; n.components[0].stages[0].plannedCone = '06';
  const cards = benchCards(n, 'BAR');
  assert.ok(cards.includes('&lt;img')); assert.ok(!cards.includes('<img'));
  assert.ok(cards.includes('Å shell')); assert.ok(cards.includes('Planned cone / peak</b> 06'));
  assert.ok(cards.includes('Observed witness cone / bend / peak</b> ________________'));
});
test('stage count is bounded without deleting any existing data', () => {
  let n = createNotebook(); for (let i = 0; i < 6; i++) n = appendStage(n, 'C-body');
  assert.equal(n.components[3].stages.length, 8);
  assert.throws(() => appendStage(n, 'C-body'), /eight stages/);
  assert.equal(n.components[3].stages.length, 8);
});
