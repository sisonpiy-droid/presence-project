// Tool registry used by agent loops and workflows. Override any tool in tests/demos with registerTool().
import { cached } from '../lib/cache.js';
import { exaSearch } from '../lib/exa.js';
import { serpSearch } from '../lib/serp.js';
import { channelByHandle, recentUploads } from '../lib/youtube.js';
import { safeFetch, htmlToText } from './guard.js';

const registry = new Map();

export function registerTool(name, def) {
  if (!def || typeof def.run !== 'function') throw new Error('tool needs run()');
  registry.set(name, { name, description: def.description || '', run: def.run });
}
export const getTool = (name) => registry.get(name);
export const listTools = () => [...registry.values()];

export async function fetchPageText(url) {
  return cached('page', { url }, async () => {
    const r = await safeFetch(url);
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(r.body)?.[1]?.replace(/\s+/g, ' ').trim() || '';
    return { url: r.url, status: r.status, title, text: htmlToText(r.body).slice(0, 12000) };
  });
}

registerTool('web_search', {
  description: 'Search the web (Exa). args: {query: string, n?: number<=10, since?: YYYY-MM-DD (only pages published after), category?: news, domains?: string[]}. Returns [{title,url,date,text}] with page text excerpts.',
  run: async ({ query, n = 6, since, category, domains }) => (await exaSearch(String(query), { numResults: Math.min(+n || 6, 10), ...(since ? { startPublishedDate: String(since) } : {}), ...(category ? { category: String(category) } : {}), ...(Array.isArray(domains) && domains.length ? { includeDomains: domains } : {}) })).map((r) => ({ title: r.title, url: r.url, date: r.publishedDate || null, text: (r.text || '').slice(0, 3000) })),
});
registerTool('linkedin_search', {
  description: 'Google results via SerpAPI, for LinkedIn posts and jobs. args: {query: string, n?: number<=10}. Returns [{title,url,date,text}] (snippets only).',
  run: async ({ query, n = 8 }) => serpSearch(String(query), { n: Math.min(+n || 8, 10) }),
});
registerTool('fetch_page', {
  description: 'Fetch ONE public web page as text. args: {url: string}. Private/internal addresses are blocked.',
  run: async ({ url }) => fetchPageText(String(url)),
});
registerTool('youtube_channel', {
  description: 'YouTube channel stats and recent uploads. args: {handle: string, n?: number<=30}.',
  run: async ({ handle, n = 20 }) => {
    const ch = await channelByHandle(String(handle));
    if (!ch) return { error: 'channel not found' };
    return { channel: ch, uploads: await recentUploads(ch.uploadsPlaylist, Math.min(+n || 20, 30)) };
  },
});
