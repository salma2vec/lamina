/**
 * Wheel stack page: choose a form and its bands, read the stack to build on
 * the wheel. State is kept in this browser.
 */
import { FORMS, stackPlan, defaultBands } from './stack.js';
import { potSVG, lumpSVG } from './draw.js';
import { PRESETS } from '../cane/palette.js';

const KEY = 'lamina.wheel.v1';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const g = (x) => `${Math.round(x).toLocaleString('en-GB')} g`;
const kg = (x) => `${(x / 1000).toFixed(1)} kg`;
const cm = (x) => (Math.round(x * 10) / 10).toString();

const SIZES = [
  ['height', 'Height, cm'], ['widest', 'Widest, cm'], ['foot', 'Foot, cm'], ['rim', 'Rim, cm'],
  ['widestAt', 'Widest point, % of height', 100], ['wall', 'Wall, thrown, cm'], ['floor', 'Floor, thrown, cm'],
];

function fresh(formId = 'moonjar', palette = 'redvelvet') {
  const swatches = PRESETS[palette].swatches;
  return { formId, form: { ...FORMS[formId] }, palette, bands: defaultBands(formId, swatches.length), allowance: 30, aspect: 0.6 };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && FORMS[s.formId] && PRESETS[s.palette] && Array.isArray(s.bands) && s.bands.length) return s;
  } catch { /* a broken save starts fresh */ }
  return fresh();
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ } };

let state = load();
const swatches = () => PRESETS[state.palette].swatches;

function plan() {
  return stackPlan({
    form: state.form,
    bands: state.bands.map((b) => ({ ...b, measured: Number(b.measured) || 0 })),
    swatches: swatches(), allowance: state.allowance / 100, aspect: state.aspect,
  });
}

// Controls --------------------------------------------------------------

