import {COMPONENTS, CONES, GROUPS, createNotebook, parseNotebook, sampleState, serializeNotebook, validateNotebook} from './notebook.js';
import {coldFit, planInsert, shrinkage} from './measurements.js';
import {appendStage, benchCards, compareSamples, notebookProgress, sampleFiring, stageState} from './records.js';
import {DESIGN_KEY, STORAGE_KEY, loadNotebook, saveNotebook} from './storage.js';

const $ = selector => document.querySelector(selector);
function element(tag, text = '', attrs = {}) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}
function say(message, error = false) {
  $('#save-status').textContent = message;
  $('#save-status').classList.toggle('error', error);
}
let storage;
try { storage = window.localStorage; } catch { /* loadNotebook reports unavailable storage. */ }
let loaded = loadNotebook(storage);
let notebook = loaded.notebook;
let expectedRaw = loaded.raw;
let unsaved = false;
let currentStep = 'bars';
let currentGroup = 'BURN';
let currentSample = 'DGN-BAR-01';
let currentComponent = 'A-body';
let incomingDesign = null;
let fieldCounter = 0;

const selectedSample = () => notebook.samples.find(s => s.id === currentSample);
const selectedComponent = () => notebook.components.find(c => c.id === currentComponent);
const format = (value, unit = '') => value == null ? 'unknown' : `${value.toFixed(2)}${unit}`;

function validEditing() {
  const invalid = document.querySelector('[aria-invalid="true"]');
  if (!invalid) return true;
  invalid.focus(); invalid.reportValidity();
  say('Correct the highlighted field before leaving this record. Its current value has not been saved.', true);
  return false;
}

function persist() {
  const saved = saveNotebook(storage, notebook, expectedRaw);
  unsaved = !saved.ok;
  if (saved.ok) { expectedRaw = saved.raw; $('#save-conflict').hidden = true; }
  if (saved.conflict) $('#save-conflict').hidden = false;
  say(saved.ok ? 'Saved in this browser. Export a notebook copy for backup.' : `Changes are in this tab only. Export a backup; browser saving failed: ${saved.message}`, !saved.ok);
}

/** One labelled native control, with a data path understood by the input handler. */
function field(parent, label, value, data, {type = 'text', choices = null, min, max, hint = '', wide = false, limit = 2000} = {}) {
  const wrapper = element('label', '', wide ? {class: 'full'} : {});
  const id = `studio-field-${++fieldCounter}`;
  wrapper.append(element('span', label, {id: `${id}-label`}));
  let input;
  if (choices) {
    input = element('select');
    for (const [key, text] of choices) input.append(element('option', text, {value: key}));
  } else if (type === 'textarea') input = element('textarea');
  else input = element('input', '', {type});
  input.id = id;
  input.setAttribute('aria-labelledby', `${id}-label`);
  if (type === 'number') { input.step = 'any'; if (min != null) input.min = min; if (max != null) input.max = max; }
  else if (!choices && type !== 'date') input.maxLength = limit;
  input.value = value ?? '';
  for (const [key, value] of Object.entries(data)) input.dataset[key] = value;
  wrapper.append(input);
  if (hint) {
    const note = element('span', hint, {class: 'hint', id: `${id}-hint`});
    input.setAttribute('aria-describedby', note.id); wrapper.append(note);
  }
  parent.append(wrapper);
  return input;
}

function fillSelect(select, choices, selected) {
  select.replaceChildren(...choices.map(([value, name]) => element('option', name, {value})));
  select.value = selected;
}

function table(parent, samples) {
  const t = element('table');
  const caption = element('caption', 'Choose a sample ID to edit its record.');
  const head = element('thead'), row = element('tr');
  for (const title of ['Sample', 'Condition / repeat', 'Clay', 'Wet / dry / fired (mm)', 'Total shrinkage', 'Record']) row.append(element('th', title, {scope: 'col'}));
  head.append(row); t.append(caption, head);
  const body = element('tbody');
  for (const s of samples) {
    const tr = element('tr', '', s.id === currentSample ? {class: 'selected'} : {});
    const first = element('td');
    first.append(element('button', s.id, {'data-sample-id': s.id, 'aria-label': `Edit ${s.id}`}));
    tr.append(first, element('td', `${s.condition} / ${s.repeat}`), element('td', s.clay || 'not recorded'),
      element('td', [s.wetMM, s.dryMM, s.firedMM].map(v => v ?? '?').join(' / ')),
      element('td', format(shrinkage(s).total, '%')), element('td', sampleState(s)));
    body.append(tr);
  }
  t.append(body); parent.replaceChildren(t);
}

