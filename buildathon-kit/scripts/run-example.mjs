// Wiring demo: candidates -> deterministic scoring -> ranked table with evidence -> out/results.json + out/proof.json
// Runs fully offline on the SYNTHETIC fixture. On the day, replace the "collect" step with Exa/YouTube/etc.
// Usage: node scripts/run-example.mjs [path/to/candidates.json]
import fs from 'node:fs';
import path from 'node:path';
import { scoreSignals, rank } from '../lib/score.js';
import { toCsv } from '../lib/csv.js';

const file = process.argv[2] || 'fixtures/SYNTHETIC_candidates.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const now = data.now ? new Date(data.now) : new Date();

const rows = data.candidates.map((c) => {
  const s = scoreSignals(c.signals, { now });
  return {
    id: c.id,
    name: c.name,
    score: s.score,
    why_now: s.top.map((t) => t.claim).join(' + ') || 'no verifiable signal',
    signals: Object.keys(s.families).join(', '),
    evidence: s.breakdown.map((b) => ({ claim: b.claim, url: b.url, tag: 'VERIFIED' })),
    breakdown: s.breakdown,
  };
});

const ranked = rank(rows);
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync('out/results.json', JSON.stringify({ title: 'Wiring demo (synthetic data)', generatedAt: new Date().toISOString(), columns: ['rank', 'name', 'score', 'why_now', 'signals'], rows: ranked }, null, 2));
fs.writeFileSync('out/proof.json', JSON.stringify({ stats: [{ label: 'rows scored', value: String(ranked.length) }, { label: 'rows with zero verifiable evidence', value: String(ranked.filter((r) => r.score === 0).length) }], limitation: 'SYNTHETIC fixture - wiring test only' }, null, 2));
fs.writeFileSync('out/results.csv', toCsv(ranked.map(({ evidence, breakdown, ...r }) => r)));
console.log(ranked.map((r) => `${r.rank}. ${r.name} score=${r.score}`).join('\n'));
console.log('wrote out/results.json, out/proof.json, out/results.csv  ->  npm run serve');
