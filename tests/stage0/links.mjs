import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const B = 'http://127.0.0.1:8799', port = 9342;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}prof-links`, 'about:blank'], { stdio: 'ignore' });
let res = 1;
try {
  await fetch(B + '/api/settings', { method: 'POST', body: JSON.stringify({ cardSource: 'album', showMode: 'always' }) });
  await fetch(B + '/mock?' + encodeURIComponent(JSON.stringify({ hasTrack: true, playing: true, title: 'T', artist: 'A', durationMs: 200000, positionMs: 0, links: { track: 'https://open.spotify.com/track/X', album: 'https://open.spotify.com/album/Y' } })));
  let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  const ws = new WebSocket(t.find(x => x.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const call = (method, params) => new Promise(r => { const i = ++id; ws.addEventListener('message', function f(e) { const m = JSON.parse(e.data); if (m.id === i) { ws.removeEventListener('message', f); r(m.result); } }); ws.send(JSON.stringify({ id: i, method, params })); });
  await call('Page.navigate', { url: B + '/toast.html' }); await sleep(3000);
  const r = await call('Runtime.evaluate', { expression: 'cardLink()', returnByValue: true });
  console.log('cardLink =', r.result.value);
  res = r.result.value === 'https://open.spotify.com/album/Y' ? 0 : 1;
  console.log(res ? 'FAIL links' : 'ok   links reach the card');
  ws.close();
} finally { ch.kill(); }
process.exit(res);
