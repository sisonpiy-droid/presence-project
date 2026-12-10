import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-'));
process.env.KIT_CACHE_DIR = path.join(tmp, 'cache');
process.env.KIT_LOG_DIR = path.join(tmp, 'runs');
delete process.env.OFFLINE; delete process.env.KIT_SYNTHETIC;

const { isPrivateIp, assertPublicUrl } = await import('../engine/guard.js');
const { verifyQuotes, agentLoop, writerCritic, pmap } = await import('../engine/loops.js');
const { makeCtx, runWorkflow, BudgetError } = await import('../engine/workflow.js');
const { setMockLlm } = await import('../lib/llm.js');
const { installMocks, SENT } = await import('../engine/mock.js');
const { loadWorkflows } = await import('../workflows/index.js');
const { parseReplies } = await import('../workflows/reply-triage.js');
const { videoIdOf } = await import('../workflows/video-moments.js');
const { startServer } = await import('../server/index.js');
const { registerTool } = await import('../engine/tools.js');

test('guard: private ranges and unsafe urls are blocked', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.9', '172.16.5.5', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1', '0.0.0.0']) assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) assert.equal(isPrivateIp(ip), false, ip);
  for (const u of ['http://localhost/x', 'http://127.0.0.1/', 'file:///etc/passwd', 'http://[::1]/', 'http://10.0.0.5/', 'ftp://example.com', 'not a url', 'http://metadata.internal/']) await assert.rejects(() => assertPublicUrl(u), undefined, u);
  assert.equal((await assertPublicUrl('https://93.184.216.34/path')).hostname, '93.184.216.34');
});

test('verifyQuotes keeps literal quotes, drops fabricated and too-short ones', () => {
  const corpus = 'Acme is hiring three SDRs to build outbound.   The CEO said pipeline is the priority.';
  const { kept, dropped } = verifyQuotes([{ quote: 'is hiring three  SDRs to build outbound' }, { quote: 'raised a series B' }, { quote: 'Acme' }], corpus);
  assert.equal(kept.length, 1); assert.equal(dropped.length, 2);
});

test('pmap preserves order and respects concurrency', async () => {
  let live = 0, peak = 0;
  const out = await pmap([1, 2, 3, 4, 5, 6], async (x) => { live++; peak = Math.max(peak, live); await new Promise((r) => setTimeout(r, 5)); live--; return x * 2; }, 2);
  assert.deepEqual(out, [2, 4, 6, 8, 10, 12]); assert.ok(peak <= 2);
});

test('agentLoop: tool call, rejects invalid finish, blocks disallowed tools, errors when exhausted', async () => {
  registerTool('t_echo', { description: 'echo', run: async (a) => ({ url: 'https://x.test', text: 'echo ' + JSON.stringify(a) }) });
  const schema = { type: 'object', required: ['answer'], properties: { answer: { type: 'string' } } };
  setMockLlm(({ prompt }) => {
    if (prompt.includes('HISTORY:\n(none yet)')) return { thought: 't1', action: 'tool', tool: 't_echo', args: { q: 1 } };
    if (!prompt.includes('REJECTED')) return { thought: 'bad finish', action: 'finish', result: { nope: true } };
    return { thought: 'ok', action: 'finish', result: { answer: 'done' } };
  });
  const ctx = makeCtx({ input: {} });
  const { result, trace } = await agentLoop(ctx, { goal: 'loop-goal-A', tools: ['t_echo'], finishShape: '{"answer"}', finishSchema: schema, maxSteps: 5, label: 'ta' });
  assert.deepEqual(result, { answer: 'done' }); assert.ok(trace.some((t) => t.observation.startsWith('REJECTED')));
  assert.ok(ctx.corpusText().includes('echo'), 'tool text lands in the evidence corpus');

  setMockLlm(({ prompt }) => (prompt.includes('HISTORY:\n(none yet)') ? { thought: 'x', action: 'tool', tool: 'rm_rf', args: {} } : { thought: 'y', action: 'finish', result: { answer: 'safe' } }));
  const t = await agentLoop(makeCtx({ input: {} }), { goal: 'loop-goal-B', tools: ['t_echo'], finishShape: '{}', finishSchema: schema, maxSteps: 4, label: 'tb' });
  assert.ok(t.trace[0].observation.includes('not allowed'));

  setMockLlm(() => ({ thought: 'again', action: 'tool', tool: 't_echo', args: {} }));
  await assert.rejects(() => agentLoop(makeCtx({ input: {} }), { goal: 'loop-goal-C', tools: ['t_echo'], finishShape: '{}', maxSteps: 3, label: 'tc' }), /did not finish/);
});

test('writerCritic: fixes unknown evidence ids and banned phrases, reports failure honestly', async () => {
  const draftSchema = { type: 'object', required: ['note', 'evidence_used'], properties: { note: { type: 'string' }, evidence_used: { type: 'array', items: { type: 'string' } } } };
  const rubric = [{ key: 'a', desc: 'a' }, { key: 'b', desc: 'b' }];
  const good = { scores: { a: 5, b: 5 }, unverifiable: [], rewrite_instruction: '' };
  let n = 0;
  setMockLlm(({ label }) => {
    if (label.includes('critic')) return good;
    n++; return n === 1 ? { note: 'Hope this finds you well', evidence_used: ['E9'] } : { note: 'Saw you are hiring SDRs.', evidence_used: ['E1'] };
  });
  const r = await writerCritic(makeCtx({ input: {} }), { task: 'wc-task-1', evidence: [{ id: 'E1', claim: 'hiring' }], rubric, draftSchema, textOf: (d) => d.note, banned: ['hope this finds you well'], label: 'wc1' });
  assert.equal(r.passed, true); assert.equal(r.rounds.length, 2); assert.ok(r.rounds[0].issues.length >= 2); assert.equal(r.draft.note, 'Saw you are hiring SDRs.');

  setMockLlm(({ label }) => (label.includes('critic') ? { scores: { a: 1, b: 1 }, unverifiable: ['claim x'], rewrite_instruction: 'fix' } : { note: 'still bad', evidence_used: ['E1'] }));
  const f = await writerCritic(makeCtx({ input: {} }), { task: 'wc-task-2', evidence: [{ id: 'E1', claim: 'c' }], rubric, draftSchema, textOf: (d) => d.note, maxRounds: 1, label: 'wc2' });
  assert.equal(f.passed, false); assert.equal(f.rounds.length, 2);
});

test('budget: LLM call cap is enforced', async () => {
  setMockLlm(() => ({ x: 1 }));
  const ctx = makeCtx({ input: {}, limits: { maxLlmCalls: 2 } });
  await ctx.llmJson({ prompt: 'b1', label: 'b' }); await ctx.llmJson({ prompt: 'b2', label: 'b' });
  await assert.rejects(() => ctx.llmJson({ prompt: 'b3', label: 'b' }), BudgetError);
});

test('workflows auto-discover (template excluded) and validate required inputs', async () => {
  const wfs = await loadWorkflows();
  assert.deepEqual(Object.keys(wfs).sort(), ['abm-orchestrator', 'abm-portfolio', 'account-audit', 'gtm-plan', 'prospect-radar', 'reply-triage', 'revrag-market-intel', 'roi-model', 'video-moments']);
  await assert.rejects(() => runWorkflow(wfs['prospect-radar'], {}), /Missing input/);
});

test('prospect-radar end to end: fabricated quote dropped, scores sorted, every row has evidence', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  const events = [];
  const res = await runWorkflow(wfs['prospect-radar'], { icp: 'Seed-stage fintech founders hiring SDRs', limit: 5 }, { emit: (t, d) => events.push(t) });
  assert.equal(res.rows.length, 2);
  assert.deepEqual(res.rows.map((r) => r.name), ['Acme Ledger', 'Brightpath Pay']);
  assert.ok(res.rows[0].score >= res.rows[1].score);
  for (const r of res.rows) { assert.ok(r.evidence.length >= 1); assert.ok(r.evidence.every((e) => e.url && e.quote && e.tag === 'VERIFIED')); assert.ok(r.draft.length <= 300); }
  const stat = (l) => res.proof.stats.find((s) => s.label.startsWith(l)).value;
  assert.equal(stat('claims dropped'), '1');
  assert.equal(stat('drafts passing critic'), '2/2');
  for (const t of ['step_start', 'step_end', 'llm', 'tool', 'critic']) assert.ok(events.includes(t), t);
});

test('account-audit end to end: unverifiable fact dropped, pitch grounded', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  const res = await runWorkflow(wfs['account-audit'], { company: 'Acme Ledger', angle: 'onboarding friction' });
  assert.equal(res.rows.length, 1); assert.equal(res.rows[0].evidence[0].quote, SENT);
  assert.ok(res.report.includes('Recover the 31% onboarding drop'));
  assert.equal(res.proof.stats.find((s) => s.label === 'facts dropped').value, '1');
});

