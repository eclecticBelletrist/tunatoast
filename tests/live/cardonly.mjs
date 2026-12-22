// a source of its own for the QR card waits for the first usable settings before it shows anything
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9352;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}cardprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const setS = (o) => fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ cardLink: 'https://example.com/', ...o }) });
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
async function tab(url) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Page.navigate', { url: BASE + url }); await call('Page.bringToFront');
  return { ev, close: () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`) };
}
const st = (t) => t.ev(`JSON.stringify({ on: cardOn, timer: cardTimer, stays: cardStays() })`).then(JSON.parse);
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  await mock({ hasTrack: false });
  const plan = { cardEvery: 5, cardShowSec: 15 };
  for (const lag of [100, 1200]) {
    await setS(plan); await mock({ settingsLag: lag, settingsFail: false });
    const t = await tab('/toast.html?only=card');
    await sleep(2800);
    let s = await st(t);
    check(`plan 5/15, settings after ${lag} ms: the card waits for its first interval`, !s.on && !s.stays, s);
    await t.close();
  }
  // the interval comes: shown, and goes by itself after its seconds
  await setS({ cardEvery: 5, cardShowSec: 2 }); await mock({ settingsLag: 0 });
  let t = await tab('/toast.html?only=card'); await sleep(1500);
  await t.ev(`cardLast = Date.now() - 5 * 60000 - 100; 1`); await sleep(2000);
  let s = await st(t);
  check('when the interval has come the card shows', s.on === true, s);
  await sleep(2600);
  s = await st(t);
  check('and goes after its seconds', s.on === false, s);
  await t.close();

  // a permanent card: not before the settings, then shown
  for (const lag of [100, 1200]) {
    await setS({ cardEvery: 0 }); await mock({ settingsLag: lag });
    t = await tab('/toast.html?only=card'); await sleep(900);
    s = await st(t);
    if (lag > 900) check(`permanent card, settings still on their way: nothing yet`, !s.on, s);
    await sleep(2500); s = await st(t);
    check(`permanent card, settings after ${lag} ms: shown, stays`, s.on && s.stays, s);
    await t.close();
  }
  // an error first, then the server recovers
  await setS({ cardEvery: 0 }); await mock({ settingsLag: 0, settingsFail: true });
  t = await tab('/toast.html?only=card'); await sleep(2500);
  s = await st(t); check('settings that do not load: no card yet', !s.on, s);
  await mock({ settingsFail: false }); await sleep(2500);
  s = await st(t); check('after the server recovers the card shows', s.on === true, s);
  // put away by hand: stays away through a settings change
  await t.ev(`dispatchEvent(new CustomEvent('tunaToast:command', { detail: { cmd: 'card.hide' } })); 1`); await sleep(400);
  await setS({ cardEvery: 0, accent: '#123456' }); await sleep(1800);
  s = await st(t); check('hidden by hand: stays hidden after a settings change', !s.on, s);
  await t.close();
  // a quiet scene: not shown at the start, back when it is over
  await setS({ cardEvery: 0, quietScenes: 'Пауза' }); await mock({});
  t = await tab('/toast.html?only=card');
  for (let i = 0; i < 50 && (await t.ev(`typeof scriptState`)) !== 'function'; i++) await sleep(100); // the page has put up its listener
  await t.ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: 'Пауза' } })); 1`); await sleep(2500);
  s = await st(t); check('quiet scene: no card', !s.on, s);
  await t.ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: 'Игра' } })); 1`); await sleep(600);
  s = await st(t); check('the quiet scene is over: the card is back', s.on === true, s);
  await t.close();
  // the demo is its own thing and is not held up
  await setS({ cardEvery: 5, cardShowSec: 15 }); await mock({ settingsLag: 1200 });
  t = await tab('/toast.html?demo'); await sleep(1500);
  check('the demo runs without the settings', (await t.ev(`typeof DEMO !== 'undefined' && DEMO === true && cur !== null`)) === true, await t.ev(`typeof DEMO`));
  await t.close();
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
