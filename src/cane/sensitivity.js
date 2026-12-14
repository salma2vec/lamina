/** Explicit threshold/calibration perturbations; frequencies are not probabilities. */
import {quantise} from './quantise.js';
import {validateGrid,topologySignature} from './topology.js';
import {checkTopologyChange} from './topology-check.js';
import {erosionProfile} from './erosion-profile.js';

export function segmentationSensitivity(values,w,h,scenarios,{mask=null,radiiMM=[0,.5,1],maxChecks=50000000}={}) {
  if(!values||values.length!==w*h||[...values].some(v=>!Number.isFinite(v)||v<0||v>1))throw new RangeError('Intensities must be finite values in 0..1.');
  if(mask&&(mask.length!==w*h||[...mask].some(v=>v!==0&&v!==1)))throw new RangeError('Invalid binary outline mask.');
  if(!Array.isArray(scenarios)||!scenarios.length||scenarios.length>16||new Set(scenarios.map(s=>s.id)).size!==scenarios.length)
    throw new RangeError('Supply 1..16 uniquely named perturbations.');
  if(!Number.isSafeInteger(maxChecks)||maxChecks<1)throw new RangeError('Invalid total boundary work budget.');
  const changed=new Uint16Array(w*h),rows=[];let baseline=null,remaining=maxChecks;
  for(const scenario of scenarios) {
    const {id,thresholds,pixelWidthMM=1,pixelHeightMM=1}=scenario;
    if([pixelWidthMM,pixelHeightMM].some(v=>!Number.isFinite(v)||v<=0||v>1e6))throw new RangeError('Invalid perturbation calibration.');
    if(typeof id!=='string'||!id.trim()||id.length>80||!Array.isArray(thresholds)||thresholds.length<1||thresholds.length>5||thresholds.some((t,i)=>!Number.isFinite(t)||t<=0||t>=1||(i&&t<=thresholds[i-1])))
      throw new RangeError('Invalid perturbation identifier or thresholds.');
    const labels=quantise(values,thresholds,mask);validateGrid(labels,w,h);
    baseline??=labels;
    for(let i=0;i<labels.length;i++)changed[i]+=labels[i]!==baseline[i]?1:0;
    const topology=topologySignature(labels,w,h),correspondence=checkTopologyChange(baseline,labels,w,h);
    const erosion=remaining>0?erosionProfile(labels,w,h,radiiMM,{pixelWidthMM,pixelHeightMM,maxChecks:remaining}):
      {status:'unknown',profiles:[],reason:'total boundary-distance budget exhausted',checks:0};
    remaining-=erosion.checks;
    rows.push({id,thresholds:[...thresholds],pixelWidthMM,pixelHeightMM,topology,correspondence,erosion});
  }
  return {status:rows.every(r=>r.erosion.status==='complete')?'complete':'partial',rows,
    testedScenarios:scenarios.length,changedCount:Array.from(changed),unstablePixels:[...changed].filter(x=>x>0).length,
    checks:maxChecks-remaining,baselineScenario:scenarios[0].id,
    scope:'sensitivity to the listed perturbations only; change counts are not calibrated uncertainty probabilities'};
}
