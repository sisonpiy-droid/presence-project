// RevRag business intelligence: what the company sells, with an evidence register, three defensible ICPs, right to win,
// buying inflection points, alternatives and a transparent attractiveness score.
// NAMING: the hackathon brief, the vendor's site (revrag.ai) and the project docs all say "RevRag" / "RevRag AI". "RevRoll" appears
// nowhere in the project context; MagicRoll is a different sponsor. We use RevRag and do not assume RevRoll is the same entity.
// Evidence types: every quote below was copied from the live page on 10 Dec 2026 (see scripts/verify-evidence.mjs).
// Status words: VERIFIED = the source says it. CLAIM = vendor-published result, not independently verified.
// INFERENCE = our interpretation of evidence. HYPOTHESIS = proposition to validate. UNKNOWN = not enough evidence.
const S = 'https://www.revrag.ai/', D = 'https://docs.revrag.ai/';
export const EVIDENCE = [
  { id: 'E1', claim: 'RevRag builds AI voice agents for banking, lending, insurance and wealth apps', quote: 'RevRag builds AI voice agents for banking, lending, insurance, and wealth apps.', url: D + 'general/introduction', type: 'vendor docs', status: 'VERIFIED', confidence: 'high' },
  { id: 'E2', claim: 'The in-app agent knows which screen the user is on and can act on it (SDK-dependent)', quote: "the agent talks with users by voice and knows which screen they're on. On supported SDKs, it can also act on the screen (tapping, typing, and scrolling)", url: D + 'general/introduction', type: 'vendor docs', status: 'VERIFIED', confidence: 'high' },
  { id: 'E3', claim: 'A separate calling agent places outbound calls for recovery, renewal and activation', quote: 'to recover an abandoned loan application, renew an insurance policy, or activate a new credit card', url: D + 'general/introduction', type: 'vendor docs', status: 'VERIFIED', confidence: 'high' },
  { id: 'E4', claim: 'Integration is an SDK in the customer\'s own mobile or web app (an owned app is a prerequisite for the in-app agent)', quote: 'Add a voice agent to your mobile or web app with an SDK for React Native, Flutter, Android, iOS, React, or Angular.', url: D + 'general/introduction', type: 'vendor docs', status: 'VERIFIED', confidence: 'high' },
  { id: 'E5', claim: 'Pricing is an enterprise agreement on monthly active users and number of agents, shared after a scoping call (no public prices)', quote: 'Enterprise agreement priced on monthly active users and the number of agents deployed.', url: S + 'compare', type: 'vendor site', status: 'VERIFIED', confidence: 'high' },
  { id: 'E6', claim: 'Deploys inside the customer\'s VPC so conversation data stays in their perimeter (vendor statement)', quote: 'RevRag AI deploys inside your own VPC, so conversation data stays within your perimeter.', url: S + 'compare', type: 'vendor site', status: 'CLAIM', confidence: 'medium' },
  { id: 'E7', claim: 'Forward-deployed engineers build against the customer\'s journeys; first agent live in weeks (vendor statement)', quote: 'Our forward deployed engineers build against your real journeys rather than handing over a console, so the first agent is usually live in weeks.', url: S + 'compare', type: 'vendor site', status: 'CLAIM', confidence: 'medium' },
  { id: 'E8', claim: 'Holds SOC 2 Type II and ISO 27001 certifications (per its own docs)', quote: 'SOC 2 Type II: Our systems and processes have been audited against the Trust Services Criteria', url: D + 'trust-security/compliance-certification', type: 'vendor docs', status: 'CLAIM', confidence: 'medium' },
  { id: 'E9', claim: 'Motilal Oswal (Teji Mandi) case: +12% plan conversions on the payment page (vendor-published)', quote: 'lifting plan conversions by 12% and roughly doubling query connectivity on the page', url: S + 'resources/case-studies/motilal-oswal', type: 'vendor case study', status: 'CLAIM', confidence: 'medium' },
  { id: 'E10', claim: 'RING by Kissht case: 60% of borrowers who engage with the agent move forward (vendor-published)', quote: '60% of borrowers who engage with it move forward with their application', url: S + 'resources/case-studies/ring-by-kissht', type: 'vendor case study', status: 'CLAIM', confidence: 'medium' },
  { id: 'E11', claim: 'Positioning: most vendors act after the customer leaves; RevRag acts inside the app', quote: 'Most of this market automates the call after the customer leaves. We fix the journey inside your app.', url: S + 'compare', type: 'vendor site', status: 'VERIFIED', confidence: 'high' },
  { id: 'E12', claim: 'RevRag itself says in-app and calling agents solve different halves of the funnel and many teams run both (not a pure replacement)', quote: 'Outbound calling and in-app agents solve different halves of the funnel, and plenty of teams run both.', url: S + 'compare', type: 'vendor site', status: 'VERIFIED', confidence: 'high' },
  { id: 'E13', claim: 'Voice and chat in 22+ languages with mid-sentence switching (vendor statement)', quote: 'Voice and chat across 22+ languages with mid-sentence code-switching', url: S + 'compare', type: 'vendor site', status: 'CLAIM', confidence: 'medium' },
  { id: 'E14', claim: 'Scale claims: 25+ enterprises, 10M+ users assisted (vendor statement; an aggregator reports 45+ customers, conflicting)', quote: '25+ Enterprises 10M+ Users assisted 98% Resolution rate', url: S + 'about', type: 'vendor site', status: 'CLAIM', confidence: 'low' },
  { id: 'E15', claim: 'Insurance and banking use cases are listed (policy purchase, renewals, claims; account opening, UPI/FD adoption)', quote: 'Policy purchase guidance - Plan comparison & recommendation - Renewal reminders & completion - Claims filing assistance', url: S + 'solutions', type: 'vendor site', status: 'VERIFIED', confidence: 'medium' },
  { id: 'E16', claim: 'A rival comparison page lists Retell at $0.07-$0.31 per minute (RevRag-authored, not independently verified)', quote: '$0.07 to $0.31 per minute', url: S + 'compare', type: 'vendor-authored comparison', status: 'CLAIM', confidence: 'low' },
  { id: 'E17', claim: 'Detects friction (rage taps, hesitation, idle time) on KYC and application screens and steps in', quote: 'Detect hesitation, rage taps, and idle time on KYC and application screens in real time', url: S, type: 'vendor site', status: 'VERIFIED', confidence: 'high' },
];
export const UNKNOWN = [
  { id: 'U1', claim: 'Typical contract value, price per MAU, and public unit economics', why: 'The pricing page shows no prices; only "after a scoping call".' },
  { id: 'U2', claim: 'Exact number of paying customers and which named logos are live (site says 25+; an aggregator says 45+)', why: 'Sources conflict; only Motilal Oswal and RING by Kissht have public case studies on revrag.ai.' },
  { id: 'U3', claim: 'Independently verified ROI for any customer', why: 'Case-study numbers are vendor-published.' },
  { id: 'U4', claim: 'A named collections customer with measured recovery results', why: 'Docs and the compare page list recovery/collections as use cases, but no collections case study was found.' },
  { id: 'U5', claim: 'A named insurer customer', why: 'Insurance capabilities are documented; no insurer case study or named insurer customer was found.' },
];
export const NAMING = 'Canonical name: RevRag AI (revrag.ai), as in the hackathon brief and project docs. "RevRoll" is not in any project source and is not assumed to be the same entity. MagicRoll is a different sponsor.';
export const PRODUCT = 'RevRag AI builds AI agents for BFSI apps (revrag.ai): an in-app agent that knows which screen the user is on, talks by voice in 22+ languages and, on supported SDKs, can act on the screen (onboarding, KYC, applications); and a calling agent for outbound campaigns such as abandoned-application recovery, policy renewal and card activation. Integrates by SDK / API; deploys in the customer\'s VPC; forward-deployed engineers build with the customer; enterprise agreement priced on monthly active users and agents. (from revrag.ai, 10 Dec 2026; confirm details before sending anything)';

