// Funnel / ROI calculator where EVERY input carries an epistemic tag:
//   VERIFIED   - from a cited source (give url)
//   CLAIM      - a vendor/third party said so (give url); shown but stress-tested
//   ASSUMPTION - ours, editable
// Outputs are deterministic and come with a sensitivity table (zero / half / full lift).

export const TAGS = ['VERIFIED', 'CLAIM', 'ASSUMPTION'];

export function input(value, tag, source = '') {
  if (!TAGS.includes(tag)) throw new Error('tag must be one of ' + TAGS.join(','));
  return { value, tag, source };
}

// i: { monthlyStarts, completionRate, valuePerCompletion, costPerStartRecovered?, liftRelative, monthlyCost }
export function recoveryModel(i, { liftScale = 1, months = 12, discountRate = 0.1 } = {}) {
  const v = (k) => (typeof i[k] === 'object' ? i[k].value : i[k]);
  const starts = v('monthlyStarts');
  const base = v('completionRate');
  const lift = v('liftRelative') * liftScale;       // relative, e.g. 0.15 = +15%
  const newRate = Math.min(1, base * (1 + lift));
  const extra = starts * (newRate - base);           // extra completions per month
  const gain = extra * v('valuePerCompletion');
  const net = gain - v('monthlyCost');
  let npv = 0;
  for (let m = 1; m <= months; m++) npv += net / Math.pow(1 + discountRate / 12, m);
  const payback = net > 0 ? v('monthlyCost') / gain : Infinity; // fraction of a month of gain that pays the cost
  return {
    extraCompletionsPerMonth: +extra.toFixed(1),
    monthlyGain: Math.round(gain),
    monthlyNet: Math.round(net),
    npv: Math.round(npv),
    breakEvenLift: breakEvenLift(i),
    paybackMonths: net > 0 ? +(1 / Math.max(gain / v('monthlyCost'), 1e-9)).toFixed(2) : null,
    positive: net > 0,
    _payback: payback,
  };
}

export function breakEvenLift(i) {
  const v = (k) => (typeof i[k] === 'object' ? i[k].value : i[k]);
  const denom = v('monthlyStarts') * v('completionRate') * v('valuePerCompletion');
  return denom > 0 ? +(v('monthlyCost') / denom).toFixed(4) : null;
}

export function sensitivity(i, scales = [0, 0.25, 0.5, 1]) {
  return scales.map((s) => ({ liftScale: s, ...recoveryModel(i, { liftScale: s }) }));
}

// Render a provenance table so the demo can show where every number came from.
export function provenance(i) {
  return Object.entries(i).map(([k, x]) => ({ input: k, value: typeof x === 'object' ? x.value : x, tag: typeof x === 'object' ? x.tag : 'ASSUMPTION', source: typeof x === 'object' ? x.source : '' }));
}
