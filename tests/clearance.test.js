import test from 'node:test';import assert from 'node:assert/strict';
import {clearanceField,materialBoundarySegments} from '../src/cane/clearance.js';
test('anisotropic calibration gives analytic rectangle distances and includes the outline',()=>{
  const labels=new Uint8Array(9).fill(1),r=clearanceField(labels,3,3,{pixelWidthMM:2,pixelHeightMM:4});
  assert.equal(r.status,'complete');assert.equal(r.clearanceMM[4],3);assert.equal(r.clearanceMM[0],1);
  assert.equal(materialBoundarySegments(labels,3,3).get(1).length,12);
});
test('a one-pixel feature has half-pixel clearance and interfaces count for both clays',()=>{
  const r=clearanceField([0,1,255],3,1,{pixelWidthMM:2,pixelHeightMM:4});
  assert.deepEqual([...r.clearanceMM],[1,1,0]);
});
test('diagonal boundary distance is Euclidean and work limits yield explicit unknown',()=>{
  const labels=new Uint8Array(25).fill(1);labels[0]=0;
  const r=clearanceField(labels,5,5);assert.equal(r.clearanceMM[6],Math.sqrt(.5));
  assert.equal(clearanceField(labels,5,5,{maxChecks:1}).status,'unknown');
  assert.throws(()=>clearanceField(labels,5,5,{pixelWidthMM:0}));
});
