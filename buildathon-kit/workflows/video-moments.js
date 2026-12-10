// Public video (Gemini reads the YouTube URL) or pasted transcript -> best standalone moments with hooks.
// No download, no re-publishing: previews use the official YouTube embed with start/end.
import { provider } from '../lib/llm.js';
import { embedUrl } from '../lib/youtube.js';

const MOMENTS_SCHEMA = { type: 'object', required: ['moments'], properties: { moments: { type: 'array', minItems: 1, maxItems: 8, items: { type: 'object', required: ['start', 'end', 'hook', 'title', 'score', 'reason'], properties: { start: { type: 'number', minimum: 0 }, end: { type: 'number', minimum: 1 }, hook: { type: 'string' }, title: { type: 'string' }, caption_lines: { type: 'array', items: { type: 'string' } }, platform: { type: 'string' }, score: { type: 'number', minimum: 0, maximum: 5 }, reason: { type: 'string' }, risk: { type: 'string' } } } } } };

export function videoIdOf(url = '') {
  const m = /(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/.exec(url);
  return m ? m[1] : null;
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default {
  id: 'video-moments',
  title: 'Clip Moments',
  description: 'Find the 5 best standalone 20-75s moments in a long video, with hooks, captions and an official-embed preview at the exact timestamps.',
  inputs: [
    { key: 'videoUrl', label: 'Public YouTube URL', type: 'text', placeholder: 'https://www.youtube.com/watch?v=...' },
    { key: 'transcript', label: 'OR paste a transcript (lines like "[12:34] text")', type: 'textarea' },
    { key: 'audience', label: 'Audience / platform', type: 'text', default: 'LinkedIn + Instagram Reels' },
    { key: 'count', label: 'Moments', type: 'number', default: 5 },
  ],
  async run(input, ctx) {
    if (!input.videoUrl && !input.transcript) throw new Error('Provide a YouTube URL or a transcript');
    const id = videoIdOf(input.videoUrl);
    if (!input.transcript && provider() !== 'gemini' && provider() !== 'mock') throw new Error('URL analysis needs GEMINI_API_KEY (or paste a transcript instead)');
    const rubric = 'Pick standalone moments of 20-75 seconds. Criteria: hook in the first 3 seconds, self-contained (no earlier context needed), surprising or emotional payoff, clean sentence-boundary cut points, platform fit, low risk. Times in SECONDS from video start.';
    const out = await ctx.step('select moments', () => ctx.llmJson({
      system: `You are a short-form video editor. ${rubric}`,
      prompt: `Audience/platform: ${input.audience}. Return the best ${input.count} moments as {"moments":[{"start","end","hook","title","caption_lines":[...],"platform","score":0-5,"reason","risk"}]}.${input.transcript ? `\n\nTRANSCRIPT:\n${input.transcript}` : ''}`,
      schema: MOMENTS_SCHEMA, media: input.transcript ? undefined : input.videoUrl, label: 'moments',
    }));
    const ok = []; let rejected = 0;
    for (const m of out.moments) { const len = m.end - m.start; if (m.start >= 0 && len >= 15 && len <= 90) ok.push(m); else rejected++; }
    ok.sort((a, b) => b.score - a.score);
    const rows = ok.slice(0, input.count).map((m, i) => ({
      rank: i + 1, name: m.title, score: m.score, window: `${mmss(m.start)}-${mmss(m.end)} (${Math.round(m.end - m.start)}s)`, why_now: m.hook,
      draft: (m.caption_lines || []).join('\n'), embed: id ? embedUrl(id, m.start, m.end) : '',
      evidence: [{ claim: m.reason, quote: m.risk ? `Risk: ${m.risk}` : undefined, url: id ? embedUrl(id, m.start, m.end) : undefined, tag: 'ASSUMPTION' }],
    }));
    return {
      columns: ['rank', 'name', 'score', 'window', 'why_now'], rows,
      proof: { stats: [{ label: 'moments proposed', value: String(out.moments.length) }, { label: 'rejected (length rules)', value: String(rejected) }], limitation: 'Moment quality is a model judgement; validate against creators\' real top-performing clips before claiming accuracy.' },
    };
  },
};
