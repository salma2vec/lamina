/**
 * Today's practice: choose what to study and for how long, design a cane
 * for the section by hand while the timer runs, then compare with Lamina's.
 * States: ready (the choices), running or paused, compare.
 */
import { $, $$, el } from './dom.js';
import { localDateString, hashSeed, pickStudy, pickTemplateStudy } from '../daily.js';
import { Practice, DURATIONS, durationLabel } from '../practice.js';
import { syntheticVolume } from './loader.js';
import { planeFrame, planeBoxHalfExtent, halfExtentAlong } from '../geom/plane.js';
import { sliceVolume } from '../volume/resample.js';
import { sliceMesh, rasterizeLoops } from '../geom/slice-mesh.js';
import { cropSlice } from '../cane/crop.js';
import { outlineMask } from '../cane/outline.js';
import { histogram, initialThresholds, quantise } from '../cane/quantise.js';
import { cleanup, OUTSIDE } from '../cane/morph.js';
import { renderCane } from '../cane/render.js';
import { PRESETS, defaultMapping, luminance } from '../cane/palette.js';
import { defaultParams } from '../state.js';
import { SPECIMENS, mulberry32 } from '../volume/synthetic.js';
import { TEMPLATES, getTemplate } from '../templates/index.js';

const G = 400;
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
const longDate = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Draw RGBA pixels (G x G) into a canvas at its displayed size. */
function paint(canvas, rgba) {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const s = Math.max(64, Math.round(Math.min(r.width || G, r.height || G) * dpr));
  canvas.width = canvas.height = s;
  const src = document.createElement('canvas');
  src.width = src.height = G;
  src.getContext('2d').putImageData(new ImageData(rgba, G, G), 0, 0);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, s, s);
}

/** Grey section values inside a disc with a soft edge. */
function discImage(values) {
  const out = new Uint8ClampedArray(G * G * 4);
  for (let i = 0; i < G * G; i++) {
    const g = Math.max(0, Math.min(255, values[i] * 255));
    const o = i * 4;
    out[o] = out[o + 1] = out[o + 2] = g;
    const x = (i % G) + 0.5 - G / 2, y = Math.floor(i / G) + 0.5 - G / 2;
    out[o + 3] = Math.max(0, Math.min(1, G / 2 - Math.hypot(x, y))) * 255;
  }
  return out;
}

/** Lamina's cane for section values in a disc. */
function caneFor(values, levels) {
  const mask = outlineMask('circle', G);
  const t = initialThresholds(histogram(values, mask), levels);
  const d = defaultParams();
  const labels = cleanup(quantise(values, t, mask), G, G, { ...d.clean, minWidth: d.clean.minFeature / (d.cane.size / G), levels });
  const sw = PRESETS.sandalwood.swatches;
  return renderCane(labels, G, G, defaultMapping(levels, sw).map((i) => sw[i].colour), { scale: 1 });
}

/**
 * A plane through a file of the given size, following the plane choice.
 * @param {number[]} size
 * @param {string} kind
 * @param {() => number} r random numbers
 */
function filePlane(size, kind, r) {
  const axis = kind === 'cross' ? 'xy' : kind === 'lengthwise' ? (r() < 0.5 ? 'xz' : 'yz') : ['xy', 'xz', 'yz'][Math.floor(r() * 3)];
  const tilt = kind === 'random' ? 40 : 12;
  const p = { axis, offset: 0, tiltA: Math.round((r() - 0.5) * tilt), tiltB: Math.round((r() - 0.5) * tilt) };
  p.offset = Math.round((r() - 0.5) * 0.6 * halfExtentAlong(size, planeFrame(p).n) * 10) / 10;
  return p;
}

export class Today {
  /**
   * @param {Object} o
   * @param {import('./app.js').App} o.app the editor, for "Your files"
   * @param {(pick:Object) => void} o.openSpecimen open a specimen pick in the editor
   * @param {(id:string, values:Object) => void} o.openTemplate open a template in the editor
   * @param {(plane:Object) => void} o.openPlane set this plane on the file in the editor
   * @param {() => void} o.openFile ask for a file
   * @param {(msg:string) => void} o.toast
   */
  constructor(o) {
    this.o = o;
    this.root = $('#today');
    this.practice = new Practice(300);
    this.source = 'specimens';
    this.timer = 0;
    this.round = null;
    this.dayDone = new Set();
    const time = $('#today-time');
    time.append(...DURATIONS.map((s) => el('option', { value: s, text: durationLabel(s), selected: s === 300 })));
    time.addEventListener('change', () => this.practice.setSeconds(+time.value));
    $$('#today-source [role="tab"]').forEach((b) => b.addEventListener('click', () => this.setSource(b.dataset.source)));
    $('#today-source').addEventListener('keydown', (e) => {
      const tabs = $$('#today-source [role="tab"]');
      const i = tabs.indexOf(document.activeElement);
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1 }[e.key];
      if (i < 0 || to === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      const t = tabs[(to + tabs.length) % tabs.length];
      t.focus();
      this.setSource(t.dataset.source);
    });
    $('#timer-start').addEventListener('click', () => this.begin(true));
    $('#timer-pause').addEventListener('click', () => this.togglePause());
    $('#timer-stop').addEventListener('click', () => this.compare());
    $('#today-random').addEventListener('click', () => this.begin(false));
    $('#today-open').addEventListener('click', () => this.edit());
    new ResizeObserver(() => this.isOpen && this.repaint()).observe($('#today-figure'));
    o.app.on('source', () => { if (this.isOpen) this.setSource(this.source); });
    this.setSource('specimens');
  }