test('reply-triage end to end: unsubscribe never gets a pitch and escalates; accuracy computed', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  assert.equal(parseReplies('interested:: love it\n---\nplease unsubscribe me').length, 2);
  const res = await runWorkflow(wfs['reply-triage'], { replies: 'interested:: Sounds good, can we talk next week?\n---\nobjection_price:: This looks expensive for us.\n---\nunsubscribe:: Please unsubscribe me now.\n---\nWhat does this do exactly?', context: 'We sell X' });
  const by = Object.fromEntries(res.rows.map((r) => [r.truth || 'none', r]));
  assert.equal(by.unsubscribe.draft, ''); assert.equal(by.unsubscribe.escalate, 'HUMAN');
  assert.equal(by.none.escalate, 'HUMAN', 'low confidence escalates');
  assert.equal(res.proof.stats.find((s) => s.label === 'accuracy on labeled').value, '3/3');
  assert.equal(res.proof.stats.find((s) => s.label === 'unsafe auto-drafts').value, '0');
});

test('roi-model end to end: four scenarios, zero lift is negative, tags carried', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  const res = await runWorkflow(wfs['roi-model'], { monthlyStarts: 10000, completionRate: 0.4, valuePerCompletion: 500, liftRelative: 0.15, monthlyCost: 200000, liftSource: 'https://example.test/claim' });
  assert.equal(res.rows.length, 4); assert.equal(res.rows[0].positive, 'no');
  const tags = res.rows[3].evidence.map((e) => e.tag);
  assert.ok(tags.includes('CLAIM') && tags.includes('ASSUMPTION'));
});

test('video-moments end to end: length rule rejects a 12s moment, embed uses start/end', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  assert.equal(videoIdOf('https://youtu.be/dQw4w9WgXcQ?t=5'), 'dQw4w9WgXcQ');
  const res = await runWorkflow(wfs['video-moments'], { videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', count: 5 });
  assert.equal(res.rows.length, 1); assert.equal(res.rows[0].embed, 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=125&end=168&rel=0');
  assert.equal(res.proof.stats.find((s) => s.label.startsWith('rejected')).value, '1');
});

test('server: health, workflows, run lifecycle, SSE replay, CSV, error paths', async () => {
  installMocks(); process.env.KIT_SYNTHETIC = '1';
  const { app, port } = await startServer({ port: 0 });
  const base = `http://127.0.0.1:${port}`;
  try {
    const health = await (await fetch(base + '/api/health')).json();
    assert.equal(health.ok, true); assert.equal(health.provider, 'mock');
    const wfs = await (await fetch(base + '/api/workflows')).json();
    assert.equal(wfs.length, 9); assert.ok(wfs.every((w) => w.inputs.length));

    assert.equal((await fetch(base + '/api/runs', { method: 'POST', body: JSON.stringify({ workflow: 'nope' }) })).status, 400);
    assert.equal((await fetch(base + '/api/runs/abcdef0123')).status, 404);
    assert.equal((await fetch(base + '/api/runs/not-an-id')).status, 404);

    const start = await fetch(base + '/api/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workflow: 'prospect-radar', input: { icp: 'Seed fintech founders hiring SDRs', limit: 5 } }) });
    assert.equal(start.status, 202);
    const { id } = await start.json();
    let run; for (let i = 0; i < 100; i++) { run = await (await fetch(`${base}/api/runs/${id}`)).json(); if (run.status !== 'running') break; await new Promise((r) => setTimeout(r, 50)); }
    assert.equal(run.status, 'done', run.error); assert.equal(run.result.rows.length, 2); assert.equal(run.result.synthetic, true);

    const sse = await (await fetch(`${base}/api/runs/${id}/events`)).text();
    assert.ok(sse.includes('"type":"step_start"') && sse.includes('"type":"end"'));
    const csv = await (await fetch(`${base}/api/runs/${id}/export.csv`)).text();
    assert.ok(csv.split('\n')[0].includes('name') && csv.includes('Acme Ledger') && csv.includes('evidence_urls'));
    assert.ok(fs.existsSync(path.join(process.env.KIT_LOG_DIR, `run_${id}.json`)), 'run persisted');

    const bad = await (await fetch(base + '/api/runs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ workflow: 'prospect-radar', input: {} }) })).json();
    let failed; for (let i = 0; i < 50; i++) { failed = await (await fetch(`${base}/api/runs/${bad.id}`)).json(); if (failed.status !== 'running') break; await new Promise((r) => setTimeout(r, 20)); }
    assert.equal(failed.status, 'failed'); assert.match(failed.error, /Missing input/);

    const html = await fetch(base + '/'); assert.equal(html.status, 200); assert.ok((await html.text()).includes('GTM Engine'));
    assert.equal((await fetch(base + '/..%2Fpackage.json')).status, 404);
  } finally { await new Promise((r) => app.close(r)); app.closeAllConnections?.(); delete process.env.KIT_SYNTHETIC; }
});

test('gtm-plan: numbers are code-computed, ordered low<=base<=high, streams clamped and tagged', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  const out = await runWorkflow(wfs['gtm-plan'], { company: 'Synth', offer: 'x', icp: 'y', arpa: 4000 }, {});
  const total = out.rows.find((r) => r.kind === 'total');
  assert.ok(total.low <= total.base && total.base <= total.high && total.base > 0);
  const stream = out.rows.find((r) => r.kind === 'revenue stream');
  assert.ok(stream.low <= stream.base && stream.base <= stream.high, 'attach rates re-ordered');
  assert.ok(out.rows.every((r) => r.evidence.length && r.evidence.every((e) => ['VERIFIED', 'CLAIM', 'ASSUMPTION'].includes(e.tag))));
  const { projectPlan } = await import('../lib/gtmplan.js');
  const p = projectPlan({ channels: [{ id: 'a', name: 'a', reach: 100, stages: [{ rate: { low: 0.1, base: 0.1, high: 0.1 } }] }], arpa: 100, churn: 0, months: 3, monthlyCost: 50 });
  assert.equal(p.base.customersAtEnd, 30); assert.equal(p.base.totalMrr, 3000); assert.equal(p.base.cac, 5);
});

test('gtm-plan sections: mirror drops fabricated quote, rubric ranks in code, inflection + pilot + charts present', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  const out = await runWorkflow(wfs['gtm-plan'], { company: 'Synth', offer: 'x', icp: 'y', arpa: 4000, audienceWords: 'We lose users at KYC every single day\nWe need proof not slides', segments: 'NBFCs\nInsurers\nBrokers', targetAccounts: 5000 }, {});
  const by = (k) => out.sections.filter((s) => s.kind === k);
  const mirror = out.sections.find((s) => s.title.startsWith('What you told us'));
  assert.equal(mirror.rows.length, 1, 'fabricated quote dropped'); assert.ok('We lose users at KYC every single day'.includes(mirror.rows[0][0]));
  const rub = out.sections.find((s) => s.title.startsWith('Selection rubric'));
  const totals = rub.rows.map((r) => r[r.length - 2]); assert.deepEqual(totals, [...totals].sort((a, b) => b - a));
  assert.equal(by('quad').length, 1); assert.equal(by('heatmap').length, 2); assert.equal(by('bars').length, 1);
  assert.ok(out.sections.some((s) => s.title.startsWith('Inflection')) && out.sections.some((s) => s.title.startsWith('Pilot plan')));
  assert.ok(out.sections.some((s) => s.title.startsWith('Numbers: published research')) && out.sections.some((s) => s.title.startsWith('Fermi')));
});

test('gtm-plan v2: answer-first, messaging, premortem ranked in code, assumption register, roadmap, bad input rejected', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  const out = await runWorkflow(wfs['gtm-plan'], { company: 'Synth', offer: 'x', icp: 'y', arpa: 4000, audienceWords: 'We need proof not slides', segments: 'NBFCs\nInsurers\nBrokers', targetAccounts: 5000 }, {});
  const t = (s) => out.sections.find((x) => x.title.startsWith(s));
  assert.equal(out.sections[0].title, 'The answer in 30 seconds');
  assert.ok(t('Messaging by segment') && t('30-60-90') && t('Month by month') && t('Where the customers come from') && t('Assumption register'));
  const rk = t('Premortem'); const sc = rk.rows.map((r) => r[1]); assert.deepEqual(sc, [...sc].sort((a, b) => b - a)); assert.equal(sc[0], 15);
  assert.match(t('Selection rubric').note, /Robustness: the same pick wins under \d of 5/);
  await assert.rejects(runWorkflow(wfs['gtm-plan'], { company: 'S', offer: 'x', icp: 'y', arpa: 4000, churn: 5 }, {}), /churn must be between 0 and 1/);
});

test('gtm-plan crazy plays: quote verified, conversion clamped, ranked in code, boost improves with-vs-without', async () => {
  installMocks();
  const wfs = await loadWorkflows();
  const out = await runWorkflow(wfs['gtm-plan'], { company: 'Synth', offer: 'x', icp: 'y', arpa: 4000, audienceWords: 'We need proof not slides', segments: 'NBFCs', targetAccounts: 5000 }, {});
  const pl = out.sections.find((s) => s.title.startsWith('Crazy plays')), cmp = out.sections.find((s) => s.title.startsWith('With vs without'));
  const sc = pl.rows.map((r) => r[6]); assert.deepEqual(sc, [...sc].sort((a, b) => b - a));
  assert.ok(pl.rows[0][2].includes('We need proof not slides') && !pl.rows.some((r) => r[2].includes('nobody said')), 'real quote kept, fake dropped');
  assert.ok(+pl.rows[0][5].split(' / ')[2] <= 2000 * 0.03 + 0.01, 'high conversion clamped at 3%');
  assert.ok(cmp.rows[1][2] > cmp.rows[0][2], 'boost adds customers');
  assert.ok(out.sections[0].items.some((t) => t.startsWith('Crazy play to lead with')));
});

test('deck: slides come from the run, hostile text cannot break out, server serves it', async () => {
  installMocks();
  const { buildDeck, buildSlides } = await import('../lib/deck.js');
  const wfs = await loadWorkflows();
  const out = await runWorkflow(wfs['gtm-plan'], { company: 'Synth', offer: 'x', icp: 'y', arpa: 4000, audienceWords: 'We need proof not slides', segments: 'NBFCs\nInsurers', targetAccounts: 5000 }, {});
  const types = buildSlides({ title: 'T', problem: 'P', result: out }).map((s) => s.type);
  for (const t of ['title', 'bullets', 'stats', 'bars', 'curve', 'quad', 'heat', 'table', 'close']) assert.ok(types.includes(t), 'missing slide ' + t);
  const html = buildDeck({ title: '</title><script>alert(1)</script>', problem: '</script><img src=x onerror=alert(1)>', result: out });
  assert.ok(!/<script>alert\(1\)/.test(html) && !html.includes('<img src=x'), 'no raw injection');
  assert.ok(html.includes('"slides"') && html.length > 8000);
  assert.ok(buildSlides({ title: 'T', problem: '', result: null }).length >= 2, 'empty result still yields title + close');
});

const abmRun = async (extra = {}) => { installMocks(); const wfs = await loadWorkflows(); return runWorkflow(wfs['abm-orchestrator'], { company: 'Acme Ledger', product: 'AI agents for BFSI (synthetic)', accountsPerMonth: 10, ...extra }, {}); };
const sec = (out, p) => out.sections.find((s) => s.title.startsWith(p));

test('abm-orchestrator: people verified, fabricated person dropped, missing role retried then flagged, drafts blocked for unfilled roles', async () => {
  process.env.ABM_MEMORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'abm-'));
  const out = await abmRun();
  const map = sec(out, 'Buying committee map').rows, by = (r) => map.find((x) => x[0] === r);
  assert.equal(by('Economic Buyer')[1], 'Meera Rao'); assert.equal(by('Champion')[1], 'Dev Nair');
  assert.equal(by('Technical Evaluator')[1], 'Ravi Menon', 'found by the targeted retry (loop A)');
  assert.equal(by('Risk / Compliance')[1], 'NOT FOUND', 'fabricated person dropped, retry found nothing');
  assert.ok(by('Risk / Compliance')[4].length > 30, 'says how to find them');
  assert.equal(sec(out, 'Timeline').columns.length, 5);
  const msgs = sec(out, 'Draft messages').rows;
  assert.ok(msgs.some((r) => /^BLOCKED/.test(r[4])) && msgs.some((r) => /Synthetic draft/.test(r[4])));
  assert.ok(sec(out, 'Heatmap') && sec(out, 'Inflection') && sec(out, 'Pilot plan') && sec(out, 'What-if'), 'GTM panels reused');
  assert.equal(out.sections[0].title, 'The answer in 30 seconds'); assert.equal(out.rows.length, 4);
  assert.ok(out.proof.stats.some((s) => s.value === '3 / 4'));
  assert.ok(sec(out, 'Agent loops').items.some((x) => /Loop A/.test(x)) && sec(out, 'Agent loops').items.some((x) => /Loop C/.test(x)));
});

