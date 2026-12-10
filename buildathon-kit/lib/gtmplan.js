// Deterministic GTM projection: channels -> users -> paying customers -> MRR, plus extra revenue streams, CAC and LTV.
// Every rate is a {low, base, high} triple with a tag (CLAIM = from a cited benchmark, ASSUMPTION = ours). The LLM never touches these numbers.

const SRC = {
  email: 'https://www.myntmore.com/resources/blogs/b2b-outbound-benchmark-report-2026',
  both: 'https://warmysender.com/blog/posts/email-vs-linkedin-response-rates-2026-benchmarks',
  gong: 'https://levelupleads.io/blog/b2b-outbound-benchmarks/',
  freemium: 'https://www.orbix.studio/blogs/b2b-saas-conversion-rate-benchmarks',
  freemium2: 'https://codingcapybaras.com/blog/free-trial-vs-freemium-vs-paid',
  sales: 'https://www.flint.com/articles/b2b-saas-free-trial-conversion-rate-statistics',
};

// Directional vendor benchmarks (2026). Replace with the founder's own data the moment you have it.
export const BENCH = {
  emailMeetingPerTouch: { low: 0.003, base: 0.01, high: 0.025, tag: 'CLAIM', source: `${SRC.both} ; ${SRC.gong}` },     // Gong ~344 emails/meeting (0.3%); ~2.9% avg meeting rate claimed
  linkedinMeetingPerRequest: { low: 0.003, base: 0.01, high: 0.021, tag: 'CLAIM', source: SRC.both },                   // ~2.1% meeting per request claimed; Belkins 1.3% of connected x 18.7% accept ~ 0.25%
  meetingToPaid: { low: 0.1, base: 0.2, high: 0.3, tag: 'CLAIM', source: SRC.sales },                                   // sales-assisted 15-25% trial-to-paid
  visitorToSignup: { low: 0.02, base: 0.05, high: 0.133, tag: 'ASSUMPTION', source: `high end ${SRC.freemium2}` },
  signupToPaid: { low: 0.026, base: 0.045, high: 0.08, tag: 'CLAIM', source: `${SRC.freemium} ; ${SRC.freemium2}` },   // freemium 2.6% / median 4.5% / top quartile 8%+
  referralToPaid: { low: 0.03, base: 0.06, high: 0.12, tag: 'ASSUMPTION', source: 'ours - referral/affiliate leads are warmer than cold' },
};

const SC = ['low', 'base', 'high'];
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(+x) ? +x : lo));

// channels: [{ id, name, reach (per month), stages: [{ name, rate:{low,base,high}, tag, source }] }]  - last stage ends in a PAYING customer
// streams: [{ name, monthlyPrice, attach:{low,base,high}, rationale }]   attach = share of paying customers who also buy it
export function projectPlan({ channels, arpa, churn = 0.05, streams = [], monthlyCost = 0, months = 12 }) {
  const out = {};
  for (const s of SC) {
    const per = channels.map((c) => {
      let n = c.reach; const users = [];
      c.stages.forEach((st, i) => { n *= st.rate[s]; if (i === c.stages.length - 2) users.push(n); });
      return { id: c.id, name: c.name, users: +(users[0] ?? c.reach).toFixed(1), newCustomers: +n.toFixed(2) };
    });
    const newPerMonth = per.reduce((a, c) => a + c.newCustomers, 0);
    let cust = 0; for (let m = 0; m < months; m++) cust = cust * (1 - churn) + newPerMonth;
    const coreMrr = cust * arpa;
    const st = streams.map((x) => ({ name: x.name, mrr: Math.round(cust * x.attach[s] * x.monthlyPrice) }));
    const streamMrr = st.reduce((a, x) => a + x.mrr, 0);
    const totalMrr = Math.round(coreMrr + streamMrr);
    const arpaBlended = cust > 0 ? totalMrr / cust : arpa;
    const cac = newPerMonth > 0 ? monthlyCost / newPerMonth : null;
    const ltv = churn > 0 ? arpaBlended / churn : null;
    out[s] = {
      channels: per, streams: st, newCustomersPerMonth: +newPerMonth.toFixed(2), customersAtEnd: +cust.toFixed(1),
      users: +per.reduce((a, c) => a + c.users, 0).toFixed(1), coreMrr: Math.round(coreMrr), streamMrr, totalMrr, arr: totalMrr * 12,
      cac: cac && Math.round(cac), ltv: ltv && Math.round(ltv), ltvToCac: cac && ltv ? +(ltv / cac).toFixed(2) : null,
      paybackMonths: cac ? +(cac / arpaBlended).toFixed(1) : null,
    };
  }
  return out;
}

