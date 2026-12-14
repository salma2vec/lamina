/** Measurements from the same gauge marks, in mm. Missing is null, never zero. */
function length(value, name) {
  if (value == null || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > 1e6) {
    throw new RangeError(`${name} must be a positive length in mm, or left blank.`);
  }
  return value;
}

/** Signed change: a negative shrinkage records expansion rather than hiding it. */
export function shrinkage({wetMM = null, dryMM = null, firedMM = null} = {}) {
  const wet = length(wetMM, 'Wet length');
  const dry = length(dryMM, 'Dry length');
  const fired = length(firedMM, 'Fired length');
  const percent = (before, after) => before == null || after == null ? null : 100 * (1 - after / before);
  const drying = percent(wet, dry);
  const firing = percent(dry, fired);
  const total = percent(wet, fired);
  return {
    drying, firing, total,
    retention: wet == null || fired == null ? null : fired / wet,
    sequentialTotal: drying == null || firing == null ? null : 100 * (1 - (1 - drying / 100) * (1 - firing / 100)),
    state: [wet, dry, fired].every(v => v == null) ? 'unknown'
      : [wet, dry, fired].every(v => v != null) ? 'measured' : 'partial',
    expansion: [drying, firing, total].some(v => v != null && v < 0),
  };
}

/** A size extrapolation from one bar, not a fit or compatibility certificate. */
export function compareBars(a, b, wetSpanMM = 100) {
  const span = length(wetSpanMM, 'Comparison span');
  if (span == null) throw new RangeError('Enter a comparison span.');
  const x = shrinkage(a), y = shrinkage(b);
  return {
    dryingDifference: x.drying == null || y.drying == null ? null : x.drying - y.drying,
    firingDifference: x.firing == null || y.firing == null ? null : x.firing - y.firing,
    totalDifference: x.total == null || y.total == null ? null : x.total - y.total,
    firedSizeA: x.retention == null ? null : span * x.retention,
    firedSizeB: y.retention == null ? null : span * y.retention,
    firedDifference: x.retention == null || y.retention == null ? null : span * (x.retention - y.retention),
    wetSpanMM: span,
  };
}

/** Measured diametric clearance of two separately fired round components. */
export function coldFit(openingMM, insertMM) {
  const opening = length(openingMM, 'Fired opening');
  const insert = length(insertMM, 'Fired insert');
  if (opening == null || insert == null) return {state: 'unknown', diametricMM: null, perSideMM: null};
  return {state: 'measured', diametricMM: opening - insert, perSideMM: (opening - insert) / 2};
}

/** Plan a wet insert from a measured opening and the insert body's own bar. */
export function planInsert(openingMM, perSideMM, bar) {
  const opening = length(openingMM, 'Fired opening');
  if (perSideMM == null || perSideMM === '' || opening == null) return null;
  if (typeof perSideMM !== 'number' || !Number.isFinite(perSideMM) || perSideMM < 0) {
    throw new RangeError('Planned clearance per side must be zero or positive.');
  }
  const target = opening - 2 * perSideMM;
  if (target <= 0) throw new RangeError('The planned clearance leaves no insert diameter.');
  const retention = shrinkage(bar).retention;
  if (retention == null) return null;
  return {state: 'planned', firedDiameterMM: target, wetDiameterMM: target / retention};
}
