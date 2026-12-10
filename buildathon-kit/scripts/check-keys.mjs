// Run: node --env-file=.env scripts/check-keys.mjs
// Makes ONE tiny real call per service. Never prints a key. PASS / FAIL / SKIP (key not set).
const checks = [];
const add = (name, env, fn) => checks.push({ name, env, fn });

add('Gemini', 'GEMINI_API_KEY', async () => {
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with the single word: ok' }] }] }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${d.error?.message || ''}`.slice(0, 160));
  return `model ${model} replied`;
});
add('Anthropic', 'ANTHROPIC_API_KEY', async () => {
  const model = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 8, messages: [{ role: 'user', content: 'Say ok' }] }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${d.error?.message || ''}`.slice(0, 160));
  return `model ${model} replied`;
});
add('Exa', 'EXA_API_KEY', async () => {
  const r = await fetch('https://api.exa.ai/search', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': process.env.EXA_API_KEY },
    body: JSON.stringify({ query: 'AI SDR LinkedIn outreach', numResults: 1 }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${JSON.stringify(d).slice(0, 140)}`);
  return `${d.results?.length ?? 0} result(s)`;
});
add('YouTube Data API', 'YOUTUBE_API_KEY', async () => {
  const u = new URL('https://www.googleapis.com/youtube/v3/videos');
  u.searchParams.set('part', 'snippet'); u.searchParams.set('id', 'dQw4w9WgXcQ'); u.searchParams.set('key', process.env.YOUTUBE_API_KEY);
  const r = await fetch(u); const d = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${d.error?.message || ''}`.slice(0, 160));
  return 'videos.list ok';
});
add('Apify', 'APIFY_TOKEN', async () => {
  const r = await fetch('https://api.apify.com/v2/users/me', { headers: { authorization: `Bearer ${process.env.APIFY_TOKEN}` } });
  if (!r.ok) throw new Error(String(r.status));
  return 'token ok';
});
add('Hunter', 'HUNTER_API_KEY', async () => {
  const r = await fetch('https://api.hunter.io/v2/account?api_key=' + encodeURIComponent(process.env.HUNTER_API_KEY));
  if (!r.ok) throw new Error(String(r.status));
  return 'account ok';
});
add('ElevenLabs', 'ELEVENLABS_API_KEY', async () => {
  const r = await fetch('https://api.elevenlabs.io/v1/user', { headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY } });
  if (!r.ok) throw new Error(String(r.status));
  return 'user ok';
});
add('Vapi', 'VAPI_API_KEY', async () => {
  const r = await fetch('https://api.vapi.ai/assistant?limit=1', { headers: { authorization: `Bearer ${process.env.VAPI_API_KEY}` } });
  if (!r.ok) throw new Error(String(r.status));
  return 'assistants list ok';
});

let fail = 0;
for (const c of checks) {
  if (!process.env[c.env]) { console.log(`SKIP  ${c.name.padEnd(18)} (${c.env} not set)`); continue; }
  try { console.log(`PASS  ${c.name.padEnd(18)} ${await c.fn()}`); }
  catch (e) { fail++; console.log(`FAIL  ${c.name.padEnd(18)} ${e.message}`); }
}
console.log(fail ? `\n${fail} check(s) failed.` : '\nAll configured services respond.');
process.exit(fail ? 1 : 0);