function renderSelects() {
  $('#form-select').innerHTML = Object.entries(FORMS).map(([id, f]) => `<option value="${id}"${id === state.formId ? ' selected' : ''}>${esc(f.name)}</option>`).join('');
  $('#palette-select').innerHTML = Object.entries(PRESETS).map(([id, p]) => `<option value="${id}"${id === state.palette ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
}

function renderSizes() {
  $('#size-fields').innerHTML = SIZES.map(([k, label, mul]) => {
    const name = k === 'rim' && state.form.joined ? 'Mouth, cm' : label;
    const v = mul ? Math.round(state.form[k] * mul) : state.form[k];
    return `<label>${esc(name)}<input type="number" data-size="${k}" min="0" step="${mul ? 1 : 0.1}" value="${v}"></label>`;
  }).join('');
}

function renderBands() {
  const sw = swatches();
  const n = state.bands.length;
  const rows = [];
  for (let i = n - 1; i >= 0; i--) {
    const b = state.bands[i];
    const opts = sw.map((s, c) => `<option value="${c}"${c === b.clay ? ' selected' : ''}>${esc(s.name)}</option>`).join('');
    const top = i === n - 1;
    rows.push(`<tr data-i="${i}">
<td><span class="clay-cell"><span class="chip" style="background:${(sw[b.clay] || sw[0]).colour}"></span><select data-f="clay" aria-label="Clay of band ${i + 1}">${opts}</select></span></td>
<td><input type="number" data-f="share" min="0" step="1" value="${Math.round(b.share * 10) / 10}" aria-label="Height of band ${i + 1}, %"></td>
<td><input type="checkbox" data-f="seam"${b.seam && !top ? ' checked' : ''}${top ? ' disabled' : ''} aria-label="Bronze line above band ${i + 1}"></td>
<td class="measure-col"><input type="number" data-f="measured" min="0" step="0.1" value="${b.measured ?? ''}" aria-label="Measured height of band ${i + 1}, cm"></td>
<td><span class="order"><button data-act="up" aria-label="Move band ${i + 1} towards the rim"${top ? ' disabled' : ''}>↑</button><button data-act="down" aria-label="Move band ${i + 1} towards the foot"${i === 0 ? ' disabled' : ''}>↓</button><button data-act="remove" aria-label="Remove band ${i + 1}"${n <= 1 ? ' disabled' : ''}>×</button></span></td></tr>`);
  }
  $('#band-rows').innerHTML = rows.join('');
  $('#allowance').value = state.allowance;
  $('#aspect').value = state.aspect;
}

function renderAll() { renderSelects(); renderSizes(); renderBands(); renderPlan(); }

// Plan ------------------------------------------------------------------

function stackHTML(p, sw) {
  return p.throws.map((t) => {
    const items = t.layers.map((l, i) => {
      const s = sw[l.clay] || sw[0];
      const lands = `${cm(l.at[0] / p.scale)}–${cm(l.at[1] / p.scale)} cm from the foot`;
      const seam = l.seam ? ` <span class="bronze">Bronze line along its top edge.</span>` : '';
      return `<li><span class="chip" style="background:${s.colour}"></span>${esc(s.name)}, <b>${g(l.grams)}</b>
<small>Layer ${i + 1}: ${cm(l.d0)} cm across at the bottom, ${cm(l.z1 - l.z0)} cm thick. Lands ${lands}.${seam}</small></li>`;
    }).join('');
    const where = t.inverted ? 'Stack mouth first: this bowl is turned over to make the top.' : 'Stack foot first.';
    return `<div class="stack"><h3>${esc(t.name)} <span>${kg(t.grams)}, lump ${cm(t.lump.base)} cm across, ${cm(t.lump.height)} cm high</span></h3><p class="muted">${where}</p><ol>${items}</ol></div>`;
  }).join('');
}

function steps(p) {
  const f = p.form;
  const out = [
    `Wedge each clay on its own. Weigh out each layer; the weights include ${Math.round(p.allowance * 100)} % for slurry and trimming.`,
    'Slap each layer down on the wheel head, bottom layer first, and press it flat so no air stays between layers. Build up the dome to about the sizes given.',
    'Centre by pressing down and in at a slow speed. Do not cone up and down: coning twists the layers into each other.',
    `Open to a floor of about ${cm(f.floor)} cm. Pull the wall in as few pulls as you can: each pull twists the bands further.`,
  ];
  if (f.joined) {
    out.push(`Throw the lower bowl to an outer rim of ${cm(p.joinDiameter)} cm. Throw the upper bowl from its own stack to the same rim; measure both with calipers. The upper bowl's floor becomes the mouth: cut it out at leather-hard.`);
    out.push('At leather-hard, score and slip both rims, turn the upper bowl over onto the lower and join them. The join stays a line on the finished jar.');
  }
  out.push('Trim the foot at leather-hard. Trimming shows the bottom layer most.');
  if (state.bands.some((b, i) => b.seam && i < state.bands.length - 1)) out.push('After the bisque, brush bronze metallic glaze along each line marked in bronze. Follow the boundary the wheel made; do not force it straight.');
  out.push('After firing, measure each band on the outside and enter it under Calibrate. The next stack corrects for it.');
  return out;
}

function renderPlan() {
  const sw = swatches();
  let p;
  try { p = plan(); } catch (e) { $('#totals').textContent = `The plan could not be worked out: ${e.message}`; return; }
  $('#pot-figure').innerHTML = potSVG({ form: state.form, bands: state.bands, swatches: sw, width: 260, id: 'pot-clip' }) +
    `<figcaption class="muted">${esc(state.form.name)}, fired. Bronze shows the lines you marked.</figcaption>`;
  const biggest = Math.max(...p.throws.map((t) => t.lump.base));
  const scale = Math.min(9, 150 / biggest);
  $('#lumps').innerHTML = p.throws.map((t) => `<figure>${lumpSVG(t, sw, scale)}<figcaption>${esc(t.name)}, as stacked</figcaption></figure>`).join('');
  const clays = p.perClay.map((c) => `${esc((sw[c.clay] || {}).name || '')} ${kg(c.grams)}`).join(', ');
  $('#totals').innerHTML = `<dl><div><dt>Total clay</dt><dd>${kg(p.total)}</dd></div><div><dt>Thrown size</dt><dd>${cm(p.form.height)} × ${cm(p.form.widest)} cm</dd></div>${p.joinDiameter ? `<div><dt>Rim at the join</dt><dd>${cm(p.joinDiameter)} cm</dd></div>` : ''}</dl><p class="muted">${clays}. Thrown size allows ${cm(p.shrinkage)} % shrinkage.${p.calibrated ? ' Corrected from your test pot.' : ''}</p>`;
  $('#warnings').innerHTML = p.warnings.map((w) => `<li>${esc(w.text)}</li>`).join('');
  $('#stacks').innerHTML = stackHTML(p, sw);
  $('#steps').innerHTML = steps(p).map((s) => `<li>${esc(s)}</li>`).join('');
  document.body.classList.toggle('calibrating', $('#calibrate').open || state.bands.some((b) => Number(b.measured) > 0));
  save();
  return p;
}