function renderTables() {
  table($('#bar-list'), notebook.samples.filter(s => s.group === 'BAR'));
  table($('#sample-list'), notebook.samples.filter(s => s.group === currentGroup));
}

function renderGroupPlan() {
  const plan = notebook.groupPlans.find(g => g.id === currentGroup), box = $('#group-plan'); box.replaceChildren();
  field(box, 'Question', plan.question, {planField: 'question'}, {wide: true});
  field(box, 'Change one thing', plan.variable, {planField: 'variable'});
  field(box, 'Control / comparison condition', plan.control, {planField: 'control'}, {hint: 'Name the comparison you will actually make.'});
  field(box, 'Keep the same', plan.constants, {planField: 'constants'}, {type: 'textarea', hint: 'Body + batch, thickness, preparation, firing and placement as applicable.'});
  field(box, 'Tested recipe / studio schedule source', plan.source, {planField: 'source'}, {type: 'textarea', hint: 'A reference or notebook page. No recipe is supplied by Lamina.'});
  const bars = notebook.groupPlans.find(g => g.id === 'BAR'), barBox = $('#bar-plan'); barBox.replaceChildren();
  for (const [key, title] of [['question', 'Bar study question'], ['constants', 'Shared bar conditions'], ['control', 'Bar comparison / control'], ['source', 'Bar study source']]) {
    field(barBox, title, bars[key], {planField: key, planGroup: 'BAR'}, {type: 'textarea'});
  }
}

function renderSample() {
  const sample = selectedSample(), box = $('#sample-fields'); box.replaceChildren();
  $('#sample-heading').textContent = sample.id;
  $('#sample-condition').textContent = `${GROUPS.find(g => g.id === sample.group).name} / ${sample.condition} / repeat ${sample.repeat}`;
  const identity = element('div', '', {class: 'fields two'});
  for (const [key, title] of [['clay', 'Clay / variant name'], ['baseBody', 'Shared base body, if known'], ['batch', 'Batch / mixing record'], ['direction', 'Gauge direction']]) {
    field(identity, title, sample[key], {sampleField: key});
  }
  field(identity, 'Test thickness (mm)', sample.thicknessMM, {sampleField: 'thicknessMM'}, {type: 'number', min: .000001, max: 1e6});
  field(identity, 'Route / component', sample.component, {sampleField: 'component'}, {choices: [['', 'Unknown / not chosen'], ...COMPONENTS.map(c => [c.id, c.name])]});
  field(identity, 'Firing ID', sample.firingId, {sampleField: 'firingId'}, {hint: 'Use the same ID in this component’s firing log.'});
  box.append(identity);

  const lengths = element('fieldset'); lengths.append(element('legend', 'Measured gauge lengths / mm'));
  const inputs = element('div', '', {class: 'fields three'});
  for (const [key, title] of [['wetMM', 'Wet length (mm)'], ['dryMM', 'Dry length (mm)'], ['firedMM', 'Fired length (mm)']]) {
    field(inputs, title, sample[key], {sampleField: key}, {type: 'number', min: .000001, max: 1e6});
  }
  lengths.append(inputs); box.append(lengths);
  const surface = element('fieldset'); surface.append(element('legend', 'Preparation + observations'));
  const details = element('div', '', {class: 'fields two'});
  for (const [key, title] of [['preparation', 'Planned surface preparation'], ['treatment', 'Planned treatment / exact record'], ['observedColour', 'Observed colour'], ['observedSurface', 'Observed surface / sheen'], ['joinedTest', 'Observed joined test / cracks / warping'], ['observations', 'Other observations']]) {
    field(details, title, sample[key], {sampleField: key}, {type: 'textarea'});
  }
  surface.append(details); box.append(surface); renderSampleReadout();
}

