import {mkdir,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
import {makeBoundaryProblem,optimizeBoundary} from '../src/cane/topology-optimize.js';
import {boundaryCertificate,verifyBoundaryTrace} from '../src/cane/boundary-proof.js';
import {checkTopologyChange} from '../src/cane/topology-check.js';
import {topologySignature} from '../src/cane/topology.js';
import {modeFilter} from '../src/cane/morph.js';
import {getTemplate,defaultValues} from '../src/templates/index.js';
import {erosionProfile} from '../src/cane/erosion-profile.js';

export function boundaryCases(){
  const cases=[];
  for(let seed=0;seed<8;seed++){
    const w=16,h=16,labels=new Uint8Array(w*h),x=2+seed;
    for(let y=3;y<13;y++)for(let col=2;col<14;col++)if((col-8)**2+(y-8)**2<26)labels[y*w+col]=1;
    labels[(2+seed%3)*w+x]=1;labels[8*w+8]=0;
    cases.push({name:`ring-speck-${seed}`,labels,w,h});
  }
  for(const id of ['nerinea','ammonite','osteon','banded-iron']){
    const t=getTemplate(id);if(!t)throw new Error('missing template '+id);
    const G=64,r=t.generate(defaultValues(t),{G,size:60,shape:t.outline.shape,aspect:t.outline.aspect});
    cases.push({name:id,labels:r.labels,w:G,h:G});
  }
  return cases;
}
export async function runPanel(output){
  await mkdir(output,{recursive:true});const rows=[];
  for(const {name,labels,w,h} of boundaryCases()){
    const problem=makeBoundaryProblem(labels,w,h),safe=optimizeBoundary(problem,{maxEdits:64,maxCandidates:1024}),
      unconstrained=optimizeBoundary(problem,{maxEdits:64,maxCandidates:1024,preserveTopology:false}),majority=modeFilter(labels,w,h,1,problem.levels);
    const certificate=boundaryCertificate(safe),verified=verifyBoundaryTrace(problem,certificate);
    if(!verified.valid)throw new Error(JSON.stringify(verified));
    const row={name,width:w,height:h,initialTopology:topologySignature(labels,w,h),initialEnergy:safe.initialEnergy,
      checked:{energy:safe.energy,edits:safe.trace.length,status:safe.status,topology:checkTopologyChange(labels,safe.labels,w,h).valid,verified},
      unconstrained:{energy:unconstrained.energy,edits:unconstrained.trace.length,status:unconstrained.status,topology:checkTopologyChange(labels,unconstrained.labels,w,h).valid},
      majority:{topology:checkTopologyChange(labels,majority,w,h).valid},
      erosion:erosionProfile(labels,w,h,[0,.5,.75,1.5])};
    rows.push(row);await writeFile(resolve(output,name+'.json'),JSON.stringify({row,problem,certificate},null,2)+'\n');
  }
  const summary={schemaVersion:1,cases:rows,scope:'12 fixed synthetic/template inputs; pixel geometry only; no real scan segmentation or firing trial',
    counts:{checkedTopologyChanges:rows.filter(r=>!r.checked.topology).length,unconstrainedTopologyChanges:rows.filter(r=>!r.unconstrained.topology).length,
      majorityTopologyChanges:rows.filter(r=>!r.majority.topology).length,checkedBudgetStops:rows.filter(r=>r.checked.status==='budget').length}};
  await writeFile(resolve(output,'summary.json'),JSON.stringify(summary,null,2)+'\n');return summary;
}
if(process.argv[1]&&import.meta.url===new URL('file://'+resolve(process.argv[1])).href){
  const output=process.argv[2]??'research/boundary-reference';const report=await runPanel(output);console.log(JSON.stringify({output,cases:report.cases.length,...report.counts}));
}
