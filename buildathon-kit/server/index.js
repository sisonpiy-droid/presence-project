// Zero-dependency HTTP backend + static frontend.
//   GET  /api/health           which providers are configured, offline flag
//   GET  /api/workflows        workflow list with input forms
//   POST /api/runs             { workflow, input } -> { id }
//   GET  /api/runs             recent runs
//   GET  /api/runs/:id         full run (events + result)
//   GET  /api/runs/:id/events  Server-Sent Events (replays then streams)
//   GET  /api/runs/:id/export.csv
//   GET  /api/runs/:id/deck?problem=...   animated single-file HTML deck of a finished run
// Binds to 127.0.0.1 by default. Set KIT_HOST=0.0.0.0 and KIT_PASSCODE to share on a network.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { buildDeck } from '../lib/deck.js';
import { fileURLToPath } from 'node:url';
import { loadWorkflows } from '../workflows/index.js';
import { runWorkflow } from '../engine/workflow.js';
import { createRun, emit, finish, getRun, listRuns } from './runs.js';
import { provider, costSummary } from '../lib/llm.js';
import { toCsv } from '../lib/csv.js';
import { addReview, loadReviews } from '../lib/reviews.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const UI = path.resolve(here, '..', 'ui');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const readBody = (req) => new Promise((resolve, reject) => {
  let n = 0; const chunks = [];
  req.on('data', (c) => { n += c.length; if (n > 1_000_000) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(new Error('invalid JSON')); } });
});

export async function createApp({ limits } = {}) {
  const workflows = await loadWorkflows();
  const pass = process.env.KIT_PASSCODE, only = process.env.KIT_ONLY ? new Set(process.env.KIT_ONLY.split(',')) : null; let live = 0;

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://local');
      const p = url.pathname;
      if (pass && p.startsWith('/api/') && req.headers['x-passcode'] !== pass && url.searchParams.get('pc') !== pass) return json(res, 401, { error: 'passcode required' });

      if (p === '/api/health') {
        return json(res, 200, { ok: true, provider: provider(), offline: process.env.OFFLINE === '1', keys: { gemini: !!process.env.GEMINI_API_KEY, anthropic: !!process.env.ANTHROPIC_API_KEY, exa: !!process.env.EXA_API_KEY, youtube: !!process.env.YOUTUBE_API_KEY }, cost: costSummary(), workflows: Object.keys(workflows) });
      }
      if (p === '/api/reviews') {
        try {
          if (req.method === 'POST') { const b = await readBody(req); return json(res, 201, addReview(String(b.account || ''), b)); }
          return json(res, 200, loadReviews(url.searchParams.get('account') || ''));
        } catch (e) { return json(res, 400, { error: String(e.message) }); }
      }
      if (p === '/api/workflows') return json(res, 200, Object.values(workflows).filter((w) => !only || only.has(w.id)).map(({ id, title, description, inputs, example }) => ({ id, title, description, example, inputs })));

      if (p === '/api/stream' && req.method === 'POST') { // one request = one run, events streamed back on the same connection (works on serverless)
        const body = await readBody(req), def = workflows[body.workflow];
        if (!def || (only && !only.has(def.id))) return json(res, 400, { error: `unknown workflow: ${body.workflow}` });
        if (body.input && typeof body.input !== 'object') return json(res, 400, { error: 'input must be an object' });
        if (live >= 3) return json(res, 429, { error: 'Three runs are already in progress. Try again in a minute.' });
        live++; res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
        const send = (ev) => { try { res.write(`data: ${JSON.stringify(ev)}\n\n`); } catch { /* client left */ } }, ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* client left */ } }, 10000);
        try { const result = await runWorkflow(def, body.input || {}, { emit: (type, data) => send({ t: Date.now(), type, ...data }), limits }); send({ type: 'result', result }); send({ type: 'end', status: 'done' }); }
        catch (e) { send({ type: 'end', status: 'failed', error: String(e.message || e) }); }
        finally { clearInterval(ping); live--; res.end(); }
        return;
      }
      if (p === '/api/runs' && req.method === 'POST') {
        const body = await readBody(req);
        const def = workflows[body.workflow];
        if (!def) return json(res, 400, { error: `unknown workflow: ${body.workflow}` });
        if (body.input && typeof body.input !== 'object') return json(res, 400, { error: 'input must be an object' });
        const run = createRun(def.id, body.input || {});
        runWorkflow(def, body.input || {}, { emit: (type, data) => emit(run, type, data), limits })
          .then((result) => finish(run, { result }))
          .catch((error) => finish(run, { error }));
        return json(res, 202, { id: run.id });
      }
      if (p === '/api/runs' && req.method === 'GET') return json(res, 200, listRuns());

      const m = /^\/api\/runs\/([a-f0-9]{10})(\/events|\/export\.csv|\/deck)?$/.exec(p);
      if (m) {
        const run = getRun(m[1]);
        if (!run) return json(res, 404, { error: 'run not found' });
        if (!m[2]) { const { listeners, ...plain } = run; return json(res, 200, plain); }
        if (m[2] === '/deck') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(buildDeck({ title: workflows[run.workflow]?.title, problem: (url.searchParams.get('problem') || '').slice(0, 400), result: run.result })); }
        if (m[2] === '/export.csv') {
          const rows = (run.result?.rows || []).map(({ evidence, breakdown, ...r }) => ({ ...r, evidence_urls: (evidence || []).map((e) => e.url).filter(Boolean).join(' | ') }));
          res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${run.workflow}-${run.id}.csv"` });
          return res.end(toCsv(rows));
        }
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        const send = (ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`);
        run.events.forEach(send);
        if (run.status !== 'running') return res.end();
        const l = (ev) => { send(ev); if (ev.type === 'end') { run.listeners.delete(l); res.end(); } };
        run.listeners.add(l);
        req.on('close', () => run.listeners.delete(l));
        return;
      }

      if (p.startsWith('/api/')) return json(res, 404, { error: 'not found' });
      const rel = p === '/' ? 'app.html' : p.startsWith('/vendor/') ? 'vendor/' + path.basename(p) : path.basename(p);
      const file = path.join(UI, rel);
      if (!file.startsWith(UI) || !fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      json(res, 500, { error: String(e.message || e) });
    }
  });
}

export async function startServer({ port = +process.env.PORT || 5178, host = process.env.KIT_HOST || '127.0.0.1', limits } = {}) {
  const app = await createApp({ limits });
  await new Promise((r) => app.listen(port, host, r));
  return { app, port: app.address().port, host };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { port, host } = await startServer();
  console.log(`GTM engine on http://${host}:${port}  (provider: ${provider()}${process.env.OFFLINE === '1' ? ', OFFLINE' : ''})`);
}
