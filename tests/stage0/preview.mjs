import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const URL_ = process.argv[2], port = 9343;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}prof-${Date.now()}`, 'about:blank'], { stdio: 'ignore' });
const kill = setTimeout(() => { console.log('FAIL timeout'); ch.kill(); process.exit(1); }, 45000);
let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(t.find(x => x.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const call = (method, params) => new Promise(r => { const i = ++id; ws.addEventListener('message', function f(e) { const m = JSON.parse(e.data); if (m.id === i) { ws.removeEventListener('message', f); r(m.result); } }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await call('Runtime.evaluate', { expression, returnByValue: true })).result;
await call('Page.navigate', { url: URL_ });
for (let i = 0; i < 30; i++) { await sleep(500); if ((await ev("typeof set === 'function' && !!document.getElementById('preview')")).value) break; }
await sleep(3000);
const tree = await call('Page.getFrameTree', {});
const fid = tree.frameTree.childFrames[0].frame.id;
const world = await call('Page.createIsolatedWorld', { frameId: fid });
const w = async () => (await call('Runtime.evaluate', { expression: "Math.round(document.getElementById('toast').getBoundingClientRect().width)", contextId: world.executionContextId, returnByValue: true })).result.value;
await ev('set({ width: 300, fit: "fixed" })'); await sleep(1200); const a = await w();
await ev('set({ width: 640, fit: "fixed" })'); await sleep(1200); const b = await w();
const ok = b > a + 100;
console.log((ok ? 'ok   ' : 'FAIL ') + `preview width follows settings (${a} -> ${b}): ` + URL_);
clearTimeout(kill); ws.close(); ch.kill(); process.exit(ok ? 0 : 1);
