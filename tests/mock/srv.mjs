// stand-in for server.ps1: files, /api/now (set through /mock?{json}), /api/log, /api/settings, /api/art
import { ROOT, OUT } from '../out.mjs';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { HOST, publicFile } from './pub.mjs';
const port = +(process.argv[2] || 8799), life = +(process.argv[3] || 120);
let st = { hasTrack: false, playing: false, title: '', artist: '', album: '', durationMs: 0, positionMs: 0, art: 0, settingsRev: 1 };
let settings = '{}', art = null, setAt = Date.now();
const log = [], polled = {}, posts = []; // posts: every settings POST that reached the mock, with the revision it carried
let toast = null, toastSeen = 0;
let card = null, cardSeen = 0;
const pages = new Map(); // toast pages in OBS by id, for the count
const toasts = () => { for (const [k, t] of pages) if (Date.now() - t > 6000) pages.delete(k); return pages.size; };
const svg = (c1, c2) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c1}"/><circle cx="150" cy="150" r="90" fill="${c2}"/></svg>`;
const add = (msg, src = 'сервер', lvl = 'info', t = Date.now()) => log.push({ t, src, lvl, msg });
add('сервер запущен (имитация)');
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css', svg: 'image/svg+xml', webp: 'image/webp' };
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
  if (p === '/api/now' && st.dead) return q.socket.destroy(); // /mock?{"dead":true}: the server is gone
  if (p === '/api/now') {
    const ua = q.headers['user-agent'] || '';
    if (!polled[ua] || Date.now() - polled[ua] > 10000) add('тост подключился: ' + (ua.match(/Chrome\/\d+/) || ['?'])[0]);
    polled[ua] = Date.now();
    if (st.nowLag) await new Promise((r) => setTimeout(r, st.nowLag)); // {"nowLag":ms}: the answer comes late
    if (st.nowFail) { s.statusCode = 500; return s.end('oops'); }
    const pos = st.playing ? st.positionMs + (Date.now() - setAt) : st.positionMs;
    s.setHeader('content-type', 'application/json');
    return s.end(JSON.stringify({ ...st, pinned: !!toast?.pinned, place: toast?.obs ? toast.place : null, cardPlace: card?.obs ? card.place : null, cardAgoMs: card?.obs ? Date.now() - cardSeen : -1, scriptOk: !!(toast?.script || card?.script), toasts: toasts(), positionMs: Math.min(pos, st.durationMs) }));
  }
  // {"control":{…},"controlCode":202}: server.ps1's answer; {"controlLag":ms}; {"controlDrop":true} cuts the connection after reading the command
  if (p === '/api/control') {
    await body(q);
    const at = { ...st }; // the answer is the one set when the command came, so a slow early press and a quick later one can differ
    if (at.controlLag) await new Promise((r) => setTimeout(r, at.controlLag));
    if (at.controlDrop) return q.socket.destroy();
    s.statusCode = at.refuse ? 409 : at.controlCode || 200;
    return s.end(JSON.stringify(at.control || (at.refuse ? { ok: false } : { ok: true, how: 'spicetify', confirmed: false })));
  }
  if (p === '/api/cmd' || p === '/api/open') return s.end('{"ok":true}');
  if (p === '/api/presets') {
    const F = OUT + 'presets.json';
    const have = () => (existsSync(F) ? readFileSync(F, 'utf8') : '{"presets":[]}');
    const rev = (t) => createHash('md5').update(t).digest('hex');
    if (q.method === 'POST') {
      if (st.presetsFailIn && --st.presetsFailIn === 0) { await body(q); s.statusCode = 500; return s.end(); } // {"presetsFailIn":n}: the n-th write from now fails
      const b = await body(q); try { JSON.parse(b); } catch { s.statusCode = 400; return s.end(); }
      if (q.headers['x-rev'] !== rev(have())) { s.statusCode = 409; return s.end(); }
      writeFileSync(F, b); s.setHeader('x-rev', rev(b)); return s.end('{"ok":true}');
    }
    s.setHeader('x-rev', rev(have()));
    return s.end(have());
  }
  if (p === '/mockstate') { s.setHeader('content-type', 'application/json'); return s.end(JSON.stringify({ posts, settingsRev: st.settingsRev })); }
  if (p === '/api/settings') {
    // like server.ps1: every answer carries X-Rev; a POST with a revision that is not the current one is refused (409), one without any is let through.
    // /mock?{"settingsDelay":ms} holds the answer to a POST back; {"settingsDrop":true} writes and then cuts the connection (the answer is lost)
    const rev = (t) => createHash('md5').update(t).digest('hex');
    if (q.method !== 'POST' && st.settingsLag) await new Promise((r) => setTimeout(r, st.settingsLag)); // {"settingsLag":ms}: a GET answers late
    if (q.method !== 'POST' && st.settingsFail) { s.statusCode = 500; return s.end(); }
    if (q.method === 'POST') {
      const b = await body(q), seen = q.headers['x-rev'];
      if (seen && seen !== rev(settings)) { posts.push({ body: b, rev: seen, status: 409 }); if (st.settingsDrop) return q.socket.destroy(); s.statusCode = 409; return s.end(); }
      posts.push({ body: b, rev: seen || '', status: 200 });
      settings = b; st.settingsRev++; add('настройки сохранены');
      if (st.settingsDrop) return q.socket.destroy();
      if (st.settingsDelay) await new Promise((r) => setTimeout(r, st.settingsDelay));
      s.setHeader('x-rev', rev(settings)); return s.end('{"ok":true}');
    }
    s.setHeader('x-rev', rev(settings));
    return s.end(settings);
  }
  if (p === '/api/log') {
    if (q.method === 'POST') {
      const d = JSON.parse(await body(q));
      for (const e of d.entries) log.push(e);
      if (d.state) { toast = d.state; toastSeen = Date.now(); }
      if (d.card) { card = d.card; cardSeen = Date.now(); }
      if (d.state?.obs && d.state.page) pages.set(d.state.page, Date.now());
      return s.end('{"ok":true}');
    }
    if (st.logLag) await new Promise((r) => setTimeout(r, st.logLag)); // {"logLag":ms}: the journal comes late
    s.setHeader('content-type', 'application/json; charset=utf-8');
    return s.end(JSON.stringify({ now: Date.now(), entries: log, toastAgoMs: toast ? Date.now() - toastSeen : -1, toasts: toasts(), toast, card: Date.now() - cardSeen < 6000 ? card : null }));
  }
  if (p === '/hang.png') return; // a picture that never comes
  if (p === '/api/art') { if (!art) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', 'image/svg+xml'); return s.end(art); }
  const file = publicFile(p);
  if (!file) { s.statusCode = 404; return s.end(); }
  s.setHeader('content-type', types[file.split('.').pop()] || 'text/plain'); s.end(readFileSync(file));
}).listen(port, HOST, function () { if (!port) console.log(this.address().port); }); // port 0: a free one, told to whoever started the mock
setTimeout(() => process.exit(0), life * 1000);
