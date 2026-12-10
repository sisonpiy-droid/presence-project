// Run by YOU, from a folder linked to the Vercel project: node scripts/vercel-env.mjs path/to/.env  then: vercel deploy --prod
// It uploads only the keys the orchestrator needs (Gemini, Exa, SerpAPI) to the project's production environment.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const env = Object.fromEntries(fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=./.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const want = { KIT_ONLY: 'abm-orchestrator', LLM_PROVIDER: env.LLM_PROVIDER || 'gemini' };
for (const k of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'EXA_API_KEY', 'SERPAPI_KEY']) if (env[k]) want[k] = env[k];
for (const [k, v] of Object.entries(want)) { try { execFileSync('vercel', ['env', 'rm', k, 'production', '--yes'], { stdio: 'ignore', shell: true }); } catch {} execFileSync('vercel', ['env', 'add', k, 'production'], { input: v, stdio: ['pipe', 'ignore', 'ignore'], shell: true }); console.log('set', k); }