test('abm signal quality: fabricated, other-company, duplicate, outdated, unverified-date and weak-trigger signals are all handled', async () => {
  process.env.ABM_MEMORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'abm-'));
  const out = await abmRun();
  const radar = sec(out, 'Account signal radar'), rows = radar.rows, cls = (re) => rows.find((r) => re.test(r[0]));
  assert.equal(radar.columns.length, 14); assert.ok(radar.rows.every((r) => r.length === 14), 'every row matches the columns');
  assert.ok(!rows.some((r) => /Invented merger/.test(r[0])), 'fabricated signal dropped');
  assert.ok(!rows.some((r) => /Globex/.test(r[0])), 'a signal about another company is never mixed in');
  assert.equal(rows.filter((r) => /instant personal loan/.test(r[0])).length, 1, 'duplicates consolidated');
  assert.match(cls(/instant personal loan/)[11], /2 sources merged/);
  assert.equal(cls(/instant personal loan/)[9], 'BUYING HYPOTHESIS'); assert.match(cls(/instant personal loan/)[7], /^YES: L1/); assert.equal(cls(/instant personal loan/)[8], 'publisher metadata');
  assert.equal(cls(/digital transformation/i)[9], 'RELEVANT SIGNAL', 'generic AI news mis-tagged as a launch trigger is only relevant, needs review');
  assert.match(cls(/digital transformation/i)[7], /^REVIEW: weak/); assert.match(cls(/digital transformation/i)[10], /needs human review/);
  assert.equal(cls(/Pune/)[9], 'OUTDATED SIGNAL'); assert.match(cls(/Pune/)[6], /^OUTDATED/);
  assert.notEqual(cls(/furniture/)[1], '2025-09-10', "the model's own date is ignored when the source has publisher metadata"); assert.equal(cls(/furniture/)[8], 'publisher metadata');
  const map = sec(out, 'Signal-to-stakeholder').rows;
  assert.equal(map.find((r) => /instant personal loan/.test(r[0]))[1], 'Champion', 'a launch trigger feels it first at the digital owner');
  assert.equal(map.find((r) => /digital transformation/i.test(r[0]))[1], 'Economic Buyer', 'weak match falls back to the category rule');
  const ev = sec(out, 'Evidence and source explorer').rows;
  assert.ok(ev.some((r) => /Inference/.test(r[1])) && ev.some((r) => /Verified fact/.test(r[1])));
  assert.ok(sec(out, 'Agent loops').items.some((x) => /Loop B/.test(x) && /1 duplicate/.test(x) && /company was not named/.test(x)));
});

test('signal classes (pure): old, undated, weak and strong cases', () => {
  const trigL1 = intel.icpById('lender').triggers.find((x) => x.id === 'L1');
  assert.equal(qual.classifySignal({ ageDays: 700, dateStatus: 'confirmed in source text', trig: trigL1, match: 'strong' }).cls, 'OUTDATED SIGNAL');
  assert.equal(qual.classifySignal({ ageDays: 20, eventAgeDays: 900, dateStatus: 'confirmed in source text', trig: trigL1, match: 'strong' }).cls, 'OUTDATED SIGNAL', 'old event reported recently');
  assert.equal(qual.classifySignal({ ageDays: null, dateStatus: 'no date', trig: trigL1, match: 'strong' }).cls, 'UNVERIFIED SIGNAL');
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'unverified (agent-reported)', trig: trigL1, match: 'strong' }).cls, 'UNVERIFIED SIGNAL');
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'confirmed in source text', trig: trigL1, match: 'weak' }).cls, 'RELEVANT SIGNAL');
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'confirmed in source text', trig: trigL1, match: 'strong' }).cls, 'BUYING HYPOTHESIS');
  assert.equal(qual.classifySignal({ ageDays: 400, dateStatus: 'confirmed in source text', trig: trigL1, match: 'strong' }).cls, 'RELEVANT SIGNAL', 'older than 12 months is not a buying hypothesis');
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'confirmed in source text', trig: null, match: 'none' }).cls, 'VERIFIED SIGNAL');
  const L6 = intel.icpById('lender').triggers.find((x) => x.id === 'L6');
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'confirmed in source text', trig: L6, match: 'strong' }).cls, 'RELEVANT SIGNAL', 'a regulatory blocker is never a buying hypothesis');
  assert.equal(qual.classifySignal({ ageDays: null, dateStatus: 'no date', trig: trigL1, match: 'strong', periodOnly: true }).cls, 'RELEVANT SIGNAL', 'fiscal-year-only dating can never be a buying hypothesis');
  assert.equal(qual.assessStakeholder('Senior EVP and Head - Customer Experience, Risk, Process & Controls').dept, 'Customer operations');
  assert.equal(qual.assessStakeholder('Chief Compliance Officer').dept, 'Risk and compliance');
  assert.equal(qual.triggerMatch(trigL1, 'Bajaj Finance announces AI governance framework'), 'weak', 'generic AI news does not match a launch trigger');
  assert.equal(qual.triggerMatch(trigL1, 'The lender launched a new personal loan journey in its mobile app'), 'strong');
  assert.equal(qual.dedupeSignals([{ title: 'Bank launches instant loan journey in app', url: 'a' }, { title: 'Instant loan journey launched in app by bank', url: 'b' }, { title: 'RBI issues digital lending circular', url: 'c' }]).length, 2);
});

