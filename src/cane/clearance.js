/** Physical clearance from pixel centers to the boundary of their material union. */
import { validateGrid } from './topology.js';

export function materialBoundarySegments(labels,w,h,{pixelWidthMM=1,pixelHeightMM=1}={}) {
  validateGrid(labels,w,h);
  for(const value of [pixelWidthMM,pixelHeightMM]) if(!Number.isFinite(value)||value<=0||value>1e6)
    throw new RangeError('Pixel calibration must be positive finite millimetres.');
  const byMaterial=new Map();
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const label=labels[y*w+x];if(label===255)continue;
    if(!byMaterial.has(label))byMaterial.set(label,[]);
    const segments=byMaterial.get(label),x0=x*pixelWidthMM,x1=(x+1)*pixelWidthMM,y0=y*pixelHeightMM,y1=(y+1)*pixelHeightMM;
    if(x===0||labels[y*w+x-1]!==label)segments.push([x0,y0,x0,y1]);
    if(x===w-1||labels[y*w+x+1]!==label)segments.push([x1,y0,x1,y1]);
    if(y===0||labels[(y-1)*w+x]!==label)segments.push([x0,y0,x1,y0]);
    if(y===h-1||labels[(y+1)*w+x]!==label)segments.push([x0,y1,x1,y1]);
  }
  return byMaterial;
}

export function clearanceField(labels,w,h,{pixelWidthMM=1,pixelHeightMM=1,maxChecks=25000000}={}) {
  if(!Number.isSafeInteger(maxChecks)||maxChecks<1)throw new RangeError('maxChecks must be a positive integer.');
  const boundaries=materialBoundarySegments(labels,w,h,{pixelWidthMM,pixelHeightMM});
  let requiredChecks=0;for(const label of labels)if(label!==255)requiredChecks+=boundaries.get(label).length;
  const calibration={pixelWidthMM,pixelHeightMM};
  if(requiredChecks>maxChecks)return {status:'unknown',clearanceMM:null,requiredChecks,checks:0,calibration,reason:'boundary-distance work budget exceeded'};
  const clearanceMM=new Float64Array(w*h);
  for(let p=0;p<labels.length;p++) {
    if(labels[p]===255)continue;
    const x=(p%w+.5)*pixelWidthMM,y=(Math.floor(p/w)+.5)*pixelHeightMM;let d2=Infinity;
    for(const [ax,ay,bx,by] of boundaries.get(labels[p])) {
      const dx=Math.max(ax-x,0,x-bx),dy=Math.max(ay-y,0,y-by);
      d2=Math.min(d2,dx*dx+dy*dy);
    }
    clearanceMM[p]=Math.sqrt(d2);
  }
  return {status:'complete',clearanceMM,requiredChecks,checks:requiredChecks,calibration,
    scope:'Euclidean center-to-boundary clearance of the declared rectangular-pixel union; not fired-clay strength or minimum neck width'};
}
