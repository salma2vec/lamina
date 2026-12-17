/** Exports: SVG, PNG, printable build sheet and session files. */
import { download, slug, fx } from './dom.js';
import { localDateString } from '../daily.js';
import { caneSVG, finishMapSVG, leafMapSVG } from '../sheet/svg.js';
import { firingPlan, mediumBody, mediumLine, usedFinishes } from '../sheet/firing.js';
import { PRESETS } from '../cane/palette.js';
import { FINISHES, finishColour } from '../sheet/finish.js';
import { printSheetHTML } from '../sheet/print.js';
import { renderCane } from '../cane/render.js';
import { toSession } from '../state.js';
import { drawPattern } from './pattern-texture.js';
import { clearanceSVG } from '../sheet/clearance-svg.js';

export function boundaryStudyInWorker(payload) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('../cane/study-worker.js',import.meta.url),{type:'module'});
    const timer=setTimeout(()=>{worker.terminate();reject(new Error('Boundary study exceeded 60 seconds.'));},60000);
    const finish=()=>{clearTimeout(timer);worker.terminate();};
    worker.onmessage=event=>{finish();event.data.ok?resolve(event.data.report):reject(new Error(event.data.error));};
    worker.onerror=event=>{finish();reject(new Error(event.message||'Boundary study worker failed.'));};
    worker.postMessage(payload);
  });
}

function ready(app) {
  if (!app.source || !app.d.labels || !app.d.sheet) throw new Error('Load a source first.');
}

function title(app) { return app.source ? app.source.name : 'Cane'; }

function svgFor(app, standalone, key = true, compact = false) {
  const p = app.params;
  return caneSVG({
    labels: app.d.labels, G: app.G, levels: p.levels, colours: app.colours(),
    shape: p.outline.shape, aspect: p.outline.aspect, size: p.cane.size,
    sheet: app.d.sheet, title: `${title(app)}, cane cross-section`, standalone, key, compact,
    seams: p.seams.show && app.d.seams ? app.d.seams.lines : undefined,
  });
}

/** Finish map, figures and legend for the printed sheet, when any finish is set. */
function finishPrint(app) {
  const f = app.d.finish;
  if (!f || !f.sheet) return undefined;
  const sw = app.params.palette.swatches, p = app.params;
  const code = new Uint8Array(f.clays.length);
  for (let i = 0; i < code.length; i++) code[i] = f.clays[i] === 255 ? 255 : f.grid[i] * 8 + f.clays[i];
  const map = finishMapSVG({
    code, wax: f.sheet.waxMask, G: app.G, shape: p.outline.shape, aspect: p.outline.aspect, width: 56,
    fill: (c) => finishColour((sw[c & 7] || sw[0]).colour, c >> 3),
  });
  const legend = FINISHES.map((x, i) => ({ name: x.name, colour: i === 0 ? '#ffffff' : finishColour('#efeae0', i) }));
  return { map, sheet: f.sheet, warnings: f.warnings, legend };
}

/** Numbered leaf map at fired size, or enlarged when the fired slice is small. */
function leafPrint(app) {
  const l = app.d.finish && app.d.finish.leaf;
  if (!l) return undefined;
  const p = app.params;
  const width = l.firedWidth >= 30 ? Math.min(l.firedWidth, 120) : 56;
  const map = leafMapSVG({ mask: l.mask, pieces: l.pieces, G: app.G, shape: p.outline.shape, aspect: p.outline.aspect, width, firedWidth: l.firedWidth });
  return { map, sheet: l, scale: width / l.firedWidth };
}

/** Finish ids in use and whether bronze runs along the seams. */
export function finishUse(app) {
  const f = app.d.finish;
  return { used: usedFinishes(f ? f.grid : null), seams: !!(app.params.seams.show && app.d.seams && app.d.seams.lines.length) };
}

/** Medium line for a wall label. */
export function medium(app) {
  const p = app.params, s = app.source;
  const named = PRESETS[p.palette.preset] || (s && s.kind === 'template' ? s.template : null);
  return mediumLine({ body: mediumBody(named, p.palette.swatches), ...finishUse(app) });
}

/** Printable area inside the 12 mm page margins, in mm. */
const PRINTABLE = { A4: [186, 273], letter: [191.9, 255.4] };

/** Specimen and slice metadata rows for the build sheet. */
export function metadata(app) {
  const s = app.source, p = app.params;
  if (s.kind === 'template') {
    const vals = s.template.params.map((q) => {
      const v = s.values[q.key];
      const text = q.type === 'choice' ? (q.options.find((o) => o.id === v) || {}).name
        : q.type === 'layers' ? v.map((l) => `${fx(l.t, 1)} mm ${(s.template.clays[l.clay] || {}).name || ''}`).join(' / ')
          : `${v}${q.unit ? ` ${q.unit}` : ''}`;
      return `${q.label.toLowerCase()} ${text}`;
    });
    return [
      { label: 'Source', value: `${s.name} (cane template)` },
      { label: 'Parameters', value: vals.join(', ') },
      { label: 'Medium', value: medium(app) },
      { label: 'Date', value: localDateString() },
    ];
  }
  const rows = [{ label: 'Source', value: `${s.name}${s.synthetic ? ' (synthetic study volume)' : ''}` }];
  if (s.kind !== 'image') {
    rows.push({ label: 'Plane', value: `${p.plane.axis.toUpperCase()}, offset ${fx(p.plane.offset, 2)} ${app.unit}, tilt A ${fx(p.plane.tiltA, 1)}°, tilt B ${fx(p.plane.tiltB, 1)}°` });
    if (s.kind === 'volume') rows.push({ label: 'Thickness', value: `${p.slab.n} voxel${p.slab.n > 1 ? 's' : ''}, ${p.slab.mode === 'max' ? 'maximum' : 'average'}` });
  }
  rows.push({ label: 'Section', value: `zoom ${fx(p.outline.zoom, 2)}, rotation ${fx(p.outline.rotation, 0)}°, offset ${fx(p.outline.ox, 1)}, ${fx(p.outline.oy, 1)} ${app.unit}` });
  rows.push({ label: 'Levels', value: `${p.levels}; thresholds ${p.thresholds.map((t) => t.toFixed(3)).join(', ')}` });
  rows.push({ label: 'Clean-up', value: `majority ${p.clean.median} px, open/close ${p.clean.openClose} px, smooth ${p.clean.smooth} px, minimum feature ${fx(p.clean.minFeature, 1)} mm` });
  rows.push({ label: 'Medium', value: medium(app) });
  rows.push({ label: 'Date', value: localDateString() });
  return rows;
}

