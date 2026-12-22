// the toast against srv.mjs: hostile text stays text, two dock commands between polls, a pin over a reload
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9345 + 3;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}quietprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const setS = (o) => fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify(o) });
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
async function tab(url) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Page.navigate', { url: BASE + url }); await call('Page.bringToFront'); await sleep(1800);
  const st = () => ev(`({ view, card: cardOn })`);
  const scene = (n) => ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: ${JSON.stringify(n)} } })); 1`);
  const key = (cmd) => ev(`dispatchEvent(new CustomEvent('tunaToast:command', { detail: { cmd: ${JSON.stringify(cmd)} } })); 1`);
  const reload = async () => { await call('Page.reload'); await sleep(1800); };
  return { ev, st, scene, key, reload };
}
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const x = '<img src=x onerror="window.pwned=1">', css = '"; } body { background: url(http://192.0.2.1/x) } "';
  await setS({ showSec: 2, enterMs: 100, exitMs: 100, showMode: 'always', header: 'custom', headerText: x, separator: x, cardTitle: x, cardText: x, cardLink: x, quietScenes: x,
    tFont: css, bgColor: css, accent: css, icon: x, live: x, media: x, position: x, underColor: 'url(http://192.0.2.1/u)', underOn: true, text: 'title-artist' });
  await mock({ hasTrack: true, playing: true, title: x, artist: x, album: x, durationMs: 200000, positionMs: 5000 });
  const t = await tab('/toast.html');
  await t.key('card.show'); await sleep(900);
  let got = await t.ev(`({ pwned: window.pwned || 0, imgs: [...document.querySelectorAll('img')].filter((i) => i.getAttribute('src') === 'x').length, far: performance.getEntriesByType('resource').filter((e) => e.name.includes('192.0.2.1')).length, title: document.body.textContent.includes('<img'), t0: document.querySelector('.t0').textContent })`);
  check('hostile strings are shown as text and load nothing', !got.pwned && !got.imgs && !got.far && got.title, got);

  await setS({ showSec: 2, enterMs: 100, exitMs: 100 }); await mock({ title: 'A', artist: 'B' }); await sleep(3500);
  await mock({ cmd: { n: 1, cmd: 'toast.hide' }, cmds: [{ n: 1, cmd: 'toast.hide' }] }); await sleep(900);
  await mock({ cmd: { n: 3, cmd: 'toast.pin' }, cmds: [{ n: 1, cmd: 'toast.hide' }, { n: 2, cmd: 'toast.show' }, { n: 3, cmd: 'toast.pin' }] }); await sleep(900);
  let s = await t.st(); check('two commands between polls: both run', s.view === 'full' && (await t.ev('pinned')) === true, s);
  await mock({ cmd: { n: 1, cmd: 'toast.hide' }, cmds: [{ n: 1, cmd: 'toast.hide' }] }); await sleep(900);
  s = await t.st(); check('a restarted server: its first command runs', s.view === 'hidden', s);
  await t.ev(`command('toast.unpin', 'тест'); 1`);

  // a hand-edited settings.json with names the toast does not know must not stop it
  await setS({ showSec: 2, enterMs: 100, exitMs: 100, showMode: 'always', discType: 'vinyl', discPrint: 'x', text: 'nope' }); await mock({ title: 'Plain', artist: 'Name' }); await sleep(2500);
  got = await t.ev(`({ title: document.querySelector('#l1')?.textContent || '', view })`);
  check('unknown discType and text: the toast still draws', got.title.includes('Plain') && got.view === 'full', got);
  await setS({ showSec: 2, enterMs: 100, exitMs: 100 }); await sleep(1500);

  await t.key('toast.pin'); await sleep(300); await t.reload(); await sleep(3000);
  s = await t.st(); check('a pin survives a reload', s.view === 'full' && await t.ev('pinned'), s);
  await t.key('toast.pin'); await sleep(300); await t.reload(); await sleep(3000);
  s = await t.st(); check('an unpinned toast stays unpinned', s.view === 'hidden' && !(await t.ev('pinned')), s);
} finally { ch.kill(); }
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
