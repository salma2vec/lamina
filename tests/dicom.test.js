import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDicomHeader, decodeFrame, frameBytes, sortSeries, TS_IMPLICIT, TS_EXPLICIT } from '../src/io/dicom.js';
import { classifyFiles } from '../src/io/detect.js';

/**
 * Write a small DICOM file.
 * @param {Object} o
 * @param {string} [o.ts] transfer syntax
 * @param {Array<[number, number, string, string|number|Uint8Array]>} o.els [group, element, VR, value]
 * @param {Uint8Array} o.pixels
 * @param {boolean} [o.seq] add an undefined-length sequence before the image tags
 * @param {boolean} [o.preamble] write the 128-byte preamble and DICM
 */
function dicom({ ts = TS_EXPLICIT, els = [], pixels, seq = false, preamble = true }) {
  const parts = [];
  const u16 = (v) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return b; };
  const u32 = (v) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); return b; };
  const text = (s) => { let t = String(s); if (t.length % 2) t += ' '; return Uint8Array.from(t, (c) => c.charCodeAt(0)); };
  const LONG = new Set(['OB', 'OW', 'SQ', 'UN', 'UT']);
  const el = (g, e, vr, value, explicit) => {
    const v = value instanceof Uint8Array ? value : vr === 'US' ? u16(value) : text(value);
    const out = [u16(g), u16(e)];
    if (explicit) {
      out.push(Uint8Array.from(vr, (c) => c.charCodeAt(0)));
      if (LONG.has(vr)) out.push(u16(0), u32(v.length)); else out.push(u16(v.length));
    } else out.push(u32(v.length));
    out.push(v);
    return out;
  };
  if (preamble) parts.push(new Uint8Array(128), text('DICM'));
  // Meta group: always explicit VR.
  const tsText = ts.length % 2 ? ts + '\0' : ts;
  parts.push(...el(0x0002, 0x0010, 'UI', tsText, true));
  const ex = ts !== TS_IMPLICIT;
  if (seq) {
    // An undefined-length sequence holding one undefined-length item with a nested element.
    parts.push(u16(0x0008), u16(0x1140));
    if (ex) parts.push(text('SQ'), u16(0), u32(0xffffffff)); else parts.push(u32(0xffffffff));
    parts.push(u16(0xfffe), u16(0xe000), u32(0xffffffff));
    parts.push(...el(0x0008, 0x1155, 'UI', '1.2.3', ex));
    parts.push(u16(0xfffe), u16(0xe00d), u32(0));
    parts.push(u16(0xfffe), u16(0xe0dd), u32(0));
  }
  for (const [g, e, vr, v] of els) parts.push(...el(g, e, vr, v, ex));
  parts.push(...el(0x7fe0, 0x0010, 'OW', pixels, ex));
  const n = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out.buffer;
}

const img = (rows, cols, f, extra = []) => [[0x0028, 0x0010, 'US', rows], [0x0028, 0x0011, 'US', cols], [0x0028, 0x0100, 'US', 16], [0x0028, 0x0103, 'US', 0], [0x0028, 0x0002, 'US', 1], ...extra];
const px16 = (vals) => { const a = new Uint16Array(vals); return new Uint8Array(a.buffer); };

test('reads an explicit VR little-endian slice', () => {
  const buf = dicom({ els: img(2, 3, 0, [[0x0028, 0x0030, 'DS', '0.5\\0.25'], [0x0020, 0x0032, 'DS', '0\\0\\4.5'], [0x0018, 0x0050, 'DS', '0.5']]), pixels: px16([1, 2, 3, 4, 5, 6]) });
  const h = parseDicomHeader(buf);
  assert.equal(h.rows, 2);
  assert.equal(h.cols, 3);
  assert.deepEqual(h.spacing, [0.5, 0.25]);
  assert.deepEqual(h.position, [0, 0, 4.5]);
  assert.equal(h.thickness, 0.5);
  assert.equal(frameBytes(h), 12);
  assert.deepEqual([...decodeFrame(buf.slice(h.pixelOffset), h)], [1, 2, 3, 4, 5, 6]);
});

