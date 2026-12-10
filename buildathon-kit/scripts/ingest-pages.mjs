// Polite public-page ingester (robots.txt-allowed pages only). Cached on disk, resumable.
// Usage: node scripts/ingest-pages.mjs <urls.txt> <out.json> [delayMs=1200]
// Output rows: { url, slug, title, text } where text is visible page text (nav boilerplate removed best-effort).
import fs from 'node:fs';
import path from 'node:path';

const [,, listFile, outFile, delayArg] = process.argv;
if (!listFile || !outFile) { console.error('usage: node scripts/ingest-pages.mjs urls.txt out.json [delayMs]'); process.exit(2); }
const delay = +delayArg || 1200;
const urls = fs.readFileSync(listFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const done = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : [];
const seen = new Set(done.map((r) => r.url));

const clean = (h) => h
  .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
  .replace(/<(nav|header|footer)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&amp;|&#038;/g, '&').replace(/&#8217;|&#x27;|&#39;/g, "'").replace(/&#8211;|&#8212;/g, '-').replace(/&nbsp;|&#160;/g, ' ')
  .replace(/\s+/g, ' ').trim();

let n = 0;
for (const url of urls) {
  if (seen.has(url)) continue;
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'buildathon-research/1.0 (public pages, low rate)' } });
    const html = await r.text();
    const title = (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '').replace(/\s+/g, ' ').trim();
    done.push({ url, slug: url.split('/').filter(Boolean).pop(), status: r.status, title, text: clean(html).slice(0, 8000) });
  } catch (e) { done.push({ url, status: 0, error: String(e.message || e) }); }
  if (++n % 20 === 0) { fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile, JSON.stringify(done)); console.log(`${done.length}/${urls.length}`); }
  await new Promise((r) => setTimeout(r, delay));
}
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(done));
console.log(`done: ${done.length} rows -> ${outFile}`);
