// Turns a finished run into ONE self-contained animated HTML deck (no CDN, works offline).
// Server side only maps result -> slide data. The client script builds everything with textContent (never innerHTML).
const num = (s) => { const n = parseFloat(String(s).replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; };
const cut = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '...' : s; };
// headline: last word becomes the italic accent unless the text already has _accent_ markers
const head = (t, n = 80) => { t = cut(t, n); return /_/.test(t) ? t : t.replace(/(\S+)$/, '_$1_'); };

export function buildSlides({ title, problem, result }) {
  const r = result || {}, S = r.sections || [], by = (p) => S.find((s) => s.title.startsWith(p)), slides = [];
  slides.push({ type: 'title', form: 'network', label: title || 'GTM plan', h: head(problem || title || 'The plan'), sub: r.synthetic ? 'SYNTHETIC DEMO DATA - not real results' : 'Built live, every number computed in code' });

  const mirror = by('What you told us');
  if (mirror && mirror.rows.length) slides.push({ type: 'cards', form: 'ring', label: 'What we heard', h: 'You said. _We answered._', cards: mirror.rows.slice(0, 3).map((x) => ({ k: 'You said', t: cut(x[0], 120), s: cut(x[1], 160) })) });

  const ans = by('The answer in 30');
  if (ans) slides.push({ type: 'bullets', form: 'cloud', label: 'The answer', h: 'The _answer_ in 30 seconds', items: ans.items.slice(0, 6).map((t) => cut(t, 190)) });

  const nba = by('Next best action');
  if (nba && nba.rows.length > 3) { const g = (k) => (nba.rows.find((x) => x[0] === k) || [])[1] || ''; slides.push({ type: 'cards', form: 'burst', label: 'Next best action', h: 'Do _this_ next', cards: [{ k: 'Action', t: cut(g('Recommended action'), 90), s: cut(g('Target'), 100) }, { k: 'Why now', t: cut(g('Why this stakeholder, why now'), 130), s: cut(g('Evidence'), 90) }, { k: 'Confidence', t: cut(g('Confidence'), 110), s: 'Alt: ' + cut(g('Alternative'), 90) }] }); }
  const rad = by('Account signal radar');
  if (rad && rad.rows[0][1] !== '-') slides.push({ type: 'cards', form: 'ring', label: 'Account signals', h: 'What is _happening_ at the account', cards: rad.rows.slice(0, 4).map((x) => ({ k: x[2] + ' - ' + x[1], t: cut(x[0], 80), s: cut(x[4], 120) })) });
  const com = by('Buying committee map');
  if (com) slides.push({ type: 'cards', form: 'network', label: 'The buying committee', h: 'Four people. _One_ decision.', cards: com.rows.map((x) => ({ k: x[0] + (x[1] === 'NOT FOUND' ? ' - not found' : ' - verified'), t: x[1] === 'NOT FOUND' ? 'Not invented' : x[1], s: x[1] === 'NOT FOUND' ? cut(x[4], 150) : cut(x[2], 120) })) });
  const tml = by('Timeline');
  if (tml) slides.push({ type: 'table', form: 'wave', label: 'The play', h: 'Four weeks, _one_ coordinated play', cols: tml.columns, rows: tml.rows.map((x) => x.map((c) => cut(c, 60))), note: cut(tml.note, 240) });
  const stats = (r.proof && r.proof.stats) || [];
  if (stats.length) slides.push({ type: 'stats', form: 'sphere', label: 'The numbers', h: 'The _numbers_, up front', stats: stats.slice(0, 4).map((s) => ({ v: String(s.value), l: String(s.label) })), note: r.proof.limitation ? cut(r.proof.limitation, 220) : '' });

  const ch = (r.rows || []).filter((x) => x.kind === 'channel');
  if (ch.length) { const mx = Math.max(...ch.map((x) => +x.base || 0), 0.0001); slides.push({ type: 'bars', form: 'funnel', label: 'Go to market', h: 'Where customers _come from_', bars: ch.map((x) => ({ n: cut(x.name, 40), v: +x.base || 0, f: (+x.base || 0) / mx, s: cut(x.why_now, 90) })) }); }

  const tl = by('Month by month');
  if (tl && tl.rows.length > 1) slides.push({ type: 'curve', form: 'rise', label: 'Revenue', h: 'MRR over _12 months_', pts: tl.rows.map((x) => ({ m: 'M' + x[0], v: num(x[2]) })), note: cut(tl.note, 200) });

  const inf = by('Inflection');
  if (inf) slides.push({ type: 'bullets', form: 'split', label: 'Inflection point', h: 'Where the model _flips_', items: inf.items.slice(0, 4).map((t) => cut(t, 220)) });

  const pl = by('Crazy plays');
  if (pl && pl.rows.length) slides.push({ type: 'cards', form: 'burst', label: 'The crazy part', h: 'Three plays nobody _expects_', cards: pl.rows.slice(0, 3).map((x) => ({ k: 'Score ' + x[6] + '/25 - ' + x[3], t: cut(x[0], 70), s: cut(x[1], 170) + ' Expect ' + x[5].split(' / ')[1] + ' paying.' })) });

  const q = by('2x2');
  if (q && q.points && q.points.length) slides.push({ type: 'quad', form: 'quad', label: 'Who to go after', h: 'Pick the _right_ segment', q: { xl: q.xLabel, yl: q.yLabel, names: q.quadrants, pts: q.points.slice(0, 8) } });

  const hm = S.find((s) => s.kind === 'heatmap');
  if (hm) slides.push({ type: 'heat', form: 'grid', label: 'What if we are wrong', h: 'What if we are _wrong?_', hm: { xs: hm.xs, ys: hm.ys, vals: hm.values, labs: hm.labels, th: hm.threshold, xl: hm.xLabel, yl: hm.yLabel, t: hm.title }, note: cut(hm.note, 160) });

  const pi = by('Pilot plan');
  if (pi) slides.push({ type: 'table', form: 'wave', label: 'Pilot', h: 'Four weeks to _prove it_', cols: pi.columns.slice(0, 6), rows: pi.rows.map((x) => x.slice(0, 6).map((c) => cut(c, 40))), note: cut(pi.note, 260) });

  const ar = by('Assumption register');
  if (ar) slides.push({ type: 'bullets', form: 'cloud', label: 'Honest about it', h: 'What we have _not_ proven', items: ar.rows.slice(0, 5).map((x) => cut(x[0] + ' - test: ' + x[3], 150)) });

  if (!ans && !ch.length) { // non-GTM workflows: report + top rows
    if (r.report) slides.push({ type: 'bullets', form: 'cloud', label: 'Report', h: 'What we _found_', items: String(r.report).split(/\n+/).filter(Boolean).slice(0, 5).map((t) => cut(t, 220)) });
    if ((r.rows || []).length) slides.push({ type: 'cards', form: 'burst', label: 'Top results', h: 'The top _results_', cards: r.rows.slice(0, 3).map((x) => ({ k: '#' + (x.rank ?? ''), t: cut(x.name, 70), s: cut(x.why_now || x.draft || '', 170) })) });
  }
  slides.push({ type: 'close', form: 'sphere', label: 'Next', h: 'Test it. _Then scale it._', sub: 'Pilot first, kill lines set before we start.' });
  return slides;
}

