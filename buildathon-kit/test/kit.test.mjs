import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'));
process.env.KIT_CACHE_DIR = path.join(tmp, 'cache');
process.env.KIT_LOG_DIR = path.join(tmp, 'runs');
delete process.env.OFFLINE;

const { cached, cacheGet } = await import('../lib/cache.js');
const { validate } = await import('../lib/validate.js');
const { scoreSignals, recencyDecay, recallAtN, precisionAtN, rank } = await import('../lib/score.js');
const { recoveryModel, sensitivity, breakEvenLift, input, provenance } = await import('../lib/funnel.js');
const { toCsv, parseCsv } = await import('../lib/csv.js');
const { llmJson, extractJson, costSummary } = await import('../lib/llm.js');
const { isoDurationToSec, clipGap, embedUrl } = await import('../lib/youtube.js');

test('cache: miss then hit, OFFLINE miss throws', async () => {
  let n = 0;
  const a = await cached('t', { q: 1 }, async () => ++n);
  const b = await cached('t', { q: 1 }, async () => ++n);
  assert.equal(a, 1); assert.equal(b, 1); assert.equal(n, 1);
  process.env.OFFLINE = '1';
  await assert.rejects(() => cached('t', { q: 999 }, async () => 1), /OFFLINE=1/);
  assert.equal(await cached('t', { q: 1 }, async () => 5), 1);
  delete process.env.OFFLINE;
  assert.equal(cacheGet('t', { q: 'never' }), undefined);
});

test('validate: required, enum, array items, bounds', () => {
  const schema = { type: 'object', required: ['label', 'confidence'], properties: { label: { type: 'string', enum: ['a', 'b'] }, confidence: { type: 'number', minimum: 0, maximum: 1 }, tags: { type: 'array', items: { type: 'string' } } } };
  assert.deepEqual(validate({ label: 'a', confidence: 0.5, tags: ['x'] }, schema), []);
  assert.ok(validate({ label: 'z', confidence: 2 }, schema).length === 2);
  assert.ok(validate({ label: 'a' }, schema).some((e) => e.includes('confidence')));
  assert.ok(validate({ label: 'a', confidence: 1, tags: [1] }, schema).length === 1);
});

test('score: decay, evidence required, stale dropped, stacking, family cap', () => {
  const now = new Date('2026-12-10T00:00:00Z');
  assert.ok(Math.abs(recencyDecay(45) - 0.5) < 1e-9);
  const fresh = scoreSignals([{ family: 'hiring', strength: 'strong', date: '2026-12-09', confidence: 1, url: 'u' }], { now });
  const old = scoreSignals([{ family: 'hiring', strength: 'strong', date: '2026-08-01', confidence: 1, url: 'u' }], { now });
  assert.ok(fresh.score > old.score);
  assert.equal(scoreSignals([{ family: 'x', strength: 'strong', date: '2026-12-09', confidence: 1 }], { now }).score, 0, 'no evidence -> 0');
  assert.equal(scoreSignals([{ family: 'x', strength: 'strong', date: '2024-01-01', confidence: 1, url: 'u' }], { now }).score, 0, 'stale dropped');
  const two = scoreSignals([{ family: 'a', strength: 'medium', date: '2026-12-09', confidence: 1, url: 'u' }, { family: 'b', strength: 'medium', date: '2026-12-09', confidence: 1, url: 'u' }], { now });
  const one = scoreSignals([{ family: 'a', strength: 'medium', date: '2026-12-09', confidence: 1, url: 'u' }, { family: 'a', strength: 'medium', date: '2026-12-09', confidence: 1, url: 'u' }], { now });
  assert.ok(two.score > one.score, 'independent families beat repeated family');
  const many = scoreSignals(Array.from({ length: 20 }, () => ({ family: 'a', strength: 'strong', date: '2026-12-09', confidence: 1, url: 'u' })), { now, familyCap: 4 });
  assert.equal(many.families.a, 4);
});

test('score: rank + recall + precision helpers', () => {
  const r = rank([{ id: 'a', score: 1 }, { id: 'b', score: 3 }, { id: 'c', score: 2 }]);
  assert.deepEqual(r.map((x) => x.id), ['b', 'c', 'a']);
  assert.deepEqual(recallAtN(['b', 'c', 'a'], ['a', 'z'], 2).hits, []);
  assert.equal(recallAtN(['b', 'c', 'a'], ['a', 'c'], 3).recall, 1);
  assert.equal(precisionAtN([true, true, false, true], 3).precision, 2 / 3);
});

