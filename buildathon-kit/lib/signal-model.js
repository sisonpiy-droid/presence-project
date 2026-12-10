// Commercial signal model: PUSH (an existing problem), PULL (an initiative or willingness to invest), COMBINED, and EXISTING AI.
// The model proposes a topic for each verified event; code accepts it only if the verbatim quote passes the topic's gate. Pure, no network.
const FEELS = { 'in-app': 'champion', calling: 'champion', both: 'champion' };
const NOT_INTERNAL = /(for (its )?(agents|partners|advisors|employees|distributors|sales teams?)|agents and partners|agent[- ]facing|distribution platform|\binternal\b)/i;
const T = (id, axis, name, rel, rx, o = {}) => ({ id, axis, name, rel, rx, not: o.not, kind: axis === 'PUSH' ? 'direct' : axis === 'PULL' ? 'enabler' : axis === 'AI' ? 'blocker' : 'enabler', role: o.role || FEELS[rel] || 'champion', usecase: o.usecase || ['E2'], why: o.why, confirm: o.confirm, action: o.action || 'Ask a discovery question first; do not pitch.', block: axis === 'AI' ? 'inhouse' : undefined });
// rel = which RevRag capability the topic points at: in-app agent, calling agent, or both (evidence ids in lib/revrag-intel.js)
export const TOPICS = [
  T('P-FRICTION', 'PUSH', 'Onboarding, KYC or application friction, abandonment or low conversion', 'in-app', [/(drop[- ]?offs?|abandon\w*|incomplete|completion|conversion|friction|stall\w*|bottleneck|delay\w*|cumbersome|difficult\w*)/i, /(onboard\w*|kyc|application|journey|sign-?up|account opening|disburs\w*|verification|checkout|purchase|renewal|activation|self-service)/i], { usecase: ['E17', 'E2'], why: 'A stated or reported journey problem is the clearest reason to look at in-app assistance.', confirm: 'A number, a named step or a repeated pattern of recent reports' }),
  T('P-SERVICE', 'PUSH', 'Servicing volume, cost, multilingual or scaling pressure', 'calling', [/(volume|cost|quer(y|ies)|tickets?|calls?|backlog|capacity|headcount|multilingual|regional language|vernacular|languages?|scal\w*|wait time|turnaround)/i, /(customer service|customer support|servicing|contact cent\w*|call cent\w*|collections?|helpdesk|grievance|self-service)/i], { usecase: ['E3'], why: 'Pressure on servicing or collections is where a calling agent is documented to help.', confirm: 'Volumes, cost per contact or languages served, from the company' }),
  T('P-CX', 'PUSH', 'Service quality, complaints, low engagement or activation', 'both', [/(complain\w*|ratings?|grievance\w*|dissatisf\w*|poor|low (engagement|activation)|inactive|dormant|churn|lapse\w*|persistency|attrition|escalat\w*)/i, /(customer|service|app\b|experience|activation|engagement|renewal|polic(y|yholder)|support)/i], { usecase: ['E3', 'E17'], why: 'Customer-experience pain can be addressed in the app or on calls.', confirm: 'A pattern of recent, specific complaints or a stated metric (reviews are anecdotal)' }),
  T('U-LAUNCH', 'PULL', 'New app, digital product or journey launched', 'in-app', [/(launch\w*|introduc\w*|unveil\w*|roll(ed|s)? out|\bnew\b|debut\w*)/i, /(app\b|mobile|digital|online|platform|journey|product|card|loan|feature|policy)/i], { not: NOT_INTERNAL, usecase: ['E2', 'E17'], why: 'A new journey is an unproven funnel: whether it leaks is unknown, and launch is a natural moment to consider in-app help.', confirm: 'Whether the new journey has a completion or support problem' }),
  T('U-ACQ', 'PULL', 'Expanding digital customer acquisition or growth', 'both', [/(acquisition|acquir\w* (customers|users)|add(ed|ing)? (customers|users)|customer base|growth|scal\w*|expan\w*|target\w*)/i, /(digital|app\b|online|customers|users|loans|policies|accounts)/i], { not: NOT_INTERNAL, usecase: ['E2', 'E3'], why: 'More acquisition would raise the value of any stalled journey or missed follow-up, if journeys stall (unproven).', confirm: 'Targets, channels and where in the funnel the growth comes from' }),
  T('U-CX', 'PULL', 'Investing in customer experience, onboarding or engagement', 'both', [/(invest\w*|initiative\w*|programme|program\b|focus\w*|priorit\w*|transform\w*|revamp\w*|redesign\w*|overhaul\w*)/i, /(customer experience|customer journey|onboarding|engagement|servicing|self-service|digital journey|customer service|customer support)/i], { not: NOT_INTERNAL, usecase: ['E2', 'E3'], why: 'A stated customer-experience initiative shows attention to this area; funding and vendor choice are unknown.', confirm: 'Owner, scope and stage of the initiative' }),
  T('U-HIRE', 'PULL', 'Hiring AI, automation, conversational AI or digital journey teams', 'both', [/(hir\w*|recruit\w*|looking for|opening|vacanc\w*|role\b|position|job\b|join (us|our))/i, /(conversational|\bai\b|artificial intelligence|automation|chatbot|voice|nlp|llm|digital (product|journey|onboarding)|customer experience)/i], { usecase: ['E2'], why: 'Hiring suggests the company is building capability in this area. It does not show a problem, a budget for an external vendor, or dissatisfaction with current tools.', confirm: 'Reporting line, scope of the role and whether it builds or buys' }),
  T('U-PARTNER', 'PULL', 'Technology partnership or platform deployment', 'both', [/(partner\w*|collaborat\w*|deploy\w*|implement\w*|adopt\w*|selects?|selected|tie-?up|integrat\w*|alliance)/i, /(\bai\b|platform|technology|cloud|digital|conversational|voice|chatbot|vendor|automation)/i], { usecase: ['E2'], why: 'A partnership or deployment shows the company invests in technology here; it may also mean the need is already filled.', confirm: 'What the partner covers and what it does not' }),
  T('U-EXPAND', 'PULL', 'New customer segments, geographies or languages', 'calling', [/(expan\w*|enter\w*|new (segment|market|geograph\w*|region)|tier[- ]?[23]|bharat|rural|branches|states|vernacular|regional language)/i, /(customer|market|segment|region|state|loans|policies|branches|language)/i], { usecase: ['E3'], why: 'New regions and languages create servicing load a calling agent can absorb.', confirm: 'Which segments or languages, and how customers are served there' }),
  T('A-AI', 'AI', 'Existing AI or automation in customer-facing or operational work', 'both', [/(chatbot|voice ?bots?|\bbots?\b|virtual assistant|ai assistant|chat assistant|in-app assistant|ai agents?|conversational|genai|generative ai|\bllm\b|ai-led|ai-powered)/i, /(customer|service|loan|app\b|claims|collections|onboarding|support|calls|sales|disburs\w*)/i], { usecase: ['E2'], why: 'Existing AI is not automatically a blocker: it may cover the same use case, a different one, or leave a gap.', confirm: 'What it covers (journeys, languages, channels) and what it leaves out', action: 'Ask what the existing system does not cover.' }),
];
export const topicById = (id) => TOPICS.find((t) => t.id === String(id || '').trim()) || null;
export const AXIS_OF = (trig) => (!trig ? 'CONTEXT' : trig.axis ? trig.axis : trig.block === 'inhouse' ? 'AI' : trig.kind === 'direct' ? 'PUSH' : trig.kind === 'enabler' ? 'PULL' : 'CONTEXT');
// Which RevRag capability the signal points at. ICP triggers carry their own use cases; topics carry `rel`.
export const relOf = (trig) => (trig && trig.rel) || (trig && /^(L1|W1|I2|L2|W2|I1)$/.test(trig.id) ? 'in-app' : trig ? 'both' : 'unclear');
const LIVE = (s) => !['OUTDATED SIGNAL', 'UNVERIFIED SIGNAL'].includes(s.klass);
// Strength of one PUSH or PULL signal. STRONG needs a recognised source, a confirmed date within 6 months and a verified trigger match.
export function strengthOf(s) {
  if (!LIVE(s) || s.match !== 'strong') return 'WEAK';
  const rel = s.q && (s.srcRel != null ? s.srcRel : s.q.score);
  const verifiedNow = s.state == null || s.state === 'FULLY VERIFIED'; // historical, truncated or not re-found evidence is never STRONG
  if (s.klass === 'BUYING HYPOTHESIS' && (s.age == null || s.age <= 180) && rel >= 2) return /^job posting/.test(s.srcType || '') || !verifiedNow ? 'MODERATE' : 'STRONG'; // one job posting is never strong
  if (rel >= 2) return 'MODERATE';
  return 'WEAK';
}
const RANK = { STRONG: 3, MODERATE: 2, WEAK: 1 };
// Hypothesis class: how much the evidence actually establishes. BUYING INTENT needs public evidence of evaluation or procurement of a relevant solution.
const INTENT = /(request for proposal|\bRFPs?\b|\bRFIs?\b|\btender\b|vendor (selection|evaluation)|evaluat\w+ (vendors?|solutions?|platforms?|providers?)|shortlist\w*|proof[- ]of[- ]concept|\bpilot(s|ing|ed)?\b)/i;
const RELSOL = /(voice|conversational|ai agents?|chatbot|virtual assistant|ai assistant|\bbots?\b)/i;
const PRESSURE = /(scale-up|rising|volume|growth|expan|acquisition|segments|geograph)/i;
export function hypoClass(axis, s, strength) {
  const rel = s.srcRel != null ? s.srcRel : (s.q ? s.q.score : 0), text = (s.quote || '') + ' ' + (s.title || '');
  if (axis === 'AI') return 'EXISTING AI (investment already made)';
  if (INTENT.test(text) && RELSOL.test(text) && rel >= 2 && !/job posting/.test(s.srcType || '')) return 'BUYING INTENT';
  if (axis === 'PUSH') return rel < 2 ? 'INFERRED OPPORTUNITY' : s.trig && s.trig.id === 'P-CX' ? 'EVIDENCED PRESSURE' : 'OBSERVED PROBLEM';
  return strength !== 'WEAK' && rel >= 2 && s.trig && PRESSURE.test(s.trig.name) ? 'EVIDENCED PRESSURE' : 'INFERRED OPPORTUNITY'; // a launch or an AI programme is an initiative, not a problem
}
// PUSH / PULL / AI signals, with strength and the RevRag capability they point at.
export function splitSignals(signals) {
  const out = { push: [], pull: [], ai: [] };
  for (const s of signals) {
    if (!LIVE(s) || !s.trig || s.match !== 'strong') continue;
    const ax = AXIS_OF(s.trig); if (ax === 'CONTEXT') continue;
    const e = { s, strength: strengthOf(s), rel: relOf(s.trig), axis: ax }; e.hc = hypoClass(ax, s, e.strength);
    (ax === 'PUSH' ? out.push : ax === 'PULL' ? out.pull : ax === 'AI' ? out.ai : []).push(e);
  }
  for (const k of ['push', 'pull']) out[k].sort((a, b) => RANK[b.strength] - RANK[a.strength] || (a.s.age ?? 999) - (b.s.age ?? 999));
  return out;
}
const overlap = (a, b) => a === 'both' || b === 'both' || a === b;
// COMBINED: the strongest PUSH and the strongest PULL that point at the same RevRag capability. Never claims intent or budget.
export function combine(sp) {
  for (const p of sp.push.filter((x) => x.strength !== 'WEAK')) for (const u of sp.pull.filter((x) => x.strength !== 'WEAK')) if (overlap(p.rel, u.rel)) {
    const cap = p.rel === 'both' ? u.rel : p.rel;
    return { push: p, pull: u, rel: cap, strength: p.strength === 'STRONG' && u.strength === 'STRONG' && p.hc === 'OBSERVED PROBLEM' ? 'STRONG' : 'MODERATE' }; // STRONG needs an observed problem, not just pressure
  }
  return null;
}
export const capabilityText = (rel) => rel === 'in-app' ? 'in-app agent (guides users through the journey on screen)' : rel === 'calling' ? 'calling agent (outbound and inbound voice, recovery and servicing)' : rel === 'both' ? 'in-app agent for the journey and calling agent for follow-up' : 'unclear: no capability match';
// Existing AI: not a blocker. Overlap is judged from the quote only; the answer is always "investigate".
export function aiAssessment(sp) {
  if (!sp.ai.length) return { level: 'NONE FOUND', note: 'No public evidence of existing customer-facing AI. Unknown whether any internal system exists.' };
  const cf = sp.ai.filter((a) => /(customer|app\b|voice|chat|conversational|collections|onboarding|calls|assistant|bots?)/i.test(a.s.quote));
  return cf.length >= 2 ? { level: 'OVERLAPS (investigate gap)', note: `${cf.length} signals of customer-facing AI. It may cover the same journeys, so the first call must find what it does not cover (languages, journeys, channels, hand-off). Not a reason to skip the account.` } : { level: 'ADJACENT', note: 'Existing AI appears to be in a different area (back office, sales or distribution). It may show appetite rather than competition. Confirm.' };
}
// Mode for the salesperson. Count of signals never decides; strength, recency and relevance do.
export function accountMode({ icpOn, appEvidence, sp, combined, icpName }) {
  if (!icpOn) return { mode: 'DEPRIORITISED', why: `${icpName || 'No established ICP'}: fit is not established. Keep for a warm-referral or pilot conversation only.` };
  const timely = [...sp.push, ...sp.pull].find((x) => x.strength === 'STRONG');
  if (combined && combined.strength === 'STRONG') return { mode: 'TRIGGER-LED', why: 'A strong PUSH and a strong PULL point at the same RevRag capability: a timely, evidenced reason to approach.' };
  const strongPush = sp.push.find((x) => x.strength === 'STRONG');
  if (strongPush) return { mode: 'TRIGGER-LED', why: 'A strong, recent PUSH signal from a recognised source evidences a relevant problem. It is a hypothesis, not buying intent.' };
  if (sp.push.some((x) => x.strength === 'MODERATE')) return { mode: 'PROBLEM-LED', why: 'Evidence supports a relevant problem, but there is no strong recent initiative to anchor the timing.' };
  if (timely) return { mode: 'EXPLORATORY', why: 'A strong initiative (PULL) is evidenced in a relevant area, but no problem is: investigate whether the initiative has a gap RevRag could fill. Strong PULL alone justifies a conversation, not a timely pitch.' };
  if (sp.push.length) return { mode: 'EXPLORATORY', why: 'Only anecdotal or weak evidence of a problem (reviews, social posts, a single job posting): plausible, needs discovery.' };
  if (sp.pull.length) return { mode: 'EXPLORATORY', why: 'There is an initiative in a relevant area but it is not strong and no problem is evidenced: validate the problem first.' };
  return { mode: 'EXPLORATORY', why: appEvidence ? 'ICP fit and a customer app are evidenced, but no evidenced problem or initiative: plausible, needs discovery.' : 'ICP fit is evidenced but nothing else is: needs discovery.' };
}
// Commercial assessment: eight dimensions, each with its basis. Priority is a judgement from these, never a count of search results.
export function assessAccount({ mode, icpOn, icpScore, sp, combined, ai, found, appEvidence }) {
  const lvl = (list) => (list.length ? RANK[list[0].strength] / 3 : 0);
  const pain = lvl(sp.push) * (sp.push[0] && sp.push[0].hc === 'OBSERVED PROBLEM' ? 1 : 0.6), urgency = lvl(sp.pull), all = [...sp.push, ...sp.pull];
  const evq = all.length ? all.reduce((a, e) => a + Math.min(3, e.s.srcRel != null ? e.s.srcRel : e.s.q.score), 0) / (all.length * 3) : 0;
  const recency = all.length ? Math.max(...all.map((e) => (e.s.age == null ? 0.3 : e.s.age <= 90 ? 1 : e.s.age <= 180 ? 0.75 : 0.4))) : 0;
  const relevance = all.length ? (all.some((e) => e.rel === 'both') || new Set(all.map((e) => e.rel)).size > 1 ? 1 : 0.75) : (appEvidence ? 0.3 : 0);
  const n = Object.values(found).filter(Boolean).length, committee = n / 4;
  const dims = [
    ['Right to win (ICP attractiveness)', icpOn ? icpScore / 100 : 0.2, 0.2, icpOn ? `ICP attractiveness ${icpScore}/100, from the evidence register` : 'No established ICP'],
    ['Business pain severity', pain, 0.2, sp.push.length ? `${sp.push.length} PUSH signal(s), strongest ${sp.push[0].strength}` : 'No evidenced problem: pain is a hypothesis only'],
    ['Strategic urgency / investing in the area', urgency, 0.2, sp.pull.length ? `${sp.pull.length} PULL signal(s), strongest ${sp.pull[0].strength}` : 'No evidenced initiative in a relevant area'],
    ['Relevance to RevRag capabilities', relevance, 0.1, all.length ? capabilityText(combined ? combined.rel : all[0].rel) : appEvidence ? 'A consumer app exists (SDK prerequisite) but no signal links it to a capability' : 'Unknown'],
    ['Evidence quality and recency', all.length ? (evq * 0.6 + recency * 0.4) : 0, 0.1, all.length ? 'Source reliability 60%, recency 40%' : 'No usable evidence'],
    ['Buying committee identifiable', committee, 0.1, `${n} of 4 roles verified`],
    ['PUSH and PULL connected', combined ? 1 : 0, 0.1, combined ? 'A problem and an initiative point at the same capability' : 'Not connected by evidence'],
  ];
  let score = Math.round(dims.reduce((a, d) => a + d[1] * d[2], 0) * 100);
  const aiMod = ai.level.startsWith('OVERLAPS') ? 0.92 : 1; score = Math.round(score * aiMod);
  if (!icpOn) score = Math.min(score, 30);
  const label = !icpOn || mode === 'DEPRIORITISED' ? 'LOW' : score >= 60 && mode === 'TRIGGER-LED' ? 'HIGH' : score >= 40 ? 'MEDIUM' : 'LOW'; // HIGH needs a timely, evidenced reason, not just a good score
  const backed = all.some((e) => (e.hc === 'OBSERVED PROBLEM' || e.hc === 'BUYING INTENT') && (e.s.state == null || e.s.state === 'FULLY VERIFIED'));
  return { score, label: label === 'HIGH' && !backed ? 'MEDIUM' : label, dims, aiMod, evidenceBacked: backed };
}