function renderSampleReadout() {
  const sample = selectedSample(), m = shrinkage(sample), box = $('#measurement-readout'); box.replaceChildren();
  $('#sample-state').textContent = sampleState(sample);
  const dl = element('dl');
  for (const [title, value] of [['Drying / wet to dry', m.drying], ['Firing / dry to fired', m.firing], ['Total / wet to fired', m.total]]) {
    const item = element('div'); item.append(element('dt', title), element('dd', format(value, '%'))); dl.append(item);
  }
  box.append(dl, element('p', `${m.state} gauge record. Stage percentages use different starting lengths; they do not add.`, {class: 'muted'}));
  if (m.expansion) box.append(element('p', 'A negative value records expansion. Check the reading and keep the observed result.'));
  const link = sampleFiring(notebook, sample);
  $('#sample-link').textContent = link.status === 'linked' ? `Linked firing: ${link.stage.name} / ${stageState(link.stage)} record.`
    : link.status === 'ambiguous' ? 'This firing ID matches more than one stage on the component. Give each firing a distinct ID.'
      : 'Firing context is unlinked. Record a component and the matching firing ID when known.';
}

function renderComparison() {
  const box = $('#comparison-result'); box.replaceChildren();
  if (!$('#compare-span').validity.valid || !$('#compare-span').value) { box.textContent = 'Enter a positive wet span.'; return; }
  const a = notebook.samples.find(s => s.id === $('#compare-a').value), b = notebook.samples.find(s => s.id === $('#compare-b').value);
  const result = compareSamples(a, b, Number($('#compare-span').value));
  box.append(element('p', `First minus second: drying ${format(result.dryingDifference, ' percentage points')}; firing ${format(result.firingDifference, ' percentage points')}; total ${format(result.totalDifference, ' percentage points')}.`));
  box.append(element('p', `At a ${result.wetSpanMM} mm wet span, projected fired sizes are ${format(result.firedSizeA, ' mm')} and ${format(result.firedSizeB, ' mm')}. Difference: ${format(result.firedDifference, ' mm')}.`));
  box.append(element('p', `Recorded context: ${result.sameFiring ? 'same firing ID' : 'different or unknown firing IDs'} / ${result.sameDirection ? 'same gauge direction' : 'different or unknown directions'} / ${result.sameBase ? 'same named base body' : 'different or unknown base bodies'}.`, {class: 'muted'}));
}

function renderComponent() {
  const component = selectedComponent(), box = $('#component-fields'); box.replaceChildren();
  $('#component-description').textContent = currentComponent === 'B-insert' ? 'This insert has its own body and firing history. Its schedule is independent of the burnished body; record the later cold fit in step 4.'
    : currentComponent === 'C-body' ? 'Keep this high-fired route separate from the burnished low-fired study. Record the surface you observe after each actual firing.'
      : 'Record the body’s own preparation, bisque and surface firings. A planned atmosphere is not an observed surface result.';
  field(box, 'Body / batch', component.body, {componentField: 'body'});
  field(box, 'Material specification / source', component.materialSource, {componentField: 'materialSource'});
  field(box, 'Component notes', component.notes, {componentField: 'notes'}, {type: 'textarea', wide: true});
  const stages = $('#stage-list'); stages.replaceChildren();
  for (const stage of component.stages) {
    const card = element('section', '', {class: 'stage-card'});
    const header = element('h3', stage.id); header.append(element('span', stageState(stage), {class: 'badge', 'data-stage-state': stage.id})); card.append(header);
    const fields = element('div', '', {class: 'fields two'});
    const bind = key => ({stageId: stage.id, stageField: key});
    field(fields, 'Stage name', stage.name, bind('name'));
    field(fields, 'Firing ID', stage.firingId, bind('firingId'), {hint: 'Match sample records to this ID + component.'}); card.append(fields);
    const planned = element('fieldset'); planned.append(element('legend', 'Planned / from your tested studio schedule'));
    const p = element('div', '', {class: 'fields two'});
    field(p, 'Planned cone', stage.plannedCone, bind('plannedCone'), {choices: [['', 'Unknown'], ...CONES.map(c => [c, c])]});
    field(p, 'Planned peak (°C)', stage.plannedPeakC, bind('plannedPeakC'), {type: 'number', min: -273.15, max: 3000});
    field(p, 'Planned atmosphere', stage.plannedAtmosphere, bind('plannedAtmosphere'));
    field(p, 'Schedule / heating / cooling reference', stage.schedule, bind('schedule'), {type: 'textarea'});
    planned.append(p); card.append(planned);
    const observed = element('fieldset'); observed.append(element('legend', 'Observed / after this firing'));
    const o = element('div', '', {class: 'fields two'});
    field(o, 'Observation date', stage.observedDate, bind('observedDate'), {type: 'date'});
    field(o, 'Witness cone label', stage.witnessCone, bind('witnessCone'), {choices: [['', 'Unknown'], ...CONES.map(c => [c, c])]});
    field(o, 'Witness cone bend / position', stage.coneBend, bind('coneBend'));
    field(o, 'Measured peak (°C)', stage.observedPeakC, bind('observedPeakC'), {type: 'number', min: -273.15, max: 3000});
    field(o, 'Observed atmosphere / record', stage.observedAtmosphere, bind('observedAtmosphere'));
    field(o, 'Kiln / shelf / placement', stage.position, bind('position'));
    field(o, 'Stage observations', stage.observations, bind('observations'), {type: 'textarea', wide: true});
    observed.append(o); card.append(observed); stages.append(card);
  }
  $('#add-stage').disabled = component.stages.length >= 8;
}