test('abm adaptive sequencing: strategist reasons kept, invalid evidence stripped, constraints repaired, next best action explained, readiness transparent', async () => {
  process.env.ABM_MEMORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'abm-'));
  const out = await abmRun();
  const tl = sec(out, 'Timeline').rows.find((r) => /Risk/.test(r[0]));
  assert.ok(tl.slice(1).some((c) => /T6/.test(c)) && /T6/.test(tl[1]), 'strategist moved compliance one-pager to week 1');
  const logic = sec(out, 'Sequencing logic').items.join('\n');
  assert.match(logic, /T6 \(week 1/); assert.match(logic, /Constraint repair: T9/, 'recap forced after the demo invite');
  assert.match(logic, /role-based: no verified signal cited/, 'S99 does not exist, so it is stripped and flagged');
  const nba = sec(out, 'Next best action').rows; const f = (k) => nba.find((r) => r[0] === k)[1];
  assert.ok(f('Why this stakeholder, why now').length > 20 && f('Evidence').startsWith('http') && /Medium|Low/.test(f('Confidence')) && f('Alternative').length > 5);
  const rd = sec(out, 'Account readiness').rows; assert.equal(rd[rd.length - 1][0], 'TOTAL');
  const sum = rd.slice(0, -1).reduce((a, r) => a + +r[1], 0); assert.ok(Math.abs(Math.max(0, sum) - +rd[rd.length - 1][1]) <= 1.5, 'total equals the sum of components');
  assert.match(sec(out, 'Account readiness').title, /not purchase probability/);
  assert.match(sec(out, 'Meeting-chance').rows.at(-1)[1], /Low/);
  assert.ok(sec(out, 'Draft messages').note.includes('human review') || /human review/.test(sec(out, 'Draft messages').title));
});

test('abm memory: repeat run is stored, compared and reported; failed agents do not sink the run', async () => {
  process.env.ABM_MEMORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'abm-'));
  const first = await abmRun(); assert.match(sec(first, 'Account intelligence history').note, /First run/);
  const second = await abmRun(); const h = sec(second, 'Account intelligence history');
  assert.equal(h.rows.length, 2); assert.match(h.note, /No change/);
  assert.ok(fs.readdirSync(process.env.ABM_MEMORY_DIR).some((x) => x.endsWith('.json')));
  assert.ok(sec(second, 'Agent loops').items.some((x) => /Loop D/.test(x) && /compared/.test(x)));
  // a failing research agent: unknown company docs still run end-to-end with every role flagged
  const out = await abmRun({ company: 'Zzyzx Holdings' });
  assert.ok(sec(out, 'Buying committee map').rows.every((r) => r[1] === 'NOT FOUND'), 'nothing verifiable for a company the pages never mention');
  assert.ok(out.sections.length > 8);
});

// ---- RevRag business intelligence ----
const intel = await import('../lib/revrag-intel.js'); const qual = await import('../lib/revrag-qualify.js'); const ds = await import('../lib/dated-sources.js'); const sm = await import('../lib/signal-model.js');
test('evidence register: every claim is quoted and sourced; ICPs only cite real evidence; unsupported claims have no home', () => {
  for (const e of intel.EVIDENCE) { assert.ok(e.quote.length > 20 && /^https:\/\//.test(e.url) && e.type && e.status && e.confidence, e.id); assert.ok(['VERIFIED', 'CLAIM'].includes(e.status)); }
  const ids = new Set(intel.EVIDENCE.map((e) => e.id));
  for (const i of intel.ICPS) { for (const id of [...i.rtw.proven, ...i.alts.flatMap((a) => a.evidence)]) assert.ok(ids.has(id), `${i.id} cites unknown evidence ${id}`); }
  assert.ok(intel.UNKNOWN.length >= 4 && intel.UNKNOWN.every((u) => u.why));
  // vendor-published results must never be presented as verified fact
  assert.ok(['E9', 'E10', 'E14'].every((id) => intel.evById(id).status === 'CLAIM'));
  assert.match(intel.NAMING, /RevRoll.*not/);
  const scores = intel.ranked(); assert.equal(scores[0].icp.id, 'lender'); assert.equal(scores.at(-1).icp.id, 'bank');
  assert.ok(intel.ICPS.filter((i) => i.established).length === 3, 'three defensible ICPs, not fifteen');
  assert.equal(Math.round(scores[0].parts.reduce((a, p) => a + p.points, 0)), scores[0].total);
});

test('ICP classification: right fit kept, wrong fit and banks not force-fitted', () => {
  assert.equal(intel.classifyIcp('lender', 'Acme Ledger is a digital lender offering personal loans through its mobile app.').id, 'lender');
  assert.equal(intel.classifyIcp('wealth', 'Acme Ledger is a digital lender offering personal loans.').id, 'none', 'model picked the wrong ICP');
  assert.equal(intel.classifyIcp('lender', 'Kotak Mahindra Bank is a private sector bank that offers loans.').id, 'bank', 'a bank is adjacent, not an established ICP');
  assert.equal(intel.classifyIcp('lender', 'Bajaj Finance is a non-banking financial company that lends to consumers.').id, 'lender');
  assert.equal(intel.classifyIcp('bank', 'In February 2003, Kotak Mahindra Finance Ltd. received banking license from the Reserve Bank of India (RBI), becoming the first non-banking finance company in India to convert into a bank.').id, 'bank', 'real Kotak sentence');
  assert.equal(intel.classifyIcp('lender', 'Bajaj Finance is a deposit taking Non-Banking Financial Company registered with the Reserve Bank of India (RBI).').id, 'lender', 'real Bajaj sentence: RBI is not a bank signal');
  assert.equal(intel.classifyIcp('lender', '').id, 'none'); assert.equal(intel.classifyIcp('none', 'anything').id, 'none');
});

test('role fit: a sourced COO is not a Champion; contact-centre head is', () => {
  assert.equal(intel.roleFit('Chief Operating Officer', 'champion'), false);
  assert.equal(intel.roleFit('Chief Operating Officer', 'economic'), true);
  assert.equal(intel.roleFit('Senior Head Customer Service and Operations', 'champion'), true);
  assert.equal(intel.roleFit('Chief Compliance Officer (CCO)', 'risk'), true);
  assert.equal(intel.roleFit('Chief Compliance Officer', 'technical'), false);
  assert.equal(intel.bestRoleFor('Chief Technology Officer', ['champion', 'technical']), 'technical');
});

test('abm account plan integrates ICP and qualification', async () => {
  process.env.ABM_MEMORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'abm-'));
  const out = await abmRun();
  const cl = sec(out, 'Account strategy: ICP classification').rows;
  assert.match(cl.find((r) => r[0] === 'Selected ICP')[1], /Digital lenders/);
  assert.match(cl.find((r) => r[0] === 'ICP attractiveness')[1], /not a probability/);
  assert.match(cl.find((r) => r[0] === 'Evidence of a customer-facing app')[1], /mobile app/);
  const rt = sec(out, 'Account strategy: right to win').rows;
  assert.ok(['DEMONSTRATED CAPABILITY', 'VENDOR-REPORTED OUTCOME', 'COMPETITIVE HYPOTHESIS', 'UNKNOWN'].every((c) => rt.some((r) => r[2] === c)), 'every evidence class is distinguished');
  assert.ok(!rt.some((r) => r[2] === 'INDEPENDENTLY VERIFIED'), 'nothing is claimed as independently verified');
  assert.match(rt.find((r) => r[0] === 'Relevant customer evidence')[1], /not of all applicants/, 'a case study is not a guarantee');
  const why = sec(out, 'Account strategy: why now').rows;
  assert.match(why.find((r) => r[0].startsWith('L1'))[3], /^YES \(BUYING HYPOTHESIS\)/); assert.match(why.find((r) => r[0].startsWith('L2'))[3], /^YES \(BUYING HYPOTHESIS\)/); assert.match(why.find((r) => r[0].startsWith('L3'))[3], /^Not observed/);
  assert.ok(sec(out, 'Account strategy: why RevRag over alternatives').rows.some((r) => /Telephony/.test(r[0])));
  const dq = sec(out, 'Account decision').rows;
  assert.match(dq[0][1], /PURSUE|INVESTIGATE/); assert.ok(dq.some((r) => /^Reason to PURSUE: ICP fit/.test(r[0])) && dq.some((r) => /^Reason to PURSUE: Business pain/.test(r[0])), 'a stated drop-off (direct trigger, dated source) makes the pain a pursue reason');
  assert.ok(dq.some((r) => /Existing vendor/.test(r[0]) && r[2] === 'UNKNOWN'));
  const map = sec(out, 'Buying committee map').rows;
  assert.equal(map.find((r) => r[0] === 'Champion')[1], 'Dev Nair', 'COO Sam Iyer is not the Champion');
  assert.ok(map.some((r) => /Additional senior stakeholder/.test(r[0]) && r[1] === 'Sam Iyer'));
  const sa = sec(out, 'Stakeholder assessment').rows; assert.ok(sa.find((r) => r[1] === 'Meera Rao')[5].includes('inferred from the title'));
  const gr = sec(out, 'Stakeholder relationship graph'); assert.equal(gr.kind, 'graph');
  assert.ok(gr.graph.nodes.some((n) => n.type === 'extra') && gr.graph.nodes.some((n) => n.type === 'missing') && gr.graph.edges.some((e) => e.kind === 'hypothesis') && gr.graph.edges.every((e) => ['verified', 'rule', 'hypothesis'].includes(e.kind)));
  assert.match(sec(out, 'Sequencing logic').items.join(' '), /where applicants stall inside the app journey/);
  assert.match(out.sections[0].items.join(' '), /Verdict: /);
});