const CSS = String.raw`
:root{--bg:#05060a;--ink:#f1f2f5;--mute:#8a90a0;--line:rgba(255,255,255,.12);--acc:#7aa8ff;--acc2:#ffb067}
*{box-sizing:border-box}html,body{height:100%;margin:0;background:var(--bg);color:var(--ink);overflow:hidden;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
canvas#bg{position:fixed;inset:0;width:100%;height:100%}
.vig{position:fixed;inset:0;background:radial-gradient(70% 80% at 30% 55%,rgba(0,0,0,.0),rgba(0,0,0,.55) 100%),linear-gradient(90deg,rgba(5,6,10,.55),rgba(5,6,10,0) 55%);pointer-events:none}
.mono{font:12px/1.2 ui-monospace,"JetBrains Mono",Consolas,monospace;letter-spacing:.14em;text-transform:uppercase;color:var(--mute)}
header{position:fixed;top:0;left:0;right:0;display:flex;align-items:center;gap:14px;padding:22px 34px;z-index:5}
header .logo{font-family:"Newsreader",Georgia,serif;font-size:19px}header .grow{flex:1}
.slide{position:fixed;inset:0;padding:110px 7vw 90px;display:flex;flex-direction:column;justify-content:center;gap:26px;opacity:0;visibility:hidden;transition:opacity .5s,visibility .5s;z-index:2}
.slide.on{opacity:1;visibility:visible}
h1{font:400 clamp(38px,6.2vw,92px)/1.02 "Newsreader",Georgia,serif;margin:0;max-width:16ch;letter-spacing:-.02em}
.slide.wide h1{max-width:22ch;font-size:clamp(34px,4.6vw,64px)}
h1 .w{display:inline-block;overflow:hidden;vertical-align:bottom;padding-bottom:.08em;margin-right:.24em}
h1 .w>span{display:inline-block;transform:translateY(105%);transition:transform .9s cubic-bezier(.2,.8,.2,1);transition-delay:calc(var(--i)*70ms + 150ms)}
.slide.on h1 .w>span{transform:none}h1 i{color:var(--acc);font-style:italic}
.rv{opacity:0;transform:translateY(22px);transition:opacity .8s,transform .8s cubic-bezier(.2,.8,.2,1);transition-delay:calc(var(--d,0)*1ms + 500ms)}
.slide.on .rv{opacity:1;transform:none}
.sub{font-size:clamp(16px,1.7vw,22px);color:var(--mute);max-width:44ch}
.cards{display:flex;gap:16px;flex-wrap:wrap}.card{flex:1 1 260px;max-width:380px;padding:20px 22px;border:1px solid var(--line);border-radius:16px;background:rgba(255,255,255,.04);backdrop-filter:blur(10px)}
.card .t{font:400 22px/1.25 "Newsreader",Georgia,serif;margin:8px 0}.card .s{color:var(--mute);font-size:14.5px}
ul.pts{list-style:none;margin:0;padding:0;max-width:60ch}ul.pts li{padding:12px 0 12px 22px;border-top:1px solid var(--line);position:relative;font-size:clamp(15px,1.5vw,19px)}ul.pts li::before{content:"";position:absolute;left:0;top:22px;width:8px;height:8px;border-radius:50%;background:var(--acc2)}
.stats{display:flex;gap:18px;flex-wrap:wrap}.stat{min-width:190px;padding:18px 22px;border:1px solid var(--line);border-radius:16px;background:rgba(255,255,255,.04);backdrop-filter:blur(10px)}.stat b{display:block;font:400 clamp(30px,3.6vw,52px)/1.1 "Newsreader",Georgia,serif}.stat span{color:var(--mute);font-size:13px}
.bars{display:grid;gap:14px;max-width:760px}.bar .n{display:flex;justify-content:space-between;font-size:15px}.bar .tr{height:10px;border-radius:99px;background:rgba(255,255,255,.08);margin:6px 0;overflow:hidden}.bar .fl{height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,var(--acc),var(--acc2));transition:width 1.4s cubic-bezier(.2,.8,.2,1) .7s}
.slide.on .bar .fl{width:calc(var(--f)*100%)}
svg{max-width:100%;overflow:visible}.ln{fill:none;stroke:var(--acc);stroke-width:3;stroke-dasharray:var(--len);stroke-dashoffset:var(--len);transition:stroke-dashoffset 2s ease .6s}.slide.on .ln{stroke-dashoffset:0}
.pt{transform:scale(0);transform-box:fill-box;transform-origin:center;transition:transform .6s cubic-bezier(.3,1.6,.4,1);transition-delay:calc(var(--d)*1ms + 700ms)}.slide.on .pt{transform:none}
table{border-collapse:collapse;width:100%;max-width:1100px;font-size:14px;table-layout:fixed}th,td{text-align:left;padding:10px 14px;border-bottom:1px solid var(--line)}th{font:11px ui-monospace,Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;color:var(--mute)}
.hm td{text-align:center;border:0;padding:9px 12px;border-radius:6px;opacity:0;transition:opacity .5s;transition-delay:calc(var(--d)*45ms + 700ms)}.slide.on .hm td{opacity:1}.hm{border-collapse:separate;border-spacing:3px}
nav{position:fixed;left:34px;bottom:26px;display:flex;gap:7px;z-index:5;align-items:center}nav button{width:8px;height:8px;border-radius:50%;border:0;padding:0;background:rgba(255,255,255,.25);cursor:pointer}nav button.on{background:var(--acc);transform:scale(1.4)}
.hint{position:fixed;right:34px;bottom:24px;z-index:5}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
@media print{canvas,.vig,nav,.hint{display:none}.slide{position:static;opacity:1;visibility:visible;page-break-after:always}h1 .w>span,.rv{transform:none;opacity:1}html,body{overflow:visible}}
`;

