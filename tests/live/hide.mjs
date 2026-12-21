// «Спрятать» is stronger than a pin until the next track or an explicit show; a pin still shows on a quiet scene
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9351;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}hideprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const setS = (o) => fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify(o) });
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const base = { showMode: 'change', showSec: 3, enterMs: 100, exitMs: 100, hideOnPause: false, quietScenes: 'Пауза' };
  await setS(base);
  await mock({ hasTrack: true, playing: true, title: 'H1', artist: 'A', album: 'B', durationMs: 200000, positionMs: 5000 });
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Page.navigate', { url: BASE + '/toast.html' }); await call('Page.bringToFront'); await sleep(2000);
  const view = () => ev(`view`);
  const key = (cmd) => ev(`dispatchEvent(new CustomEvent('tunaToast:command', { detail: { cmd: ${JSON.stringify(cmd)} } })); 1`);
  const scene = (n) => ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: ${JSON.stringify(n)} } })); 1`);

  await key('toast.pin'); await sleep(400);
  check('a pinned toast is up', (await view()) === 'full' && (await ev('pinned')) === true, await view());
  await key('toast.hide'); await sleep(400);
  check('«hide» takes a pinned toast away', (await view()) === 'hidden', await view());
  await setS({ ...base, accent: '#ff0000' }); await sleep(1500);
  check('a colour applied after «hide»: still hidden', (await view()) === 'hidden', await view());
  await mock({ playing: false }); await sleep(900); await mock({ playing: true }); await sleep(900);
  check('a pause and a resume: still hidden', (await view()) === 'hidden', await view());
  await setS({ ...base, accent: '#00ff00', showMode: 'always' }); await sleep(1500);
  check('another change of settings, always mode: still hidden', (await view()) === 'hidden', await view());
  await mock({ title: 'H2' }); await sleep(900);
  check('the next track: the pin shows it again', (await view()) === 'full', await view());
  await key('toast.hide'); await sleep(400);
  await key('toast.show'); await sleep(400);
  check('an explicit show takes it back', (await view()) === 'full', await view());
  await key('toast.hide'); await sleep(400);
  await key('toast.pin'); await sleep(400);
  check('«pin» after «hide» is an explicit show', (await view()) === 'full' && (await ev('pinned')) === true, await view());
  await key('toast.hide'); await sleep(400);
  await key('toast.unpin'); await sleep(400);
  check('the dock box unpins a hidden toast without showing it', (await view()) === 'hidden' && (await ev('pinned')) === false, await view());
  await key('toast.unpin'); await sleep(400);
  check('a second «unpin» changes nothing', (await ev('pinned')) === false);
  await key('toast.pin'); await sleep(400);
  // a pin stays what it was on a quiet scene (the editor says so)
  await scene('Пауза'); await sleep(900);
  check('a pinned toast shows on a quiet scene', (await view()) === 'full', await view());
  await key('toast.hide'); await sleep(400); await scene('Игра'); await scene('Пауза'); await sleep(900);
  check('a hidden one stays hidden on the quiet scene', (await view()) === 'hidden', await view());
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
