import {shrinkage} from './measurements.js';

export const GROUPS = [
  {id: 'BAR', name: 'Clay + shrinkage bars', count: 6, variable: 'Clay variant', question: 'How do the base clay and two variants change from wet to dry to fired?'},
  {id: 'BURN', name: 'Direct burnish / terra sigillata', count: 4, variable: 'Surface preparation', question: 'How do the two surface preparations compare on the same body?'},
  {id: 'PINK', name: 'Pink surface study', count: 4, variable: 'One recorded surface treatment', question: 'What changes against an untreated or established control?'},
  {id: 'SMOKE', name: 'Grey / black smoke study', count: 4, variable: 'One recorded atmosphere or packing change', question: 'Which marks repeat, and which depend on placement?'},
  {id: 'SHIELD', name: 'Selective shielding over nerikomi', count: 4, variable: 'Shielding', question: 'How much of the exposed stratum remains legible?'},
  {id: 'REDL', name: 'Low-fire red surface study', count: 4, variable: 'One recorded surface treatment', question: 'Does the observed red surface repeat under this specific process?'},
  {id: 'REDH', name: 'High-fire copper-red glaze study', count: 4, variable: 'One recorded glaze or firing change', question: 'How do the test and established control behave on this body?'},
];

export const COMPONENTS = [
  {id: 'A-body', route: 'A', name: 'A / Burnished saggar body', stages: ['Bisque', 'Surface firing']},
  {id: 'B-body', route: 'B', name: 'B / Burnished saggar body', stages: ['Bisque', 'Surface firing']},
  {id: 'B-insert', route: 'B', name: 'B / Separate copper-red insert', stages: ['Bisque', 'Glaze firing']},
  {id: 'C-body', route: 'C', name: 'C / Monolithic high-fired body', stages: ['Bisque', 'Glaze firing']},
];
export const CONES = [...Array.from({length: 22}, (_, i) => `0${22 - i}`), ...Array.from({length: 42}, (_, i) => String(i + 1))];

export function blankStage(id, name = 'Additional firing') {
  return {id, name, firingId: '', plannedCone: '', plannedPeakC: null, plannedAtmosphere: '', schedule: '',
    observedDate: '', witnessCone: '', coneBend: '', observedPeakC: null, observedAtmosphere: '', position: '', observations: ''};
}

function sampleSlots() {
  return GROUPS.flatMap(group => Array.from({length: group.count}, (_, i) => ({
    id: `DGN-${group.id}-${String(i + 1).padStart(2, '0')}`,
    group: group.id,
    condition: group.id === 'BAR' ? ['Base clay', 'Variant 1', 'Variant 2'][Math.floor(i / 2)]
      : group.id === 'BURN' ? ['Direct burnish', 'Terra sigillata'][i % 2] : ['Control', 'Treatment'][i % 2],
    repeat: group.id === 'BAR' ? i % 2 + 1 : Math.floor(i / 2) + 1,
  })));
}

export function createNotebook() {
  return {
    app: 'lamina-studio', version: 1, title: 'Diagenesis / Strata, Shell + Ash', design: null,
    groupPlans: GROUPS.map(g => ({id: g.id, question: g.question, variable: g.variable, constants: '', control: '', source: ''})),
    samples: sampleSlots().map(s => ({...s, clay: '', baseBody: '', batch: '', direction: '', thicknessMM: null,
      component: '', firingId: '', preparation: '', treatment: '', wetMM: null, dryMM: null, firedMM: null,
      observedColour: '', observedSurface: '', joinedTest: '', observations: ''})),
    components: COMPONENTS.map(c => ({id: c.id, body: '', materialSource: '', notes: '',
      stages: c.stages.map((name, i) => blankStage(`${c.id}-${i + 1}`, name))})),
    fit: {openingMM: null, insertMM: null, plannedGapMM: null, barId: '', notes: ''},
  };
}

