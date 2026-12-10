// Exa search/contents with disk cache. EXA_API_KEY required unless OFFLINE=1 with a warm cache.
import { cached } from './cache.js';

async function post(path, body) {
  const r = await fetch('https://api.exa.ai' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.EXA_API_KEY || '' },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(`exa ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

// -> [{title,url,publishedDate,author,text}]
export function exaSearch(query, { numResults = 10, text = true, includeDomains, startPublishedDate, category } = {}) {
  const body = {
    query,
    numResults,
    type: 'auto',
    ...(includeDomains ? { includeDomains } : {}),
    ...(startPublishedDate ? { startPublishedDate } : {}),
    ...(category ? { category } : {}),
    ...(text ? { contents: { text: { maxCharacters: 4000 } } } : {}),
  };
  return cached('exa-search', body, async () => (await post('/search', body)).results || []);
}

export function exaContents(urls) {
  const body = { urls, text: { maxCharacters: 8000 } };
  return cached('exa-contents', body, async () => (await post('/contents', body)).results || []);
}