function renderFit() {
  const box = $('#fit-fields'); box.replaceChildren();
  field(box, 'Measured fired opening diameter (mm)', notebook.fit.openingMM, {fitField: 'openingMM'}, {type: 'number', min: .000001, max: 1e6});
  field(box, 'Measured fired insert diameter (mm)', notebook.fit.insertMM, {fitField: 'insertMM'}, {type: 'number', min: .000001, max: 1e6});
  field(box, 'Planned clearance per side (mm)', notebook.fit.plannedGapMM, {fitField: 'plannedGapMM'}, {type: 'number', min: 0, max: 1e6});
  field(box, 'Insert-body bar for a new wet-size plan', notebook.fit.barId, {fitField: 'barId'}, {choices: [['', 'No measured reference chosen'], ...notebook.samples.filter(s => s.group === 'BAR').map(s => [s.id, `${s.id} / ${s.clay || s.condition}`])]});
  field(box, 'Actual fit / ovality / joint notes', notebook.fit.notes, {fitField: 'notes'}, {type: 'textarea', wide: true}); renderFitReadout();
}

function renderFitReadout() {
  const box = $('#fit-result'), fit = notebook.fit; box.replaceChildren();
  const measured = coldFit(fit.openingMM, fit.insertMM);
  box.append(element('p', measured.state === 'unknown' ? 'Measured fit: unknown. Enter both fired diameters.'
    : `Measured diametric clearance ${format(measured.diametricMM, ' mm')}; per side ${format(measured.perSideMM, ' mm')}.${measured.perSideMM < 0 ? ' A negative value is interference.' : ''}`));
  const bar = notebook.samples.find(s => s.id === fit.barId);
  try {
    const planned = bar ? planInsert(fit.openingMM, fit.plannedGapMM, bar) : null;
    box.append(element('p', planned ? `Planned new insert: ${format(planned.firedDiameterMM, ' mm')} fired / ${format(planned.wetDiameterMM, ' mm')} wet, extrapolated from ${bar.id}.`
      : 'Wet-size plan: unknown. Choose the insert body’s measured wet/fired bar, an opening and a planned gap.'));
  } catch (error) { box.append(element('p', `Wet-size plan unavailable: ${error.message}`)); }
  box.append(element('p', 'This plan assumes the same clay, gauge direction and firing process. Measure the actual fit; it does not approve the joint or its strength.', {class: 'muted'}));
}

function renderDesign() {
  const box = $('#design-summary'); box.replaceChildren();
  if (!notebook.design) { box.append(element('p', 'You can send a cane palette here from the design view. The studio records also work on their own.', {class: 'muted'})); return; }
  const d = notebook.design;
  box.append(element('p', `Cane snapshot: ${d.name} / ${d.buildMM} mm build, ${d.reducedMM} mm reduced. Design dimensions and colour intent only.`, {class: 'muted'}));
  const swatches = element('div', '', {class: 'swatches'});
  for (const clay of d.clays) {
    const item = element('span'); const chip = element('i', '', {'aria-hidden': 'true'}); chip.style.backgroundColor = clay.colour;
    item.append(chip, document.createTextNode(clay.name)); swatches.append(item);
  }
  box.append(swatches);
}

function refresh() {
  const count = notebookProgress(notebook);
  $('#progress-summary').textContent = `${count.observed} of 30 samples have observations / ${count.measuredBars} of 6 bars have all three lengths / ${count.observedStages} firing stages have observations.`;
  renderTables(); renderSampleReadout(); renderComparison(); renderFitReadout();
  document.querySelectorAll('[data-stage-state]').forEach(badge => {
    const stage = selectedComponent().stages.find(s => s.id === badge.dataset.stageState);
    if (stage) badge.textContent = stageState(stage);
  });
}

