import test from 'node:test';
import assert from 'node:assert/strict';
import { topologySignature, materialRegions } from '../src/cane/topology.js';

test('a ring has one foreground component and one enclosed complement component', () => {
  const labels = Uint8Array.from([1,1,1,1,0,1,1,1,1]);
  const ring = topologySignature(labels,3,3).find(x=>x.label===1);
  assert.deepEqual([ring.components,ring.holes,ring.euler,ring.areaPixels],[1,1,0,8]);
});
test('dual connectivity treats diagonal foreground contacts and background leaks consistently', () => {
  const labels=Uint8Array.from([1,0,0,1]);
  assert.equal(materialRegions(labels,2,2,1).foreground.sizes.length,2);
  assert.equal(topologySignature(labels,2,2)[1].holes,0);
  const openRing=Uint8Array.from([0,1,1,1,0,1,1,1,1]);
  assert.equal(topologySignature(openRing,3,3)[1].holes,0);
});
test('outside is complement, never a material, and invalid grids are rejected', () => {
  assert.deepEqual(topologySignature(new Uint8Array(4).fill(255),2,2),[]);
  assert.throws(()=>topologySignature([1,NaN],2,1));
  assert.throws(()=>topologySignature([1],2,1));
});
