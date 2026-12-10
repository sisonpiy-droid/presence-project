// ABM orchestrator v2: signal-driven account intelligence.
//   Loop A committee: research -> verify -> find missing role -> targeted retry -> re-verify
//   Loop B signals:   research -> verify quote + date -> map to stakeholder -> action
//   Loop C strategy:  strategist orders the play -> code enforces constraints -> critic -> one refine
//   Loop D memory:    store the run, diff against the last one, show what changed
// Rules: never invent a person, event or number; unfilled roles are flagged; every message is a draft for a human.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentLoop, writerCritic, verifyQuotes, pmap } from '../engine/loops.js';
import { BENCH, projectPlan } from '../lib/gtmplan.js';
import { buildSections } from '../lib/gtmsections.js';
import { provider } from '../lib/llm.js';
import { EVIDENCE, PRODUCT, ICPS, icpById, scoreIcp, classifyIcp, roleFit, bestRoleFor } from '../lib/revrag-intel.js';
import { accountStrategy } from '../lib/revrag-sections.js';
import { TOPICS, topicById, splitSignals, combine, aiAssessment, accountMode, assessAccount, capabilityText, AXIS_OF } from '../lib/signal-model.js';
import { discover, windowAround, namesCompany, extractPubDate, sourceType, supportedEventDate, DATE_OK } from '../lib/dated-sources.js';
import { whyNowChain, coverageRows, DISCOVERY } from '../lib/revrag-qualify.js';
import { mergeEvidence, contradictions, daysSince, REVALIDATE_DAYS, evidenceState, evKey } from '../lib/evidence-store.js';
import { loadReviews, QUESTIONS, VERDICTS } from '../lib/reviews.js';
import { workflowMap, businessProblems, rightToWin, discoveryQuestions, risks, accountView, notProved, ownerFit, components, grounded, BRIEF_KEYS, BRIEF_SCHEMA, briefPrompt } from '../lib/account-intel.js';
import { triggerMatch, classifySignal, dedupeSignals, assessStakeholder, qualify, buildGraph } from '../lib/revrag-qualify.js';

const PEOPLE_SCHEMA = { type: 'object', required: ['people'], properties: {
  people: { type: 'array', items: { type: 'object', required: ['name', 'title', 'quote', 'url'], properties: { name: { type: 'string' }, title: { type: 'string' }, quote: { type: 'string' }, url: { type: 'string' } } } },
  signals: { type: 'array', items: { type: 'object', required: ['person', 'claim', 'quote', 'url'], properties: { person: { type: 'string' }, claim: { type: 'string' }, quote: { type: 'string' }, url: { type: 'string' } } } },
  gaps: { type: 'array', items: { type: 'string' } } } };
const SIGNAL_SCHEMA = { type: 'object', required: ['signals'], properties: {
  signals: { type: 'array', items: { type: 'object', required: ['title', 'quote', 'url', 'category'], properties: { title: { type: 'string' }, what_happened: { type: 'string' }, quote: { type: 'string' }, url: { type: 'string' }, date: { type: 'string' }, event_date: { type: 'string' }, category: { type: 'string' }, trigger: { type: 'string' }, why_it_matters: { type: 'string' }, implication: { type: 'string' }, action: { type: 'string' } } } },
  gaps: { type: 'array', items: { type: 'string' } } } };
const EVENT_SCHEMA = { type: 'object', required: ['events'], properties: { events: { type: 'array', items: { type: 'object', required: ['cand', 'title', 'quote'], properties: { cand: { type: ['number', 'string'] }, topic: { type: 'string' }, vendor: { type: 'string' }, covers: { type: 'string' }, title: { type: 'string' }, quote: { type: 'string' }, event: { type: 'string' }, event_date: { type: 'string' }, category: { type: 'string' }, trigger: { type: 'string' }, why_it_matters: { type: 'string' }, implication: { type: 'string' }, action: { type: 'string' } } } } } };
const ALT_SCHEMA = { type: 'object', required: [], properties: { options: { type: 'array', items: { type: 'object', required: ['cand', 'role', 'quote'], properties: { cand: { type: ['number', 'string'] }, role: { type: 'string' }, reason: { type: 'string' }, quote: { type: 'string' } } } } } };
const PROFILE_SCHEMA = { type: 'object', required: ['profiles'], properties: { profiles: { type: 'array', items: { type: 'object', required: ['role', 'priorities', 'pain', 'how_to_win'], properties: { role: { type: 'string' }, priorities: { type: 'array', items: { type: 'string' } }, pain: { type: 'string' }, how_to_win: { type: 'string' } } } } } };
const MSG_SCHEMA = { type: 'object', required: ['messages', 'evidence_used'], properties: { messages: { type: 'array', items: { type: 'object', required: ['touch_id', 'body'], properties: { touch_id: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } } } }, evidence_used: { type: 'array', items: { type: 'string' } } } };
const STRAT_SCHEMA = { type: 'object', required: ['order'], properties: { order: { type: 'array', items: { type: 'object', required: ['touch_id', 'reason'], properties: { touch_id: { type: 'string' }, reason: { type: 'string' }, evidence: { type: 'array', items: { type: 'string' } } } } }, blocker_note: { type: 'string' } } };
const ICP_SCHEMA = { type: 'object', required: ['icp', 'quote', 'url'], properties: { icp: { type: 'string' }, business: { type: 'string' }, quote: { type: 'string' }, url: { type: 'string' }, app_quote: { type: 'string' }, app_url: { type: 'string' }, legal_name: { type: 'string' } } };
const CRITIC_SCHEMA = { type: 'object', required: ['issues'], properties: { issues: { type: 'array', items: { type: 'string' } } } };

const ROLES = [
  { id: 'economic', label: 'Economic Buyer', who: 'a CXO, Chief Digital Officer, Chief Customer Officer, COO or Head of Digital who owns the budget', hint: '"<company>" Chief Digital Officer / Head of Digital / Chief Customer Officer; annual report and stock-exchange leadership filings',
    alt: 'management team page, investor presentation, press release or interview quoting the executive, stock-exchange intimation',
    fill: 'Check the latest annual report and exchange filings for CXO names, or ask an existing RevRag BFSI customer for an intro to their Head of Digital.' },
  { id: 'champion', label: 'Champion', who: 'the Head of Contact Centre, Customer Service, Collections or Operations who would use the product daily', hint: '"<company>" head contact centre / customer experience / collections / operations',
    alt: 'LinkedIn profile of the customer-service, contact-centre or collections head; conference talk; news interview',
    fill: 'Look at the company\'s job posts for contact-centre or collections leaders, or ask a RevRag customer for a referral.' },
  { id: 'technical', label: 'Technical Evaluator', who: 'the CTO, CIO, Head of Technology, or an architecture or engineering lead for the customer app or telephony', hint: '"<company>" CTO / CIO / head of technology / engineering lead',
    alt: 'CTO or CIO appointment news, engineering blog, tech-conference speaker bio, LinkedIn profile, the company leadership or management page, a stock-exchange filing on senior management personnel, hiring posts naming the head of engineering',
    fill: 'Check the company\'s engineering blog, conference talks or tech job posts for the engineering lead.' },
  { id: 'risk', label: 'Risk / Compliance', who: 'the Chief Compliance Officer, CISO, Chief Risk Officer or Data Protection Officer', hint: '"<company>" chief compliance officer / CISO / chief risk officer / data protection officer; exchange filings often name the compliance officer',
    alt: 'stock-exchange filing naming the compliance officer or CISO, annual report corporate-governance section, regulator disclosures',
    fill: 'Exchange filings and annual reports usually name the compliance officer; for the CISO ask a RevRag customer for a referral.' },
];
const RLABEL = Object.fromEntries(ROLES.map((r) => [r.id, r.label]));
// Which stakeholder a kind of signal speaks to, and why. Fixed in code so the mapping is auditable.
const CAT = {
  expansion: ['champion', 'Operational growth lands on the contact-centre / operations owner first.'],
  cx: ['champion', 'Customer-experience work is owned by the service and contact-centre head.'],
  digital: ['economic', 'Digital programmes are funded and sponsored at CXO / digital-head level.'],
  ai: ['economic', 'AI adoption is a budget and strategy decision for the digital or business head.'],
  leadership: ['economic', 'New leaders re-open vendor decisions in their first months.'],
  partnership: ['economic', 'Strategic partnerships signal budget and appetite for external vendors.'],
  tech: ['technical', 'Technology investment is evaluated by the CTO / engineering lead.'],
  regulatory: ['risk', 'Regulatory change is owned by compliance and risk.'],
};