function showStep(step, focus = false) {
  currentStep = step;
  document.querySelectorAll('[data-step]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.step === step));
    button.setAttribute('aria-controls', `step-${button.dataset.step}`);
  });
  document.querySelectorAll('.step').forEach(section => section.hidden = section.id !== `step-${step}`);
  $('#sample-editor').hidden = !['bars', 'matrix'].includes(step);
  if (step === 'bars' && selectedSample().group !== 'BAR') currentSample = 'DGN-BAR-01';
  if (step === 'matrix' && selectedSample().group !== currentGroup) currentSample = notebook.samples.find(s => s.group === currentGroup).id;
  renderSample(); renderTables();
  if (step === 'fit') renderFit();
  if (focus) $(`#${step === 'matrix' ? 'matrix' : step === 'firings' ? 'firings' : step}-heading`).focus();
}

function renderAll() {
  $('#workspace').hidden = false; $('#recovery').hidden = true;
  $('#notebook-title').value = notebook.title;
  fillSelect($('#group-select'), GROUPS.slice(1).map(g => [g.id, g.name]), currentGroup);
  fillSelect($('#component-select'), COMPONENTS.map(c => [c.id, c.name]), currentComponent);
  const bars = notebook.samples.filter(s => s.group === 'BAR').map(s => [s.id, `${s.id} / ${s.condition}`]);
  fillSelect($('#compare-a'), bars, bars[0][0]); fillSelect($('#compare-b'), bars, bars[2][0]);
  fillSelect($('#print-group'), [['', 'All 30 samples'], ...GROUPS.map(g => [g.id, `${g.name} / ${g.count} cards`])], '');
  renderDesign(); renderGroupPlan(); renderSample(); renderComponent(); renderFit(); showStep(currentStep); refresh();
}

document.addEventListener('input', event => {
  const input = event.target;
  if (!notebook || !(input instanceof HTMLElement)) return;
  const d = input.dataset;
  if (!d.sampleField && !d.planField && !d.componentField && !d.stageField && !d.fitField && input.id !== 'notebook-title') return;
  input.setCustomValidity('');
  try {
    if (!input.validity.valid) throw new Error(input.validationMessage);
    const value = input.type === 'number' ? input.value === '' ? null : Number(input.value) : input.value;
    const next = structuredClone(notebook);
    if (d.sampleField) next.samples.find(s => s.id === currentSample)[d.sampleField] = value;
    else if (d.planField) next.groupPlans.find(g => g.id === (d.planGroup || currentGroup))[d.planField] = value;
    else if (d.componentField) next.components.find(c => c.id === currentComponent)[d.componentField] = value;
    else if (d.stageField) next.components.find(c => c.id === currentComponent).stages.find(s => s.id === d.stageId)[d.stageField] = value;
    else if (d.fitField) next.fit[d.fitField] = value;
    else next.title = value;
    notebook = validateNotebook(next); input.removeAttribute('aria-invalid'); persist(); refresh();
  } catch (error) { input.setAttribute('aria-invalid', 'true'); input.setCustomValidity(error.message); say(`Not saved: ${error.message}`, true); }
});

document.addEventListener('click', event => {
  const button = event.target.closest('button'); if (!button || !notebook) return;
  if (button.dataset.step && validEditing()) showStep(button.dataset.step, true);
  if (button.dataset.sampleId && validEditing()) {
    currentSample = button.dataset.sampleId; renderSample(); renderTables();
    $('#sample-heading').setAttribute('tabindex', '-1'); $('#sample-heading').focus();
  }
});
$('#group-select').addEventListener('change', event => {
  if (!validEditing()) { event.target.value = currentGroup; return; }
  currentGroup = event.target.value; currentSample = notebook.samples.find(s => s.group === currentGroup).id;
  renderGroupPlan(); renderSample(); renderTables();
});
$('#component-select').addEventListener('change', event => {
  if (!validEditing()) { event.target.value = currentComponent; return; }
  currentComponent = event.target.value; renderComponent();
});
for (const id of ['compare-a', 'compare-b', 'compare-span']) $(`#${id}`).addEventListener('input', renderComparison);
$('#add-stage').addEventListener('click', () => {
  if (!validEditing()) return;
  try { notebook = appendStage(notebook, currentComponent); persist(); renderComponent(); refresh(); }
  catch (error) { say(error.message, true); }
});

