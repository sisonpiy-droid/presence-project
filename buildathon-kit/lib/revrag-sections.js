// Dashboard sections for RevRag market intelligence and per-account strategy. Pure functions over lib/revrag-intel.js.
import { EVIDENCE, UNKNOWN, ICPS, CRITERIA, NAMING, PRODUCT, ranked, scoreIcp, evById, icpById } from './revrag-intel.js';
const ev = (id) => { const e = evById(id) || UNKNOWN.find((u) => u.id === id); return e ? `${id}${e.status ? ' [' + e.status + ']' : ' [UNKNOWN]'} ${e.claim}` : id; };
const evs = (ids) => (ids || []).map(ev).join('; ') || 'none';
const RL = { champion: 'Champion', economic: 'Economic Buyer', technical: 'Technical Evaluator', risk: 'Risk / Compliance' };
const TYPE = { direct: 'DIRECT: the problem is stated or observed', enabler: 'ENABLER: an event; the customer problem is inferred', blocker: 'BLOCKER: prepare for it, not a buying reason' };

export function marketSections(only, accounts = []) {
  const list = ICPS.filter((i) => !only || i.id === only), top = ranked()[0].icp;
  const out = [];
  out.push({ title: 'Market intelligence: where RevRag should focus', kind: 'bullets', items: [
    `Focus: ${top.name} (attractiveness ${ranked()[0].total}/100, a segment ranking, not a closing probability). Sharpest subset, a HYPOTHESIS to validate: ${top.subsegments[0].name.toLowerCase()} that also invest in app-led acquisition.`,
    `Why: documented capability on exactly this journey (E17, E2), one vendor-reported lender case (E10), the most observable public signals, and an owned app is the natural SDK surface (E4).`,
    'Right to win in one line: capability is DEMONSTRATED (documented); outcomes are VENDOR-REPORTED; differentiation vs calling vendors is a COMPETITIVE HYPOTHESIS (RevRag-authored); nothing is INDEPENDENTLY VERIFIED yet.',
    'What makes a prospect ready: a DIRECT signal that applicants stall (stated drop-off, a review pattern) plus an ENABLER event (a new in-app journey or product). A generic AI announcement is context, not a trigger.',
    'Pursue: companies that pass the qualifiers (owned consumer app, multi-step journey, enough volume, reachable owner). Deprioritise: those hitting a disqualifier (no consumer app, DSA-led origination, tiny base, restricted digital lending). Banks only with a referral.',
    accounts.length ? 'Accounts assessed so far: ' + accounts.map((a) => `${a.company} -> ${a.icp}, ${a.verdict}`).join(' | ') : 'No accounts assessed yet: run the ABM orchestrator on a target.',
  ] });
  out.push({ title: 'Market intelligence: what RevRag sells (from evidence)', kind: 'bullets', items: [
    NAMING, 'Sells: ' + PRODUCT,
    'Who uses it: end users of BFSI apps (borrowers, investors, policyholders). Who pays: the BFSI company, through an enterprise agreement priced on monthly active users and agents deployed [E5, VERIFIED]. Public prices: UNKNOWN (U1).',
    'Differentiation stated by RevRag: it acts inside the app where users drop off, BFSI-only, VPC deployment, forward-deployed engineers [E11, E6, E7; vendor statements, CLAIM].',
    'Limits stated or implied: needs the customer to own an app that can embed an SDK [E4]; RevRag itself says calling and in-app agents solve different halves and many teams run both [E12]; proof is vendor-published [E9, E10].',
    'UNKNOWN: ' + UNKNOWN.map((u) => `${u.id} ${u.claim}`).join(' | '),
  ] });
  out.push({ title: 'Market intelligence: ICP attractiveness ranking', kind: 'table', columns: ['Rank', 'ICP', 'Score /100', ...CRITERIA.map((c) => c[1] + ' (' + c[2] * 100 + '%)'), 'Established?', 'Why'], rows: ranked().map((r, i) => [String(i + 1), r.icp.name, String(r.total), ...CRITERIA.map(([k]) => r.icp.scores[k] + '/5'), r.icp.established ? 'yes' : 'NO: considered, not selected', r.icp.scores.why]), note: 'Attractiveness is not a probability of closing a deal. Criterion scores are our INFERENCE from the evidence register (weights in the headers); change them in lib/revrag-intel.js. Sub-segments below are hypotheses, not extra ICPs.' });
  out.push({ title: 'Market intelligence: ICP explorer', kind: 'table', columns: ['ICP', 'Field', 'Definition'], rows: list.flatMap((i) => [['Industry', i.def.industry], ['Scale', i.def.scale], ['Geography', i.def.geography], ['Business model', i.def.model], ['Departments', i.def.departments], ['Operational characteristics', i.def.characteristics], ['Technology context', i.def.tech], ['Likely buying committee', i.def.committee], ['Sub-segments (HYPOTHESES to validate, not extra ICPs)', i.subsegments.map((s) => `${s.name}: test = ${s.test}`).join(' | ') || 'none'], ['Qualifiers (all should hold)', i.qualifiers.join(' | ')], ['Disqualifiers (any one deprioritises)', i.disqualifiers.join(' | ')]].map(([k, v], n) => [n === 0 ? i.name : '', k, v])), note: 'Definitions are INFERENCE built from the capabilities in the evidence register, not from a customer list.' });
  out.push({ title: 'Market intelligence: right to win (framework)', kind: 'table', columns: ['ICP', 'Dimension', 'Finding', 'Evidence', 'Evidence class'], rows: list.flatMap((i) => i.rtwf.map((r, n) => [n === 0 ? i.name : '', r[0], r[1], evs(r[2]), r[3]])), note: 'Classes: DEMONSTRATED CAPABILITY (documented product), VENDOR-REPORTED OUTCOME (vendor-published, a case is not a guarantee for a new prospect), INDEPENDENTLY VERIFIED (none found), COMPETITIVE HYPOTHESIS, UNKNOWN.' });
  out.push({ title: 'Market intelligence: buying inflection points', kind: 'table', columns: ['ICP', 'Trigger', 'Type', 'What happened (observable)', 'Why it matters', 'Why now', 'Feels it first', 'Decides', 'Public signal', 'Evidence that confirms it', 'RevRag action'], rows: list.flatMap((i) => i.triggers.length ? i.triggers.map((t) => [i.name, `${t.id}: ${t.name}`, TYPE[t.kind], t.event, t.why, t.whyNow, RL[t.feels], RL[t.decides], t.signal, t.confirm, t.action]) : [[i.name, 'UNKNOWN', '-', '-', '-', '-', '-', '-', '-', '-', 'Referral only']]), note: (list[0] && list[0].note ? list[0].note + ' ' : '') + 'Triggers are HYPOTHESES about when the need is actionable. An observed event is not proof the customer has the problem: DIRECT triggers state the problem, ENABLER triggers only suggest it.' });
  out.push({ title: 'Market intelligence: competitive alternatives', kind: 'table', columns: ['ICP', 'Alternative', 'How they would solve it', 'RevRag edge (documented only)', 'Evidence', 'Status'], rows: list.flatMap((i) => i.alts.length ? i.alts.map((a) => [i.name, a.name, a.how, a.edge, evs(a.evidence), a.status]) : [[i.name, 'UNKNOWN', '-', '-', '-', 'UNKNOWN']]), note: 'Comparisons with rivals come from RevRag\'s own comparison pages. They are not independent findings.' });
  out.push({ title: 'Market intelligence: evidence register', kind: 'table', columns: ['ID', 'Claim', 'Exact quote from source', 'Source', 'Evidence type', 'Status', 'Confidence'], rows: [...EVIDENCE.map((e) => [e.id, e.claim, e.quote, e.url, e.type, e.status, e.confidence]), ...UNKNOWN.map((u) => [u.id, u.claim, '-', '-', 'none found', 'UNKNOWN', '-'])], note: 'Quotes were copied from the live pages on 10 Dec 2026; scripts/verify-evidence.mjs re-checks them. VERIFIED = the source says it. CLAIM = vendor-published result.' });
  return out;
}

