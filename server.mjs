// 아티클.zip — zero-dependency feed aggregator + static server
// run: node server.mjs  (PORT env, default 4321)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect } from './collect.mjs';
import { fetchMeta } from './meta.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4321);
const TTL = 30 * 60 * 1000;
let cache = { at: 0, data: null, pending: null };

async function getData(force) {
  if (!force && cache.data && Date.now() - cache.at < TTL) return cache.data;
  if (!cache.pending) {
    cache.pending = collect()
      .then((d) => ((cache = { at: Date.now(), data: d, pending: null }), d))
      .catch((e) => {
        cache.pending = null;
        throw e;
      });
  }
  return cache.pending;
}

// ---------- http ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

http
  .createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    try {
      if (u.pathname === '/api/articles') {
        const data = await getData(u.searchParams.has('refresh'));
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(JSON.stringify(data));
      }
      if (u.pathname === '/api/meta') {
        try {
          const data = await fetchMeta(u.searchParams.get('url'));
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify(data));
        } catch (e) {
          res.writeHead(e.status || 500, { 'content-type': 'application/json; charset=utf-8' });
          return res.end(JSON.stringify({ error: e.message }));
        }
      }
      const p = u.pathname === '/' ? '/index.html' : u.pathname;
      if (p.includes('..')) throw Object.assign(new Error('bad path'), { code: 'ENOENT' });
      const body = await readFile(join(ROOT, 'public', p));
      res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' });
      res.end(body);
    } catch (e) {
      res.writeHead(e.code === 'ENOENT' ? 404 : 500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(e.code === 'ENOENT' ? 'Not found' : String(e.message));
    }
  })
  .on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.log(`아티클.zip 이 이미 실행 중이에요 → http://localhost:${PORT}`);
    console.log(`다른 포트로 띄우려면: PORT=4322 node server.mjs`);
    process.exit(0);
  })
  .listen(PORT, () => {
    console.log(`아티클.zip → http://localhost:${PORT}`);
    getData().catch(() => {}); // warm cache
  });