// Make LLM-proposed streams safe: bounded, ordered, tagged ASSUMPTION.
export function cleanStreams(raw = [], arpa = 1e7) {
  return raw.slice(0, 4).map((x) => {
    const a = [clamp(x.attach_low, 0, 0.35), clamp(x.attach_base, 0, 0.35), clamp(x.attach_high, 0, 0.35)].sort((p, q) => p - q);
    return { name: String(x.name || 'stream').slice(0, 60), who_pays: String(x.who_pays || '').slice(0, 80), monthlyPrice: clamp(x.monthly_price, 0, 5 * arpa), attach: { low: a[0], base: a[1], high: a[2] }, rationale: String(x.rationale || '').slice(0, 200) };
  }).filter((x) => x.monthlyPrice > 0);
}

// ---------- what-if, inflection, guesstimate, rubric, pilot (all deterministic) ----------

// Apply multipliers/overrides to a plan: conv scales the LAST stage of every channel, reach scales volumes, attach scales stream attach, cost scales GTM cost.
export function withVars(p, v = {}) {
  const { conv = 1, reach = 1, attach = 1, cost = 1, churn = p.churn, arpa = p.arpa } = v;
  const sc = (r, k) => ({ low: r.low * k, base: r.base * k, high: r.high * k });
  return {
    ...p, churn, arpa, monthlyCost: p.monthlyCost * cost,
    channels: p.channels.map((c) => ({ ...c, reach: c.reach * reach, stages: c.stages.map((st, i) => (i === c.stages.length - 1 ? { ...st, rate: sc(st.rate, conv) } : st)) })),
    streams: p.streams.map((x) => ({ ...x, attach: sc(x.attach, attach) })),
  };
}

// 2-variable grid of any metric of the base scenario. xs/ys are values for xKey/yKey in withVars.
export function grid(p, xKey, xs, yKey, ys, pick = (r) => r.totalMrr) {
  return ys.map((y) => xs.map((x) => pick(projectPlan(withVars(p, { [xKey]: x, [yKey]: y })).base)));
}

// One-at-a-time sensitivity of 12-month MRR: each driver +-pct. Sorted by swing.
export function tornado(p, pct = 0.3) {
  const base = projectPlan(p).base.totalMrr;
  const drivers = [
    ['Conversion rates', (k) => ({ conv: k })], ['Reach / volume', (k) => ({ reach: k })], ['Extra-stream attach', (k) => ({ attach: k })],
    ['Monthly churn', (k) => ({ churn: p.churn * k })], ['Core price', (k) => ({ arpa: p.arpa * k })],
  ];
  return drivers.map(([label, f]) => {
    const d = projectPlan(withVars(p, f(1 - pct))).base.totalMrr - base, u = projectPlan(withVars(p, f(1 + pct))).base.totalMrr - base;
    return { label, down: Math.round(d), up: Math.round(u), swing: Math.abs(u - d) };
  }).sort((a, b) => b.swing - a.swing);
}

