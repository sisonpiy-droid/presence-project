// Pure decision logic for the ABM orchestrator: signal classes, trigger precision, de-duplication, qualification/disqualification,
// stakeholder assessment and the relationship graph. No LLM, no network; everything here is testable.
import fs from 'node:fs';
import path from 'node:path';
const norm = (s) => String(s || '').toLowerCase().replace(/[‘’“”"'`]/g, '').replace(/\s+/g, ' ').trim();
const DAY = 86400000, STALE_DAYS = 548, FRESH_DAYS = 365;

// A trigger match is strong only if EVERY pattern of the trigger matches the verified text of the signal. Otherwise it is weak and flagged.
export function triggerMatch(trig, text) {
  if (!trig || !trig.rx) return 'none';
  if (trig.not && trig.not.test(String(text || ''))) return 'weak'; // aimed at agents, partners or internal users: not a customer journey
  return trig.rx.every((r) => r.test(String(text || ''))) ? 'strong' : 'weak';
}
export const SIGNAL_CLASSES = ['BUYING HYPOTHESIS', 'RELEVANT SIGNAL', 'VERIFIED SIGNAL', 'UNVERIFIED SIGNAL', 'OUTDATED SIGNAL'];
// Class of one signal. Old or undated signals can never create urgency; a weak trigger match needs review.
export function classifySignal({ ageDays, eventAgeDays, dateStatus, trig, match, periodOnly, contextOnlySource, lowReliability }) {
  let r = classifyCore({ ageDays, eventAgeDays, dateStatus, trig, match, periodOnly, contextOnlySource });
  if (lowReliability && r.cls === 'BUYING HYPOTHESIS') r = { cls: 'RELEVANT SIGNAL', note: 'source is not a recognised publisher or official page: confirm credibility before treating it as a trigger' };
  r.kind = trig && match === 'strong' ? (trig.block === 'inhouse' ? 'EXISTING AI' : trig.axis ? trig.axis : trig.kind.toUpperCase()) : 'CONTEXT';
  return r;
}
function classifyCore({ ageDays, eventAgeDays, dateStatus, trig, match, periodOnly, contextOnlySource }) {
  if (contextOnlySource && !((ageDays != null && ageDays > STALE_DAYS) || (eventAgeDays != null && eventAgeDays > STALE_DAYS))) return trig ? { cls: 'RELEVANT SIGNAL', note: 'annual report or investor deck: company context, not evidence of a recent event' } : { cls: 'VERIFIED SIGNAL', note: 'annual report or investor deck: company context only' };
  if (periodOnly && ageDays == null) return trig ? { cls: 'RELEVANT SIGNAL', note: 'dated only by a fiscal-year period in the source: relevant, but cannot be a buying hypothesis' } : { cls: 'VERIFIED SIGNAL', note: 'dated only by a fiscal-year period; context only' };
  if ((ageDays != null && ageDays > STALE_DAYS) || (eventAgeDays != null && eventAgeDays > STALE_DAYS)) return { cls: 'OUTDATED SIGNAL', note: eventAgeDays != null && eventAgeDays > STALE_DAYS && !(ageDays > STALE_DAYS) ? 'old event reported recently: the event itself is outdated' : 'older than 18 months: cannot create urgency' };
  if (ageDays == null || /^(unverified|no date)/.test(dateStatus || '')) return { cls: 'UNVERIFIED SIGNAL', note: 'publication date not confirmed by the source text: cannot create urgency' };
  if (/^(year found|inferred)/.test(dateStatus || '')) return trig ? { cls: 'RELEVANT SIGNAL', note: 'date only inferred from surrounding text: confirm the publication date before treating it as urgency' } : { cls: 'VERIFIED SIGNAL', note: 'date only inferred from context; context only' };
  if (trig && match === 'strong' && trig.kind !== 'blocker' && ageDays <= FRESH_DAYS) return { cls: 'BUYING HYPOTHESIS', note: trig.kind === 'direct' ? 'observed friction evidence: the problem is stated, not just inferred' : 'observed event; the customer problem is INFERRED and must be confirmed' };
  if (trig && match === 'strong') return { cls: 'RELEVANT SIGNAL', note: trig.block === 'inhouse' ? 'existing AI: not a blocker by itself, investigate what it covers' : trig.kind === 'blocker' ? 'a blocker to prepare for, not a buying reason' : 'matches a trigger but older than 12 months' };
  if (trig) return { cls: 'RELEVANT SIGNAL', note: 'weak or ambiguous trigger match: needs human review' };
  return { cls: 'VERIFIED SIGNAL', note: 'verified, but not connected to a RevRag buying trigger: context only' };
}
// Consolidate duplicates (same story from several pages) by title-token overlap.
export function dedupeSignals(list) {
  const toks = (s) => new Set(norm(s).split(/[^a-z0-9]+/).filter((t) => t.length > 3));
  const out = [];
  for (const s of list) {
    const a = toks(s.title), dup = out.find((o) => { const b = toks(o.title); const i = [...a].filter((x) => b.has(x)).length; return i / Math.max(1, Math.min(a.size, b.size)) >= 0.6; });
    if (dup) { (dup.sources = dup.sources || [dup.url]).push(s.url); dup.merged = (dup.merged || 0) + 1; } else out.push({ ...s });
  }
  return out;
}

// Stakeholder assessment: department, influence and budget authority, with the basis stated (all inferred from the title unless sourced).
export function assessStakeholder(title) {
  const t = String(title || '');
  // the department named FIRST in the title wins ("Head - Customer Experience, Risk and Controls" is customer operations, not risk)
  const D = [['Risk and compliance', /compliance|risk|security|ciso|privacy|audit/i], ['Technology', /technolog|\bcto\b|\bcio\b|engineer|information officer|architect/i], ['Digital and product', /digital|product|growth|channel/i], ['Customer operations', /contact|customer|service|collection|operation\b|operations|support|experience/i]];
  const hit = D.map(([n, r]) => [n, t.search(r)]).filter((x) => x[1] >= 0).sort((a, b) => a[1] - b[1])[0];
  const dept = hit ? hit[0] : 'General management';
  const influence = /chief|president|managing director|\bc[a-z]o\b|executive vice|\bevp\b/i.test(t) ? 'High (C-level or senior executive)' : /head|director|\bvp\b|vice president|senior/i.test(t) ? 'Medium-high (function head)' : 'Medium';
  const budget = /chief|president|managing director|\bc[a-z]o\b|executive vice|\bevp\b/i.test(t) ? 'Likely (inferred from seniority)' : 'Unknown (not inferred for function heads)';
  return { dept, influence, budget };
}

// Qualification: reasons to pursue / investigate / deprioritise, each with its basis. Nothing is invented: a missing fact is "investigate", never "disqualify".
export function qualify({ icp, icpOn, cls, appEvidence, signals, found, offRole }) {
  const pursue = [], investigate = [], deprio = [];
  const buying = signals.filter((s) => s.klass === 'BUYING HYPOTHESIS'), direct = buying.filter((s) => s.trig && s.trig.kind === 'direct');
  const nFound = Object.values(found).filter(Boolean).length, access = found.economic || found.champion;
  if (!icp) deprio.push(['ICP mismatch', cls.why, 'OBSERVED (classification gate)']);
  else if (!icpOn) deprio.push(['ICP mismatch', `${icp.name}: adjacent, not an established RevRag ICP. ${cls.why}`, 'OBSERVED']);
  else pursue.push(['ICP fit', `Matches ${icp.name}.`, 'OBSERVED (quoted business description)']);
  if (icpOn) {
    if (appEvidence) pursue.push(['Relevant digital workflow', `Evidence of a customer-facing app or online journey (${appEvidence.url}).`, 'OBSERVED (quote)']);
    else investigate.push(['Relevant digital workflow', 'No verified evidence that the company runs a consumer app with an embeddable journey (the SDK prerequisite, E4). Check the public app before any outreach.', 'UNKNOWN']);
    if (direct.length) pursue.push(['Business pain', `Stated friction: ${direct[0].title} (${direct[0].url}).`, 'OBSERVED event; customer impact INFERRED']);
    else investigate.push(['Business pain', 'No direct evidence of journey friction (no stated drop-off, no review pattern found). The pain is inferred from segment only.', 'INFERRED']);
    if (buying.length) pursue.push(['Buying trigger', `${buying.length} recent verified signal(s) match a buying trigger: ${buying.map((s) => s.trig.id).join(', ')}.`, 'OBSERVED']);
    else investigate.push(['Buying trigger', 'No recent verified signal matches a buying trigger, so no urgency can be claimed. Re-run later or check the signals manually.', 'UNKNOWN']);
    const live = signals.filter((s) => s.trig && s.trig.kind === 'blocker' && !['OUTDATED SIGNAL', 'UNVERIFIED SIGNAL'].includes(s.klass) && s.match === 'strong');
    const inhouse = live.filter((s) => s.trig.block === 'inhouse'), blockers = live.filter((s) => s.trig.block !== 'inhouse');
    if (blockers.length) investigate.push(['Compliance and implementation concerns', `Regulatory activity may affect the journey: ${blockers[0].title}. Prepare the compliance pack first.`, 'OBSERVED event; impact INFERRED']);
    if (inhouse.length) investigate.push(['Existing vendor or in-house build', `Public evidence that the company runs or is building its own AI agents: ${inhouse[0].title} (${inhouse[0].url}). The pitch must complement or replace it, not introduce AI. Find what it does not cover.`, 'OBSERVED event; coverage UNKNOWN']);
    else investigate.push(['Existing vendor or in-house build', 'No public evidence either way. Ask the Champion early.', 'UNKNOWN']);
  }
  if (nFound >= 2 && access) pursue.push(['Decision-making access', `${nFound} of 4 committee roles verified with sources.`, 'OBSERVED']);
  else if (nFound >= 1) investigate.push(['Decision-making access', `Only ${nFound} of 4 roles verified. Find the missing owners before a sequence is worth running.`, 'OBSERVED']);
  else deprio.push(['Missing decision-making access', 'No verified stakeholder found.', 'OBSERVED']);
  if (!found.risk) investigate.push(['Compliance access', 'No verified compliance or risk contact; BFSI procurement usually requires one.', 'OBSERVED gap']);
  let verdict = !icpOn ? 'DEPRIORITISE (not an established ICP; pursue only with a warm referral)' : (pursue.length >= 4 && direct.length) ? 'PURSUE NOW (ICP fit, app, stated friction and access are all evidenced)' : (pursue.length >= 3) ? 'PURSUE, VALIDATE FIRST (fit is evidenced; open questions below decide the angle)' : 'INVESTIGATE FIRST (too little evidence to commit a sequence)';
  const nIn = signals.filter((s) => s.trig && s.trig.block === 'inhouse' && s.match === 'strong' && !['OUTDATED SIGNAL', 'UNVERIFIED SIGNAL'].includes(s.klass)).length;
  if (icpOn && nIn >= 1 && verdict.startsWith('PURSUE NOW')) verdict = 'PURSUE, VALIDATE FIRST (stated friction found; the company also runs or builds its own AI, so find what that system does not cover)';
  if (icpOn && nIn >= 3 && verdict.startsWith('PURSUE')) verdict = 'PURSUE CAUTIOUSLY (' + nIn + ' recent signals of in-house AI at scale: existing AI is not a reason to skip the account, but the first call must find what it does not cover)';
  return { pursue, investigate, deprio, verdict };
}

// Relationship graph. Only supported links: company-holds-role (sourced), signal-maps-to-role (fixed rule). Influence paths are labelled HYPOTHESIS.
export function buildGraph({ company, roles, found, offRole, signals }) {
  const nodes = [{ id: 'co', type: 'company', label: company }], edges = [];
  for (const r of roles) {
    const f = found[r.id], a = f ? assessStakeholder(f.title) : null;
    nodes.push({ id: r.id, type: f ? 'person' : 'missing', label: f ? f.name : 'NOT FOUND', role: r.label, dept: a ? a.dept : '-', influence: a ? a.influence : '-', evidence: f ? f.url : '-' });
    if (f) edges.push({ from: 'co', to: r.id, label: 'holds role (sourced)', kind: 'verified' });
  }
  offRole.forEach((o, i) => { const a = assessStakeholder(o.title); nodes.push({ id: 'x' + i, type: 'extra', label: o.name, role: 'Additional: ' + o.title, dept: a.dept, influence: a.influence, evidence: o.url }); edges.push({ from: 'co', to: 'x' + i, label: 'senior, not role-matched', kind: 'verified' }); });
  signals.filter((s) => !['OUTDATED SIGNAL'].includes(s.klass)).slice(0, 5).forEach((s) => { nodes.push({ id: s.id, type: 'signal', label: s.id + ' ' + s.title.slice(0, 40), role: s.klass, evidence: s.url }); edges.push({ from: s.id, to: s.role, label: s.trig ? s.trig.id : 'context', kind: 'rule' }); });
  for (const [a, b] of [['champion', 'economic'], ['technical', 'economic'], ['risk', 'economic']]) if (found[a] && found[b]) edges.push({ from: a, to: b, label: 'suggested influence path', kind: 'hypothesis' });
  return { nodes, edges };
}

// Accounts assessed so far, from account memory, for the market view.
export function assessedAccounts(dir) {
  try { return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => { const m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), r = m.runs[m.runs.length - 1]; return r ? { company: m.company, at: r.at, icp: r.icp || '-', verdict: r.verdict || '-', readiness: r.readiness } : null; }).filter(Boolean); } catch { return []; }
}