const norm = (s) => String(s || '').toLowerCase().replace(/[‘’“”"'`]/g, '').replace(/\s+/g, ' ').trim();
const STOP = new Set(['ltd', 'limited', 'pvt', 'private', 'inc', 'the', 'of', 'and', 'co', 'corp']);
// Names that count as "this company". Generic words (bank, finance, capital, health...) and group brands never count on their own; known accounts use explicit aliases.
// Fallback when the agent's quote does not support a classification: look for a sentence in the retrieved text that names the company and itself describes the business.
export function describeFromCorpus(corpus, tokens, pick, classify) {
  const sents = String(corpus || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/).filter((x) => x.length >= 40 && x.length <= 420 && tokens.some((t) => x.toLowerCase().includes(t)));
  for (const id of [pick, 'lender', 'wealth', 'insurer'].filter(Boolean)) { const hit = sents.find((x) => classify(id, x).id === id); if (hit) return { icp: id, quote: hit }; }
  return null;
}
const GENERIC = new Set([...STOP, 'bank', 'finance', 'financial', 'capital', 'health', 'insurance', 'small', 'first', 'fintech', 'technologies', 'technology', 'services', 'group', 'india', 'holdings', 'one']);
const ALIAS = { 'bajaj finance': ['bfl', 'bajaj finance', 'bajaj finserv', 'bajajfinserv', 'bajajfinance'], 'kotak mahindra bank': ['kotak mahindra', 'kotak', 'kotak811'], 'star health insurance': ['star health'], 'hdfc bank': ['hdfc bank', 'hdfcbank'], 'icici bank': ['icici bank', 'icicibank'], 'idfc first bank': ['idfc first', 'idfcfirst'], 'au small finance bank': ['au small finance', 'au bank', 'aubank', 'au sfb'], 'tata capital': ['tata capital', 'tatacapital'], 'aditya birla finance': ['aditya birla finance', 'abfl', 'aditya birla capital', 'adityabirlacapital'], navi: ['navi finserv', 'navi technologies', 'navi app', 'naviapp', 'navi.com', 'navi limited'], kreditbee: ['kreditbee', 'krazybee'], 'angel one': ['angel one', 'angelone', 'angel broking'], policybazaar: ['policybazaar', 'pb fintech', 'pbfintech'], infosys: ['infosys'] };
const coTokens = (c) => { const n = norm(c); if (ALIAS[n]) return ALIAS[n]; const t = n.split(/[^a-z0-9]+/).filter((x) => x.length >= 3 && !GENERIC.has(x)); return t.length ? t : [n]; };
const short = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '...' : s; };
const DAY = 86400000, STALE_DAYS = 548;

// Person gate. The quote must literally be in a retrieved page and name the person. Company and title may be supported by the
// quote OR by the text right around the name in the retrieved corpus (multi-passage), never by thin air.
function personOk(p, company, corpus) {
  if (!p || String(p.name || '').trim().split(/\s+/).length < 2) return false;
  if (!verifyQuotes([p], corpus).kept.length) return false;
  const q = norm(p.quote), nm = norm(p.name);
  if (!q.includes(nm)) return false;
  const c = norm(corpus), i = c.indexOf(nm);
  const near = i >= 0 ? c.slice(Math.max(0, i - 250), i + nm.length + 250) : '';
  if (!coTokens(company).some((t) => (q + ' ' + near).includes(t))) return false;
  const tt = norm(p.title).split(/[^a-z0-9]+/).filter((t) => t.length > 3);
  if (!tt.length) return true;
  return tt.filter((t) => q.includes(t)).length / tt.length >= 0.5 || tt.every((t) => near.includes(t));
}
// Source reliability, scored in code from the URL.
function srcQuality(url, company) {
  const u = String(url || '').toLowerCase();
  if (/nseindia|bseindia|sebi\.gov|rbi\.org|sec\.gov/.test(u)) return { score: 3, kind: 'regulatory filing' };
  if (coTokens(company).some((t) => u.includes(t))) return { score: 3, kind: 'company site' };
  if (/linkedin\.com/.test(u)) return { score: 2, kind: 'LinkedIn (self-reported)' };
  if (/economictimes|livemint|business-standard|reuters|moneycontrol|financialexpress|thehindu|bloomberg|cnbc/.test(u)) return { score: 2, kind: 'news outlet' };
  return { score: 1, kind: 'other web page' };
}
const ageDays = (d, now) => { const t = Date.parse(d); return Number.isNaN(t) ? null : Math.round((now - t) / DAY); };
const MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
// A quoted passage does not prove its date. Check whether the date (or at least the year) appears next to the quote in the retrieved text.
function dateCheck(date, quote, corpus) {
  const t = Date.parse(date); if (!date || Number.isNaN(t)) return { status: 'no date', mult: 0.3 };
  const d = new Date(t), y = d.getUTCFullYear(), m = MON[d.getUTCMonth()], dd = d.getUTCDate(), c = norm(corpus), qi = c.indexOf(norm(quote));
  const win = qi >= 0 ? c.slice(Math.max(0, qi - 800), qi + 800 + norm(quote).length) : '';
  const iso = d.toISOString().slice(0, 10), forms = [iso, `${m} ${dd}, ${y}`, `${dd} ${m} ${y}`, `${m.slice(0, 3)} ${dd}, ${y}`, `${dd} ${m.slice(0, 3)} ${y}`];
  if (forms.some((f) => win.includes(f))) return { status: 'confirmed in source text', mult: 1 };
  if (win.includes(String(y))) return { status: 'year found near quote; exact date agent-reported', mult: 0.8 };
  return { status: 'unverified (agent-reported)', mult: 0.6 };
}
const recency = (a) => (a == null ? 0.3 : a <= 90 ? 1 : a <= 180 ? 0.7 : a <= STALE_DAYS ? 0.4 : 0);

// Candidate touches: who, which channel, default timing, dependency. The strategist may re-time them; code keeps them safe.
function buildTouches(found, icp) {
  const angle = icp && icp.established ? icp.angle : 'how customers move through your digital journeys (no problem is assumed; to be confirmed with you)';
  const T = [
    ['T1', 1, 1, 'champion', 'LinkedIn', `Problem-focused connection note about ${angle}, no pitch`, 'First touch'],
    ['T2', 1, 3, 'champion', 'Email', `Short problem-focused note about ${angle}, offering a 20-minute teardown of their own journey`, 'No reply to T1 by day 3'],
    ['T3', 2, 1, 'economic', 'Email', 'ROI-framed note: what recovery or completion lift is worth at their scale, one ask', 'After T1-T2; if the Champion replied, say so with their permission'],
    ['T4', 2, 3, 'economic', 'LinkedIn', 'Light connection request, no pitch', 'Same week as T3'],
    ['T5', 2, 4, 'technical', 'Shared content', 'Integration and security overview they can forward, no sales language', 'After the Champion is engaged or by week 2'],
    ['T6', 3, 1, 'risk', 'Email + one-pager', 'Compliance one-pager on consent, call recording and data handling, before any contract talk', 'Before any commercial conversation'],
    ['T7', 3, 4, 'champion', 'Shared content', `Share a worked example for their journey (${angle}), with every number tagged as an assumption`, 'Follow-up to T1-T2'],
    ['T8', 4, 1, 'all', 'Event invite', 'Invite the committee to one 30-minute live demo on their own journey', 'After at least one reply, else send to all found stakeholders'],
    ['T9', 4, 4, 'economic', 'Email', 'Recap with the champion on copy and a 30-minute decision call ask', 'After T8'],
  ];
  return T.flatMap(([id, week, day, role, channel, goal, trigger]) => {
    const roles = role === 'all' ? ROLES.map((r) => r.id) : [role];
    return roles.map((rid, k) => ({ id: role === 'all' ? id + String.fromCharCode(97 + k) : id, base: id, week, day, role: rid, channel, goal, trigger, blocked: !found[rid], reason: 'Default sequence: Champion first, Economic Buyer once warm, compliance before commercial talk.', evidence: [] }));
  });
}
const key = (t) => t.week * 10 + t.day;
// Hard constraints the strategist cannot break. Returns the repairs made, so they are visible.
function enforce(touches) {
  const repairs = [];
  for (const t of touches) {
    const w = Math.min(4, Math.max(1, Math.round(+t.week) || 1)), d = Math.min(5, Math.max(1, Math.round(+t.day) || 1));
    if (w !== t.week || d !== t.day) repairs.push(`${t.id}: timing clamped into weeks 1-4, days 1-5`);
    t.week = w; t.day = d;
  }
  const first = (b) => touches.filter((t) => t.base === b);
  const t6 = first('T6')[0], t8 = first('T8'), t9 = first('T9')[0];
  if (t6 && t8.length && key(t6) >= Math.min(...t8.map(key))) {
    const m = Math.min(...t8.map((t) => t.week));
    if (m > 1) { repairs.push(`T6: moved from week ${t6.week} to ${m - 1} so the compliance one-pager lands before the demo invite`); t6.week = m - 1; }
    else { repairs.push('T6: kept in week 1 day 1 and the demo invite pushed to day 2 so the one-pager lands first'); t6.week = 1; t6.day = 1; t8.forEach((t) => { t.week = 1; t.day = Math.max(t.day, 2); }); }
  }
  if (t9 && t8.length) { const last = Math.max(...t8.map(key)); if (key(t9) <= last) { const w = Math.floor(last / 10), d = last % 10; repairs.push(`T9: moved to after the demo invite (week ${w}, day ${Math.min(5, d + 1)})`); t9.week = w; t9.day = Math.min(5, d + 1); } }
  return repairs;
}

// Account memory: one JSON file per company, last 10 runs.
const memDir = () => process.env.ABM_MEMORY_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'abm-memory');
const slug = (c) => norm(c).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'account';
const loadMem = (c) => { try { return JSON.parse(fs.readFileSync(path.join(memDir(), slug(c) + '.json'), 'utf8')); } catch { return { company: c, runs: [] }; } };
const saveMem = (c, m) => { fs.mkdirSync(memDir(), { recursive: true }); fs.writeFileSync(path.join(memDir(), slug(c) + '.json'), JSON.stringify(m, null, 1)); };
function diffRuns(prev, cur) {
  if (!prev) return ['First run for this account: nothing to compare yet.'];
  const out = [];
  for (const r of ROLES) {
    const a = prev.people[r.id], b = cur.people[r.id];
    if (!a && b) out.push(`${r.label}: now filled by ${b.name} (was not found).`);
    else if (a && !b) out.push(`${r.label}: ${a.name} no longer verified this run.`);
    else if (a && b && norm(a.name) !== norm(b.name)) out.push(`${r.label}: changed from ${a.name} to ${b.name}.`);
  }
  const ps = new Set(prev.signals.map((s) => norm(s.title))), cs = new Set(cur.signals.map((s) => norm(s.title)));
  for (const s of cur.signals) if (!ps.has(norm(s.title))) out.push(`New signal: ${s.title}.`);
  for (const s of prev.signals) if (!cs.has(norm(s.title))) out.push(`Signal no longer found: ${s.title}.`);
  const moved = cur.touches.filter((t) => { const o = prev.touches.find((x) => x.id === t.id); return o && (o.week !== t.week || o.day !== t.day); }).map((t) => t.id);
  if (moved.length) out.push(`Plan re-timed for: ${moved.join(', ')}.`);
  if (prev.verdict && cur.verdict && prev.verdict !== cur.verdict) out.push(`Verdict changed: ${prev.verdict} -> ${cur.verdict}.`);
  if (prev.nba && cur.nba && prev.nba !== cur.nba) out.push(`Next best action changed: ${prev.nba} -> ${cur.nba}.`);
  return out.length ? out : ['No change in committee, signals or plan since the last run.'];
}