/**
 * Parts and steps of a template cane, with each part's clay named from the current palette.
 * @returns {{parts:Object[], steps:string[]}|undefined}
 */
export function assembly(app) {
  const a = app.d.assembly;
  if (!a || !app.source || app.source.kind !== 'template') return undefined;
  const sw = app.params.palette.swatches, map = app.params.mapping;
  const parts = a.parts.map((q) => {
    const c = q.clay === null || q.clay === undefined ? null : sw[map[q.clay]] || sw[0];
    return { name: q.name, qty: q.qty, size: q.size, clay: c ? c.name : null, colour: c ? c.colour : null };
  });
  return { parts, steps: a.steps };
}

const toBlob = (canvas) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('The image could not be created.'))), 'image/png'));

/**
 * Run an export action.
 * @param {string} kind
 * @param {import('./app.js').App} app
 * @param {Object} ctx { pickSession }
 */
export async function runExport(kind, app, ctx) {
  const base = slug(title(app));
  if (kind === 'session-load') { ctx.pickSession(); return null; }
  if (kind === 'session-save') {
    const s = app.source;
    const src = !s ? null : s.kind === 'template' ? { kind: 'template', name: s.name, id: s.template.id, values: s.values }
      : { kind: s.kind, name: s.name, synthetic: s.synthetic, scale: s.userScale };
    const json = JSON.stringify(toSession(app.params, src), null, 2);
    download(new Blob([json], { type: 'application/json' }), `${base}-session.json`);
    return 'Session saved.';
  }
  ready(app);
  if (kind === 'boundary-study' || kind === 'clearance-svg') {
    const report=await boundaryStudyInWorker({labels:Array.from(app.d.labels),width:app.G,height:app.G,
      pixelWidthMM:app.params.cane.size/app.G,pixelHeightMM:app.params.cane.size/app.G,
      probeRadiusMM:app.params.clean.minFeature/2,colours:app.colours()});
    if(kind==='boundary-study')download(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),`${base}-boundary-study.json`);
    else download(new Blob([clearanceSVG(report,{title:title(app)})],{type:'image/svg+xml'}),`${base}-clearance.svg`);
    return `Boundary study saved; ${report.optimization.verification.edits} checked edits. Clearance ${report.clearance.status}.`;
  }
  if (kind === 'svg') {
    const { svg } = svgFor(app, true);
    download(new Blob([svg], { type: 'image/svg+xml' }), `${base}-cane-1to1.svg`);
    return 'SVG saved at 1:1 scale.';
  }
  if (kind === 'png-cane') {
    const img = renderCane(app.d.labels, app.G, app.G, app.colours(), { scale: 4 });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d').putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
    download(await toBlob(c), `${base}-cane.png`);
    return 'Cane PNG saved.';
  }
  if (kind === 'png-pattern') {
    const c = drawPattern(app, document.createElement('canvas'), 2400, 1600);
    download(await toBlob(c), `${base}-pattern.png`);
    return 'Pattern PNG saved.';
  }
  if (kind === 'print-a4' || kind === 'print-letter') {
    const size = kind === 'print-a4' ? 'A4' : 'letter';
    document.getElementById('page-size').textContent = `@page { size: ${size}; margin: 12mm; }`;
    // The printed table lists the clays, so the template omits its own key.
    const { svg, width, height } = svgFor(app, false, false, true);
    const [printWidth, printHeight] = PRINTABLE[size];
    const fit = { page: size === 'A4' ? 'A4' : 'Letter', width, height, printWidth, printHeight };
    const sheet = document.getElementById('print-sheet');
    sheet.innerHTML = printSheetHTML({ svg, sheet: app.d.sheet, params: { ...app.params.cane, minFeature: app.params.cane.minReduced }, meta: metadata(app), title: title(app), fit, assembly: assembly(app),
      seams: app.params.seams.show && app.d.seams ? app.d.seams.sheet : undefined, finish: finishPrint(app), leaf: leafPrint(app),
      firings: app.d.finish || finishUse(app).seams ? firingPlan(finishUse(app)) : undefined });
    window.print();
    return width > printWidth || height > printHeight ? `The template is larger than ${fit.page} and will be cut off. Export the SVG instead.` : null;
  }
  throw new Error(`Unknown export "${kind}".`);
}
