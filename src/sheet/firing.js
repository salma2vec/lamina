/**
 * The firings a cane's finishes need, in order, and the medium line for a
 * wall label. Pure; no DOM.
 *
 * The plan names the kiln and atmosphere each step needs. It is not a firing
 * schedule: temperatures, holds and cooling come from your clay, your glazes
 * and your tests.
 */
import { OUTSIDE } from '../cane/morph.js';
import { FINISHES } from './finish.js';

/**
 * Ids of the finishes that cover at least one pixel.
 * @param {Uint8Array|null} grid finish index per pixel
 * @returns {Set<string>}
 */
export function usedFinishes(grid) {
  const seen = new Set();
  if (!grid) return seen;
  for (let i = 0; i < grid.length; i++) if (grid[i] !== OUTSIDE) seen.add(grid[i]);
  return new Set([...seen].map((f) => FINISHES[f] && FINISHES[f].id).filter(Boolean));
}

/**
 * Firings in order.
 * @param {{used:Set<string>, seams?:boolean}} p seams: a bronze line is brushed along the seams
 * @returns {{name:string, kiln:string, text:string}[]}
 */
export function firingPlan(p) {
  const used = p.used, bronze = used.has('bronze') || !!p.seams;
  const reduction = used.has('sdb') || used.has('celadon');
  const glazed = [...used].some((id) => id !== 'raw');
  const plan = [{ name: 'Bisque', kiln: 'Electric, oxidation', text: 'Cone 06–04.' }];
  let glaze;
  if (reduction) {
    const need = used.has('sdb') && used.has('celadon') ? 'Copper red and celadon need' : used.has('sdb') ? 'Copper red needs' : 'Celadon needs';
    glaze = `High fire, at the maturing temperature of the clays. ${need} a kiln starved of oxygen.`;
  } else if (glazed || bronze) {
    glaze = 'At the maturing temperature of the clay and glazes.';
  } else {
    glaze = 'At the maturing temperature of the clay. Sand the raw faces after firing to show the pattern.';
  }
  if (p.seams) glaze += ' Brush the bronze glaze along the seams before this firing.';
  if (reduction && bronze) glaze += ' Test the bronze glaze in reduction first: reduction can change a metallic glaze.';
  plan.push({ name: glazed || bronze ? 'Glaze firing' : 'High firing', kiln: reduction ? 'Gas, reduction' : 'Electric, oxidation', text: glaze });
  if (used.has('leaf')) {
    let text = 'Cut the numbered pieces from real gold leaf, 22 carat or finer; imitation leaf is brass and burns black. Lay each piece on a thin coat of low-fire clear glaze. When it is dry, brush low-fire clear over the leaf only, and fire to cone 06–04.';
    if (used.has('sdb')) text += ' This firing heats the sang de boeuf again: fire a red test tile with it first.';
    plan.push({ name: 'Gold leaf firing', kiln: 'Electric, oxidation', text });
  }
  return plan;
}

/** Words for each finish on a wall label, in label order. */
const MEDIUM = [
  ['sdb', 'sang de boeuf glaze fired in gas reduction'],
  ['celadon', 'celadon glaze'],
  ['ash', 'wood ash glaze'],
  ['crackle', 'crackle glaze'],
  ['bronze', 'bronze metallic glaze'],
  ['leaf', 'gold leaf sealed under glaze'],
];

/**
 * The bodies, for the start of a medium line: a template's or preset's own
 * words when it has them, otherwise the clay names without their notes.
 * @param {{medium?:string}|null} named template or palette preset
 * @param {{name:string}[]} swatches
 */
export function mediumBody(named, swatches) {
  if (named && named.medium) return named.medium;
  const names = [...new Set(swatches.map((s) => s.name.replace(/\s*\(.*\)\s*/g, ' ').trim().toLowerCase()).filter(Boolean))];
  if (!names.length) return 'Clay';
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return list[0].toUpperCase() + list.slice(1);
}

/**
 * Medium line for a wall label, for example "Stained porcelain (nerikomi
 * agateware), sang de boeuf glaze fired in gas reduction, bronze metallic
 * glaze, gold leaf sealed under glaze".
 * @param {{body:string, used:Set<string>, seams?:boolean}} p
 */
export function mediumLine(p) {
  const parts = [`${p.body} (nerikomi agateware)`];
  for (const [id, words] of MEDIUM) {
    if (p.used.has(id) || (id === 'bronze' && p.seams)) parts.push(words);
  }
  return parts.join(', ');
}
