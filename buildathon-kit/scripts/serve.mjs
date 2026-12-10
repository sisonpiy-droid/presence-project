// node scripts/serve.mjs [port]  -> serves ui/ at / and ./out/*.json at /out/*
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const port = +process.argv[2] || 5177;
const ui = path.resolve('ui');
const out = path.resolve('out');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  let file;
  if (url.pathname.startsWith('/out/')) file = path.join(out, path.basename(url.pathname));
  else file = path.join(ui, url.pathname === '/' ? 'index.html' : path.basename(url.pathname));
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log(`http://localhost:${port}`));
