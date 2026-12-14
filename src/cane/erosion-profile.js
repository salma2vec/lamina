/** Track material fragmentation as calibrated clearance thresholds increase. */
import {validateGrid,connectedRegions} from './topology.js';
import {clearanceField} from './clearance.js';

export function erosionProfile(labels,w,h,radiiMM,{pixelWidthMM=1,pixelHeightMM=1,maxChecks=25000000}={}) {
  validateGrid(labels,w,h);
  if(!Array.isArray(radiiMM)||!radiiMM.length||radiiMM.length>64||radiiMM.some((r,i)=>!Number.isFinite(r)||r<0||(i&&r<=radiiMM[i-1])))
    throw new RangeError('Use 1..64 strictly increasing nonnegative radii.');
  const field=clearanceField(labels,w,h,{pixelWidthMM,pixelHeightMM,maxChecks});
  if(field.status!=='complete')return {...field,profiles:[]};
  const profiles=[];
  for(const label of [...new Set(labels)].filter(l=>l!==255).sort()) {
    let previous=connectedRegions(Uint8Array.from(labels,l=>l===label?1:0),w,h,4);
    const baselineComponents=previous.sizes.length,steps=[];
    for(const radiusMM of radiiMM) {
      const mask=Uint8Array.from(labels,(l,i)=>l===label&&field.clearanceMM[i]>=radiusMM?1:0);
      const current=connectedRegions(mask,w,h,4),children=Array.from({length:previous.sizes.length},()=>new Set());
      for(let i=0;i<labels.length;i++)if(current.ids[i]>=0)children[previous.ids[i]].add(current.ids[i]);
      steps.push({radiusMM,components:current.sizes.length,survivingCenters:current.sizes.reduce((a,b)=>a+b,0),
        splitParents:children.filter(c=>c.size>1).length,extinctParents:children.filter(c=>c.size===0).length,
        componentSizes:current.sizes});
      previous=current;
    }
    profiles.push({label,baselineComponents,firstSampledSplitRadiusMM:steps.find(s=>s.splitParents)?.radiusMM??null,
      firstSampledExtinctionRadiusMM:steps.find(s=>s.extinctParents)?.radiusMM??null,steps});
  }
  return {status:'complete',profiles,calibration:field.calibration,checks:field.checks,
    scope:'4-connected surviving pixel centers at listed radii; sampled fragmentation evidence, not a continuous minimum-feature guarantee'};
}
