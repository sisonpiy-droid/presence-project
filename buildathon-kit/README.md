# buildathon-kit

Zero-dependency (Node >= 20) starter kit for the 10 Dec GTM Buildathon. It contains tooling and patterns, not a solution to any problem. Reuse is to be disclosed to the judges.

## GTM Engine (backend + loops + frontend)

```
npm run dev:mock     # full platform with a mock LLM and stub tools - no keys, SYNTHETIC banner
npm start            # real: reads .env, serves http://127.0.0.1:5178
```
See ARCHITECTURE.md. A new problem = one new file in `workflows/` (copy `workflows/_template.js`).

## What is in it

| Path | What it does | Tested |
|---|---|---|
| `engine/*`, `server/*`, `workflows/*`, `ui/app.html` | Workflow runner, agent loops (agentLoop, writerCritic, verifyQuotes), tools, SSRF guard, HTTP+SSE backend, frontend, 6 workflow templates | yes (13 end-to-end tests, mock LLM) |
| `lib/cache.js` | Disk cache for every external call; `OFFLINE=1` serves cache only and throws on a miss | yes |
| `lib/llm.js` | One wrapper: Gemini (primary) / Anthropic, JSON-schema output, validation + one repair retry, cache, per-call token log, `costSummary()`, optional public-video input (Gemini) | yes (mocked fetch) |
| `lib/validate.js` | Tiny JSON-schema validator | yes |
| `lib/score.js` | Deterministic signal scoring: weights x recency decay x confidence, family caps, stacking bonus, evidence required, `recallAtN`, `precisionAtN` | yes |
| `lib/funnel.js` | Funnel/ROI model with VERIFIED / CLAIM / ASSUMPTION tags, break-even lift, sensitivity table | yes |
| `lib/csv.js` | CSV in/out | yes |
| `lib/exa.js` | Exa search/contents, cached | wiring only (needs key) |
| `lib/youtube.js` | YouTube Data API channel/uploads, `clipGap`, `embedUrl` (start/end) | pure parts yes; API needs key |
| `scripts/check-keys.mjs` | One tiny real call per configured service; never prints keys | needs your keys |
| `scripts/run-example.mjs` | Wiring demo: candidates -> score -> `out/results.json` + csv | yes (synthetic fixture) |
| `scripts/serve.mjs` + `ui/index.html` | Results table + evidence drawer + proof stats (safe rendering via textContent) | smoke only |
| `scripts/ingest-pages.mjs` | Polite, cached, resumable ingester for public pages | ran on SBL case studies |
| `data/public_facts.json` | Verified public facts per company with source URLs | n/a |
| `data/sbl_case_study_urls.txt` | 314 public SBL case-study URLs (sitemap) | n/a |
| `data/raw/sbl_case_studies.json` | Their text, ingested 8 Dec (git-ignored) | n/a |

## Use

```
cp .env.example .env          # fill in what you need; never paste keys into chat
npm test                      # 47 tests (9 lib + 30 engine/server), no network
npm run check-keys            # one live call per configured service
npm run example               # synthetic wiring demo -> out/
npm run serve                 # http://localhost:5177
```

## Conventions that win points

1. Scoring and arithmetic live in code. The LLM extracts and writes; it does not score.
2. Every claim carries `url` + `quote` + `date`, or it is dropped (`scoreSignals` gives zero points to evidence-free signals).
3. Every number is tagged VERIFIED / CLAIM / ASSUMPTION (`funnel.js`).
4. Cache everything; demo with `OFFLINE=1`.
5. Synthetic data is labeled SYNTHETIC and is never shown as proof.

## Limits (honest)

- `GEMINI_MODEL` defaults to `gemini-flash-latest`. `gemini-3.6-flash` was tried on 10 Dec and fails agent loops with MALFORMED_FUNCTION_CALL, so do not switch to it.
- Exa and YouTube modules were written from API docs and not yet exercised against live keys here.
- No Play Store review scraper is included (no official API); add a library on the day if the problem needs it.

