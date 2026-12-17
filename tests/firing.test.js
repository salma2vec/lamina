import { test } from 'node:test';
import assert from 'node:assert/strict';
import { firingPlan, mediumBody, mediumLine, usedFinishes } from '../src/sheet/firing.js';
import { FINISHES } from '../src/sheet/finish.js';
import { PRESETS } from '../src/cane/palette.js';
import { OUTSIDE } from '../src/cane/morph.js';

const ix = (id) => FINISHES.findIndex((f) => f.id === id);

test('finishes in use come from the finish grid', () => {
  const used = usedFinishes(Uint8Array.from([0, ix('sdb'), OUTSIDE, ix('leaf')]));
  assert.deepEqual([...used].sort(), ['leaf', 'raw', 'sdb']);
  assert.equal(usedFinishes(null).size, 0);
});

test('firing plan: raw only is bisque and one high firing in oxidation', () => {
  const plan = firingPlan({ used: new Set(['raw']) });
  assert.deepEqual(plan.map((f) => f.name), ['Bisque', 'High firing']);
  assert.equal(plan[1].kiln, 'Electric, oxidation');
  assert.match(plan[1].text, /Sand the raw faces/);
});

test('firing plan: sang de boeuf needs gas reduction; bronze is tested in it', () => {
  const plan = firingPlan({ used: new Set(['raw', 'sdb']), seams: true });
  assert.deepEqual(plan.map((f) => f.name), ['Bisque', 'Glaze firing']);
  assert.equal(plan[1].kiln, 'Gas, reduction');
  assert.match(plan[1].text, /Copper red needs a kiln starved of oxygen/);
  assert.match(plan[1].text, /along the seams/);
  assert.match(plan[1].text, /Test the bronze glaze in reduction/);
  const celadon = firingPlan({ used: new Set(['celadon']) });
  assert.match(celadon[1].text, /Celadon needs/);
  assert.doesNotMatch(celadon[1].text, /bronze/);
  const ox = firingPlan({ used: new Set(['bronze', 'crackle']) });
  assert.equal(ox[1].kiln, 'Electric, oxidation');
  assert.doesNotMatch(ox[1].text, /reduction/);
});

test('firing plan: gold leaf adds a third, low firing', () => {
  const plan = firingPlan({ used: new Set(['raw', 'sdb', 'leaf']), seams: true });
  assert.deepEqual(plan.map((f) => f.name), ['Bisque', 'Glaze firing', 'Gold leaf firing']);
  assert.equal(plan[2].kiln, 'Electric, oxidation');
  assert.match(plan[2].text, /imitation leaf is brass/);
  assert.match(plan[2].text, /low-fire clear over the leaf only/);
  assert.match(plan[2].text, /red test tile/);
  assert.doesNotMatch(firingPlan({ used: new Set(['leaf']) })[2].text, /red test tile/);
});

test('medium line names the bodies and each finish in use', () => {
  const body = mediumBody(PRESETS.redvelvet, PRESETS.redvelvet.swatches);
  assert.equal(body, PRESETS.redvelvet.medium);
  assert.equal(
    mediumLine({ body, used: new Set(['raw', 'sdb', 'leaf']), seams: true }),
    'Porcelain, ivory and sandalwood stoneware, iron-red and volcanic black clays (nerikomi agateware), sang de boeuf glaze fired in gas reduction, bronze metallic glaze, gold leaf sealed under glaze',
  );
  assert.equal(mediumLine({ body: 'Porcelain', used: new Set(['raw']) }), 'Porcelain (nerikomi agateware)');
  assert.equal(mediumLine({ body: 'Porcelain', used: new Set(['bronze']), seams: true }), 'Porcelain (nerikomi agateware), bronze metallic glaze');
  // Without a medium of its own, the clay names without their notes.
  assert.equal(mediumBody(null, [{ name: 'Porcelain' }, { name: 'Cobalt blue' }, { name: 'Iron red (+ oxide)' }]), 'Porcelain, cobalt blue and iron red');
  assert.equal(mediumBody(null, [{ name: 'Porcelain' }, { name: 'porcelain' }]), 'Porcelain');
});

test('every preset names its bodies for a label', () => {
  for (const [id, p] of Object.entries(PRESETS)) assert.ok(p.medium, `${id} has a medium`);
  const r = PRESETS.redvelvet.swatches;
  assert.equal(r.length, 5);
  assert.ok(r[0].white);
  assert.ok(Math.max(...r.map((s) => s.shrinkage)) - Math.min(...r.map((s) => s.shrinkage)) <= 1.5, 'typical values stay inside the default limit');
});
