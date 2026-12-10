/**
 * DICOM reading for CT data: uncompressed little-endian images, either a
 * series with one slice per file or one multi-frame file. Compressed transfer
 * syntaxes (JPEG, JPEG 2000, RLE, deflate) and big-endian files are refused
 * with a message that says how to convert them. Pure; no DOM.
 */

export const TS_IMPLICIT = '1.2.840.10008.1.2';
export const TS_EXPLICIT = '1.2.840.10008.1.2.1';

/** Value representations that use a 4-byte length in explicit VR. */
const LONG_VR = new Set(['OB', 'OD', 'OF', 'OL', 'OV', 'OW', 'SQ', 'SV', 'UC', 'UN', 'UR', 'UT', 'UV']);

/** Tags read from the header, as group << 16 | element. */
const T = {
  TS: 0x00020010,
  THICKNESS: 0x00180050,
  BETWEEN: 0x00180088,
  INSTANCE: 0x00200013,
  POSITION: 0x00200032,
  ORIENTATION: 0x00200037,
  SAMPLES: 0x00280002,
  PHOTOMETRIC: 0x00280004,
  FRAMES: 0x00280008,
  ROWS: 0x00280010,
  COLS: 0x00280011,
  SPACING: 0x00280030,
  BITS: 0x00280100,
  SIGNED: 0x00280103,
  PLANAR: 0x00280006,
  INTERCEPT: 0x00281052,
  SLOPE: 0x00281053,
  PIXELS: 0x7fe00010,
};
const US = new Set([T.SAMPLES, T.ROWS, T.COLS, T.BITS, T.SIGNED, T.PLANAR]);
const ITEM = 0xfffee000, ITEM_END = 0xfffee00d, SEQ_END = 0xfffee0dd;
const UNDEFINED = 0xffffffff;

/** Error raised when the header runs past the bytes read so far. */
class NeedMore extends Error {
  constructor() { super('The DICOM header is longer than the bytes read.'); this.needMore = true; }
}

function syntaxError(ts) {
  if (ts === '1.2.840.10008.1.2.2') return 'This DICOM file is big-endian. Lamina reads little-endian DICOM.';
  if (ts === '1.2.840.10008.1.2.1.99') return 'This DICOM file is deflated. Lamina reads uncompressed DICOM.';
  if (ts.startsWith('1.2.840.10008.1.2.4') || ts === '1.2.840.10008.1.2.5') {
    return 'This DICOM file is compressed. Lamina reads uncompressed DICOM. Convert it first, for example with "gdcmconv --raw" or "dcmdjpeg", or open it in Fiji or 3D Slicer and save a TIFF stack or NRRD.';
  }
  return `Lamina cannot read DICOM transfer syntax ${ts}.`;
}

/**
 * Read a DICOM header up to the pixel data.
 * @param {ArrayBuffer} buf the start of the file, or all of it
 * @param {boolean} [complete] true when buf is the whole file
 * @returns {{ts:string, rows:number, cols:number, bits:number, signed:boolean, samples:number, planar:number,
 *   frames:number, spacing:number[]|null, thickness:number|null, between:number|null,
 *   position:number[]|null, orientation:number[]|null, instance:number|null, slope:number, intercept:number,
 *   invert:boolean, pixelOffset:number, pixelLength:number}}
 */
