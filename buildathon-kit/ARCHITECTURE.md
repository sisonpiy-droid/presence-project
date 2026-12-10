# GTM Engine - architecture

A problem-agnostic platform. On the day, a new problem = one new file in `workflows/` (inputs + prompts + schemas + proof stats). The plumbing below already exists and is tested.

```
 Browser UI (ui/app.html)  --POST /api/runs-->  server/index.js  --> engine/workflow.js (ctx: budgets, tracing, evidence corpus)
        ^                                              |                         |
        | SSE: step / agent / critic / tool / llm      |                         v
        +----------------------------------------------+      workflows/<id>.js  run(input, ctx)
                                                                       |
              engine/steps.js (plan, collect, extract, score)  engine/loops.js (agentLoop, writerCritic, verifyQuotes, pmap)
                                                                       |
              engine/tools.js (web_search, fetch_page, youtube_channel)  lib/llm.js (Gemini|Anthropic|mock, cache, JSON repair)
                                                                       |
                        engine/guard.js (SSRF-safe fetch)       lib/cache.js (disk; OFFLINE=1 replays)
```

## The agentic loops

| Loop | File | What it does | Hard guarantees (enforced in code, not by the model) |
|---|---|---|---|
| `agentLoop` | engine/loops.js | Model picks `tool` or `finish` each turn as JSON; tools run through `ctx.tool` | Allow-list of tools, step budget, final-result schema check (invalid finish is rejected and retried), observation truncation, forced finish on the last step |
| `writerCritic` | engine/loops.js | Writer drafts, critic scores a rubric and lists unsupported claims, writer rewrites (max rounds) | Draft may only cite evidence ids that exist; banned phrases and length caps checked in code; returns `passed:false` honestly with the best draft |
| `verifyQuotes` | engine/loops.js | Keeps only facts whose quote literally appears in the retrieved text | This is the anti-hallucination gate: fabricated quotes are dropped and counted (shown in the proof panel) |
| `extract -> score` | engine/steps.js | LLM extracts signals with quotes; `scoreSignals` computes the score | Scoring is deterministic code: weight x recency decay x confidence, family caps, stacking bonus, zero points without evidence |

Budgets (`ctx.budget`): 300 LLM calls, 200 tool calls, 15 minutes per run by default; exceeding any throws `BudgetError` and the run fails visibly.

## Backend API

`GET /api/health`, `GET /api/workflows`, `POST /api/runs {workflow, input}` -> `{id}`, `GET /api/runs/:id`, `GET /api/runs/:id/events` (SSE with replay), `GET /api/runs/:id/export.csv`. Runs persist to `runs/run_<id>.json`. Binds to 127.0.0.1; set `KIT_HOST` + `KIT_PASSCODE` to share on a network.

## Workflow contract

```js
export default { id, title, description, inputs: [{key,label,type,required,default,placeholder}],
  async run(input, ctx) { return { columns, rows, report?, proof?: {stats:[{label,value}], limitation} } } }
```
Row: `{ name, score?, why_now?, draft?, embed?, evidence:[{claim,url,quote?,date?,tag?}] }`. `tag` is VERIFIED / CLAIM / ASSUMPTION. Copy `workflows/_template.js`.

## Modes

- Real: `npm start` (reads `.env`). Cache everything; `OFFLINE=1` replays the cache for the demo.
- Mock: `npm run dev:mock` - deterministic fake LLM + stub tools, SYNTHETIC banner in the UI. Use it to rehearse the UI/flow with no keys. Never present mock output as results.

## Included workflows (starting points, not solutions)

| id | Archetype it accelerates |
|---|---|
| `prospect-radar` | find / signal-based prospecting + grounded outreach (SBL A/A+/B/E, Revrag A, MagicRoll A/I/J/L) |
| `account-audit` | research one account with an agent, evidence-checked pitch (Revrag A/I/J, SBL D/G, MagicRoll I) |
| `reply-triage` | classify + safe next message + escalation + accuracy on labeled data (SBL C) |
| `roi-model` | tagged-input business case, break-even, sensitivity (Revrag C/D, MagicRoll F/H) |
| `video-moments` | best standalone clip moments from a public video or transcript (MagicRoll A/B/D) |
| `gtm-plan` | channels -> users -> paying -> MRR, extra revenue streams, CAC/LTV with tagged benchmark ranges (any company; see GTM-METRICS.md) |

## Known limits

- Exa/YouTube/Gemini-media paths are written from docs and verified only against mocks here; run `npm run check-keys` first.
- No auth beyond the optional passcode; do not expose publicly with real keys loaded.
- Voice agents (Revrag) are not included: they need a vendor SDK/account chosen on the day.
- The UI is deliberately plain; the winning move is evidence and proof, not chrome.
