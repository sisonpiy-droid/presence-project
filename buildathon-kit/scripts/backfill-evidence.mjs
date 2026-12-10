// Seed an account-memory ledger from earlier run reports (oldest first), so facts verified in those runs are not lost.
// Usage: node scripts/backfill-evidence.mjs <memDir> <reportDir> [<reportDir> ...]
// Reports hold quotes truncated at about 140 characters: items are marked for revalidation, never presented as freshly verified.
import fs from 'node:fs';
import path from 'node:path';
import { sourceType } from '../lib/dated-sources.js';
import { evKey } from '../lib/evidence-store.js';
const [memDir, ...dirs] = process.argv.slice(2);
if (!memDir || !dirs.length) { console.error('usage: backfill-evidence.mjs <memDir> <reportDir>...'); process.exit(1); }
const sec = (o, t) => (o.sections || []).find((s) => s.title.startsWith(t));
const col = (s, name) => s.columns.indexOf(name);
let added = 0;
for (const dir of dirs) for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
  const file = path.join(dir, f), o = JSON.parse(fs.readFileSync(file, 'utf8')), at = fs.statSync(file).mtime.toISOString();
  const radar = sec(o, 'Account signal radar'), exp = sec(o, 'Evidence and source explorer'), bs = sec(o, 'Buying signals'); if (!radar) continue;
  const quotes = new Map((exp ? exp.rows : []).filter((r) => /signal/.test(r[1])).map((r) => [r[2], r[5]]));
  const trig = new Map((bs ? bs.rows : []).filter((r) => /^S\d+ /.test(r[1])).map((r) => [r[1].replace(/^S\d+ /, ''), String(r[3]).split(' ')[0]]));
  const c = (n) => col(radar, n), mem = (() => { try { return JSON.parse(fs.readFileSync(path.join(memDir, f.toLowerCase()), 'utf8')); } catch { return { company: f.replace('.json', ''), runs: [] }; } })();
  const have = new Set((mem.evidence || []).map((i) => i.key)); mem.evidence = mem.evidence || [];
  for (const r of radar.rows) {
    const url = r[c('Source')]; if (!/^https?:/.test(url) || !/VERIFIED/.test(r[c('Status')])) continue;
    const title = r[c('Signal')], st = sourceType(url, title, []), key = evKey({ url, title });
    if (have.has(key)) continue; have.add(key);
    mem.evidence.push({ key, title, fact: r[c('Verified fact (from source)')], quote: quotes.get(url) || '', url, sources: [url], date: /^\d{4}-/.test(r[c('Date')]) ? r[c('Date')] : '', dateStatus: r[c('Date check')], klass: r[c('Signal class')], kind: r[c('Trigger kind')], srcType: r[c('Source type')], srcRel: st.reliability, cat: r[c('Category')], implication: r[c('Inferred implication (not fact)')], trigId: trig.get(title) || '', match: trig.has(title) ? 'strong' : 'weak', quoteTruncated: /(\.\.\.|…)\s*$/.test(quotes.get(url) || '') || !quotes.get(url), history: [{ at, event: 'backfilled from an earlier run report; quote truncated or missing, not revalidated' }], firstSeen: at, lastSeen: at, lastVerified: at, retrievedAt: at, runsSeen: 1, source: 'backfilled from an earlier run report (quote truncated, revalidate)' });
    added++;
  }
  fs.mkdirSync(memDir, { recursive: true }); fs.writeFileSync(path.join(memDir, f.toLowerCase()), JSON.stringify(mem, null, 1));
}
console.log('evidence items added:', added);
