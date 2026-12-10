// Vercel entry: wraps the same Node server the kit runs locally. Read-only deploy files are copied to /tmp once per cold start.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), T = '/tmp/abm';
const seed = (from, to) => { try { if (!fs.existsSync(to) && fs.existsSync(from)) fs.cpSync(from, to, { recursive: true }); } catch (e) { console.error('seed failed', from, e.message); } };
let app;
export default async function handler(req, res) {
  if (!app) {
    seed(path.join(root, 'cache-seed'), T + '/cache'); seed(path.join(root, 'memory-seed'), T + '/memory');
    process.env.KIT_ONLY ||= 'abm-orchestrator'; Object.assign(process.env, { KIT_CACHE_DIR: T + '/cache', ABM_MEMORY_DIR: T + '/memory', KIT_LOG_DIR: T + '/runs', ABM_REVIEW_DIR: T + '/reviews' });
    app = await (await import('../server/index.js')).createApp();
  }
  app.emit('request', req, res);
}
