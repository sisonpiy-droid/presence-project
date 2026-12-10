// Bundles stored portfolio results into ui/portfolio-data.json for the static demo UI. No network, no LLM. Usage: node scripts/build-demo-data.mjs <memDir> <reportDir>
import fs from 'node:fs';
import path from 'node:path';
import { loadPortfolio, portfolioSections, PORTFOLIO } from '../lib/portfolio.js';
const [mem, rep] = process.argv.slice(2), list = loadPortfolio(mem);
const KEEP = ['The answer in 30', 'Commercial brief', 'Assessment components', 'Buying signals', 'Commercial assessment', 'Account entry', 'Workflow map', 'Potential business problems', 'Right to win for', 'Evidence ledger', 'The six questions', 'Next best action', 'Buying committee map', 'Stakeholder assessment', 'Stakeholder profiles', 'Timeline: who', 'Sequencing logic', 'Draft messages', 'Account readiness', 'Account intelligence history', 'Research coverage', 'Account strategy: why RevRag over'];
const accounts = list.map((a) => {
  const f = path.join(rep, a.name.replace(/\s+/g, '-') + '.json'); let secs = [];
  try { secs = JSON.parse(fs.readFileSync(f, 'utf8')).sections.filter((s) => KEEP.some((k) => s.title.startsWith(k))).map(({ title, kind, columns, rows, items, note }) => ({ title, kind, columns, rows, items, note })); } catch {}
  return { name: a.name, segment: a.segment, url: a.url, run: a.run ? { assess: a.run.assess, view: a.run.view, verdict: a.run.verdict, at: a.run.at, nEvidence: a.run.nEvidence, carried: a.run.carried, nba: a.run.nba } : null, sections: secs };
});
const ps = portfolioSections(list), change = ps.find((s) => s.title.startsWith('Change since'));
fs.writeFileSync(new URL('../ui/portfolio-data.json', import.meta.url), JSON.stringify({ generated: new Date().toISOString(), accounts, changes: change || null }));
console.log('accounts', accounts.length, 'with run', accounts.filter((a) => a.run).length);