const CLIENT = String.raw`
var D = JSON.parse(document.getElementById('data').textContent), slides = D.slides, N = slides.length;
function el(t, c, txt) { var n = document.createElement(t); if (c) n.className = c; if (txt != null) n.textContent = txt; return n; }
var NS = 'http://www.w3.org/2000/svg'; function sv(t, a) { var n = document.createElementNS(NS, t); for (var k in a) n.setAttribute(k, a[k]); return n; }
var wrap = document.getElementById('slides'), dots = document.getElementById('dots'), cnt = document.getElementById('cnt'), rvN = 0;
function rv(node) { node.classList.add('rv'); node.style.setProperty('--d', (rvN++ * 110)); return node; }
function heading(t) { var h = el('h1'), i = 0, em = false; h.setAttribute('aria-label', t.replace(/_/g, '')); t.split(' ').forEach(function (w) { if (w.charAt(0) === '_') em = true; var it = em; if (w.charAt(w.length - 1) === '_') em = false; var s = el('span'); s.setAttribute('aria-hidden', 'true'); if (it) { var e = el('i', '', w.replace(/_/g, '')); s.append(e); } else s.textContent = w; var o = el('span', 'w'); o.style.setProperty('--i', i++); o.append(s); h.append(o); }); return h; }
function countUp(node, text) { var m = /^([^0-9]*)([0-9][0-9,\.]*)(.*)$/.exec(text); if (!m) { node.textContent = text; return; } var end = parseFloat(m[2].replace(/,/g, '')), dec = (m[2].split('.')[1] || '').length, t0 = null; node.dataset.run = '1';
  node._go = function () { t0 = null; (function f(ts) { if (t0 == null) t0 = ts; var p = Math.min(1, (ts - t0) / 1400), e = 1 - Math.pow(1 - p, 3), v = end * e; node.textContent = m[1] + (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-IN')) + m[3]; if (p < 1) requestAnimationFrame(f); })(performance.now()); }; node.textContent = m[1] + '0' + m[3]; }
function build(s, idx) {
  rvN = 0; var d = el('section', 'slide' + (s.type === 'title' || s.type === 'close' ? '' : ' wide')); d.dataset.i = idx;
  d.append(el('div', 'mono', s.label), heading(s.h));
  if (s.sub) d.append(rv(el('div', 'sub', s.sub)));
  if (s.type === 'cards') { var c = el('div', 'cards'); s.cards.forEach(function (x) { var k = el('div', 'card'); k.append(el('div', 'mono', x.k), el('div', 't', x.t), el('div', 's', x.s)); c.append(rv(k)); }); d.append(c); }
  if (s.type === 'bullets') { var u = el('ul', 'pts'); s.items.forEach(function (t) { u.append(rv(el('li', '', t))); }); d.append(u); }
  if (s.type === 'stats') { var g = el('div', 'stats'); s.stats.forEach(function (x) { var k = el('div', 'stat'), b = el('b'); countUp(b, x.v); k.append(b, el('span', '', x.l)); g.append(rv(k)); }); d.append(g); if (s.note) d.append(rv(el('div', 'sub', s.note))); }
  if (s.type === 'bars') { var bb = el('div', 'bars'); s.bars.forEach(function (x) { var r = el('div', 'bar'); r.style.setProperty('--f', x.f); var n = el('div', 'n'); n.append(el('span', '', x.n), el('span', 'mono', x.s)); var tr = el('div', 'tr'); tr.append(el('div', 'fl')); r.append(n, tr); bb.append(rv(r)); }); d.append(bb); }
  if (s.type === 'curve') { var W = 760, H = 260, mx = Math.max.apply(null, s.pts.map(function (p) { return p.v; })) || 1, svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + (H + 40), width: '100%' }), pts = s.pts.map(function (p, i) { return [30 + i * (W - 60) / Math.max(1, s.pts.length - 1), H - (p.v / mx) * (H - 20)]; });
    var path = sv('path', { d: pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' '), class: 'ln' }); var len = 0; for (var i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); path.style.setProperty('--len', Math.ceil(len) + 10); svg.append(path);
    pts.forEach(function (p, i) { var c = sv('circle', { cx: p[0], cy: p[1], r: 5, fill: '#ffb067', class: 'pt' }); c.style.setProperty('--d', i * 260); svg.append(c); var t = sv('text', { x: p[0], y: H + 28, fill: '#8a90a0', 'font-size': 12, 'text-anchor': 'middle' }); t.textContent = s.pts[i].m; svg.append(t); });
    d.append(rv(svg)); if (s.note) d.append(rv(el('div', 'sub', s.note))); }
  if (s.type === 'quad') { var Q = s.q, W2 = 560, H2 = 340, m = 44, pw = W2 - m - 10, ph = H2 - m - 12, sq = sv('svg', { viewBox: '0 0 ' + W2 + ' ' + H2, width: '100%', style: 'max-width:640px' });
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (c, k) { sq.append(sv('rect', { x: m + c[0] * pw / 2, y: 12 + c[1] * ph / 2, width: pw / 2, height: ph / 2, fill: k === 1 ? 'rgba(122,168,255,.12)' : 'rgba(255,255,255,.03)', stroke: 'rgba(255,255,255,.14)' })); var t = sv('text', { x: m + c[0] * pw / 2 + 8, y: 12 + c[1] * ph / 2 + 18, fill: '#8a90a0', 'font-size': 12 }); t.textContent = Q.names[k]; sq.append(t); });
    Q.pts.forEach(function (p, i) { var x = m + ((p.x - 0.5) / 5) * pw, y = 12 + ph - ((p.y - 0.5) / 5) * ph, g2 = sv('g', { class: 'pt' }); g2.style.setProperty('--d', i * 180); g2.append(sv('circle', { cx: x, cy: y, r: 7, fill: '#ffb067' })); var t = sv('text', { x: x + 11, y: y + 4, fill: '#f1f2f5', 'font-size': 12 }); t.textContent = String(p.label).slice(0, 28); g2.append(t); sq.append(g2); });
    var xl = sv('text', { x: m + pw / 2 - 70, y: H2 - 6, fill: '#8a90a0', 'font-size': 12 }); xl.textContent = Q.xl; sq.append(xl); d.append(rv(sq)); }
  if (s.type === 'heat') { var H = s.hm, flat = [].concat.apply([], H.vals), lo = Math.min.apply(null, flat), hi = Math.max.apply(null, flat), sp = hi - lo || 1, tb = el('table', 'hm'), hr = el('tr'); hr.append(el('th', '', H.yl + ' / ' + H.xl)); H.xs.forEach(function (x) { hr.append(el('th', '', x)); }); tb.append(hr); var di = 0;
    H.vals.forEach(function (row, yi) { var tr = el('tr'); tr.append(el('th', '', H.ys[yi])); row.forEach(function (v, xi) { var bad = H.th != null && v < H.th, td = el('td', '', H.labs[yi][xi]), l = 18 + ((v - lo) / sp) * 32; td.style.background = bad ? 'hsl(0,55%,' + Math.max(14, l - 6) + '%)' : 'hsl(160,45%,' + l + '%)'; td.style.setProperty('--d', di++); tr.append(td); }); tb.append(tr); }); d.append(rv(tb)); if (s.note) d.append(rv(el('div', 'sub', s.note))); }
  if (s.type === 'table') { var t2 = el('table'), h2 = el('tr'); s.cols.forEach(function (c) { h2.append(el('th', '', c)); }); t2.append(h2); s.rows.forEach(function (r) { var tr = el('tr'); r.forEach(function (c) { tr.append(el('td', '', c)); }); t2.append(tr); }); d.append(rv(t2)); if (s.note) d.append(rv(el('div', 'sub', s.note))); }
  return d;
}
slides.forEach(function (s, i) { var d = build(s, i); wrap.append(d); var b = el('button'); b.onclick = function () { go(i); }; dots.append(b); });
var els = wrap.children, cur = -1;
function go(i) { i = Math.max(0, Math.min(N - 1, i)); if (i === cur) return; if (els[cur]) els[cur].classList.remove('on'); cur = i; var e = els[i]; e.classList.add('on'); [].forEach.call(e.querySelectorAll('b'), function (b) { if (b._go) b._go(); }); [].forEach.call(dots.children, function (b, k) { b.className = k === i ? 'on' : ''; }); cnt.textContent = ('0' + (i + 1)).slice(-2) + ' / ' + ('0' + N).slice(-2); form = slides[i].form || 'cloud'; retarget(); history.replaceState(null, '', '#' + (i + 1)); }
document.addEventListener('keydown', function (e) { if ([' ', 'ArrowRight', 'PageDown', 'Enter'].indexOf(e.key) > -1) { e.preventDefault(); go(cur + 1); } else if (['ArrowLeft', 'PageUp', 'Backspace'].indexOf(e.key) > -1) { e.preventDefault(); go(cur - 1); } else if (e.key === 'Home') go(0); else if (e.key === 'End') go(N - 1); else if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); } });
var sx = null; document.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; }); document.addEventListener('touchend', function (e) { if (sx == null) return; var dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); sx = null; });
// ---- particle background: one set of particles that morphs between formations per slide ----
var cv = document.getElementById('bg'), cx = cv.getContext('2d'), P = [], NP = 560, form = 'cloud', w = 0, h = 0, DPR = Math.min(2, window.devicePixelRatio || 1), COL = ['#5b8cff', '#ffb067', '#6be3a1', '#cfd6e6'];
function size() { w = innerWidth; h = innerHeight; cv.width = w * DPR; cv.height = h * DPR; cx.setTransform(DPR, 0, 0, DPR, 0, 0); } size(); addEventListener('resize', function () { size(); retarget(); });
for (var i = 0; i < NP; i++) P.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, tx: 0, ty: 0, c: COL[i % 4], r: 1 + Math.random() * 1.8, ph: Math.random() * 6.28, g: Math.floor(Math.random() * 8) });
function target(p, i, f) { var u = i / NP, cxm = w * 0.66, cym = h * 0.5, R = Math.min(w, h) * 0.34, a = p.ph * 7;
  if (f === 'sphere') { var th = a, ph2 = Math.acos(2 * ((i * 0.618) % 1) - 1); return [cxm + R * Math.sin(ph2) * Math.cos(th), cym + R * Math.cos(ph2)]; }
  if (f === 'ring') { return [cxm + R * 1.1 * Math.cos(u * 6.283), cym + R * 0.55 * Math.sin(u * 6.283) * (1 + 0.2 * Math.sin(u * 40))]; }
  if (f === 'funnel') { var y = h * 0.2 + u * h * 0.6, wd = (1 - u) * R * 1.6 + 14; return [cxm + (Math.random() - 0.5) * wd * 0.9 + Math.sin(p.ph) * 6, y]; }
  if (f === 'rise') { var x = w * 0.42 + u * w * 0.5, y2 = h * 0.8 - Math.pow(u, 1.6) * h * 0.55 + Math.sin(p.ph * 3) * 26; return [x, y2]; }
  if (f === 'quad') { var qx = p.g % 2, qy = (p.g >> 1) % 2; return [w * (0.78 + qx * 0.13) + Math.cos(p.ph * 5) * w * 0.04, h * (0.3 + qy * 0.34) + Math.sin(p.ph * 5) * h * 0.08]; }
  if (f === 'grid') { var cols = 28, gx = i % cols, gy = Math.floor(i / cols); return [w * 0.4 + gx * (w * 0.55 / cols), h * 0.18 + gy * (h * 0.66 / (NP / cols))]; }
  if (f === 'wave') { var xx = w * 0.3 + u * w * 0.66; return [xx, h * 0.72 + Math.sin(u * 14 + p.ph) * 60 * (0.4 + u)]; }
  if (f === 'split') { var s2 = p.g % 2 ? 1 : -1; return [cxm + s2 * R * 0.6 + Math.cos(a) * R * 0.45 * Math.random(), cym + Math.sin(a) * R * 0.7 * Math.random()]; }
  if (f === 'burst') { var ang = u * 6.283 * 7, rr = R * 1.25 * Math.pow((i % 37) / 37, 0.6) + 20; return [cxm + Math.cos(ang) * rr, cym + Math.sin(ang) * rr * 0.8]; }
  if (f === 'network') { var k = p.g, kx = cxm + Math.cos(k * 0.8 + 1) * R * 1.0, ky = cym + Math.sin(k * 1.7) * R * 0.75; return [kx + Math.cos(a) * R * 0.34 * Math.random(), ky + Math.sin(a) * R * 0.34 * Math.random()]; }
  return [w * 0.35 + Math.random() * w * 0.6, h * 0.12 + Math.random() * h * 0.76]; }
function retarget() { P.forEach(function (p, i) { var t = target(p, i, form); p.tx = t[0]; p.ty = t[1]; }); }
var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame(ts) { cx.clearRect(0, 0, w, h); var t = ts / 1000;
  for (var i = 0; i < NP; i++) { var p = P[i]; p.x += (p.tx - p.x) * 0.045 + Math.sin(t * 0.7 + p.ph) * 0.18; p.y += (p.ty - p.y) * 0.045 + Math.cos(t * 0.6 + p.ph) * 0.18; }
  if (form === 'network' || form === 'split') { cx.strokeStyle = 'rgba(140,170,255,.13)'; cx.lineWidth = 0.7; cx.beginPath(); for (var a = 0; a < NP; a += 2) for (var b = a + 1; b < Math.min(NP, a + 40); b += 2) { var dx = P[a].x - P[b].x, dy = P[a].y - P[b].y; if (dx * dx + dy * dy < 4200) { cx.moveTo(P[a].x, P[a].y); cx.lineTo(P[b].x, P[b].y); } } cx.stroke(); }
  for (var j = 0; j < NP; j++) { var q = P[j]; cx.fillStyle = q.c; cx.globalAlpha = (form === 'grid' || form === 'quad' || form === 'rise' || form === 'wave') ? 0.4 : 0.85; cx.beginPath(); cx.arc(q.x, q.y, q.r, 0, 6.283); cx.fill(); }
  cx.globalAlpha = 1; if (!reduce) requestAnimationFrame(frame); }
requestAnimationFrame(frame);
var start = Math.max(1, Math.min(N, parseInt((location.hash || '#1').slice(1), 10) || 1)); go(start - 1);
`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function buildDeck({ title, problem, result }) {
  const slides = buildSlides({ title, problem, result });
  const data = JSON.stringify({ slides }).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(title || 'Deck') + '</title><style>' + CSS + '</style></head><body>' +
    '<canvas id="bg"></canvas><div class="vig"></div><header><span class="logo">' + esc(title || 'GTM plan') + '</span><span class="grow"></span><span class="mono" id="cnt"></span></header>' +
    '<div id="slides"></div><nav id="dots"></nav><div class="hint mono">arrows / space - F fullscreen</div>' +
    '<script id="data" type="application/json">' + data + '</script><script>' + CLIENT + '</script></body></html>';
}