## Animated deck
After a run, click "Animated deck" (or open /api/runs/<id>/deck?problem=...). One self-contained HTML file: particle background that morphs per slide, word-by-word headlines, count-ups, animated funnel/curve/2x2/heatmap. Arrows/space to move, F fullscreen. Use browser Save as to keep an offline copy.

## RevRag market intelligence (10 Dec)
- `lib/revrag-intel.js`: evidence register (17 quoted claims + 5 UNKNOWN), three ICPs (lenders/NBFCs, wealth/broking, insurers; banks considered and not selected), right to win, buying triggers, alternatives, transparent attractiveness score. `scripts/verify-evidence.mjs` re-checks every quote against the live pages.
- Naming: the brief and the vendor site say **RevRag**. "RevRoll" appears in no project source and is not assumed to be the same entity.
- `workflows/revrag-market-intel.js`: the market view (no LLM). `workflows/abm-orchestrator.js` classifies each account against the ICPs (model proposes, code verifies the quoted business description), searches for that ICP's buying triggers, checks role fit, and adds the "Account strategy" sections.
- Status words used everywhere: VERIFIED (source says it), CLAIM (vendor-published result), INFERENCE, HYPOTHESIS, UNKNOWN. ICP scores rank segments; they are not close probabilities.
- v3 (10 Dec): signal classes (BUYING HYPOTHESIS / RELEVANT / VERIFIED / UNVERIFIED / OUTDATED) decided in code (`lib/revrag-qualify.js`); triggers are product-specific with regex precision (`lib/revrag-deep.js`); an account decision (pursue / investigate / deprioritise) with reasons marked OBSERVED / INFERRED / UNKNOWN; stakeholder assessment and a relationship graph (supported links solid, influence paths dashed HYPOTHESIS).
- v4 (10 Dec): dated-source discovery (`lib/dated-sources.js`): an 8-search ICP-specific plan, publication dates only from publisher metadata, page text or URL (never the model), event date kept only if the passage states it, annual reports and investor decks are context only, review aggregators are anecdotal, buying hypotheses need a recognised source. New "Why now: evidence chain" (observed / inferred / unknown) and "Research coverage" sections, trigger kind (DIRECT / ENABLER / BLOCKER / CONTEXT), in-house-AI blockers (L7/W5/I5), trigger-led vs exploratory Next best action with discovery questions.
- v5 (10 Dec): buying signals as PUSH (problem), PULL (initiative), COMBINED and EXISTING AI (`lib/signal-model.js`). The model proposes a topic per verified event and code accepts it only if the verbatim quote passes the topic gate; job postings are never PUSH and never STRONG; launches aimed at agents/partners are not customer journeys. Modes: TRIGGER-LED / PROBLEM-LED / EXPLORATORY / DEPRIORITISED. Account entry (12 fields + six questions), commercial assessment, entity check, 14-account portfolio (`lib/portfolio.js`, `workflows/abm-portfolio.js`, `scripts/run-portfolio.mjs`). Existing AI is investigated, never an automatic blocker.
- v6 (10 Dec): commercially intelligent account entries. `lib/evidence-store.js` keeps verified evidence across runs (never dropped when a later search misses it; source, quote, dates, retrieval timestamps; contradictions across runs shown). `lib/account-intel.js`: workflow map per segment (lender, insurer, wealth, bank; filled only with verified evidence; NOT FOUND vs NOT SEARCHED vs NOT VERIFIED), hypothesis classes (OBSERVED PROBLEM, EVIDENCED PRESSURE, INFERRED OPPORTUNITY, BUYING INTENT), right to win, risks, discovery questions, account view. 17-part account entry; portfolio shows four lists (strategic ICPs, discovery opportunities, evidence-backed opportunities, deprioritise) and change vs previous run. `scripts/backfill-evidence.mjs` seeds the ledger from earlier reports; `scripts/portfolio-report.mjs` writes PORTFOLIO-REPORT.md.
