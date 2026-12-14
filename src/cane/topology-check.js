/** Union-find checker independent of topology.js's flood-fill implementation. */
import { validateGrid } from './topology.js';

function partition(labels, w, h, material, complement) {
  const width = complement ? w + 2 : w, height = complement ? h + 2 : h;
  const parent = new Int32Array(width * height).fill(-1);
  const root = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const p=y*width+x;
    const active=complement ? (x===0||y===0||x===width-1||y===height-1||labels[(y-1)*w+x-1]!==material) : labels[p]===material;
    if(!active) continue;
    parent[p]=p;
    const previous=complement ? [[-1,0],[-1,-1],[0,-1],[1,-1]] : [[-1,0],[0,-1]];
    for(const [dx,dy] of previous) {
      const nx=x+dx,ny=y+dy,q=ny*width+nx;
      if(nx>=0&&nx<width&&ny>=0&&parent[q]>=0) parent[root(p)]=root(q);
    }
  }
  const groups=new Map(), ids=new Int32Array(parent.length).fill(-1);
  for(let p=0;p<parent.length;p++) if(parent[p]>=0) {
    const r=root(p); if(!groups.has(r)) groups.set(r,groups.size); ids[p]=groups.get(r);
  }
  return {ids,count:groups.size};
}

function matched(before,after) {
  const forward=Array.from({length:before.count},()=>new Set());
  const backward=Array.from({length:after.count},()=>new Set());
  for(let p=0;p<before.ids.length;p++) if(before.ids[p]>=0&&after.ids[p]>=0) {
    forward[before.ids[p]].add(after.ids[p]); backward[after.ids[p]].add(before.ids[p]);
  }
  return forward.every(s=>s.size===1)&&backward.every(s=>s.size===1);
}

export function checkTopologyChange(before, after, width, height, {anchors=[]}={}) {
  try {
    validateGrid(before,width,height); validateGrid(after,width,height);
    if(!Array.isArray(anchors)||anchors.length>before.length||anchors.some(i=>!Number.isInteger(i)||i<0||i>=before.length)||new Set(anchors).size!==anchors.length)
      throw new RangeError('Anchors must be distinct valid pixel indices.');
    if(anchors.some(i=>before[i]!==after[i])) return {valid:false,reason:'protected anchor changed'};
    for(let p=0;p<before.length;p++) if((before[p]===255)!==(after[p]===255)) return {valid:false,reason:'outside mask changed'};
    const materials=[...new Set([...before,...after])].filter(l=>l!==255).sort();
    for(const label of materials) for(const complement of [false,true]) {
      const a=partition(before,width,height,label,complement),b=partition(after,width,height,label,complement);
      if(!matched(a,b)) return {valid:false,label,reason:complement?'hole or exterior correspondence changed':'material component correspondence changed'};
    }
    return {valid:true,materials,contract:'one-to-one overlap of every material component and 8-connected complement component'};
  } catch(error) {return {valid:false,reason:error.message};}
}
