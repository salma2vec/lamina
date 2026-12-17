/** Clay palettes: presets, colour helpers and level-to-clay mapping. */

/**
 * Preset palettes. Shrinkage is linear, wet to fired, in percent. Preset
 * shrinkage values are typical values for the clay type; measure your own
 * clays with shrinkage bars (see barShrinkage in src/sheet/quantities.js).
 * Optional swatch fields: white (a white body that takes celadon and
 * sang de boeuf), chrome (stained with chrome oxide). medium names the
 * bodies on a wall label.
 */
export const PRESETS = {
  deeptime: {
    name: 'Deep Time',
    note: 'Typical values. Measure your own clays.',
    medium: 'Porcelain, sandalwood stoneware, iron-red and volcanic black clays',
    swatches: [
      { name: 'Porcelain', colour: '#efeae0', shrinkage: 13, white: true },
      { name: 'Sandalwood (grogged)', colour: '#c9a27a', shrinkage: 12 },
      { name: 'Maroon (iron red)', colour: '#6e2a22', shrinkage: 12.5 },
      { name: 'Volcanic black', colour: '#2a2622', shrinkage: 12 },
    ],
  },
  porcelainbase: {
    name: 'Stained porcelain base',
    note: 'One white body, stained. Typical values. Measure your own clays.',
    medium: 'Stained porcelain',
    swatches: [
      { name: 'Porcelain', colour: '#efeae0', shrinkage: 13, white: true },
      { name: 'Sandalwood (+ grog and iron)', colour: '#c9a27a', shrinkage: 12.5 },
      { name: 'Maroon (+ red iron oxide)', colour: '#6e2a22', shrinkage: 13 },
      { name: 'Black (+ black stain)', colour: '#2a2622', shrinkage: 13 },
    ],
  },
  redvelvet: {
    name: 'Red velvet, five bodies',
    note: 'Four bodies and a maroon wedged from the sandalwood. Typical values: fire a shrinkage bar of each and a joined tile before a cane.',
    medium: 'Porcelain, ivory and sandalwood stoneware, iron-red and volcanic black clays',
    swatches: [
      { name: 'Porcelain', colour: '#efeae0', shrinkage: 13, white: true },
      { name: 'Ivory stoneware', colour: '#e3d3b4', shrinkage: 12 },
      { name: 'Sandalwood stoneware', colour: '#c9a27a', shrinkage: 12 },
      { name: 'Maroon (sandalwood + red iron oxide)', colour: '#6e2a22', shrinkage: 12 },
      { name: 'Volcanic black', colour: '#2a2622', shrinkage: 12 },
    ],
  },
  sandalwood: {
    name: 'Porcelain / Sandalwood stoneware / Volcanic black',
    medium: 'Porcelain, sandalwood stoneware and volcanic black clay',
    swatches: [
      { name: 'Porcelain', colour: '#efeae0', shrinkage: 13 },
      { name: 'Sandalwood stoneware', colour: '#c9a27a', shrinkage: 12 },
      { name: 'Volcanic black', colour: '#2a2622', shrinkage: 12 },
    ],
  },
  stained: {
    name: 'Stained porcelain',
    medium: 'Stained porcelain',
    swatches: [
      { name: 'Porcelain', colour: '#efeae0', shrinkage: 13 },
      { name: 'Cobalt blue', colour: '#2f4a82', shrinkage: 13 },
      { name: 'Iron red', colour: '#8c3b25', shrinkage: 12.5 },
      { name: 'Chrome green', colour: '#56704a', shrinkage: 13, chrome: true },
      { name: 'Black stain', colour: '#22201d', shrinkage: 12.5 },
    ],
  },
};

/** @param {string} hex "#rrggbb" */
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Relative luminance 0..1 (sRGB, approximate). */
export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Default mapping from intensity levels to swatches: the lowest level gets
 * the darkest clay, the highest level the lightest.
 * @param {number} levels
 * @param {{colour:string}[]} swatches
 * @returns {number[]} swatch index per level
 */
export function defaultMapping(levels, swatches) {
  const order = swatches.map((s, i) => [luminance(s.colour), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const P = order.length;
  return Array.from({ length: levels }, (_, i) => {
    if (levels <= P) {
      // Spread across the palette, keeping extremes.
      const k = levels === 1 ? P - 1 : Math.round((i * (P - 1)) / (levels - 1));
      return order[k];
    }
    return order[Math.min(P - 1, Math.floor((i * P) / levels))];
  });
}

/**
 * Shrinkage of a swatch in percent: the measured value from its shrinkage
 * bar when the bar is filled in, otherwise the typical value.
 * @param {{shrinkage:number, bar?:{wet:number, fired:number}|null}} s
 */
export function shrinkageOf(s) {
  const m = s && s.bar ? barShrinkage(s.bar.wet, s.bar.fired) : null;
  return m ?? s.shrinkage;
}

/** True when a swatch has a valid shrinkage-bar measurement. */
export const isMeasured = (s) => !!(s && s.bar && barShrinkage(s.bar.wet, s.bar.fired) != null);

/**
 * Linear shrinkage from a shrinkage bar, in percent: (wet - fired) / wet x 100.
 * Returns null unless 0 < fired <= wet and the result is 30 % or less.
 * @param {number} wet line length scribed on the wet bar, mm
 * @param {number} fired same line after firing, mm
 */
export function barShrinkage(wet, fired) {
  if (!(Number.isFinite(wet) && Number.isFinite(fired)) || wet <= 0 || fired <= 0 || fired > wet) return null;
  const s = ((wet - fired) / wet) * 100;
  return s <= 30 ? Math.round(s * 100) / 100 : null;
}

/** A white body: flagged white, or very light when not flagged. */
export const isWhite = (s) => (typeof s.white === 'boolean' ? s.white : luminance(s.colour) >= 0.8);

/** A chrome-stained body: flagged, or named for chrome. */
export const isChrome = (s) => (typeof s.chrome === 'boolean' ? s.chrome : /chrom/i.test(s.name || ''));
