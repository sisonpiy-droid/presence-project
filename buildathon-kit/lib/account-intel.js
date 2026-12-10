// Commercial intelligence from evidence already collected: workflow map, business problems, right to win, risks, discovery questions, account view.
// Pure, no network, no LLM. Everything is derived from verified signals; frameworks are starting points, never claims about a company.
import { EVIDENCE, UNKNOWN, evById } from './revrag-intel.js';
import { capabilityText } from './signal-model.js';
const S = (id, name, customer, company, inapp, calling, docs, p, rx, unk) => ({ id, name, customer, company, inapp, calling, docs, p, rx, unk });
// p: 1 = connects to a documented RevRag capability (E-ids in lib/revrag-intel.js), 2 = plausible, 3 = weak link.
export const FRAMES = {
  lender: [
    S('acq', 'App acquisition', 'Find a loan or card and compare offers', 'Acquire borrowers through the app at low cost', 'Answer eligibility and offer questions on screen', 'Call back installs that never started', ['E4'], 2, /(acquisition|downloads?|installs?|new customers|customer base|app-led|growth|customers? onboarded)/i, 'Cost per acquired borrower and how many installs never start'),
    S('init', 'Application initiation', 'Start the application and enter details', 'Get the application completed', 'Stay with the user on the form and explain fields', 'Recover abandoned applications by call', ['E17', 'E3'], 1, /(application|apply|journey|eligib\w+|instant loan|pre-?approved|loan (product|journey)|digital lending)/i, 'Where applicants stall, and how many'),
    S('kyc', 'KYC and verification', 'Verify identity and upload documents', 'Complete KYC with few retries', 'Detect hesitation on KYC screens and guide the step', 'Call to help finish verification', ['E17', 'E2'], 1, /(kyc|e-?kyc|aadhaar|verification|video kyc|onboarding|document\w*|assisted onboarding)/i, 'KYC completion rate and the commonest failure reason'),
    S('appr', 'Approval and offer', 'Understand the decision and the offer', 'Convert approvals into accepted offers', 'Explain the offer and next step in the user\'s language', 'Follow up on unaccepted offers', ['E13'], 3, /(approval|underwrit\w+|credit decision|sanction\w*|offer acceptance)/i, 'Offer acceptance rate and who handles questions'),
    S('disb', 'Disbursal', 'Receive funds', 'Disburse quickly and activate the customer', 'Confirm disbursal steps', 'Activation and first-use calls', ['E3'], 2, /(disburs\w+|payout|instant (loan|funds))/i, 'Time to disburse and post-disbursal queries'),
    S('rep', 'Repayment and customer engagement', 'Repay on time and get help', 'Collect on time and keep customers engaged', 'Reminders and payment help inside the app', 'Early-delinquency and servicing calls', ['E3', 'U4'], 1, /(collection\w*|repayment\w*|\bemis?\b|recovery|delinquen\w+|overdue|reminder\w*|servicing|customer service|contact[- ]cent\w+|calls?\b|telecall\w*)/i, 'Calling workflow split by stage, languages covered, and what is not covered'),
  ],
  insurer: [
    S('disc', 'Product discovery', 'Work out what cover is needed', 'Guide the visitor to a suitable plan', 'Guide plan questions on screen', 'Call back leads', ['E15'], 2, /(discover\w*|advis\w+|recommend\w*|calculator|needs analysis|student|term plan|launch\w*)/i, 'Where visitors leave before choosing'),
    S('cmp', 'Policy comparison', 'Compare plans and prices', 'Reduce comparison drop-off', 'Plan comparison and recommendation', 'Assisted comparison by call', ['E15'], 1, /(compar\w+|quotes?|plan selection|premium)/i, 'Comparison-to-purchase conversion and the commonest question'),
    S('buy', 'Purchase', 'Pay and complete the purchase', 'Convert intent into a bought policy', 'Policy purchase guidance on the payment page', 'Recover abandoned purchases', ['E15', 'E9'], 1, /(purchase\w*|checkout|payment|buy\w*|issuance|issued|conversion|medical|proposal form|disclosure)/i, 'Drop-off by step and what the current assisted channel handles'),
    S('doc', 'Document submission', 'Submit proofs and medicals', 'Complete underwriting without delay', 'Document upload help on screen', 'Chase pending documents by call', ['E17'], 2, /(document\w*|medical|underwrit\w+|kyc|verification)/i, 'Pending-document volume and turnaround'),
    S('ren', 'Renewal', 'Renew before lapse', 'Retain the policy', 'Renewal reminders and completion', 'Renewal calls', ['E3', 'E15'], 1, /(renew\w*|lapse\w*|persistency|retention|inbound)/i, 'Renewal rate and who calls whom today'),
    S('clm', 'Claims and servicing', 'File a claim and track it', 'Settle claims with low service cost', 'Claims filing assistance', 'Status and follow-up calls', ['E15'], 2, /(claims?\b|settle\w*|servicing|customer service|grievance\w*|complain\w*|cashless|hospital)/i, 'Claims-query volume and languages needed'),
  ],
  wealth: [
    S('open', 'Account opening', 'Open an account', 'Complete account opening', 'Guide the opening journey on screen', 'Call applicants who stopped', ['E17', 'E15'], 1, /(account opening|open(ing)? an account|sign[- ]?up|onboard\w*|demat|new accounts?)/i, 'Opening completion rate and where users stall'),
    S('kyc', 'KYC', 'Verify identity', 'Pass KYC first time', 'Detect friction on KYC screens and step in', 'Help finish verification by call', ['E17'], 1, /(kyc|e-?kyc|verification|document\w*)/i, 'KYC retry and drop-off rates'),
    S('first', 'First investment', 'Make a first investment', 'Convert signed-up users into investors', 'Product and payment guidance in the flow', 'Activation calls', ['E15', 'E9'], 1, /(first (investment|trade)|activation|activate\w*|funded|upi|fixed deposit|\bfd\b|\bipo\b|us stocks?|international|gift city|invest\w*)/i, 'Share of signed-up users who make a first investment'),
    S('trade', 'Trading activation', 'Start trading confidently', 'Increase active traders', 'In-app explanation of order types and risks', 'Re-engagement calls', ['E2'], 2, /(trading|active (clients|traders)|derivatives|f&o|brokerage|clients? added)/i, 'Active-client ratio and who supports new traders'),
    S('disc', 'Product discovery', 'Find suitable products', 'Cross-sell relevant products', 'Guide product discovery on screen', 'Advisor-style calls', ['E15'], 2, /(product\w*|launch\w*|mutual funds?|loans? against|offering\w*|expan\w*)/i, 'Where users leave when exploring new products'),
    S('edu', 'Customer education and support', 'Get answers quickly', 'Lower support load, build trust', 'Answer questions in the user\'s language', 'Voice support', ['E13', 'E1'], 2, /(education|support|customer (service|experience)|query|queries|helpline|assist\w*|multilingual|vernacular)/i, 'Support volume, languages and ticket reasons'),
  ],
  bank: [
    S('open', 'Digital account opening and KYC', 'Open an account without a branch visit', 'Complete digital onboarding', 'Guide KYC and form screens', 'Call applicants who stopped', ['E17', 'E15'], 1, /(account opening|open(ing)? an account|kyc|e-?kyc|onboard\w*|assisted onboarding|verification)/i, 'Digital onboarding completion and branch fallback rate'),
    S('loan', 'Loan or card application in the app', 'Apply for a loan or card', 'Convert pre-approved offers', 'Guide the application on screen', 'Recover abandoned applications', ['E17', 'E3'], 1, /(loan\w*|card\w*|application|apply|pre-?approved|origination|digital lending)/i, 'App-originated share and abandonment'),
    S('act', 'Card activation and first use', 'Activate and use a new product', 'Raise activation and usage', 'Guide first use', 'Activation calls', ['E3'], 2, /(activat\w+|first use|new card|upi|fixed deposit|\bfd\b)/i, 'Activation rate and who drives it today'),
    S('serv', 'Servicing and queries', 'Resolve a query quickly', 'Deflect routine contacts and lower cost', 'Answer in-app in the user\'s language', 'Voice servicing', ['E13', 'E1'], 2, /(servicing|customer service|contact[- ]cent\w+|queries|complain\w*|grievance\w*|chatbot|voice|conversational|multilingual|languages?)/i, 'Contact volume by reason and language'),
    S('coll', 'Collections and repayment reminders', 'Pay dues on time', 'Early-stage recovery', 'In-app reminders and payment help', 'Early delinquency calls', ['E3', 'U4'], 1, /(collection\w*|delinquen\w+|recovery|overdue|repayment\w*|\bemis?\b|bots?)/i, 'Collections calling stack and what it does not reach'),
  ],
};
const CALLING = new Set(['rep', 'coll', 'ren', 'disb']);
// Who plausibly owns a workflow: P = digital / product / customer-experience owner, O = operations / servicing / collections owner.
const PROD = /(product|digital|growth|customer experience|\bcx\b|customer journey|marketing|e-?commerce|innovation|chief (digital|product))/i, OPS = /(operations|customer (service|care|support)|contact cent|servicing|collections?|renewals?|claims)/i;
const OWNER = { acq: 'P', init: 'P', appr: 'P', disc: 'P', cmp: 'P', buy: 'P', open: 'P', first: 'P', trade: 'P', loan: 'P', act: 'P', kyc: 'PO', doc: 'PO', disb: 'PO', rep: 'O', ren: 'O', clm: 'O', edu: 'O', serv: 'O', coll: 'O' };
export function ownerFit(stageId, people) {
  const w = OWNER[stageId] || 'PO', fits = (t) => (w.includes('P') && PROD.test(t)) || (w.includes('O') && OPS.test(t));
  return { want: w === 'P' ? 'a digital, product or customer-experience owner' : w === 'O' ? 'an operations, servicing or collections owner' : 'a digital/product or operations owner', match: people.filter((p) => fits(p.title)), fits: (t) => fits(t || '') };
}
// What a signal does NOT establish. Printed next to every signal so launches, hiring and AI programmes are not read as demand.
const NOT = { 'U-HIRE': 'Hiring does not show dissatisfaction with the current calling or digital solution.', 'U-LAUNCH': 'A launch is not a conversion problem.', 'U-PARTNER': 'A technology partnership shows investment in a vendor, not a gap that RevRag fills.', 'U-ACQ': 'Growth in acquisition may raise stalled journeys but does not prove them.', 'U-CX': 'A stated CX priority shows intent, not which journey is weak.', 'U-EXPAND': 'New segments or languages create a need to serve them, not proof of unmet need.', 'P-CX': 'Complaints, ratings or audits are not a problem the company has acknowledged.', 'P-FRICTION': 'Shows friction exists, not its size or owner.', 'P-SERVICE': 'Shows servicing pressure, not that it is unsolved.' };
export const notProved = (e) => e.axis === 'AI' ? 'Launching AI does not mean the company needs RevRag; it may already cover the same use case.' : (e.s.trig && NOT[e.s.trig.id]) || (e.axis === 'PUSH' ? ((e.s.srcRel || 0) < 2 ? 'Anecdotal; not acknowledged by the company.' : 'Shows pressure, not budget or intent.') : 'An initiative shows investment appetite, not a problem.');
const evText = (e) => (e.s.title + ' ' + e.s.quote + ' ' + (e.s.fact || '')).toLowerCase();
const tag = (e) => `${e.axis === 'AI' ? 'EXISTING AI' : e.axis} ${e.strength}, ${e.hc}: ${e.s.title}${e.s.date ? ' (' + e.s.date + ')' : ''}${e.s.carried ? ' [carried from an earlier run]' : ''}`;
// NOT SEARCHED / NOT FOUND / NOT VERIFIED: three different statements about a gap.
export function searchStatus(coverage, hasEvidence) {
  const rows = coverage || [], ok = rows.filter((r) => !r.error && r.returned > 0);
  if (hasEvidence) return 'EVIDENCED';
  if (!rows.length || !ok.length) return 'NOT SEARCHED (no research category returned results this run)';
  return ok.some((r) => r.kept > 0) ? 'NOT FOUND (searched, nothing relevant was verified)' : 'NOT VERIFIED (results returned but none passed the company, date or quote checks)';
}
// Workflow map: starting framework, filled only with verified evidence.
export function workflowMap({ icp, all, coverage }) {
  const frame = FRAMES[icp && icp.id] || null;
  if (!frame) return { frame: null, rows: [], top: null };
  const rows = frame.map((st) => {
    const ev = all.filter((e) => st.rx.test(evText(e))), inc = CALLING.has(st.id) ? ev.filter((e) => e.s.vendor && /(call|collection|voice|telecall|outbound|dialler|disburs)/i.test(evText(e) + ' ' + (e.s.covers || ''))) : [];
    return { st, ev, inc, row: [st.name + (st.p === 1 ? ' (documented RevRag capability)' : ''), st.customer, st.company, st.inapp, st.calling, st.docs.map((d) => { const x = evById(d) || UNKNOWN.find((u) => u.id === d); return d + (x && x.status ? ' ' + x.status : x ? ' UNKNOWN' : ''); }).join(', '), (inc.length ? 'INCUMBENT named for this step: ' + [...new Set(inc.map((e) => e.s.vendor))].join(', ') + '. ' : '') + (ev.length ? ev.slice(0, 3).map(tag).join(' | ') : searchStatus(coverage, false) + ': no evidence for this step'), 'UNKNOWN: ' + st.unk] };
  });
  const SR = { STRONG: 0.3, MODERATE: 0.2, WEAK: 0.1 }, rank = (r) => { const real = r.ev.filter((e) => e.axis !== 'AI'); return (real.length ? 0 : 3) + r.st.p - Math.max(0, ...real.map((e) => SR[e.strength])) - (real.includes(all[0]) ? 0.5 : 0) + (r.inc.length ? 1.5 : 0); }; // a named incumbent on a calling step lowers its rank: RevRag would have to displace it // stages that hold the strongest evidence first, then documented capability
  const sorted = [...rows].sort((a, b) => rank(a) - rank(b));
  return { frame, rows: sorted.map((r) => r.row), top: sorted[0] };
}
// Potential business problems: evidenced ones first, each with its class and what it does not prove.
export function businessProblems({ all, top }) {
  const rows = all.filter((e) => e.axis !== 'AI').slice(0, 6).map((e) => [e.hc, (e.s.trig && e.s.trig.why) || e.s.title, `${tag(e)}. Source: ${e.s.srcType}`, notProved(e)]);
  const seen = new Set(); for (let i = rows.length - 1; i >= 0; i--) { if (seen.has(rows[i][1])) rows.splice(i, 1); else seen.add(rows[i][1]); } // the same implication from two signals is shown once
  if (top) rows.push(['INFERRED OPPORTUNITY', `Customers may need help at "${top.st.name}" (${top.st.customer.toLowerCase()}).`, 'Workflow framework for this segment, not a finding about this company.', 'Nothing about this company is shown; the first call must establish whether this step is a problem.']);
  return rows;
}
const covers = (ai, rx) => ai.some((e) => rx.test(evText(e) + ' ' + (e.s.covers || '')));
export function rightToWin({ company, icp, icpOn, sp, combined, aiA, vendors, appEvidence, all, altFit }) {
  const rel = combined ? combined.rel : (all[0] || {}).rel || (icpOn ? 'both' : 'unclear'), ids = rel === 'in-app' ? ['E2', 'E17', 'E4'] : rel === 'calling' ? ['E3', 'E12'] : ['E2', 'E17', 'E3', 'E12'];
  const verified = ids.map(evById).filter((x) => x && x.status === 'VERIFIED'), claims = [...(icp && icp.id === 'lender' ? ['E10'] : icp && icp.id === 'wealth' ? ['E9'] : [])].map(evById).filter(Boolean);
  const callCov = covers(sp.ai, /(call|voice|collections|telecall|outbound|dialler)/), appCov = covers(sp.ai, /(in-app|\bapp\b|assistant|onboarding|journey|chat)/);
  const best = all[0];
  return [
    ['Why would this company consider RevRag?', best ? `${best.hc}: ${best.s.title}${best.s.date ? ' (' + best.s.date + ')' : ''}. ${(best.s.trig && best.s.trig.why) || ''} This is a reason to investigate, not evidence of intent.` : icpOn ? `Segment hypothesis only (${icp.name}); no company-specific evidence yet.` : 'No evidenced reason; not an established ICP.'],
    ['Which RevRag capability is relevant?', capabilityText(rel) + '. Documented: ' + (verified.map((v) => v.id + ' ' + v.claim).join('; ') || 'see product docs')],
    ['Vendor-reported results (not independently verified)', claims.length ? claims.map((c) => `${c.id} ${c.claim} [${c.status}]`).join('; ') : 'None for this segment' + (icp && icp.id === 'insurer' ? ' (UNKNOWN U5: no insurer case study found)' : '') + '. Independent ROI is UNKNOWN (U3).'],
    ['Alternatives it may use today', (vendors.length ? 'Named in a quoted source: ' + vendors.join(', ') + '. ' : '') + (icp && icp.alts ? 'Generic alternatives (HYPOTHESES): ' + icp.alts.map((a) => a.name).join('; ') + '.' : 'Unknown.')],
    ['Does it appear to have an internal AI solution?', aiA.level + '. ' + aiA.note],
    ['Does an existing deployment overlap?', sp.ai.length ? `Calling or collections coverage: ${callCov ? 'YES, per the sources' : 'not shown'}. In-app or chat coverage: ${appCov ? 'YES, per the sources' : 'not shown'}. Judged from quotes only; the first call must confirm.` : 'No existing deployment evidenced. Unknown whether one exists.'],
    ['Complement or replace?', callCov && !appCov ? 'Complement: RevRag\'s in-app agent acts inside the journey before the customer leaves (E11, VERIFIED vendor statement), and RevRag itself says many teams run calling and in-app together (E12).' : appCov ? 'Possible overlap with an in-app assistant. Investigate what it does not cover (languages E13 is a vendor CLAIM, screen actions E2, hand-off to humans) before claiming any advantage.' : 'No existing solution evidenced: greenfield, or simply not public. Do not assume either.'],
    ['What would make RevRag a poor fit?', [!appEvidence && 'no consumer app evidenced (an owned app is a prerequisite for the in-app agent, E4)', appCov && 'a capable in-app assistant already covering the same journeys', !icpOn && 'segment is not an established ICP', 'no accessible owner of the journey'].filter(Boolean).join('; ') + '.'],
    ['Competitive superiority', 'NOT CLAIMED. No independent evidence that RevRag outperforms any named vendor; the rival comparison (E16) is RevRag-authored.' + (altFit && altFit.length ? ' Other relevance: ' + altFit.map((a) => a.role).join(' / ') + '.' : '')],
  ];
}
export function discoveryQuestions({ top, best, aiA, sp, icpOn }) {
  const q = [];
  if (!icpOn && !top) return ['Is there a role for RevRag here as a technology partner, delivery partner or ecosystem partner, rather than as a customer?', 'Which of your financial-institution clients are building customer-facing AI agents where an in-app and calling voice layer could complement your delivery?'];
  if (best) q.push(`Following "${best.s.title}": in ${top ? top.st.name : 'the customer journey'}, where do customers need the most assistance before they finish, and how is that help given today (in-app, calls, branch)?`);
  else if (top) q.push(`In ${top.st.name}, where do customers need the most assistance before they finish, and who owns that number?`);
  if (top) q.push(`What share of customers who reach ${top.st.name} do not complete it, and what happens to them next?`);
  if (aiA.level !== 'NONE FOUND') q.push('You already use automation in customer interactions: which journeys, languages or hand-offs does it not cover today?');
  if (sp.ai.length && sp.ai.some((e) => /(call|voice|collections|telecall)/i.test(evText(e)))) q.push('How is the calling workflow divided by stage (early delinquency, onboarding follow-up, renewals), and which stage is least covered?');
  q.push(icpOn ? 'Who would own a pilot on one journey, and what would they need to see to take a meeting with an in-app and calling AI vendor?' : 'Is there a role for RevRag here as a customer, a technology partner or an ecosystem partner?');
  return q;
}
export function risks({ icpOn, appEvidence, aiA, all, entityOk, carried, contr, found, hasOutdated }) {
  return [
    'UNKNOWN: budget, procurement process, current vendors, and whether any evaluation is under way.',
    !icpOn && 'DISQUALIFICATION RISK: not an established ICP.', !appEvidence && 'No consumer app evidenced: in-app agent fit is unconfirmed (SDK prerequisite, E4).',
    aiA.level.startsWith('OVERLAPS') && 'Existing customer-facing AI may cover the same journeys.', !all.some((e) => e.hc === 'OBSERVED PROBLEM' || e.hc === 'BUYING INTENT') && 'No observed problem and no buying intent: every opportunity here is a hypothesis.',
    all.length && all.every((e) => /job posting/.test(e.s.srcType || '')) && 'All evidence is hiring posts, which do not show a problem.', carried > 0 && `${carried} earlier verified item(s) were not rediscovered this run; they are kept and should be revalidated.`,
    ...contr, !entityOk && 'Entity not confirmed.', Object.values(found).filter(Boolean).length < 2 && 'Buying committee thinly mapped (fewer than 2 verified roles).', hasOutdated && 'Some evidence is older than 18 months and is shown but not scored.',
  ].filter(Boolean);
}
// One compact object per account for the portfolio and for the "should sales spend time now" call.
export function accountView({ icpOn, icpScore, mode, asmt, sp, aiA, all, top, first, found, qualityFirst, combined, partner }) {
  const best = all.find((e) => e.hc === 'OBSERVED PROBLEM' || e.hc === 'BUYING INTENT') || all.find((e) => e.strength !== 'WEAK') || all[0];
  const n = Object.values(found).filter(Boolean).length;
  const accessibility = !first ? 'LOW (no verified stakeholder)' : n >= 3 && /(company|annual|newsroom|exchange|press)/i.test(qualityFirst || '') ? 'HIGH' : n >= 2 ? 'MEDIUM' : 'LOW';
  const evidenceBacked = icpOn && asmt.evidenceBacked && all.some((e) => (e.hc === 'OBSERVED PROBLEM' || e.hc === 'BUYING INTENT') && (e.s.age == null || e.s.age <= 180) && (e.s.state == null || e.s.state === 'FULLY VERIFIED'));
  const discovery = icpOn && all.some((e) => e.strength !== 'WEAK');
  const fv = all.filter((e) => e.s.state === 'FULLY VERIFIED' || e.s.state == null), confidence = fv.some((e) => e.hc === 'OBSERVED PROBLEM' || e.hc === 'BUYING INTENT') ? 'HIGH' : fv.filter((e) => e.strength !== 'WEAK').length >= 2 ? 'MEDIUM' : all.length ? 'LOW-MEDIUM' : 'LOW'; // historical or truncated evidence never raises confidence
  return {
    useCase: partner ? 'Partner or ecosystem (hypothesis)' : top ? top.st.name + ' (' + capabilityText(best ? best.rel : 'both').split(' (')[0] + ')' : 'Not established',
    evidence: partner ? 'The sources show the company acting as a vendor to financial institutions; no evidence it buys a customer-facing agent' : best ? `${best.hc}: ${best.s.title}` : 'None company-specific', uncertainty: partner ? 'Whether a partner or channel role exists and who would own it' : !best ? 'Whether any problem or initiative exists' : best.axis === 'PULL' ? 'Whether the initiative has a customer-journey problem RevRag can address' : 'Whether the problem is large and owned',
    capability: best ? best.rel : icpOn ? 'both' : 'unclear', buyingIntent: all.some((e) => e.hc === 'BUYING INTENT') ? 'EVIDENCED' : 'NOT EVIDENCED', aiOverlap: aiA.level, accessibility, confidence,
    strategic: !!icpOn, discovery, evidenceBacked, deprioritise: !icpOn || (!discovery && asmt.score < 35),
    attention: evidenceBacked ? 'NOW (evidence-backed)' : discovery ? 'DISCOVERY CALL (exploratory)' : icpOn ? 'WATCH (fit but no timely evidence)' : partner ? 'PARTNER CONVERSATION ONLY' : 'NO',
  };
}
// Six separate questions, never one blended score. Each is rated on its own basis.
const L3 = (x, hi, mid) => (x >= hi ? 'HIGH' : x >= mid ? 'MEDIUM' : 'LOW');
export function components({ icpOn, icpScore, icp, iok, appEvidence, entityOk, all, accessibility, confidence, nFound }) {
  const best = all[0], pulls = all.filter((e) => e.axis === 'PULL'), tm = pulls.find((e) => e.strength !== 'WEAK');
  const fit = !icp ? ['NONE', 'No ICP matched this company.'] : !icpOn ? ['LOW', 'Segment is adjacent, not an established ICP.'] : [iok && appEvidence && entityOk ? 'HIGH' : iok ? 'MEDIUM' : 'LOW', `Verified description: ${iok ? 'yes' : 'no'}; consumer app: ${appEvidence ? 'evidenced' : 'not evidenced'}; entity: ${entityOk ? 'confirmed' : 'not confirmed'}.`];
  const opp = !best ? ['NONE', 'No evidenced problem; the workflow is a framework hypothesis.'] : [best.hc === 'OBSERVED PROBLEM' || best.hc === 'BUYING INTENT' ? 'HIGH' : best.hc === 'EVIDENCED PRESSURE' ? 'MEDIUM' : 'LOW', `Best evidence is ${best.hc}: ${best.s.title}.`];
  const tim = !tm ? ['NONE', pulls.length ? 'Only weak initiatives.' : 'No current initiative evidenced.'] : [tm.strength === 'STRONG' && tm.s.age != null && tm.s.age <= 90 ? 'HIGH' : tm.s.age != null && tm.s.age <= 180 ? 'MEDIUM' : 'LOW', `${tm.strength} initiative: ${tm.s.title}${tm.s.age != null ? ', ' + tm.s.age + ' days old' : ', date unverified'}.`];
  return [
    ['ICP attractiveness (the segment)', icpOn ? L3(icpScore, 70, 50) : 'LOW', icpOn ? `${icpScore}/100 for the segment from the evidence register. Says nothing about this company.` : 'Not an established segment.'],
    ['Account fit (this company)', ...fit], ['Opportunity strength (the problem)', ...opp], ['Timing (current initiative)', ...tim],
    ['Access (stakeholders)', accessibility.split(' ')[0], `${nFound} of 4 committee roles verified.`], ['Evidence confidence (research quality)', confidence, 'Only live-verified evidence with a complete quotation raises this; historical or truncated items do not.'],
  ];
}
// Concise commercial brief. The model may only rephrase the facts it is given: any number or capitalised name it adds that is not in the facts is rejected and the code-built sentence is used instead.
const ALLOW = new Set(['RevRag', 'India', 'Indian', 'AI', 'KYC', 'SDK', 'UPI', 'NBFC', 'EMI', 'FD', 'IPO', 'App', 'Head', 'Chief', 'Senior', 'Vice', 'President', 'Director', 'Manager', 'Officer', 'Operations', 'Customer', 'Digital', 'Product', 'Collections', 'Service', 'Care', 'Experience']);
export function grounded(text, facts) {
  const f = String(facts).toLowerCase();
  for (const n of String(text).match(/\d[\d,.]*/g) || []) if (!f.includes(n.replace(/[.,]$/, ''))) return false;
  for (const sent of String(text).split(/(?<=[.!?])\s+/)) for (const w of sent.split(/\s+/).slice(1)) { const t = w.replace(/[^A-Za-z&-]/g, ''); if (/^[A-Z][a-z]{2,}/.test(t) && !ALLOW.has(t) && !f.includes(t.toLowerCase())) return false; }
  return true;
}
export const BRIEF_KEYS = [['business', '1. What the company does and how the business works'], ['workflows', '2. Most relevant customer-facing workflows'], ['opportunity', '3. Strongest potential RevRag opportunity'], ['why', '4. Why the opportunity exists'], ['evidence', '5. What evidence supports it'], ['capability', '6. Which RevRag capability fits'], ['approach', '7. Who to approach and why'], ['question', '8. First discovery question'], ['objection', '9. Biggest objection or competitive risk'], ['decision', '10. What would make us pursue or reject it']];
export const BRIEF_SCHEMA = { type: 'object', required: BRIEF_KEYS.map((k) => k[0]), properties: Object.fromEntries(BRIEF_KEYS.map((k) => [k[0], { type: 'string' }])) };
export const briefPrompt = (facts) => `Write a commercial brief for a RevRag salesperson about one account, as ten fields. Use ONLY the facts below. Rules: at most two short sentences per field; plain words; no marketing language; do not add any number, name, event or claim that is not in the facts; say "hypothesis" or "unknown" where the facts do; never claim the company has a problem unless a fact says so; mention an existing vendor or AI system where the facts name one; for "question", write one specific question that refers to a concrete fact (a launch, a vendor, a workflow step) and could start a business conversation; for "decision", give one concrete condition to pursue and one to reject.\n\nFACTS:\n${JSON.stringify(facts)}`;
