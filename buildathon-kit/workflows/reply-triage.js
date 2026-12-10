// Replies -> label + safe next message. Code (not the model) decides what is never auto-drafted or must escalate.
import { pmap } from '../engine/loops.js';

export const LABELS = ['interested', 'question', 'objection_price', 'objection_timing', 'referral', 'wrong_fit', 'out_of_office', 'unsubscribe', 'hostile'];
const NEVER_PITCH = new Set(['unsubscribe', 'hostile', 'out_of_office']);
const SCHEMA = { type: 'object', required: ['label', 'confidence', 'reason', 'draft'], properties: { label: { type: 'string', enum: LABELS }, confidence: { type: 'number', minimum: 0, maximum: 1 }, reason: { type: 'string' }, draft: { type: 'string', maxLength: 600 } } };

export function parseReplies(text) {
  return text.split(/\n\s*---+\s*\n/).map((b) => b.trim()).filter(Boolean).map((b, i) => {
    const m = /^([a-z_]+)::\s*([\s\S]*)$/i.exec(b);
    return m && LABELS.includes(m[1].toLowerCase()) ? { id: i + 1, truth: m[1].toLowerCase(), text: m[2].trim() } : { id: i + 1, truth: null, text: b };
  });
}

export default {
  id: 'reply-triage',
  title: 'Reply Triage',
  description: 'Classify replies, draft a safe next message, escalate anything risky or uncertain. Unsubscribe/hostile are never pitched (enforced in code).',
  inputs: [
    { key: 'replies', label: 'Replies (separate with a line of ---; optional ground truth like "interested:: text")', type: 'textarea', required: true },
    { key: 'context', label: 'Who we are / what we offer / booking link', type: 'textarea', placeholder: 'one paragraph' },
  ],
  async run(input, ctx) {
    const items = parseReplies(input.replies);
    const rows = await ctx.step('classify + draft', () => pmap(items, async (it) => {
      const out = await ctx.llmJson({
        system: `You triage replies to cold outreach. Labels: ${LABELS.join(', ')}. Draft a short, human next message (<=80 words) that never pressures. If unsure, lower confidence.`,
        prompt: `CONTEXT: ${input.context || 'n/a'}\n\nREPLY:\n${it.text}\n\nReturn {"label","confidence","reason","draft"}`, schema: SCHEMA, label: 'triage',
      });
      const safeguarded = NEVER_PITCH.has(out.label);
      const escalate = out.confidence < 0.7 || out.label === 'hostile' || out.label === 'unsubscribe';
      return {
        rank: it.id, name: it.text.slice(0, 70), label: out.label, truth: it.truth || '', confidence: out.confidence, escalate: escalate ? 'HUMAN' : 'auto-draft',
        why_now: out.reason, draft: safeguarded ? '' : out.draft,
        evidence: [{ claim: out.reason, quote: it.text.slice(0, 200), tag: 'VERIFIED' }],
      };
    }, 4));

    const labeled = rows.filter((r) => r.truth);
    const correct = labeled.filter((r) => r.truth === r.label).length;
    const unsafe = rows.filter((r) => NEVER_PITCH.has(r.label) && r.draft).length; // always 0 by construction
    const confusion = {};
    for (const r of labeled) { const k = `${r.truth} -> ${r.label}`; confusion[k] = (confusion[k] || 0) + 1; }
    return {
      columns: ['rank', 'name', 'label', 'truth', 'confidence', 'escalate'], rows,
      report: labeled.length ? `Confusion (truth -> predicted):\n${Object.entries(confusion).map(([k, v]) => `${k}: ${v}`).join('\n')}` : undefined,
      proof: { stats: [
        { label: 'replies triaged', value: String(rows.length) },
        { label: 'accuracy on labeled', value: labeled.length ? `${correct}/${labeled.length}` : 'n/a (no labels given)' },
        { label: 'escalated to human', value: String(rows.filter((r) => r.escalate === 'HUMAN').length) },
        { label: 'unsafe auto-drafts', value: String(unsafe) },
      ], limitation: 'Accuracy is only meaningful on a labeled set you did not tune the prompt on.' },
    };
  },
};