export const CRITERIA = [['fit', 'Product fit', 0.20], ['demand', 'Evidence of customer demand', 0.20], ['pain', 'Operational pain', 0.15], ['signals', 'Buying-signal availability', 0.10], ['commercial', 'Commercial attractiveness', 0.15], ['diff', 'Competitive differentiation', 0.10], ['feasibility', 'Implementation feasibility', 0.10]];
const sc = (fit, demand, pain, signals, commercial, diff, feasibility, why) => ({ fit, demand, pain, signals, commercial, diff, feasibility, why });

export const ICPS = [
  { id: 'lender', name: 'Digital lenders and NBFCs with a consumer app', established: true,
    def: { industry: 'Lending: NBFCs, digital lenders, loan marketplaces, card issuers', scale: 'Consumer app with material monthly active users and a loan or card journey with KYC, offer comparison and application steps', geography: 'India first (22+ languages, RBI context)', model: 'Acquire borrowers through an app and convert them through a multi-step journey', departments: 'Digital product, growth, customer experience, collections and operations', characteristics: 'Drop-off at KYC, document upload and offer comparison; high cost of reaching users after they leave the app', tech: 'Owns a mobile or web app that can embed an SDK (prerequisite, E4)', committee: 'Economic: CBO / CDO / COO. Champion: Head of digital product, growth or customer experience. Technical: CTO / head of engineering. Risk: compliance officer / CISO / DPO' },
    rtw: { proven: ['E10', 'E17', 'E2', 'E3'], hypotheses: ['In-app intervention at the exact stalled field recovers more applications than after-the-fact calls (supported only by RevRag-authored comparisons and one vendor case study)', 'Procurement can be shortened by the VPC and certification pack (E6, E8)'] },
    aha: { trigger: 'Acquisition pushes through the app are leaking at KYC / application / offer steps, or the company publicly commits to an AI-led customer experience', urgency: 'Every stalled application is paid-for demand lost; the loss is visible in funnel numbers the digital team already tracks', pain_first: 'champion', budget: 'economic', signal_sources: 'Earnings calls, annual reports, press on app and product launches, AI programme announcements, RBI digital-lending directions, hiring for digital product and contact-centre roles', timely: 'A funded digital or AI programme in the last 12 months means a budget and a mandate exist' },
    triggers: [
      { id: 'L1', name: 'App-led acquisition push or new loan/card product launched in the app', role: 'champion', why: 'Volume through the app rises and so does the number of stalled journeys; the digital product / growth owner feels it first.' },
      { id: 'L2', name: 'Public AI / agentic customer-experience programme', role: 'economic', why: 'A sponsored AI programme means budget and a mandate; the digital / business head owns it.' },
      { id: 'L3', name: 'Digital-lending regulation or compliance change affecting the app journey', role: 'risk', why: 'Compliance must sign off on any AI that touches the journey; early alignment removes the blocker.' },
      { id: 'L4', name: 'Contact-centre expansion or rising service / collections cost', role: 'champion', why: 'Cost pressure in service and collections points at deflection and recovery.' },
      { id: 'L5', name: 'Technology or platform modernisation announced', role: 'technical', why: 'A platform change is when an SDK integration is cheapest to add.' },
    ],
    angle: 'where applicants stall inside the app journey (KYC, document upload, offer comparison) and what finishing even a few more of them is worth',
    alts: [
      { name: 'Do nothing / existing funnel tooling and app analytics', how: 'Shows where users drop but does not talk to them', edge: 'Intervenes at the stalled step (E17)', evidence: ['E17'], status: 'CLAIM' },
      { name: 'Telephony-first voice agents (for example Retell, Vapi, Bolna, Ringg)', how: 'Call the user after they have left the journey', edge: 'RevRag says calling and in-app solve different halves and many teams run both (E12); its edge is acting inside the app (E11)', evidence: ['E11', 'E12', 'E16'], status: 'CLAIM (RevRag-authored comparison, unverified)' },
      { name: 'Build in-house', how: 'Internal team builds a screen-aware agent', edge: 'UNKNOWN: no evidence on build cost vs buy; forward-deployed engineers are the vendor\'s answer (E7)', evidence: ['E7'], status: 'HYPOTHESIS' },
    ],
    scores: sc(5, 4, 4, 4, 4, 3, 3, 'Strongest fit: documented KYC/application journeys (E17), a named lender case (E10, vendor-published), and the most observable public signals.') },
  { id: 'wealth', name: 'Wealth, broking and investment apps', established: true,
    def: { industry: 'Broking, wealth management, mutual-fund and investment platforms', scale: 'Consumer or investor platform with a paid plan, subscription or onboarding funnel', geography: 'India first', model: 'Convert research or investing interest into paid plans and funded accounts', departments: 'Digital product, growth, investor support', characteristics: 'Questions at the payment or onboarding step go unanswered and intent fades', tech: 'Owns a web or mobile platform with a payment or plan page', committee: 'Economic: CBO / head of digital. Champion: head of growth or investor experience. Technical: CTO. Risk: compliance officer' },
    rtw: { proven: ['E9'], hypotheses: ['The payment-page question-resolution result generalises beyond one platform (single vendor-published case)', 'Investor-onboarding KYC friction mirrors lending (HYPOTHESIS, no wealth KYC case found)'] },
    aha: { trigger: 'A paid plan, tiered subscription or new investing product launches and conversion at the payment step is the bottleneck', urgency: 'Intent is highest at the payment page and fades within a day', pain_first: 'champion', budget: 'economic', signal_sources: 'Product launch press, pricing and plan pages, app-store updates, market-volatility surges in investor queries', timely: 'A new paid tier or platform launch' },
    triggers: [
      { id: 'W1', name: 'Launch of a paid or tiered plan, or a new investing platform', role: 'champion', why: 'Conversion at the payment page becomes the growth owner\'s number.' },
      { id: 'W2', name: 'Public AI / agentic programme', role: 'economic', why: 'Sponsored AI programme with a digital owner and budget.' },
      { id: 'W3', name: 'Regulatory change affecting investor onboarding or advice', role: 'risk', why: 'Compliance review is required before any AI guides investors.' },
    ],
    angle: 'unanswered questions at the plan or payment step, and what resolving them in real time is worth',
    alts: [
      { name: 'Support tickets, email or chat queues', how: 'Answers arrive after hours or days', edge: 'Motilal case: resolution time 1-2 days to real time (E9, vendor-published)', evidence: ['E9'], status: 'CLAIM' },
      { name: 'Generic website chatbots', how: 'Wait for the user to ask', edge: 'RevRag says an in-app agent watches for friction and opens the conversation (vendor statement)', evidence: ['E11'], status: 'CLAIM' },
      { name: 'Build in-house', how: 'Internal team', edge: 'UNKNOWN', evidence: [], status: 'HYPOTHESIS' },
    ],
    scores: sc(4, 3, 3, 3, 3, 3, 4, 'One named case (E9, vendor-published) and an easy surface (the payment page), but thin evidence and unknown commercial size.') },
  { id: 'insurer', name: 'Insurers and insurance distribution apps', established: true,
    def: { industry: 'Life, health and general insurers; insurance marketplaces and aggregators', scale: 'Consumer app or portal with policy purchase, renewal and claims journeys', geography: 'India first', model: 'Sell, renew and service policies digitally', departments: 'Digital, renewals and retention, claims and customer service', characteristics: 'Renewal lapses, complex plan comparison, claims anxiety', tech: 'Owns an app or portal; legacy policy-admin systems are likely', committee: 'Economic: CDO / chief distribution or customer officer. Champion: head of renewals or customer service. Technical: CTO / CIO. Risk: compliance officer / DPO' },
    rtw: { proven: ['E15', 'E3'], hypotheses: ['Renewal-recovery calling and in-app plan guidance convert better than manual nudges (no named insurer proof, U5)'] },
    aha: { trigger: 'Renewal season or lapse pressure, or a push to sell and service policies digitally', urgency: 'Lapsed policies and abandoned purchases are direct revenue loss on a known calendar', pain_first: 'champion', budget: 'economic', signal_sources: 'Press on digital-first launches, renewal and persistency commentary, IRDAI circulars, AI announcements', timely: 'Before a renewal peak or after a digital launch' },
    triggers: [
      { id: 'I1', name: 'Digital policy-purchase or renewal push', role: 'champion', why: 'Renewals and retention owners feel lapse pressure first.' },
      { id: 'I2', name: 'Public AI / agentic programme', role: 'economic', why: 'Sponsored programme with budget.' },
      { id: 'I3', name: 'Regulatory change (IRDAI) affecting digital sales or claims', role: 'risk', why: 'Compliance must approve AI in sales and claims journeys.' },
    ],
    angle: 'where buyers abandon plan comparison or renewal, and what recovering renewals is worth',
    alts: [
      { name: 'Call-centre renewal reminders', how: 'Manual or dialler outreach', edge: 'Calling agent documented for policy renewal (E3); no named insurer result (U5)', evidence: ['E3'], status: 'HYPOTHESIS' },
      { name: 'Telephony-first voice vendors', how: 'Calls only', edge: 'See E11 / E12 (RevRag-authored)', evidence: ['E11', 'E12'], status: 'CLAIM' },
      { name: 'Do nothing / build in-house', how: 'Status quo', edge: 'UNKNOWN', evidence: [], status: 'HYPOTHESIS' },
    ],
    scores: sc(4, 2, 3, 3, 4, 3, 2, 'Capability is documented (E15) but there is no named insurer proof (U5), and claims and policy-admin integration is heavier.') },
  { id: 'bank', name: 'Large universal banks with consumer apps', established: false,
    def: { industry: 'Universal and commercial banks', scale: 'Very large consumer base', geography: 'India', model: 'Retail banking', departments: 'Digital banking, contact centre, risk', characteristics: 'Long procurement and heavy compliance review', tech: 'Large legacy estates', committee: 'Not defined: no documented proof to build it on' },
    rtw: { proven: ['E15'], hypotheses: ['Account-opening and feature-adoption journeys could fit (listed capability only)'] },
    aha: { trigger: 'UNKNOWN: no evidence yet', urgency: 'UNKNOWN', pain_first: 'champion', budget: 'economic', signal_sources: 'UNKNOWN', timely: 'UNKNOWN' }, triggers: [],
    angle: 'journey friction in digital account opening', alts: [],
    scores: sc(3, 1, 3, 4, 5, 2, 1, 'Considered and NOT selected: large upside but no documented customer proof, the longest procurement, and the heaviest compliance review.') },
];
import { DEEP } from './revrag-deep.js';
for (const i of ICPS) Object.assign(i, DEEP[i.id]); // sub-segments, qualifiers, disqualifiers, triggers, right-to-win framework
export const icpById = (id) => ICPS.find((i) => i.id === id);
export const evById = (id) => EVIDENCE.find((e) => e.id === id);
export function scoreIcp(icp) {
  const parts = CRITERIA.map(([k, name, w]) => ({ key: k, name, weight: w, score: icp.scores[k], points: +(w * icp.scores[k] / 5 * 100).toFixed(1) }));
  return { total: Math.round(parts.reduce((a, p) => a + p.points, 0)), parts };
}
export const ranked = () => ICPS.map((i) => ({ icp: i, ...scoreIcp(i) })).sort((a, b) => b.total - a.total);