// Events ----------------------------------------------------------------

$('#form-select').addEventListener('change', (e) => {
  const keep = state.palette;
  state = fresh(e.target.value, keep);
  renderAll();
});
$('#palette-select').addEventListener('change', (e) => {
  state.palette = e.target.value;
  const n = swatches().length;
  state.bands.forEach((b) => { if (b.clay >= n) b.clay = n - 1; });
  renderBands(); renderPlan();
});
$('#size-fields').addEventListener('input', (e) => {
  const k = e.target.dataset.size;
  const v = Number(e.target.value);
  if (!k || !(v >= 0)) return;
  state.form[k] = k === 'widestAt' ? Math.min(1, v / 100) : v;
  renderPlan();
});
$('#band-rows').addEventListener('input', (e) => {
  const tr = e.target.closest('tr');
  if (!tr) return;
  const b = state.bands[Number(tr.dataset.i)];
  const f = e.target.dataset.f;
  if (f === 'clay') { b.clay = Number(e.target.value); tr.querySelector('.chip').style.background = swatches()[b.clay].colour; }
  if (f === 'share') b.share = Math.max(0, Number(e.target.value) || 0);
  if (f === 'seam') b.seam = e.target.checked;
  if (f === 'measured') b.measured = e.target.value === '' ? undefined : Math.max(0, Number(e.target.value));
  renderPlan();
});
$('#band-rows').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const i = Number(btn.closest('tr').dataset.i), b = state.bands;
  if (btn.dataset.act === 'up' && i < b.length - 1) [b[i], b[i + 1]] = [b[i + 1], b[i]];
  if (btn.dataset.act === 'down' && i > 0) [b[i], b[i - 1]] = [b[i - 1], b[i]];
  if (btn.dataset.act === 'remove' && b.length > 1) b.splice(i, 1);
  renderBands(); renderPlan();
});
$('#add-band').addEventListener('click', () => {
  const last = state.bands[state.bands.length - 1];
  state.bands.push({ clay: last ? last.clay : 0, share: last ? last.share : 25 });
  renderBands(); renderPlan();
});
$('#reset-bands').addEventListener('click', () => {
  state.bands = defaultBands(state.formId, swatches().length);
  renderBands(); renderPlan();
});
$('#calibrate').addEventListener('toggle', () => renderPlan());
$('#allowance').addEventListener('input', (e) => { const v = Number(e.target.value); if (v >= 0) { state.allowance = v; renderPlan(); } });
$('#aspect').addEventListener('input', (e) => { const v = Number(e.target.value); if (v >= 0.3 && v <= 1.2) { state.aspect = v; renderPlan(); } });

$('#print-stack').addEventListener('click', () => {
  const p = renderPlan();
  if (!p) return;
  const sw = swatches();
  const biggest = Math.max(...p.throws.map((t) => t.lump.base));
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  $('#bench-cards').innerHTML = `<article class="bench-card"><header><div><h2>Wheel stack: ${esc(state.form.name)}</h2><h3>${cm(state.form.height)} × ${cm(state.form.widest)} cm fired, ${kg(p.total)} of clay</h3></div><p>${esc(date)}</p></header>
<div class="drawings">${potSVG({ form: state.form, bands: state.bands, swatches: sw, width: 200, id: 'pot-clip-print' })}${p.throws.map((t) => lumpSVG(t, sw, Math.min(6, 110 / biggest))).join('')}</div>
${stackHTML(p, sw)}<ol>${steps(p).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
<footer>Lamina wheel stack. Weights are a first estimate; correct them from a test pot.</footer></article>`;
  window.print();
});

renderAll();
