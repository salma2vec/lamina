import test from 'node:test';import assert from 'node:assert/strict';
import {segmentationSensitivity} from '../src/cane/sensitivity.js';
test('threshold sweeps expose a fragile connecting pixel and retain every scenario',()=>{
  const values=[0,0,0,.9,.51,.9,0,0,0];
  const r=segmentationSensitivity(values,3,3,[{id:'nominal',thresholds:[.5]},{id:'higher',thresholds:[.52]},{id:'lower',thresholds:[.48]}]);
  assert.equal(r.status,'complete');assert.equal(r.unstablePixels,1);assert.equal(r.changedCount[4],1);
  assert.equal(r.rows[1].correspondence.valid,false);assert.equal(r.rows.length,3);
});
test('calibration sensitivity is reported separately from label instability',()=>{
  const r=segmentationSensitivity([.9,.9,.9,.9],2,2,[{id:'small',thresholds:[.5],pixelWidthMM:1,pixelHeightMM:1},
    {id:'large',thresholds:[.5],pixelWidthMM:2,pixelHeightMM:2}],{radiiMM:[0,.75]});
  assert.equal(r.unstablePixels,0);
  assert.equal(r.rows[0].erosion.profiles[0].steps[1].survivingCenters,0);
  assert.equal(r.rows[1].erosion.profiles[0].steps[1].survivingCenters,4);
});
test('work exhaustion is partial evidence and invalid perturbations are rejected',()=>{
  assert.equal(segmentationSensitivity([.9,.9],2,1,[{id:'x',thresholds:[.5]}],{maxChecks:1}).status,'partial');
  assert.throws(()=>segmentationSensitivity([NaN],1,1,[{id:'x',thresholds:[.5]}]));
  assert.throws(()=>segmentationSensitivity([.9],1,1,[{id:'x',thresholds:[.8,.2]}]));
});
