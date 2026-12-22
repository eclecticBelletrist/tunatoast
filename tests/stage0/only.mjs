// what the page shows for each address of tests/stage0/only-urls.txt (buttons.lua reads the same table for the Lua side), and as a local file
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { ROOT, OUT } from '../out.mjs';
const BASE = 'http://127.0.0.1:8799', port = 9344;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}prof-only`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, got, want) => { const ok = got === want; if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + ' -> ' + got + (ok ? '' : ' want ' + want)); };
try {
  let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  const ws = new WebSocket(t.find((x) => x.type === 'page').webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); pend.get(d.id)?.(d.result); };
  const call = (method, params = {}) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => (await call('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
  const open = async (url) => {
    await call('Page.navigate', { url });
    for (let i = 0; i < 40; i++) { await sleep(100); if (await ev(`location.href === ${JSON.stringify(new URL(url).href)} && typeof ONLY === 'string'`)) break; }
  };
  const part = () => ev(`document.documentElement.classList.contains('only-card') ? 'card' : document.documentElement.classList.contains('only-toast') ? 'toast' : 'both'`);
  for (const line of readFileSync(ROOT + '/tests/stage0/only-urls.txt', 'utf8').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [want, url] = line.split('\t'), u = new URL(url);
    await open(BASE + u.pathname + u.search + u.hash);
    check(url, await part(), want === 'card' ? 'card' : 'toast'); // in a live page no «only» is the toast
  }
  await open(BASE + '/toast.html?demo'); check('?demo shows both', await part(), 'both');
  await open('file://' + ROOT + '/toast.html'); check('a local file in a browser is the demo', await ev('DEMO'), true);
  await call('Page.enable'); await call('Page.addScriptToEvaluateOnNewDocument', { source: 'window.obsstudio = { pluginVersion: "2.24" };' });
  await open('file://' + ROOT + '/toast.html?x'); check('a local file in OBS is not the demo', await ev('DEMO'), false);
} catch (e) { console.log('FAIL exception', e); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
