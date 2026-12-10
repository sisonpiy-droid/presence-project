// One LLM wrapper for the whole day: JSON-schema output, validation + one repair retry,
// disk cache, OFFLINE mode, per-call cost/token log. Gemini primary, Anthropic fallback.
//
// env: GEMINI_API_KEY (GEMINI_MODEL), ANTHROPIC_API_KEY (ANTHROPIC_MODEL), LLM_PROVIDER=gemini|anthropic,
//      OFFLINE=1 (cache only), KIT_LOG_DIR (default ./runs)
import fs from 'node:fs';
import path from 'node:path';
import { cached } from './cache.js';
import { validate } from './validate.js';

const LOG_DIR = process.env.KIT_LOG_DIR || path.resolve(process.cwd(), 'runs');

function logCall(rec) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(path.join(LOG_DIR, 'llm_calls.jsonl'), JSON.stringify({ at: new Date().toISOString(), ...rec }) + '\n');
  } catch { /* logging must never break a demo */ }
}

let mockFn = null;
// Tests / offline demos: setMockLlm(({system,prompt,json,media,label}) => object|string)
export function setMockLlm(fn) { mockFn = fn; }

export function provider() {
  if (mockFn) return 'mock';
  const p = process.env.LLM_PROVIDER;
  if (p) return p;
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  return 'none';
}

async function callGemini({ system, prompt, json, media }) {
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const parts = [];
  if (media) parts.push({ fileData: { fileUri: media, mimeType: 'video/mp4' } }); // public YouTube URL works here
  parts.push({ text: prompt });
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0.3, ...(json ? { responseMimeType: 'application/json' } : {}) },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  body.toolConfig = { functionCallingConfig: { mode: 'NONE' } }; // our agent loops use JSON actions, not native function calls (Gemini 3 otherwise answers MALFORMED_FUNCTION_CALL)
  let data, text = '';
  for (let tries = 0; tries < 3 && !text; tries++) { // Gemini sometimes returns an empty candidate: retry before giving up
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify(body),
    });
    data = await r.json();
    if (!r.ok) throw new Error(`gemini ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
    text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') ?? '';
    if (!text && process.env.LLM_DEBUG) console.error('EMPTY gemini', JSON.stringify({ fin: data.candidates?.[0]?.finishReason, pf: data.promptFeedback, u: data.usageMetadata }).slice(0, 300));
  }
  const u = data.usageMetadata || {};
  return { text, model, tokensIn: u.promptTokenCount || 0, tokensOut: u.candidatesTokenCount || 0 };
}

async function callAnthropic({ system, prompt }) {
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 4096, system, messages: [{ role: 'user', content: prompt }] }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(`anthropic ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
  const text = (data.content || []).map((c) => c.text || '').join('');
  return { text, model, tokensIn: data.usage?.input_tokens || 0, tokensOut: data.usage?.output_tokens || 0 };
}

async function raw(args) {
  const p = provider();
  if (p === 'mock') {
    const out = await mockFn(args);
    return { text: typeof out === 'string' ? out : JSON.stringify(out), model: 'mock', tokensIn: 0, tokensOut: 0 };
  }
  if (p === 'gemini') return callGemini(args);
  if (p === 'anthropic') return callAnthropic(args);
  throw new Error('No LLM key: set GEMINI_API_KEY or ANTHROPIC_API_KEY (or OFFLINE=1 with a warm cache)');
}

export function extractJson(text) {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  try { return JSON.parse(t); } catch { /* fall through */ }
  const a = t.search(/[\[{]/);
  const b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error('no JSON found in model output');
}

// Plain text call (cached).
export async function llmText({ system = '', prompt, label = 'text', media }) {
  return cached('llm-text', { system, prompt, media, p: provider(), m: process.env.GEMINI_MODEL }, async () => {
    const t0 = Date.now();
    const out = await raw({ system, prompt, json: false, media, label });
    logCall({ label, ms: Date.now() - t0, model: out.model, tokensIn: out.tokensIn, tokensOut: out.tokensOut });
    return out.text;
  });
}

// Structured call: returns parsed + validated JSON. One repair retry feeding the errors back.
export async function llmJson({ system = '', prompt, schema, label = 'json', media }) {
  const key = { system, prompt, schema, media, p: provider(), m: process.env.GEMINI_MODEL };
  return cached('llm-json', key, async () => {
    let lastErr = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const t0 = Date.now();
      const p = attempt === 0 ? prompt : `${prompt}\n\nYour previous reply was invalid: ${lastErr}\nReturn ONLY corrected JSON.`;
      const out = await raw({ system: system + '\nReturn ONLY valid JSON. No prose.', prompt: p, json: true, media, label });
      logCall({ label, attempt, ms: Date.now() - t0, model: out.model, tokensIn: out.tokensIn, tokensOut: out.tokensOut });
      if (process.env.LLM_DEBUG) console.error('RAW', label, attempt, String(out.text).slice(0, 500).replace(/\s+/g, ' '));
      try {
        const v = extractJson(out.text);
        const errs = schema ? validate(v, schema) : [];
        if (!errs.length) return v;
        lastErr = errs.slice(0, 5).join('; ');
      } catch (e) { lastErr = String(e.message || e); }
    }
    throw new Error(`llmJson(${label}) failed after repair: ${lastErr}`);
  });
}

// Summarize cost from the log (tokens only; price per model is yours to plug in).
export function costSummary(pricePerMTokIn = 0, pricePerMTokOut = 0) {
  const f = path.join(LOG_DIR, 'llm_calls.jsonl');
  if (!fs.existsSync(f)) return { calls: 0, tokensIn: 0, tokensOut: 0, usd: 0 };
  const rows = fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const tokensIn = rows.reduce((s, r) => s + (r.tokensIn || 0), 0);
  const tokensOut = rows.reduce((s, r) => s + (r.tokensOut || 0), 0);
  return { calls: rows.length, tokensIn, tokensOut, usd: (tokensIn * pricePerMTokIn + tokensOut * pricePerMTokOut) / 1e6 };
}