test('funnel: lift scale monotonic, zero lift loses the monthly cost, break-even consistent', () => {
  const i = { monthlyStarts: input(10000, 'ASSUMPTION'), completionRate: input(0.4, 'VERIFIED', 'u'), valuePerCompletion: input(500, 'ASSUMPTION'), liftRelative: input(0.15, 'CLAIM', 'u'), monthlyCost: input(200000, 'ASSUMPTION') };
  const s = sensitivity(i);
  for (let k = 1; k < s.length; k++) assert.ok(s[k].monthlyNet >= s[k - 1].monthlyNet);
  assert.equal(s[0].monthlyNet, -200000);
  const be = breakEvenLift(i);
  const atBe = recoveryModel({ ...i, liftRelative: input(be, 'ASSUMPTION') });
  assert.ok(Math.abs(atBe.monthlyNet) < 5, 'net ~ 0 at break-even lift');
  assert.equal(provenance(i).find((p) => p.input === 'liftRelative').tag, 'CLAIM');
  assert.throws(() => input(1, 'MAYBE'));
});

test('csv: round trip with quotes, commas, newlines', () => {
  const rows = [{ a: 'x,y', b: 'he said "hi"', c: 'line1\nline2' }, { a: '1', b: '', c: 'z' }];
  const back = parseCsv(toCsv(rows));
  assert.deepEqual(back, rows);
});

test('llm: extractJson handles fences and prose; llmJson repairs once then caches', async () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Sure! {"a":2} hope that helps'), { a: 2 });

  process.env.GEMINI_API_KEY = 'test-key'; process.env.LLM_PROVIDER = 'gemini';
  let calls = 0;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    calls++;
    const text = calls === 1 ? '{"label":"nope"}' : '{"label":"a"}';
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }) };
  };
  try {
    const schema = { type: 'object', required: ['label'], properties: { label: { type: 'string', enum: ['a', 'b'] } } };
    const v = await llmJson({ prompt: 'classify', schema, label: 'test' });
    assert.deepEqual(v, { label: 'a' }); assert.equal(calls, 2, 'one repair retry');
    const again = await llmJson({ prompt: 'classify', schema, label: 'test' });
    assert.deepEqual(again, { label: 'a' }); assert.equal(calls, 2, 'second call served from cache');
    const c = costSummary();
    assert.equal(c.calls, 2); assert.equal(c.tokensIn, 20);
  } finally { globalThis.fetch = realFetch; delete process.env.GEMINI_API_KEY; delete process.env.LLM_PROVIDER; }
});

test('llm: gives up with a clear error after the repair also fails', async () => {
  process.env.GEMINI_API_KEY = 'k'; process.env.LLM_PROVIDER = 'gemini';
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'not json at all' }] } }] }) });
  try { await assert.rejects(() => llmJson({ prompt: 'x-fail', schema: { type: 'object' }, label: 'fail' }), /failed after repair/); }
  finally { globalThis.fetch = realFetch; delete process.env.GEMINI_API_KEY; delete process.env.LLM_PROVIDER; }
});

test('youtube helpers: duration parse, clip gap, embed url', () => {
  assert.equal(isoDurationToSec('PT1H2M3S'), 3723); assert.equal(isoDurationToSec('PT45S'), 45); assert.equal(isoDurationToSec('bad'), 0);
  const now = new Date('2026-12-10T00:00:00Z');
  const up = [
    { id: 'a', publishedAt: '2026-12-01T00:00:00Z', seconds: 3600, views: 9000, isShort: false },
    { id: 'b', publishedAt: '2026-11-20T00:00:00Z', seconds: 3000, views: 5000, isShort: false },
    { id: 'c', publishedAt: '2026-11-10T00:00:00Z', seconds: 3300, views: 7000, isShort: false },
    { id: 'd', publishedAt: '2026-11-02T00:00:00Z', seconds: 2900, views: 4000, isShort: false },
  ]; // 4 long uploads in 60 days = 2/month, no shorts -> gap
  const g = clipGap(up, now);
  assert.equal(g.gap, true); assert.equal(g.bestUntappedEpisode.id, 'a'); assert.equal(g.shortShare, 0);
  assert.equal(embedUrl('abc', 12.4, 40.2), 'https://www.youtube.com/embed/abc?start=12&end=41&rel=0');
});
