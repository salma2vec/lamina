/** Printable build sheet (HTML fragment styled by styles/print.css). */
import { esc } from './svg.js';

const n = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '–');

/**
 * Build the printable sheet markup.
 * @param {Object} p
 * @param {string} p.svg 1:1 SVG markup from caneSVG
 * @param {Object} p.sheet computeSheet result
 * @param {Object} p.params cane parameters (size, length, target, density, waste, minFeature)
 * @param {{label:string, value:string}[]} p.meta specimen and slice metadata rows
 * @param {string} p.title
 * @param {{page:string, width:number, height:number, printWidth:number, printHeight:number}} [p.fit]
 *   template size and the printable area of the page, all in mm
 * @param {{parts:{name:string, qty?:number, size:string, clay?:string, colour?:string}[], steps:string[]}} [p.assembly]
 *   parts and steps of a constructed cane; clay and colour name the clay of a part, if it has one
 * @param {Object} [p.seams] seamSheet result, when the seam layer is on
 * @param {{map:string, sheet:Object, warnings:{text:string}[], legend:{name:string, colour:string}[]}} [p.finish]
 *   finish map SVG, finishSheet result, rule warnings and legend colours, when finishes are set
 * @param {{map:string, sheet:Object, scale:number}} [p.leaf] numbered leaf map, leafSheet result and the
 *   map's scale against fired size (1 for 1:1), when a region carries gold leaf
 * @param {{name:string, kiln:string, text:string}[]} [p.firings] firingPlan result
 * @returns {string}
 */
