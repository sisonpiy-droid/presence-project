// RevRag market intelligence: no research calls, no LLM. Shows the evidence register, ICP ranking, right to win,
// buying inflection points and alternatives that the ABM orchestrator uses to classify and plan every account.
import { marketSections } from '../lib/revrag-sections.js';
import { ranked } from '../lib/revrag-intel.js';
import { assessedAccounts } from '../lib/revrag-qualify.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export default {
  id: 'revrag-market-intel',
  title: 'RevRag Market Intelligence (ICPs, right to win, evidence)',
  description: 'What RevRag sells, who it should sell to, why it can win, what makes them buy, and the evidence behind each claim. Feeds the ABM orchestrator.',
  inputs: [{ key: 'icp', label: 'Show one ICP only (lender, wealth, insurer, bank) or leave empty', type: 'text', default: '' }],
  async run(input) {
    const only = ['lender', 'wealth', 'insurer', 'bank'].includes(String(input.icp || '').trim()) ? String(input.icp).trim() : undefined;
    const memDir = process.env.ABM_MEMORY_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'abm-memory');
    const sections = marketSections(only, assessedAccounts(memDir)), top = ranked();
    return { sections, columns: ['rank', 'name', 'metric', 'base'], rows: top.map((r, i) => ({ rank: i + 1, name: r.icp.name, kind: 'icp', metric: 'attractiveness /100', low: '', base: String(r.total), high: '', why_now: r.icp.scores.why, evidence: r.icp.rtw.proven.map((id) => ({ claim: id, quote: '', url: '', tag: 'CLAIM' })) })), report: `ICP attractiveness (segment score, not a closing probability): ${top.map((r) => `${r.icp.name} ${r.total}`).join('; ')}.`, proof: { stats: [{ label: 'ICPs established', value: '3' }, { label: 'evidence items', value: '17 quoted + 5 UNKNOWN' }], limitation: 'All proof is vendor-published. Scores are our inference from the evidence register.' } };
  },
};
