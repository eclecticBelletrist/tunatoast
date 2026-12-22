// when the toast and the card are on screen: going live, a quiet scene, a pause, a pin, a reminder, a card without a link
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9355 + 7;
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
const base = { enterMs: 100, exitMs: 100, showSec: 3, showMode: 'always', onLive: false };
const track = (title, extra) => mock({ hasTrack: true, playing: true, title, artist: 'x', album: 'y', durationMs: 600000, positionMs: 5000, ...extra });
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  await setS({ ...base, onlyLive: true, quietScenes: 'Пауза' }); await track('A');
  const t = await tab('/toast.html?only=toast');
  const live = (on, scene = 'Игра') => t.ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: ${JSON.stringify(scene)}, streaming: ${on}, recording: false } })); 1`);
  await live(false); await sleep(600);
  let s = await t.st(); check('off air: hidden', s.view === 'hidden', s);
  await live(true); await sleep(600);
  s = await t.st(); check('going live brings it to its rest without the «on live» trigger', s.view === 'full', s);
  await live(true, 'Пауза'); await sleep(600); await t.key('toast.show'); await sleep(300); await live(true, 'Игра'); await sleep(600);
  await mock({ playing: false }); await live(true, 'Пауза'); await sleep(600); await t.key('toast.show'); await sleep(300); await live(true, 'Игра'); await sleep(600);
  s = await t.st(); check('asked for in a quiet scene, on pause: a change of scene leaves it', s.view === 'full', s);
  await mock({ playing: true }); await sleep(600);
  await mock({ playing: false }); await setS({ ...base, onlyLive: true, quietScenes: 'Пауза', hideOnPause: false }); await sleep(2500);
  await live(true, 'Пауза'); await sleep(600); s = await t.st(); check('a quiet scene hides it', s.view === 'hidden', s);
  await live(true, 'Игра'); await sleep(600);
  s = await t.st(); check('after a quiet scene, on pause, it comes back', s.view === 'full', s);

  await setS({ ...base }); await sleep(3500);
  s = await t.st(); check('on pause: hidden', s.view === 'hidden', s);
  await t.key('toast.show'); await sleep(2600);
  s = await t.st(); check('«show» on pause outlasts the 2 s pause timer', s.view === 'full', s);
  await sleep(1500); s = await t.st(); check('and leaves after its time', s.view === 'hidden', s);
  await t.key('toast.pin'); await sleep(3000);
  s = await t.st(); check('a pin is stronger than a pause', s.view === 'full', s);
  await t.key('toast.pin'); await sleep(300);
  s = await t.st(); check('unpinned on pause: hidden', s.view === 'hidden', s);

  await setS({ ...base, showMode: 'hotkey', remindMin: 10 }); await mock({ playing: true }); await sleep(600); await t.reload(); await sleep(1500);
  s = await t.st(); check('no reminder right after the page loads', s.view === 'hidden', s);

  await setS({ ...base, showMode: 'change', minPlaySec: 3 }); await sleep(1500); await track('B'); await sleep(1000);
  await mock({ playing: false }); await sleep(3000); await mock({ playing: true }); await setS({ ...base, showMode: 'change', minPlaySec: 3, resumeSec: 600 }); await sleep(4000);
  s = await t.st(); check('a track paused over its wait is still announced', s.view === 'full', s);

  await t.reload();
  await t.ev(`Object.defineProperty(window, 'innerWidth', { value: 1920, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 340, configurable: true }); fitStage(); 1`);
  check('a wide low source keeps the toast size', await t.ev(`document.body.style.transform`) === '', await t.ev(`document.body.style.transform`));

  await setS({ ...base, onlyLive: true, cardEvery: 0, cardShowSec: 0 });
  const c = await tab('/toast.html?only=card');
  const script = (on) => c.ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: 'Игра', streaming: ${on}, recording: false } })); 1`);
  await script(false); await sleep(500);
  s = await c.st(); check('off air: the card that stays is put away', s.card === false, s);
  await script(true); await sleep(500);
  s = await c.st(); check('on air: it is back', s.card === true, s);
  const seen = () => c.ev(`document.querySelector('#card').classList.contains('show')`);
  await setS({ ...base, cardEvery: 0, cardShowSec: 0, cardSource: 'track' }); await sleep(1500);
  check('a track card without a link is not on screen', await seen() === false && (await c.ev('cardWhy()[0]')) === 'nolink', await c.ev('cardWhy()'));
  await track('C', { links: { track: 'https://open.spotify.com/track/abc' } }); await sleep(1500);
  check('and comes with the link', await seen() === true, await seen());

  await c.key('card.hide'); await setS({ ...base, cardEvery: 0, cardShowSec: 0 }); await sleep(800);
  await setS({ ...base, cardEvery: 0, cardShowSec: 0, cardSource: 'track' }); await mock({ hasTrack: true, title: 'D', artist: 'x', playing: true, links: null }); await sleep(1500);
  await c.key('card.show'); await c.key('card.toggle'); await sleep(300);
  s = await c.st(); check('the hotkey does not switch off a card that waits for a link', s.card === true, s);

  // a pin and a show on request through pause, reload, play and a hidden track
  await setS({ ...base }); await track('E'); const p = await tab('/toast.html?only=toast');
  await p.key('toast.pin'); await mock({ playing: false }); await sleep(2500); await p.reload(); await sleep(1500);
  s = await p.st(); check('a pinned toast comes back after a reload on pause', s.view === 'full', s);
  await p.key('toast.hide'); await sleep(300); await track('F'); await sleep(1200);
  s = await p.st(); check('pinned and hidden by hand: the next track brings it back', s.view === 'full', s);
  await p.key('toast.pin');
  await setS({ ...base, showMode: 'hotkey', showSec: 6 }); await mock({ playing: false }); await sleep(3000);
  await p.key('toast.show'); await sleep(800); await mock({ playing: true }); await sleep(1200);
  s = await p.st(); check('asked for on pause, then play: it stays its time', s.view === 'full', s);
  await sleep(5000); s = await p.st(); check('and then leaves', s.view === 'hidden', s);
  await setS({ ...base, hideOnPause: false }); await mock({ playing: false }); await sleep(800); await p.reload(); await sleep(1500);
  s = await p.st(); check('«always», loaded on pause: on screen', s.view === 'full', s);
  check('a short colour is written out in full', await p.ev(`TOAST_NORMALIZE({ accent: '#fff' }).accent`) === '#ffffff');
  check('a number out of range takes the default', await p.ev(`TOAST_NORMALIZE({ titleSize: 90 }).titleSize === TOAST_DEFAULTS.titleSize`) === true);

  // the cover comes a poll after the track, and the server goes away
  const cover = () => p.ev(`(() => { const c = document.querySelector('.cover'); return c.complete && c.naturalWidth > 0 && c.getAttribute('src').startsWith('/api/art'); })()`);
  await mock({ cover: '' }); await track('No cover yet'); await sleep(1500);
  await mock({ cover: '#136,#0cf' }); await sleep(2000);
  check('a cover that arrives late is taken', await cover() === true, await p.ev(`document.querySelector('.cover').getAttribute('src')`));
  await mock({ dead: true }); await sleep(1500); s = await p.st(); check('one missed poll: still there', s.view === 'full', s);
  await sleep(6000); s = await p.st(); check('the server is gone: hidden', s.view === 'hidden', s);
  await mock({ dead: false }); await sleep(2500); s = await p.st(); check('it is back: shown again', s.view === 'full', s);
} finally { ch.kill(); }
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