// Per-account sections. `observed` maps trigger id -> [{title, klass}].
export function accountStrategy({ company, cls, description, source, observed, appEvidence, qual }) {
  const icp = icpById(cls.id), out = [];
  const r = icp ? scoreIcp(icp) : null;
  out.push({ title: 'Account decision: pursue, investigate or deprioritise', kind: 'table', columns: ['Group', 'Reason', 'Basis'], rows: [['VERDICT', qual.verdict, 'Rule-based from the evidence below; not a probability'], ...qual.pursue.map((x) => ['Reason to PURSUE: ' + x[0], x[1], x[2]]), ...qual.investigate.map((x) => ['INVESTIGATE FURTHER: ' + x[0], x[1], x[2]]), ...qual.deprio.map((x) => ['Reason to DEPRIORITISE: ' + x[0], x[1], x[2]])], note: 'A missing fact is shown as "investigate", never as a disqualifier. Reasons marked OBSERVED have a source; INFERRED and UNKNOWN are not facts.' });
  out.push({ title: 'Account strategy: ICP classification', kind: 'table', columns: ['Item', 'Finding'], rows: [
    ['Account', company],
    ['Selected ICP', icp && icp.established ? icp.name : icp ? `${icp.name} (adjacent, not an established ICP)` : 'None: not force-fitted'],
    ['Why it belongs (or not)', cls.why],
    ['Evidence for the business description', description ? `"${description}" (${source || 'source n/a'})` : 'UNKNOWN: no verified description'],
    ['Evidence of a customer-facing app', appEvidence ? `"${appEvidence.quote}" (${appEvidence.url})` : 'UNKNOWN: not verified'],
    ['ICP attractiveness', r ? `${r.total}/100 (ranking of segments, not a probability of closing this account)` : 'n/a'],
    ['Prospect verdict', qual.verdict],
  ] });
  if (icp && icp.established) {
    out.push({ title: 'Account strategy: right to win', kind: 'table', columns: ['Dimension', 'Finding', 'Evidence class', 'Evidence'], rows: icp.rtwf.map((x) => [x[0], x[1], x[3], evs(x[2])]), note: 'Vendor-reported results are not guaranteed for this account. No ROI for this account is claimed.' });
    out.push({ title: 'Account strategy: why now (buying inflection point)', kind: 'table', columns: ['Trigger', 'Why it matters here', 'Feels it first', 'Observed at this account?', 'Evidence that would confirm', 'RevRag action'], rows: icp.triggers.map((t) => { const o = observed[t.id] || [], b = o.filter((x) => x.klass === 'BUYING HYPOTHESIS'), rv = o.filter((x) => x.klass === 'RELEVANT SIGNAL'); return [`${t.id}: ${t.name}`, t.why, RL[t.feels], b.length ? 'YES (BUYING HYPOTHESIS): ' + b.map((x) => x.title).join('; ') : rv.length ? 'REVIEW (relevant but ' + (t.kind === 'blocker' ? 'a blocker' : 'weak or old match') + '): ' + rv.map((x) => x.title).join('; ') : 'Not observed (no verified, recent signal)', t.confirm, t.action]; }), note: 'A trigger counts as a buying hypothesis only when a verified, dated, recent signal matches ALL of its patterns. Observed events are facts; the customer problem behind an ENABLER event is inferred.' });
    out.push({ title: 'Account strategy: why RevRag over alternatives', kind: 'table', columns: ['Alternative', 'How they would solve it', 'RevRag edge (documented only)', 'Status'], rows: icp.alts.map((a) => [a.name, a.how, a.edge, a.status]), note: 'Comparisons are from RevRag-authored pages and are not independently verified.' });
  }
  return out;
}