  get isOpen() { return !this.root.hidden; }

  open() {
    this.root.hidden = false;
    if (this.practice.state === 'ready') this.setState('ready');
    else this.repaint();
  }

  close() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    if (this.practice.state === 'running') this.togglePause();
    if (this.onClose) this.onClose();
  }

  setState(state) {
    this.root.dataset.state = state;
    if (state === 'ready') $('#today-meta').textContent = longDate();
    else if (this.round) {
      $('#today-meta').replaceChildren(el('b', { text: this.round.name }), ` · ${this.round.what} · ${longDate()}`);
    }
    this.paintTimer();
    this.repaint();
  }

  /** Switch between specimens, templates and the open file. */
  setSource(src) {
    this.source = src;
    $$('#today-source [role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.source === src)));
    const s = this.o.app.source;
    const file = s && s.kind !== 'template' && !s.synthetic ? s : null;
    $('#today-plane-field').hidden = src === 'templates' || (src === 'files' && file && file.kind === 'image');
    const count = $('#today-count');
    let ok = true;
    if (src === 'specimens') count.textContent = `Number of specimens: ${SPECIMENS.length}`;
    else if (src === 'templates') count.textContent = `Number of templates: ${TEMPLATES.length}`;
    else if (file) count.textContent = `Your file: ${file.name}`;
    else {
      ok = false;
      const open = el('button', { class: 'link', type: 'button', text: 'Open a file' });
      open.addEventListener('click', () => this.o.openFile());
      count.replaceChildren('No file is open. ', open, '.');
    }
    $('#timer-start').disabled = !ok;
  }

  /**
   * Start a round with a new section.
   * @param {boolean} first the first round from the choices: today's section, the same for everyone
   */
  async begin(first) {
    const src = this.source, plane = $('#today-plane').value;
    const key = `${localDateString()}:${src}:${plane}`;
    const seed = first && !this.dayDone.has(key) ? hashSeed(key) : (Math.random() * 2 ** 32) >>> 0;
    this.dayDone.add(key);
    clearInterval(this.timer);
    this.practice.reset();
    this.practice.setSeconds(+$('#today-time').value);
    let round;
    try {
      round = await this.makeRound(src, plane, seed);
    } catch (err) {
      this.o.toast(err.message || 'The section could not be made.');
      return;
    }
    if (!round) return;
    this.round = round;
    this.practice.start(performance.now());
    this.timer = setInterval(() => this.tick(), 200);
    this.setState('running');
    $('#timer-pause').textContent = 'Pause';
  }

  async makeRound(src, plane, seed) {
    if (src === 'templates') {
      const pick = pickTemplateStudy(seed, TEMPLATES);
      const t = getTemplate(pick.id);
      const r = t.generate(pick.values, { G, size: 60, shape: t.outline.shape, aspect: t.outline.aspect });
      const grey = t.clays.map((c) => 255 * (0.12 + 0.8 * luminance(c.colour)));
      const section = new Uint8ClampedArray(G * G * 4);
      for (let i = 0; i < G * G; i++) {
        const l = r.labels[i];
        if (l === OUTSIDE) continue;
        section[i * 4] = section[i * 4 + 1] = section[i * 4 + 2] = grey[l];
        section[i * 4 + 3] = 255;
      }
      const cane = renderCane(r.labels, G, G, t.clays.map((c) => c.colour), { scale: 1 });
      return { kind: 'template', name: t.name, what: 'template', section, cane: cane.data, levels: r.levels, id: t.id, values: pick.values };
    }
    if (src === 'specimens') {
      const pick = pickStudy(seed, { plane });
      let vol;
      try {
        vol = await syntheticVolume(pick.id, 1);
      } catch (err) {
        // The editor may have cancelled a shared generation job. Start it again.
        if (!err.cancelled) throw err;
        vol = await syntheticVolume(pick.id, 1);
      }
      const frame = planeFrame(pick.plane);
      const half = planeBoxHalfExtent([128, 128, 128], frame) || 64;
      const n = 320;
      const data = sliceVolume(vol, frame, { n, px: (2 * half) / n });
      const values = cropSlice({ data, w: n, h: n, px: (2 * half) / n }, G, pick.crop, 128);
      return { kind: 'specimen', name: pick.spec.name, what: planeWord(pick.plane), section: discImage(values), values, levels: pick.spec.levels, pick };
    }
    const s = this.o.app.source;
    if (!s || s.kind === 'template' || s.synthetic) return null;
    const r = mulberry32(seed);
    let values, levels = 3, p = null;
    if (s.kind === 'image') {
      const im = s.image;
      values = cropSlice({ data: im.data, w: im.w, h: im.h, px: 1 }, G, { zoom: Math.max(im.w, im.h) / Math.min(im.w, im.h), rotation: 0, ox: 0, oy: 0 }, Math.max(im.w, im.h));
    } else {
      p = filePlane(s.size, plane, r);
      const frame = planeFrame(p);
      const half = planeBoxHalfExtent(s.size, frame);
      if (!(half > 0)) return null;
      const n = 320, px = (2 * half) / n;
      let data;
      if (s.kind === 'volume') data = sliceVolume(s.volume, frame, { n, px });
      else {
        data = rasterizeLoops(sliceMesh(s.mesh, frame, Math.max(...s.size) * 1e-4).loops, n, px);
        levels = 2;
      }
      const ref = Math.max(...s.size);
      values = cropSlice({ data, w: n, h: n, px }, G, { zoom: ref / (2 * half * (s.kind === 'mesh' ? 0.95 : 0.7)), rotation: 0, ox: 0, oy: 0 }, ref);
    }
    return { kind: 'file', name: s.name, what: p ? planeWord(p) : 'image', section: discImage(values), values, levels, plane: p };
  }

  tick() {
    if (this.practice.tick(performance.now())) {
      clearInterval(this.timer);
      if ($('#timer-chime').checked) this.chime();
      this.compare();
      return;
    }
    this.paintTimer();
  }

  togglePause() {
    const p = this.practice;
    if (p.state === 'running') {
      p.pause(performance.now());
      $('#timer-pause').textContent = 'Resume';
      this.setState('paused');
    } else if (p.state === 'paused') {
      p.start(performance.now());
      $('#timer-pause').textContent = 'Pause';
      this.setState('running');
    }
  }

  /** Show the section and Lamina's cane side by side. */
  compare() {
    clearInterval(this.timer);
    this.practice.compare();
    const r = this.round;
    if (r && !r.cane) r.cane = caneFor(r.values, r.levels).data;
    if (r) $('#today-cane-caption').textContent = `Lamina's cane · ${WORDS[r.levels] || r.levels} clays`;
    this.setState('compare');
  }

  /** Open this round's cane in the editor. */
  edit() {
    const r = this.round;
    if (!r) return;
    this.close();
    if (r.kind === 'specimen') this.o.openSpecimen(r.pick);
    else if (r.kind === 'template') this.o.openTemplate(r.id, r.values);
    else if (r.plane) this.o.openPlane(r.plane);
  }

  repaint() {
    const r = this.round;
    if (!r || this.root.dataset.state === 'ready') return;
    paint($('#today-slice'), r.section);
    if (this.root.dataset.state === 'compare' && r.cane) paint($('#today-cane'), r.cane);
  }

  paintTimer() {
    $('#timer').textContent = this.practice.clock;
    $('#timer-progress').style.width = `${this.practice.progress * 100}%`;
    $('#timer-progress').parentElement.hidden = !this.practice.timed;
  }

  chime() {
    try {
      const ac = new AudioContext();
      for (const [f, t] of [[880, 0], [660, 0.18]]) {
        const osc = ac.createOscillator(), g = ac.createGain();
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.0001, ac.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.9);
        osc.connect(g).connect(ac.destination);
        osc.start(ac.currentTime + t);
        osc.stop(ac.currentTime + t + 1);
      }
      setTimeout(() => ac.close(), 1500);
    } catch {
      /* Sound is optional. */
    }
  }
}

/** Plain words for a plane. */
function planeWord(p) {
  const flat = Math.abs(p.tiltA) < 15 && Math.abs(p.tiltB) < 15;
  if (!flat) return 'oblique section';
  return p.axis === 'xy' ? 'cross-section' : 'lengthwise section';
}
