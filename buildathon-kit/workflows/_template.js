// COPY THIS FILE to workflows/<your-id>.js (no leading underscore) and it appears in the UI automatically.
// A workflow = declared inputs + run(input, ctx) -> { columns, rows, report?, proof? }.
//
// ctx gives you (all budgeted, traced and cached):
//   ctx.llmJson({system,prompt,schema,label})   structured model call, validated, one repair retry
//   ctx.llmText({system,prompt,label})          plain text
//   ctx.tool('web_search'|'fetch_page'|'youtube_channel', args)
//   ctx.step('name', async () => ...)           shows up as a step in the live trace
//   ctx.log('message')                          free-form trace line
// Engine helpers: agentLoop, writerCritic, verifyQuotes, pmap  (engine/loops.js)
//                 planQueries, collectSearch, extractSignals, aggregateEntities (engine/steps.js)
//                 scoreSignals, recallAtN, precisionAtN (lib/score.js), recoveryModel, sensitivity (lib/funnel.js)
//
// Row contract (what the UI renders): { name, score?, why_now?, draft?, evidence: [{claim, url, quote?, date?, tag?}] }
// Everything you show as a fact must carry evidence (url + quote). Scoring/arithmetic stays in code.
import { pmap, verifyQuotes } from '../engine/loops.js';

export default {
  id: 'example-echo',
  title: 'Example (template)',
  description: 'Copy me. Reads a topic, finds sources, extracts one verified claim per source.',
  inputs: [
    { key: 'topic', label: 'Topic', type: 'text', required: true, placeholder: 'e.g. Indian NBFC onboarding complaints' },
    { key: 'limit', label: 'Max sources', type: 'number', default: 5 },
  ],
  async run(input, ctx) {
    const docs = await ctx.step('collect', async () => ctx.tool('web_search', { query: input.topic, n: input.limit }));
    const rows = await ctx.step('extract', async () => pmap(docs, async (d) => {
      const out = await ctx.llmJson({
        system: 'Return one factual claim from the text with an exact supporting quote.',
        prompt: `TOPIC: ${input.topic}\nTEXT:\n${d.text}\nReturn {"claim": string, "quote": string}`,
        schema: { type: 'object', required: ['claim', 'quote'], properties: { claim: { type: 'string' }, quote: { type: 'string' } } },
        label: 'extract',
      });
      const ok = verifyQuotes([out], d.text).kept.length === 1;
      return ok ? { name: d.title, why_now: out.claim, evidence: [{ claim: out.claim, quote: out.quote, url: d.url, tag: 'VERIFIED' }] } : null;
    }, 3));
    const kept = rows.filter(Boolean).map((r, i) => ({ rank: i + 1, ...r }));
    return { columns: ['rank', 'name', 'why_now'], rows: kept, proof: { stats: [{ label: 'sources read', value: String(docs.length) }, { label: 'claims verified', value: String(kept.length) }], limitation: 'Template workflow.' } };
  },
};
