// shared by the visual tests: arguments and a CDP client
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=') || '1']; }));

// --cdp=http://127.0.0.1:9222 attaches to OBS or Edge; without it a headless Chromium on this PC is started
export async function page(match, url) {
  let base = args.cdp, child;
  if (!base) {
    const port = 9360 + Math.floor(Math.random() * 30);
    base = `http://127.0.0.1:${port}`;
    child = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(tmpdir() + '/ttperf-')}`, '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
  }
  let list;
  for (let i = 0; i < 60 && !list; i++) { try { list = await (await fetch(base + '/json')).json(); } catch { await sleep(200); } }
  if (!list) throw new Error('no debugging port at ' + base);
  const t = list.find((x) => x.type === 'page' && x.url.includes(match)) || (child && list.find((x) => x.type === 'page'));
  if (!t) throw new Error(`no page with «${match}» among: ${list.map((x) => x.url).join(', ')}`);
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const call = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, (d) => (d.error ? no(new Error(method + ': ' + d.error.message)) : ok(d.result))); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => { const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || expression); return r.result.value; };
  if (child || !t.url.includes(match)) { await call('Page.navigate', { url }); await sleep(2000); }
  await call('Performance.enable');
  const metrics = async () => Object.fromEntries((await call('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const close = () => { ws.close(); child?.kill(); };
  return { call, ev, metrics, close };
}

