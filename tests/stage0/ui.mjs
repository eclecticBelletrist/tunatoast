import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const B = 'http://127.0.0.1:8799', port = 9345;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1500,950', `--user-data-dir=${OUT}prof-ui`, 'about:blank'], { stdio: 'ignore' });
const bail = setTimeout(() => { console.log('FAIL timeout'); ch.kill(); process.exit(1); }, 90000);
let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(t.find(x => x.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0, errors = [];
const waiters = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data);
  if (m.id && waiters.has(m.id)) { waiters.get(m.id)(m.result); waiters.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error ' + m.params.args.map(a => a.value).join(' ')); };
const call = (method, params = {}) => new Promise(r => { const i = ++id; waiters.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.value;
await call('Runtime.enable'); await call('Page.enable');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };

await fetch(B + '/api/settings', { method: 'POST', body: '{}' });
await fetch(B + '/mock?' + encodeURIComponent(JSON.stringify({ hasTrack: true, playing: true, title: 'Song', artist: 'Band', durationMs: 200000, positionMs: 1000, player: 'Spotify.exe', version: '1.0.0', toastAgoMs: 500 })));
// settings
await call('Page.navigate', { url: B + '/settings.html' });
for (let i = 0; i < 40; i++) { await sleep(300); if (await ev("document.querySelectorAll('.sec').length > 5")) break; }
await sleep(800);
const secs = "[...document.querySelectorAll('.sec')].filter(e => !e.hidden && e.offsetParent !== null).map(e => e.querySelector('h2').textContent)";
let simple = await ev(secs); console.log('simple sections:', JSON.stringify(simple));
ok(simple.join('|') === '1. Шаблон|2. Откуда выезжает|3. Когда показывать|4. Внешний вид|Карточка с QR', 'simple mode shows the steps, the look and the card');
const rowsSimple = await ev("[...document.querySelectorAll('.sec')].filter(e => !e.hidden).map(e => e.querySelectorAll('.row:not([hidden])').length)");
console.log('visible rows per simple section:', JSON.stringify(rowsSimple));
await ev("document.querySelector('[data-expert=\"1\"]').click()"); await sleep(400);
let all = await ev(secs); ok(all.length >= 12 && !all.includes('Внешний вид'), `expert shows all (${all.length}), no steps`);
await ev("document.querySelector('[data-expert=\"0\"]').click()"); await sleep(300);
ok((await ev(secs)).length === 5, 'back to simple');
ok(await ev("document.getElementById('health').textContent.includes('Spotify')"), 'health line: ' + await ev("document.getElementById('health').textContent"));
ok(await ev("!!document.querySelector('.src .url') && !!document.querySelector('.src a.tile[href*=\"layer-name\"]')"), 'address chip and drag tile present');
await call('Page.captureScreenshot', {}).then(r => import('node:fs').then(fs => fs.writeFileSync(OUT + 'settings-simple.png', Buffer.from(r.data, 'base64'))));
ok(errors.length === 0, 'settings: no JS errors ' + errors.join(' | ')); errors = [];

// dock
await call('Page.navigate', { url: B + '/dock.html' }); await sleep(2500);
ok((await ev("document.getElementById('title').textContent")) === 'Song', 'dock shows the track');
ok(await ev("document.getElementById('l-spotify').hidden"), 'dock: nothing to say about a Spotify that is found');
ok(await ev("document.getElementById('l-toast').textContent.startsWith('Тост:')"), 'dock: the toast in OBS is heard');
ok(errors.length === 0, 'dock: no JS errors ' + errors.join(' | ')); errors = [];
await call('Page.captureScreenshot', {}).then(r => import('node:fs').then(fs => fs.writeFileSync(OUT + 'dock.png', Buffer.from(r.data, 'base64'))));

// toast takes a command from the poll
await fetch(B + '/api/settings', { method: 'POST', body: JSON.stringify({ showMode: 'always' }) });
await call('Page.navigate', { url: B + '/toast.html' }); await sleep(2500);
const view = () => ev("typeof view !== 'undefined' ? view : 'n/a'");
const v0 = await view();
await fetch(B + '/mock?' + encodeURIComponent(JSON.stringify({ cmd: { n: 1, cmd: 'toast.hide' } }))); await sleep(1500);
const v1 = await view();
ok(v0 !== 'hidden' && v1 === 'hidden', `toast hides on dock command (${v0} -> ${v1})`);
await fetch(B + '/mock?' + encodeURIComponent(JSON.stringify({ cmd: { n: 2, cmd: 'toast.show' } }))); await sleep(1500);
ok((await view()) !== 'hidden', 'toast shows again on the next command');
// a reload must not replay the last command
await fetch(B + '/mock?' + encodeURIComponent(JSON.stringify({ cmd: { n: 3, cmd: 'toast.hide' } }))); await sleep(1500);
await call('Page.navigate', { url: B + '/toast.html' }); await sleep(2500);
ok((await view()) !== 'hidden', 'reload does not replay the old command');
ok(errors.length === 0, 'toast: no JS errors ' + errors.join(' | '));
console.log(fails ? `${fails} FAILED` : 'all passed');
clearTimeout(bail); ws.close(); ch.kill(); process.exit(fails ? 1 : 0);
