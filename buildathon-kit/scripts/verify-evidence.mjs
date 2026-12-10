// Re-check that every evidence quote still appears on its live page. Run before the demo: node --env-file=.env scripts/verify-evidence.mjs
import { EVIDENCE } from '../lib/revrag-intel.js';
import { exaSearch } from '../lib/exa.js';
const norm = (s) => String(s).toLowerCase().replace(/[‘’“”"'`]/g, '').replace(/\s+/g, ' ').trim();
const urls = [...new Set(EVIDENCE.map((e) => e.url))]; const text = {};
for (const u of urls) { try { const r = await exaSearch(u, { numResults: 5, text: true, includeDomains: [new URL(u).hostname] }); for (const x of r) text[x.url] = norm(x.text || ''); } catch (e) { console.log('fetch failed', u, e.message); } }
let bad = 0;
for (const e of EVIDENCE) { const ok = (text[e.url] || '').includes(norm(e.quote)); if (!ok) bad++; console.log(ok ? 'OK  ' : 'MISS', e.id, e.url); }
process.exit(bad ? 1 : 0);
