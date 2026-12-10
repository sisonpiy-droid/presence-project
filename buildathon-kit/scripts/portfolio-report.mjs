// Markdown account-by-account report from account memory (portfolio sections) and the per-account run reports (account entries).
// Usage: node scripts/portfolio-report.mjs <memDir> <reportDir> <out.md>
import fs from 'node:fs';
import path from 'node:path';
import { loadPortfolio, portfolioSections } from '../lib/portfolio.js';
const [memDir, repDir, out] = process.argv.slice(2);
const cell = (x) => String(x == null ? '' : x).replace(/\|/g, '/').replace(/\n/g, ' ');
const table = (s) => [`| ${s.columns.join(' | ')} |`, `|${s.columns.map(() => '---').join('|')}|`, ...s.rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');
const md = ['# 14-account portfolio report', `Generated ${new Date().toISOString().slice(0, 10)} from live research. Hypotheses to validate, not evidence that any company is buying. All outreach is draft only.`, ''];
for (const s of portfolioSections(loadPortfolio(memDir))) md.push(`## ${s.title}`, s.kind === 'bullets' ? s.items.map((i) => '- ' + i).join('\n') : table(s) + (s.note ? '\n\n' + s.note : ''), '');
md.push('# Account by account');
for (const f of fs.readdirSync(repDir).filter((x) => x.endsWith('.json')).sort()) {
  const o = JSON.parse(fs.readFileSync(path.join(repDir, f), 'utf8')), g = (t) => (o.sections || []).find((s) => s.title.startsWith(t));
  md.push(`## ${f.replace('.json', '').replace(/-/g, ' ')}`);
  for (const t of ['Account entry', 'Workflow map', 'Potential business problems', 'Right to win', 'Evidence ledger']) { const s = g(t); if (s) md.push(`### ${s.title}`, table(s), s.note ? '\n' + s.note : '', ''); }
}
fs.writeFileSync(out, md.join('\n'));
console.log('written', out, md.length, 'blocks');
