// Viral trend tracker: zero-dependency Node server. `node trends/server.mjs` -> http://localhost:3030
// Pulls only public endpoints, never invents a number: a metric a source doesn't expose is null and shown as "—".
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

try { process.loadEnvFile(); } catch {} // optional .env: GEMINI_API_KEY, GEMINI_MODEL, YOUTUBE_API_KEY, TREND_GEO
const UA = 'web:trend-tracker:v0.1 (personal dashboard)';
const GEO = process.env.TREND_GEO || 'US';
const CATS = ['AI', 'Tech', 'Business', 'Startups', 'Entertainment', 'Fashion', 'Memes', 'Internet Culture'];
const get = async (url, type = 'json') => {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return type === 'json' ? r.json() : r.text();
};
const hrs = (iso) => Math.max((Date.now() - new Date(iso)) / 36e5, 1); // age floored at 1h so brand-new posts don't divide by ~0
const num = (v) => (v == null || v === '' || isNaN(+v) ? null : +v);

// ---- sources: each returns items {platform,title,url,created,views,likes,shares,comments,searches,growth,growthLB,vel,eng,...}
const SOURCES = {
  hackernews: { name: 'Hacker News', run: async () => {
    const since = Math.floor(Date.now() / 1000) - 86400;
    const d = await get(`https://hn.algolia.com/api/v1/search?tags=story&numericFilters=created_at_i>${since},points>15&hitsPerPage=60`);
    return d.hits.map((h) => ({ platform: 'Hacker News', title: h.title, url: `https://news.ycombinator.com/item?id=${h.objectID}`, ref: h.url,
      author: h.author, created: h.created_at, likes: h.points, comments: h.num_comments,
      eng: h.points + 2 * h.num_comments, vel: (h.points + 2 * h.num_comments) / hrs(h.created_at) }));
  } },
  lemmy: { name: 'Lemmy', note: 'Reddit-style forum network, used as the open stand-in for Reddit', run: async () => {
    const d = await get('https://lemmy.world/api/v3/post/list?sort=Hot&type_=All&limit=50');
    return d.posts.map(({ post: p, counts: c, creator, community }) => ({ platform: 'Lemmy', title: p.name, url: p.ap_id, ref: p.url,
      author: creator?.name, created: p.published, likes: c.upvotes, comments: c.comments, community: community?.name,
      eng: c.upvotes + 2 * c.comments, vel: (c.upvotes + 2 * c.comments) / hrs(p.published) }));
  } },
  reddit: { name: 'Reddit', run: async () => {
    const { REDDIT_CLIENT_ID: id, REDDIT_CLIENT_SECRET: secret } = process.env; // free "script/web app" at reddit.com/prefs/apps; app-only token, no user login
    let d;
    if (id && secret) {
      const tk = await (await fetch('https://www.reddit.com/api/v1/access_token', { method: 'POST', signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': UA, Authorization: 'Basic ' + Buffer.from(`${id}:${secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=client_credentials' })).json();
      if (!tk.access_token) throw new Error('Reddit rejected the client id/secret');
      const r = await fetch('https://oauth.reddit.com/r/all/rising?limit=50&raw_json=1', { headers: { 'User-Agent': UA, Authorization: 'Bearer ' + tk.access_token }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      d = await r.json();
    } else d = await get('https://www.reddit.com/r/all/rising.json?limit=50&raw_json=1');
    return d.data.children.map(({ data: p }) => { const created = new Date(p.created_utc * 1000).toISOString();
      return { platform: 'Reddit', title: p.title, url: 'https://reddit.com' + p.permalink, author: p.author, created, likes: p.score,
        comments: p.num_comments, community: p.subreddit, eng: p.score + 2 * p.num_comments, vel: (p.score + 2 * p.num_comments) / hrs(created) }; });
  } },
  youtube: { name: 'YouTube', run: async () => {
    const key = process.env.YOUTUBE_API_KEY;
    if (!key) throw Object.assign(new Error('Needs a free YOUTUBE_API_KEY (YouTube Data API v3); there is no keyless public feed.'), { needsKey: true });
    const d = await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=${GEO.split(',')[0].trim()}&maxResults=40&key=${key}`);
    return d.items.map((v) => { const s = v.statistics, e = num(s.viewCount) / 50 + num(s.likeCount) + 2 * num(s.commentCount);
      return { platform: 'YouTube', title: v.snippet.title, url: 'https://youtu.be/' + v.id, author: v.snippet.channelTitle, created: v.snippet.publishedAt,
        views: num(s.viewCount), likes: num(s.likeCount), comments: num(s.commentCount), eng: e, vel: e / hrs(v.snippet.publishedAt) }; });
  } },
  mastodon: { name: 'Mastodon', run: async () => {
    const [tags, links] = await Promise.all([get('https://mastodon.social/api/v1/trends/tags?limit=20'), get('https://mastodon.social/api/v1/trends/links?limit=20')]);
    const hoursToday = Math.max(new Date().getUTCHours() + new Date().getUTCMinutes() / 60, 1);
    const shape = (x, title, url, extra) => { // history[0]=today (partial), [1]=yesterday; growth uses only complete days
      const u = x.history.map((h) => +h.uses), a = x.history.map((h) => +h.accounts);
      const prior = (u[2] + u[3] + u[4]) / 3, first = x.history.filter((h) => +h.uses > 0).pop();
      const born = +x.history.at(-1).uses === 0 && first; // only claim a start date if the 7-day window began at zero
      return { platform: 'Mastodon', title, url, created: extra.created || (born ? new Date(first.day * 1000).toISOString() : null),
        shares: u.reduce((s, n) => s + n, 0), likes: null, accounts: a[0] + a[1], growth: u[1] / Math.max(prior, 1), growthLB: prior === 0,
        eng: u[0] + u[1], vel: u[0] / hoursToday, ...extra }; };
    return [...tags.map((t) => shape(t, '#' + t.name, t.url, { kind: 'hashtag' })),
      ...links.map((l) => shape(l, l.title, l.url, { kind: 'link', created: l.published_at, author: l.provider_name }))];
  } },
  bluesky: { name: 'Bluesky', note: 'topics only: Bluesky publishes no counts', run: async () => {
    const d = await get('https://api.bsky.app/xrpc/app.bsky.unspecced.getTrendingTopics?limit=25');
    return d.topics.map((t) => ({ platform: 'Bluesky', kind: 'topic', title: t.topic, url: 'https://bsky.app' + t.link, note: t.description }));
  } },
  google: { name: 'Google Trends', note: 'search interest, not a social network; included as a cross-check', run: async () => {
    const xs = await Promise.all(GEO.split(',').map((g) => get(`https://trends.google.com/trending/rss?geo=${g.trim()}`, 'text')));
    return xs.flatMap((x) => [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, b]) => {
      const f = (t) => (b.match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)) || [])[1];
      const tr = (f('ht:approx_traffic') || '').replace(/[+,]/g, ''), searches = parseFloat(tr) * (/K$/i.test(tr) ? 1e3 : /M$/i.test(tr) ? 1e6 : 1) || null;
      const created = new Date(f('pubDate')).toISOString();
      return { platform: 'Google Trends', kind: 'search', title: f('title'), url: f('ht:news_item_url') || `https://trends.google.com/trending?geo=${GEO}`,
        author: f('ht:news_item_source'), created, searches, eng: searches, vel: searches / hrs(created) };
    }));
  } },
  wikipedia: { name: 'Wikipedia', note: 'daily pageviews vs the day before, a strong "people are suddenly curious" signal', run: async () => {
    const day = (n) => { const d = new Date(Date.now() - n * 864e5); return d.toISOString().slice(0, 10).replaceAll('-', '/'); };
    const ok = (await Promise.allSettled([1, 2, 3].map((n) => get(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${day(n)}`)))).filter((r) => r.status === 'fulfilled').slice(0, 2);
    if (ok.length < 2) throw new Error('pageview data not yet published');
    const [now, prev] = ok.map((r) => r.value.items[0].articles), pv = new Map(prev.map((a) => [a.article, a.views])), floor = prev.at(-1).views;
    const junk = /^(Main_Page|Special:|Wikipedia:|Portal:|Help:|Category:|File:|Template:|Talk:|User:|-$)/;
    return now.filter((a) => !junk.test(a.article)).slice(0, 80).map((a) => { const before = pv.get(a.article);
      return { platform: 'Wikipedia', kind: 'article', title: a.article.replaceAll('_', ' '), url: 'https://en.wikipedia.org/wiki/' + a.article,
        views: a.views, note: 'pageviews, previous UTC day',
        growth: a.views / (before ?? floor), growthLB: before == null, eng: a.views, vel: a.views / 24 }; });
  } },
};
// Never reachable without paid/approved API access; scraping them breaks their terms, so we say so instead of faking it.
const BLOCKED = { x: 'X', instagram: 'Instagram', facebook: 'Facebook', pinterest: 'Pinterest', linkedin: 'LinkedIn' };

// ---- clustering: same topic across platforms -> one trend
const STOP = new Set('the and for with from that this what how new news says will have has are was about after over into more than just your you our its out but not can all why who get one now day first year today live watch video their they them his her been were when where which would could should being than then also very most some only back make made take over under between against during before'.split(' '));
export const tokens = (s) => new Set(s.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter((w) => w.length > 2 && !STOP.has(w)));
export const similar = (a, b) => {
  const shared = [...a].filter((t) => b.has(t));
  if (shared.length >= 2) return true;
  const small = a.size <= b.size ? a : b; // one-word topics (hashtags, names) merge only on a distinctive word
  return small.size === 1 && shared.length === 1 && shared[0].length >= 5;
}; // ponytail: greedy token overlap; swap for embeddings if false merges show up

const pctRank = (arr, v) => arr.filter((x) => x <= v).length / arr.length * 100;
const clamp = (n) => Math.max(0, Math.min(100, n));
const sum = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((s, n) => s + n, 0) : null; };

export function buildTrends(items) {
  const by = Object.groupBy(items.filter((i) => i.title), (i) => i.platform);
  for (const list of Object.values(by)) { // percentile within each source so HN points and Wikipedia views are comparable
    const v = list.map((i) => i.vel).filter((x) => x != null), e = list.map((i) => i.eng).filter((x) => x != null);
    for (const i of list) { i.velP = i.vel != null && v.length ? pctRank(v, i.vel) : null; i.engP = i.eng != null && e.length ? pctRank(e, i.eng) : null; }
  }
  const clusters = [];
  for (const it of [...items].filter((i) => i.title).sort((a, b) => (b.engP ?? -1) - (a.engP ?? -1))) {
    const tk = tokens(it.title), c = clusters.find((c) => c.items.every((x) => x.platform !== it.platform) && similar(tk, c.tk));
    c ? (c.items.push(it), tk.forEach((t) => c.tk.add(t))) : clusters.push({ items: [it], tk });
  }
  return clusters.map(({ items: its }) => {
    const platforms = [...new Set(its.map((i) => i.platform))], best = its.reduce((a, b) => ((b.engP ?? 0) > (a.engP ?? 0) ? b : a));
    const dated = its.filter((i) => i.created && i.platform !== 'Wikipedia').sort((a, b) => new Date(a.created) - new Date(b.created));
    const origin = dated[0] || its[0], real = its.filter((i) => i.eng != null);
    const g = Math.max(0, ...its.map((i) => i.growth || 0)), growthLB = its.some((i) => i.growth === g && i.growthLB);
    const velocity = Math.max(0, ...its.map((i) => i.velP ?? 0)), engagement = Math.max(0, ...its.map((i) => i.engP ?? 0));
    const parts = { virality: clamp(Math.sqrt(velocity * engagement)), velocity, engagement,
      growth: g ? clamp(Math.log2(Math.max(g, 1)) / 3 * 100) : null, cross: clamp((platforms.length - 1) / 3 * 100) };
    const W = { virality: .3, velocity: .25, engagement: .15, growth: .15, cross: .15 }, avail = Object.keys(W).filter((k) => parts[k] != null);
    const score = avail.reduce((s, k) => s + W[k] * parts[k], 0) / avail.reduce((s, k) => s + W[k], 0);
    // validity = how much to trust it: independent sources, real counts, a time series, a linkable origin
    const validity = Math.round(40 * Math.min(platforms.length, 3) / 3 + 30 * (real.length ? 1 : 0) + 20 * (its.some((i) => i.growth != null) ? 1 : 0) + 10 * (origin.url ? 1 : 0));
    const pick = (i) => ({ platform: i.platform, title: i.title, url: i.url, ref: i.ref, author: i.author, created: i.created, views: i.views ?? null, likes: i.likes ?? null,
      shares: i.shares ?? null, comments: i.comments ?? null, searches: i.searches ?? null, growth: i.growth ?? null, growthLB: !!i.growthLB, kind: i.kind, note: i.note });
    return { id: best.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60), title: its.length > 1 && best.kind === 'hashtag' ? its.find((i) => i.kind !== 'hashtag')?.title || best.title : best.title,
      platforms, score: Math.round(score), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v == null ? null : Math.round(v)])), growth: g || null, growthLB, validity,
      metrics: { views: sum(its.map((i) => i.views)), likes: sum(its.map((i) => i.likes)), shares: sum(its.map((i) => i.shares)), comments: sum(its.map((i) => i.comments)), searches: sum(its.map((i) => i.searches)) },
      origin: pick(origin), items: its.map(pick), ageHours: dated.length ? Math.round(hrs(dated[0].created)) : null };
  }).sort((a, b) => b.score - a.score);
}

// ---- categories + "why / how to capitalize": Gemini if keyed, otherwise rules built only from the measured signals
const KW = { AI: /\b(ai|gpt|llm|openai|anthropic|claude|gemini|chatbot|deepseek|nvidia|model|agent|copilot|machine learning|neural)\b/i,
  Startups: /\b(startup|founder|y combinator|seed round|series [a-c]|raises|funding|launch hn|show hn|vc|unicorn)\b/i,
  Tech: /\b(software|linux|github|open.?source|rust|python|api|chip|iphone|android|apple|google|microsoft|cyber|hack|browser|app|robot|space|quantum|data)\b/i,
  Business: /\b(stock|market|econom|inflation|bank|ipo|earnings|revenue|tariff|merger|acquisition|ceo|layoffs|crypto|bitcoin|fed|oil)\b/i,
  Fashion: /\b(fashion|outfit|runway|designer|sneaker|style|vogue|beauty|makeup|gucci|nike|streetwear)\b/i,
  Memes: /\b(meme|memes|viral|trend|challenge|tiktok|shitpost|funny|lol|roast)\b/i,
  Entertainment: /\b(movie|film|trailer|album|song|singer|netflix|season|episode|actor|actress|box office|concert|tour|game|gaming|oscars?|grammys?|nfl|nba|vs\.?)\b/i };
export const categorize = (t) => Object.keys(KW).find((c) => KW[c].test(t.title + ' ' + t.items.map((i) => i.title).join(' '))) || 'Internet Culture';
const PLAY = { AI: 'Publish a hands-on test or comparison within 24h; early explainers capture the search and share spike.',
  Tech: 'Write a short teardown or "what this means for builders" thread; link the original source.',
  Business: 'Post a one-paragraph take with the single number that matters, while the story is still fresh.',
  Startups: 'Map who is affected and pitch a lightweight tool, template or newsletter issue for them.',
  Entertainment: 'Make a quick reaction, ranked list or explainer; speed beats polish on this kind of trend.',
  Fashion: 'Curate a "get the look" post with affordable alternatives and link to them.',
  Memes: 'Ship your own variant fast (format + your niche); meme windows close in days.',
  'Internet Culture': 'Explain the context in one short post for people who just saw it: where it started, why it spread.' };
const rulesWhy = (t) => [`Seen on ${t.platforms.join(' + ')}${t.platforms.length > 1 ? ` (${t.platforms.length} independent sources)` : ''}.`,
  t.growth && t.growth >= 1.5 ? `Interest is ${t.growthLB ? 'at least ' : ''}${t.growth.toFixed(1)}x the prior baseline.` : '',
  t.parts.velocity >= 80 ? 'Engagement is accumulating faster than almost everything else in its source.' : ''].filter(Boolean).join(' ');

const ai = new Map(); // title -> {category, why, play}; Gemini is only called for titles it hasn't seen
let aiStatus = { mode: 'rules', note: 'No GEMINI_API_KEY set: categories use keyword rules; "why" is computed from measured signals.' };
async function enrich(trends) {
  const key = process.env.GEMINI_API_KEY, todo = trends.filter((t) => !ai.has(t.title));
  if (!key) return;
  if (todo.length) try {
    const facts = todo.map((t, i) => ({ i, title: t.title, platforms: t.platforms, growthVsBaseline: t.growth && +t.growth.toFixed(1),
      evidence: t.items.slice(0, 3).map((x) => `${x.platform}: ${x.title}${x.likes != null ? ` (${x.likes} likes)` : ''}${x.views != null ? ` (${x.views} views)` : ''}${x.comments != null ? ` (${x.comments} comments)` : ''}`) }));
    const prompt = `You label real trending items. For each, return JSON {i, category, why, play}. category is exactly one of ${CATS.join(', ')}. why: <=30 words on why it is spreading, using ONLY the evidence given (no invented stats or facts; if evidence is thin say so). play: <=30 words, one concrete way a creator/founder could capitalise this week.\n${JSON.stringify(facts)}`;
    const model = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { method: 'POST', signal: AbortSignal.timeout(30000),
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3 } }) });
    if (!r.ok) throw new Error(`Gemini HTTP ${r.status}`);
    const out = JSON.parse((await r.json()).candidates[0].content.parts[0].text);
    for (const o of out) if (todo[o.i] && CATS.includes(o.category)) ai.set(todo[o.i].title, { category: o.category, why: o.why, play: o.play });
    aiStatus = { mode: 'gemini', note: 'Categories, "why" and "how to capitalise" written by Gemini from the measured signals only.' };
  } catch (e) { aiStatus = { mode: 'rules', note: `Gemini failed (${e.message}); using rules.` }; }
}

// ---- snapshot, cached 5 min; concurrent callers share one refresh
let cache = null, inflight = null;
async function refresh() {
  const ids = Object.keys(SOURCES), res = await Promise.allSettled(ids.map((id) => SOURCES[id].run()));
  const items = [], sources = [];
  res.forEach((r, k) => { const id = ids[k], s = SOURCES[id];
    if (r.status === 'fulfilled') { items.push(...r.value); sources.push({ id, name: s.name, status: 'ok', count: r.value.length, note: s.note || '' }); }
    else sources.push({ id, name: s.name, status: r.reason.needsKey ? 'needs-key' : 'blocked', count: 0, note: r.reason.message + (id === 'reddit' ? '. Reddit blocks anonymous server requests; add REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET (free app at reddit.com/prefs/apps) to enable it. Lemmy is shown meanwhile.' : '') }); });
  for (const [id, name] of Object.entries(BLOCKED)) sources.push({ id, name, status: 'unavailable', count: 0, note: 'No public API without paid or approved access; scraping breaks its terms. Not tracked.' });
  const all = buildTrends(items).slice(0, 60);
  await enrich(all.slice(0, 30));
  for (const t of all) { const a = ai.get(t.title); t.category = a?.category || categorize(t); t.why = a?.why || rulesWhy(t); t.play = a?.play || PLAY[t.category]; t.aiWritten = !!a; }
  const top = all.slice(0, 40);
  // rising = early: young and accelerating, or multiplying vs its baseline, and not yet on 3+ platforms
  const rising = all.filter((t) => t.platforms.length < 3 && t.parts.engagement <= 95 && ((t.ageHours != null && t.ageHours <= 24 && t.parts.velocity >= 80) || (t.growth >= 3 && t.parts.velocity >= 60)))
    .sort((a, b) => Math.max(b.parts.velocity, b.parts.growth ?? 0) - Math.max(a.parts.velocity, a.parts.growth ?? 0)).slice(0, 10);
  return { generatedAt: new Date().toISOString(), sources, ai: aiStatus, categories: CATS, trends: top, rising };
}
export async function snapshot() {
  if (cache && Date.now() - cache.at < 3e5) return cache.data;
  inflight ??= refresh().then((data) => (cache = { at: Date.now(), data }).data).finally(() => (inflight = null));
  return cache?.data && Date.now() - cache.at < 6e5 ? cache.data : inflight; // serve slightly stale data rather than block on a slow source
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = fileURLToPath(new URL('./index.html', import.meta.url));
  createServer(async (q, s) => {
    try {
      if (q.url.startsWith('/api/trends')) { s.writeHead(200, { 'Content-Type': 'application/json' }); return s.end(JSON.stringify(await snapshot())); }
      s.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); s.end(await readFile(page));
    } catch (e) { s.writeHead(500); s.end(String(e.message)); }
  }).listen(process.env.PORT || 3030, () => console.log(`Trend tracker on http://localhost:${process.env.PORT || 3030}`));
}