test('reads implicit VR, skips undefined-length sequences', () => {
  for (const ts of [TS_IMPLICIT, TS_EXPLICIT]) {
    const buf = dicom({ ts, seq: true, els: img(1, 2, 0), pixels: px16([7, 9]) });
    const h = parseDicomHeader(buf);
    assert.equal(h.ts, ts);
    assert.deepEqual([...decodeFrame(buf.slice(h.pixelOffset), h)], [7, 9]);
  }
});

test('applies rescale, sign and MONOCHROME1', () => {
  const signed = new Int16Array([-100, 200]);
  const buf = dicom({ els: [[0x0028, 0x0010, 'US', 1], [0x0028, 0x0011, 'US', 2], [0x0028, 0x0100, 'US', 16], [0x0028, 0x0103, 'US', 1], [0x0028, 0x1053, 'DS', '2'], [0x0028, 0x1052, 'DS', '-1000']], pixels: new Uint8Array(signed.buffer) });
  const h = parseDicomHeader(buf);
  assert.deepEqual([...decodeFrame(buf.slice(h.pixelOffset), h)], [-1200, -600]);
  const inv = dicom({ els: img(1, 2, 0, [[0x0028, 0x0004, 'CS', 'MONOCHROME1']]), pixels: px16([10, 20]) });
  const hi = parseDicomHeader(inv);
  const v = decodeFrame(inv.slice(hi.pixelOffset), hi);
  assert.ok(v[0] > v[1], 'MONOCHROME1 is inverted');
});

test('reads frame count from a multi-frame file', () => {
  const buf = dicom({ els: img(2, 2, 0, [[0x0028, 0x0008, 'IS', '3']]), pixels: px16([0, 1, 2, 3, 10, 11, 12, 13, 20, 21, 22, 23]) });
  const h = parseDicomHeader(buf);
  assert.equal(h.frames, 3);
  const f2 = decodeFrame(buf.slice(h.pixelOffset + 2 * frameBytes(h)), h);
  assert.deepEqual([...f2], [20, 21, 22, 23]);
});

test('refuses compressed and big-endian files with a way out', () => {
  const jpeg = dicom({ ts: '1.2.840.10008.1.2.4.50', els: img(1, 1, 0), pixels: px16([1]) });
  assert.throws(() => parseDicomHeader(jpeg), /compressed.*gdcmconv/);
  const big = dicom({ ts: '1.2.840.10008.1.2.2', els: img(1, 1, 0), pixels: px16([1]) });
  assert.throws(() => parseDicomHeader(big), /big-endian/);
  assert.throws(() => parseDicomHeader(new Uint8Array(300).buffer), /not a DICOM file/);
});

test('asks for more bytes when the header is cut short', () => {
  const buf = dicom({ els: img(2, 2, 0), pixels: px16([1, 2, 3, 4]) });
  assert.throws(() => parseDicomHeader(buf.slice(0, 150), false), (e) => e.needMore === true);
  assert.throws(() => parseDicomHeader(buf.slice(0, 150), true), /ends before its image data/);
});

test('sorts a series along the slice normal and finds the spacing', () => {
  const at = (z, inst) => ({ h: parseDicomHeader(dicom({ els: img(1, 1, 0, [[0x0028, 0x0030, 'DS', '0.0067\\0.0067'], [0x0020, 0x0032, 'DS', `0\\0\\${z}`], [0x0020, 0x0013, 'IS', String(inst)]]), pixels: px16([0]) })), name: `s${inst}` });
  const items = [at(0.0134, 3), at(0, 1), at(0.0067, 2)];
  const { order, spacing } = sortSeries(items);
  assert.deepEqual(order, [1, 2, 0]);
  assert.ok(Math.abs(spacing[2] - 0.0067) < 1e-9);
  assert.equal(spacing[0], 0.0067);
});

test('DICOM files are recognised by extension, or by having none', () => {
  assert.equal(classifyFiles([{ name: 'scan.dcm' }]).kind, 'dicom');
  const c = classifyFiles([{ name: 'IM10' }, { name: 'IM2' }, { name: 'IM1' }]);
  assert.equal(c.kind, 'dicom');
  assert.deepEqual(c.files.map((f) => f.name), ['IM1', 'IM2', 'IM10']);
  assert.equal(classifyFiles([{ name: 'a.dcm' }, { name: 'b.DCM' }]).kind, 'dicom');
  assert.throws(() => classifyFiles([{ name: 'a.dcm' }, { name: 'b.png' }]), /DICOM series/);
});
