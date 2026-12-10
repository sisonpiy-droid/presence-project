// Human review of an account by a RevRag salesperson. Stored as given, never generated, never edited. One JSON file per account.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const QUESTIONS = [['real_problem', 'Is this a real business problem?'], ['workflow', 'Is this the correct workflow?'], ['capability', 'Is this the correct RevRag capability?'], ['stakeholder', 'Is this the right stakeholder?'], ['question', 'Is the discovery question commercially useful?'], ['approach', 'Would you approach this account?']];
export const VERDICTS = ['Agree', 'Partially agree', 'Disagree', 'Needs more information'];
const dir = () => process.env.ABM_REVIEW_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'abm-reviews');
const file = (a) => path.join(dir(), String(a).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.json');
export const loadReviews = (account) => { try { return JSON.parse(fs.readFileSync(file(account), 'utf8')); } catch { return []; } };
export function addReview(account, { reviewer, answers, comment }) {
  if (!String(account || '').trim()) throw new Error('account required');
  const who = String(reviewer || '').trim().slice(0, 80); if (!who) throw new Error('reviewer name required');
  const keys = QUESTIONS.map((q) => q[0]), clean = {};
  for (const [k, v] of Object.entries(answers || {})) { if (!keys.includes(k) || !VERDICTS.includes(v)) throw new Error('invalid answer for ' + k); clean[k] = v; }
  if (!Object.keys(clean).length) throw new Error('answer at least one question');
  const r = { at: new Date().toISOString(), reviewer: who, answers: clean, comment: String(comment || '').slice(0, 1000) };
  fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(file(account), JSON.stringify([...loadReviews(account), r], null, 1));
  return r;
}
export const reviewSummary = (account) => { const r = loadReviews(account); if (!r.length) return 'NOT REVIEWED YET by a RevRag salesperson'; const l = r[r.length - 1]; return `${r.length} review(s); latest ${l.at.slice(0, 10)} by ${l.reviewer}; would approach: ${l.answers.approach || 'not answered'}`; };
