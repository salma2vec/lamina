import test from 'node:test';
import assert from 'node:assert/strict';
import { toolsFor, primaryFor } from '../src/ui/tools.js';
import { formatOut } from '../src/ui/bind.js';
import { Practice, DURATIONS, durationLabel } from '../src/practice.js';
import { getTemplate } from '../src/templates/index.js';

test('each step offers only the tools that act on it', () => {
  assert.deepEqual(toolsFor('section', 'volume'), ['plane', 'surface']);
  assert.deepEqual(toolsFor('section', 'mesh'), ['plane']);
  assert.deepEqual(toolsFor('section', 'image'), []);
  assert.deepEqual(toolsFor('cane', 'volume'), ['clays', 'shape', 'clean', 'seams', 'finish', 'build']);
  assert.deepEqual(toolsFor('pattern', 'mesh'), ['pattern', 'clays', 'seams', 'finish', 'build']);
  assert.deepEqual(toolsFor('cane', 'template'), ['template', 'clays', 'shape', 'seams', 'finish', 'build']);
  assert.deepEqual(toolsFor('pattern', 'template'), ['template', 'shape', 'pattern', 'seams', 'finish', 'build']);
  assert.deepEqual(toolsFor('cane', null), []);
});

test('the left-edge control follows the step and the source', () => {
  assert.equal(primaryFor('section', { kind: 'volume' }).key, 'plane.offset');
  assert.equal(primaryFor('section', { kind: 'image' }), null);
  assert.equal(primaryFor('cane', { kind: 'mesh' }).key, 'clean.minFeature');
  assert.equal(primaryFor('pattern', { kind: 'volume' }).key, 'pattern.tile');
  const t = getTemplate('ammonite');
  const p = primaryFor('cane', { kind: 'template', template: t });
  const first = t.params.find((q) => q.type === 'range');
  assert.equal(p.key, first.key);
  assert.equal(p.template, true);
  assert.equal(p.min, first.min);
  assert.equal(primaryFor('cane', null), null);
});

test('slice thickness reads in millimetres when the voxel size is known', () => {
  assert.equal(formatOut(3, 'slab', 'vox'), '3 vox');
  assert.equal(formatOut(3, 'slab', 'mm', 0.25), '0.75 mm');
  assert.equal(formatOut(4, 'slab', 'mm', 5), '20.0 mm');
  assert.equal(formatOut(12.5, 'len', 'mm'), '12.5 mm');
  assert.equal(formatOut(0.26, 'pct', 'mm'), '26%');
});

test('practice timer: start, pause, resume, run out, then compare', () => {
  const p = new Practice(300);
  assert.equal(p.clock, '05:00');
  p.setSeconds(600);
  assert.equal(p.remaining, 600000);
  p.start(1000);
  assert.equal(p.tick(61000), false);
  assert.equal(p.clock, '09:00');
  p.setSeconds(1200);
  assert.equal(p.seconds, 600, 'the length is fixed once started');
  p.pause(121000);
  assert.equal(p.state, 'paused');
  assert.equal(p.tick(400000), false, 'a paused timer does not run');
  assert.equal(p.clock, '08:00');
  p.start(500000);
  assert.equal(p.tick(500000 + 480000), true);
  assert.equal(p.state, 'compare');
  assert.equal(p.remaining, 0);
  assert.equal(p.progress, 1);
  p.reset();
  assert.equal(p.state, 'ready');
  assert.equal(p.clock, '10:00');
});

test('practice without a timer counts up until stopped', () => {
  const p = new Practice(0);
  assert.equal(p.timed, false);
  assert.equal(p.clock, '00:00');
  p.start(0);
  assert.equal(p.tick(3600000), false);
  assert.equal(p.clock, '60:00');
  assert.equal(p.progress, 0);
  p.compare();
  assert.equal(p.state, 'compare');
});

test('practice: stopping goes straight to compare, and lengths read plainly', () => {
  const p = new Practice(30);
  p.start(0);
  p.tick(10000);
  p.compare();
  assert.equal(p.state, 'compare');
  assert.equal(p.tick(90000), false);
  assert.deepEqual(DURATIONS.map(durationLabel), ['30 seconds', '1 minute', '2 minutes', '5 minutes', '10 minutes', '20 minutes', 'No timer']);
});

import { pickStudy, pickTemplateStudy, hashSeed } from '../src/daily.js';
import { TEMPLATES } from '../src/templates/index.js';

test('practice planes: cross cuts XY, lengthwise cuts along the long axis, both nearly square on', () => {
  for (let k = 0; k < 40; k++) {
    const c = pickStudy(hashSeed(`c${k}`), { plane: 'cross' });
    assert.equal(c.plane.axis, 'xy');
    assert.ok(Math.abs(c.plane.tiltA) <= 6 && Math.abs(c.plane.tiltB) <= 6);
    const l = pickStudy(hashSeed(`l${k}`), { plane: 'lengthwise' });
    assert.notEqual(l.plane.axis, 'xy');
  }
  assert.deepEqual(pickStudy(7), pickStudy(7, { plane: 'random' }));
});

test('template studies stay on each parameter\'s grid and options', () => {
  for (let k = 0; k < 20; k++) {
    const s = pickTemplateStudy(hashSeed(`t${k}`), TEMPLATES);
    const t = TEMPLATES.find((x) => x.id === s.id);
    for (const q of t.params) {
      const v = s.values[q.key];
      if (q.type === 'choice') assert.ok(q.options.some((o) => o.id === v));
      else if (q.type === 'layers') assert.deepEqual(v, q.default);
      else {
        assert.ok(v >= q.min - 1e-9 && v <= q.max + 1e-9, `${q.key} ${v}`);
        assert.ok(Math.abs(v - q.default) <= (q.max - q.min) * 0.3 + q.step, `${q.key} strays from its default`);
        const n = (v - q.min) / q.step;
        assert.ok(Math.abs(n - Math.round(n)) < 1e-6, `${q.key} off grid`);
      }
    }
  }
  assert.deepEqual(pickTemplateStudy(3, TEMPLATES), pickTemplateStudy(3, TEMPLATES));
});
