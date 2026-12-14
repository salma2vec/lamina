import test from 'node:test';import assert from 'node:assert/strict';
import {clearanceField,materialBoundarySegments} from '../src/cane/clearance.js';
import {erosionProfile} from '../src/cane/erosion-profile.js';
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
test('erosion detects a thin bridge inside a region that has wide lobes',()=>{
  const labels=new Uint8Array(55).fill(255);
  for(let y=1;y<=3;y++)for(const x of [1,2,3,7,8,9])labels[y*11+x]=1;
  for(let x=4;x<=6;x++)labels[2*11+x]=1;
  const r=erosionProfile(labels,11,5,[0,.5,.75,1.6]).profiles[0];
  assert.equal(r.baselineComponents,1);assert.equal(r.firstSampledSplitRadiusMM,.75);
  assert.deepEqual(r.steps.map(s=>s.components),[1,1,2,0]);
});
test('erosion scales with calibration and does not infer unsampled thresholds',()=>{
  const labels=new Uint8Array(9).fill(1);
  const r=erosionProfile(labels,3,3,[0,1,4],{pixelWidthMM:2,pixelHeightMM:2});
  assert.equal(r.profiles[0].firstSampledExtinctionRadiusMM,4);
  assert.equal(r.profiles[0].firstSampledSplitRadiusMM,null);
  assert.throws(()=>erosionProfile(labels,3,3,[1,1]));
  assert.equal(erosionProfile(labels,3,3,[0,1],{maxChecks:1}).status,'unknown');
});