export function printSheetHTML(p) {
  const s = p.sheet, q = p.params;
  const rows = s.clays.map((c) => `<tr><td><span class="sw" style="background:${esc(c.colour)}"></span>${esc(c.name)}</td>` +
    `<td class="num">${n(c.fraction * 100)}</td><td class="num">${n(c.area)}</td><td class="num">${n(c.volume, 2)}</td>` +
    `<td class="num">${n(c.mass, 0)}</td><td class="num">${n(c.shrinkage)}${c.measured ? ' m' : ''}</td><td class="num">${n(c.fired, 2)}</td></tr>`).join('');
  const anyMeasured = s.clays.some((c) => c.measured);
  const warnings = [];
  if (s.featureWarn) warnings.push(`The thinnest region is ${n(s.smallestReduced, 2)} mm after reduction. This is below the ${n(q.minFeature, 1)} mm minimum.`);
  if (s.compat.warn) warnings.push(`Shrinkage differs by ${n(s.compat.spread, 1)} percentage points between clays, more than the ${n(s.compat.limit, 1)} point limit. This can cause cracks at the seams. Test the combination first.`);
  const f = p.fit;
  const tooBig = f && (f.width > f.printWidth + 0.01 || f.height > f.printHeight + 0.01)
    ? `<p class="ps-warn ps-fit">The template is ${n(f.width, 0)} × ${n(f.height, 0)} mm. It is larger than the printable area of ${esc(f.page)} (${n(f.printWidth, 0)} × ${n(f.printHeight, 0)} mm) and will be cut off. Print the SVG on a larger sheet or in parts.</p>`
    : '';
  return `
<header class="ps-head"><h1>${esc(p.title)}</h1><p>Lamina build sheet</p></header>${tooBig}
<section class="ps-meta"><table>${p.meta.map((r) => `<tr><th>${esc(r.label)}</th><td>${esc(r.value)}</td></tr>`).join('')}</table></section>
<section class="ps-template">${p.svg}</section>
<section class="ps-numbers">
<table class="ps-params">
<tr><th>Cane size at build</th><td class="num">${n(q.size)} mm</td><th>Reduction ratio</th><td class="num">${n(s.ratio, 2)} : 1</td></tr>
<tr><th>Cane length at build</th><td class="num">${n(q.length)} mm</td><th>Length after reduction</th><td class="num">${n(s.reducedLength, 0)} mm</td></tr>
<tr><th>Reduced size</th><td class="num">${n(q.target)} mm</td><th>Thinnest region, reduced</th><td class="num">${n(s.smallestReduced, 2)} mm</td></tr>
<tr><th>Wet density</th><td class="num">${n(q.density, 2)} g/cm³</td><th>Thinnest region, fired</th><td class="num">${n(s.smallestFired, 2)} mm</td></tr>
<tr><th>Minimum, reduced</th><td class="num">${n(q.minFeature, 1)} mm</td><th>Fired size</th><td class="num">${Math.abs(s.firedMax - s.firedMin) < 0.005 ? n(s.firedMin, 2) : `${n(s.firedMin, 2)}–${n(s.firedMax, 2)}`} mm</td></tr>
<tr><th>Waste allowance</th><td class="num">${n(q.waste, 0)} %</td><th>Total wet clay</th><td class="num">${n(s.totalMass, 0)} g</td></tr>
<tr><th>Compatibility limit</th><td class="num">${n(s.compat.limit, 1)} points</td><th>Shrinkage spread</th><td class="num">${n(s.compat.spread, 1)} points</td></tr>
</table>
<table class="ps-clays"><thead><tr><th>Clay</th><th class="num">Area %</th><th class="num">Area mm²</th><th class="num">Volume cm³</th><th class="num">Wet g</th><th class="num">Shrink %</th><th class="num">Fired mm</th></tr></thead><tbody>${rows}</tbody></table>
${warnings.length ? `<ul class="ps-warn">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
<p class="ps-note">Check the 100 mm ruler on the template with a real ruler before you cut. If it measures more or less than 100 mm, the print is scaled: print again at 100 %. Masses include the waste allowance. Fired sizes apply to the reduced cane.${anyMeasured ? ' Shrinkage marked m is measured from your shrinkage bar; the others are typical values.' : ' Shrinkage values are typical values; measure your clays with shrinkage bars.'}</p>
</section>${p.seams ? seamsHTML(p.seams) : ''}${p.finish ? finishHTML(p.finish) : ''}${p.leaf ? leafHTML(p.leaf) : ''}${p.firings ? firingsHTML(p.firings) : ''}${p.assembly ? assemblyHTML(p.assembly) : ''}`;
}

/** Seam lengths per clay pair and the raised coil. */
function seamsHTML(m) {
  const rows = m.pairs.map((q) => `<tr><td>${esc(q.names[0])} | ${esc(q.names[1])}</td><td class="num">${n(q.build, 0)}</td><td class="num">${n(q.reduced, 0)}</td><td class="num">${n(q.fired, 0)}</td></tr>`).join('');
  const coil = m.coil
    ? `<tr><th>Raised coil, Ø ${n(m.coil.width, 1)} mm</th><td class="num">${n(m.coil.length, 0)} mm, ${n(m.coil.grams, 1)} g per slice</td><td class="num" colspan="2">${n(m.coil.perAreaLength / 1000, 2)} m, ${n(m.coil.perAreaGrams, 0)} g per 100 cm²</td></tr>`
    : '';
  return `<section class="ps-seams"><h2>Seams</h2>
<table class="ps-clays"><thead><tr><th>Clay pair</th><th class="num">At build mm</th><th class="num">Reduced mm</th><th class="num">Fired mm</th></tr></thead><tbody>${rows}
<tr class="ps-total"><td>All seams, per slice</td><td class="num">${n(m.build, 0)}</td><td class="num">${n(m.reduced, 0)}</td><td class="num">${n(m.fired, 0)}</td></tr></tbody></table>
<table class="ps-params"><tr><th>Per 100 cm² of pattern, reduced</th><td class="num">${n(m.perAreaReduced / 1000, 2)} m</td><th>Fired</th><td class="num">${n(m.perAreaFired / 1000, 2)} m</td></tr>${coil}</table>
<p class="ps-note">Seams are on their own layer in the SVG. Pattern figures assume slices laid edge to edge. Fired lengths use the mean shrinkage of each pair.</p></section>`;
}

/** Finish map, areas, warnings and wax plan. */
function finishHTML(f) {
  const a = f.sheet.areas.map((r) => `<tr><td><span class="sw" style="background:${esc(f.legend[r.index]?.colour || '#fff')}"></span>${esc(r.name)}</td><td class="num">${n(r.fraction * 100)}</td><td class="num">${n(r.reduced, 0)}</td><td class="num">${n(r.per100, 0)}</td></tr>`).join('');
  const wax = f.sheet.wax.length
    ? `<ul class="ps-wax">${f.sheet.wax.map((w) => `<li>Wax ${esc(w.name)} where it meets ${esc(w.next)}: ${n(w.length, 0)} mm of edge per slice.</li>`).join('')}</ul>` +
      `<p class="ps-note">Wax the hatched raw regions before glazing, about ${n(f.sheet.waxArea, 0)} mm² per slice, ${n(f.sheet.waxEdge, 0)} mm of edge.</p>`
    : '<p class="ps-note">No raw region touches a glazed region: no wax needed.</p>';
  const warn = f.warnings.length ? `<ul class="ps-warn">${f.warnings.map((w) => `<li>${esc(w.text)}</li>`).join('')}</ul>` : '';
  return `<section class="ps-finish"><h2>Finishes</h2><div class="ps-finish-row"><div class="ps-finish-map">${f.map}<p class="ps-note">Colours are approximate.</p></div>
<div class="ps-finish-data"><table class="ps-clays"><thead><tr><th>Finish</th><th class="num">Area %</th><th class="num">mm² per slice</th><th class="num">mm² per 100 cm²</th></tr></thead><tbody>${a}</tbody></table>
${warn}<h3>Wax plan</h3>${wax}</div></div></section>`;
}

/** Gold leaf: the numbered map, the piece sizes and the leaf to buy. */
function leafHTML(l) {
  const s = l.sheet;
  const items = s.pieces.map((q) => `<li><b>${q.n}</b> ${n(q.w, 1)} × ${n(q.h, 1)} mm, ${n(q.area, 1)} mm²</li>`).join('');
  const warn = s.warnings.length ? `<ul class="ps-warn">${s.warnings.map((w) => `<li>${esc(w.text)}</li>`).join('')}</ul>` : '';
  const scale = Math.abs(l.scale - 1) < 0.005 ? 'Fired size, 1:1: lay tracing paper over the map and trace each piece.' : `Drawn at ${n(l.scale, 1)} × fired size.`;
  return `<section class="ps-leaf"><h2>Gold leaf under glaze</h2><div class="ps-finish-row"><div class="ps-finish-map">${l.map}<p class="ps-note">${scale}</p></div>
<div class="ps-finish-data"><table class="ps-clays"><tbody>
<tr><td>Pieces per slice</td><td class="num">${s.pieces.length}</td></tr>
<tr><td>Leaf per slice, fired</td><td class="num">${n(s.area, 1)} mm²</td></tr>
<tr><td>Leaf per 100 cm² of pattern</td><td class="num">${n(s.per100, 0)} mm²</td></tr>
<tr><td>${n(s.sheet, 0)} mm leaves per 100 cm²</td><td class="num">${n(s.sheetsPer100, s.sheetsPer100 < 1 ? 2 : 1)}</td></tr>
</tbody></table>${warn}
<ol class="ps-leaf-list">${items}</ol>
<p class="ps-note">Sizes are fired, after a ${n(s.shrinkage, 1)} % shrinkage. Each piece is inset ${n(s.margin, 1)} mm from its edges, so the leaf and the clear over it stay off the seams. Leaf counts allow half again for offcuts.</p></div></div></section>`;
}

/** Firings in order: the kiln and atmosphere for each. */
function firingsHTML(f) {
  return `<section class="ps-firing"><h2>Firings</h2><ol class="ps-steps">${f.map((x) => `<li><b>${esc(x.name)}</b>, ${esc(x.kiln.toLowerCase())}. ${esc(x.text)}</li>`).join('')}</ol>
<p class="ps-note">Kiln and atmosphere only. Temperatures, holds and cooling come from your clay, your glazes and your tests.</p></section>`;
}

/** Parts list and numbered steps of a constructed cane. */
function assemblyHTML(a) {
  const parts = a.parts.map((q) => `<tr><td>${q.colour ? `<span class="sw" style="background:${esc(q.colour)}"></span>` : ''}${esc(q.name)}</td>` +
    `<td>${q.clay ? esc(q.clay) : 'Mixed'}</td><td class="num">${q.qty ? q.qty : ''}</td><td>${esc(q.size)}</td></tr>`).join('');
  return `<section class="ps-assembly"><table class="ps-parts"><thead><tr><th>Part</th><th>Clay</th><th class="num">Qty</th><th>Size at build</th></tr></thead><tbody>${parts}</tbody></table>` +
    `<ol class="ps-steps">${a.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol></section>`;
}