export function parseDicomHeader(buf, complete = true) {
  const dv = new DataView(buf);
  const n = buf.byteLength;
  const bytes = new Uint8Array(buf);
  const more = () => { if (complete) throw new Error('This file ends before its image data. It may be truncated, or not a DICOM image.'); throw new NeedMore(); };
  let pos = 0;
  const hasMagic = n >= 132 && bytes[128] === 68 && bytes[129] === 73 && bytes[130] === 67 && bytes[131] === 77; // DICM
  if (hasMagic) pos = 132;
  else if (n < 8 || !(dv.getUint16(0, true) === 0x0002 || dv.getUint16(0, true) === 0x0008)) {
    throw new Error('This is not a DICOM file.');
  }
  const str = (o, len) => {
    let s = '';
    for (let i = 0; i < len; i++) { const c = bytes[o + i]; if (c) s += String.fromCharCode(c); }
    return s.trim();
  };
  const nums = (s) => s.split('\\').map((x) => parseFloat(x)).filter((x) => Number.isFinite(x));
  const out = { ts: TS_EXPLICIT, rows: 0, cols: 0, bits: 16, signed: false, samples: 1, planar: 0, frames: 1, spacing: null, thickness: null, between: null, position: null, orientation: null, instance: null, slope: 1, intercept: 0, invert: false, pixelOffset: -1, pixelLength: 0 };
  let explicit = true;
  let meta = true;

  /** Read one element header at p. Returns [tag, vr, length, valueOffset]. */
  const head = (p, expl) => {
    if (p + 8 > n) more();
    const tag = ((dv.getUint16(p, true) << 16) | dv.getUint16(p + 2, true)) >>> 0;
    if (tag === ITEM || tag === ITEM_END || tag === SEQ_END) return [tag, '', dv.getUint32(p + 4, true), p + 8];
    if (expl) {
      const vr = String.fromCharCode(bytes[p + 4], bytes[p + 5]);
      if (LONG_VR.has(vr)) {
        if (p + 12 > n) more();
        return [tag, vr, dv.getUint32(p + 8, true), p + 12];
      }
      return [tag, vr, dv.getUint16(p + 6, true), p + 8];
    }
    return [tag, '', dv.getUint32(p + 4, true), p + 8];
  };

  /** Skip an undefined-length sequence or item starting at p; returns the offset after it. */
  const skipUndefined = (p, expl, end) => {
    for (;;) {
      const [tag, , len, v] = head(p, expl);
      if (tag === end) return v;
      if (tag === ITEM) { p = len === UNDEFINED ? skipUndefined(v, expl, ITEM_END) : v + len; continue; }
      p = len === UNDEFINED ? skipUndefined(v, expl, SEQ_END) : v + len;
      if (p > n) more();
    }
  };

  for (;;) {
    if (pos + 8 > n) more();
    const group = dv.getUint16(pos, true);
    if (meta && group !== 0x0002) {
      meta = false;
      if (out.ts !== TS_EXPLICIT && out.ts !== TS_IMPLICIT) throw new Error(syntaxError(out.ts));
      explicit = out.ts === TS_EXPLICIT;
      // A file with no meta group: guess from the bytes where a VR would be.
      if (!hasMagic && pos === 0) explicit = /^[A-Z]{2}$/.test(String.fromCharCode(bytes[4], bytes[5]));
    }
    const [tag, , len, v] = head(pos, meta || explicit);
    if (tag === T.PIXELS) {
      if (len === UNDEFINED) throw new Error(syntaxError('1.2.840.10008.1.2.4'));
      out.pixelOffset = v;
      out.pixelLength = len;
      break;
    }
    if (len === UNDEFINED) { pos = skipUndefined(v, meta || explicit, SEQ_END); continue; }
    if (v + len > n) more();
    if (tag === T.TS) out.ts = str(v, len).replace(/\0/g, '');
    else if (US.has(tag) && len >= 2) {
      const x = dv.getUint16(v, true);
      if (tag === T.SAMPLES) out.samples = x;
      else if (tag === T.ROWS) out.rows = x;
      else if (tag === T.COLS) out.cols = x;
      else if (tag === T.BITS) out.bits = x;
      else if (tag === T.SIGNED) out.signed = x === 1;
      else if (tag === T.PLANAR) out.planar = x;
    } else if (tag === T.FRAMES) out.frames = Math.max(1, parseInt(str(v, len), 10) || 1);
    else if (tag === T.SPACING) { const a = nums(str(v, len)); if (a.length >= 2 && a[0] > 0 && a[1] > 0) out.spacing = a; }
    else if (tag === T.THICKNESS) { const a = nums(str(v, len)); if (a[0] > 0) out.thickness = a[0]; }
    else if (tag === T.BETWEEN) { const a = nums(str(v, len)); if (a[0] > 0) out.between = a[0]; }
    else if (tag === T.POSITION) { const a = nums(str(v, len)); if (a.length === 3) out.position = a; }
    else if (tag === T.ORIENTATION) { const a = nums(str(v, len)); if (a.length === 6) out.orientation = a; }
    else if (tag === T.INSTANCE) { const a = nums(str(v, len)); if (a.length) out.instance = a[0]; }
    else if (tag === T.SLOPE) { const a = nums(str(v, len)); if (a.length && a[0] !== 0) out.slope = a[0]; }
    else if (tag === T.INTERCEPT) { const a = nums(str(v, len)); if (a.length) out.intercept = a[0]; }
    else if (tag === T.PHOTOMETRIC) out.invert = str(v, len) === 'MONOCHROME1';
    pos = v + len;
  }
  if (!out.rows || !out.cols) throw new Error('This DICOM file has no image size (rows and columns).');
  if (![8, 16, 32].includes(out.bits)) throw new Error(`Lamina reads 8, 16 and 32-bit DICOM images, not ${out.bits}-bit.`);
  if (out.samples !== 1 && out.samples !== 3) throw new Error(`Lamina reads grey or RGB DICOM images, not ${out.samples} samples per pixel.`);
  return out;
}

