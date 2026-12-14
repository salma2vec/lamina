/** Reproducible boundary study consumed by a Worker and the command-line panel. */
import {topologySignature,validateGrid} from './topology.js';
import {makeBoundaryProblem,optimizeBoundary} from './topology-optimize.js';
import {boundaryCertificate,verifyBoundaryTrace} from './boundary-proof.js';
import {erosionProfile} from './erosion-profile.js';
import {clearanceField} from './clearance.js';

export function runBoundaryStudy({labels,width,height,pixelWidthMM,pixelHeightMM,probeRadiusMM=.5,colours=[]}) {
  validateGrid(labels,width,height);
  if(!Number.isFinite(probeRadiusMM)||probeRadiusMM<0)throw new RangeError('Invalid probe radius.');
  const calibration={pixelWidthMM,pixelHeightMM};
  const field=clearanceField(labels,width,height,calibration);
  const radii=[...new Set([0,Math.min(pixelWidthMM,pixelHeightMM)/2,Math.min(pixelWidthMM,pixelHeightMM),probeRadiusMM])].sort((a,b)=>a-b);
  const erosion=erosionProfile(labels,width,height,radii,calibration);
  const problem=makeBoundaryProblem(labels,width,height);
  const result=optimizeBoundary(problem,{maxEdits:8,maxCandidates:128,maxPartitionPixels:20000000});
  const certificate=boundaryCertificate(result),verification=verifyBoundaryTrace(problem,certificate);
  if(!verification.valid)throw new Error('Boundary replay rejected: '+verification.reason);
  return {schemaVersion:1,input:{labels:Array.from(labels),width,height,...calibration,probeRadiusMM,colours},
    topology:topologySignature(labels,width,height),clearance:{...field,clearanceMM:field.clearanceMM?Array.from(field.clearanceMM):null},
    erosion,optimization:{problem,result,certificate,verification},
    scope:'declared pixel geometry and a checked candidate edit sequence; measured firing and mechanical behavior are outside this study'};
}
