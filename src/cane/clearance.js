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

function hierarchy(segments) {
  const box=[Infinity,Infinity,-Infinity,-Infinity];
  for(const s of segments){box[0]=Math.min(box[0],s[0]);box[1]=Math.min(box[1],s[1]);box[2]=Math.max(box[2],s[2]);box[3]=Math.max(box[3],s[3]);}
  if(segments.length<=8)return {box,segments};
  const axis=box[2]-box[0]>=box[3]-box[1]?0:1;
  const ordered=[...segments].sort((a,b)=>(a[axis]+a[axis+2])-(b[axis]+b[axis+2]));
  const middle=Math.floor(ordered.length/2);
  return {box,left:hierarchy(ordered.slice(0,middle)),right:hierarchy(ordered.slice(middle))};
}
function distance2(x,y,box) {
  const dx=Math.max(box[0]-x,0,x-box[2]),dy=Math.max(box[1]-y,0,y-box[3]);return dx*dx+dy*dy;
}

export function clearanceField(labels,w,h,{pixelWidthMM=1,pixelHeightMM=1,maxChecks=25000000,method='bvh'}={}) {
  if(!Number.isSafeInteger(maxChecks)||maxChecks<1)throw new RangeError('maxChecks must be a positive integer.');
  if(!['scan','bvh'].includes(method))throw new RangeError('Unknown distance method.');
  const boundaries=materialBoundarySegments(labels,w,h,{pixelWidthMM,pixelHeightMM});
  let requiredChecks=0;for(const label of labels)if(label!==255)requiredChecks+=boundaries.get(label).length;
  const calibration={pixelWidthMM,pixelHeightMM};
  let checks=0,nodeVisits=0;
  const trees=new Map([...boundaries].map(([label,segments])=>[label,method==='bvh'?hierarchy(segments):{segments}]));
  const clearanceMM=new Float64Array(w*h);
  for(let p=0;p<labels.length;p++) {
    if(labels[p]===255)continue;
    const x=(p%w+.5)*pixelWidthMM,y=(Math.floor(p/w)+.5)*pixelHeightMM;let d2=Infinity;
    const stack=[trees.get(labels[p])];
    while(stack.length) {
      const node=stack.pop();nodeVisits++;
      if(node.box&&distance2(x,y,node.box)>=d2)continue;
      if(node.segments)for(const segment of node.segments) {
        if(checks>=maxChecks)return {status:'unknown',clearanceMM:null,requiredChecks,checks,nodeVisits,calibration,reason:'boundary-distance work budget exceeded'};
        checks++;d2=Math.min(d2,distance2(x,y,segment));
      } else {
        const a=distance2(x,y,node.left.box),b=distance2(x,y,node.right.box);
        if(a<b)stack.push(node.right,node.left);else stack.push(node.left,node.right);
      }
    }
    clearanceMM[p]=Math.sqrt(d2);
  }
  return {status:'complete',clearanceMM,requiredChecks,checks,nodeVisits,calibration,
    scope:'Euclidean center-to-boundary clearance of the declared rectangular-pixel union; not fired-clay strength or minimum neck width'};
}
