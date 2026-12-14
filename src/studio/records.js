import {blankStage, COMPONENTS, GROUPS, sampleState, validateNotebook} from './notebook.js';
import {compareBars, shrinkage} from './measurements.js';

export function stageState(stage) {
  return [stage.observedDate, stage.witnessCone, stage.coneBend, stage.observedAtmosphere, stage.position, stage.observations].some(Boolean)
    || stage.observedPeakC != null ? 'observed' : 'planned';
}

/** Stages stay on their original component even when other routes are explored. */
export function appendStage(notebook, componentId) {
  const next = validateNotebook(notebook);
  const component = next.components.find(c => c.id === componentId);
  if (!component) throw new Error('Choose a known component.');
  if (component.stages.length >= 8) throw new Error('This component already has eight stages. Export a record before starting another study.');
  const suffix = Math.max(...component.stages.map(s => Number(s.id.split('-').at(-1)))) + 1;
  component.stages.push(blankStage(`${component.id}-${suffix}`));
  return validateNotebook(next);
}

/** A sample links by component AND firing ID; an ambiguous link is never guessed. */
export function sampleFiring(notebook, sample) {
  if (!sample.component || !sample.firingId.trim()) return {status: 'unlinked', stage: null};
  const component = notebook.components.find(c => c.id === sample.component);
  const stages = component?.stages.filter(s => s.firingId.trim() === sample.firingId.trim()) || [];
  return {status: stages.length === 1 ? 'linked' : stages.length > 1 ? 'ambiguous' : 'unlinked', stage: stages.length === 1 ? stages[0] : null};
}

export function compareSamples(a, b, wetSpanMM = 100) {
  const sameFiring = Boolean(a.firingId.trim() && a.firingId.trim() === b.firingId.trim());
  const sameDirection = Boolean(a.direction.trim() && a.direction.trim() === b.direction.trim());
  return {...compareBars(a, b, wetSpanMM), sameFiring, sameDirection,
    sameBase: Boolean(a.baseBody.trim() && a.baseBody.trim() === b.baseBody.trim()),
    scope: 'Descriptive size comparison. Record joined tests, warping and cracks; this is not a compatibility pass.'};
}

export function notebookProgress(notebook) {
  return {total: notebook.samples.length, observed: notebook.samples.filter(s => sampleState(s) === 'observed').length,
    measuredBars: notebook.samples.filter(s => s.group === 'BAR' && shrinkage(s).state === 'measured').length,
    observedStages: notebook.components.flatMap(c => c.stages).filter(s => stageState(s) === 'observed').length};
}

export const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const shown = (value, unit = '') => value === null || value === '' ? '________________' : `${escapeHTML(value)}${unit}`;
const result = value => value == null ? 'unknown' : `${value.toFixed(2)}%`;

/** Printable records deliberately retain unknowns as writing space. */
export function benchCards(notebook, groupId = '') {
  validateNotebook(notebook);
  if (groupId && !GROUPS.some(g => g.id === groupId)) throw new Error('Unknown print group.');
  return notebook.samples.filter(s => !groupId || s.group === groupId).map(sample => {
    const plan = notebook.groupPlans.find(g => g.id === sample.group);
    const group = GROUPS.find(g => g.id === sample.group);
    const measured = shrinkage(sample);
    const firing = sampleFiring(notebook, sample);
    const component = COMPONENTS.find(c => c.id === sample.component);
    const stage = firing.stage;
    return `<article class="bench-card"><header><h2>${escapeHTML(sample.id)}</h2><span>${sampleState(sample)} / repeat ${sample.repeat}</span></header>
      <h3>${escapeHTML(group.name)} / ${escapeHTML(sample.condition)}</h3>
      <p><b>Question</b> ${shown(plan.question)}</p><p><b>Change</b> ${shown(plan.variable)}<br><b>Keep the same</b> ${shown(plan.constants)}<br><b>Control</b> ${shown(plan.control)}</p>
      <p><b>Clay / base / batch</b> ${shown(sample.clay)} / ${shown(sample.baseBody)} / ${shown(sample.batch)}<br><b>Direction / thickness</b> ${shown(sample.direction)} / ${shown(sample.thicknessMM, ' mm')}</p>
      <p><b>Preparation</b> ${shown(sample.preparation)}<br><b>Treatment / source</b> ${shown(sample.treatment)} / ${shown(plan.source)}</p>
      <p><b>Component</b> ${shown(component?.name || '')}<br><b>Firing ID</b> ${shown(sample.firingId)} (${firing.status})</p>
      <p><b>Planned cone / peak</b> ${shown(stage?.plannedCone || '')} / ${shown(stage?.plannedPeakC ?? null, ' °C')}<br><b>Observed witness cone / bend / peak</b> ${shown(stage?.witnessCone || '')} / ${shown(stage?.coneBend || '')} / ${shown(stage?.observedPeakC ?? null, ' °C')}<br><b>Position / atmosphere</b> ${shown(stage?.position || '')} / ${shown(stage?.observedAtmosphere || '')}</p>
      <p><b>Gauge lengths</b> wet ${shown(sample.wetMM)} / dry ${shown(sample.dryMM)} / fired ${shown(sample.firedMM)} mm<br><b>Calculated shrinkage</b> drying ${result(measured.drying)} / firing ${result(measured.firing)} / total ${result(measured.total)}</p>
      <p><b>Observed colour / surface</b> ${shown(sample.observedColour)} / ${shown(sample.observedSurface)}<br><b>Joined test</b> ${shown(sample.joinedTest)}<br><b>Notes</b> ${shown(sample.observations)}</p>
      <footer>Diagenesis / ${escapeHTML(notebook.title)}. A blank is unknown. This card is a test record, not a firing instruction.</footer></article>`;
  }).join('\n');
}
