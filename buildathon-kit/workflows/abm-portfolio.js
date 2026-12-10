// Portfolio comparison of the 14 accounts. No LLM, no network: reads account memory written by abm-orchestrator.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPortfolio, portfolioSections } from '../lib/portfolio.js';
export default {
  id: 'abm-portfolio',
  title: 'ABM Portfolio (14 accounts compared)',
  description: 'Compares every account the ABM orchestrator has assessed: mode, priority, right to win, PUSH and PULL strength, existing AI, and where to spend time first. Run the orchestrator per account first.',
  inputs: [{ key: 'note', label: 'Optional note shown with the run', type: 'text', default: '' }],
  async run() {
    const dir = process.env.ABM_MEMORY_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'abm-memory');
    const list = loadPortfolio(dir), sections = portfolioSections(list);
    return { sections, columns: ['account', 'mode', 'priority'], rows: list.map((a) => ({ account: a.name, mode: a.run ? a.run.assess.mode : 'NOT RUN', priority: a.run ? a.run.assess.score : '' })) };
  },
};
