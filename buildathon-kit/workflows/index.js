// Auto-discovers workflows: any workflows/*.js (not starting with "_") whose default export has { id, run }.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function loadWorkflows() {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const out = {};
  for (const f of fs.readdirSync(dir).sort()) {
    if (!f.endsWith('.js') || f.startsWith('_') || f === 'index.js') continue;
    const def = (await import(pathToFileURL(path.join(dir, f)).href)).default;
    if (def?.id && typeof def.run === 'function') out[def.id] = def;
  }
  return out;
}
