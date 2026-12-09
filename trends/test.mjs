// node trends/test.mjs : offline self-check of clustering + scoring (no network)
import assert from 'node:assert/strict';
import { similar, tokens, buildTrends, categorize } from './server.mjs';
assert(similar(tokens('Nano Banana 3'), tokens('Google launches Nano Banana 3')));
assert(similar(tokens('#siegmund'), tokens('Ulrich Siegmund')));
assert(!similar(tokens('Georgia lottery results'), tokens('Georgia Tech wins')));
const t = buildTrends([
  { platform: 'Hacker News', title: 'Foo Bar launches', url: 'u1', created: new Date(Date.now() - 36e5).toISOString(), likes: 90, comments: 10, eng: 110, vel: 110 },
  { platform: 'Hacker News', title: 'Other thing entirely', url: 'u2', created: new Date(Date.now() - 36e5).toISOString(), likes: 5, comments: 0, eng: 5, vel: 5 },
  { platform: 'Mastodon', title: '#FooBar', url: 'u3', shares: 50, eng: 50, vel: 50, growth: 9, growthLB: false },
]);
const top = t[0];
assert.equal(top.platforms.length, 2);
assert(top.score > t[1].score && top.metrics.shares === 50 && top.metrics.views === null); // missing metric stays null, never invented
assert.equal(categorize({ title: 'OpenAI ships a model', items: [] }), 'AI');
console.log('ok');