// Where the model flips. Closed forms where possible (blended price is independent of customer count).
export function inflection(p, targetLtvCac = 3) {
  const blended = p.arpa + p.streams.reduce((a, x) => a + x.attach.base * x.monthlyPrice, 0);
  const B = projectPlan(p).base;
  const n = B.newCustomersPerMonth, ltv = p.churn > 0 ? blended / p.churn : Infinity;
  let mrrCoversCost = null, cashPositive = null, cust = 0, cum = 0;
  for (let m = 1; m <= 60; m++) {
    cust = cust * (1 - p.churn) + n; const mrr = cust * blended; cum += mrr - p.monthlyCost;
    if (mrrCoversCost == null && mrr >= p.monthlyCost) mrrCoversCost = m;
    if (cashPositive == null && cum >= 0) cashPositive = m;
  }
  return {
    blendedMrrPerCustomer: Math.round(blended),
    customersToCoverCost: Math.ceil(p.monthlyCost / blended),
    monthMrrCoversCost: mrrCoversCost, monthCumulativeCashPositive: cashPositive,
    minNewCustomersPerMonthForTarget: p.monthlyCost > 0 ? +((targetLtvCac * p.monthlyCost) / ltv).toFixed(2) : 0,
    convMultiplierForTarget: n > 0 && p.monthlyCost > 0 ? +((targetLtvCac * p.monthlyCost) / (ltv * n)).toFixed(2) : null,
    maxChurnForTarget: p.monthlyCost > 0 && n > 0 ? +((blended * n) / (targetLtvCac * p.monthlyCost)).toFixed(3) : null,
    targetLtvCac,
  };
}

// Fermi (bottom-up) guesstimate to sit beside research-based benchmarks. Shares are ASSUMPTIONS.
export function fermi({ universe, reachablePct = 0.3, painPct = 0.2, winPct = 0.05, blended = 0 }) {
  const reachable = universe * reachablePct, inPain = reachable * painPct, wins = inPain * winPct;
  return { universe, reachable: Math.round(reachable), inPain: Math.round(inPain), wins: +wins.toFixed(1), mrr: Math.round(wins * blended), steps: [`${universe} target accounts`, `x ${reachablePct} we can reach with data/channels`, `x ${painPct} feel the pain this quarter`, `x ${winPct} we win`] };
}

// Weighted rubric. ratings are 1-5 per criterion (LLM judgments are ASSUMPTIONS); the weighting and ranking are code.
export const RUBRIC = [
  { key: 'impact', label: 'Revenue impact', weight: 0.3 }, { key: 'reachability', label: 'Reachability (data + channel today)', weight: 0.25 },
  { key: 'evidence', label: 'Evidence available now', weight: 0.25 }, { key: 'urgency', label: 'Urgency / timing', weight: 0.2 },
];
export function scoreRubric(items, rubric = RUBRIC) {
  return items.map((it) => ({ ...it, total: +rubric.reduce((a, c) => a + c.weight * clamp(it[c.key], 1, 5), 0).toFixed(2) })).sort((a, b) => b.total - a.total);
}
export function quadrant(x, y, cut = 3) { return y >= cut ? (x >= cut ? 'Start here' : 'Big bet') : (x >= cut ? 'Quick win' : 'Skip'); }

// Pilot: 4 weeks on the best two channels; thresholds come from the model, not feelings.
export function pilotPlan(p, weeks = 4) {
  const res = projectPlan(p), inf = inflection(p);
  const top = res.base.channels.map((c, i) => ({ c, ch: p.channels[i] })).filter((x) => x.ch.reach > 0).sort((a, b) => b.c.newCustomers - a.c.newCustomers).slice(0, 2);
  const f = weeks / 4;
  return {
    weeks, scaleIf: inf.minNewCustomersPerMonthForTarget, budget: Math.round(p.monthlyCost * f),
    channels: top.map(({ ch }) => {
      const first = ch.stages[0], paid = ch.stages[ch.stages.length - 1], vol = Math.round(ch.reach * f);
      const lead = (k) => +(vol * first.rate[k]).toFixed(1);
      const pay = (k) => +(ch.stages.reduce((a, s) => a * s.rate[k], vol)).toFixed(2);
      return { channel: ch.name, volume: vol, firstStage: first.name, kill: lead('low'), expect: lead('base'), stretch: lead('high'), payingBase: pay('base'), payingLow: pay('low'), paidStage: paid.name };
    }),
  };
}

// ---------- v2 additions: timeline, mix, robustness, risks, assumptions, fermi range (all deterministic) ----------

// Month-by-month base case: customers, MRR, cumulative cash (revenue minus GTM cost).
export function timeline(p, months = 12) {
  const blended = p.arpa + p.streams.reduce((a, x) => a + x.attach.base * x.monthlyPrice, 0);
  const n = projectPlan(p).base.newCustomersPerMonth;
  let cust = 0, cum = 0;
  return Array.from({ length: months }, (_, i) => { cust = cust * (1 - p.churn) + n; const mrr = cust * blended; cum += mrr - p.monthlyCost; return { month: i + 1, customers: +cust.toFixed(1), mrr: Math.round(mrr), cumCash: Math.round(cum) }; });
}