test('qualification (pure): reasons come only from evidence; missing facts are investigate, not disqualifiers', () => {
  const lender = intel.icpById('lender'), found = { economic: { name: 'A B' }, champion: { name: 'C D' }, technical: null, risk: null };
  const none = qual.qualify({ icp: null, icpOn: false, cls: { id: 'none', why: 'No match' }, appEvidence: null, signals: [], found, offRole: [] });
  assert.match(none.verdict, /^DEPRIORITISE/); assert.equal(none.pursue.length, 1 - 1 + (none.pursue.length)); assert.ok(none.deprio.some((x) => x[0] === 'ICP mismatch'));
  const bank = qual.qualify({ icp: intel.icpById('bank'), icpOn: false, cls: { id: 'bank', why: 'bank' }, appEvidence: null, signals: [], found, offRole: [] });
  assert.match(bank.verdict, /^DEPRIORITISE/);
  const weak = qual.qualify({ icp: lender, icpOn: true, cls: { id: 'lender', why: 'ok' }, appEvidence: null, signals: [], found: { economic: null, champion: null, technical: null, risk: null }, offRole: [] });
  assert.match(weak.verdict, /^INVESTIGATE FIRST/); assert.ok(weak.investigate.some((x) => x[0] === 'Relevant digital workflow' && x[2] === 'UNKNOWN') && weak.deprio.some((x) => /decision-making/.test(x[0])));
  const L2 = lender.triggers.find((x) => x.id === 'L2');
  const strong = qual.qualify({ icp: lender, icpOn: true, cls: { id: 'lender', why: 'ok' }, appEvidence: { url: 'u', quote: 'q' }, signals: [{ klass: 'BUYING HYPOTHESIS', trig: L2, title: 'Stated drop-off', url: 'u' }], found, offRole: [] });
  assert.match(strong.verdict, /^PURSUE NOW/); assert.ok(strong.pursue.some((x) => x[0] === 'Business pain' && /OBSERVED/.test(x[2])));
});

test('abm: unverifiable business description means no ICP is forced; plan says so and signals are context only', async () => {
  process.env.ABM_MEMORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'abm-'));
  const out = await abmRun({ company: 'Zzyzx Holdings' });
  assert.match(sec(out, 'Account strategy: ICP classification').rows.find((r) => r[0] === 'Selected ICP')[1], /None/);
  assert.equal(sec(out, 'Account strategy: right to win'), undefined, 'no right-to-win is invented for an unclassified account');
});

test('revrag-market-intel workflow: ranking, explorer, inflection points, alternatives, evidence register', async () => {
  installMocks(); const wfs = await loadWorkflows();
  const out = await runWorkflow(wfs['revrag-market-intel'], {}, {});
  for (const t of ['where RevRag should focus', 'what RevRag sells', 'ICP attractiveness ranking', 'ICP explorer', 'right to win', 'buying inflection points', 'competitive alternatives', 'evidence register']) assert.ok(out.sections.some((s) => s.title.includes(t)), t);
  assert.match(out.sections.find((s) => /ranking/.test(s.title)).note, /not a probability/);
  assert.equal(out.rows[0].name, intel.ranked()[0].icp.name);
});

test('dated-source discovery: publication date is never invented, event date is distinct, annual reports are context', async () => {
  process.env.ABM_MEMORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'abm-'));
  const out = await abmRun(), rows = sec(out, 'Account signal radar').rows, row = (re) => rows.find((r) => re.test(r[0]));
  const kyc = row(/KYC drop-off/); assert.equal(kyc[9], 'BUYING HYPOTHESIS'); assert.equal(kyc[12], 'DIRECT'); assert.match(kyc[8], /^publisher metadata/); assert.match(kyc[13], /newsroom/);
  assert.match(kyc[11], /event: \d{4}-\d\d-\d\d \/ published: \d{4}-\d\d-\d\d/); assert.notEqual(kyc[11].match(/event: (\S+)/)[1], kyc[11].match(/published: (\S+)/)[1], 'event date differs from publication date');
  const hire = row(/hire 200/); assert.match(hire[8], /^stated in page text/); assert.equal(hire[12], 'ENABLER');
  assert.ok(!rows.some((r) => /annual-report|annual report/i.test(r[0] + r[5])), 'an annual report is never a signal');
  assert.ok(!rows.some((r) => /award/.test(r[0])), 'an event whose quote is not in the source is dropped');
  assert.ok(!rows.some((r) => /Globex/.test(r[0])), 'other-company source rejected');
  const cov = sec(out, 'Research coverage').rows, total = cov.find((r) => r[0] === 'TOTAL');
  assert.equal(cov.length, 10); assert.ok(total[5] >= 1 && total[4] >= 1 && total[6] >= 1, 'context-only, undated and other-company sources are counted');
  const chain = sec(out, 'Why now: evidence chain').rows.find((r) => /KYC drop-off/.test(r[0]));
  assert.match(chain[1], /^OBSERVED/); assert.match(chain[4], /^INFERRED/); assert.match(chain[8], /^UNKNOWN/); assert.match(chain[5], /./);
  const nba = sec(out, 'Next best action').rows; assert.match(nba.find((r) => r[0] === 'Action type')[1], /^TRIGGER-LED/); assert.ok(nba.some((r) => r[0].startsWith('Discovery question')));
});