export default {
  id: 'abm-orchestrator',
  title: 'ABM Orchestrator (one account -> full play)',
  description: 'One target company -> verified buying committee, verified company signals mapped to stakeholders, an adaptive 4-week play with a next best action, account memory across runs, and account economics. Never invents a person or event; every message is a draft for a human.',
  example: { company: 'Bajaj Finance', icp: 'BFSI company with a large consumer app', accountsPerMonth: 10, arpa: 250000, churn: 0.02, monthlyCost: 80000, audienceWords: '' },
  inputs: [
    { key: 'company', label: 'Target company', type: 'text', required: true, placeholder: 'e.g. Bajaj Finance' },
    { key: 'entity', label: 'Legal / business entity to verify (optional)', type: 'text', placeholder: 'e.g. Bajaj Finance Limited (NBFC), India' },
    { key: 'url', label: 'Company website (optional)', type: 'text', placeholder: 'https://...' },
    { key: 'product', label: 'Our product context', type: 'textarea', required: true, default: PRODUCT },
    { key: 'icp', label: 'ICP', type: 'text', default: 'BFSI company with a large consumer app' },
    { key: 'audienceWords', label: "Judge / founder's own words (optional, one per line)", type: 'textarea' },
    { key: 'currency', label: 'Currency label', type: 'text', default: 'Rs' },
    { key: 'accountsPerMonth', label: 'Accounts we run this play on per month', type: 'number', default: 10 },
    { key: 'arpa', label: 'Assumed monthly value per won account (ASSUMPTION)', type: 'number', default: 250000 },
    { key: 'churn', label: 'Monthly churn once won (0.02 = 2%)', type: 'number', default: 0.02 },
    { key: 'monthlyCost', label: 'Monthly cost of running the play', type: 'number', default: 80000 },
    { key: 'targetAccounts', label: 'Target accounts in the universe', type: 'number', default: 150 },
    { key: 'maxSteps', label: 'Agent steps per role', type: 'number', default: 5 },
    { key: 'depth', label: 'Research depth: full or quick (quick = 2 agent steps per role, 3 searches, no critic loop; every section is still produced, with less evidence)', type: 'text', default: 'full' },
  ],
  async run(input, ctx) {
    const cur = input.currency || 'Rs';
    const company = input.company, now = Date.now(), quick = /quick/i.test(String(input.depth || ''));
    if (quick) input = { ...input, maxSteps: 2 };
    const activity = [];
    const failed = (label, extra = {}) => (e) => { ctx.log(label + ' agent failed: ' + short(e.message, 120)); return { result: { people: [], signals: [], gaps: ['agent failed: ' + short(e.message, 100)], ...extra }, trace: [] }; };

    // PHASE 0: which RevRag ICP is this account? The model proposes, code verifies against the quoted business description.
    const icpRun = await ctx.step('classify the account against RevRag ICPs', () => agentLoop(ctx, { goal: `${input.entity ? 'The company is exactly this legal/business entity: ' + input.entity + '. Ignore pages about a different company with a similar name, and return legal_name as the exact legal name a retrieved page uses. ' : ''}Find out what ${company} actually does: its business model, whether it runs a consumer app, and its scale. Return icp = exactly one of: lender (NBFC, digital lender, loan or card issuer), wealth (broking, wealth, investment platform), insurer (insurance), bank (universal or commercial bank), none (anything else or unclear). Return business (one sentence), quote (EXACT text from a retrieved page that states what ${company} does and names it) and url. Also return app_quote and app_url: an EXACT quote from a retrieved page showing that ${company} offers customers a mobile app or online journey (empty strings if you cannot find one). Never guess; if you cannot find it, icp = none.`, tools: ['web_search', 'fetch_page'], finishShape: '{"icp","business","quote","url","app_quote","app_url","legal_name"}', finishSchema: ICP_SCHEMA, maxSteps: 3, label: 'abm-icp' }).catch((e) => { ctx.log('ICP agent failed: ' + short(e.message, 100)); return { result: { icp: 'none', quote: '', url: '' } }; }));
    const ir = icpRun.result || {}; let iok0 = ir.quote && verifyQuotes([ir], ctx.corpusText()).kept.length, iok = iok0 && coTokens(company).some((t) => norm(ir.quote).includes(t) || String(ir.url).toLowerCase().includes(t));
    const appEvidence = ir.app_quote && verifyQuotes([{ quote: ir.app_quote }], ctx.corpusText()).kept.length && coTokens(company).some((t) => norm(ir.app_quote).includes(t) || String(ir.app_url).toLowerCase().includes(t)) ? { quote: ir.app_quote, url: ir.app_url || ir.url } : null;
    let cls = classifyIcp(iok ? norm(ir.icp) : 'none', iok ? ir.quote : ''), icpFallback = null;
    if (cls.id === 'none' && !/^(none|)$/.test(norm(ir.icp))) { const fb = describeFromCorpus(ctx.corpusText(), coTokens(company), norm(ir.icp), classifyIcp); if (fb) { icpFallback = fb; ir.quote = fb.quote; ir.icp = fb.icp; const src = ctx.corpus.find((c) => c.text.replace(/\s+/g, ' ').includes(fb.quote)); ir.url = src ? src.url : ir.url || ''; iok = true; ir.business = ir.business || fb.quote; cls = classifyIcp(fb.icp, fb.quote); } }
    const icp = icpById(cls.id), icpOn = icp && icp.established, icpSource = iok ? ir.url : '';
    if (!iok || cls.id === 'none') ctx.log('ICP agent returned (' + (iok ? 'verified, gate said none' : 'not verified') + '): ' + JSON.stringify({ icp: ir.icp, quote: short(ir.quote || '', 140), legal: ir.legal_name, url: ir.url }));
    if (icpFallback) ctx.log('ICP evidence taken from a sentence in the retrieved text (the agent\'s own quote was not usable): ' + short(icpFallback.quote, 140));
    ctx.log(`ICP: ${icp ? icp.name : 'none'} (${short(cls.why, 90)})`);

    // LOOPS A + B (first pass): four committee agents and one company-signal agent, all in parallel.
    const roleGoal = (role) => `Find ${role.who} at ${company}${input.url ? ` (${input.url})` : ''}. Search hints: ${role.hint.replace(/<company>/g, company)}. Only return a person if a page you actually retrieved names them in that role at ${company}. For each person give an EXACT quote copied from that page that contains their full name and, ideally, their title and the company, plus the page URL. Also give up to 2 "signals": public things this person said or did (talks, press quotes, posts) with exact quotes and URLs. If you cannot find a real person, return an empty people list and say what you tried in gaps. Never guess a name.`;
    const discoverEvents = async () => {
      const d = await discover(ctx, { company, tokens: coTokens(company), icpId: icpOn ? icp.id : 'lender', altFit: !icpOn, planLimit: quick ? 3 : 0, site: (input.url || '').replace(/^https?:\/\//, '').split('/')[0], now });
      const byCat = {}; for (const c of [...d.candidates].sort((a, b) => b.src.reliability - a.src.reliability || Date.parse(b.pub.date) - Date.parse(a.pub.date))) (byCat[c.cat] = byCat[c.cat] || []).push(c);
      const pool = Object.values(byCat).flatMap((l) => l.slice(0, 4)) // every research category is represented, so problems are not crowded out by launch news    .slice(0, 26);
      let events = [];
      if (pool.length && provider() !== 'none') try {
        const r = await ctx.llmJson({ label: 'abm-events', schema: EVENT_SCHEMA, system: 'You extract real, specific company events from dated sources for a BFSI go-to-market team. Never invent. Skip generic AI or digital-transformation statements that name no concrete journey, product or problem.', prompt: `Company: ${company}. ${icpOn ? 'ICP: ' + icp.name + '. Triggers: ' + icp.triggers.map((t) => t.id + ' = ' + t.name).join('; ') : ''}\nRevRag sells an in-app AI agent (guides users through KYC, onboarding and application screens) and a calling agent (recovers stalled applications, activations, renewals).\nFrom the numbered sources below, return up to 12 events about ${company} (not about other companies): PROBLEMS (PUSH: onboarding/KYC friction, abandonment, servicing volume or cost, multilingual need, complaints, low activation), INITIATIVES (PULL: launches, acquisition drives, customer-experience investment, AI/digital hiring, technology partnerships or deployments, expansion), and EXISTING AI the company already runs. Topics: ${TOPICS.map((t) => t.id + ' = ' + t.name).join('; ')}. A generic AI statement with no concrete journey, product or problem is not an event. For each: cand (the source number), topic (one id above, or "none"), vendor (a named technology vendor in the text, else ""), covers (for existing AI: what it covers, in the text's words, else ""), title, quote (EXACT words copied from that source's text that state the event), event (one factual sentence), event_date (YYYY-MM-DD or YYYY-MM only if the text states when it HAPPENED, else ""), category (expansion, cx, digital, ai, leadership, partnership, tech, regulatory), trigger (an id from the list or "none"), why_it_matters (one sentence, clearly an inference), implication, action.\n\n` + pool.map((c, i) => `[${i}] ${c.title} | ${c.src.type} | published ${c.pub.date}\n${windowAround(c.text, coTokens(company))}`).join('\n\n') });
        events = (r.events || []).map((e) => { const c = pool[Math.round(+e.cand)]; if (!c || !norm(c.text).includes(norm(e.quote)) || !namesCompany(e.title + ' ' + e.quote + ' ' + c.url + ' ' + c.title, coTokens(company))) return null; return { title: e.title, what_happened: e.event || e.title, quote: e.quote, url: c.url, date: c.pub.date, event_date: supportedEventDate(e.event_date, c.text) || '', category: e.category, trigger: e.trigger, topic: e.topic, vendor: e.vendor, covers: e.covers, why_it_matters: e.why_it_matters, implication: e.implication, action: e.action, _pub: c.pub, _src: c.src, _srcTitle: c.title, _viaDiscovery: true }; }).filter(Boolean);
        d.extracted = (r.events || []).length;
        if (!icpOn) try {
          const ra = await ctx.llmJson({ label: 'abm-altfit', schema: ALT_SCHEMA, system: 'You judge, from sources only, whether a company could be a customer, technology partner or ecosystem opportunity for a vendor of in-app and calling AI agents for BFSI. Never invent. If the sources do not support a relevance, return none.', prompt: `Company: ${company}. It is NOT an established ICP. From the numbered sources, return up to 3 options: cand, role (customer, technology partner, ecosystem partner or none), reason (one sentence), quote (EXACT words from that source naming ${company}).\n\n` + pool.map((c, i) => `[${i}] ${c.title} | ${c.src.type}\n${windowAround(c.text, coTokens(company))}`).join('\n\n') });
          d.alt = (ra.options || []).map((o) => { const c = pool[Math.round(+o.cand)]; return c && o.role !== 'none' && norm(c.text).includes(norm(o.quote)) && namesCompany(o.quote + ' ' + c.url + ' ' + c.title, coTokens(company)) ? { role: o.role, reason: o.reason, quote: o.quote, url: c.url, date: c.pub.date } : null; })        .filter(Boolean);
        } catch (e) { ctx.log('relevance assessment failed: ' + short(e.message, 100)); d.alt = []; }
      } catch (e) { d.extractError = short(e.message, 160); ctx.log('event extraction failed: ' + d.extractError); }
      return { d, events };
    };
    const [research, sigRun, disc] = await ctx.step('committee + signal agents + dated-source discovery (6 in parallel)', () => Promise.all([
      pmap(ROLES, (role) => agentLoop(ctx, { goal: roleGoal(role), tools: ['web_search', 'fetch_page'], finishShape: '{"people":[{"name","title","quote","url"}],"signals":[{"person","claim","quote","url"}],"gaps":[strings]}', finishSchema: PEOPLE_SCHEMA, maxSteps: input.maxSteps || 5, label: 'abm-' + role.id }).catch(failed(role.label)), 4),
      agentLoop(ctx, { goal: `Research ${company}'s recent public activity (last 18 months) that matters to a vendor of AI voice/chat agents for BFSI. Look for: contact-centre expansion or hiring; digital transformation; AI adoption; customer-experience initiatives or problems; leadership changes; technology investments; regulatory or compliance developments; partnerships. ${icpOn ? `This account is classified as: ${icp.name}. Look especially for these buying triggers and tag each signal with the matching trigger id (or "none" if it is only general news): ${icp.triggers.map((t) => t.id + ' = ' + t.name).join('; ')}. Likely public sources: ${icp.aha.signal_sources}. ` : ''}Skip annual reports and investor decks (they describe strategy, not recent events). Prefer events from the last 12 months: put '2026' and '2025' in your search queries, and skip anything older than 18 months unless nothing newer exists. Return up to 6 signals. Each: title; what_happened (one factual sentence); quote (EXACT text copied from a retrieved page that states the event and names ${company}); url; date (the PUBLICATION date, YYYY-MM-DD, only if it is shown on the page or search result; "" if unknown, never guess); event_date (when the event itself happened, "" if unknown); category (exactly one of expansion, cx, digital, ai, leadership, partnership, tech, regulatory); trigger (an id listed above, or "none"); why_it_matters (clearly an inference for a vendor, one sentence); implication; action (a suggested GTM action). Never invent an event. If you find nothing, return an empty list and say what you tried in gaps.`, tools: ['web_search', 'fetch_page'], finishShape: '{"signals":[{"title","what_happened","quote","url","date","category","event_date","trigger","why_it_matters","implication","action"}],"gaps":[strings]}', finishSchema: SIGNAL_SCHEMA, maxSteps: input.maxSteps || 5, label: 'abm-signals' }).catch(failed('Signal', { signals: [] })),
      discoverEvents().catch((e) => { ctx.log('dated-source discovery failed: ' + e.message); return { d: { candidates: [], undated: [], context: [], coverage: [] }, events: [] }; }),
    ]));

    // Verify people in code (strict on the name, flexible on where title/company evidence sits). Same person cannot fill two roles.
    const found = {}, used = new Set(); let dropped = 0; const personSignals = [];
    const offRole = []; // real, sourced people whose title does not fit the role they were found for
    const accept = (roleId, res) => {
      for (const p of res.people || []) {
        if (!personOk(p, company, ctx.corpusText())) { dropped++; continue; }
        if (used.has(norm(p.name)) || offRole.some((o) => norm(o.name) === norm(p.name))) continue;
        const free = ROLES.map((r) => r.id).filter((r) => !found[r]);
        const target = free.includes(roleId) && roleFit(p.title, roleId) ? roleId : bestRoleFor(p.title, free.filter((r) => r !== roleId));
        if (!target) { offRole.push({ name: p.name.trim(), title: p.title.trim(), url: p.url, quote: p.quote, wanted: roleId }); ctx.log(`role-fit: ${p.name} (${p.title}) is real but does not fit ${RLABEL[roleId]}`); continue; }
        if (target !== roleId) ctx.log(`role-fit: ${p.name} (${p.title}) reassigned from ${RLABEL[roleId]} to ${RLABEL[target]}`);
        const sq = srcQuality(p.url, company);
        found[target] = { name: p.name.trim(), title: p.title.trim(), quote: p.quote, url: p.url, quality: sq, gaps: res.gaps || [], reassigned: target !== roleId }; used.add(norm(p.name)); roleId = target; break;
      }
      for (const s of res.signals || []) if (found[roleId] && norm(s.person) === norm(found[roleId].name) && verifyQuotes([s], ctx.corpusText()).kept.length) personSignals.push({ role: roleId, claim: s.claim, quote: s.quote, url: s.url });
    };
    ROLES.forEach((r, i) => accept(r.id, research[i].result));
    // LOOP A, second pass: for each missing role, a targeted search from different angles, then re-verify.
    const missing = ROLES.filter((r) => !found[r.id]);
    if (missing.length && quick) activity.push(`Loop A (committee): ${missing.length} role(s) unfilled; quick scan skips the targeted retry, so they are flagged for follow-up, never guessed.`);
    if (missing.length && !quick) {
      ctx.log(`Loop A: ${missing.length} role(s) missing, running targeted searches`);
      const retry = await ctx.step('targeted search for missing roles', () => pmap(missing, (role) => agentLoop(ctx, { goal: `A first search did not find ${role.who} at ${company}. Try at least three different search queries (not a repeat of the obvious one) and, if a website is known (${input.url || 'none given'}), fetch its leadership page. Angles: ${role.alt}. Only return a person a retrieved page names in that role at ${company}, with an EXACT quote containing their full name and the page URL. If still nothing, return an empty list. Never guess.`, tools: ['web_search', 'fetch_page'], finishShape: '{"people":[{"name","title","quote","url"}],"signals":[],"gaps":[strings]}', finishSchema: PEOPLE_SCHEMA, maxSteps: 4, label: 'abm-gap-' + role.id }).catch(failed(role.label + ' retry')), 4));
      missing.forEach((r, i) => accept(r.id, retry[i].result));
      activity.push(`Loop A (committee): ${missing.length} role(s) missing after first pass -> targeted retry -> ${missing.filter((r) => found[r.id]).length} filled, ${missing.filter((r) => !found[r.id]).length} still flagged.`);
    } else activity.push('Loop A (committee): all four roles filled on the first pass, no retry needed.');
    for (const r of ROLES) if (!found[r.id]) found[r.id] = null;
    const nFound = Object.values(found).filter(Boolean).length;

    // LOOP B: verify company signals (quote in retrieved text + company named + date), grade recency, map to stakeholder.
    const sigRaw = [...(disc.events || []), ...(sigRun.result.signals || [])]; let sigDropped = 0, wrongCo = 0; const cand = [], seenT = new Set();
    for (const s of sigRaw) {
      const idText = norm(s.title + ' ' + s.quote + ' ' + s.url);
      if (!coTokens(company).some((t) => idText.includes(t))) { wrongCo++; sigDropped++; continue; } // must name this company: signals from other companies are never mixed in
      if (!s._viaDiscovery && !verifyQuotes([s], ctx.corpusText()).kept.length) { sigDropped++; continue; }
      if (seenT.has(norm(s.title))) { sigDropped++; continue; }
      seenT.add(norm(s.title)); cand.push(s);
    }
    const merged = dedupeSignals(cand), signals = [];
    for (const s of merged) {
      const known = s._pub || (() => { const e = ctx.corpus.find((c) => c.url === s.url); return e ? extractPubDate({ date: e.date, text: e.text, url: e.url }, now) : null; })(), usePub = known && known.date;
      if (usePub) { const claimed = s.date; s.date = known.date; if (claimed && claimed !== known.date && !s.event_date && norm(s.quote).includes(String(new Date(claimed).getUTCFullYear()))) s.event_date = claimed; } // the model's own date can only become an EVENT date, and only if the quote states that year
      const st = s._src || sourceType(s.url, s.title, coTokens(company));
      const age = s.date ? ageDays(s.date, now) : null, evAge = s.event_date ? ageDays(s.event_date, now) : null, cat = CAT[norm(s.category)] ? norm(s.category) : 'digital';
      const dc = usePub ? { status: known.status, mult: 1 } : dateCheck(s.date, s.quote, ctx.corpusText());
      let trig = icpOn ? icp.triggers.find((t) => t.id === String(s.trigger || '').trim()) || null : null;
      const mtext = (s._srcTitle || '') + ' ' + s.quote, tp = topicById(s.topic); // a model-proposed topic counts only if the verbatim quote passes that topic's gate
      let match = triggerMatch(trig, mtext);
      if (tp && match !== 'strong' && triggerMatch(tp, mtext) === 'strong') { trig = tp; match = 'strong'; }
      if (trig && match === 'strong' && /^job posting/.test(st.type) && AXIS_OF(trig) === 'PUSH') match = 'weak'; // a job posting shows hiring, not a problem
      const periodOnly = age == null && (known && known.period || /\bfy ?'?(20)?2[5-7]\b|2026-27|2025-26/i.test(s.url + ' ' + s.title)), k = classifySignal({ ageDays: age, eventAgeDays: evAge, dateStatus: dc.status, trig, match, periodOnly, contextOnlySource: st.contextOnly, lowReliability: st.reliability < 2 });
      signals.push({ id: 'S' + (signals.length + 1), title: s.title, fact: s.what_happened || s.title, quote: s.quote, url: s.url, sources: s.sources || [s.url], date: age == null ? (periodOnly ? 'fiscal-year period' : '') : s.date, eventDate: s.event_date || '', dateStatus: periodOnly ? 'period only (fiscal year in the source URL or title)' : dc.status, age, klass: k.cls, kind: k.kind, kNote: k.note, srcType: st.type, srcRel: st.reliability, topic: s.topic || '', vendor: s.vendor || '', covers: s.covers || '', viaDiscovery: !!s._viaDiscovery, match, stale: k.cls === 'OUTDATED SIGNAL', cat, trig, buying: k.cls === 'BUYING HYPOTHESIS', role: trig && match === 'strong' ? trig.role : CAT[cat][0], why: trig && match === 'strong' ? trig.why : CAT[cat][1], inferred: s.why_it_matters || '', implication: s.implication || '', action: s.action || '', q: srcQuality(s.url, company), rec: periodOnly ? 0.5 : recency(age) * dc.mult });
    }
    // Persistent evidence: anything verified in an earlier run and not rediscovered now is carried forward, never silently dropped.
    const ledger = loadMem(company).evidence || [], ev = mergeEvidence(ledger, signals, now), carriedKeys = new Set(ev.carried.map((i) => i.key));
    for (const i of ev.carried) {
      const trig = topicById(i.trigId) || (icpOn ? icp.triggers.find((t) => t.id === i.trigId) : null) || (i.kind === 'EXISTING AI' ? topicById('A-AI') : topicById(i.topic)) || null;
      const age = i.date && /^\d{4}-\d{2}/.test(i.date) ? ageDays(i.date, now) : null, periodOnly = age == null && i.date === 'fiscal-year period', match = trig ? 'strong' : 'weak', cat = CAT[norm(i.cat)] ? norm(i.cat) : 'digital';
      const k = classifySignal({ ageDays: age, eventAgeDays: null, dateStatus: i.dateStatus || 'publisher metadata', trig, match, periodOnly, contextOnlySource: false, lowReliability: (i.srcRel == null ? 2 : i.srcRel) < 2 });
      signals.push({ id: 'S' + (signals.length + 1), title: i.title, fact: i.fact || i.title, quote: i.quote || '', url: i.url, sources: i.sources || [i.url], date: i.date || '', eventDate: i.eventDate || '', dateStatus: i.dateStatus || 'carried from an earlier run', age, klass: k.cls, kind: k.kind, kNote: k.note, srcType: i.srcType || '', srcRel: i.srcRel == null ? srcQuality(i.url, company).score : i.srcRel, topic: i.topic || '', vendor: i.vendor || '', covers: i.covers || '', viaDiscovery: false, match, stale: k.cls === 'OUTDATED SIGNAL', cat, trig, buying: k.cls === 'BUYING HYPOTHESIS', role: trig ? trig.role : CAT[cat][0], why: trig ? trig.why : CAT[cat][1], inferred: i.inferred || '', implication: i.implication || '', action: i.action || '', q: srcQuality(i.url, company), rec: recency(age), carried: true, firstSeen: i.firstSeen, lastVerified: i.lastVerified });
    }
    const stateOf = new Map(ev.items.map((i) => [i.key, evidenceState(i, !carriedKeys.has(i.key))]));
    for (const sg of signals) { const it = ev.items.find((i) => i.key === evKey(sg) || norm(i.title) === norm(sg.title)); sg.state = it ? stateOf.get(it.key) : 'UNVERIFIED'; }
    const fresh = signals.filter((s) => !['OUTDATED SIGNAL', 'UNVERIFIED SIGNAL'].includes(s.klass));
    const UNKNOWN_NOTE = 'Whether budget, urgency or a vendor search exists.';
    const nCls = (c) => signals.filter((x) => x.klass === c).length;
    const dd = disc.d || {}; activity.push(`Dated-source discovery: ${(dd.coverage || []).length} ICP-specific searches -> ${(dd.candidates || []).length} dated company sources (+ ${(dd.undated || []).length} undated, not used as evidence; ${(dd.context || []).length} annual-report/investor documents kept as context only) -> ${(disc.events || []).length} event(s) with a verbatim quote and a publisher date. Publication dates come from publisher metadata, page text or URL, never from the model.`);
    activity.push(`Loop B (signals): ${sigRaw.length} candidate(s) -> ${signals.length} kept after verification and de-duplication (${sigDropped} dropped, ${wrongCo} of them because the company was not named; ${cand.length - merged.length} duplicate(s) merged). Classes: ${nCls('BUYING HYPOTHESIS')} buying hypothesis, ${nCls('RELEVANT SIGNAL')} relevant, ${nCls('VERIFIED SIGNAL')} verified context, ${nCls('UNVERIFIED SIGNAL')} unverified date, ${nCls('OUTDATED SIGNAL')} outdated.`);
    ctx.log(`${nFound}/4 roles filled; ${dropped} person candidate(s) dropped; ${nCls('BUYING HYPOTHESIS')} buying hypothesis signal(s)`);

    // Stakeholder profiles: inferences only.
    const profiles = {};
    if (provider() !== 'none') {
      const r = await ctx.step('profile each stakeholder', () => ctx.llmJson({
        system: 'You are a BFSI go-to-market strategist. For each role give 3 likely priorities, the likely pain, and how to win them. Base it on the role, and on the verified signals if any. These are inferences: keep them plain and modest, no statistics, no invented facts about the person.',
        prompt: `Company: ${company}\nICP: ${icpOn ? icp.name + '. Typical pain: ' + icp.def.characteristics + '. Buying trigger: ' + icp.aha.trigger : 'not an established ICP; stay generic'}\nOur product: ${input.product}\nROLES:\n${ROLES.map((ro) => `- ${ro.label}: ${found[ro.id] ? found[ro.id].name + ', ' + found[ro.id].title : '(no named person)'}${personSignals.filter((s) => s.role === ro.id).map((s) => `\n  signal: ${s.claim} - "${s.quote}"`).join('')}${fresh.filter((s) => s.role === ro.id).map((s) => `\n  company signal: ${s.fact}`).join('')}`).join('\n')}\n\nReturn {"profiles":[{"role","priorities":[3 strings],"pain","how_to_win"}]} using the role labels exactly.`, schema: PROFILE_SCHEMA, label: 'profiles',
      }));
      (r.profiles || []).forEach((p, i) => { const n = norm(p.role), ro = ROLES.find((x) => { const l = norm(x.label); return n === l || n.includes(l) || l.includes(n) || n.split(' ')[0] === l.split(' ')[0]; }) || ROLES[i]; if (ro && !profiles[norm(ro.label)]) profiles[norm(ro.label)] = p; }); // the model may word a role differently from our label
    }

    // If the model returned nothing usable for a role (empty, or a wording that matched no role), fill a plain role-based default, labelled as such. A blank row reads as a broken product.
    const DEF = { economic: ['Cost per acquired and retained customer; return on digital spend; a vendor that is safe to approve', 'Digital journeys leak customers and the cost is hard to attribute', 'Lead with a measurable pilot on one journey and the cost of the drop-off'], champion: ['Fewer repeat calls and handling time; completion of customer journeys; agent workload', 'Customers call for help that the app could give on screen', 'Show a concrete journey where customers get stuck and offer a small pilot'], technical: ['Security of the SDK or integration; effort to implement; reliability and data handling', 'Third-party code in a regulated app raises review and maintenance cost', 'Share integration and data-handling details early; offer a sandbox'], risk: ['Consent, data protection and regulator expectations; audit trail; no unreviewed customer messaging', 'A new customer-facing system is a compliance exposure until reviewed', 'Send a compliance one-pager before any contract talk'] };
    for (const ro of ROLES) { const k = norm(ro.label), p = profiles[k]; if (!p || !((p.priorities || []).length || p.pain)) { const d = DEF[ro.id]; if (d) profiles[k] = { role: ro.label, priorities: [d[0] + ' (default for this role, not specific to this person)'], pain: d[1], how_to_win: d[2] }; } }

    // LOOP C: adaptive sequencing. Strategist chooses timing and reasons; code enforces constraints; critic reviews; at most one refinement.
    const touches = buildTouches(found, icp);
    const evIds = new Set([...ROLES.filter((r) => found[r.id]).map((r, i) => 'C' + (i + 1)), ...signals.map((s) => s.id), ...personSignals.map((_, i) => 'PS' + (i + 1))]);
    const cIdx = Object.fromEntries(ROLES.filter((r) => found[r.id]).map((r, i) => [r.id, 'C' + (i + 1)]));
    let repairs = [];
    const applyStrategy = (out) => {
      for (const o of out.order || []) {
        const ts = touches.filter((t) => t.base === o.touch_id);
        if (!ts.length || !o.reason) continue;
        const ev = (o.evidence || []).filter((e) => evIds.has(e));
        ts.forEach((t) => { if (+o.week) t.week = +o.week; if (+o.day) t.day = +o.day; t.reason = o.reason + (ev.length ? '' : ' (role-based: no verified signal cited)'); t.evidence = ev; t.by = 'strategist'; });
      }
      repairs = enforce(touches);
    };
    if (provider() !== 'none') {
      const cand = [...new Map(touches.map((t) => [t.base, t])).values()].map((t) => `${t.base} | ${t.role === 'all' ? 'all stakeholders' : RLABEL[t.role] + (found[t.role] ? '' : ' (NOT FOUND)')} | ${t.channel} | default week ${t.week} day ${t.day} | ${t.goal}`).join('\n');
      const ctxTxt = `Company: ${company}\nICP: ${icpOn ? icp.name + ' (trigger: ' + icp.aha.trigger + ')' : 'none established: exploratory play'}\nCommittee:\n${ROLES.map((r) => `- ${cIdx[r.id] || '-'} ${r.label}: ${found[r.id] ? found[r.id].name + ', ' + found[r.id].title : 'NOT FOUND'}`).join('\n')}\nVerified company signals:\n${signals.map((s) => `- ${s.id} [${s.date || 'date unknown'}] ${s.fact} -> speaks to ${RLABEL[s.role]}[${s.klass}${s.trig ? ' ' + s.trig.id : ''}]`).join('\n') || '(none)'}\nPerson signals:\n${personSignals.map((s, i) => `- PS${i + 1} ${s.claim}`).join('\n') || '(none)'}`;
      const prompt = (extra) => `${ctxTxt}\n\nCANDIDATE TOUCHES (one line each):\n${cand}\n\nYou are the GTM strategist. Choose when each touch should happen (week 1-4, day 1-5) and say WHY, citing evidence ids (C#, S#, PS#) where a verified signal or person supports it. Use only the ids listed above. Prefer signals classed BUYING HYPOTHESIS over everything else; never treat OUTDATED, UNVERIFIED or context-only signals as urgency. Put the touch that the strongest BUYING HYPOTHESIS supports earliest. If a Risk/Compliance blocker looks likely, move the compliance one-pager earlier. Constraints enforced after you: compliance one-pager before the demo invite; recap after the demo invite; touches for NOT FOUND roles stay blocked. Do not claim any reply or engagement. ${extra}\n\nReturn {"order":[{"touch_id":"T1","week":1,"day":1,"reason":"...","evidence":["S1"]}],"blocker_note":"..."} covering every touch.`;
      const sys = 'You decide sequencing for an account-based sales play. Reasons must be specific and grounded in the evidence given; never invent facts.';
      const s1 = await ctx.step('strategist: order the play', () => ctx.llmJson({ system: sys, prompt: prompt(''), schema: STRAT_SCHEMA, label: 'abm-strategy' }));
      applyStrategy(s1);
      const crit = quick ? { issues: [] } : await ctx.step('critic: review the strategy', () => ctx.llmJson({ system: 'You are a skeptical sales-strategy reviewer. List concrete problems only (wrong order, a missing dependency, a reason that is not supported by the evidence, a touch that depends on an unverified person). Empty list if the plan is sound.', prompt: `${ctxTxt}\n\nPLAN:\n${touches.map((t) => `${t.id} week ${t.week} day ${t.day} ${RLABEL[t.role]}${t.blocked ? ' (BLOCKED)' : ''}: ${t.reason} [${t.evidence.join(',')}]`).join('\n')}\n\nReturn {"issues":[strings]}`, schema: CRITIC_SCHEMA, label: 'abm-critic' }));
      let refined = 0;
      if ((crit.issues || []).length) { // Loop C is capped at one refinement
        const s2 = await ctx.step('strategist: refine once', () => ctx.llmJson({ system: sys, prompt: prompt(`A reviewer raised these issues, address them: ${crit.issues.slice(0, 4).join(' | ')}`), schema: STRAT_SCHEMA, label: 'abm-strategy2' }));
        applyStrategy(s2); refined = 1;
      }
      activity.push(`Loop C (strategy): strategist ordered the play -> code enforced constraints (${repairs.length} repair${repairs.length === 1 ? '' : 's'}) -> critic raised ${(crit.issues || []).length} issue(s) -> ${refined ? 'refined once' : 'no refinement needed'} (cap: 1 refinement).`);
    } else { repairs = enforce(touches); activity.push('Loop C (strategy): no LLM available, default sequence used.'); }
    const live = touches.filter((t) => !t.blocked).sort((a, b) => key(a) - key(b));
    const lead = live.findIndex((t) => t.role !== 'risk'); if (lead > 0 && !signals.some((x) => x.trig && x.trig.block !== 'inhouse' && x.trig.kind === 'blocker' && x.buying)) live.unshift(...live.splice(lead, 1)); // an exploratory first step goes to the owner of the journey, not to compliance

    // Draft messages (human review only), written for the final order.
    let drafts = {};
    if (provider() !== 'none' && live.length) {
      const evidence = [
        ...ROLES.filter((r) => found[r.id]).map((r) => ({ id: cIdx[r.id], claim: `${found[r.id].name} is ${found[r.id].title} at ${company} (${r.label})`, quote: found[r.id].quote, url: found[r.id].url })),
        ...fresh.map((s) => ({ id: s.id, claim: s.fact, quote: s.quote, url: s.url })),
        ...personSignals.map((s, i) => ({ id: 'PS' + (i + 1), claim: s.claim, quote: s.quote, url: s.url })),
        { id: 'P1', claim: `Our product: ${input.product}` },
      ];
      const wc = await ctx.step('draft the coordinated messages', () => writerCritic(ctx, {
        task: `Write one draft message for each touch below, for an account-based play on ${company}. Each body is at most 90 words, plain, no hype, no statistics, no invented customers or results, nothing about the recipient or company that is not in the evidence. Where a touch lists evidence ids, you may refer to that public event lightly. Do not claim anyone has replied or engaged. End with a single clear ask. Sign as "[Your name]". Later messages may refer to the earlier note, never to a reply.\nTOUCHES:\n${live.map((t) => `${t.id} | ${RLABEL[t.role]}: ${found[t.role].name} | ${t.channel} | week ${t.week} | goal: ${t.goal} | evidence: ${t.evidence.join(',') || 'none'}`).join('\n')}\n\nReturn {"messages":[{"touch_id","subject","body"}],"evidence_used":["C1"...]}`,
        evidence, rubric: [{ key: 'specificity', desc: 'refers to real evidence about this person or company' }, { key: 'verifiability', desc: 'no claim beyond the evidence' }, { key: 'tone', desc: 'credible, respectful, not salesy' }, { key: 'ask', desc: 'one clear low-friction ask' }],
        draftSchema: MSG_SCHEMA, textOf: (d) => (d.messages || []).map((m) => `${m.touch_id}: ${m.subject || ''} ${m.body}`).join('\n'),
        banned: ['guarantee', '100%', 'revolutionary', 'game-changing', 'synergy', 'I saw you replied'], label: 'abm-msgs', maxChars: 9000, maxRounds: 1,
      }));
      ctx.log(`messages ${wc.passed ? 'passed' : 'did NOT pass'} the critic (${wc.avg}/5)`);
      for (const m of wc.draft.messages || []) drafts[m.touch_id] = m;
    }

    // Next best action: the earliest live touch, explained from the evidence.
    const sigFor = (role) => fresh.filter((s) => s.role === role).sort((a, b) => (b.buying - a.buying) || (b.rec * b.q.score - a.rec * a.q.score))[0];
    const nb = live[0], alt = nb && live.find((t) => t.role !== nb.role), after = nb && live.find((t) => t !== nb && key(t) >= key(nb));
    const nbSig = nb && (nb.evidence.map((e) => signals.find((s) => s.id === e)).find(Boolean) || sigFor(nb.role));
    const nbConf = !nb ? 'n/a' : nbSig && found[nb.role]?.quality.score >= 2 ? 'Medium-High: verified person and a fresh verified signal' : nbSig ? 'Medium: verified signal, person source is weak' : 'Low-Medium: verified person but no fresh signal for this role, so the angle is role-based';
    const nba = nb ? `${nb.id}: ${nb.channel} to ${found[nb.role].name} (${RLABEL[nb.role]})` : '';

    // Account readiness (not purchase probability): transparent, computed in code.
    const decisionRoles = ['economic', 'champion', 'risk'].filter((r) => found[r]).length;
    const avgQ = (() => { const q = [...Object.values(found).filter(Boolean).map((f) => f.quality.score), ...fresh.map((s) => s.q.score)]; return q.length ? q.reduce((a, b) => a + b, 0) / q.length : 0; })();
    const sigTouches = live.filter((t) => t.evidence.some((e) => e.startsWith('S'))).length;
    const comp = [
      ['Verified stakeholders', nFound / 4 * 25, 25, `${nFound} of 4 roles x 6.25`],
      ['Decision-role coverage (economic, champion, risk)', decisionRoles / 3 * 15, 15, `${decisionRoles} of 3 x 5`],
      ['Relevant fresh signals', Math.min(nCls('BUYING HYPOTHESIS') + 0.25 * (fresh.length - nCls('BUYING HYPOTHESIS')), 4) / 4 * 25, 25, `${nCls('BUYING HYPOTHESIS')} buying hypotheses + 0.25 x ${fresh.length - nCls('BUYING HYPOTHESIS')} other fresh verified (cap 4) x 6.25; outdated and unverified-date signals count 0`],
      ['Signal recency', fresh.length ? fresh.reduce((a, s) => a + s.rec, 0) / fresh.length * 15 : 0, 15, 'mean recency factor (<=90d 1.0, <=180d 0.7, older 0.4, undated 0.3) x 15'],
      ['Source quality', avgQ / 3 * 10, 10, 'mean source score / 3 (filing/company site 3, news/LinkedIn 2, other 1) x 10'],
      ['Engagement opportunities', Math.min(sigTouches, 5) / 5 * 10, 10, `${sigTouches} touches backed by a verified signal (cap 5) x 2`],
      ['Unresolved risk blocker', found.risk ? 0 : -10, 0, found.risk ? 'compliance contact verified' : 'no compliance contact: -10'],
    ];
    const readiness = Math.max(0, Math.round(comp.reduce((a, c) => a + c[1], 0)));

    // Economics, with the uncertainty spelled out.
    const nTouch = Math.max(1, live.length), uniq = new Set(live.map((t) => t.role)).size, pm = (k) => 1 - Math.pow(1 - BENCH.emailMeetingPerTouch[k], nTouch);
    const channels = [{ id: 'abm', name: `ABM play (${nTouch} touches / account)`, reach: +input.accountsPerMonth || 0, stages: [
      { name: 'meeting', rate: { low: pm('low'), base: pm('base'), high: pm('high') }, tag: 'ASSUMPTION', source: `derived: 1-(1-p)^${nTouch} from the vendor email-meeting benchmark per touch; no multi-threading lift assumed` },
      { name: 'paid', rate: { low: BENCH.meetingToPaid.low, base: BENCH.meetingToPaid.base, high: BENCH.meetingToPaid.high }, tag: BENCH.meetingToPaid.tag, source: BENCH.meetingToPaid.source } ] }];
    const p = { channels, arpa: +input.arpa, churn: +input.churn || 0.02, streams: [], monthlyCost: +input.monthlyCost || 0 };
    const plan = projectPlan(p);
    const gtm = await ctx.step('account economics, inflection, what-if, crazy plays, pilot', () => buildSections({ input: { ...input, offer: input.product, segments: '' }, ctx, cur, channels, plan, p }));
    const money = (n) => (n == null ? 'n/a' : cur + ' ' + Math.round(n).toLocaleString('en-IN'));

    // LOOP D: memory. Compare with the last run, store this one.
    const qual = qualify({ icp, icpOn, cls, appEvidence, signals, found, offRole });
    const sp = splitSignals(signals), combined = combine(sp), aiA = aiAssessment(sp), modeI = accountMode({ icpOn, appEvidence, sp, combined, icpName: icp ? icp.name : '' });
    const asmt = assessAccount({ mode: modeI.mode, icpOn, icpScore: icp ? scoreIcp(icp).total : 0, sp, combined, ai: aiA, found, appEvidence });
    const vendors = [...new Set(signals.filter((s) => s.vendor && !['OUTDATED SIGNAL', 'UNVERIFIED SIGNAL'].includes(s.klass) && norm(s.quote).includes(norm(s.vendor))).map((s) => s.vendor))];
    if (/^PURSUE NOW/.test(qual.verdict) && !asmt.evidenceBacked) qual.verdict = 'PURSUE, VALIDATE FIRST (fit, app and access are evidenced, but no observed problem or buying intent: stated friction was only anecdotal or pressure-level)';
    const dd0 = disc.d || {}, nSources = (dd0.coverage || []).reduce((a, c) => a + c.kept, 0);
    const snap = { assess: { mode: modeI.mode, priority: asmt.label, score: asmt.score, push: sp.push.length, pull: sp.pull.length, pushStrength: sp.push[0] ? sp.push[0].strength : 'NONE', pullStrength: sp.pull[0] ? sp.pull[0].strength : 'NONE', combined: !!combined, strongest: combined ? combined.push.s.title + ' + ' + combined.pull.s.title : (sp.push[0] || sp.pull[0]) ? (sp.push[0] || sp.pull[0]).s.title : '', ai: aiA.level, sources: nSources, found: nFound, icpScore: icp ? scoreIcp(icp).total : 0, firstContact: nb && found[nb.role] ? found[nb.role].name + ' (' + RLABEL[nb.role] + ')' : '' }, icp: cls.id, verdict: qual.verdict.split(' (')[0], at: new Date(now).toISOString(), people: Object.fromEntries(ROLES.map((r) => [r.id, found[r.id] ? { name: found[r.id].name, title: found[r.id].title, url: found[r.id].url } : null])), signals: signals.map((s) => ({ title: s.title, url: s.url, date: s.date })), touches: touches.map((t) => ({ id: t.id, week: t.week, day: t.day, role: t.role })), nba, readiness };
    const HC = { 'BUYING INTENT': 0, 'OBSERVED PROBLEM': 1, 'EVIDENCED PRESSURE': 2, 'INFERRED OPPORTUNITY': 3 }, SRK = { STRONG: 0, MODERATE: 1, WEAK: 2 };
    const allE = [...sp.push, ...sp.pull].sort((a, b) => HC[a.hc] - HC[b.hc] || SRK[a.strength] - SRK[b.strength] || (a.s.age ?? 999) - (b.s.age ?? 999));
    const wm = workflowMap({ icp, all: [...allE, ...sp.ai], coverage: dd0.coverage }), bp = businessProblems({ all: allE, top: wm.top });
    const altFitE = (disc.d && disc.d.alt) || [], entityOkE = !input.entity || (ir.legal_name && coTokens(company).some((t) => norm(ir.legal_name).includes(t)));
    const rtw = rightToWin({ company, icp, icpOn, sp, combined, aiA, vendors, appEvidence, all: allE, altFit: altFitE });
    const view = accountView({ icpOn, icpScore: icp ? scoreIcp(icp).total : 0, mode: modeI.mode, asmt, sp, aiA, all: allE, top: wm.top, first: nb && found[nb.role], found, qualityFirst: nb && found[nb.role] ? found[nb.role].quality.kind : '', combined, partner: !icp });
    const dq = discoveryQuestions({ top: wm.top, best: allE[0], aiA, sp, icpOn });
    view.question = dq[0]; view.stakeholder = nb && found[nb.role] ? found[nb.role].name + ', ' + found[nb.role].title + ' (' + RLABEL[nb.role] + ')' : 'none verified'; view.nSignals = signals.length;
    snap.view = view; snap.nEvidence = ev.items.length; snap.carried = ev.carried.length;
    const mem = loadMem(company), prev = mem.runs[mem.runs.length - 1], changes = diffRuns(prev, snap), contr = contradictions([...mem.runs, snap], ROLES);
    const rk = risks({ icpOn, appEvidence, aiA, all: allE, entityOk: entityOkE, carried: ev.carried.length, contr, found, hasOutdated: signals.some((x) => x.klass === 'OUTDATED SIGNAL') });
    const people = [...ROLES.filter((r) => found[r.id]).map((r) => ({ name: found[r.id].name, title: found[r.id].title, label: RLABEL[r.id] })), ...offRole.map((o) => ({ name: o.name, title: o.title, label: 'additional senior stakeholder' }))];
    const of = wm.top ? ownerFit(wm.top.st.id, people) : null, nbP = nb && found[nb.role] ? { name: found[nb.role].name, title: found[nb.role].title, label: RLABEL[nb.role] } : null;
    const nbOwns = !!(of && nbP && of.fits(nbP.title));
    const ownerNote = !of ? '' : nbOwns ? nbP.name + ' (' + nbP.title + ') plausibly owns ' + wm.top.st.name + '.' : of.match.length ? 'Better owner of ' + wm.top.st.name + ' among the verified people: ' + of.match[0].name + ' (' + of.match[0].title + ').' + (nbP ? ' The next best action targets ' + nbP.name + ' (' + nbP.title + '), whose title does not obviously own it.' : '') : 'No verified person obviously owns ' + wm.top.st.name + ' (want ' + of.want + ').' + (nbP ? ' The next best action targets ' + nbP.name + ' (' + nbP.title + '), who may not own it.' : '') + ' Find the owner before the meeting.';
    view.ownerNote = ownerNote; if (of && !nbOwns) view.stakeholder = of.match.length ? of.match[0].name + ', ' + of.match[0].title + ' (' + of.match[0].label + ')' : view.stakeholder + ' [owner of this workflow not verified]';
    view.components = components({ icpOn, icpScore: icp ? scoreIcp(icp).total : 0, icp, iok, appEvidence, entityOk: entityOkE, all: allE, accessibility: view.accessibility, confidence: view.confidence, nFound });
    const cap1 = capabilityText(combined ? combined.rel : (allE[0] || {}).rel || (icpOn ? 'both' : 'unclear')).split(' (')[0], incN = wm.top && wm.top.inc ? [...new Set(wm.top.inc.map((e) => e.s.vendor))] : [];
    const tf = (e) => ({ class: e.hc, strength: e.strength, title: e.s.title, date: e.s.date || 'unknown', source: e.s.srcType, state: e.s.state, says: short(e.s.quote || e.s.fact, 220), vendor: e.s.vendor || undefined, covers: e.s.covers || undefined });
    const facts = { company, businessDescription: iok ? ir.business : 'UNKNOWN', segment: icp ? icp.name + (icpOn ? '' : ' (adjacent, not established)') : 'no ICP', evidence: allE.slice(0, 5).map(tf), existingAi: sp.ai.slice(0, 3).map(tf), existingAiLevel: aiA.level, namedVendors: vendors, topWorkflow: wm.top ? { name: wm.top.st.name, customerGoal: wm.top.st.customer, companyGoal: wm.top.st.company, inAppAgent: wm.top.st.inapp, callingAgent: wm.top.st.calling, documentedBasis: wm.top.st.docs.map((d) => { const x = EVIDENCE.find((q) => q.id === d); return d + ' ' + (x ? x.status + ': ' + x.claim : 'UNKNOWN: no case study'); }), incumbentsOnThisStep: incN } : null, otherWorkflows: wm.rows.slice(1, 4).map((r) => r[0]), capability: cap1, stakeholder: nbP, ownerAssessment: ownerNote, mode: modeI.mode, risks: rk.slice(0, 5) };
    const factsText = JSON.stringify(facts), BRIEF = {
      business: iok ? ir.business : 'UNKNOWN: no verified business description.', workflows: wm.frame ? wm.rows.slice(0, 3).map((r) => r[0].replace(' (documented RevRag capability)', '')).join('; ') + '.' : 'No customer-facing workflow framework applies.',
      opportunity: wm.top ? wm.top.st.name + ' with the ' + cap1 + '. Hypothesis, not a finding.' : 'None established.', why: allE[0] ? allE[0].hc + ': ' + allE[0].s.title + '. ' + notProved(allE[0]) : 'No company-specific reason evidenced; this is a segment hypothesis.',
      evidence: allE.slice(0, 3).map((e) => e.s.title + ' (' + (e.s.date || 'undated') + ', ' + e.s.state + ')').join('; ') || 'None company-specific.', capability: cap1 + (wm.top ? '; documented basis ' + wm.top.st.docs.join(', ') : '') + '.',
      approach: ownerNote || (nbP ? nbP.name + ' (' + nbP.title + ').' : 'No verified stakeholder.'), question: dq[0], objection: incN.length ? incN.join(', ') + ' already handles this step.' : aiA.level.startsWith('OVERLAPS') ? 'Existing customer-facing AI may cover the same journeys.' : 'No existing solution evidenced, which may only mean it is not public.',
      decision: 'Pursue if discovery confirms drop-off or support load in ' + (wm.top ? wm.top.st.name : 'a customer journey') + ' that an existing solution does not cover. Reject if an incumbent covers it or nobody owns it.' };
    let briefSrc = 'built from the verified facts by code';
    if (provider() !== 'none') try {
      const rb = await ctx.llmJson({ label: 'abm-brief', schema: BRIEF_SCHEMA, system: 'You write precise, grounded sales briefs for a BFSI AI-agent vendor. You never invent facts.', prompt: briefPrompt(facts) });
      let used = 0; for (const [k] of BRIEF_KEYS) if (rb && typeof rb[k] === 'string' && rb[k].length > 20 && grounded(rb[k], factsText)) { BRIEF[k] = rb[k]; used++; }
      briefSrc = used + ' of 10 fields written by the model from the verified facts (checked: no number or name outside the facts); the rest built by code';
    } catch (e) { ctx.log('brief writer failed: ' + short(e.message, 100)); }
    view.brief = BRIEF;
    try { mem.runs = [...mem.runs, snap].slice(-10); mem.evidence = ev.items; saveMem(company, mem); } catch (e) { ctx.log('memory not saved: ' + short(e.message, 80)); }
    activity.push(`Loop D (memory): ${prev ? `compared with the run from ${prev.at.slice(0, 16).replace('T', ' ')}: ${changes.length} change note(s)` : 'first run stored'}; ${mem.runs.length} run(s) on file for this account.`);

    // Sections.
    const sections = [];
    const top = fresh.slice().sort((a, b) => (b.buying - a.buying) || (b.rec * b.q.score - a.rec * a.q.score))[0];
    sections.push({ title: 'The answer in 30 seconds', kind: 'bullets', items: [
      `Target: ${company}. Buying committee: ${nFound} of 4 roles filled with verified, sourced people.${nFound < 4 ? ' Missing: ' + ROLES.filter((r) => !found[r.id]).map((r) => r.label).join(', ') + ' (flagged, with how to find them).' : ''}`,
      `Verdict: ${qual.verdict}.`,
      `Mode: ${modeI.mode}. ${modeI.why} Account priority ${asmt.label} (${asmt.score}/100, a judgement from pain, urgency, relevance, evidence quality and access, not a count of results).`,
      `Sales attention: ${view.attention}. Evidence confidence ${view.confidence}; buying intent ${view.buyingIntent}; stakeholder accessibility ${view.accessibility}.${asmt.evidenceBacked ? '' : ' The score rests on initiatives and pressure, not on an observed problem or evidenced buying intent, so it must not be read as likelihood to buy.'}`,
      `ICP: ${icp ? (icpOn ? icp.name : icp.name + ' (adjacent, not an established ICP)') : 'none established (not force-fitted)'}. ${cls.why}`,
      top ? `Strongest signal (${top.klass}): ${top.title}${top.date ? ' (' + top.date + ')' : ''}, which speaks to the ${RLABEL[top.role]}.${top.buying ? '' : ' It is not a buying trigger, so no urgency is claimed.'}` : `No usable signal found${signals.length ? ' (' + signals.length + ' shown as outdated or unverified)' : ''}, so the play is role-based and says so.`,
      nb ? `Next best action: ${nba}. ${short(nb.reason, 200)}` : 'No next action: no verified stakeholder yet.',
      `Account readiness ${readiness}/100 (how prepared we are to engage; NOT a purchase probability). Meeting chance per account about ${(pm('base') * 100).toFixed(1)}% (range ${(pm('low') * 100).toFixed(1)}-${(pm('high') * 100).toFixed(1)}%), an assumption to test in the pilot.`,
      'Every name and event has a source and quote; every message is a draft for a human to review before sending.',
    ] });
    sections.push({ title: 'Commercial brief (for a RevRag salesperson)', kind: 'table', columns: ['Item', 'Content'], rows: BRIEF_KEYS.map(([k, l]) => [l, BRIEF[k]]), note: 'Written to be read in a minute. Source: ' + briefSrc + '. Everything is a hypothesis to validate; nothing here is evidence of buying intent.' });
    sections.push({ title: 'Assessment components (six separate questions, not one score)', kind: 'table', columns: ['Component', 'Rating', 'Basis'], rows: view.components, note: 'The overall priority (' + asmt.label + ', ' + asmt.score + '/100) is a weighted judgement across these and the dimensions in the commercial assessment. Read the components, not the number.' });
    sections.push({ title: 'Sales validation (for a RevRag salesperson to complete)', kind: 'review', account: company, questions: QUESTIONS, verdicts: VERDICTS, reviews: loadReviews(company), note: 'Nothing here has been reviewed by a person unless a review is listed below. Answers and comments are stored exactly as entered.' });
    const observed = {}; for (const s of signals) if (s.trig) (observed[s.trig.id] = observed[s.trig.id] || []).push({ title: s.title, klass: s.klass });
    const strongest = combined ? 'COMBINED (' + combined.strength + '): PUSH "' + combined.push.s.title + '" + PULL "' + combined.pull.s.title + '". Both point at the ' + capabilityText(combined.rel) + '. Hypothesis: the company may have a reason to evaluate it. UNKNOWN: budget, procurement process, existing solution.' : sp.push[0] ? 'PUSH only (' + sp.push[0].strength + '): ' + sp.push[0].s.title + '. Timing is uncertain.' : sp.pull[0] ? 'PULL only (' + sp.pull[0].strength + '): ' + sp.pull[0].s.title + '. The problem is not evidenced.' : 'None evidenced.';
    const erow = (axis) => (e) => [axis, e.s.id + ' ' + e.s.title, e.strength, e.s.trig.id + ' ' + e.s.trig.name, capabilityText(e.rel).split(' (')[0], e.s.date || 'unknown', e.s.srcType, 'OBSERVED: ' + e.s.fact + (e.s.covers ? ' Covers: ' + e.s.covers : '') + (e.s.vendor ? ' Vendor named: ' + e.s.vendor : ''), 'INFERRED: ' + (e.s.inferred || e.s.why || '-'), e.hc, notProved(e)];
    sections.push({ title: 'Buying signals: PUSH (problem), PULL (initiative), COMBINED', kind: 'table', columns: ['Axis', 'Signal', 'Strength', 'Topic', 'RevRag capability', 'Published', 'Source type', 'What the source says (OBSERVED)', 'What it may imply (INFERRED)', 'Hypothesis class', 'Does NOT establish'], rows: [...sp.push.map(erow('PUSH')), ...sp.pull.map(erow('PULL')), ...sp.ai.map(erow('EXISTING AI')), ['COMBINED', strongest, combined ? combined.strength : '-', '-', combined ? capabilityText(combined.rel).split(' (')[0] : '-', '-', '-', combined ? 'Connects a problem to an initiative on the same capability.' : 'No PUSH and PULL pair points at the same capability.', 'UNKNOWN: budget, urgency, active vendor search, existing solution', combined ? 'EVIDENCED PRESSURE or stronger' : '-', 'Budget, procurement, intent']], note: 'A buying hypothesis is a credible reason to investigate, not evidence the company is buying. A topic tag proposed by the model counts only if the verbatim quote passes that topic\'s gate; reviews are anecdotal; annual reports are context. A strong PUSH or PULL on its own can justify investigation, labelled by strength.' });
    sections.push({ title: 'Commercial assessment (what the priority rests on)', kind: 'table', columns: ['Dimension', 'Rating', 'Weight', 'Basis'], rows: [...asmt.dims.map((d) => [d[0], d[1] >= 0.7 ? 'HIGH' : d[1] >= 0.4 ? 'MEDIUM' : d[1] > 0 ? 'LOW' : 'NONE EVIDENCED', Math.round(d[2] * 100) + '%', d[3]]), ['Existing AI or vendor', aiA.level, asmt.aiMod < 1 ? 'x0.92' : 'x1', aiA.note], ['ACCOUNT PRIORITY', asmt.label + ' (' + asmt.score + '/100)', '-', 'Weighted judgement; capped at 30 when no established ICP; never a count of search results'], ['MODE', modeI.mode, '-', modeI.why]] });
    const entityOk = !input.entity || (ir.legal_name && coTokens(company).some((t) => norm(ir.legal_name).includes(t)));
    const stk = ROLES.map((r) => r.label + ': ' + (found[r.id] ? found[r.id].name + ', ' + found[r.id].title : 'NOT FOUND')).join(' | ');
    const altFit = (disc.d && disc.d.alt) || [];
    const chainFor = (e) => e ? [e.hc + ': ' + e.s.title, '-> possible implication: ' + ((e.s.trig && e.s.trig.why) || 'unclear') + ' (INFERRED)', '-> RevRag capability: ' + capabilityText(e.rel).split(' (')[0], '-> likely stakeholder: ' + (nb && found[nb.role] ? found[nb.role].name + ' (' + RLABEL[nb.role] + ')' : 'not verified'), '-> discovery question: ' + dq[0]].join(' ') : 'No evidenced chain. Any opportunity here is a hypothesis from the segment.';
    const cap0 = capabilityText(combined ? combined.rel : (allE[0] || {}).rel || (icpOn ? 'both' : 'unclear')).split(' (')[0];
    sections.push({ title: 'Account entry', kind: 'table', columns: ['Field', 'Content'], rows: [
      ['1. Company and business model', (iok ? ir.business + ' [' + ir.url + ']' : 'NOT VERIFIED: no quoted business description was found.') + ' Entity check: ' + (input.entity ? (entityOkE ? 'matches the intended entity (' + ir.legal_name + ').' : 'ENTITY NOT CONFIRMED (wanted: ' + input.entity + '; found: ' + (ir.legal_name || 'nothing') + ').') : 'no entity hint given.')],
      ['2. ICP fit and qualification', (icp ? icp.name + (icpOn ? '' : ' (adjacent, not established)') : 'No ICP: not force-fitted') + '. ICP attractiveness ' + (icp ? scoreIcp(icp).total : 0) + '/100 (a ranking, not a closing probability). Consumer app: ' + (appEvidence ? 'evidenced' : 'not evidenced') + '. Verdict: ' + qual.verdict + '. Mode ' + modeI.mode + ', priority ' + asmt.label + ' (' + asmt.score + '/100).' + (asmt.evidenceBacked ? '' : ' Caveat: no observed problem or buying intent underpins this score.')],
      ['3. Relevant customer segments', iok ? ir.business : 'UNKNOWN: no verified description'],
      ['4. Major customer-facing workflows', wm.frame ? wm.rows.map((r) => r[0].replace(' (documented RevRag capability)', '') + (/^EVIDENCED|PUSH|PULL|EXISTING/.test(r[6]) ? ' [evidence]' : ' [no evidence]')).join('; ') + '. See the workflow map.' : 'No customer-facing workflow framework applies (not a consumer-app company). See Other relevance.'],
      ['5. Potential business problems', bp.slice(0, 3).map((r) => '[' + r[0] + '] ' + r[1]).join(' | ') || 'None evidenced'],
      ['6. PUSH evidence (problems)', sp.push.length ? sp.push.map((e) => e.strength + ', ' + e.hc + ': ' + e.s.title).join('; ') : 'None evidenced. Pain is a hypothesis to validate.'],
      ['7. PULL evidence (initiatives)', sp.pull.length ? sp.pull.map((e) => e.strength + ', ' + e.hc + ': ' + e.s.title).join('; ') : 'None evidenced.'],
      ['8. Combined buying hypotheses', combined ? strongest + ' Chain: ' + chainFor(combined.push) : 'No PUSH and PULL pair on the same capability. Strongest single chain: ' + chainFor(allE[0])],
      ['9. Existing AI and technology footprint', aiA.level + '. ' + aiA.note + (sp.ai.length ? ' Evidence: ' + sp.ai.slice(0, 3).map((e) => e.s.title + (e.s.date ? ' (' + e.s.date + ')' : '') + (e.s.carried ? ' [carried]' : '')).join('; ') : '') + (vendors.length ? ' Vendors named in quoted sources: ' + vendors.join(', ') + '.' : ' No vendor named in a quote.')],
      ['10. RevRag use-case mapping', wm.top ? wm.top.st.name + ' (in-app agent: ' + wm.top.st.inapp.toLowerCase() + '; calling agent: ' + wm.top.st.calling.toLowerCase() + '). Capability: ' + cap0 + '. Documented basis: ' + wm.top.st.docs.join(', ') + '. HYPOTHESIS until a PUSH signal confirms it.' : altFitE.length ? 'As a ' + altFitE.map((a) => a.role).join(' / ') + ' (see Other relevance)' : 'None: not an established ICP'],
      ['11. Right to Win', rtw[0][1] + ' | Complement or replace: ' + rtw[6][1] + ' | Poor fit if: ' + rtw[7][1]],
      ['12. Buying committee', stk],
      ['13. First stakeholder to approach', nb && found[nb.role] ? found[nb.role].name + ', ' + found[nb.role].title + ' (' + RLABEL[nb.role] + '). Accessibility ' + view.accessibility + '. Source: ' + found[nb.role].url + (ownerNote ? ' Owner check: ' + ownerNote : '') : 'No verified stakeholder yet.'],
      ['14. Discovery questions', dq.map((q, i) => (i + 1) + '. ' + q).join(' ')],
      ['15. Recommended outreach angle', allE[0] ? 'Lead with the observed ' + allE[0].axis + ' "' + allE[0].s.title + '", not with a claimed problem. Ask about ' + (wm.top ? wm.top.st.name.toLowerCase() : 'the customer journey') + '. ' + notProved(allE[0]) : 'No evidenced hook: lead with the segment hypothesis and ask, do not assert.'],
      ['16. Next best action', (nb ? nba : 'No verified stakeholder yet.') + ' (' + modeI.mode + '). Sales attention: ' + view.attention + '.'],
      ['17. Risks, unknowns and disqualification reasons', rk.join(' | ')],
      ...(altFitE.length ? altFitE.map((a) => ['Other relevance (not a customer ICP)', a.role + ': ' + a.reason + ' [' + a.url + ', ' + a.date + '] "' + short(a.quote, 160) + '"']) : (!icpOn ? [['Other relevance (not a customer ICP)', 'No source-supported role as customer, technology partner or ecosystem partner was found.' + (!icp && sp.pull.length ? ' The PULL signals may show the company acting as a vendor to financial institutions: a possible partner or channel (HYPOTHESIS), not evidence that it buys a customer-facing agent.' : '')]] : [])),
    ] });
    if (wm.frame) sections.push({ title: 'Workflow map: where RevRag could fit', kind: 'table', columns: ['Workflow', 'Customer is trying to', 'Company wants the customer to', 'In-app agent could', 'Calling agent could', 'Documented RevRag basis', 'Evidence here (or search status)', 'What remains unknown'], rows: wm.rows, note: 'The stages are a starting framework for this segment, not findings about ' + company + '. Documented basis cites RevRag evidence ids (E = verified or claim per lib/revrag-intel.js; U = unknown). Steps linked to documented capabilities are listed first.' });
    sections.push({ title: 'Potential business problems, by evidence class', kind: 'table', columns: ['Class', 'Problem or need', 'Basis', 'What this does NOT establish'], rows: bp.length ? bp : [['UNKNOWN', 'No evidenced problem', 'No usable signal', 'Everything must be validated in conversation']], note: 'OBSERVED PROBLEM: a recognised source states a problem. EVIDENCED PRESSURE: an event or operating condition suggests a need. INFERRED OPPORTUNITY: a plausible use case, unconfirmed. BUYING INTENT: public evidence of evaluation or procurement of a relevant solution (none unless the quote says so). UNKNOWN: validate in conversation.' });
    sections.push({ title: 'Right to win for this account', kind: 'table', columns: ['Question', 'Answer'], rows: rtw });
    const stN = {}; for (const i of ev.items) { const t = stateOf.get(i.key); stN[t] = (stN[t] || 0) + 1; }
    sections.push({ title: 'Evidence ledger (persistent across runs)', kind: 'table', columns: ['Evidence', 'Evidence state', 'First seen', 'Last verified', 'Source', 'Date of source', 'History'], rows: ev.items.map((i) => [i.title, stateOf.get(i.key) + (stateOf.get(i.key) === 'HISTORICAL' && daysSince(i.lastVerified, now) > REVALIDATE_DAYS ? ' (revalidate)' : ''), (i.firstSeen || '').slice(0, 10), (i.lastVerified || '').slice(0, 10), i.url, i.date || 'unknown', (i.history || []).slice(-2).map((h) => h.at.slice(0, 10) + ' ' + h.event).join(' | ')]), note: 'Counts: ' + Object.entries(stN).map(([k, v]) => k + ' ' + v).join(', ') + '. FULLY VERIFIED: found again in a live run and the complete quotation checked in the retrieved text. HISTORICAL: found earlier, quote truncated or not revalidated (never promoted). NOT REFOUND: verified in an earlier live run, missing from the latest. CONTRADICTED: new evidence conflicts. UNVERIFIED: no quote or no date check. ' + (contr.length ? 'CONTRADICTIONS ACROSS RUNS: ' + contr.join(' ') + ' ' : 'No contradictions detected between runs (checked: committee holders, ICP, existing-AI level, source dates). ') + 'Nothing is deleted when a search misses it.' });
    sections.push({ title: 'The six questions a salesperson needs answered', kind: 'bullets', items: [
      'Why should RevRag care? ' + modeI.mode + ': ' + modeI.why + ' Priority ' + asmt.label + '.',
      'Why might this account care about RevRag? ' + (combined || sp.push[0] || sp.pull[0] ? 'Evidence: ' + (combined ? combined.push.s.title + ' and ' + combined.pull.s.title : (sp.push[0] || sp.pull[0]).s.title) + '.' : 'No evidenced reason yet; any reason is a hypothesis from the segment.'),
      'What problem could RevRag solve? ' + (icpOn ? icp.angle : 'Not established') + ' (HYPOTHESIS until a PUSH signal confirms it). Capability: ' + capabilityText(combined ? combined.rel : (sp.push[0] || sp.pull[0] || {}).rel || 'unclear') + '.',
      'What suggests the company may act now? ' + (combined ? 'A recent initiative and a stated problem on the same capability (' + combined.strength + '). Not proof of intent.' : sp.pull[0] || sp.push[0] ? 'One-sided evidence (' + (sp.pull[0] || sp.push[0]).strength + '). Timing is uncertain.' : 'Nothing evidenced.'),
      'Who should RevRag approach first? ' + (nb && found[nb.role] ? found[nb.role].name + ', ' + found[nb.role].title + ' (' + RLABEL[nb.role] + ').' : 'No verified stakeholder.'),
      'What should the first conversation establish? ' + (DISCOVERY[icpOn ? icp.id : 'lender'] || DISCOVERY.lender)[0] + ' Then validate: ' + (qual.investigate.map((x) => x[0]).join('; ') || 'nothing outstanding') + '.',
    ] });
    sections.push(...accountStrategy({ company, cls, description: iok ? ir.quote : '', source: icpSource, observed, appEvidence, qual }));
    const chain = whyNowChain(signals, RLABEL, EVIDENCE), nB = signals.filter((x) => x.buying).length;
    sections.push({ title: 'Why now: evidence chain (observed, inferred, unknown)', kind: 'table', columns: ['Signal', 'What happened', 'When', 'What the source establishes', 'What it may imply', 'RevRag capability', 'Who would care', 'Investigate next', 'Still unknown', 'Class / kind'], rows: chain.length ? chain : [['No usable signal', 'No dated, company-attributed event in the last 18 months matched a RevRag trigger.', '-', '-', '-', '-', '-', 'See the research coverage table and the discovery questions in the Next best action.', UNKNOWN_NOTE, 'none']], note: nB ? `${nB} buying hypothesis(es). A hypothesis is not intent: nothing here shows the company is looking to buy.` : 'Zero buying hypotheses is a valid result. It is not padded with annual-report statements or generic AI news.' });
    sections.push({ title: 'Research coverage: what was searched', kind: 'table', columns: ['Event category', 'Query', 'Returned', 'Kept (dated, this company)', 'Undated (not used)', 'Annual report (context)', 'Other company (rejected)'], rows: coverageRows(dd.coverage), note: `${dd.extractError ? 'EVENT EXTRACTION FAILED: ' + dd.extractError + '. ' : ''}Events extracted by the model: ${dd.extracted ?? 0}; kept after verbatim-quote check: ${(disc.events || []).length}. What would change the assessment: ${icpOn ? icp.triggers.filter((t) => t.kind === 'direct').map((t) => t.confirm).join(' ') : 'establish an ICP first'}` });
    sections.push({ title: 'Next best action', kind: 'table', columns: ['Field', 'Value'], rows: nb ? [
      ['Recommended action', `${nb.channel}: ${nb.goal}`], ['Target', `${found[nb.role].name}, ${found[nb.role].title} (${RLABEL[nb.role]})`], ['Channel', `${nb.channel}, week ${nb.week} day ${nb.day}`], ['Message angle', nb.goal],
      ['Why this stakeholder, why now', nbSig && nbSig.buying ? `BUYING HYPOTHESIS: ${nbSig.title}${nbSig.date ? ' (' + nbSig.date + ')' : ''}: ${nbSig.why}` : nbSig ? `NO EVIDENCED TRIGGER. Closest context (${nbSig.klass}): ${nbSig.title}. Timing is a hypothesis. ${nb.reason}` : `NO EVIDENCED TRIGGER: timing is a hypothesis, the angle is role-based. ${nb.reason}`], ['Strategist reasoning', nb.reason],
      ['Action type', modeI.mode + ': ' + modeI.why], ['Discovery question to validate first', (DISCOVERY[icpOn ? icp.id : 'lender'] || DISCOVERY.lender).join(' | ')],
      ['Evidence', nbSig ? `${nbSig.url} (${nbSig.q.kind}${nbSig.date ? ', ' + nbSig.date : ', date unverified'})` : `${found[nb.role].url} (${found[nb.role].quality.kind})`], ['Confidence', nbConf],
      ['What happens after', after ? `${after.id}: ${after.channel} to ${RLABEL[after.role]} in week ${after.week}` : 'Review replies and re-run research'], ['Alternative', alt ? `${alt.id}: ${alt.channel} to ${RLABEL[alt.role]} (${alt.goal})` : 'none (only one stakeholder verified)'],
    ] : [['Recommended action', 'Find at least one verified stakeholder first: ' + ROLES.find((r) => !found[r.id])?.fill]] });
    sections.push({ title: 'Account signal radar', kind: 'table', columns: ['Signal', 'Date', 'Category', 'Verified fact (from source)', 'Inferred implication (not fact)', 'Source', 'Status', 'Buying signal for the ICP?', 'Date check', 'Signal class', 'Why this class', 'Event date vs published', 'Trigger kind', 'Source type'], rows: signals.length ? signals.map((s) => [s.title, s.date || 'unknown', s.cat, s.fact, short(s.implication || s.inferred, 160), s.url, s.carried && !['OUTDATED SIGNAL', 'UNVERIFIED SIGNAL'].includes(s.klass) ? 'CARRIED: verified ' + (s.lastVerified || '').slice(0, 10) + ', not re-found this run' : s.klass === 'OUTDATED SIGNAL' ? 'OUTDATED: shown, excluded from scoring' : s.klass === 'UNVERIFIED SIGNAL' ? 'UNVERIFIED: date not confirmed, excluded from scoring' : 'VERIFIED quote', s.buying ? `YES: ${s.trig.id} ${s.trig.name}` : s.trig ? `REVIEW: ${s.match === 'weak' ? 'weak or ambiguous match to' : 'relevant to'} ${s.trig.id}` : icpOn ? 'No: general context, not a buying signal' : 'n/a (no established ICP)', s.dateStatus, s.klass, s.kNote, `event: ${s.eventDate || 'unknown'} / published: ${s.date || 'unknown'}${s.sources.length > 1 ? ' / ' + s.sources.length + ' sources merged' : ''}`, s.kind, s.srcType]) : [['No verified signal found', '-', '-', '-', '-', '-', 'Not invented: ' + (sigRun.result.gaps || []).join('; '), '-', '-', '-', '-', '-', '-', '-']], note: `${sigDropped} candidate signal(s) were dropped because their quote was not in any retrieved page or did not name the company. Dates are as reported by the agent from the source; confirm before quoting.` });
    sections.push({ title: 'Signal-to-stakeholder mapping', kind: 'table', columns: ['Signal', 'Maps to', 'Person', 'Why relevant', 'Recommended GTM action', 'Why RevRag might be relevant'], rows: signals.length ? signals.map((s) => [s.title, RLABEL[s.role], found[s.role] ? found[s.role].name : 'role unfilled', s.why, s.action || 'Reference the event lightly in the first touch for this role', s.buying ? 'Matches signal topic: ' + s.trig.name : 'General context; no RevRag case is made from it']) : [['(no signals)', '-', '-', '-', '-']], note: 'The category-to-role mapping is a fixed rule in code, so it can be audited.' });
    sections.push({ title: 'Buying committee map', kind: 'table', columns: ['Role', 'Name', 'Title', 'Source', 'Status'], rows: ROLES.map((r) => { const f = found[r.id]; return f ? [r.label, f.name, f.title, f.url, `VERIFIED (${f.quality.kind})`] : [r.label, 'NOT FOUND', '-', '-', 'Not invented. ' + r.fill]; }), note: `${dropped} candidate(s) were dropped because no retrieved text proved the name, company and title together. ${offRole.length ? offRole.length + ' real, sourced person(s) were kept out of the role they were found for because their title does not fit it (see the extra rows).' : ''}` });
    sections.find((x) => x.title === 'Buying committee map').rows.push(...offRole.map((o) => ['Additional senior stakeholder (not a ' + RLABEL[o.wanted] + ')', o.name, o.title, o.url, 'VERIFIED person, role-fit failed for ' + RLABEL[o.wanted] + '; use as sponsor/influencer, not as that role']));
    sections.push({ title: 'Stakeholder assessment (role fit, department, influence)', kind: 'table', columns: ['Role', 'Person', 'Department', 'Influence', 'Budget authority', 'Role-fit basis'], rows: ROLES.map((r) => { const f = found[r.id]; if (!f) return [r.label, 'NOT FOUND', '-', '-', '-', 'No verified person. Not invented.']; const a = assessStakeholder(f.title); return [r.label, f.name, a.dept, a.influence, a.budget, (roleFit(f.title, r.id) ? 'Title fits the role' : 'Title does not match the role keywords') + (f.reassigned ? '; reassigned from another role' : '') + '. Department, influence and budget are inferred from the title, not sourced.']; }).concat(offRole.map((o) => { const a = assessStakeholder(o.title); return ['Additional (not role-matched)', o.name, a.dept, a.influence, a.budget, 'Role-fit failed for ' + RLABEL[o.wanted] + ': senior officers are budget holders or sponsors, not the day-to-day owner.']; })) });
    sections.push({ title: 'Stakeholder relationship graph', kind: 'graph', graph: buildGraph({ company, roles: ROLES, found, offRole, signals }), note: 'Solid links are sourced (a person holds a role) or rule-based (signal maps to role). Dashed links are suggested influence paths and are HYPOTHESES: no reporting lines are claimed.' });
    if (Object.keys(profiles).length) sections.push({ title: 'Stakeholder profiles (likely, based on role and public activity - not confirmed)', kind: 'table', columns: ['Role', 'Person', 'Likely priorities', 'Likely pain', 'How to win them'], rows: ROLES.map((r) => { const pr = profiles[norm(r.label)] || {}; return [r.label, found[r.id] ? found[r.id].name : '(role-based, no named person)', [].concat(pr.priorities || []).join('; '), pr.pain || '', pr.how_to_win || '']; }) });
    const wk = [1, 2, 3, 4];
    sections.push({ title: 'Timeline: who is touched, when, through which channel', kind: 'table', columns: ['Stakeholder', ...wk.map((w) => 'Week ' + w)], rows: ROLES.map((r) => [found[r.id] ? `${r.label}: ${found[r.id].name}` : `${r.label}: (find first)`, ...wk.map((w) => touches.filter((t) => t.role === r.id && t.week === w).map((t) => `${t.id}${t.blocked ? ' BLOCKED' : ''} ${t.channel} (day ${t.day})`).join('; ') || '-')]), note: 'Order chosen by the strategist from the evidence, then checked against fixed constraints. BLOCKED means no verified person yet.' });
    sections.push({ title: 'Sequencing logic and consent', kind: 'bullets', items: [...[...new Map(touches.map((t) => [t.base, t])).values()].sort((a, b) => key(a) - key(b)).map((t) => `${t.base} (week ${t.week}, day ${t.day}, ${t.role === 'all' ? 'all stakeholders' : RLABEL[t.role]}, ${t.channel}): ${t.goal}. Why: ${t.reason}${t.evidence.length ? ' [evidence ' + t.evidence.join(', ') + ']' : ''}. Send rule: ${t.trigger}.`), ...repairs.map((r) => 'Constraint repair: ' + r), "Follow each channel's consent and spam rules; this plans sequencing, it is not a mass-messaging tool. Nothing is sent automatically."] });
    sections.push({ title: 'Draft messages (every one needs human review before sending)', kind: 'table', columns: ['Touch', 'When', 'To', 'Channel', 'Draft'], rows: touches.slice().sort((a, b) => key(a) - key(b)).map((t) => { const m = drafts[t.id] || drafts[t.base]; const who = found[t.role]; return [t.id, `Week ${t.week}, day ${t.day}`, RLABEL[t.role] + (who ? ': ' + who.name : ''), t.channel, t.blocked ? 'BLOCKED: no verified person yet - ' + ROLES.find((r) => r.id === t.role).fill : (m ? (m.subject ? m.subject + ' | ' : '') + m.body : '(no draft)')]; }), note: 'Claims about RevRag are limited to its public description; confirm before sending. Inferred priorities are not facts about the person.' });
    sections.push({ title: 'Account readiness score (how prepared we are, not purchase probability)', kind: 'table', columns: ['Component', 'Score', 'Max', 'How calculated'], rows: [...comp.map((c) => [c[0], c[1].toFixed(1), c[2], c[3]]), ['TOTAL', String(readiness), '100', 'Sum, floored at 0. High readiness means we can engage well; it says nothing about whether they will buy.']] });
    sections.push({ title: 'Meeting-chance estimate (assumption, not a prediction)', kind: 'table', columns: ['Item', 'Value'], rows: [['Planned touches per account', String(nTouch)], ['Unique stakeholders reached', `${uniq} of 4`], ['Assumed meeting chance per touch (vendor benchmark, ASSUMPTION)', `${(BENCH.emailMeetingPerTouch.low * 100).toFixed(1)}% / ${(BENCH.emailMeetingPerTouch.base * 100).toFixed(1)}% / ${(BENCH.emailMeetingPerTouch.high * 100).toFixed(1)}% (low/base/high)`], ['Cumulative chance of a meeting, 1-(1-p)^touches', `${(pm('low') * 100).toFixed(1)}% / ${(pm('base') * 100).toFixed(1)}% / ${(pm('high') * 100).toFixed(1)}%`], ['Confidence', 'Low. Generic benchmark, not account-specific; touches to one company are not independent. Use the pilot to measure real rates.']] });
    sections.push({ title: 'Agent loops run for this account', kind: 'bullets', items: activity });
    sections.push({ title: 'Evidence and source explorer', kind: 'table', columns: ['Claim', 'Type', 'Source', 'Source type', 'Date', 'Quote'], rows: [...ROLES.filter((r) => found[r.id]).map((r) => [`${found[r.id].name} is ${found[r.id].title}`, 'Verified fact (person)', found[r.id].url, found[r.id].quality.kind, '-', short(found[r.id].quote, 140)]), ...signals.map((s) => [s.fact, s.klass === 'OUTDATED SIGNAL' ? 'Verified fact (outdated)' : 'Verified fact (signal)', s.url, s.q.kind, s.date || 'unknown', short(s.quote, 140)]), ...signals.filter((s) => s.implication || s.inferred).map((s) => [short(s.implication || s.inferred, 140), 'Inference (not fact)', s.url, '-', '-', '-'])] });
    sections.push({ title: 'Account intelligence history', kind: 'table', columns: ['When', 'Roles filled', 'Fresh signals', 'Readiness', 'Next best action'], rows: mem.runs.slice().reverse().map((r) => [r.at.slice(0, 16).replace('T', ' '), `${Object.values(r.people).filter(Boolean).length} / 4`, String(r.signals.length), String(r.readiness), r.nba || '-']), note: 'Changes since the previous run: ' + changes.join(' ') });
    sections.push(...gtm.filter((s) => s.title !== 'The answer in 30 seconds'));

    const rows = ROLES.map((r, i) => { const f = found[r.id]; return { rank: i + 1, name: f ? `${r.label}: ${f.name}` : `${r.label}: NOT FOUND`, kind: 'committee', metric: 'status', low: '', base: f ? 'verified' : 'not found', high: '', why_now: f ? `${f.title} - ${f.url}` : r.fill, evidence: f ? [{ claim: `${f.name}, ${f.title}`, quote: f.quote, url: f.url, tag: 'VERIFIED' }] : [{ claim: 'no real person found; none invented', tag: 'ASSUMPTION', quote: (research[i].result.gaps || []).join('; ') || 'searched public sources' }] }; });
    return {
      sections, columns: ['rank', 'name', 'kind', 'metric', 'base', 'why_now'], rows,
      report: `${company}: ${nFound} of 4 buying-committee roles verified, ${fresh.length} fresh verified signal(s), account readiness ${readiness}/100 (not a purchase probability). ${nba ? 'Next best action: ' + nba + '.' : 'No verified stakeholder to act on yet.'} Per-account meeting chance about ${(pm('base') * 100).toFixed(1)}% (assumption); about ${plan.base.newCustomersPerMonth} won accounts per month at ${input.accountsPerMonth} accounts a month, MRR ${money(plan.base.totalMrr)} after 12 months in the base case. All messages are drafts for a human.`,
      proof: { stats: [{ label: 'roles filled with verified people', value: `${nFound} / 4` }, { label: 'verified fresh signals', value: String(fresh.length) }, { label: 'account readiness (not purchase odds)', value: `${readiness} / 100` }, { label: 'candidates dropped (unproven)', value: String(dropped + sigDropped) }, { label: 'touches planned', value: String(touches.length) }], limitation: 'Names and events come only from pages the agents retrieved. A page can be out of date, so confirm each person is still in the role and each event is current before outreach. Signal dates are as reported by the agent. Conversion rates are directional vendor benchmarks.' },
    };
  },
};
