// Local stand-in for Caddy: /api/* -> API (8000), everything else -> Next.js production server (3001).
// Usage: node scripts/video/local-prod-proxy.mjs  (listens on 3000)
import http from 'node:http';

const LISTEN = 3000;
const API = { host: '127.0.0.1', port: 8000 };
const WEB = { host: '127.0.0.1', port: 3001 };

http
  .createServer((req, res) => {
    const target = req.url?.startsWith('/api/') ? API : WEB;
    const up = http.request({ ...target, path: req.url, method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    up.on('error', () => {
      res.writeHead(502).end('bad gateway');
    });
    req.pipe(up);
  })
  .listen(LISTEN, '127.0.0.1', () => console.log(`proxy on :${LISTEN}`));
