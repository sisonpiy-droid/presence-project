// Runs the ABM orchestrator on the 14-account portfolio with the REAL LLM and search keys (needs .env).
// usage: node --env-file=.env scripts/run-portfolio.mjs <outDir> [concurrency=3] ["Account name" ...]
// Set ABM_MEMORY_DIR to a scratch folder to keep the run out of the committed account memory.
import fs from 'node:fs';
import path from 'node:path';
import { runWorkflow } from '../engine/workflow.js';
import { loadWorkflows } from '../workflows/index.js';
import { PORTFOLIO } from '../lib/portfolio.js';
const [, , out = 'portfolio-out', conc = '3', ...names] = process.argv;
fs.mkdirSync(out, { recursive: true });
const wf = (await loadWorkflows())['abm-orchestrator'], list = names.length ? PORTFOLIO.filter((p) => names.includes(p.name)) : PORTFOLIO;
let next = 0;
await Promise.all(Array.from({ length: +conc || 3 }, async () => {
  while (next < list.length) {
    const p = list[next++], t0 = Date.now();
    try {
      const res = await runWorkflow(wf, { company: p.name, entity: p.entity, url: p.url }, { emit: () => {} });
      fs.writeFileSync(path.join(out, p.name.replace(/[^A-Za-z0-9]+/g, '-') + '.json'), JSON.stringify(res));
      console.log('OK  ', p.name, ((Date.now() - t0) / 1000).toFixed(0) + 's', JSON.stringify(res.usage));
    } catch (e) { console.log('FAIL', p.name, String(e.message).slice(0, 160)); }
  }
}));
