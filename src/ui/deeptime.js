/**
 * Panels for seams and finishes, and the summaries they add to the build panel.
 */
import { el, fx } from './dom.js';
import { FINISHES, NO_OVERRIDE, finishColour } from '../sheet/finish.js';
import { firingPlan } from '../sheet/firing.js';
import { finishUse } from './export.js';

const chip = (colour, cls = 'sw') => {
  const c = el('span', { class: cls });
  c.style.background = colour;
  return c;
};

const row = (k, v) => el('tr', {}, [el('th', { text: k }), el('td', { text: v })]);

/**
 * Seam pair list: every pair of clays that touch in the cane, with a check box
 * when pairs are chosen one by one.
 * @param {HTMLElement} root
 * @param {import('./app.js').App} app
 */
export function renderSeamPairs(root, app) {
  const p = app.params, sw = p.palette.swatches;
  const d = app.d.seams;
  root.replaceChildren();
  if (!p.seams.show) return;
  const all = p.seams.pairs === 'all';
  const touching = d ? [...d.pairs].sort() : [];
  if (!touching.length) { root.append(el('p', { class: 'note', text: 'No two clays touch in this cane.' })); return; }
  for (const k of touching) {
    const [a, b] = k.split('|').map(Number);
    const box = el('input', { type: 'checkbox', checked: all || p.seams.pairs.includes(k), disabled: all, 'aria-label': `${sw[a].name} and ${sw[b].name}` });
    box.addEventListener('change', () => {
      const set = new Set(Array.isArray(p.seams.pairs) ? p.seams.pairs : []);
      if (box.checked) set.add(k); else set.delete(k);
      p.seams.pairs = [...set];
      app.changed('seams.pairs');
    });
    root.append(el('li', {}, [el('label', {}, [box, chip(sw[a].colour), chip(sw[b].colour), el('span', { text: `${sw[a].name} | ${sw[b].name}` })])]));
  }
}

/** Seam lengths and coil, as a small table, with a warning when the coil is wider than the bands. */
export function seamFigures(app) {
  const m = app.d.seams && app.d.seams.sheet;
  if (!m) return null;
  const rows = [
    row('Per slice, at build', `${fx(m.build, 0)} mm`),
    row('Per slice, reduced', `${fx(m.reduced, 0)} mm`),
    row('Per slice, fired', `${fx(m.fired, 0)} mm`),
    row('Per 100 cm² of pattern', `${fx(m.perAreaFired / 1000, 2)} m fired`),
  ];
  coilRows(m, rows);
  const out = [el('table', { class: 'figures' }, rows)];
  const thin = app.d.sheet ? app.d.sheet.smallestReduced : null;
  if (m.coil && thin != null && m.coil.width > thin) {
    out.push(el('p', { class: 'warn', text: `The ${fx(m.coil.width, 1)} mm coil is wider than the thinnest band, ${fx(thin, 1)} mm after reduction. It will cover the bands between seams. Use a thinner coil, or build this piece at full size without reducing.` }));
  }
  return out;
}

function coilRows(m, rows) {
  if (m.coil) {
    rows.push(row(`Coil Ø ${fx(m.coil.width, 1)} mm, per slice`, `${fx(m.coil.length, 0)} mm, ${fx(m.coil.grams, 1)} g`));
    rows.push(row('Coil per 100 cm²', `${fx(m.coil.perAreaLength / 1000, 2)} m, ${fx(m.coil.perAreaGrams, 0)} g`));
  }
}

/** Options for a finish select; crystalline shows but cannot be chosen. */
function finishOptions(selected, extra) {
  const opts = extra ? [el('option', { value: extra.value, text: extra.text, selected: selected === extra.value })] : [];
  for (const f of FINISHES) {
    opts.push(el('option', { value: f.id, text: f.disabled ? `${f.name} (${f.note.toLowerCase()})` : f.name, disabled: !!f.disabled, selected: f.id === selected }));
  }
  return opts;
}

/**
 * One row per clay: its colour, name and finish.
 * @param {HTMLElement} root
 * @param {import('./app.js').App} app
 */
