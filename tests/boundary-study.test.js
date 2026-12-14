import test from 'node:test';import assert from 'node:assert/strict';
import {runBoundaryStudy} from '../src/cane/study.js';
import {clearanceSVG} from '../src/sheet/clearance-svg.js';
import {App} from '../src/ui/app.js';
import {defaultParams,toSession,fromSession} from '../src/state.js';
test('study includes a replayable proposal and an escaped physical-scale SVG',()=>{
  const report=runBoundaryStudy({labels:[0,0,0,0,1,0,0,0,0],width:3,height:3,pixelWidthMM:2,pixelHeightMM:2});
  assert.equal(report.optimization.verification.valid,true);assert.equal(report.clearance.status,'complete');
  const svg=clearanceSVG(report,{title:'<script>alert(1)</script>'});
  assert.ok(svg.includes('width="6mm"'));assert.ok(!svg.includes('<script>'));assert.ok(svg.includes('&lt;script&gt;'));
});
test('protected cleanup in the real application retains a component erased by ordinary cleanup',()=>{
  const p=defaultParams();p.clean={median:1,openClose:0,smooth:0,minFeature:0,preserveTopology:true};
  const app={params:p,G:3,source:{kind:'image'},interactive:false,d:{raw:Uint8Array.from([0,0,0,0,1,0,0,0,0])}};
  App.prototype.stage_clean.call(app);assert.equal(app.d.labels[4],1);assert.equal(app.d.topologyCheck.valid,false);
  assert.equal(fromSession(toSession(p,null)).params.clean.preserveTopology,true);
});