function download(text, name, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const link = element('a', '', {href: url, download: name}); document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('#export-notebook').addEventListener('click', () => {
  if (!notebook || !validEditing()) return;
  download(serializeNotebook(notebook), 'lamina-diagenesis.json');
});
$('#import-notebook').addEventListener('click', () => { if (!notebook || validEditing()) $('#import-file').click(); });
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = ''; if (!file) return;
  try {
    if (file.size > 2_000_000) throw new Error('Notebook exceeds the 2 MB file limit.');
    const next = parseNotebook(await file.text());
    if (notebook && !window.confirm('Replace this notebook with the imported copy? Export your current notebook first if you want to keep both.')) return;
    notebook = next; renderAll(); persist();
  } catch (error) { say(`Import kept the existing notebook unchanged: ${error.message}`, true); }
});
function preparePrint() { if (notebook) $('#bench-cards').innerHTML = benchCards(notebook, $('#print-group').value); }
$('#print-cards').addEventListener('click', () => { if (notebook && validEditing()) { preparePrint(); window.print(); } });
window.addEventListener('beforeprint', preparePrint);

$('#download-recovery').addEventListener('click', () => download(loaded.raw || '', 'lamina-studio-recovery.txt', 'text/plain'));
$('#new-notebook').addEventListener('click', () => {
  if (!window.confirm('Replace the saved text with a blank notebook? Download the saved text first if you need to recover it.')) return;
  notebook = createNotebook(); renderAll(); persist();
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY || event.newValue === expectedRaw || !notebook) return;
  $('#save-conflict').hidden = false;
  say('Another tab changed the saved notebook. This tab has kept its own version; choose which copy to keep.', true);
});
$('#load-other-copy').addEventListener('click', () => {
  if (!validEditing()) return;
  if (!window.confirm('Load the saved version and discard this tab’s edits? Export this tab first to keep both.')) return;
  loaded = loadNotebook(storage);
  if (!loaded.notebook) { say(`The other saved version cannot be loaded: ${loaded.message}. This tab is unchanged.`, true); return; }
  notebook = loaded.notebook; expectedRaw = loaded.raw; unsaved = false;
  $('#save-conflict').hidden = true; renderAll(); say('Loaded the saved version.');
});
$('#keep-this-copy').addEventListener('click', () => {
  if (!notebook || !validEditing()) return;
  try { expectedRaw = storage.getItem(STORAGE_KEY); persist(); }
  catch (error) { say(`Could not save this version: ${error.message}`, true); }
});
window.addEventListener('beforeunload', event => {
  if (unsaved || document.querySelector('[aria-invalid="true"]')) { event.preventDefault(); event.returnValue = ''; }
});
$('#accept-design').addEventListener('click', () => {
  if (!notebook || !validEditing()) return;
  const next = structuredClone(notebook); next.design = incomingDesign;
  try { notebook = validateNotebook(next); persist(); renderDesign(); $('#incoming-design').hidden = true; window.sessionStorage.removeItem(DESIGN_KEY); }
  catch (error) { say(error.message, true); }
});
$('#dismiss-design').addEventListener('click', () => {
  $('#incoming-design').hidden = true;
  try { window.sessionStorage.removeItem(DESIGN_KEY); } catch { /* No saved notebook is changed. */ }
});

if (notebook) {
  renderAll();
  say(loaded.status === 'unavailable' ? `Browser storage is unavailable. Keep this tab open and export a backup. ${loaded.message}`
    : loaded.status === 'saved' ? 'Loaded your saved studio notebook.' : 'A blank study is ready. Your first edit will save it in this browser.', loaded.status === 'unavailable');
} else {
  $('#workspace').hidden = true; $('#recovery').hidden = false;
  $('#recovery-message').textContent = `The saved text could not be loaded: ${loaded.message} It has not been changed. Download it before starting again, or import a valid backup.`;
  say('Autosave is paused while you recover the saved notebook.', true);
}
try {
  const source = window.sessionStorage.getItem(DESIGN_KEY);
  if (source && notebook) {
    const candidate = createNotebook(); candidate.design = JSON.parse(source);
    incomingDesign = validateNotebook(candidate).design;
    $('#incoming-name').textContent = `${incomingDesign.name} / ${incomingDesign.clays.map(c => c.name).join(', ')}. This adds a visual design snapshot; measurements stay as you recorded them.`;
    $('#incoming-design').hidden = false;
  }
} catch (error) { say(`The cane snapshot could not be read: ${error.message}. Your notebook is unchanged.`, true); }
