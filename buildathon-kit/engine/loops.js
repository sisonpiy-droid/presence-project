// Agentic loop primitives. Providers are not required to support native tool calling:
// the model returns JSON actions, CODE executes tools, enforces budgets and verifies claims.
import { validate } from '../lib/validate.js';

export async function pmap(items, fn, concurrency = 4) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[‘’“”"'`]/g, '').replace(/\s+/g, ' ').trim();

// Keep only items whose quote literally appears in the corpus. This is the anti-hallucination gate.
export function verifyQuotes(items, corpus, getQuote = (i) => i.quote, minLen = 12) {
  const hay = norm(corpus); const kept = []; const dropped = [];
  for (const it of items) {
    const q = norm(getQuote(it));
    (q.length >= minLen && hay.includes(q) ? kept : dropped).push(it);
  }
  return { kept, dropped };
}

const STEP_SCHEMA = {
  type: 'object', required: ['action'],
  properties: { thought: { type: 'string' }, action: { type: 'string' }, tool: { type: 'string' }, args: { type: 'object' }, result: {} },
};
const LOOP_RULES = '\nYou are an agent. Each turn return JSON {"thought","action":"tool"|"finish","tool"?,"args"?,"result"?}. Use tools to gather evidence; never invent facts, URLs or quotes. When finished, action="finish" and result matches the requested shape. "action" must be exactly "tool" or "finish"; put the tool name in "tool" and its arguments in "args".';

// Bounded tool-using loop. Returns { result, trace }.
export async function agentLoop(ctx, { goal, tools, finishShape, finishSchema, system = '', maxSteps = 6, label = 'agent', obsLimit = 2500 }) {
  const allow = new Set(tools);
  const catalog = tools.map((n) => `- ${n}`).join('\n');
  const trace = [];
  const render = () => trace.map((h) => `#${h.i} thought: ${h.thought}\n   action taken: tool "${h.tool}" with args ${JSON.stringify(h.args)}\n   observation: ${h.observation}`).join('\n') || '(none yet)';
  for (let i = 0; i < maxSteps; i++) {
    const forced = i === maxSteps - 1;
    const prompt = `GOAL:\n${goal}\n\nALLOWED TOOLS: \n${catalog}\n\nFINAL RESULT SHAPE:\n${finishShape}\n\nHISTORY:\n${render()}\n\n${forced ? 'This is your LAST turn: you must finish now with action="finish".' : 'Choose the next action.'}`;
    const step = await ctx.llmJson({ system: system + LOOP_RULES, prompt, schema: STEP_SCHEMA, label: `${label}.${i}` });
    step.thought = step.thought || '';
    // tolerate a model that puts the tool name in action (seen with Gemini): treat it as a tool call
    if (step.action !== 'tool' && step.action !== 'finish' && allow.has(step.action)) { step.tool = step.action; step.action = 'tool'; }
    if (step.action !== 'tool' && step.action !== 'finish') step.action = step.result !== undefined ? 'finish' : 'tool';
    ctx.emit('agent_step', { loop: label, i, thought: step.thought, action: step.action, tool: step.tool || null, args: step.args || null });
    if (step.action === 'finish') {
      const errs = finishSchema ? validate(step.result, finishSchema) : [];
      if (!errs.length) return { result: step.result, trace };
      if (forced) throw new Error(`agent finished with invalid result: ${errs.slice(0, 3).join('; ')}`);
      trace.push({ i, thought: step.thought, tool: 'finish', args: {}, observation: `REJECTED - invalid result: ${errs.slice(0, 3).join('; ')}` });
      continue;
    }
    if (forced) throw new Error('agent did not finish within its step budget');
    let obs;
    if (!allow.has(step.tool)) obs = { error: `tool not allowed: ${step.tool}` };
    else { try { obs = await ctx.tool(step.tool, step.args || {}); } catch (e) { obs = { error: String(e.message || e) }; } }
    const text = JSON.stringify(obs);
    trace.push({ i, thought: step.thought, tool: step.tool, args: step.args || {}, observation: text.length > obsLimit ? text.slice(0, obsLimit) + '...[truncated]' : text });
    ctx.emit('observation', { loop: label, i, preview: text.slice(0, 200) });
  }
  throw new Error('agent loop exhausted');
}

const CRITIC_SCHEMA = {
  type: 'object', required: ['scores', 'unverifiable', 'rewrite_instruction'],
  properties: { scores: { type: 'object' }, unverifiable: { type: 'array', items: { type: 'string' } }, rewrite_instruction: { type: 'string' } },
};

// Writer <-> critic with CODE-side gates: evidence ids must exist, banned phrases, length caps.
// evidence: [{id, claim, quote?, url?}]; draftSchema must produce `evidence_used: string[]`.
export async function writerCritic(ctx, { task, evidence = [], rubric, draftSchema, textOf, banned = [], maxChars, minAvg = 4, maxRounds = 2, system = '', label = 'writer' }) {
  const ids = new Set(evidence.map((e) => e.id));
  const evText = evidence.map((e) => `[${e.id}] ${e.claim}${e.quote ? ` - "${e.quote}"` : ''}${e.url ? ` (${e.url})` : ''}`).join('\n') || '(no evidence provided)';
  const rubricText = rubric.map((r) => `${r.key}: ${r.desc}`).join('\n');
  let feedback = ''; let best = null; const rounds = [];
  for (let r = 0; r <= maxRounds; r++) {
    const draft = await ctx.llmJson({ system, prompt: `${task}\n\nEVIDENCE (the only facts you may use; cite ids in evidence_used):\n${evText}${feedback ? `\n\nFIX THESE ISSUES FROM THE LAST DRAFT:\n${feedback}` : ''}`, schema: draftSchema, label: `${label}.draft${r}` });
    const text = textOf ? textOf(draft) : JSON.stringify(draft);
    const issues = [];
    const badIds = (draft.evidence_used || []).filter((id) => !ids.has(id));
    if (badIds.length) issues.push(`cites unknown evidence ids: ${badIds.join(', ')}`);
    if (evidence.length && !(draft.evidence_used || []).length) issues.push('cites no evidence');
    for (const b of banned) if (norm(text).includes(norm(b))) issues.push(`contains banned phrase "${b}"`);
    if (maxChars && text.length > maxChars) issues.push(`too long (${text.length} > ${maxChars})`);
    const critic = await ctx.llmJson({
      system: 'You are a strict reviewer. Score each rubric dimension 0-5. List any claim in the draft that is NOT supported by the evidence under "unverifiable". Give one concrete rewrite_instruction.',
      prompt: `RUBRIC:\n${rubricText}\n\nEVIDENCE:\n${evText}\n\nDRAFT:\n${text}`, schema: CRITIC_SCHEMA, label: `${label}.critic${r}`,
    });
    const vals = rubric.map((x) => Number(critic.scores?.[x.key])).filter((n) => !Number.isNaN(n));
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const pass = avg >= minAvg && !critic.unverifiable.length && !issues.length;
    const rec = { round: r, avg: +avg.toFixed(2), unverifiable: critic.unverifiable, issues, pass };
    rounds.push(rec);
    ctx.emit('critic', { loop: label, ...rec });
    if (!best || avg - issues.length > best.score) best = { draft, critic, score: avg - issues.length, avg, issues };
    if (pass) return { draft, critic, avg, passed: true, rounds };
    feedback = [...issues, ...critic.unverifiable.map((u) => `unsupported: ${u}`), critic.rewrite_instruction].filter(Boolean).join('\n');
  }
  return { draft: best.draft, critic: best.critic, avg: best.avg, passed: false, rounds };
}