// ---- Why-now reasoning, research coverage and exploratory actions ----
export const DISCOVERY = {
  lender: ['Is application completion or onboarding drop-off a current priority, and who owns that number?', 'Who owns the digital onboarding journey (product, digital or operations), and has anything changed in it recently?', 'How are stalled applications followed up today (in-house team, telephony vendor, nothing)?'],
  wealth: ['Is account-opening or first-trade activation a current priority, and who owns it?', 'Where do new clients stall between KYC and first investment today?', 'How is client onboarding support handled today (in-house, outsourced, none)?'],
  insurer: ['Is policy-purchase completion or renewal conversion a current priority, and who owns it?', 'Where do buyers or renewers stall in the app journey today?', 'How are renewals and claims queries handled across app and calling (in-house, vendor, none)?'],
};
const UNKNOWN_TAIL = 'Whether the company has budget, urgency or an active vendor search. None of these can be seen in public sources.';
// One row per usable signal: observed vs inferred vs unknown, capability, stakeholder, next step.
export function whyNowChain(signals, roleLabel, evidence = []) {
  const cap = (ids) => (ids || []).map((id) => { const e = evidence.find((x) => x.id === id); return e ? `${e.claim} (${id}, vendor-published)` : id; }).join('; ');
  const use = signals.filter((s) => ['BUYING HYPOTHESIS', 'RELEVANT SIGNAL'].includes(s.klass)).slice(0, 6);
  return use.map((s) => [
    `${s.id} ${s.title}`, `OBSERVED: ${s.fact}`,
    `Published: ${s.date || 'unknown'} (${s.dateStatus}). Event: ${s.eventDate || 'not stated in the source'}.`,
    `OBSERVED (verbatim): "${s.quote}" [${s.srcType || s.q.kind}]`,
    `INFERRED: ${s.inferred || s.implication || 'No inference offered.'}${s.buying ? '' : ' (not a trigger: ' + s.kNote + ')'}`,
    s.trig && s.match === 'strong' ? cap(s.trig.usecase) : 'No documented RevRag capability clearly matches this event.',
    roleLabel[s.role] || s.role,
    s.trig && s.match === 'strong' ? s.trig.confirm : 'Nothing to confirm: context only.',
    `UNKNOWN: ${UNKNOWN_TAIL}${s.trig && s.trig.kind === 'enabler' && s.match === 'strong' ? ' Also unknown: whether the new journey actually has a completion problem.' : ''}`,
    `${s.klass} / ${s.kind || 'CONTEXT'}`,
  ]);
}
// What was searched and what came back, so "no trigger found" is never a black box.
export function coverageRows(cov, dis) {
  const rows = (cov || []).map((c) => [c.cat, c.query.slice(0, 90) + (c.error ? ' [SEARCH ERROR: ' + c.error + ']' : ''), c.returned, c.kept, c.undated, c.contextOnly, c.otherCompany]);
  const t = (k) => (cov || []).reduce((a, c) => a + c[k], 0);
  rows.push(['TOTAL', `${(cov || []).length} searches`, t('returned'), t('kept'), t('undated'), t('contextOnly'), t('otherCompany')]);
  return rows;
}
