// TOAST_RANGES (presets.js) against the editor's own controls: what a control offers must be what the toast and the editor accept
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799', port = 9366;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}rangesprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = [];
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await call('Page.navigate', { url: BASE + '/settings.html' }); await sleep(2000);
  const r = await call('Runtime.evaluate', { returnByValue: true, expression: `(() => {
    const out = [], seen = new Set();
    (function walk(x) {
      if (!x || typeof x !== 'object' || seen.has(x)) return;
      seen.add(x);
      if (x.t === 'num' && x.key) {
        const r = TOAST_RANGES[x.key];
        if (!r || x.min < r[0] || x.max > r[1]) out.push(x.key + ': control ' + x.min + '…' + x.max + ', table ' + r);
      }
      Object.values(x).forEach(walk);
    })([SECTIONS, STEPS]);
    for (const p of TOAST_PRESETS) for (const k in TOAST_RANGES) if (k in p.settings && TOAST_NORMALIZE(p.settings)[k] !== p.settings[k]) out.push('template ' + p.id + ': ' + k + ' ' + p.settings[k]);
    return out;
  })()` });
  bad = r.result.result.value ?? ['the page did not answer'];
} finally { ch.kill(); }
for (const b of bad) console.log('FAIL ' + b);
console.log(bad.length ? `${bad.length} failed` : 'all passed');
process.exit(bad.length ? 1 : 0);
