import test from 'node:test';import assert from 'node:assert/strict';
import {makeBoundaryProblem,optimizeBoundary,boundaryEnergy} from '../src/cane/topology-optimize.js';
import {checkTopologyChange} from '../src/cane/topology-check.js';
import {boundaryCertificate,verifyBoundaryTrace} from '../src/cane/boundary-proof.js';
test('integer boundary descent improves geometry while retaining material correspondence',()=>{
  const labels=[0,0,0,0,0,0,1,1,0,0,1,1,1,0,0,1,1,1,0,0,0,0,0,0,0];
  const p=makeBoundaryProblem(labels,5,5),r=optimizeBoundary(p);
  assert.ok(r.trace.length>0);assert.ok(r.energy<r.initialEnergy);
  assert.equal(boundaryEnergy(r.labels,p),r.energy);assert.equal(checkTopologyChange(labels,r.labels,5,5).valid,true);
  assert.ok(r.trace.every((s,i)=>s.energy<(i?r.trace[i-1].energy:r.initialEnergy)));
});
test('a speck remains when deleting it would erase a material component',()=>{
  const p=makeBoundaryProblem([0,0,0,0,1,0,0,0,0],3,3),r=optimizeBoundary(p);
  assert.equal(r.status,'blocked');assert.equal(r.labels[4],1);assert.equal(r.trace.length,0);
  const naive=optimizeBoundary(p,{preserveTopology:false});assert.equal(naive.labels[4],0);
});
test('protected anchors and work budgets have observable outcomes',()=>{
  const p=makeBoundaryProblem([0,0,0,0,1,1,0,1,1],3,3,{anchors:[4]});
  const r=optimizeBoundary(p);assert.equal(r.labels[4],1);
  const active=makeBoundaryProblem([0,0,0,0,1,0,0,0,0],3,3);
  assert.equal(optimizeBoundary(active,{maxPartitionPixels:1}).status,'budget');
  assert.throws(()=>makeBoundaryProblem([1],1,1,{costs:[NaN,0]}));
});
test('independent replay rejects changed output, costs, edits, and topology-breaking descent',()=>{
  const p=makeBoundaryProblem([0,0,0,0,0,0,1,1,0,0,1,1,1,0,0,1,1,1,0,0,0,0,0,0,0],5,5);
  const cert=boundaryCertificate(optimizeBoundary(p));assert.equal(verifyBoundaryTrace(p,cert).valid,true);
  for(const mutate of [c=>c.output.fill(0),c=>c.finalEnergy++,c=>c.edits[0].index=999,c=>c.edits[0].from=255]){
    const bad=structuredClone(cert);mutate(bad);assert.equal(verifyBoundaryTrace(p,bad).valid,false);
  }
  assert.equal(verifyBoundaryTrace(p,cert,{maxEdits:0}).valid,false);
  const speck=makeBoundaryProblem([0,0,0,0,1,0,0,0,0],3,3);
  const naive=boundaryCertificate(optimizeBoundary(speck,{preserveTopology:false}));
  assert.equal(verifyBoundaryTrace(speck,naive).valid,false);
});
