// what the toast page tells the dock about its own state: toast and card apart, each with a code
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799', port = 9358;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}whyprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const setS = (o) => fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify(o) });
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const base = { showMode: 'change', showSec: 3, cardShowSec: 15, enterMs: 100, exitMs: 100, hideOnPause: false, quietScenes: 'Пауза', cardEvery: 0, cardSource: 'custom', cardLink: 'https://t.me/x' };
  await setS(base);
  await mock({ hasTrack: false, playing: false });
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); };
  const call = (method, params) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Runtime.enable'); await call('Page.navigate', { url: BASE + '/toast.html' }); await call('Page.bringToFront'); await sleep(2200);
  // the card is a source of its own: a second page
  const t2 = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws2 = new WebSocket(t2.webSocketDebuggerUrl); await new Promise((r) => ws2.onopen = r);
  let id2 = 0; const pending2 = new Map();
  ws2.onmessage = (m) => { const d = JSON.parse(m.data); if (pending2.has(d.id)) { pending2.get(d.id)(d); pending2.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); };
  const call2 = (method, params) => new Promise((r) => { pending2.set(++id2, r); ws2.send(JSON.stringify({ id: id2, method, params })); });
  const ev2 = async (e) => { const r = await call2('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call2('Runtime.enable'); await call2('Page.navigate', { url: BASE + '/toast.html?only=card' }); await sleep(1500);
  await call('Page.bringToFront'); // headless runs the frames of the front page: the toast is the one that moves
  const w = async () => [await ev(`toastWhy()[0]`), await ev2(`cardWhy()[0]`)];
  const key = (cmd) => ev(`dispatchEvent(new CustomEvent('tunaToast:command', { detail: { cmd: ${JSON.stringify(cmd)} } })); 1`);
  const scene = async (n) => { for (const e of [ev, ev2]) await e(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: ${JSON.stringify(n)} } })); 1`); };
  check('no track', (await w())[0] === 'no-track', await w());
  await mock({ hasTrack: true, playing: true, title: 'W1', artist: 'A', album: 'B', durationMs: 200000, positionMs: 5000 }); await sleep(1500);
  check('a new track: shown', (await w())[0] === 'shown', await w());
  await sleep(3800);
  check('after the show: done, the track is playing', (await w())[0] === 'done', await w());
  await key('toast.pin'); await sleep(400);
  check('pinned: shown', (await w())[0] === 'shown' && (await ev('toastWhy()[1]')).includes('закреплён'), await ev('toastWhy()'));
  await key('toast.hide'); await sleep(400);
  check('hidden by hand', (await w())[0] === 'hand', await w());
  await mock({ title: 'W2' }); await sleep(900); await key('toast.hide'); await key('toast.show'); await sleep(300); await sleep(3800);
  if (await ev('pinned')) { await key('toast.pin'); await sleep(300); await sleep(3800); } // a pin shows even on a quiet scene: let it go
  await scene('Пауза'); await sleep(600);
  check('a quiet scene: for the toast and for the card, apart', JSON.stringify(await w()) === '["quiet","quiet"]', await w());
  await scene('Игра'); await sleep(300);
  await setS({ ...base, showMode: 'hotkey' }); await sleep(5000);
  check('the hotkey mode waits', (await w())[0] === 'wait', await w());
  await setS({ ...base, hideOnPause: true }); await mock({ playing: false }); await sleep(3200);
  check('a pause with «hide on pause»', (await w())[0] === 'paused', await w());
  await mock({ playing: true }); await setS(base); await sleep(1500);
  check('the card says it waits for a hotkey', (await w())[1] === 'wait', await w());
  await ev2(`cardShow('тест'); 1`); await sleep(300);
  check('the card up', (await w())[1] === 'shown', await w());
  await ev2(`cardHide('тест'); 1`);
  await setS({ ...base, cardLink: '' }); await sleep(1500);
  check('no link: no QR, said so', (await w())[1] === 'nolink', await w());
  await ev2(`cardShow('тест'); 1`); await sleep(300);
  const empty = await ev2(`[document.querySelector('.card').classList.contains('show'), cardWhy()[1], TOAST_DEFAULTS.cardLink + TOAST_DEFAULTS.cardText]`);
  check('no link: no card on air, and it asks for the link', empty[0] === false && empty[1].includes('Впишите ссылку') && empty[2] === '', empty);
  await ev2(`cardHide('тест'); 1`);
  // what is sent
  await setS(base); await sleep(1500);
  await sleep(2300);
  const posted = await (await fetch(BASE + '/api/log')).json();
  check('the state sent with the journal carries each source\'s reason and whether the scene is known', Array.isArray(posted.toast?.why) && typeof posted.toast?.sceneKnown === 'boolean' && Array.isArray(posted.card?.why), posted);
  // OBS takes the card source off air: the report must not claim it is on screen
  const air = (on) => ev2(`dispatchEvent(new CustomEvent('obsSourceActiveChanged', { detail: { active: ${on} } })); 1`);
  const cardReport = async () => (await (await fetch(BASE + '/api/log')).json()).card;
  await air(false); await sleep(2300);
  const off = await cardReport();
  check('a source off air: not reported as shown', off.on === false && off.why[0] === 'offscene', off);
  await air(true); await sleep(2300);
  const back = await cardReport();
  check('a source on air again: its own reason', back.why[0] !== 'offscene', back);
  check('no script errors', errors.length === 0, errors.slice(0, 2));
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
