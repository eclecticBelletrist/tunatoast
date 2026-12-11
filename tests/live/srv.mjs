// stand-in for server.ps1: files, /api/now (set through /mock?{json}), /api/log, /api/settings, /api/art
import { ROOT, OUT } from '../out.mjs';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const port = +(process.argv[2] || 8799), life = +(process.argv[3] || 120);
let st = { hasTrack: false, playing: false, title: '', artist: '', album: '', durationMs: 0, positionMs: 0, art: 0, settingsRev: 1 };
let settings = '{}', art = null, setAt = Date.now();
const log = [], polled = {};
let toast = null, toastSeen = 0;
const svg = (c1, c2) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c1}"/><circle cx="150" cy="150" r="90" fill="${c2}"/></svg>`;
const add = (msg, src = 'сервер', lvl = 'info', t = Date.now()) => log.push({ t, src, lvl, msg });
add('сервер запущен (имитация)');
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css' };
const body = (q) => new Promise((r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => r(b)); });
http.createServer(async (q, s) => {
  const [p, qs] = q.url.split('?');
  if (p === '/mock') { // ?{"title":...} merges into the state; "art": "c1,c2" sets a cover
    const patch = JSON.parse(decodeURIComponent(qs || '{}'));
    if (patch.cover) { art = svg(...patch.cover.split(',')); delete patch.cover; st.art++; }
    if (patch.cover === '') { art = null; delete patch.cover; st.art++; }
    if ('positionMs' in patch) setAt = Date.now();
    Object.assign(st, patch);
    return s.end('ok');
  }
  if (p === '/api/now') {
    const ua = q.headers['user-agent'] || '';
    if (!polled[ua] || Date.now() - polled[ua] > 10000) add('тост подключился: ' + (ua.match(/Chrome\/\d+/) || ['?'])[0]);
    polled[ua] = Date.now();
    const pos = st.playing ? st.positionMs + (Date.now() - setAt) : st.positionMs;
    s.setHeader('content-type', 'application/json');
    return s.end(JSON.stringify({ ...st, pinned: !!toast?.pinned, positionMs: Math.min(pos, st.durationMs) }));
  }
  if (p === '/api/control') { s.statusCode = st.refuse ? 409 : 200; return s.end(); }
  if (p === '/api/cmd') return s.end('{"ok":true}');
  if (p === '/api/presets') {
    const F = OUT + 'presets.json';
    const have = () => (existsSync(F) ? readFileSync(F, 'utf8') : '{"presets":[]}');
    const rev = (t) => createHash('md5').update(t).digest('hex');
    if (q.method === 'POST') {
      const b = await body(q); try { JSON.parse(b); } catch { s.statusCode = 400; return s.end(); }
      if (q.headers['x-rev'] && q.headers['x-rev'] !== rev(have())) { s.statusCode = 409; return s.end(); }
      writeFileSync(F, b); s.setHeader('x-rev', rev(b)); return s.end('{"ok":true}');
    }
    s.setHeader('x-rev', rev(have()));
    return s.end(have());
  }
  if (p === '/api/settings') {
    if (q.method !== 'POST' && st.settingsFail) { s.statusCode = 500; return s.end(); }
    if (q.method === 'POST') { settings = await body(q); st.settingsRev++; add('настройки сохранены'); return s.end('{"ok":true}'); }
    return s.end(settings);
  }
  if (p === '/api/log') {
    if (q.method === 'POST') {
      const d = JSON.parse(await body(q));
      for (const e of d.entries) log.push(e);
      toast = d.state; toastSeen = Date.now();
      return s.end('{"ok":true}');
    }
    s.setHeader('content-type', 'application/json; charset=utf-8');
    return s.end(JSON.stringify({ now: Date.now(), entries: log, toastAgoMs: toast ? Date.now() - toastSeen : -1, toast }));
  }
  if (p === '/api/art') { if (!art) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', 'image/svg+xml'); return s.end(art); }
  try { s.setHeader('content-type', types[p.split('.').pop()] || 'text/plain'); s.end(readFileSync(ROOT + (p === '/' ? '/settings.html' : p))); }
  catch { s.statusCode = 404; s.end(); }
}).listen(port, '127.0.0.1');
setTimeout(() => process.exit(0), life * 1000);
