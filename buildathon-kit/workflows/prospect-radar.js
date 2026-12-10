// ICP text -> queries -> web evidence -> verified signals -> deterministic score -> grounded outreach (writer<->critic).
import { pmap, writerCritic } from '../engine/loops.js';
import { planQueries, collectSearch, extractSignals, aggregateEntities } from '../engine/steps.js';

const DRAFT_SCHEMA = { type: 'object', required: ['why_now', 'note', 'evidence_used'], properties: { why_now: { type: 'string', maxLength: 220 }, note: { type: 'string', maxLength: 300 }, evidence_used: { type: 'array', items: { type: 'string' } } } };
const RUBRIC = [
  { key: 'specificity', desc: 'references one concrete, true thing about this person/company' },
  { key: 'verifiability', desc: 'every claim maps to the evidence list' },
  { key: 'tone', desc: 'peer-to-peer, not salesy, no flattery' },
  { key: 'brevity', desc: 'note <= 280 chars, no filler' },
  { key: 'ask', desc: 'low-friction, clear reason to connect' },
];

export default {
  id: 'prospect-radar',
  title: 'Prospect Radar',
  description: 'Find who is worth contacting this week and why: web signals with verified quotes, explainable score, grounded outreach draft.',
  inputs: [
    { key: 'icp', label: 'ICP (who you sell to)', type: 'textarea', required: true, placeholder: 'e.g. Series A fintech founders in India hiring their first SDR' },
    { key: 'signals', label: 'What counts as buying interest (optional)', type: 'textarea', placeholder: 'e.g. hiring SDRs, complaining about Apollo, new funding' },
    { key: 'offer', label: 'What you offer (for the note)', type: 'text', placeholder: 'one line' },
    { key: 'limit', label: 'Rows to return', type: 'number', default: 10 },
  ],
  async run(input, ctx) {
    const plan = await ctx.step('plan queries', () => planQueries(ctx, { icp: input.icp, focus: input.signals }));
    const docs = await ctx.step('collect evidence', () => collectSearch(ctx, plan.queries, { perQuery: 6, cap: Math.max(input.limit * 3, 12) }));
    let droppedSignals = 0;
    const extractions = await ctx.step('extract verified signals', () => pmap(docs, async (d) => {
      try { const x = await extractSignals(ctx, d, { icp: input.icp }); droppedSignals += x.dropped; return x; }
      catch (e) { ctx.log(`extract failed for ${d.url}: ${e.message}`); return null; }
    }, 4));
    const ranked = (await ctx.step('score entities', async () => aggregateEntities(extractions.filter(Boolean)))).slice(0, input.limit);

    let passed = 0; const avgs = [];
    const rows = await ctx.step('write grounded outreach', () => pmap(ranked, async (e, i) => {
      const evidence = e.scored.breakdown.slice(0, 4).map((b, k) => ({ id: `E${k + 1}`, claim: b.claim, url: b.url, quote: e.signals.find((s) => s.claim === b.claim)?.quote }));
      const res = await writerCritic(ctx, {
        task: `Write a LinkedIn connection note (<=280 chars) and a one-line why_now for ${e.entity.name}${e.entity.company ? ` (${e.entity.company})` : ''}. Our offer: ${input.offer || 'n/a'}. Reference exactly one verifiable signal. No pitch, no links, no emojis, no flattery.`,
        evidence, rubric: RUBRIC, draftSchema: DRAFT_SCHEMA, textOf: (d) => `${d.why_now}\n${d.note}`, maxChars: 560,
        banned: ['i came across your profile', 'hope this finds you well', 'delve', 'leverage', "in today's fast-paced"], label: 'outreach',
      });
      if (res.passed) passed++; avgs.push(res.avg);
      return {
        rank: i + 1, name: e.entity.name, title: e.entity.title || '', company: e.entity.company || '', score: e.scored.score,
        why_now: res.draft.why_now, draft: res.draft.note, signals: Object.keys(e.scored.families).join(', '), critic: `${res.avg.toFixed(1)}/5${res.passed ? '' : ' (not passed)'}`,
        evidence: e.signals.map((s) => ({ claim: s.claim, quote: s.quote, url: s.url, date: s.date, tag: 'VERIFIED' })), breakdown: e.scored.breakdown,
      };
    }, 3));

    const total = extractions.filter(Boolean).reduce((a, x) => a + x.signals.length, 0);
    return {
      columns: ['rank', 'name', 'company', 'score', 'why_now', 'signals', 'critic'], rows,
      proof: { stats: [
        { label: 'pages read', value: String(docs.length) }, { label: 'verified signals', value: String(total) },
        { label: 'claims dropped (quote not in source)', value: String(droppedSignals) }, { label: 'drafts passing critic', value: rows.length ? `${passed}/${rows.length}` : '0/0' },
        { label: 'avg critic score', value: avgs.length ? (avgs.reduce((a, b) => a + b, 0) / avgs.length).toFixed(1) : '-' },
      ], limitation: 'Evidence comes from indexed public pages; recency depends on the search index. Hand-verify a sample before quoting precision.' },
    };
  },
};
