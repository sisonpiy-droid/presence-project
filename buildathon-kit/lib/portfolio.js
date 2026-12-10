// The 14-account portfolio and its comparison view. No LLM and no network: reads what the ABM orchestrator stored in account memory.
import fs from 'node:fs';
import path from 'node:path';
import { reviewSummary } from './reviews.js';
export const PORTFOLIO = [
  { name: 'Bajaj Finance', entity: 'Bajaj Finance Limited (NBFC, part of Bajaj Finserv), India', segment: 'NBFC', url: 'https://www.bajajfinserv.in' },
  { name: 'Kotak Mahindra Bank', entity: 'Kotak Mahindra Bank Limited, India', segment: 'Bank', url: 'https://www.kotak.com' },
  { name: 'Star Health Insurance', entity: 'Star Health and Allied Insurance Company Limited, India', segment: 'Insurance', url: 'https://www.starhealth.in' },
  { name: 'HDFC Bank', entity: 'HDFC Bank Limited, India', segment: 'Bank', url: 'https://www.hdfcbank.com' },
  { name: 'ICICI Bank', entity: 'ICICI Bank Limited, India', segment: 'Bank', url: 'https://www.icicibank.com' },
  { name: 'IDFC FIRST Bank', entity: 'IDFC FIRST Bank Limited, India', segment: 'Bank', url: 'https://www.idfcfirstbank.com' },
  { name: 'AU Small Finance Bank', entity: 'AU Small Finance Bank Limited, India', segment: 'Bank', url: 'https://www.aubank.in' },
  { name: 'Tata Capital', entity: 'Tata Capital Limited (NBFC), India', segment: 'NBFC', url: 'https://www.tatacapital.com' },
  { name: 'Aditya Birla Finance', entity: 'Aditya Birla Finance Limited (Aditya Birla Capital NBFC), India', segment: 'NBFC', url: 'https://www.adityabirlacapital.com' },
  { name: 'Navi', entity: 'Navi Finserv Limited / Navi Technologies Limited (lending and UPI app), India', segment: 'Digital lender', url: 'https://navi.com' },
  { name: 'KreditBee', entity: 'KreditBee, operated by Finnovate Fintech / Krazybee Services, India', segment: 'Digital lender', url: 'https://www.kreditbee.in' },
  { name: 'Angel One', entity: 'Angel One Limited (stock broking), India', segment: 'Broking', url: 'https://www.angelone.in' },
  { name: 'Policybazaar', entity: 'PB Fintech Limited (Policybazaar insurance marketplace), India', segment: 'Insurance distribution', url: 'https://www.policybazaar.com' },
  { name: 'Infosys', entity: 'Infosys Limited, India', segment: 'Technology services (strategic comparator)', url: 'https://www.infosys.com' },
];
export function loadPortfolio(dir) {
  return PORTFOLIO.map((p) => { try { const m = JSON.parse(fs.readFileSync(path.join(dir, p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.json'), 'utf8')), r = m.runs[m.runs.length - 1], pv = m.runs[m.runs.length - 2]; return { ...p, run: r && r.assess ? r : null, prev: pv && pv.assess ? pv : null }; } catch { return { ...p, run: null, prev: null }; } });
}
const ORDER = { 'TRIGGER-LED': 0, 'PROBLEM-LED': 1, EXPLORATORY: 2, DEPRIORITISED: 3 };
// Four different questions, four different lists. They are not the same companies and none of them counts search results.
export function portfolioSections(list) {
  const done = list.filter((a) => a.run), todo = list.filter((a) => !a.run);
  const A = (a) => a.run.assess, V = (a) => a.run.view || {};
  const byScore = (a, b) => ORDER[A(a).mode] - ORDER[A(b).mode] || A(b).score - A(a).score;
  const rank = [...done].sort(byScore);
  const strategic = done.filter((a) => V(a).strategic).sort((a, b) => A(b).icpScore - A(a).icpScore);
  const discovery = done.filter((a) => V(a).discovery && A(a).mode !== 'DEPRIORITISED').sort(byScore);
  const backed = done.filter((a) => V(a).evidenceBacked).sort(byScore);
  const depri = done.filter((a) => V(a).deprioritise || A(a).mode === 'DEPRIORITISED');
  const line = (a) => `${a.name} (${V(a).useCase || 'use case not established'}; ${V(a).evidence || 'no company-specific evidence'})`;
  const first = [...backed, ...discovery.filter((a) => !backed.includes(a))].slice(0, 3);
  const sections = [];
  sections.push({ title: 'Where RevRag should spend research and outreach time first', kind: 'bullets', items: [
    done.length ? `${done.length} of ${list.length} accounts assessed${todo.length ? '; not yet run: ' + todo.map((t) => t.name).join(', ') : ''}. Evidence-backed opportunities come first, then discovery opportunities by priority score. Nothing here counts search results, and a score is not a likelihood to buy.` : 'No account has been assessed yet. Run the ABM orchestrator for each account first.',
    ...first.map((a, i) => `${i + 1}. ${a.name} (${V(a).attention || A(a).mode}). Use case: ${V(a).useCase}. Evidence: ${V(a).evidence}. Uncertainty: ${V(a).uncertainty}. Contact: ${V(a).stakeholder || A(a).firstContact || 'none verified'}. First question: ${V(a).question || '-'}`),
    ...(backed.length ? [] : done.length ? ['No account has an observed problem or evidenced buying intent alongside a recent initiative, so none is "evidence-backed". The accounts above are discovery opportunities.'] : []),
    'These are hypotheses to validate in discovery, not evidence that any company is buying.',
  ] });
  sections.push({ title: 'Four lists, four different questions', kind: 'table', columns: ['List', 'Accounts', 'Why they are here'], rows: [
    ['Best strategic ICPs', strategic.slice(0, 6).map((a) => `${a.name} ${A(a).icpScore}/100`).join('; ') || 'None', 'Segment fit and right to win only. A strategic ICP can have no timely evidence.'],
    ['Best current discovery opportunities', discovery.slice(0, 6).map(line).join('; ') || 'None', 'ICP established and at least one non-weak PUSH or PULL signal. Worth a first conversation to find out if a problem exists.'],
    ['Best evidence-backed buying opportunities', backed.map(line).join('; ') || 'None', 'An observed problem or evidenced buying intent, from a recognised source within six months, in an established ICP.'],
    ['Accounts to deprioritise', depri.map((a) => a.name + (A(a).mode === 'DEPRIORITISED' ? ' (fit not established)' : ' (no timely evidence)')).join('; ') || 'None', 'No established ICP, or no non-weak evidence at all. Revisit if a signal appears; keep for warm referral or partner conversations.'],
  ] });
  sections.push({ title: 'Portfolio comparison', kind: 'table', columns: ['Rank', 'Account', 'Segment', 'ICP', 'ICP fit /100', 'Mode', 'Priority', 'PUSH', 'PULL', 'Buying intent', 'RevRag capability fit', 'Existing AI overlap', 'Stakeholder accessibility', 'Evidence confidence', 'Components (ICP / fit / opportunity / timing / access / evidence)', 'Sales review', 'Recommended action', 'Strongest use case', 'Strongest evidence', 'Biggest uncertainty', 'Best stakeholder', 'First discovery question'], rows: [...rank.map((a, i) => [i + 1, a.name, a.segment, a.run.icp, A(a).icpScore, A(a).mode, `${A(a).priority} (${A(a).score})`, `${A(a).push} (${A(a).pushStrength || '-'})`, `${A(a).pull} (${A(a).pullStrength || '-'})`, V(a).buyingIntent || 'NOT EVIDENCED', V(a).capability || '-', A(a).ai, V(a).accessibility || '-', V(a).confidence || '-', (V(a).components || []).map((c) => c[1]).join(' / ') || '-', reviewSummary(a.name), V(a).attention || '-', V(a).useCase || '-', V(a).evidence || '-', V(a).uncertainty || '-', V(a).stakeholder || A(a).firstContact || '-', V(a).question || '-']), ...todo.map((a) => [rank.length + 1, a.name, a.segment, 'NOT RUN', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-', '-'])], note: 'Priority combines right to win, pain, urgency, relevance, evidence quality and access (see each account\'s commercial assessment). HIGH needs a timely evidenced reason and an observed problem or buying intent.' });
  const changed = done.filter((a) => a.prev);
  if (changed.length) sections.push({ title: 'Change since the previous run', kind: 'table', columns: ['Account', 'Previous', 'Now', 'PUSH / PULL before', 'PUSH / PULL now', 'Evidence carried forward'], rows: changed.map((a) => [a.name, `${a.prev.assess.mode}, ${a.prev.assess.priority} ${a.prev.assess.score}`, `${A(a).mode}, ${A(a).priority} ${A(a).score}`, `${a.prev.assess.push} / ${a.prev.assess.pull}`, `${A(a).push} / ${A(a).pull}`, a.run.carried != null ? `${a.run.carried} of ${a.run.nEvidence}` : '-']) });
  const inf = list.find((a) => a.name === 'Infosys' && a.run);
  sections.push({ title: 'Portfolio questions answered', kind: 'table', columns: ['Question', 'Answer'], rows: [
    ['Both PUSH and PULL', done.filter((a) => A(a).combined).map((a) => a.name).join('; ') || 'None'],
    ['Existing AI that may compete or leave a gap', done.filter((a) => /^OVERLAPS|^ADJACENT/.test(A(a).ai)).map((a) => `${a.name} (${A(a).ai})`).join('; ') || 'None evidenced'],
    ['Infosys (assessed separately as customer, partner or ecosystem)', inf ? `${V(inf).attention}. ${V(inf).useCase}. Evidence: ${V(inf).evidence}. Uncertainty: ${V(inf).uncertainty}. It is not forced into a customer ICP.` : 'Not run'],
  ] });
  return sections;
}
