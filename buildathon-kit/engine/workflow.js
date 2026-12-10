// Workflow runner: builds the ctx every workflow receives (budgeted llm/tool access, step tracing,
// evidence corpus) and runs a workflow definition to a result { title, columns, rows, report?, proof? }.
import { llmJson, llmText } from '../lib/llm.js';
import { getTool } from './tools.js';

export class BudgetError extends Error {}

const short = (v, n = 160) => { const s = typeof v === 'string' ? v : JSON.stringify(v); return s && s.length > n ? s.slice(0, n) + '...' : s; };

function summarize(v) {
  if (Array.isArray(v)) return `${v.length} items`;
  if (typeof v === 'string') return `${v.length} chars`;
  if (v && typeof v === 'object') return Object.keys(v).slice(0, 6).join(', ');
  return String(v ?? '');
}

export function makeCtx({ input, emit = () => {}, limits = {} }) {
  const budget = {
    llmCalls: 0, toolCalls: 0, startedAt: Date.now(),
    maxLlmCalls: limits.maxLlmCalls ?? 300, maxToolCalls: limits.maxToolCalls ?? 200, maxMs: limits.maxMs ?? 15 * 60 * 1000,
  };
  const corpus = []; // [{url,text}] everything fetched/searched - used to verify quotes
  const remember = (out) => {
    const add = (o) => { if (o && typeof o.text === 'string') corpus.push({ url: o.url || '', text: (o.title ? o.title + '\n' : '') + o.text, date: o.date || o.publishedDate || null }); };
    if (Array.isArray(out)) out.forEach(add); else if (out && typeof out === 'object') add(out);
  };
  const check = () => { if (Date.now() - budget.startedAt > budget.maxMs) throw new BudgetError('time budget exceeded'); };

  const ctx = {
    input, emit, budget, corpus,
    corpusText: () => corpus.map((c) => c.text).join('\n'),
    addCorpus: (url, text) => corpus.push({ url, text }),
    async llmJson(a) {
      check(); if (++budget.llmCalls > budget.maxLlmCalls) throw new BudgetError('LLM call budget exceeded');
      const t0 = Date.now(); const v = await llmJson(a); emit('llm', { label: a.label || 'json', ms: Date.now() - t0 }); return v;
    },
    async llmText(a) {
      check(); if (++budget.llmCalls > budget.maxLlmCalls) throw new BudgetError('LLM call budget exceeded');
      const t0 = Date.now(); const v = await llmText(a); emit('llm', { label: a.label || 'text', ms: Date.now() - t0 }); return v;
    },
    async tool(name, args = {}) {
      check(); if (++budget.toolCalls > budget.maxToolCalls) throw new BudgetError('tool call budget exceeded');
      const t = getTool(name); if (!t) throw new Error(`unknown tool: ${name}`);
      const t0 = Date.now(); const out = await t.run(args); remember(out);
      emit('tool', { name, ms: Date.now() - t0, args: short(args, 120) }); return out;
    },
    async step(name, fn) {
      emit('step_start', { name }); const t0 = Date.now();
      try { const v = await fn(); emit('step_end', { name, ms: Date.now() - t0, summary: summarize(v) }); return v; }
      catch (e) { emit('step_error', { name, message: e.message }); throw e; }
    },
    log: (message) => emit('log', { message: String(message) }),
  };
  return ctx;
}

export function normalizeInput(def, raw = {}) {
  const out = {};
  for (const f of def.inputs || []) {
    let v = raw[f.key];
    if (v === undefined || v === null || v === '') v = f.default;
    if ((v === undefined || v === '') && f.required) throw new Error(`Missing input: ${f.label || f.key}`);
    if (f.type === 'number' && v !== undefined && v !== '') { v = Number(v); if (Number.isNaN(v)) throw new Error(`${f.label || f.key} must be a number`); }
    if (typeof v === 'string') v = v.trim().slice(0, 20000);
    out[f.key] = v;
  }
  return out;
}

export async function runWorkflow(def, rawInput, { emit = () => {}, limits } = {}) {
  const input = normalizeInput(def, rawInput);
  const ctx = makeCtx({ input, emit, limits });
  const result = await def.run(input, ctx);
  if (!result || !Array.isArray(result.rows)) throw new Error('workflow must return { rows: [...] }');
  return { title: def.title, columns: result.columns, rows: result.rows, report: result.report, proof: result.proof, sections: result.sections, synthetic: !!result.synthetic || process.env.KIT_SYNTHETIC === '1', usage: { llmCalls: ctx.budget.llmCalls, toolCalls: ctx.budget.toolCalls, ms: Date.now() - ctx.budget.startedAt } };
}
