// «clean titles» in the toast against srv.mjs: what is cut from a title and what stays
import { OUT } from '../out.mjs';
import { chromium, mock, until } from '../lib.mjs';
const BASE = (await mock()).base;
const ch = await chromium(), port = ch.port;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?${BASE}/toast.html`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => (await call('Runtime.evaluate', { expression: e, returnByValue: true })).result.result.value;
  await until(async () => (await ev(`document.readyState === 'complete' && typeof tidy === 'function' && typeof applySettings === 'function'`)) === true);
  const tidied = (title, artist) => ev(`JSON.stringify((({ title, artist }) => [title, artist])(tidy(${JSON.stringify({ title, artist })})))`);
  for (const [name, title, artist, want] of [
    ['«With Myself» is part of the title', 'Dancing (With Myself)', 'Billy Idol', ['Dancing (With Myself)', 'Billy Idol']],
    ['«with» a listed artist is cut', 'Stay (with Zedd)', 'Alessia Cara, Zedd', ['Stay', 'Alessia Cara, Zedd']],
    ['«feat.» still moves the artist', 'Song (feat. X)', 'A', ['Song', 'A, X']],
    ['remaster note is cut', 'Song - Remastered 2011', 'A', ['Song', 'A']],
  ]) { const got = await tidied(title, artist); check(name, got === JSON.stringify(want), got); }
  // a template from a stranger must not make the toast load a picture from the net
  const imgs = await ev(`applySettings({ icon: 'custom', media: 'icon', iconData: 'http://127.0.0.1:1/x.png', live: 'custom', liveData: '//127.0.0.1:1/y.png' }); document.querySelectorAll('.icon img, .live img').length`);
  check('a picture from a web address is not shown', imgs === 0, imgs);
  const own = await ev(`applySettings({ icon: 'custom', media: 'icon', iconData: 'data:image/png;base64,iVBORw0KGgo=' }); document.querySelectorAll('.icon img').length`);
  check('a picture inside the file is shown', own === 1, own);
} finally { ch.kill(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
