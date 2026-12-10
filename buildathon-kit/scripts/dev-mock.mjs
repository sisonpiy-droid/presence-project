// npm run dev:mock  -> full platform with a deterministic mock LLM and stub tools. No keys, no network. SYNTHETIC data.
import os from 'node:os';
import path from 'node:path';
process.env.KIT_SYNTHETIC = '1';
process.env.KIT_CACHE_DIR ||= path.join(os.tmpdir(), 'gtm-engine-mock-cache');
const { installMocks } = await import('../engine/mock.js');
const { startServer } = await import('../server/index.js');
installMocks();
const { port, host } = await startServer();
console.log(`MOCK mode (synthetic data) on http://${host}:${port}`);
