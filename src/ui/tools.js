/**
 * Which tools each step offers, and which control sits on the left edge.
 * Pure; no DOM, so it can be tested in Node.
 */

/**
 * Tools on the right toolbar for a step and a kind of source.
 * Only tools that act on the current view are listed.
 * @param {'section'|'cane'|'pattern'} mode
 * @param {'volume'|'mesh'|'image'|'template'|null} kind
 * @returns {string[]}
 */
export function toolsFor(mode, kind) {
  if (!kind) return [];
  if (kind === 'template') return mode === 'pattern' ? ['template', 'shape', 'pattern', 'seams', 'finish', 'build'] : ['template', 'clays', 'shape', 'seams', 'finish', 'build'];
  if (mode === 'section') {
    if (kind === 'volume') return ['plane', 'surface'];
    if (kind === 'mesh') return ['plane'];
    return [];
  }
  if (mode === 'cane') return ['clays', 'shape', 'clean', 'seams', 'finish', 'build'];
  return ['pattern', 'clays', 'seams', 'finish', 'build'];
}

/**
 * The control that lives on the left edge for a step: the one changed most.
 * @param {'section'|'cane'|'pattern'} mode
 * @param {{kind:string, template?:{params:Object[]}}|null} source
 * @returns {{key:string, label:string, unit:string, template?:boolean, min?:number, max?:number, step?:number}|null}
 *   key is a parameter path, or a template parameter key when template is true
 */
export function primaryFor(mode, source) {
  if (!source) return null;
  if (mode === 'section') {
    if (source.kind === 'volume' || source.kind === 'mesh') return { key: 'plane.offset', label: 'Offset', unit: 'len' };
    return null;
  }
  if (mode === 'cane') {
    if (source.kind === 'template') {
      const q = source.template.params.find((p) => p.type === 'range');
      return q ? { key: q.key, label: q.label, unit: q.unit || '', template: true, min: q.min, max: q.max, step: q.step } : null;
    }
    return { key: 'clean.minFeature', label: 'Min. feature', unit: 'mm', min: 0, max: 8, step: 0.1 };
  }
  return { key: 'pattern.tile', label: 'Tile size', unit: 'pct', min: 0.12, max: 0.6, step: 0.01 };
}
