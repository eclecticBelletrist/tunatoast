// dev stand: static files + /api/settings + /api/presets stored in ./data
import { ROOT } from './out.mjs';
import http from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
const D = new URL('./data/', import.meta.url).pathname; mkdirSync(D, { recursive: true });
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', svg: 'image/svg+xml' };
http.createServer((q, s) => {
  const p = q.url.split('?')[0];
  const file = { '/api/settings': ['settings.json', '{}'], '/api/presets': ['presets.json', '{"presets":[]}'] }[p];
  if (file) {
    if (q.method === 'POST') { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { try { JSON.parse(b); writeFileSync(D + file[0], b); s.end('{"ok":true}'); } catch { s.statusCode = 400; s.end(); } }); return; }
    s.setHeader('content-type', 'application/json'); return s.end(existsSync(D + file[0]) ? readFileSync(D + file[0]) : file[1]);
  }
  if (p === '/api/now') { s.setHeader('content-type', 'application/json'); return s.end('{"hasTrack":false,"settingsRev":1}'); }
  try { s.setHeader('content-type', types[p.split('.').pop()] || 'text/plain'); s.end(readFileSync(ROOT + (p === '/' ? '/settings.html' : p))); } catch { s.statusCode = 404; s.end(); }
}).listen(8799, '127.0.0.1');