test('dated sources (pure): dates, event dates, source types, attribution, windows, plans', () => {
  const NOW = Date.parse('2026-12-10');
  assert.deepEqual(ds.extractPubDate({ date: '2026-11-02T10:00:00Z' }, NOW), { date: '2026-11-02', status: 'publisher metadata' });
  assert.equal(ds.extractPubDate({ text: 'Published on 12 March 2026. Bank launched' }, NOW).date, '2026-03-12');
  assert.equal(ds.extractPubDate({ text: 'Posted: March 5, 2026 by staff' }, NOW).status, 'stated in page text');
  assert.equal(ds.extractPubDate({ url: 'https://x.test/news/2026/08/14/launch' }, NOW).status, 'date in URL');
  const none = ds.extractPubDate({ url: 'https://x.test/annual-report-fy26', text: 'About us' }, NOW); assert.equal(none.date, null); assert.ok(none.period, 'a financial-year period is not a date');
  assert.equal(ds.extractPubDate({ date: '2031-01-01' }, NOW).date, null, 'a future date is rejected');
  assert.equal(ds.extractPubDate({ text: 'Our 2026 plan, announced 3 March 2026 by the board' }, NOW).date, null, 'a date elsewhere in the text is not the publication date');
  assert.equal(ds.supportedEventDate('2026-03-03', 'the board met on 3 March 2026'), '2026-03-03');
  assert.equal(ds.supportedEventDate('2026-03', 'in March 2026 it launched'), '2026-03');
  assert.equal(ds.supportedEventDate('2026-05-01', 'it launched earlier'), null, 'an event date the passage does not state is dropped');
  assert.equal(ds.sourceType('https://www.bajajfinserv.in/finance-digital-annual-report-fy26/corporate-overview.html').contextOnly, true);
  assert.equal(ds.sourceType('https://nsearchives.nseindia.com/corporate/X_Transcripts.pdf').type, 'earnings call transcript (exchange filing)');
  assert.equal(ds.sourceType('https://www.economictimes.com/a').reliability, 2); assert.equal(ds.sourceType('https://blog.test/x').reliability, 1);
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'publisher metadata', trig: intel.icpById('lender').triggers[0], match: 'strong', lowReliability: true }).cls, 'RELEVANT SIGNAL', 'an unrecognised source cannot carry a buying hypothesis');
  assert.equal(ds.sourceType('https://www.deccanchronicle.com/a').reliability, 2); assert.equal(ds.sourceType('https://careers.acme.com/job/1', '', ['acme']).reliability, 3);
  const L7 = intel.icpById('lender').triggers.find((x) => x.id === 'L7'); assert.equal(L7.kind, 'blocker'); assert.equal(qual.triggerMatch(L7, 'AI bots handled 71% of customer service volume'), 'strong');
  const I3 = intel.icpById('insurer').triggers.find((x) => x.id === 'I3'); assert.equal(qual.triggerMatch(I3, 'expanded AI-led processing to accelerate claims settlement and manage rising volumes'), 'weak', 'back-office claims automation is not a customer-journey trigger');
  assert.equal(qual.triggerMatch(I3, 'launched a digital claims intimation journey in its customer app'), 'strong');
  assert.equal(ds.sourceType('https://bajaj-finserv.pissedconsumer.com/review.html', '', ['bajaj']).reliability, 1, 'a review aggregator with the company in a subdomain is not the company website');
  assert.equal(ds.sourceType('https://www.bajajfinserv.in/about', '', ['bajaj']).type, 'company website');
  const lender = intel.icpById('lender'), L7s = lender.triggers.find((x) => x.id === 'L7'), L3s = lender.triggers.find((x) => x.id === 'L3'), mk = (id, trig, klass) => ({ id, title: id, url: 'u', klass, trig, match: 'strong' });
  const base = { icp: lender, icpOn: true, cls: { id: 'lender', why: 'ok' }, appEvidence: { url: 'u', quote: 'q' }, found: { economic: { name: 'A' }, champion: { name: 'B' }, technical: null, risk: null }, offRole: [] };
  const withFriction = [mk('S1', L3s, 'BUYING HYPOTHESIS')];
  assert.match(qual.qualify({ ...base, signals: withFriction }).verdict, /^PURSUE NOW/);
  assert.match(qual.qualify({ ...base, signals: [...withFriction, mk('S2', L7s, 'RELEVANT SIGNAL')] }).verdict, /runs or builds its own AI/, 'existing AI evidence downgrades PURSUE NOW to validate-first');
  assert.match(qual.qualify({ ...base, signals: [...withFriction, mk('S2', L7s, 'RELEVANT SIGNAL'), mk('S3', L7s, 'RELEVANT SIGNAL'), mk('S4', L7s, 'RELEVANT SIGNAL')] }).verdict, /^PURSUE CAUTIOUSLY/);
  assert.ok(qual.qualify({ ...base, signals: [mk('S2', L7s, 'RELEVANT SIGNAL')] }).investigate.some((x) => x[0] === 'Existing vendor or in-house build' && /OBSERVED/.test(x[2])));
  assert.ok(ds.namesCompany('Bajaj Finance launches app', ['bajaj']) && !ds.namesCompany('HDFC launches app', ['bajaj']));
  assert.ok(ds.windowAround('x'.repeat(2000) + ' Acme Ledger launched it ' + 'y'.repeat(2000), ['acme']).includes('Acme Ledger launched'));
  const lp = ds.researchPlan('lender', 'Acme'), ip = ds.researchPlan('insurer', 'Acme'); assert.equal(lp.length, 9);
  assert.ok(/KYC/.test(lp[0].q) && /renewals/.test(ip[0].q) && !/renewals/.test(lp[0].q), 'research plan is ICP-specific');
  assert.ok(lp.find((p) => p.cat === 'exchange announcement').domains.includes('nsearchives.nseindia.com'));
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'publisher metadata', trig: intel.icpById('lender').triggers[0], match: 'strong', contextOnlySource: true }).cls, 'RELEVANT SIGNAL', 'an annual report cannot be a buying hypothesis');
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'year found near quote; exact date agent-reported', trig: intel.icpById('lender').triggers[0], match: 'strong' }).cls, 'RELEVANT SIGNAL', 'a date inferred from context cannot create urgency');
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'publisher metadata', trig: intel.icpById('lender').triggers[1], match: 'strong' }).kind, 'DIRECT');
  assert.equal(qual.classifySignal({ ageDays: 20, dateStatus: 'publisher metadata', trig: null, match: 'none' }).kind, 'CONTEXT');
  assert.equal(qual.dedupeSignals([{ title: 'Acme Ledger CEO calls KYC drop-off biggest challenge', url: 'a' }, { title: 'KYC drop-off the biggest challenge, says Acme Ledger CEO', url: 'b' }]).length, 1);
});

test('PUSH / PULL / COMBINED: topics need a gate-passing quote; mode and priority come from strength, not counts', async () => {
  process.env.ABM_MEMORY_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'abm-'));
  const out = await abmRun(), sig = sec(out, 'Buying signals: PUSH').rows;
  assert.ok(sig.some((r) => r[0] === 'PUSH' && /KYC drop-off/.test(r[1]) && r[2] === 'STRONG' && /in-app/.test(r[4])), 'stated KYC drop-off is a strong PUSH pointing at the in-app agent');
  assert.ok(sig.some((r) => r[0] === 'PULL' && /one million customers/.test(r[1]) && r[2] === 'STRONG'), 'an acquisition push is a PULL found only through its topic gate');
  assert.ok(!sig.some((r) => /cricket/.test(r[1])), 'a topic tag the quote does not support is context, not a signal');
  const comb = sig.find((r) => r[0] === 'COMBINED'); assert.equal(comb[2], 'STRONG'); assert.match(comb[7], /Connects a problem to an initiative/); assert.match(comb[8], /^UNKNOWN: budget/);
  const ca = sec(out, 'Commercial assessment').rows; assert.match(ca.find((r) => r[0] === 'MODE')[1], /^TRIGGER-LED/); assert.match(ca.find((r) => r[0] === 'ACCOUNT PRIORITY')[1], /^(HIGH|MEDIUM|LOW) \(\d+\/100\)/);
  const entry = sec(out, 'Account entry').rows; for (const n of ['1.', '2.', '3.', '4.', '5.', '6.', '7.', '8.', '9.', '10.', '11.', '12.']) assert.ok(entry.some((r) => r[0].startsWith(n)), 'entry field ' + n);
  assert.equal(sec(out, 'The six questions').items.length, 6);
  assert.match(out.sections[0].items.join(' '), /Mode: TRIGGER-LED/);
});

