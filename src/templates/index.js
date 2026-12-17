/**
 * Constructed cane templates.
 *
 * A template draws a cane cross-section from parameters instead of from a scan.
 * Each template has:
 *   id, name, summary           text for the picker
 *   outline {shape, aspect}     the outline it is designed for (the user can change it)
 *   clays [{name, colour, shrinkage}]   its palette, one clay per label
 *   params [{key, label, type:'range'|'choice', min, max, step, unit, options, default}]
 *   generate(values, {G, size, shape, aspect}) =>
 *     { labels: Uint8Array(G*G) with 255 outside the outline, levels, assembly: {parts, steps} }
 *   assembly.parts: [{name, clay: index|null, qty?, size}]   clay null means mixed clays
 *   assembly.steps: [string]
 *   seams?: true               show the seam layer when the template is opened
 *   medium?: string            the bodies, for the medium line of a wall label
 *
 * Parameter types: 'range' (number), 'choice' (one of options) and 'layers'
 * (a list of {clay, t}: a clay index and a thickness in mm; `clays` is the
 * number of clays to choose from, `maxItems` the longest list).
 * ctx may also carry length (mm), density (g/cm^3) and waste (percent) for
 * parts that list masses.
 */
import { ammonite } from './ammonite.js';
import { nerinea } from './nerinea.js';
import { osteon } from './osteon.js';
import { bandedIron } from './banded-iron.js';
import { trilobite } from './trilobite.js';

export { defaultValues, cleanValues } from './common.js';

export const TEMPLATES = [ammonite, nerinea, osteon, bandedIron, trilobite];

/** @param {string} id */
export function getTemplate(id) {
  return TEMPLATES.find((t) => t.id === id) || null;
}
