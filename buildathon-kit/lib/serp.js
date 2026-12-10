// SerpAPI Google search, used for LinkedIn posts and jobs that Exa does not index well. Disk-cached. SERPAPI_KEY required.
import { cached } from './cache.js';
// Google shows "4 months ago"; turn it into a date (approximate for months and years, which is fine: a LinkedIn post is anecdotal, reliability 1).
export function relDate(t, now = Date.now()) { const m = /^(\d+)\s*(hour|day|week|month|year)s?\s+ago/i.exec(t || ''); if (!m) return t || ''; const d = { hour: 0, day: 1, week: 7, month: 30.4, year: 365 }[m[2].toLowerCase()]; return new Date(now - m[1] * d * 86400000).toISOString().slice(0, 10); }
// -> [{title,url,date,text}] (text is the Google snippet, so quotes can only be verified against the snippet)
export function serpSearch(query, { n = 8 } = {}) {
  const key = process.env.SERPAPI_KEY; if (!key) throw new Error('SERPAPI_KEY not set');
  const body = { engine: 'google', q: query, num: n, gl: 'in', hl: 'en' };
  return cached('serp-search', body, async () => {
    const r = await fetch('https://serpapi.com/search.json?' + new URLSearchParams({ ...body, api_key: key })), d = await r.json();
    if (!r.ok || d.error) throw new Error('serpapi ' + r.status + ': ' + String(d.error || '').slice(0, 200));
    return (d.organic_results || []).map((x) => ({ title: x.title || '', url: x.link, date: relDate(x.date), text: [x.snippet, ...(x.rich_snippet ? [JSON.stringify(x.rich_snippet).slice(0, 300)] : [])].filter(Boolean).join(' ') }));
  });
}