// Classification gate. The model proposes an ICP; code accepts it only if the verified business description supports it.
const RX = {
  lender: /\b(nbfc|non-banking|lender|lending|loans?|consumer finance|housing finance|microfinance|credit cards?|buy now pay later|bnpl)\b/i,
  wealth: /\b(broking|broker|stock ?broker|wealth management|mutual funds?|securities|investment platform|trading platform|asset management)\b/i,
  insurer: /\b(insurer|insurance|insurtech|policybazaar|assurance)\b/i,
};
const BANK = /\b(universal|commercial|scheduled|private[- ]sector|public[- ]sector|retail) bank\b|\bbank (limited|ltd)\b|\bbank\b(?!ing)/i;
export function classifyIcp(pick, description) {
  const d = String(description || '');
  const d2 = d.replace(/non-banking( financial)?/gi, ' ').replace(/reserve bank( of india)?/gi, ' ').replace(/banking licen[cs]e/gi, ' '); // regulator and licence words do not make a company a bank
  const isBank = BANK.test(d2);
  if (!d.trim() || !pick || pick === 'none') return { id: 'none', why: 'No verified business description, or the model found no match. Not force-fitted.' };
  if (isBank && pick !== 'bank') return { id: 'bank', why: 'The verified description says it is a bank, which is considered but not an established RevRag ICP (no documented proof, longest procurement).' };
  if (pick === 'bank') return isBank ? { id: 'bank', why: 'Verified as a bank: adjacent, not an established ICP.' } : { id: 'none', why: 'Model said bank but the description does not support it.' };
  if (!RX[pick]) return { id: 'none', why: 'Unknown ICP id.' };
  if (!RX[pick].test(d)) return { id: 'none', why: `The verified description does not support the "${pick}" ICP, so it is not force-fitted.` };
  const other = Object.keys(RX).filter((k) => k !== pick && RX[k].test(d));
  return { id: pick, why: 'The verified description matches the ICP definition.' + (other.length ? ` It also mentions ${other.join(', ')}; the model's pick was kept, review if that is wrong.` : '') };
}
// Role fit: a real, sourced person is not automatically in the right role.
const ROLE_RX = {
  economic: /\b(chief (digital|customer|business|operating|executive|marketing|growth|product|financial|experience)|coo|cbo|cdo|cmo|cxo|managing director|president|head of digital|business head|executive director|deputy chief)\b/i,
  champion: /\b(contact cent(re|er)|customer (service|experience|care|support|success)|collections?|operations|digital (product|channels)|product (head|manager|lead)|growth|retention|head of (product|digital)|service)\b/i,
  technical: /\b(technology|cto|cio|information officer|engineering|architect|platform|it head|head of it|digital technology)\b/i,
  risk: /\b(compliance|risk|security|ciso|privacy|data protection|dpo|audit|governance|legal)\b/i,
};
const SENIOR_NOT_CHAMPION = /\b(chief (executive|operating|financial|technology|risk|compliance|information)|ceo|coo|cfo|cto|cio|managing director|vice chairman|chairman)\b/i;
export function roleFit(title, role) {
  const t = String(title || '');
  if (!ROLE_RX[role]?.test(t)) return false;
  if (role === 'champion' && SENIOR_NOT_CHAMPION.test(t)) return false; // a C-suite officer is a budget holder, not the day-to-day owner
  return true;
}
export const bestRoleFor = (title, free) => free.find((r) => roleFit(title, r));
