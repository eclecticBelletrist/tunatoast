// the toast against srv.mjs: quiet scenes with the card, mode change, pause seen first, skipping through a pause
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9345 + 1;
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
  return { ev, st, scene, key, front: () => call('Page.bringToFront', {}) };
}
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const base = { showSec: 2, enterMs: 100, exitMs: 100, hideOnPause: true, quietScenes: 'Пауза', cardShowSec: 15 };
  await setS(base);
  await mock({ hasTrack: true, playing: false, title: 'A', artist: 'B', durationMs: 200000, positionMs: 5000 });
  let t = await tab('/toast.html');
  await mock({ playing: true }); await sleep(900);
  let log = await t.ev(`logBuf.map((x) => x.msg).join('|')`);
  check('first pause: no absurd duration', !/паузы \d{4,}/.test(log), log);

  // mode «always» and back
  await setS({ ...base, showMode: 'always' }); await sleep(3200);
  await setS(base); await sleep(1300);
  let s = await t.st(); check('back from «always»: the toast leaves', s.view === 'hidden', s);

  // skipping through a pause with a threshold
  await setS({ ...base, resumeSec: 30 }); await sleep(1300);
  await mock({ playing: false, title: 'Skipped', positionMs: 0 }); await sleep(900);
  await mock({ playing: true }); await sleep(900);
  s = await t.st(); check('a track first seen on pause is announced as new', s.view === 'full', s);

  // two sources, as in OBS: both hear the scene and the key, each answers its own commands
  const c = await tab('/toast.html?only=card'); await t.front(); // a page in the background polls slower
  const both = async (n) => { await t.scene(n); await c.scene(n); };
  const key2 = async (cmd) => { await t.key(cmd); await c.key(cmd); };
  const st2 = async () => ({ view: (await t.st()).view, card: (await c.st()).card });
  await both('Игра'); await key2('card.show'); await both('Пауза'); await sleep(300);
  s = await st2(); check('quiet scene hides the card and the toast', !s.card && s.view === 'hidden', s);
  await key2('card.show'); s = await st2(); check('a hotkey still shows it there', s.card && s.view === 'hidden', s);
  await key2('card.hide'); await both('Игра'); s = await st2(); check('a card hidden by hand stays hidden', !s.card, s);
  s = await t.st(); check('the toast source has no card of its own', !s.card, s);

  // a scene added to the quiet list while the toast and the card are up
  await setS({ ...base, showSec: 30, quietScenes: '' }); await sleep(1300);
  await both('Чат'); await key2('toast.show'); await key2('card.show'); await sleep(200);
  s = await st2(); check('both are up', s.card && s.view === 'full', s);
  await setS({ ...base, showSec: 30, quietScenes: 'Чат' }); await sleep(1400);
  s = await st2(); check('a scene turned quiet takes both away', !s.card && s.view === 'hidden', s);

  await setS({ ...base, showMode: 'hotkey' }); await sleep(1300);
  await t.scene('Пауза'); await t.scene('Игра'); await sleep(300);
  s = await t.st(); check('hotkey mode: leaving a quiet scene shows nothing', s.view === 'hidden', s);
  await setS(base); await sleep(1300);

  // OBS 28 to 29.0: the script cannot reach the page, its words come with /api/now
  const relay = (scene, cmds) => mock({ script: { v: 1, state: { scene }, cmds } });
  const show = { n: 5000, cmd: 'toast.show', id: '5-1' };
  await t.key('toast.hide');
  await setS({ ...base, showMode: 'hotkey' }); await relay('Игра', [show]); await sleep(1300);
  s = await t.st(); check('relayed: a browser tab ignores it', s.view === 'hidden', s);
  await t.ev(`window.obsstudio = {}; 1`); await relay('Игра', [show]); await sleep(1300);
  await relay('Игра', [show, { n: 5001, cmd: 'toast.show', id: '5-2' }]); await sleep(900);
  s = await t.st(); check('relayed: a new press is run', s.view === 'full', s);
  await relay('Пауза', [show]); await sleep(900);
  s = await t.st(); check('relayed: the scene arrives', s.view === 'hidden', s);
  await mock({ script: null }); await setS(base); await sleep(1300);

  await t.scene('Игра'); // the relayed cases left the quiet one
  await mock({ title: 'H1', playing: true, positionMs: 50000 }); await sleep(900);
  s = await t.st(); check('a new track is up before «hide»', s.view === 'full', s);
  await t.key('toast.hide'); await mock({ playing: false }); await sleep(900); await mock({ playing: true }); await sleep(900);
  s = await t.st(); check('«hide» holds through a pause and resume', s.view === 'hidden', s);
  await setS({ ...base, showMode: 'always' }); await sleep(1300);
  s = await t.st(); check('«hide» holds in «always» mode', s.view === 'hidden', s);
  await t.key('toast.show'); await sleep(300);
  s = await t.st(); check('«show» takes it back', s.view === 'full', s);
  await t.key('toast.hide'); await mock({ title: 'H2' }); await sleep(900);
  s = await t.st(); check('the next track ends «hide»', s.view === 'full', s);
  await setS(base); await sleep(1300);

  await setS({ ...base, cardShowSec: 0 }); await sleep(1300); // «Висит: ∞»: the card source shows by itself
  const d = await tab('/toast.html?only=card');
  s = await d.st(); check('card source: shows on its own', s.card, s);
  await d.scene('Пауза'); s = await d.st(); check('card source: hidden on a quiet scene', !s.card, s);
  await d.scene('Игра'); s = await d.st(); check('card source: back after it', s.card, s);
  await d.key('card.hide'); await d.scene('Пауза'); await d.scene('Игра'); s = await d.st(); check('card source: put away by hand stays away', !s.card, s);
} finally { ch.kill(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
