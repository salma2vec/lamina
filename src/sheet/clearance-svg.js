/** Scaled SVG of the measured input grid, including explicit unknown outcomes. */
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function clearanceSVG(report,{title='Material clearance'}={}) {
  const {labels,width:w,height:h,pixelWidthMM:dx,pixelHeightMM:dy,probeRadiusMM:r,colours}=report.input;
  const W=w*dx,H=h*dy,parts=[];
  for(let y=0;y<h;y++)for(let x=0;x<w;) {
    const i=y*w+x,label=labels[i],thin=report.clearance.clearanceMM&&report.clearance.clearanceMM[i]<r;
    let end=x+1;
    while(end<w&&labels[y*w+end]===label&&Boolean(report.clearance.clearanceMM&&report.clearance.clearanceMM[y*w+end]<r)===Boolean(thin))end++;
    if(label!==255) {
      const colour=/^#[\da-f]{6}$/i.test(colours?.[label]??'')?colours[label]:['#eee4d5','#697d80','#b7a4a3','#60656c','#b7ba9a','#d3b993'][label];
      parts.push(`<rect x="${x*dx}" y="${y*dy}" width="${(end-x)*dx}" height="${dy}" fill="${thin?'#c34343':colour}"/>`);
    }
    x=end;
  }
  const caption=report.clearance.status==='complete'?`Red: centers within ${r} mm of an interface. This is clearance, not minimum neck width.`:'Clearance unresolved within the work budget; no risk overlay is shown.';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H+12}mm" viewBox="0 0 ${W} ${H+12}"><title>${esc(title)}</title><desc>${esc(caption)}</desc>${parts.join('')}<text x="0" y="${H+4}" font-size="2">${esc(title)}</text><text x="0" y="${H+8}" font-size="1.4">${esc(caption)}</text></svg>`;
}
