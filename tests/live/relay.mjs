// commands that reach the toast page: from the script through the file on OBS 28, from the dock through the server
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9349;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}relayprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const setS = (o) => fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify(o) });
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
async function tab(obs) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Page.enable');
  if (obs) await call('Page.addScriptToEvaluateOnNewDocument', { source: 'window.obsstudio = { pluginVersion: "2.24", getStatus() {} };' });
  const from = Date.now();
  await call('Page.navigate', { url: BASE + '/toast.html' }); await call('Page.bringToFront'); await sleep(1500);
  return { ev, from, close: () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`) };
}
// what this page ran from the script or the dock, from the journal the page sends to the server every 2 s
const ran = async (t, from) => { await sleep(2300); return (await (await fetch(BASE + '/api/log')).json()).entries.filter((e) => e.t >= t.from && /команда «/.test(e.msg) && !/card\.peek/.test(e.msg)).map((e) => e.msg.match(/«(.+?)» \((.+?)\)/).slice(1).join('/')); };
const relay = (cmds) => mock({ script: cmds === null ? null : { v: 1, state: { scene: 'S', card: false }, cmds } });
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  await setS({ showMode: 'hotkey', showSec: 5 });
  await mock({ hasTrack: true, playing: true, title: 'T', artist: 'A', album: 'B', durationMs: 200000, positionMs: 5000, script: null, cmd: null, cmds: [] });
  const old = (n, cmd, id, ago = 4000) => ({ n, cmd, id, t: Date.now() - ago });
  const fresh = (n, cmd, id, ahead = 0) => ({ n, cmd, id, t: Date.now() + ahead });

  // ---- the script's press queue on OBS 28 to 29.0
  await relay([old(9000001, 'toast.show', 'a-1')]);
  let t = await tab(true);
  check('a press made before the page opened is not run at its first look', (await ran(t)).length === 0, await ran(t));
  await t.close(); await relay(null);

  t = await tab(true);                                   // the first reply has no file at all
  await relay([old(9000001, 'toast.show', 'a-1')]); await sleep(1500);
  check('an empty first reply, then the old queue: not run', (await ran(t)).length === 0, await ran(t));
  await relay([old(9000001, 'toast.show', 'a-1'), fresh(9000002, 'card.show', 'a-2')]); await sleep(1300);
  let r = await ran(t);
  check('and a real press in the same batch runs, once', r.length === 1 && r[0] === 'card.show/хоткей', r);
  await sleep(1500);
  check('later polls of the same file do not repeat it', (await ran(t)).length === 1, await ran(t));
  // several new presses between two polls
  await relay([fresh(9000002, 'card.show', 'a-2'), fresh(9000003, 'toast.show', 'a-3'), fresh(9000004, 'card.hide', 'a-4')]); await sleep(1300);
  r = await ran(t);
  check('several new presses in one batch all run, each once', JSON.stringify(r) === JSON.stringify(['card.show/хоткей', 'toast.show/хоткей', 'card.hide/хоткей']), r);
  // the script was reloaded: new ids, counters that begin again below the old ones
  await relay([fresh(5, 'toast.hide', 'b-1')]); await sleep(1300);
  r = await ran(t);
  check('a reloaded script with a smaller counter: its press runs', r.length === 4 && r[3] === 'toast.hide/хоткей', r);
  await relay([fresh(5, 'toast.hide', 'b-1'), fresh(5, 'toast.show', 'b-2')]); await sleep(1300);
  r = await ran(t);
  check('and an equal counter with a new id runs too', r.length === 5 && r[4] === 'toast.show/хоткей', r);
  await t.close(); await relay(null);

  // a real press that the page's first look finds already in the file (the page was starting when it was made)
  t = await tab(true); await relay(null);
  const start = await t.ev(`pageStart`);
  await relay([{ n: 1, cmd: 'card.show', id: 'c-1', t: start + 200 }]); await sleep(1300);
  r = await ran(t);
  check('a press just after the page began runs once', r.length === 1 && r[0] === 'card.show/хоткей', r);
  await t.close(); await relay(null);

  // ---- the dock, through the server: a counter that restarts, with a generation of the server beside it
  await mock({ gen: 'G1', cmd: { n: 5, cmd: 'card.hide' }, cmds: [{ n: 5, cmd: 'card.hide' }] });
  t = await tab(false);
  check('dock: what was pressed before the page opened is not run', (await ran(t)).length === 0, await ran(t));
  await mock({ gen: 'G1', cmd: { n: 6, cmd: 'card.show' }, cmds: [{ n: 5, cmd: 'card.hide' }, { n: 6, cmd: 'card.show' }] }); await sleep(900);
  r = await ran(t);
  check('dock: a new press runs', r.length === 1 && r[0] === 'card.show/пульт', r);
  await mock({ gen: 'G2', cmd: { n: 2, cmd: 'toast.show' }, cmds: [{ n: 1, cmd: 'card.hide' }, { n: 2, cmd: 'toast.show' }] }); await sleep(900);
  r = await ran(t);
  check('dock: a restarted server with a smaller counter: the whole batch runs', r.length === 3 && r[1] === 'card.hide/пульт' && r[2] === 'toast.show/пульт', r);
  await mock({ gen: 'G3', cmd: { n: 2, cmd: 'card.show' }, cmds: [{ n: 2, cmd: 'card.show' }] }); await sleep(900);
  r = await ran(t);
  check('dock: a restarted server with an equal counter: its press runs', r.length === 4 && r[3] === 'card.show/пульт', r);
  await mock({ gen: 'G3' }); await sleep(900);
  check('dock: nothing repeats', (await ran(t)).length === 4, await ran(t));
  await t.close();

  // the script goes silent: the page keeps what it was told (no blind timer brings the built-in card back) and says the news is old
  await relay(null);
  t = await tab(true);
  const toastState = async () => (await (await fetch(BASE + '/api/log')).json()).toast;
  await t.ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: 'A', card: true } })); 1`); await sleep(2300);
  check('a scene with a card source of its own: the built-in card is away', (await t.ev(`document.querySelector('#card').hidden`)) === true);
  check('and the page says the script is heard', (await toastState())?.script === true, await toastState());
  await sleep(8500);
  check('the script falls silent: the card is not brought back by a timer', (await t.ev(`document.querySelector('#card').hidden`)) === true);
  check('and the page says its news of the script is old', (await toastState())?.script === false, await toastState());
  await t.ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: 'B', card: false } })); 1`); await sleep(2300);
  check('the script is back: the card returns with its word', (await t.ev(`document.querySelector('#card').hidden`)) === false);
  check('and the page hears it again', (await toastState())?.script === true, await toastState());
  await t.close();
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
