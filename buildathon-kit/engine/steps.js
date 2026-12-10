// Reusable steps shared by workflows. Each takes ctx first.
import { scoreSignals } from '../lib/score.js';
import { verifyQuotes, pmap } from './loops.js';

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

export async function planQueries(ctx, { icp, focus = '', max = 8 }) {
  const plan = await ctx.llmJson({
    system: 'You design web searches that surface people/companies showing real buying intent. Diverse queries: hiring posts, complaints about alternatives, launches, news, tool-comparison questions.',
    prompt: `ICP: ${icp}\nSignals that count: ${focus || '(you decide)'}\nReturn {"queries": [up to ${max} search queries], "disqualifiers": [short strings]}`,
    schema: { type: 'object', required: ['queries'], properties: { queries: { type: 'array', minItems: 1, maxItems: max, items: { type: 'string' } }, disqualifiers: { type: 'array', items: { type: 'string' } } } },
    label: 'plan',
  });
  return plan;
}

export async function collectSearch(ctx, queries, { perQuery = 6, cap = 40 } = {}) {
  const seen = new Map();
  await pmap(queries, async (q) => {
    try { for (const r of await ctx.tool('web_search', { query: q, n: perQuery })) if (r.url && !seen.has(r.url) && (r.text || '').length > 80) seen.set(r.url, { ...r, query: q }); }
    catch (e) { ctx.log(`search failed for "${q}": ${e.message}`); }
  }, 3);
  return [...seen.values()].slice(0, cap);
}

const SIGNAL_SCHEMA = {
  type: 'object', required: ['relevant', 'signals'],
  properties: {
    relevant: { type: 'boolean' },
    entity: { type: 'object', properties: { name: { type: 'string' }, type: { type: 'string' }, title: { type: 'string' }, company: { type: 'string' } } },
    signals: { type: 'array', items: { type: 'object', required: ['family', 'strength', 'claim', 'quote'], properties: { family: { type: 'string' }, strength: { type: 'string', enum: ['strong', 'medium', 'weak'] }, claim: { type: 'string' }, quote: { type: 'string' }, date: { type: 'string' }, confidence: { type: 'number', minimum: 0, maximum: 1 } } } },
  },
};

// One document -> verified signals. Quotes that are not literally in the doc are dropped (counted).
export async function extractSignals(ctx, doc, { icp, families = 'hiring, funding, launch, complaint, tool-comparison, leadership-change, expansion' }) {
  const out = await ctx.llmJson({
    system: 'Extract buying/relevance signals ONLY if directly supported by the text. Each signal needs an exact quote copied from the text (12+ chars). If nothing is supported, relevant=false and signals=[]. Never infer.',
    prompt: `ICP: ${icp}\nSignal families to look for: ${families}\n\nSOURCE URL: ${doc.url}\nPUBLISHED: ${doc.date || 'unknown'}\nTEXT:\n${doc.text}\n\nReturn {"relevant": bool, "entity": {"name","type":"person|company","title?","company?"}, "signals": [{"family","strength","claim","quote","date?","confidence"}]}`,
    schema: SIGNAL_SCHEMA, label: 'extract',
  });
  if (!out.relevant || !out.entity?.name) return { entity: null, signals: [], dropped: out.signals?.length || 0 };
  const { kept, dropped } = verifyQuotes(out.signals || [], doc.text, (s) => s.quote);
  return { entity: out.entity, signals: kept.map((s) => ({ ...s, url: doc.url, date: s.date || doc.date || undefined })), dropped: dropped.length };
}

export function aggregateEntities(extractions, { now = new Date() } = {}) {
  const map = new Map();
  for (const ex of extractions) {
    if (!ex?.entity) continue;
    const key = `${norm(ex.entity.name)}|${norm(ex.entity.company)}`;
    const cur = map.get(key) || { entity: ex.entity, signals: [] };
    cur.signals.push(...ex.signals); map.set(key, cur);
  }
  return [...map.values()].map((e) => ({ ...e, scored: scoreSignals(e.signals, { now }) })).filter((e) => e.scored.score > 0).sort((a, b) => b.scored.score - a.scored.score);
}
