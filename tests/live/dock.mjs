// the dock against srv.mjs: nothing cut from 120 px up, pause and pin are visible, a refused command says so
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799';
const port = 9347;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}dockprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await mock({ hasTrack: true, playing: false, title: 'A very long track name that does not fit', artist: 'Band', player: 'Spotify.exe', source: 'windows', version: '1.0.0', toastAgoMs: 100 });
  await fetch(BASE + '/api/log', { method: 'POST', body: JSON.stringify({ entries: [], state: { pinned: true, obs: true } }) });
  await call('Page.navigate', { url: BASE + '/dock.html' }); await sleep(2000);
  for (const [w, h] of [[120, 560], [220, 520], [400, 430]]) {
    await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(300);
    const over = await ev(`JSON.stringify([document.documentElement.scrollWidth - document.documentElement.clientWidth, [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)])`);
    check(`nothing cut at ${w} px`, over === '[0,[]]', over);
    const rows = await ev(`new Set([...document.querySelectorAll('.sp button')].map((b) => b.offsetTop)).size`);
    check(`Spotify buttons at ${w} px: ${w < 260 ? 'a column' : 'a row'}`, rows === (w < 260 ? 4 : 1), rows);
    const s = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT + 'dock-' + w + '.png', Buffer.from(s.result.data, 'base64'));
  }
  // OBS's default floating dock on a 150 % screen: no button word may break in two
  await call('Emulation.setDeviceMetricsOverride', { width: 80, height: 640, deviceScaleFactor: 1.5, mobile: false }); await sleep(300);
  const tall = await ev(`JSON.stringify([...document.querySelectorAll('button')].filter((b) => b.offsetHeight > 30).map((b) => b.textContent))`);
  check('whole words on the buttons at 80 px', tall === '[]', tall);
  const st = await ev(`JSON.stringify([document.getElementById('pin').getAttribute('aria-pressed'), document.getElementById('toggle').textContent, document.getElementById('like').disabled])`);
  check('pinned, paused and no like are visible', st === '["true","Играть",true]', st);
  await mock({ refuse: true }); await ev(`document.querySelector('[data-sp=next]').click()`); await sleep(500);
  const said = await ev(`document.getElementById('said').hidden ? '' : document.getElementById('said').textContent`);
  check('a refused command says so', said.startsWith('Spotify не выполнил'), said);
} finally { ch.kill(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