export function renderFinishList(root, app) {
  const p = app.params, sw = p.palette.swatches;
  root.replaceChildren(...sw.map((s, i) => {
    const sel = el('select', { 'aria-label': `Finish on ${s.name}` }, finishOptions(p.finish.byClay[i] || 'raw'));
    sel.addEventListener('change', () => {
      p.finish.byClay[i] = sel.value;
      // Choosing a finish shows it.
      if (sel.value !== 'raw') p.finish.show = true;
      app.changed('finish.byClay');
      app.emit('params');
    });
    const f = FINISHES.find((x) => x.id === (p.finish.byClay[i] || 'raw'));
    const prev = chip(finishColour(s.colour, FINISHES.indexOf(f)), 'chip');
    return el('li', {}, [prev, el('span', { class: 'n', text: s.name, title: s.name }), sel]);
  }));
}

/** Options for the paint brush: the finishes, and the clay's own finish. */
export function paintOptions(sel, value) {
  sel.replaceChildren(...finishOptions(value, { value: 'clay', text: "The clay's finish (erase)" }));
}

/**
 * Stamp a disc of a finish into the painted mask.
 * @param {import('./app.js').App} app
 * @param {number} u 0..1 across the cane box
 * @param {number} v 0..1 down the cane box
 * @param {string} id finish id, or 'clay' to erase
 * @param {number} radius in grid pixels
 * @param {number[]|null} from previous point [u, v], to fill the gap between pointer events
 */
export function paintDisc(app, u, v, id, radius, from) {
  const G = app.G;
  if (!app.finishMask) app.finishMask = app.paintMask() || new Uint8Array(G * G).fill(NO_OVERRIDE);
  const m = app.finishMask;
  const value = id === 'clay' ? NO_OVERRIDE : FINISHES.findIndex((f) => f.id === id && !f.disabled);
  if (value < 0) return;
  const stamp = (x0, y0) => {
    const r2 = radius * radius;
    for (let y = Math.max(0, Math.floor(y0 - radius)); y <= Math.min(G - 1, Math.ceil(y0 + radius)); y++) {
      for (let x = Math.max(0, Math.floor(x0 - radius)); x <= Math.min(G - 1, Math.ceil(x0 + radius)); x++) {
        if ((x + 0.5 - x0) ** 2 + (y + 0.5 - y0) ** 2 <= r2) m[y * G + x] = value;
      }
    }
  };
  const x1 = u * G, y1 = v * G;
  if (from) {
    const x0 = from[0] * G, y0 = from[1] * G;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(1, radius * 0.5)));
    for (let i = 1; i <= n; i++) stamp(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
  } else stamp(x1, y1);
  // The text form is written when the stroke ends; until then the mask in memory is used.
  app.finishMaskText = app.params.finish.mask;
}

/** Warnings, areas per finish and the wax plan. */
export function finishFigures(app) {
  const f = app.d.finish;
  const out = [];
  if (!f) return out;
  for (const w of f.warnings) out.push(el('p', { class: 'warn', text: w.text }));
  const s = f.sheet;
  if (!s) return out;
  const sw = app.params.palette.swatches;
  out.push(el('table', { class: 'figures' }, s.areas.map((a) => row(a.name, `${fx(a.reduced, 0)} mm² · ${fx(a.fraction * 100, 0)}%`))));
  if (s.wax.length) {
    out.push(el('p', { class: 'note', text: `Wax plan: ${s.wax.map((w) => `${w.name} next to ${w.next.toLowerCase()}, ${fx(w.length, 0)} mm`).join('; ')}. About ${fx(s.waxArea, 0)} mm² of raw clay per slice.` }));
  }
  out.push(el('p', { class: 'note', text: 'Areas are per slice at reduced size.' }));
  const leaf = f.leaf;
  if (leaf) {
    for (const w of leaf.warnings) out.push(el('p', { class: 'warn', text: w.text }));
    out.push(el('p', { class: 'note', text: `Gold leaf: ${leaf.pieces.length} piece${leaf.pieces.length === 1 ? '' : 's'}, ${fx(leaf.area, 1)} mm² per slice, fired. About ${fx(leaf.sheetsPer100, leaf.sheetsPer100 < 1 ? 2 : 1)} leaves of ${leaf.sheet} mm per 100 cm². The build sheet numbers each piece.` }));
  }
  const plan = firingPlan(finishUse(app));
  out.push(el('p', { class: 'note', text: `Firings: ${plan.map((x) => `${x.name.toLowerCase()} (${x.kiln.toLowerCase()})`).join(', then ')}.` }));
  return out;
}
