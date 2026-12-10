// Deterministic mock LLM + stub tools so the WHOLE platform (backend, loops, UI) runs with no keys.
// Everything produced is SYNTHETIC wiring data. Used by tests and `npm run dev:mock`.
import { setMockLlm } from '../lib/llm.js';
import { registerTool } from './tools.js';

export const SENT = 'The company reported a 31% drop in onboarding completion after the KYC redesign.';
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

const DOCS = [
  { title: 'Acme Ledger hires its first SDRs (synthetic)', url: 'https://example.test/jobs/acme', date: daysAgo(6), text: 'Acme Ledger is hiring three SDRs to build outbound after its seed round. ' + SENT + ' The founders say pipeline is the top priority this quarter.' },
  { title: 'Brightpath Pay complains about its outreach tool (synthetic)', url: 'https://example.test/post/brightpath', date: daysAgo(20), text: 'Brightpath Pay posted that its current outreach tool keeps getting accounts restricted and they are looking for an alternative this month. ' + SENT },
  { title: 'Fakeco claims (synthetic, quote will not verify)', url: 'https://example.test/fake', date: daysAgo(3), text: 'Fakeco is a company that publishes a long general blog post about nothing in particular, with no buying signal at all, just filler words to pass the length check.' },
];

export function installMocks() {
  setMockLlm(({ prompt, label = '' }) => {
    if (label === 'plan') return { queries: ['startup hiring first SDR synthetic', 'alternative to outreach tool synthetic', 'seed round outbound synthetic'], disqualifiers: ['agency'] };
    if (label === 'extract') {
      const url = /SOURCE URL: (\S+)/.exec(prompt)?.[1] || '';
      const text = prompt.split('TEXT:\n')[1]?.split('\n\nReturn')[0] || '';
      if (url.includes('fake')) return { relevant: true, entity: { name: 'Fakeco', type: 'company', company: 'Fakeco' }, signals: [{ family: 'hiring', strength: 'strong', claim: 'Hiring 10 SDRs', quote: 'Fakeco announced it is hiring ten SDRs immediately', confidence: 0.9 }] }; // fabricated -> dropped
      const name = url.includes('acme') ? 'Acme Ledger' : 'Brightpath Pay';
      const quote = url.includes('acme') ? 'Acme Ledger is hiring three SDRs to build outbound after its seed round.' : 'its current outreach tool keeps getting accounts restricted';
      return { relevant: true, entity: { name, type: 'company', company: name }, signals: [{ family: url.includes('acme') ? 'hiring' : 'complaint', strength: 'strong', claim: url.includes('acme') ? 'Hiring three SDRs' : 'Unhappy with current tool', quote: text.includes(quote) ? quote : text.slice(0, 40), confidence: 0.85 }] };
    }
    if (label.startsWith('outreach.draft')) return { why_now: 'Recent, verifiable trigger worth a conversation.', note: 'Saw the team is building outbound - happy to share what worked for similar teams. Open to connect?', evidence_used: ['E1'] };
    if (label.endsWith('.critic0') || label.includes('.critic')) return { scores: { specificity: 5, verifiability: 5, tone: 4, brevity: 5, ask: 4 }, unverifiable: [], rewrite_instruction: 'none' };
    if (label.startsWith('research.')) {
      const i = +label.split('.')[1];
      if (i === 0) return { thought: 'Search for the company first.', action: 'tool', tool: 'web_search', args: { query: 'Acme Ledger onboarding KYC' } };
      return { thought: 'Enough evidence.', action: 'finish', result: { facts: [{ claim: 'Onboarding completion fell 31% after the KYC redesign', quote: SENT, url: 'https://example.test/jobs/acme' }, { claim: 'Invented fact that is not in any page', quote: 'This sentence never appeared on any page that was retrieved.', url: 'https://example.test/x' }], gaps: ['no pricing page found'] } };
    }
    if (label.startsWith('pitch.draft')) return { headline: 'Recover the 31% onboarding drop', pitch: 'Your KYC redesign cut completion by 31%. A screen-aware agent can step in at the exact field where users stall.', evidence_used: ['F1'] };
    if (label === 'triage') {
      const t = (/REPLY:\n([\s\S]*?)\n\nReturn/.exec(prompt)?.[1] || '').toLowerCase();
      if (t.includes('unsubscribe') || t.includes('remove me')) return { label: 'unsubscribe', confidence: 0.98, reason: 'Asked to be removed', draft: 'Sorry for the bother, removing you now.' };
      if (t.includes('price') || t.includes('expensive')) return { label: 'objection_price', confidence: 0.9, reason: 'Mentions cost', draft: 'Fair - happy to share a smaller starting scope.' };
      if (t.includes('next week') || t.includes('interested')) return { label: 'interested', confidence: 0.93, reason: 'Wants to talk', draft: 'Great - does Tuesday or Wednesday work?' };
      return { label: 'question', confidence: 0.55, reason: 'Unclear intent', draft: 'Happy to clarify - what would help most?' };
    }
    if (label.startsWith('abm-icp.')) {
      if (+label.split('.')[1] === 0) return { thought: 'What does it do?', action: 'tool', tool: 'web_search', args: { query: 'ABMQ icp' } };
      return { thought: 'Done.', action: 'finish', result: { icp: /Zzyzx/.test(prompt) ? 'lender' : /WRONGICP/.test(prompt) ? 'wealth' : 'lender', business: 'Digital lender with a mobile app', quote: 'Acme Ledger is a digital lender offering personal loans through its mobile app.', url: 'https://acme-ledger.test/about', app_quote: 'Acme Ledger is a digital lender offering personal loans through its mobile app.', app_url: 'https://acme-ledger.test/about' } };
    }
    if (label === 'abm-events') {
      const idx = (re) => { const mm = new RegExp('\\[(\\d+)\\] [^\\n]*' + re).exec(prompt); return mm ? +mm[1] : -1; };
      return { events: [
        { cand: idx('KYC drop-off'), title: 'Acme Ledger CEO calls KYC drop-off the biggest challenge', quote: 'application drop-off at the KYC step remains the biggest challenge in the loan journey', event: 'Acme Ledger CEO named KYC-step application drop-off as the biggest challenge on the earnings call.', event_date: daysAgo(26), category: 'cx', trigger: 'L2', why_it_matters: 'A stated friction point in the journey', implication: 'Recovery of stalled applications may be a priority (inferred)', action: 'Ask who owns the KYC-step completion number' },
        { cand: idx('hire 200'), title: 'Acme Ledger to hire 200 collections agents', quote: 'Acme Ledger is hiring 200 collections agents to scale its contact centre', event: 'Acme Ledger is hiring 200 collections agents.', event_date: '', category: 'expansion', trigger: 'L4', why_it_matters: 'Contact-centre scale-up', implication: 'Cost pressure may follow (inferred)', action: 'Ask about collections cost' },
        { cand: idx('growth plan'), title: 'Acme Ledger to add one million customers via its app', quote: 'plans to add one million customers through its digital app this year', event: 'Acme Ledger plans to add one million customers through its app.', event_date: '', category: 'expansion', trigger: 'none', topic: 'U-ACQ', why_it_matters: 'Acquisition push', implication: 'More applications to complete (inferred)', action: 'Ask about completion targets' },
        { cand: idx('cricket'), title: 'Acme Ledger sponsors a cricket tournament', quote: 'Acme Ledger sponsors a cricket tournament for its customers', event: 'Sponsorship.', event_date: '', category: 'cx', trigger: 'none', topic: 'U-ACQ' },
        { cand: idx('KYC drop-off'), title: 'Acme Ledger wins an award (fabricated)', quote: 'Acme Ledger won the national best lender award in a record vote', event: 'x', event_date: '', category: 'cx', trigger: 'none' },
      ] };
    }
    if (label.startsWith('abm-signals.')) {
      if (+label.split('.')[1] === 0) return { thought: 'Search for company events.', action: 'tool', tool: 'web_search', args: { query: 'ABMQ signals' } };
      const recent = daysAgo(30);
      return { thought: 'Done.', action: 'finish', result: { signals: [
        { title: 'Acme Ledger launches instant personal loan journey in app', what_happened: 'Acme Ledger launched a new instant personal loan journey in its mobile app.', quote: 'launched a new instant personal loan journey in its mobile app this quarter', url: 'https://acme-ledger.test/leadership', date: recent, event_date: recent, category: 'digital', trigger: 'L1', why_it_matters: 'A new journey is an untested funnel', implication: 'Possible leakage at new steps (inferred)', action: 'Offer a journey teardown' },
        { title: 'Acme Ledger new instant personal loan journey goes live in app', what_happened: 'Same launch, second page.', quote: 'launched a new instant personal loan journey in its mobile app this quarter', url: 'https://acme-ledger.test/leadership2', date: recent, category: 'digital', trigger: 'L1' },
        { title: 'Acme Ledger digital transformation of the contact centre', what_happened: 'Acme Ledger announced a programme to rebuild its contact centre with AI.', quote: 'announced a digital transformation programme to rebuild its contact centre with AI', url: 'https://acme-ledger.test/leadership', date: recent, category: 'digital', trigger: 'L1', why_it_matters: 'Generic AI programme', implication: 'Budget appetite only', action: 'Context only' },
        { title: 'Invented merger (synthetic)', what_happened: 'Acme Ledger merged with a rival.', quote: 'Acme Ledger completed a merger with Globex Bank in a record deal.', url: 'https://example.test/x', date: recent, category: 'partnership' },
        { title: 'Acme Ledger Pune call centre opened (old)', what_happened: 'Acme Ledger opened a call centre in Pune in 2019.', quote: 'opened a call centre in Pune in 2019', url: 'https://acme-ledger.test/leadership', date: '2019-03-01', category: 'expansion', trigger: 'L4', why_it_matters: 'old', implication: 'old', action: 'none' },
        { title: 'Acme Ledger office furniture (synthetic, date not in source)', what_happened: 'Acme Ledger reported new office furniture.', quote: 'also reported new office furniture in March', url: 'https://acme-ledger.test/leadership', date: '2025-09-10', category: 'expansion', trigger: 'L4' },
        { title: 'Globex Bank launches a new loan app (other company)', what_happened: 'Another company launched an app.', quote: 'Globex Bank launched a new loan app', url: 'https://example.test/globex', date: recent, category: 'digital', trigger: 'L1' } ], gaps: [] } };
    }
    if (label.startsWith('abm-gap-')) {
      const role = label.split('.')[0].slice(8);
      if (+label.split('.')[1] === 0) return { thought: 'Try other angles.', action: 'tool', tool: 'web_search', args: { query: 'ABMQ gap ' + role } };
      return { thought: 'Done.', action: 'finish', result: { people: role === 'technical' ? [{ name: 'Ravi Menon', title: 'Chief Technology Officer', quote: 'Ravi Menon joined Acme Ledger as Chief Technology Officer last year.', url: 'https://acme-ledger.test/leadership' }] : [], signals: [], gaps: role === 'technical' ? [] : ['still nothing (synthetic)'] } };
    }
    if (label === 'abm-strategy' || label === 'abm-strategy2') {
      const ids = [...new Set([...(prompt.matchAll(/^(T\d) \|/gm))].map((x) => x[1]))];
      const o = { T6: [1, 1, 'Compliance is the likely blocker, so the one-pager goes first.', ['S1']], T9: [2, 1, 'Recap early (synthetic, violates the order rule).', []], T1: [1, 1, 'Start with the Champion; cites an id that does not exist.', ['S99']] };
      return { order: ids.map((id) => ({ touch_id: id, week: (o[id] || [])[0], day: (o[id] || [])[1], reason: (o[id] || [])[2] || 'Synthetic reason for ' + id, evidence: (o[id] || [])[3] || [] })), blocker_note: 'synthetic' };
    }
    if (label === 'abm-critic') return { issues: ['Synthetic issue: check the demo invite order.'] };
    if (label.startsWith('abm-') && /\.\d+$/.test(label) && !label.startsWith('abm-msgs')) {
      const role = label.split('.')[0].slice(4), i = +label.split('.')[1];
      if (i === 0) return { thought: 'Search for the person.', action: 'tool', tool: 'web_search', args: { query: 'ABMQ ' + role } };
      const P = { economic: { name: 'Meera Rao', title: 'Chief Digital Officer', quote: 'Meera Rao, Chief Digital Officer at Acme Ledger, said the app now serves 2 million monthly users.', url: 'https://acme-ledger.test/leadership' }, champion: { name: 'Dev Nair', title: 'Head of Contact Centre', quote: 'Dev Nair is Head of Contact Centre at Acme Ledger and leads 400 agents.', url: 'https://acme-ledger.test/leadership' }, risk: { name: 'Ghost Person', title: 'Chief Compliance Officer', quote: 'Ghost Person is the Chief Compliance Officer at Acme Ledger.', url: 'https://example.test/ghost' } };
      const sig = role === 'economic' ? [{ person: 'Meera Rao', claim: 'Says the app serves 2 million monthly users', quote: 'said the app now serves 2 million monthly users', url: 'https://acme-ledger.test/leadership' }] : [];
      const SAM = { name: 'Sam Iyer', title: 'Chief Operating Officer', quote: 'Sam Iyer is Chief Operating Officer at Acme Ledger.', url: 'https://acme-ledger.test/leadership' };
      return { thought: 'Enough evidence.', action: 'finish', result: { people: role === 'champion' ? [SAM, P.champion] : P[role] ? [P[role]] : [], signals: sig, gaps: P[role] ? [] : ['no public page found (synthetic)'] } };
    }
    if (label === 'profiles') return { profiles: ['Economic Buyer', 'Champion', 'Technical Evaluator', 'Risk / Compliance'].map((r) => ({ role: r, priorities: ['synthetic priority 1', 'synthetic priority 2', 'synthetic priority 3'], pain: 'synthetic pain', how_to_win: 'synthetic angle' })) };
    if (label.startsWith('abm-msgs.draft')) { const ids = [...new Set((prompt.match(/\bT\d[a-d]?(?= \|)/g) || []))]; return { messages: ids.map((id) => ({ touch_id: id, subject: 'Synthetic subject', body: 'Synthetic draft message for ' + id + '. [Your name]' })), evidence_used: ['C1'] }; }
    if (label === 'streams') return { streams: [{ name: 'Credit top-ups (synthetic)', who_pays: 'active customers', monthly_price: 1500, attach_low: 0.1, attach_base: 0.3, attach_high: 0.2, rationale: 'synthetic' }, { name: 'Agency white-label (synthetic)', who_pays: 'agencies', monthly_price: 9000, attach_low: 0.02, attach_base: 0.05, attach_high: 0.9, rationale: 'synthetic' }] };
    if (label === 'segments') { const names = (prompt.split('SEGMENTS:\n')[1] || '').split('\n\nReturn')[0].split('\n').filter(Boolean); return { segments: names.map((n, i) => ({ name: n, impact: 5 - (i % 4), reachability: 1 + ((i * 2) % 5), evidence: 3, urgency: 4 - (i % 3), reason: 'synthetic rating' })) }; }
    if (label === 'mirror') { const t = (prompt.split('WORDS:\n')[1] || '').split('\n\nReturn')[0]; return { mirrors: [{ quote: t.split('\n')[0].slice(0, 40), we_answer: 'a number we compute in code' }, { quote: 'a phrase nobody ever said out loud', we_answer: 'fabricated - must be dropped' }] }; }
    if (label === 'messaging') { const names = (prompt.split('SEGMENTS:\n')[1] || '').split('\n\nReturn')[0].split('\n').filter(Boolean); return { messages: names.map((n) => ({ segment: n, pain: 'synthetic pain', message: 'synthetic message', proof: 'a live demo on their data', objection: 'we already have a tool', reply: 'synthetic reply' })) }; }
    if (label === 'plays') return { plays: [{ name: 'Public funnel teardown (synthetic)', what: 'teardown', why_it_works: 'shows proof', audience_quote: 'We need proof not slides', cost: 5000, reach: 2000, paid_low: 0.001, paid_base: 0.004, paid_high: 0.9, impact: 5, feasibility: 4, safety_note: 'ask consent' }, { name: 'Free calculator (synthetic)', what: 'tool', why_it_works: 'lead bait', audience_quote: 'a phrase nobody said', cost: 2000, reach: 1000, paid_low: 0.002, paid_base: 0.01, paid_high: 0.02, impact: 3, feasibility: 5, safety_note: 'none' }] };
    if (label === 'risks') return { risks: [{ risk: 'Reply rates far below benchmark (synthetic)', likelihood: 3, impact: 5, early_warning: 'under kill line by week 2', mitigation: 'switch channel' }, { risk: 'Extra streams do not sell (synthetic)', likelihood: 4, impact: 2, early_warning: 'no customer would pay', mitigation: 'drop the stream' }] };
    if (label === 'gtm-narrative') return 'Synthetic narrative: numbers come from code.';
    if (label === 'roi-narrative') return 'Synthetic narrative: the case is positive only if the claimed lift holds; at half the lift it is marginal.';
    if (label === 'moments') return { moments: [{ start: 125, end: 168, hook: 'Most founders get this backwards', title: 'The backwards onboarding rule', caption_lines: ['Most founders', 'get this backwards'], platform: 'Reels', score: 4.5, reason: 'Contrarian hook, self-contained', risk: 'none' }, { start: 600, end: 612, hook: 'too short', title: 'Rejected by length rule', score: 3, reason: 'x' }] };
    return {};
  });
  const ABM_DOCS = [{ title: 'Leadership (synthetic)', url: 'https://acme-ledger.test/leadership', date: daysAgo(30), text: 'Meera Rao, Chief Digital Officer at Acme Ledger, said the app now serves 2 million monthly users. Dev Nair is Head of Contact Centre at Acme Ledger and leads 400 agents. Acme Ledger announced a digital transformation programme to rebuild its contact centre with AI. Acme Ledger opened a call centre in Pune in 2019. Ravi Menon joined Acme Ledger as Chief Technology Officer last year. Sam Iyer is Chief Operating Officer at Acme Ledger. Acme Ledger is a digital lender offering personal loans through its mobile app. Acme Ledger also reported new office furniture in March. Acme Ledger launched a new instant personal loan journey in its mobile app this quarter. Published ' + daysAgo(30) + '. Globex Bank launched a new loan app.' }];
  const DISC_DOCS = [
    { title: 'Acme Ledger CEO on earnings call: KYC drop-off is the biggest challenge', url: 'https://acme-ledger.test/newsroom/earnings-call', date: daysAgo(25), text: 'Acme Ledger CEO said on the earnings call that application drop-off at the KYC step remains the biggest challenge in the loan journey. The call was held on ' + daysAgo(26) + '.' },
    { title: 'Acme Ledger annual report', url: 'https://example.test/annual-report-fy26', text: 'Acme Ledger launched a new instant personal loan journey and cut application drop-off. This annual report covers FY26.' },
    { title: 'Acme Ledger blog', url: 'https://example.test/blog/ledger', text: 'Acme Ledger plans a new rewards programme.' },
    { title: 'Acme Ledger to hire 200 collections agents', url: 'https://acme-ledger.test/news/hiring', text: 'Published on ' + daysAgo(15) + '. Acme Ledger is hiring 200 collections agents to scale its contact centre.' },
    { title: 'Acme Ledger growth plan', url: 'https://acme-ledger.test/news/growth', date: daysAgo(50), text: 'Acme Ledger plans to add one million customers through its digital app this year, with a focus on growth in personal loans.' },
    { title: 'Acme Ledger sponsors cricket', url: 'https://acme-ledger.test/news/cricket', date: daysAgo(45), text: 'Acme Ledger sponsors a cricket tournament for its customers.' },
    { title: 'Globex Bank app launch', url: 'https://example.test/news/globex', date: daysAgo(10), text: 'Globex Bank launched a new loan app and onboarding journey.' },
    { title: 'Acme Ledger opened Pune hub', url: 'https://acme-ledger.test/news/pune-old', date: '2023-01-10', text: 'Acme Ledger opened a call centre hub in Pune.' },
  ];
  registerTool('web_search', { description: 'stub search', run: async ({ query, since }) => since ? DISC_DOCS : String(query).startsWith('ABMQ') ? ABM_DOCS : DOCS.map((d) => ({ ...d, text: d.text + ` (query: ${query})`.slice(0, 0) })) });
  registerTool('fetch_page', { description: 'stub fetch', run: async ({ url }) => ({ url, title: 'Stub page', text: SENT + ' ' + DOCS[0].text }) });
}
