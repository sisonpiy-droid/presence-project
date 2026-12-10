// Disk cache for every external call. The demo must work with wifi down.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.env.KIT_CACHE_DIR || path.resolve(process.cwd(), '.cache');

export function keyOf(ns, input) {
  const h = crypto.createHash('sha256').update(ns + '\u0000' + JSON.stringify(input)).digest('hex');
  return h.slice(0, 40);
}

function fileFor(ns, key) {
  return path.join(ROOT, ns, key + '.json');
}

export function cacheGet(ns, input) {
  const f = fileFor(ns, keyOf(ns, input));
  if (!fs.existsSync(f)) return undefined;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')).value; } catch { return undefined; }
}

export function cacheSet(ns, input, value) {
  const f = fileFor(ns, keyOf(ns, input));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ ns, at: new Date().toISOString(), input, value }));
  return value;
}

export const isOffline = () => process.env.OFFLINE === '1';

// cached('exa', {query}, () => fetchSomething())
// OFFLINE=1 -> only reads the cache, throws on a miss so you notice immediately.
export async function cached(ns, input, fn) {
  const hit = cacheGet(ns, input);
  if (hit !== undefined) return hit;
  if (isOffline()) throw new Error(`OFFLINE=1 and no cache entry for ${ns}: ${JSON.stringify(input).slice(0, 120)}`);
  const value = await fn();
  return cacheSet(ns, input, value);
}
