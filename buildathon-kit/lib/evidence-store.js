// Persistent evidence ledger per account. A verified fact is never dropped because a later search did not rediscover it:
// it is carried forward with its source, quote, dates and retrieval timestamps, and marked NOT RE-FOUND until a run confirms it again.
// Pure functions, no network. The orchestrator re-derives class, age and strength from the stored fields on every run.
const norm = (x) => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim();
export const evKey = (s) => String(s.url || '').toLowerCase().replace(/[#?].*$/, '').replace(/\/$/, '') || norm(s.title).slice(0, 80);
const KEEP = ['title', 'fact', 'quote', 'url', 'sources', 'date', 'eventDate', 'dateStatus', 'klass', 'kind', 'srcType', 'srcRel', 'topic', 'vendor', 'covers', 'cat', 'inferred', 'implication', 'action'];
export const toItem = (s) => { const o = {}; for (const k of KEEP) if (s[k] !== undefined) o[k] = s[k]; o.trigId = s.trig ? s.trig.id : s.trigId || ''; o.match = s.match; o.quoteTruncated = /(\.\.\.|…)\s*$/.test(s.quote || ''); return o; };
export const REVALIDATE_DAYS = 90;
// stored: previous items. current: this run's signals. Returns the new ledger, which items are carried, and what changed.
export function mergeEvidence(stored, current, now) {
  const at = new Date(now).toISOString(), byKey = new Map((stored || []).map((i) => [i.key, i])), titles = new Map((stored || []).map((i) => [norm(i.title), i.key]));
  const out = [], seen = new Set(), changes = [];
  for (const s of current) {
    const key = byKey.has(evKey(s)) ? evKey(s) : titles.get(norm(s.title)) || evKey(s), old = byKey.get(key), h = [...((old && old.history) || [])];
    let conflict = old && old.conflict;
    if (!old) h.push({ at, event: 'first verified in a live run (quote checked in retrieved text)' });
    else {
      if (old.source !== 'run') h.push({ at, event: 'revalidated: found again in a live run and the quote was checked in retrieved text' });
      if (old.date && s.date && old.date !== s.date) { conflict = `date differs between runs: ${old.date} earlier, ${s.date} now`; changes.push(`Date for "${s.title}" changed from ${old.date} to ${s.date}.`); h.push({ at, event: conflict }); }
    }
    out.push({ ...(old || {}), ...toItem(s), key, firstSeen: old ? old.firstSeen : at, lastSeen: at, lastVerified: at, retrievedAt: at, runsSeen: (old ? old.runsSeen || 1 : 0) + 1, source: 'run', conflict, history: h });
    seen.add(key);
  }
  const carried = (stored || []).filter((i) => !seen.has(i.key));
  for (const i of carried) { const h = i.history || []; if (!h.length || h[h.length - 1].at.slice(0, 10) !== at.slice(0, 10) || !/not found/.test(h[h.length - 1].event)) h.push({ at, event: 'not found in this run; kept' }); out.push({ ...i, history: h }); }
  return { items: out, carried, changes };
}
// Evidence state. A historical or truncated quote is never promoted: only a live run that found the source again and checked the quote makes it FULLY VERIFIED.
export function evidenceState(i, refound) {
  if (!i.quote || i.klass === 'UNVERIFIED SIGNAL') return 'UNVERIFIED';
  if (i.conflict) return 'CONTRADICTED';
  if (refound && i.source === 'run' && !i.quoteTruncated) return 'FULLY VERIFIED';
  if (!refound && i.source === 'run' && !i.quoteTruncated) return 'NOT REFOUND';
  return 'HISTORICAL';
}
export const daysSince = (iso, now) => (iso ? Math.floor((now - Date.parse(iso)) / 86400000) : null);
// Where the memory disagrees with itself across runs: show it, never smooth it over.
export function contradictions(runs, roles) {
  const out = [], rs = runs.filter((r) => r.people);
  for (const r of roles) {
    const names = [...new Set(rs.map((x) => x.people[r.id] && x.people[r.id].name).filter(Boolean))];
    if (names.length > 1) out.push(`${r.label}: different runs verified different people (${names.join(' vs ')}). Both were source-verified at the time; confirm who holds the role today.`);
  }
  const icps = [...new Set(rs.map((x) => x.icp).filter(Boolean))];
  if (icps.length > 1) out.push(`ICP classification differed between runs (${icps.join(' vs ')}): the research found different evidence each time.`);
  const ai = [...new Set(rs.map((x) => x.assess && x.assess.ai).filter(Boolean))];
  if (ai.length > 1) out.push(`Existing-AI assessment differed between runs (${ai.join(' vs ')}). The ledger keeps the earlier verified evidence, so the latest assessment uses all of it.`);
  return out;
}
