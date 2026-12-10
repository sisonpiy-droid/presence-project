// One company -> research agent (search + fetch tools) -> facts with verified quotes -> audit + grounded pitch.
import { agentLoop, writerCritic, verifyQuotes } from '../engine/loops.js';

const FACTS_SCHEMA = { type: 'object', required: ['facts'], properties: { facts: { type: 'array', items: { type: 'object', required: ['claim', 'quote', 'url'], properties: { claim: { type: 'string' }, quote: { type: 'string' }, url: { type: 'string' } } } }, gaps: { type: 'array', items: { type: 'string' } } } };
const DRAFT_SCHEMA = { type: 'object', required: ['headline', 'pitch', 'evidence_used'], properties: { headline: { type: 'string', maxLength: 140 }, pitch: { type: 'string', maxLength: 900 }, evidence_used: { type: 'array', items: { type: 'string' } } } };

export default {
  id: 'account-audit',
  title: 'Account Audit',
  description: 'Research one company with an agent loop, keep only quote-verified facts, and draft a grounded pitch angle.',
  inputs: [
    { key: 'company', label: 'Company', type: 'text', required: true },
    { key: 'url', label: 'Website (optional)', type: 'text', placeholder: 'https://...' },
    { key: 'angle', label: 'What are we looking for / selling', type: 'textarea', required: true, placeholder: 'e.g. onboarding friction in their lending app; we sell an in-app agent' },
    { key: 'maxSteps', label: 'Agent steps', type: 'number', default: 6 },
  ],
  async run(input, ctx) {
    const { result, trace } = await ctx.step('research agent', () => agentLoop(ctx, {
      goal: `Research ${input.company}${input.url ? ` (${input.url})` : ''}. Find facts relevant to: ${input.angle}. Prefer primary sources (their site, news, reviews). Each fact needs an exact quote copied from a page you actually retrieved, and that page's URL.`,
      tools: ['web_search', 'fetch_page'], finishShape: '{"facts":[{"claim","quote","url"}],"gaps":[strings: what you could not find]}', finishSchema: FACTS_SCHEMA,
      maxSteps: input.maxSteps, label: 'research',
    }));
    const { kept, dropped } = verifyQuotes(result.facts, ctx.corpusText(), (f) => f.quote);
    ctx.log(`${kept.length} facts verified, ${dropped.length} dropped (quote not found in retrieved text)`);
    const evidence = kept.map((f, i) => ({ id: `F${i + 1}`, claim: f.claim, quote: f.quote, url: f.url }));
    let pitch = null;
    if (evidence.length) {
      pitch = await ctx.step('write grounded pitch', () => writerCritic(ctx, {
        task: `Write a headline and a <=120-word pitch angle for ${input.company} about: ${input.angle}. Use only the evidence. No hype.`,
        evidence, rubric: [{ key: 'specificity', desc: 'uses the real facts' }, { key: 'verifiability', desc: 'no unsupported claims' }, { key: 'tone', desc: 'credible, not salesy' }],
        draftSchema: DRAFT_SCHEMA, textOf: (d) => `${d.headline}\n${d.pitch}`, label: 'pitch',
      }));
    }
    const rows = kept.map((f, i) => ({ rank: i + 1, name: f.claim, why_now: f.url, evidence: [{ claim: f.claim, quote: f.quote, url: f.url, tag: 'VERIFIED' }] }));
    return {
      columns: ['rank', 'name', 'why_now'], rows,
      report: pitch ? `${pitch.draft.headline}\n\n${pitch.draft.pitch}\n\nGaps: ${(result.gaps || []).join('; ') || 'none reported'}` : `No quote-verified facts found.\nGaps: ${(result.gaps || []).join('; ')}`,
      proof: { stats: [{ label: 'agent steps used', value: String(trace.length + 1) }, { label: 'facts verified', value: String(kept.length) }, { label: 'facts dropped', value: String(dropped.length) }, { label: 'pitch passed critic', value: pitch ? (pitch.passed ? 'yes' : 'no') : '-' }], limitation: 'Facts are only as good as the pages the agent retrieved.' },
    };
  },
};
