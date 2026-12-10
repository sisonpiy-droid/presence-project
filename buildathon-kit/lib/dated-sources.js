// Dated-source discovery for the ABM "why now" engine. Pure helpers (testable) + one discover() that runs an ICP-specific research plan.
// Rules: a publication date comes ONLY from publisher metadata, the page text or the URL, never from the LLM. Annual reports are context, not triggers.
const DAY = 86400000;
const MON = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const norm = (s) => String(s || '').toLowerCase().replace(/[‘’“”"'`]/g, '').replace(/\s+/g, ' ').trim();
export const DATE_OK = /^(confirmed in source text|publisher metadata|stated in page text|date in URL)/;

// Source type and reliability from the URL and title. contextOnly sources can never support a buying hypothesis.
export function sourceType(url, title = '', tokens = []) {
  const u = String(url || '').toLowerCase(), t = String(title).toLowerCase();
  if (/annual[-_ ]?report|integrated[-_ ]?report|sustainability[-_ ]?report|investor[-_ ]?presentation|factsheet|fact[-_ ]sheet|\/ar[-_]?(fy)?\d{2}|finance-digital-annual/.test(u + ' ' + t)) return { type: 'annual report / investor deck (context only)', reliability: 3, contextOnly: true };
  let host = ''; try { host = new URL(u).hostname; } catch { /* ignore */ }
  const sld = (host.replace(/\.(co|com|org|gov|net)\.[a-z]{2}$/, '').split('.').slice(-2)[0]) || ''; // registrable label: bajaj-finserv.pissedconsumer.com -> pissedconsumer
  if (/linkedin\.com\/(posts|feed|pulse)/.test(u)) return { type: 'social post by an individual (anecdotal)', reliability: 1, contextOnly: false };
  if (/pissedconsumer|trustpilot|mouthshut|consumercomplaints|complaintsboard|glassdoor|ambitionbox|reddit|quora|justdial|sitejabber/.test(host)) return { type: 'review or forum aggregator (anecdotal)', reliability: 1, contextOnly: false };
  if (tokens.some((k) => sld.includes(k)) && !/annual[-_ ]?report|\/(newsroom|press|media|news-room|press-release)/.test(u)) return { type: /career|job|peoplestrong|naukri/.test(u) ? 'job posting (company careers site)' : 'company website', reliability: 3, contextOnly: false };
  if (/nsearchives|nseindia|bseindia|sebi\.gov|rbi\.org|sec\.gov/.test(u)) return { type: /transcript|concall|earnings/.test(u + t) ? 'earnings call transcript (exchange filing)' : 'exchange announcement / filing', reliability: 3, contextOnly: false };
  if (/\/(newsroom|press|media|news-room|press-release)/.test(u) || /press release|newsroom/.test(t)) return { type: 'official newsroom / press release', reliability: 3, contextOnly: false };
  if (/naukri|linkedin\.com\/jobs|careers|\/jobs?\/|indeed|foundit/.test(u)) return { type: 'job posting', reliability: 2, contextOnly: false };
  if (/economictimes|livemint|business-standard|reuters|moneycontrol|financialexpress|thehindu|bloomberg|cnbc|ndtv|businesstoday|cioandleader|medianama|inc42|yourstory|entrackr|expresscomputer|bfsi|deccanchronicle|businessline|timesofindia|hindustantimes|theprint|indianexpress|financialexpress|businessinsider|techcrunch|forbes|fortune|ft\.com|wsj|zeebiz|ndtvprofit|cnbctv18|medianama|exchange4media|afaqs|insurancepost|insurancetimes|bankingfrontiers|thefintechtimes/.test(u)) return { type: 'business / financial news or interview', reliability: 2, contextOnly: false };
  return { type: 'other web page', reliability: 1, contextOnly: false };
}

const D = '(\\d{1,2})(?:st|nd|rd|th)?[ ,.-]+([a-z]{3,9})\\.?,? (20\\d\\d)', M = '([a-z]{3,9})\\.? (\\d{1,2})(?:st|nd|rd|th)?,? (20\\d\\d)';
function monIdx(s) { const m = String(s).toLowerCase(); return MON.findIndex((x) => x === m || x.slice(0, 3) === m.slice(0, 3) && m.length <= 4); }
const iso = (y, m, d) => { const t = Date.UTC(+y, m, +d); return Number.isNaN(t) || m < 0 ? null : new Date(t).toISOString().slice(0, 10); };
// Publication date: publisher metadata first, then an explicit "published/posted/updated" line, then a date in the URL. Never invented.
export function extractPubDate({ date, text = '', url = '' } = {}, now = Date.now()) {
  const ok = (s) => s && Date.parse(s) <= now + DAY;
  if (date && !Number.isNaN(Date.parse(date)) && ok(date)) return { date: new Date(Date.parse(date)).toISOString().slice(0, 10), status: 'publisher metadata' };
  const head = String(text).slice(0, 1500);
  const lead = new RegExp('(?:published|posted|updated|dated|date)\\s*(?:on|:)?\\s*(?:' + D + '|' + M + '|(20\\d\\d)-(\\d\\d)-(\\d\\d))', 'i').exec(head);
  if (lead) {
    let d = null;
    if (lead[1]) d = iso(lead[3], monIdx(lead[2]), lead[1]); else if (lead[4]) d = iso(lead[6], monIdx(lead[4]), lead[5]); else if (lead[7]) d = lead[7] + '-' + lead[8] + '-' + lead[9];
    if (d && ok(d)) return { date: d, status: 'stated in page text' };
  }
  const u = /\/(20\d\d)[/-](\d\d)[/-](\d\d)(?:\/|-|$|\.)/.exec(String(url)) || /[-_/](20\d\d)(\d\d)(\d\d)(?:[-_/.]|$)/.exec(String(url));
  if (u && +u[2] >= 1 && +u[2] <= 12 && ok(`${u[1]}-${u[2]}-${u[3]}`)) return { date: `${u[1]}-${u[2]}-${u[3]}`, status: 'date in URL' };
  const period = /\bfy ?'?(20)?2\d\b|20\d\d-\d\d\b/i.test(url + ' ' + String(text).slice(0, 300));
  return { date: null, status: period ? 'financial-year period only' : 'no date found', period };
}
// An event date is kept only if the passage itself states it (full date, or month and year).
export function supportedEventDate(eventDate, passage) {
  const t = Date.parse(eventDate); if (!eventDate || Number.isNaN(t)) return null;
  const d = new Date(t), y = d.getUTCFullYear(), m = MON[d.getUTCMonth()], dd = d.getUTCDate(), p = norm(passage);
  const full = [d.toISOString().slice(0, 10), `${m} ${dd}, ${y}`, `${m} ${dd} ${y}`, `${dd} ${m} ${y}`, `${m.slice(0, 3)} ${dd}, ${y}`, `${dd} ${m.slice(0, 3)} ${y}`];
  if (full.some((f) => p.includes(f))) return eventDate;
  if (p.includes(`${m} ${y}`) || p.includes(`${m.slice(0, 3)} ${y}`)) return eventDate;
  return null;
}
// Passages around mentions of the company, so the LLM reads evidence and not whole pages.
export function windowAround(text, tokens, width = 650, max = 2) {
  const t = String(text || ''), low = t.toLowerCase(), out = []; let from = 0;
  while (out.length < max) {
    const hits = tokens.map((k) => low.indexOf(k, from)).filter((i) => i >= 0); if (!hits.length) break;
    const i = Math.min(...hits), a = Math.max(0, i - width / 2), b = Math.min(t.length, i + width / 2); out.push(t.slice(a, b)); from = b;
  }
  return out.join(' ... ');
}
export const namesCompany = (s, tokens) => { const n = norm(s); return tokens.some((k) => n.includes(k)); };

// ICP-specific research plan: event categories tied to RevRag's documented capabilities. since = ISO date (dated sources only) unless noted.
const FOCUS = {
  lender: { topic: 'loan application, KYC, onboarding, disbursal', cx: 'borrower engagement, collections, customer service', hire: 'digital onboarding, customer engagement, collections automation, conversational AI' },
  wealth: { topic: 'account opening, onboarding, activation, investment journey', cx: 'client engagement, support, activation', hire: 'onboarding, client activation, customer support automation, conversational AI' },
  insurer: { topic: 'policy purchase, onboarding, renewals, claims', cx: 'renewals, claims servicing, customer service', hire: 'digital sales, renewals, claims servicing automation, conversational AI' },
};
export function researchPlan(icpId, company, site = '', altFit = false) {
  const f = FOCUS[icpId] || FOCUS.lender;
  return [
    { cat: 'product launch', q: `${company} launches new app OR digital journey OR product ${f.topic}`, since: true, news: true },
    { cat: 'newsroom', q: `${company} press release newsroom customers app digital`, since: true, ...(site ? { domains: [site] } : {}) },
    { cat: 'exchange announcement', q: `${company} stock exchange announcement analyst call transcript digital customers app`, since: false, domains: ['nsearchives.nseindia.com', 'nseindia.com', 'bseindia.com'] },
    { cat: 'leadership interview / earnings commentary', q: `${company} interview OR earnings call digital customers ${f.topic} drop-off conversion`, since: true },
    { cat: 'investment / technology deployment', q: `${company} invests technology AI platform partnership deployment ${f.cx}`, since: true, news: true },
    { cat: 'hiring', q: `${company} hiring ${f.hire}`, since: true },
    { cat: 'stated problem / friction', q: `${company} app complaints OR friction OR drop-off ${f.topic}`, since: true },
    { cat: 'servicing volume / customer experience', q: `${company} customer service volume calls languages complaints queries ${f.cx}`, since: true },
    ...(altFit ? [{ cat: 'partner / ecosystem relevance', q: `${company} partners with fintech OR bank OR lender conversational AI platform customers`, since: true, news: true }] : []),
    ...(process.env.SERPAPI_KEY ? [
      { cat: 'LinkedIn posts (SerpAPI)', q: `site:linkedin.com/posts "${company}" (onboarding OR KYC OR "customer service" OR app OR "AI" OR collections)`, serp: true },
      { cat: 'LinkedIn jobs (SerpAPI)', q: `site:linkedin.com/jobs "${company}" (conversational OR "customer experience" OR "digital product" OR "AI" OR telecaller)`, serp: true },
    ] : []),
    { cat: 'regulatory / workflow change', q: `${company} RBI OR IRDAI OR SEBI regulation digital compliance customers`, since: true, news: true },
  ];
}

// Run the plan. Returns candidates (dated where possible, company-attributed, annual reports separated) and a coverage log.
export async function discover(ctx, { company, tokens, icpId, site = '', now = Date.now(), months = 18, altFit = false, planLimit = 0 }) {
  const sinceIso = new Date(now - months * 30.4 * DAY).toISOString().slice(0, 10), plan = researchPlan(icpId, company, site, altFit).slice(0, planLimit || 99);
  const seen = new Map(), coverage = [];
  const run = (p) => p.serp ? ctx.tool('linkedin_search', { query: p.q, n: 8 }) : ctx.tool('web_search', { query: p.q, n: 6, ...(p.since ? { since: sinceIso } : {}), ...(p.news ? { category: 'news' } : {}), ...(p.domains ? { domains: p.domains } : {}) });
  let next = 0; // at most 3 searches in flight, one retry after a pause: the search API rate-limits bursts
  await Promise.all([0, 1, 2].map(async () => { while (next < plan.length) { const p = plan[next++];
    let res = [], err = '';
    try { res = await run(p); } catch (e1) { await new Promise((r) => setTimeout(r, 1500)); try { res = await run(p); } catch (e2) { err = String(e2.message || e2).slice(0, 80); } }
    if (!Array.isArray(res)) res = [];
    const row = { cat: p.cat, query: p.q, error: err, returned: res.length, kept: 0, undated: 0, contextOnly: 0, otherCompany: 0 };
    for (const r of res) {
      const text = r.text || '';
      if (!namesCompany(r.title + ' ' + r.url + ' ' + text, tokens)) { row.otherCompany++; continue; }
      const st = sourceType(r.url, r.title, tokens), pd = extractPubDate({ date: r.date || r.publishedDate, text, url: r.url }, now);
      if (st.contextOnly) row.contextOnly++; else if (!pd.date) row.undated++;
      if (seen.has(r.url)) continue;
      seen.set(r.url, { url: r.url, title: r.title || '', text, cat: p.cat, src: st, pub: pd }); row.kept++;
    }
    coverage.push(row);
  } }));
  const all = [...seen.values()];
  return { candidates: all.filter((c) => !c.src.contextOnly && c.pub.date && Date.parse(c.pub.date) >= now - months * 30.4 * DAY), undated: all.filter((c) => !c.src.contextOnly && !c.pub.date), context: all.filter((c) => c.src.contextOnly), coverage: plan.map((p) => coverage.find((c) => c.query === p.q)).filter(Boolean) };
}