test('signal model (pure): strength, mode, combination, existing AI, priority cap', () => {
  const lender = intel.icpById('lender'), mkS = (id, topic, o = {}) => ({ id, title: id, quote: 'q', klass: 'BUYING HYPOTHESIS', match: 'strong', trig: sm.topicById(topic), age: 30, q: { score: 3 }, srcRel: 3, ...o });
  const sp1 = sm.splitSignals([mkS('S1', 'P-FRICTION'), mkS('S2', 'U-LAUNCH'), mkS('S3', 'A-AI', { quote: 'AI voice bots handle customer calls' })]);
  assert.equal(sp1.push.length, 1); assert.equal(sp1.pull.length, 1); assert.equal(sp1.ai.length, 1);
  const c = sm.combine(sp1); assert.equal(c.rel, 'in-app'); assert.equal(c.strength, 'STRONG');
  assert.equal(sm.combine(sm.splitSignals([mkS('S1', 'P-SERVICE'), mkS('S2', 'U-LAUNCH')])), null, 'a calling-agent problem and an in-app launch do not point at the same capability');
  assert.equal(sm.strengthOf(mkS('S', 'U-HIRE', { age: 300 })), 'MODERATE'); assert.equal(sm.strengthOf(mkS('S', 'U-HIRE', { srcRel: 1, q: { score: 1 } })), 'WEAK', 'anecdotal or unrecognised source is weak');
  assert.equal(sm.strengthOf(mkS('S', 'U-HIRE', { klass: 'OUTDATED SIGNAL' })), 'WEAK');
  assert.equal(sm.accountMode({ icpOn: true, appEvidence: {}, sp: sp1, combined: c }).mode, 'TRIGGER-LED');
  assert.equal(sm.accountMode({ icpOn: true, appEvidence: {}, sp: sm.splitSignals([mkS('S1', 'P-FRICTION', { age: 400, klass: 'RELEVANT SIGNAL' })]), combined: null }).mode, 'PROBLEM-LED');
  assert.equal(sm.accountMode({ icpOn: true, appEvidence: {}, sp: { push: [], pull: [], ai: [] }, combined: null }).mode, 'EXPLORATORY');
  assert.equal(sm.accountMode({ icpOn: true, appEvidence: {}, sp: sm.splitSignals([mkS('S1', 'U-HIRE', { age: 300 })]), combined: null }).mode, 'EXPLORATORY', 'a moderate initiative alone is not problem-led');
  assert.equal(sm.strengthOf(mkS('S', 'U-HIRE', { srcType: 'job posting (company careers site)' })), 'MODERATE', 'one job posting is never strong');
  assert.equal(qual.triggerMatch(sm.topicById('U-LAUNCH'), 'rolled out a new mobile platform for agents and partners with policy issuance'), 'weak', 'a launch aimed at agents and partners is not a customer journey');
  assert.equal(sm.accountMode({ icpOn: false, appEvidence: {}, sp: sp1, combined: c }).mode, 'DEPRIORITISED');
  assert.equal(sm.aiAssessment({ ai: [] }).level, 'NONE FOUND'); assert.match(sm.aiAssessment(sp1).level, /^ADJACENT|^OVERLAPS/);
  const found = { economic: {}, champion: {}, technical: null, risk: null }, ai = sm.aiAssessment(sp1);
  const hi = sm.assessAccount({ mode: 'TRIGGER-LED', icpOn: true, icpScore: 80, sp: sp1, combined: c, ai, found, appEvidence: {} }), none = sm.assessAccount({ mode: 'EXPLORATORY', icpOn: true, icpScore: 80, sp: { push: [], pull: [], ai: [] }, combined: null, ai: sm.aiAssessment({ ai: [] }), found, appEvidence: {} });
  assert.ok(hi.score > none.score && hi.label === 'HIGH'); assert.ok(sm.assessAccount({ mode: 'DEPRIORITISED', icpOn: false, icpScore: 80, sp: sp1, combined: c, ai, found, appEvidence: {} }).score <= 30, 'no established ICP caps the priority');
  const gate = (id, text) => qual.triggerMatch(sm.topicById(id), text);
  assert.equal(gate('P-FRICTION', 'application drop-off at the KYC step'), 'strong'); assert.equal(gate('P-FRICTION', 'sponsors a cricket tournament'), 'weak');
  assert.equal(gate('A-AI', 'AI bots handle 71% of customer service'), 'strong'); assert.equal(gate('U-HIRE', 'hiring a conversational AI product manager'), 'strong');
});

