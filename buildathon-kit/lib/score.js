// Deterministic, explainable scoring. Scoring lives in CODE, not in the LLM.
// score = sum over signals of weight * recencyDecay * sourceConfidence, with a cap per signal family.

export const DEFAULT_WEIGHTS = { strong: 3, medium: 2, weak: 1 };

export function recencyDecay(ageDays, halfLifeDays = 45) {
  if (ageDays == null || Number.isNaN(ageDays)) return 0.5; // unknown date: half credit
  if (ageDays < 0) return 1;
  return Math.pow(0.5, ageDays / halfLifeDays);
}

export function ageInDays(dateIso, now = new Date()) {
  if (!dateIso) return null;
  const t = new Date(dateIso).getTime();
  if (Number.isNaN(t)) return null;
  return (now.getTime() - t) / 86400000;
}

// signals: [{ family, strength: 'strong'|'medium'|'weak', date, confidence (0-1), claim, url }]
export function scoreSignals(signals, { now = new Date(), familyCap = 4, halfLifeDays = 45, weights = DEFAULT_WEIGHTS, maxAgeDays = 365 } = {}) {
  const byFamily = {};
  const breakdown = [];
  for (const s of signals) {
    const age = ageInDays(s.date, now);
    if (age != null && age > maxAgeDays) continue; // stale evidence is dropped, not down-weighted
    if (!s.url && !s.quote) continue;               // no evidence, no points
    const w = weights[s.strength] ?? 1;
    const pts = w * recencyDecay(age, halfLifeDays) * (s.confidence ?? 0.7);
    const fam = s.family || 'other';
    byFamily[fam] = (byFamily[fam] || 0) + pts;
    breakdown.push({ family: fam, strength: s.strength, ageDays: age == null ? null : Math.round(age), points: +pts.toFixed(2), claim: s.claim, url: s.url });
  }
  let total = 0;
  const families = {};
  for (const [fam, pts] of Object.entries(byFamily)) {
    const capped = Math.min(pts, familyCap);
    families[fam] = +capped.toFixed(2);
    total += capped;
  }
  const familiesHit = Object.keys(families).length;
  // Stacking bonus: independent families agreeing beats one loud family.
  const bonus = familiesHit >= 2 ? 0.5 * (familiesHit - 1) : 0;
  const score = +(total + bonus).toFixed(2);
  breakdown.sort((a, b) => b.points - a.points);
  return { score, families, bonus, top: breakdown.slice(0, 2), breakdown };
}

export function rank(rows, scoreKey = 'score') {
  return [...rows].sort((a, b) => (b[scoreKey] ?? 0) - (a[scoreKey] ?? 0)).map((r, i) => ({ ...r, rank: i + 1 }));
}

// Backtest helper: how many known-positive ids appear in the top-N of a ranked list?
export function recallAtN(rankedIds, positiveIds, n) {
  const top = new Set(rankedIds.slice(0, n));
  const hits = positiveIds.filter((id) => top.has(id));
  return { hits, recall: positiveIds.length ? hits.length / positiveIds.length : 0, n, positives: positiveIds.length };
}

export function precisionAtN(labels, n) {
  // labels: array of booleans in ranked order (true = hand-verified correct)
  const top = labels.slice(0, n);
  const ok = top.filter(Boolean).length;
  return { correct: ok, n: top.length, precision: top.length ? ok / top.length : 0 };
}