// Share of base-case new customers by channel + concentration warning (one channel carrying > 60% is a risk).
export function channelMix(plan) {
  const tot = plan.base.newCustomersPerMonth || 1;
  const rows = plan.base.channels.map((c) => ({ name: c.name, users: c.users, newCustomers: c.newCustomers, share: +(c.newCustomers / tot).toFixed(2) })).sort((a, b) => b.share - a.share);
  return { rows, concentrated: rows[0] && rows[0].share > 0.6 ? rows[0].name : null };
}

// Does the rubric winner survive different weightings? Returns winner per scheme and how many agree with the default.
export function rubricRobust(items) {
  const W = { 'as set': [0.3, 0.25, 0.25, 0.2], 'equal': [0.25, 0.25, 0.25, 0.25], 'impact-heavy': [0.5, 0.2, 0.15, 0.15], 'reach-heavy': [0.2, 0.5, 0.15, 0.15], 'evidence-heavy': [0.15, 0.2, 0.5, 0.15] };
  const keys = RUBRIC.map((c) => c.key);
  const res = Object.entries(W).map(([scheme, w]) => ({ scheme, winner: scoreRubric(items, RUBRIC.map((c, i) => ({ ...c, weight: w[i] })))[0]?.name }));
  return { res, agree: res.filter((r) => r.winner === res[0].winner).length, of: res.length, keys };
}

// Risk register: likelihood x impact (1-5, LLM judgments), ranked in code.
export function scoreRisks(items) {
  return items.map((r) => ({ ...r, score: clamp(r.likelihood, 1, 5) * clamp(r.impact, 1, 5) })).sort((a, b) => b.score - a.score);
}

// Everything in the plan that is NOT verified, with the cheapest way to test it.
export function assumptionRegister({ channels, streams, signalLift }) {
  const rows = [];
  channels.forEach((c) => c.stages.forEach((s) => rows.push([`${c.name}: ${s.name} rate`, s.tag, 'vendor benchmark, not ours', `measure in the pilot (${c.id})`])));
  streams.forEach((s) => rows.push([`${s.name}: attach rate`, 'ASSUMPTION', 'proposed by the model', 'ask 5 customers: would you pay this, how much?']));
  rows.push([`Signal-led lift x${signalLift}`, 'ASSUMPTION', 'our guess', 'A/B a signal-led list against a generic list']);
  rows.push(['Churn and core price', 'ASSUMPTION', 'founder input', 'check the first 3 paying customers']);
  return rows;
}

// Fermi with a low/base/high band (each share +-40%), so the guesstimate is a range, not a point.
export function fermiRange({ universe, reachablePct = 0.3, painPct = 0.2, winPct = 0.05, blended = 0 }) {
  const f = (k) => fermi({ universe, reachablePct: Math.min(1, reachablePct * k), painPct: Math.min(1, painPct * k), winPct: Math.min(1, winPct * k), blended });
  return { low: f(0.6), base: f(1), high: f(1.4) };
}

// One-off boost from stunts: extra customers land in month 1, then churn like everyone else. Returns what changes (base case).
export function withBoost(p, boost, extraCost = 0, months = 12) {
  const blended = p.arpa + p.streams.reduce((a, x) => a + x.attach.base * x.monthlyPrice, 0);
  const n = projectPlan(p).base.newCustomersPerMonth;
  const run = (b) => { let c = b, cover = null, cum = -(b ? extraCost : 0); for (let m = 1; m <= 60; m++) { if (m > 1) c = c * (1 - p.churn) + n; else c += n; const mrr = c * blended; cum += mrr - p.monthlyCost; if (cover == null && mrr >= p.monthlyCost) cover = m; if (m === months) var at = { customers: +c.toFixed(1), mrr: Math.round(mrr), cum: Math.round(cum) }; } return { cover, ...at }; };
  return { without: run(0), with: run(boost) };
}
