// GTM plan: channels -> users -> paying customers -> MRR, extra revenue streams, CAC/LTV. All numbers come from code and benchmark ranges (tagged); the LLM only proposes streams and writes the narrative.
import { BENCH, projectPlan, cleanStreams } from '../lib/gtmplan.js';
import { buildSections } from '../lib/gtmsections.js';
import { provider } from '../lib/llm.js';

const STREAMS_SCHEMA = { type: 'object', required: ['streams'], properties: { streams: { type: 'array', items: { type: 'object', required: ['name', 'monthly_price', 'attach_low', 'attach_base', 'attach_high'], properties: { name: { type: 'string' }, who_pays: { type: 'string' }, monthly_price: { type: 'number' }, attach_low: { type: 'number' }, attach_base: { type: 'number' }, attach_high: { type: 'number' }, rationale: { type: 'string' } } } } } };
const fmt = (n, cur) => (n == null ? 'n/a' : cur + ' ' + Math.round(n).toLocaleString('en-IN'));
const stage = (name, b) => ({ name, rate: { low: b.low, base: b.base, high: b.high }, tag: b.tag, source: b.source });

export default {
  id: 'gtm-plan',
  title: 'GTM Plan + Revenue Streams',
  description: 'Per-channel users and conversions, extra revenue streams, MRR/ARR, CAC and LTV for a company. Rates are tagged benchmark ranges; maths is code; ranges, not forecasts.',
  example: { company: 'ExampleCo', offer: 'AI voice agent for loan collections, charged per minute (illustrative)', icp: 'Head of collections at an NBFC', arpa: 40000, churn: 0.04, emailTouches: 800, linkedinRequests: 250, monthlyVisitors: 1500, partnerReferrals: 10, audienceWords: 'We lose borrowers after the first reminder\nWe need proof not slides', segments: 'NBFCs\nInsurers\nMicrofinance institutions', targetAccounts: 1200, monthlyCost: 150000 },
  inputs: [
    { key: 'company', label: 'Company / product', type: 'text', required: true, placeholder: 'e.g. MagicRoll' },
    { key: 'offer', label: 'What it sells + how it charges today', type: 'textarea', required: true },
    { key: 'icp', label: 'Target customer', type: 'text', required: true },
    { key: 'currency', label: 'Currency label', type: 'text', default: 'Rs' },
    { key: 'arpa', label: 'Core price per customer per month', type: 'number', required: true, default: 4000 },
    { key: 'churn', label: 'Monthly churn (0.05 = 5%)', type: 'number', default: 0.05 },
    { key: 'emailTouches', label: 'Cold emails per month', type: 'number', default: 1000 },
    { key: 'linkedinRequests', label: 'LinkedIn requests per month', type: 'number', default: 300 },
    { key: 'monthlyVisitors', label: 'Monthly visitors to the free tool / site', type: 'number', default: 3000 },
    { key: 'partnerReferrals', label: 'Partner/affiliate leads per month', type: 'number', default: 20 },
    { key: 'audienceWords', label: "Target audience's own words (founder/judge quotes, one per line)", type: 'textarea', placeholder: 'paste their exact phrases from kickoff' },
    { key: 'segments', label: 'Candidate segments to choose from (one per line)', type: 'textarea', placeholder: 'e.g. Indian NBFCs / regional news channels / D2C skincare brands' },
    { key: 'targetAccounts', label: 'Target accounts in the universe (for the guesstimate)', type: 'number', default: 5000 },
    { key: 'reachablePct', label: 'Share we can reach (0-1)', type: 'number', default: 0.3 },
    { key: 'painPct', label: 'Share feeling the pain now (0-1)', type: 'number', default: 0.2 },
    { key: 'winPct', label: 'Share we win (0-1)', type: 'number', default: 0.05 },
    { key: 'monthlyCost', label: 'Total monthly GTM cost', type: 'number', default: 60000 },
  ],
  async run(input, ctx) {
    const cur = input.currency || 'Rs';
    // fail early with a clear message instead of a silent nonsense plan
    const bad = [];
    if (!(+input.arpa > 0)) bad.push('price per customer must be above 0');
    if (input.churn != null && input.churn !== '' && !(+input.churn > 0 && +input.churn < 1)) bad.push('churn must be between 0 and 1 (0.05 = 5%)');
    for (const k of ['reachablePct', 'painPct', 'winPct']) if (input[k] != null && input[k] !== '' && !(+input[k] >= 0 && +input[k] <= 1)) bad.push(`${k} must be between 0 and 1`);
    if (bad.length) throw new Error('Check inputs: ' + bad.join('; '));
    const channels = [
      { id: 'email', name: 'Outbound email (signal-led)', reach: +input.emailTouches || 0, stages: [stage('meeting', BENCH.emailMeetingPerTouch), stage('paid', BENCH.meetingToPaid)] },
      { id: 'linkedin', name: 'LinkedIn outreach', reach: +input.linkedinRequests || 0, stages: [stage('meeting', BENCH.linkedinMeetingPerRequest), stage('paid', BENCH.meetingToPaid)] },
      { id: 'plg', name: 'Free tool / self-serve', reach: +input.monthlyVisitors || 0, stages: [stage('signup', BENCH.visitorToSignup), stage('paid', BENCH.signupToPaid)] },
      { id: 'partner', name: 'Partner / affiliate', reach: +input.partnerReferrals || 0, stages: [stage('paid', BENCH.referralToPaid)] },
    ];

    let proposed = [];
    if (provider() !== 'none') {
      const r = await ctx.step('propose extra revenue streams', () => ctx.llmJson({
        system: `You are a GTM strategist. Propose up to 4 ADDITIONAL revenue streams for the company, realistic for its customers and within ${cur}. Examples of stream types: usage/credit top-ups, premium seats, services/onboarding, marketplace/rev-share, data/API access, outcome-based fees, white-label/agency tier, partner commissions. Give monthly_price per paying customer (${cur}) and attach rates (share of customers buying it): low <= base <= high. Be conservative; no invented customers or statistics.`,
        prompt: `Company: ${input.company}\nWhat it sells and how it charges: ${input.offer}\nTarget customer: ${input.icp}\nCore price per customer per month: ${cur} ${input.arpa}\n\nReturn exactly {"streams":[{"name","who_pays","monthly_price","attach_low","attach_base","attach_high","rationale"}]} - attach_* are fractions between 0 and 1, monthly_price is a number.`,
        schema: STREAMS_SCHEMA, label: 'streams',
      }));
      proposed = r.streams || [];
    }
    const streams = cleanStreams(proposed, +input.arpa);

    const plan = await ctx.step('project funnel and revenue', async () => projectPlan({ channels, arpa: +input.arpa, churn: +input.churn || 0.05, streams, monthlyCost: +input.monthlyCost || 0 }));
    const L = plan.low, B = plan.base, H = plan.high;

    const bench = (b) => ({ claim: `rate ${b.low}/${b.base}/${b.high} (low/base/high)`, url: /^https?:/.test(b.source) ? b.source.split(' ; ')[0].replace(/^high end /, '') : undefined, quote: /^https?:/.test(b.source) ? undefined : b.source, tag: b.tag });
    const rows = [];
    channels.forEach((c, i) => rows.push({
      rank: rows.length + 1, name: c.name, kind: 'channel', metric: 'new paying customers / month', low: L.channels[i].newCustomers, base: B.channels[i].newCustomers, high: H.channels[i].newCustomers,
      users_base: B.channels[i].users, why_now: `${c.reach} reach/month -> ${B.channels[i].users} users -> ${B.channels[i].newCustomers} paying (base)`,
      evidence: c.stages.map((s) => bench({ low: s.rate.low, base: s.rate.base, high: s.rate.high, tag: s.tag, source: s.source })),
    }));
    streams.forEach((s, i) => rows.push({
      rank: rows.length + 1, name: s.name, kind: 'revenue stream', metric: `MRR (${cur})`, low: L.streams[i].mrr, base: B.streams[i].mrr, high: H.streams[i].mrr,
      why_now: `${s.who_pays || 'customers'} pay ${fmt(s.monthlyPrice, cur)}/mo; attach ${Math.round(s.attach.low * 100)}/${Math.round(s.attach.base * 100)}/${Math.round(s.attach.high * 100)}%`,
      evidence: [{ claim: s.rationale || 'proposed stream', tag: 'ASSUMPTION', quote: 'ours - validate with 5 customer conversations' }],
    }));
    rows.push({ rank: rows.length + 1, name: 'TOTAL', kind: 'total', metric: `MRR after 12 months (${cur})`, low: L.totalMrr, base: B.totalMrr, high: H.totalMrr, why_now: `ARR ${fmt(L.arr, cur)} / ${fmt(B.arr, cur)} / ${fmt(H.arr, cur)}`, evidence: [{ claim: 'sum of core MRR + stream MRR', tag: 'ASSUMPTION', quote: 'computed in code from tagged rates' }] });

    let report = `Base case after 12 months: ${B.customersAtEnd} paying customers, MRR ${fmt(B.totalMrr, cur)} (core ${fmt(B.coreMrr, cur)} + extra streams ${fmt(B.streamMrr, cur)}). CAC ${fmt(B.cac, cur)}, LTV ${fmt(B.ltv, cur)}, LTV:CAC ${B.ltvToCac}, payback ${B.paybackMonths} months. Range of MRR: ${fmt(L.totalMrr, cur)} (low) to ${fmt(H.totalMrr, cur)} (high). Benchmarks are vendor-reported ranges; replace with pilot data.`;
    if (provider() !== 'none') {
      report = await ctx.step('write narrative', () => ctx.llmText({
        system: 'Write a 130-word GTM summary for a founder. Use ONLY the provided numbers; never add, change or round differently. Name the single channel carrying most of the base-case customers and the one assumption that matters most. State that benchmarks are directional.',
        prompt: JSON.stringify({ company: input.company, base: B, low: { totalMrr: L.totalMrr, ltvToCac: L.ltvToCac }, high: { totalMrr: H.totalMrr, ltvToCac: H.ltvToCac }, currency: cur }), label: 'gtm-narrative',
      }));
    }
    const sections = await ctx.step('build charts, inflection, what-if, pilot', () => buildSections({ input, ctx, cur, channels, plan, p: { channels, arpa: +input.arpa, churn: +input.churn || 0.05, streams, monthlyCost: +input.monthlyCost || 0 } }));
    return {
      sections, columns: ['rank', 'name', 'kind', 'metric', 'low', 'base', 'high'], rows, report,
      proof: { stats: [{ label: 'base MRR @12 mo', value: fmt(B.totalMrr, cur) }, { label: 'extra-stream share of MRR', value: B.totalMrr ? Math.round((B.streamMrr / B.totalMrr) * 100) + '%' : '0%' }, { label: 'LTV:CAC (base)', value: String(B.ltvToCac) }, { label: 'new customers / month (low-base-high)', value: `${L.newCustomersPerMonth} / ${B.newCustomersPerMonth} / ${H.newCustomersPerMonth}` }], limitation: 'Conversion rates are directional vendor benchmarks and revenue streams are proposals; this is a range to test in a pilot, not a forecast.' },
    };
  },
};
