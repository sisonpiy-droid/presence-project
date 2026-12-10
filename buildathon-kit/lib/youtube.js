// YouTube Data API v3 helpers (YOUTUBE_API_KEY). Cached. Used for creator/channel prospecting and backtests.
// NOTE: this reads public metadata only. It does not download video.
import { cached } from './cache.js';

async function yt(path, params) {
  const u = new URL('https://www.googleapis.com/youtube/v3/' + path);
  for (const [k, v] of Object.entries({ ...params, key: process.env.YOUTUBE_API_KEY })) u.searchParams.set(k, v);
  const r = await fetch(u);
  const data = await r.json();
  if (!r.ok) throw new Error(`youtube ${r.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data;
}

export function isoDurationToSec(d = '') {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d);
  if (!m) return 0;
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
}

export function channelByHandle(handle) {
  const forHandle = handle.startsWith('@') ? handle : '@' + handle;
  return cached('yt-channel', { forHandle }, async () => {
    const d = await yt('channels', { part: 'snippet,statistics,contentDetails', forHandle });
    const c = d.items?.[0];
    if (!c) return null;
    return {
      id: c.id, title: c.snippet.title, country: c.snippet.country || null,
      subs: +c.statistics.subscriberCount || 0, videos: +c.statistics.videoCount || 0, views: +c.statistics.viewCount || 0,
      uploadsPlaylist: c.contentDetails.relatedPlaylists.uploads,
    };
  });
}

export function recentUploads(uploadsPlaylist, n = 30) {
  return cached('yt-uploads', { uploadsPlaylist, n }, async () => {
    const p = await yt('playlistItems', { part: 'contentDetails,snippet', playlistId: uploadsPlaylist, maxResults: Math.min(n, 50) });
    const ids = p.items.map((i) => i.contentDetails.videoId);
    const v = await yt('videos', { part: 'contentDetails,statistics,snippet', id: ids.join(',') });
    return v.items.map((x) => ({
      id: x.id, title: x.snippet.title, publishedAt: x.snippet.publishedAt,
      seconds: isoDurationToSec(x.contentDetails.duration), views: +x.statistics.viewCount || 0, likes: +x.statistics.likeCount || 0,
      isShort: isoDurationToSec(x.contentDetails.duration) <= 180, // Shorts can be up to 3 min now; treat <=180s as short-form
      url: 'https://www.youtube.com/watch?v=' + x.id,
    }));
  });
}

// Clip-gap: share of recent uploads that are short-form vs long-form cadence. Pure function (testable).
export function clipGap(uploads, now = new Date()) {
  const long = uploads.filter((u) => !u.isShort);
  const short = uploads.filter((u) => u.isShort);
  const days = (d) => (now - new Date(d)) / 86400000;
  const recentLong = long.filter((u) => days(u.publishedAt) <= 60);
  const recentShort = short.filter((u) => days(u.publishedAt) <= 60);
  const longPerMonth = recentLong.length / 2;
  const shortPerMonth = recentShort.length / 2;
  const shortShare = uploads.length ? short.length / uploads.length : 0;
  const best = [...long].sort((a, b) => b.views - a.views)[0] || null;
  return { longPerMonth, shortPerMonth, shortShare: +shortShare.toFixed(2), gap: longPerMonth >= 2 && shortPerMonth < longPerMonth * 0.5, bestUntappedEpisode: best };
}

export function embedUrl(videoId, startSec, endSec) {
  return `https://www.youtube.com/embed/${videoId}?start=${Math.floor(startSec)}&end=${Math.ceil(endSec)}&rel=0`;
}
