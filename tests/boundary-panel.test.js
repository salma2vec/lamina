import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {runPanel} from '../scripts/boundary-panel.mjs';
test('fixed ablation panel retains negative controls and independently verifies all accepted traces',async()=>{
  const out=await mkdtemp(join(tmpdir(),'lamina-boundary-'));
  try {
    const report=await runPanel(out);assert.equal(report.cases.length,12);
    assert.equal(report.counts.checkedTopologyChanges,0);assert.equal(report.counts.unconstrainedTopologyChanges,9);
    assert.equal(report.counts.majorityTopologyChanges,9);assert.ok(report.cases.every(r=>r.checked.verified.valid));
    assert.equal(report.cases.find(r=>r.name==='osteon').checked.edits,0);
  } finally {await rm(out,{recursive:true,force:true});}
});