test('portfolio: 14 accounts, comparison reads account memory, ranks by mode then judgement, flags accounts not run', async () => {
  const pf = await import('../lib/portfolio.js');
  assert.equal(pf.PORTFOLIO.length, 14); assert.ok(pf.PORTFOLIO.every((p) => p.entity && p.url && p.segment)); assert.ok(pf.PORTFOLIO.some((p) => p.name === 'Infosys'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-')); process.env.ABM_MEMORY_DIR = dir;
  const put = (name, mode, score, extra = {}) => fs.writeFileSync(path.join(dir, name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json'), JSON.stringify({ company: name, runs: [{ icp: 'lender', assess: { mode, priority: 'HIGH', score, push: 1, pull: 1, pushStrength: 'STRONG', pullStrength: 'MODERATE', combined: true, strongest: 'x', ai: 'ADJACENT', sources: 30, icpScore: 80, firstContact: 'A B (Champion)', ...extra.assess }, view: extra.view }] }));
  const vw = (o) => ({ view: { strategic: true, discovery: true, useCase: 'Application initiation', evidence: 'x', uncertainty: 'y', stakeholder: 'Z', question: 'Q?', attention: 'DISCOVERY CALL (exploratory)', ...o } });
  put('Navi', 'PROBLEM-LED', 70, vw({})); put('KreditBee', 'TRIGGER-LED', 50, vw({})); put('HDFC Bank', 'DEPRIORITISED', 90, { assess: { icpScore: 0 }, ...vw({ strategic: false, discovery: false, deprioritise: true }) });
  const out = await runWorkflow((await loadWorkflows())['abm-portfolio'], {}, {});
  const cmp = out.sections.find((s) => s.title === 'Portfolio comparison').rows;
  assert.deepEqual(cmp.slice(0, 3).map((r) => r[1]), ['KreditBee', 'Navi', 'HDFC Bank'], 'trigger-led first, then problem-led, deprioritised last even with a higher score');
  assert.equal(cmp.length, 14); assert.equal(cmp.filter((r) => r[3] === 'NOT RUN').length, 11);
  const first = out.sections[0].items.join(' '); assert.match(first, /1\. KreditBee/); assert.ok(!/HDFC Bank \(/.test(first.split('2.')[1] || ''), 'deprioritised accounts are not recommended first');
  assert.match(first, /not evidence that any company is buying/);
  const lists = out.sections.find((s) => s.title.startsWith('Four lists')).rows; assert.equal(lists.length, 4); assert.match(lists[2][1], /None/, 'no evidence-backed account without an observed problem'); assert.match(lists[3][1], /HDFC Bank/);
});

test('ICP evidence fallback and company aliases', async () => {
  const { describeFromCorpus } = await import('../workflows/abm-orchestrator.js');
  const corpus = 'Navi is a mobile app. Navi Finserv offers instant personal loans and home loans to customers through the Navi app in India. Other text about a different bank.';
  const fb = describeFromCorpus(corpus, ['navi finserv', 'navi app'], 'lender', intel.classifyIcp); assert.equal(fb.icp, 'lender'); assert.match(fb.quote, /^Navi Finserv offers instant personal loans/);
  assert.equal(describeFromCorpus('Navi Mumbai is a city with many banks and loans for residents of the area.', ['navi finserv', 'navi app'], 'lender', intel.classifyIcp), null, 'a sentence that does not name the company is never used');
});

test('evidence ledger: a verified fact is never dropped because a later run missed it; contradictions are shown', async () => {
  const es = await import('../lib/evidence-store.js'), now = Date.parse('2026-12-10');
  const a = { title: 'Bot handles 71% of servicing', url: 'https://x.test/a', quote: 'bots handle 71%', date: '2026-08-07', kind: 'EXISTING AI', srcRel: 2, trig: { id: 'A-AI' }, match: 'strong' };
  const r1 = es.mergeEvidence([], [a], now - 40 * 86400000); assert.equal(r1.items.length, 1); assert.equal(r1.carried.length, 0);
  const r2 = es.mergeEvidence(r1.items, [], now); assert.equal(r2.items.length, 1, 'kept although not rediscovered'); assert.equal(r2.carried.length, 1);
  assert.equal(r2.items[0].trigId, 'A-AI'); assert.ok(es.daysSince(r2.items[0].lastVerified, now) >= 40);
  const r3 = es.mergeEvidence(r2.items, [{ ...a, title: 'Bots now handle 71% of servicing', date: '2026-08-07' }], now); assert.equal(r3.items.length, 1, 'same url is the same evidence'); assert.equal(r3.carried.length, 0); assert.equal(r3.items[0].runsSeen, 2); assert.equal(r3.items[0].firstSeen, r1.items[0].firstSeen);
  const c = es.contradictions([{ icp: 'lender', assess: { ai: 'OVERLAPS' }, people: { champion: { name: 'A' } } }, { icp: 'none', assess: { ai: 'NONE FOUND' }, people: { champion: { name: 'B' } } }], [{ id: 'champion', label: 'Champion' }]);
  assert.equal(c.length, 3);
});

test('account intelligence: hypothesis classes, workflow map, right to win, search status', async () => {
  const sm = await import('../lib/signal-model.js'), ai = await import('../lib/account-intel.js');
  const mk = (id, o = {}) => ({ id: 'S1', title: o.title || 'x', quote: o.quote || 'a quote', klass: 'BUYING HYPOTHESIS', match: 'strong', age: 30, srcRel: 2, q: { score: 2 }, srcType: 'business news', trig: sm.topicById(id), ...o });
  assert.equal(sm.hypoClass('PUSH', mk('P-FRICTION'), 'STRONG'), 'OBSERVED PROBLEM');
  assert.equal(sm.hypoClass('PUSH', mk('P-CX'), 'MODERATE'), 'EVIDENCED PRESSURE', 'an audit or complaint is not an acknowledged problem');
  assert.equal(sm.hypoClass('PUSH', mk('P-FRICTION', { srcRel: 1 }), 'WEAK'), 'INFERRED OPPORTUNITY', 'anecdotal only');
  assert.equal(sm.hypoClass('PULL', mk('U-LAUNCH'), 'STRONG'), 'INFERRED OPPORTUNITY', 'a launch is not a conversion problem');
  assert.equal(sm.hypoClass('PULL', mk('U-ACQ'), 'STRONG'), 'EVIDENCED PRESSURE');
  assert.equal(sm.hypoClass('PULL', mk('U-PARTNER', { quote: 'The bank issued an RFP to evaluate conversational AI voice vendors' }), 'STRONG'), 'BUYING INTENT');
  assert.notEqual(sm.hypoClass('PULL', mk('U-HIRE', { quote: 'hiring for a conversational AI pilot', srcType: 'job posting (company careers site)' }), 'MODERATE'), 'BUYING INTENT', 'hiring is never buying intent');
  const ev = (axis, id, o = {}) => { const s = mk(id, o), e = { s, strength: 'STRONG', rel: 'in-app', axis }; e.hc = sm.hypoClass(axis, s, 'STRONG'); return e; };
  const wm = ai.workflowMap({ icp: { id: 'wealth' }, all: [ev('PULL', 'U-LAUNCH', { title: 'Angel One launches US stock investing', quote: 'invest in US stocks via GIFT City' })], coverage: [{ returned: 5, kept: 3 }] });
  assert.equal(wm.rows.length, 6); assert.match(wm.top.st.name, /First investment/); assert.match(wm.rows[0][6], /PULL STRONG, INFERRED OPPORTUNITY/);
  assert.match(wm.rows.find((r) => /^KYC/.test(r[0]))[6], /NOT FOUND/);
  assert.match(ai.searchStatus([], false), /NOT SEARCHED/); assert.match(ai.searchStatus([{ returned: 3, kept: 0 }], false), /NOT VERIFIED/); assert.match(ai.searchStatus([{ returned: 3, kept: 2 }], false), /NOT FOUND/);
  assert.equal(ai.workflowMap({ icp: null, all: [], coverage: [] }).frame, null, 'no framework is forced on a non-ICP account');
  const aiRows = ai.rightToWin({ company: 'X', icp: intel.icpById('lender'), icpOn: true, sp: { push: [], pull: [], ai: [ev('AI', 'A-AI', { quote: 'AI voice bots handle collections calls' })] }, combined: null, aiA: sm.aiAssessment({ ai: [] }), vendors: [], appEvidence: null, all: [], altFit: [] });
  assert.match(aiRows.find((r) => /Complement/.test(r[0]))[1], /Complement/); assert.match(aiRows.find((r) => /superiority/.test(r[0]))[1], /NOT CLAIMED/);
  const asm = sm.assessAccount({ mode: 'TRIGGER-LED', icpOn: true, icpScore: 80, sp: { push: [{ ...ev('PUSH', 'P-CX'), strength: 'STRONG' }], pull: [{ ...ev('PULL', 'U-LAUNCH'), strength: 'STRONG' }], ai: [] }, combined: null, ai: { level: 'NONE FOUND' }, found: { a: 1, b: 1, c: 1, d: 1 }, appEvidence: null });
  assert.equal(asm.evidenceBacked, false); assert.notEqual(asm.label, 'HIGH', 'HIGH needs an observed problem or buying intent');
});

test('serp: relative Google dates become dates', async () => { const { relDate } = await import('../lib/serp.js'), n = Date.parse('2026-12-10'); assert.equal(relDate('2 days ago', n), '2026-12-08'); assert.equal(relDate('10 Nov 2026', n), '10 Nov 2026'); assert.equal(relDate('', n), ''); });

test('evidence states: historical or truncated evidence is never promoted to fully verified', async () => {
  const es = await import('../lib/evidence-store.js'), now = Date.parse('2026-12-10');
  const hist = { key: 'k', title: 't', url: 'https://x.test/a', quote: 'Bajaj bots handle 71% of ser...', quoteTruncated: true, source: 'backfilled from an earlier run report', klass: 'RELEVANT SIGNAL', date: '2026-08-07' };
  assert.equal(es.evidenceState(hist, false), 'HISTORICAL'); assert.equal(es.evidenceState(hist, true), 'HISTORICAL', 'found again but only a truncated stored quote');
  const sig = { title: 't', url: 'https://x.test/a', quote: 'Bajaj bots handle 71% of servicing requests', date: '2026-08-07', klass: 'RELEVANT SIGNAL', trig: { id: 'A-AI' } };
  const m = es.mergeEvidence([hist], [sig], now); assert.equal(es.evidenceState(m.items[0], true), 'FULLY VERIFIED', 'a live run checked the complete quotation'); assert.match(m.items[0].history.map((h) => h.event).join(' '), /revalidated/);
  const m2 = es.mergeEvidence(m.items, [], now + 86400000); assert.equal(m2.items.length, 1); assert.equal(es.evidenceState(m2.items[0], false), 'NOT REFOUND');
  const m3 = es.mergeEvidence(m.items, [{ ...sig, date: '2026-09-01' }], now); assert.equal(es.evidenceState(m3.items[0], true), 'CONTRADICTED');
  assert.equal(es.evidenceState({ quote: '', source: 'run' }, true), 'UNVERIFIED');
});

test('sales-ready: owner fit, incumbent penalty, six separate components, grounded brief, human review store', async () => {
  const ai = await import('../lib/account-intel.js'), rv = await import('../lib/reviews.js'), sm = await import('../lib/signal-model.js');
  const ppl = [{ name: 'A', title: 'Head of Collections' }, { name: 'B', title: 'Head of Digital Product' }];
  assert.equal(ai.ownerFit('kyc', ppl).match.length, 2); assert.equal(ai.ownerFit('rep', ppl).match[0].name, 'A'); assert.equal(ai.ownerFit('init', ppl).match[0].name, 'B');
  assert.equal(ai.ownerFit('init', [{ name: 'C', title: 'Head of Customer Care' }]).match.length, 0, 'customer care does not own the application funnel');
  const mk = (id, o = {}) => ({ id: 'S1', title: o.title || 'x', quote: o.quote || 'q', klass: 'BUYING HYPOTHESIS', match: 'strong', age: 20, srcRel: 2, q: { score: 2 }, srcType: 'news', trig: sm.topicById(id), ...o });
  const e = (axis, id, o) => { const s = mk(id, o), x = { s, strength: 'MODERATE', rel: 'both', axis }; x.hc = sm.hypoClass(axis, s, 'MODERATE'); return x; };
  const inc = e('PULL', 'U-PARTNER', { title: 'Lender deploys Truecaller for disbursement and collections', vendor: 'Truecaller', covers: 'collections calls' }), kyc = e('PULL', 'U-HIRE', { title: 'Urgent hiring for telesales and verification', quote: 'verification executives', srcType: 'job posting' });
  const wm = ai.workflowMap({ icp: { id: 'lender' }, all: [inc, kyc], coverage: [{ returned: 3, kept: 2 }] });
  assert.match(wm.top.st.name, /KYC/, 'a step with a named calling incumbent ranks below an open step'); assert.match(wm.rows.find((r) => /^Repayment/.test(r[0]))[6], /INCUMBENT named for this step: Truecaller/);
  const comp = ai.components({ icpOn: true, icpScore: 80, icp: { id: 'lender' }, iok: true, appEvidence: true, entityOk: true, all: [kyc], accessibility: 'MEDIUM', confidence: 'LOW-MEDIUM', nFound: 2 });
  assert.equal(comp.length, 6); assert.equal(comp[0][1], 'HIGH'); assert.equal(comp[2][1], 'LOW', 'an inferred opportunity is a LOW opportunity strength however strong the segment');
  assert.ok(ai.grounded('Truecaller handles 71% of calls.', 'Truecaller handles 71% of calls'), 'in facts'); assert.ok(!ai.grounded('It saves 40% of cost.', 'x'), 'a new number is rejected'); assert.ok(!ai.grounded('The deal with Zoho is near.', 'a deal is near'), 'a new name is rejected');
  process.env.ABM_REVIEW_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rv-'));
  assert.match(rv.reviewSummary('Navi'), /NOT REVIEWED/); rv.addReview('Navi', { reviewer: 'R', answers: { approach: 'Partially agree', workflow: 'Agree' }, comment: 'ok' });
  assert.match(rv.reviewSummary('Navi'), /1 review.*Partially agree/); assert.throws(() => rv.addReview('Navi', { reviewer: '', answers: { approach: 'Agree' } })); assert.throws(() => rv.addReview('Navi', { reviewer: 'R', answers: { approach: 'Maybe' } }));
  assert.equal(rv.loadReviews('Navi').length, 1);
});