/** Bytes in one frame. */
export const frameBytes = (h) => h.rows * h.cols * h.samples * (h.bits / 8);

/**
 * Decode one frame to grey values with the rescale applied.
 * @param {ArrayBuffer} buf the frame's bytes
 * @param {ReturnType<typeof parseDicomHeader>} h
 * @returns {Float32Array} rows * cols values, top row first
 */
export function decodeFrame(buf, h) {
  const N = h.rows * h.cols;
  const need = frameBytes(h);
  if (buf.byteLength < need) throw new Error('The image data is shorter than the image size says. The file may be truncated.');
  const dv = new DataView(buf);
  const out = new Float32Array(N);
  const read = h.bits === 8 ? (i) => (h.signed ? dv.getInt8(i) : dv.getUint8(i))
    : h.bits === 16 ? (i) => (h.signed ? dv.getInt16(i * 2, true) : dv.getUint16(i * 2, true))
      : (i) => (h.signed ? dv.getInt32(i * 4, true) : dv.getUint32(i * 4, true));
  if (h.samples === 1) {
    for (let i = 0; i < N; i++) out[i] = read(i);
  } else {
    // RGB: the mean of the three samples, interleaved or in planes.
    for (let i = 0; i < N; i++) {
      out[i] = h.planar ? (read(i) + read(i + N) + read(i + 2 * N)) / 3 : (read(i * 3) + read(i * 3 + 1) + read(i * 3 + 2)) / 3;
    }
  }
  const s = h.invert ? -h.slope : h.slope;
  if (s !== 1 || h.intercept !== 0) for (let i = 0; i < N; i++) out[i] = out[i] * s + h.intercept;
  return out;
}

/**
 * Order a series of slices and find the slice spacing.
 * Slices are sorted by position along the slice normal when every slice has
 * a position, otherwise by instance number, otherwise kept in file order.
 * @param {{h:ReturnType<typeof parseDicomHeader>, name:string}[]} items
 * @returns {{order:number[], spacing:number[]|null}} spacing [x, y, z] in mm
 */
export function sortSeries(items) {
  const h0 = items[0].h;
  let key = null;
  if (items.every((it) => it.h.position)) {
    const o = h0.orientation || [1, 0, 0, 0, 1, 0];
    const nrm = [o[1] * o[5] - o[2] * o[4], o[2] * o[3] - o[0] * o[5], o[0] * o[4] - o[1] * o[3]];
    key = items.map((it) => it.h.position[0] * nrm[0] + it.h.position[1] * nrm[1] + it.h.position[2] * nrm[2]);
  } else if (items.every((it) => it.h.instance != null)) {
    key = items.map((it) => it.h.instance);
  }
  const order = items.map((_, i) => i);
  if (key) order.sort((a, b) => key[a] - key[b] || a - b);
  let dz = null;
  if (key && items.every((it) => it.h.position) && items.length > 1) {
    const gaps = [];
    for (let i = 1; i < order.length; i++) gaps.push(Math.abs(key[order[i]] - key[order[i - 1]]));
    gaps.sort((a, b) => a - b);
    const m = gaps[gaps.length >> 1];
    if (m > 0) dz = m;
  }
  dz = dz || h0.between || h0.thickness || null;
  // PixelSpacing is row spacing (y) then column spacing (x).
  const spacing = h0.spacing ? [h0.spacing[1], h0.spacing[0], dz || h0.spacing[1]] : null;
  return { order, spacing };
}
