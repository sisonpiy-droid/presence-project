// In-memory run store with event replay for SSE + JSON persistence to ./runs/.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dir = () => process.env.KIT_LOG_DIR || path.resolve(process.cwd(), 'runs');
const runs = new Map();

export function createRun(workflow, input) {
  const id = crypto.randomBytes(5).toString('hex');
  const run = { id, workflow, input, status: 'running', startedAt: new Date().toISOString(), endedAt: null, events: [], result: null, error: null, listeners: new Set() };
  runs.set(id, run);
  return run;
}

export function emit(run, type, data = {}) {
  const ev = { t: Date.now(), type, ...data };
  run.events.push(ev);
  for (const l of run.listeners) { try { l(ev); } catch { run.listeners.delete(l); } }
}

export function finish(run, { result, error }) {
  run.status = error ? 'failed' : 'done';
  run.result = result || null; run.error = error ? String(error.message || error) : null; run.endedAt = new Date().toISOString();
  emit(run, 'end', { status: run.status, error: run.error });
  try {
    fs.mkdirSync(dir(), { recursive: true });
    const { listeners, ...plain } = run;
    fs.writeFileSync(path.join(dir(), `run_${run.id}.json`), JSON.stringify(plain, null, 2));
  } catch { /* persistence must not break a demo */ }
}

export const getRun = (id) => runs.get(id) || loadFromDisk(id);
export const listRuns = () => [...runs.values()].map(({ listeners, events, result, ...r }) => ({ ...r, rows: result?.rows?.length ?? null })).reverse();

function loadFromDisk(id) {
  if (!/^[a-f0-9]{10}$/.test(id)) return undefined;
  try { const run = JSON.parse(fs.readFileSync(path.join(dir(), `run_${id}.json`), 'utf8')); run.listeners = new Set(); runs.set(id, run); return run; } catch { return undefined; }
}
