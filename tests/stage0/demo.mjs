import { ROOT, OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const port = 9344;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}prof-demo`, 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(t.find(x => x.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const call = (method, params) => new Promise(r => { const i = ++id; ws.addEventListener('message', function f(e) { const m = JSON.parse(e.data); if (m.id === i) { ws.removeEventListener('message', f); r(m.result); } }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await call('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
const U = 'file://' + ROOT + '/toast.html';
await call('Page.navigate', { url: U }); await sleep(2500);
console.log('file in browser: DEMO =', await ev('DEMO'));
await call('Page.enable', {}); await call('Page.addScriptToEvaluateOnNewDocument', { source: 'window.obsstudio = { pluginVersion: "2.24" };' });
await call('Page.navigate', { url: U }); await sleep(2500);
console.log('file in OBS:     obsstudio =', await ev('!!window.obsstudio'), 'DEMO =', await ev('DEMO'), '| visible text:', JSON.stringify(await ev("document.getElementById('toast').innerText.slice(0,40)")));
ws.close(); ch.kill(); process.exit(0);
