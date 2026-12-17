import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FINISHES, finishGrid } from '../src/sheet/finish.js';
import { leafSheet, LEAF, LEAF_INDEX } from '../src/sheet/leaf.js';
import { PRESETS } from '../src/cane/palette.js';
import { OUTSIDE } from '../src/cane/morph.js';
import { leafMapSVG } from '../src/sheet/svg.js';
import { printSheetHTML } from '../src/sheet/print.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);
const sw = PRESETS.deeptime.swatches;
const G = 100;

/** Leaf over the given rectangles [x0, y0, x1, y1), raw elsewhere; one clay. */
function slice(rects, extra = {}) {
  const clays = new Uint8Array(G * G);
  const finishes = new Uint8Array(G * G);
  for (const [x0, y0, x1, y1, f] of rects) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) finishes[y * G + x] = f ?? LEAF_INDEX;
  }
  return { finishes, clays, G, target: 20, swatches: sw, ...extra };
}

test('the leaf finish is listed and can be chosen', () => {
  assert.equal(FINISHES[LEAF_INDEX].id, 'leaf');
  assert.ok(FINISHES[LEAF_INDEX].glaze && !FINISHES[LEAF_INDEX].disabled);
  const f = finishGrid(Uint8Array.from([0, 1]), ['leaf', 'raw']);
  assert.deepEqual([...f], [LEAF_INDEX, 0]);
});

test('no leaf, no sheet', () => {
  assert.equal(leafSheet(slice([])), null);
});

test('leaf pieces are numbered in reading order at fired size', () => {
  const r = leafSheet(slice([[60, 60, 80, 80], [10, 10, 30, 30]], { margin: 0 }));
  const mmPx = (20 / G) * (1 - 13 / 100);
  close(r.mmPx, mmPx, 1e-12);
  assert.equal(r.pieces.length, 2);
  assert.deepEqual(r.pieces.map((q) => q.n), [1, 2]);
  assert.ok(r.pieces[0].y < r.pieces[1].y, 'the upper piece is number 1');
  close(r.pieces[0].area, 400 * mmPx * mmPx, 1e-9);
  close(r.pieces[0].w, 20 * mmPx, 1e-9);
  close(r.area, 800 * mmPx * mmPx, 1e-9);
  close(r.per100, (800 / (G * G)) * 10000, 1e-9);
  close(r.sheetsPerSlice, (r.area * LEAF.waste) / (LEAF.sheet * LEAF.sheet), 1e-12);
  close(r.firedWidth, 20 * 0.87, 1e-9);
  assert.equal(r.lost, 0);
});

test('the margin insets every piece and drops regions too narrow for it', () => {
  const none = leafSheet(slice([[10, 10, 30, 30], [50, 10, 53, 60]], { margin: 0 }));
  const inset = leafSheet(slice([[10, 10, 30, 30], [50, 10, 53, 60]]));
  assert.equal(none.pieces.length, 2);
  assert.equal(inset.pieces.length, 1, 'the 3 px strip is too narrow for a 0.5 mm margin');
  assert.equal(inset.lost, 1);
  assert.ok(inset.pieces[0].area < none.pieces[0].area);
  assert.ok(inset.warnings.some((w) => /no leaf/.test(w.text)));
  assert.equal(inset.mask[10 * G + 10], OUTSIDE, 'the corner of the square is inside the margin');
  assert.equal(inset.mask[20 * G + 20], 1);
});

test('leaf warns about small pieces and about sang de boeuf in the same piece', () => {
  const sdb = FINISHES.findIndex((f) => f.id === 'sdb');
  const r = leafSheet(slice([[10, 10, 30, 30], [40, 40, 45, 45], [60, 60, 90, 90, sdb]], { margin: 0 }));
  assert.equal(r.small, 1);
  assert.ok(r.warnings.some((w) => /under 1 mm²/.test(w.text)));
  assert.ok(r.warnings.some((w) => /sang de boeuf/.test(w.text)));
});

test('leaf map and build sheet section', () => {
  const r = leafSheet(slice([[10, 10, 30, 30], [60, 60, 80, 80]], { margin: 0 }));
  const map = leafMapSVG({ mask: r.mask, pieces: r.pieces, G, shape: 'square', aspect: 1, width: 56, firedWidth: r.firedWidth });
  assert.match(map, /<svg[^>]+width="56mm"/);
  assert.equal((map.match(/<text /g) || []).length, 2);
  const html = printSheetHTML({
    svg: '<svg></svg>', title: 'T', meta: [{ label: 'Medium', value: 'Porcelain' }],
    params: { size: 60, length: 150, target: 20, density: 1.9, waste: 10, minFeature: 1 },
    sheet: { clays: [], ratio: 3, reducedLength: 1350, smallestReduced: 1, smallestFired: 1, firedMin: 17, firedMax: 17, totalMass: 1, featureWarn: false, compat: { warn: false, spread: 0, limit: 1.5 } },
    leaf: { map, sheet: r, scale: 56 / r.firedWidth },
    firings: [{ name: 'Bisque', kiln: 'Electric, oxidation', text: 'Cone 06–04.' }],
  });
  assert.match(html, /Gold leaf under glaze/);
  assert.match(html, /Pieces per slice<\/td><td class="num">2</);
  assert.match(html, /Drawn at \d+\.\d × fired size/);
  assert.match(html, /<h2>Firings<\/h2>/);
  assert.match(html, /<b>Bisque<\/b>, electric, oxidation\. Cone 06–04\./);
});