const fail = message => { throw new Error(message); };
function object(value, keys, at) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${at} must be an object.`);
  if (Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) fail(`${at} has missing or unknown fields.`);
}
function text(value, at, max = 2000) {
  if (typeof value !== 'string' || value.length > max) fail(`${at} must be text of at most ${max} characters.`);
}
function number(value, at, min, max) {
  if (value !== null && (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)) fail(`${at} is outside the allowed range.`);
}
function rows(value, expected, at) {
  if (!Array.isArray(value) || value.length !== expected.length) fail(`${at} must contain all ${expected.length} records.`);
  const ids = value.map(v => v?.id);
  if (new Set(ids).size !== ids.length || expected.some(v => !ids.includes(v.id))) fail(`${at} has duplicate or unknown IDs.`);
}
function cone(value, at) { text(value, at, 3); if (value && !CONES.includes(value)) fail(`${at} must be a cone label such as 06 or 6.`); }

/** Strict, versioned import. Unknown data is rejected rather than silently lost. */
export function validateNotebook(value) {
  const base = createNotebook();
  object(value, Object.keys(base), 'Notebook');
  if (value.app !== base.app || value.version !== 1) fail('This is not a supported Lamina Studio notebook (version 1).');
  text(value.title, 'Title', 160);
  if (value.design !== null) {
    object(value.design, ['name', 'capturedAt', 'buildMM', 'reducedMM', 'clays'], 'Cane snapshot');
    text(value.design.name, 'Design name', 200); text(value.design.capturedAt, 'Capture time', 40);
    number(value.design.buildMM, 'Build size', .001, 1e6); number(value.design.reducedMM, 'Reduced size', .001, 1e6);
    if (!Array.isArray(value.design.clays) || value.design.clays.length > 6) fail('A design can contain at most six clays.');
    for (const clay of value.design.clays) {
      object(clay, ['name', 'colour'], 'Design clay'); text(clay.name, 'Clay name', 80);
      if (typeof clay.colour !== 'string' || !/^#[0-9a-f]{6}$/i.test(clay.colour)) fail('Design colours must be six-digit hex swatches.');
    }
  }
  rows(value.groupPlans, base.groupPlans, 'Group plans');
  for (const group of value.groupPlans) {
    object(group, Object.keys(base.groupPlans[0]), 'Group plan');
    for (const key of ['question', 'variable', 'constants', 'control', 'source']) text(group[key], `Group ${key}`);
  }
  rows(value.samples, base.samples, 'Samples');
  for (const sample of value.samples) {
    object(sample, Object.keys(base.samples[0]), 'Sample');
    const slot = base.samples.find(s => s.id === sample.id);
    if (sample.group !== slot.group || sample.repeat !== slot.repeat || sample.condition !== slot.condition) fail(`The identity of ${sample.id} cannot be changed.`);
    for (const key of ['clay', 'baseBody', 'batch', 'direction', 'firingId', 'preparation', 'treatment', 'observedColour', 'observedSurface', 'joinedTest', 'observations']) text(sample[key], `${sample.id} ${key}`);
    if (sample.component !== '' && !COMPONENTS.some(c => c.id === sample.component)) fail(`Unknown component on ${sample.id}.`);
    for (const key of ['wetMM', 'dryMM', 'firedMM', 'thicknessMM']) number(sample[key], `${sample.id} ${key}`, .000001, 1e6);
    shrinkage(sample);
  }
  rows(value.components, base.components, 'Components');
  for (const component of value.components) {
    object(component, ['id', 'body', 'materialSource', 'notes', 'stages'], 'Component');
    for (const key of ['body', 'materialSource', 'notes']) text(component[key], `Component ${key}`);
    if (!Array.isArray(component.stages) || component.stages.length < 1 || component.stages.length > 8) fail('Keep between one and eight stages per component.');
    if (new Set(component.stages.map(s => s?.id)).size !== component.stages.length) fail('Stage IDs must be unique within a component.');
    for (const stage of component.stages) {
      object(stage, Object.keys(blankStage('')), 'Firing stage');
      if (typeof stage.id !== 'string' || !new RegExp(`^${component.id}-[1-9][0-9]*$`).test(stage.id)) fail('A stage must belong to its own component.');
      for (const key of ['name', 'firingId', 'plannedAtmosphere', 'schedule', 'observedDate', 'coneBend', 'observedAtmosphere', 'position', 'observations']) text(stage[key], `Stage ${key}`);
      cone(stage.plannedCone, 'Planned cone'); cone(stage.witnessCone, 'Witness cone');
      number(stage.plannedPeakC, 'Planned peak', -273.15, 3000); number(stage.observedPeakC, 'Observed peak', -273.15, 3000);
      if (stage.observedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(stage.observedDate) || new Date(stage.observedDate).toISOString().slice(0, 10) !== stage.observedDate)) fail('Use a valid YYYY-MM-DD observation date.');
    }
  }
  object(value.fit, Object.keys(base.fit), 'Cold fit');
  number(value.fit.openingMM, 'Opening', .000001, 1e6); number(value.fit.insertMM, 'Insert', .000001, 1e6);
  number(value.fit.plannedGapMM, 'Gap', 0, 1e6); text(value.fit.notes, 'Fit notes');
  if (value.fit.barId !== '' && !base.samples.filter(s => s.group === 'BAR').some(s => s.id === value.fit.barId)) fail('The fit reference must be one of the six bar IDs.');
  return structuredClone(value);
}

export function sampleState(sample) {
  if ([sample.wetMM, sample.dryMM, sample.firedMM].some(v => v != null) ||
      [sample.observedColour, sample.observedSurface, sample.joinedTest, sample.observations].some(Boolean)) return 'observed';
  return 'planned';
}

export function parseNotebook(source) {
  if (typeof source !== 'string' || source.length > 2_000_000) fail('Notebook exceeds the 2 MB text limit.');
  return validateNotebook(JSON.parse(source));
}
export const serializeNotebook = notebook => JSON.stringify(validateNotebook(notebook), null, 2) + '\n';

export function captureDesign(params, source, capturedAt = new Date().toISOString()) {
  const notebook = createNotebook();
  notebook.design = {name: source?.name || 'Untitled cane', capturedAt,
    buildMM: params.cane.size, reducedMM: params.cane.target,
    clays: params.palette.swatches.map(s => ({name: s.name, colour: s.colour}))};
  return validateNotebook(notebook).design;
}
