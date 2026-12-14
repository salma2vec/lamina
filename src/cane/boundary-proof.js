/** Replay boundary edits using flood-fill topology and independently recomputed energy. */
import {validateGrid,materialRegions} from './topology.js';

export function boundaryCertificate(result) {
  return {schemaVersion:1,initialEnergy:result.initialEnergy,finalEnergy:result.energy,
    output:[...result.labels],edits:result.trace.map(step=>({...step}))};
}

function bijection(a,b) {
  const forward=Array.from({length:a.sizes.length},()=>new Set()),reverse=Array.from({length:b.sizes.length},()=>new Set());
  for(let i=0;i<a.ids.length;i++)if(a.ids[i]>=0&&b.ids[i]>=0) {
    forward[a.ids[i]].add(b.ids[i]);reverse[b.ids[i]].add(a.ids[i]);
  }
  return forward.every(s=>s.size===1)&&reverse.every(s=>s.size===1);
}

export function verifyBoundaryTrace(problem,certificate,{maxEdits=1000,maxPartitionPixels=100000000}={}) {
  try {
    if(!Number.isSafeInteger(maxEdits)||maxEdits<0||!Number.isSafeInteger(maxPartitionPixels)||maxPartitionPixels<1)
      throw new RangeError('Invalid verification budget.');
    const keys=['schemaVersion','width','height','levels','initial','costs','perimeter','anchors'];
    if(!problem||Object.keys(problem).sort().join()!==keys.sort().join()||problem.schemaVersion!==1)throw new Error('Invalid problem fields.');
    const {width:w,height:h,levels,initial,costs,perimeter,anchors}=problem;
    validateGrid(initial,w,h);
    if(!Number.isInteger(levels)||levels<1||levels>6||initial.some(v=>v!==255&&v>=levels)||
      !Array.isArray(costs)||costs.length!==w*h*levels||costs.some(v=>!Number.isSafeInteger(v)||v<0||v>1e6)||
      !Number.isSafeInteger(perimeter)||perimeter<0||perimeter>1e6)throw new Error('Invalid declared energy model.');
    if(!Array.isArray(anchors)||new Set(anchors).size!==anchors.length||anchors.some(i=>!Number.isInteger(i)||i<0||i>=w*h))throw new Error('Invalid anchors.');
    const fields=['schemaVersion','initialEnergy','finalEnergy','output','edits'];
    if(!certificate||Object.keys(certificate).sort().join()!==fields.sort().join()||certificate.schemaVersion!==1||
      !Array.isArray(certificate.edits)||certificate.edits.length>maxEdits)throw new Error('Invalid or over-budget certificate.');
    validateGrid(certificate.output,w,h);
    const visits=2*levels*(w*h+(w+2)*(h+2))*certificate.edits.length;
    if(visits>maxPartitionPixels)throw new Error('Topology replay exceeds the partition-pixel budget.');
    const score=labels=>{
      let energy=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
        const i=y*w+x,l=labels[i];if(l===255)continue;
        energy+=costs[i*levels+l];
        for(const q of [x?i-1:-1,y?i-w:-1])if(q>=0&&labels[q]!==255&&labels[q]!==l)energy+=perimeter;
      }
      return energy;
    };
    let state=[...initial],energy=score(state);
    if(certificate.initialEnergy!==energy)throw new Error('Initial energy differs.');
    for(const edit of certificate.edits) {
      if(!edit||Object.keys(edit).sort().join()!==['energy','from','index','to'].join()||!Number.isInteger(edit.index)||edit.index<0||edit.index>=state.length||
        edit.from!==state[edit.index]||edit.from===255||!Number.isInteger(edit.to)||edit.to<0||edit.to>=levels||anchors.includes(edit.index))throw new Error('Invalid edit or protected pixel.');
      const next=[...state];next[edit.index]=edit.to;
      const nextEnergy=score(next);if(nextEnergy>=energy||edit.energy!==nextEnergy)throw new Error('Edit does not strictly lower the declared energy.');
      for(let label=0;label<levels;label++) {
        const before=materialRegions(state,w,h,label),after=materialRegions(next,w,h,label);
        if(!bijection(before.foreground,after.foreground)||!bijection(before.complement,after.complement))throw new Error('Edit changes material or complement correspondence.');
      }
      state=next;energy=nextEnergy;
    }
    if(certificate.finalEnergy!==energy||certificate.output.some((l,i)=>l!==state[i]))throw new Error('Final state or energy differs from replay.');
    return {valid:true,edits:certificate.edits.length,initialEnergy:certificate.initialEnergy,finalEnergy:energy,
      partitionPixels:visits,scope:'checked monotone trace and component correspondence; termination/global optimum are not certified'};
  } catch(error) {return {valid:false,reason:error.message};}
}
