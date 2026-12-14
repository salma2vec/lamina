/** Bounded integer Potts descent with checked component/holes correspondence. */
import {validateGrid} from './topology.js';
import {checkTopologyChange} from './topology-check.js';

export function makeBoundaryProblem(labels,width,height,{fidelity=10,perimeter=20,anchors=[],costs=null,levels=null}={}) {
  validateGrid(labels,width,height);
  levels??=Math.max(1,...new Set([...labels].filter(l=>l!==255)))+1;
  if(!Number.isInteger(levels)||levels<1||levels>6||!Number.isSafeInteger(perimeter)||perimeter<0||perimeter>1e6||!Number.isSafeInteger(fidelity)||fidelity<0||fidelity>1e6)
    throw new RangeError('Invalid integer cost model.');
  if([...labels].some(l=>l!==255&&l>=levels))throw new RangeError('Material exceeds the declared levels.');
  if(!checkTopologyChange(labels,labels,width,height,{anchors}).valid)throw new RangeError('Invalid protected anchors.');
  const table=costs===null?Array.from({length:labels.length*levels},(_,i)=>Math.floor(i/levels)<labels.length&&i%levels===labels[Math.floor(i/levels)]?0:fidelity):Array.from(costs);
  if(table.length!==labels.length*levels||table.some(v=>!Number.isSafeInteger(v)||v<0||v>1e6))throw new RangeError('Invalid integer fidelity table.');
  return {schemaVersion:1,width,height,levels,initial:Array.from(labels),costs:table,perimeter,anchors:[...anchors]};
}

export function boundaryEnergy(labels,problem) {
  let value=0;const {width:w,height:h,levels,costs,perimeter}=problem;
  for(let p=0;p<labels.length;p++)if(labels[p]!==255) {
    value+=costs[p*levels+labels[p]];
    if(p%w<w-1&&labels[p+1]!==255&&labels[p]!==labels[p+1])value+=perimeter;
    if(p+w<w*h&&labels[p+w]!==255&&labels[p]!==labels[p+w])value+=perimeter;
  }
  return value;
}

function neighbors(p,w,h) {
  return [p%w>0?p-1:-1,p%w<w-1?p+1:-1,p>=w?p-w:-1,p+w<w*h?p+w:-1].filter(q=>q>=0);
}

export function optimizeBoundary(problem,{maxEdits=100,maxCandidates=2000,maxPartitionPixels=25000000,preserveTopology=true}={}) {
  const p=makeBoundaryProblem(problem.initial,problem.width,problem.height,problem);
  if(problem.schemaVersion!==1)throw new RangeError('Unsupported problem schema.');
  for(const n of [maxEdits,maxCandidates,maxPartitionPixels])if(!Number.isSafeInteger(n)||n<1)throw new RangeError('Work budgets must be positive integers.');
  if(typeof preserveTopology!=='boolean')throw new TypeError('preserveTopology must be boolean.');
  const labels=Uint8Array.from(p.initial),anchors=new Set(p.anchors),trace=[],rejections=[];
  let candidates=0,partitionPixels=0,energy=boundaryEnergy(labels,p),status='stationary';
  const initialEnergy=energy;
  while(trace.length<maxEdits) {
    const proposals=[];
    for(let i=0;i<labels.length;i++)if(labels[i]!==255&&!anchors.has(i)) {
      const adjacent=neighbors(i,p.width,p.height);
      for(const target of new Set(adjacent.map(q=>labels[q]).filter(l=>l!==255&&l!==labels[i]))) {
        let gain=p.costs[i*p.levels+labels[i]]-p.costs[i*p.levels+target];
        for(const q of adjacent)if(labels[q]!==255)gain+=p.perimeter*((labels[i]!==labels[q]?1:0)-(target!==labels[q]?1:0));
        if(gain>0)proposals.push({index:i,to:target,gain});
      }
    }
    proposals.sort((a,b)=>b.gain-a.gain||a.index-b.index||a.to-b.to);
    if(!proposals.length)break;
    let accepted=false;status='blocked';
    for(const proposal of proposals) {
      const materialCount=new Set([...labels].filter(l=>l!==255)).size;
      const visits=2*materialCount*(labels.length+(p.width+2)*(p.height+2));
      if(candidates>=maxCandidates||(preserveTopology&&partitionPixels+visits>maxPartitionPixels)) {status='budget';break;}
      candidates++;const before=labels.slice(),from=labels[proposal.index];labels[proposal.index]=proposal.to;
      const checked=preserveTopology?checkTopologyChange(before,labels,p.width,p.height,{anchors:p.anchors}):{valid:true};
      if(preserveTopology)partitionPixels+=visits;
      if(!checked.valid) {
        labels[proposal.index]=from;
        if(rejections.length<64)rejections.push({index:proposal.index,to:proposal.to,reason:checked.reason});
        continue;
      }
      energy-=proposal.gain;
      trace.push({index:proposal.index,from,to:proposal.to,energy});accepted=true;status='stationary';break;
    }
    if(!accepted)break;
  }
  if(trace.length===maxEdits)status='budget';
  return {schemaVersion:1,labels:Array.from(labels),trace,initialEnergy,energy,status,
    candidates,partitionPixels,rejections,preserveTopology,
    scope:'bounded monotone integer-energy descent; no global optimality or physical strength guarantee'};
}
