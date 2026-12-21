// the status line names what changes on air against the last text known to be on the server; no dialog; honest when the base is unknown
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799', port = 9359;
rmSync(OUT + 'onairprof', { recursive: true, force: true });
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1600,900', `--user-data-dir=${OUT}onairprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
async function tab() {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Runtime.enable'); await call('Page.navigate', { url: BASE + '/settings.html' }); await sleep(1800);
  return { ev, call, errors, status: () => ev(`document.getElementById('status').textContent`) };
}
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ hideAds: true, quietScenes: 'Начало, Перерыв', cardSource: 'custom', cardLink: 'https://t.me/tuna' }) });
  const a = await tab();
  const plain = 'Есть несохранённые изменения';
  await a.ev(`set({ accent: '#ff0000' })`);
  check('only a colour: nothing about air', (await a.status()) === plain, await a.status());
  await a.ev(`set({ hideAds: false })`);
  check('ads: shown on air from now', /В эфире изменится: реклама Spotify: показывать/.test(await a.status()), await a.status());
  await a.ev(`set({ quietScenes: 'Начало' })`);
  check('quiet scenes: the lists both', /тихие сцены: Начало, Перерыв → Начало/.test(await a.status()), await a.status());
  await a.ev(`set({ cardLink: 'https://example.com/x?y=1' })`);
  check('the QR domain: before and after', /QR ведёт: t\.me → example\.com/.test(await a.status()), await a.status());
  await a.ev(`set({ cardLink: 'https://t.me/another?private=123' })`);
  check('same host, new destination without exposing query', /ссылка QR на t\.me/.test(await a.status()) && !/private/.test(await a.status()), await a.status());
  await a.ev(`set({ cardSource: 'track' })`);
  check('a Spotify source for the QR', /QR ведёт: t\.me → Spotify \(трек\)/.test(await a.status()), await a.status());
  await a.ev(`set({ cardSource: 'custom', cardLink: 'https://t.me/tuna' })`);
  check('the QR back: no word on it', !/QR ведёт/.test(await a.status()), await a.status());
  // undo to the base: nothing differs
  await a.ev(`set({ hideAds: true, quietScenes: 'Начало, Перерыв' })`);
  check('everything back as it is on the server: the plain line again', (await a.status()) === plain, await a.status());
  check('no dialog was opened by any of it', (await a.ev(`!document.querySelector('dialog[open]')`)) === true);
  // spaces round a list's names are not a change
  await a.ev(`set({ quietScenes: ' Начало ,Перерыв ' })`);
  check('spaces in the list are not a change', (await a.status()) === plain, await a.status());
  // after a save the base moves
  await a.ev(`set({ hideAds: false }); save()`); await sleep(700);
  check('saved: the line says so', /^Сохранено/.test(await a.status()), await a.status());
  await a.ev(`set({ hideAds: true })`);
  check('the base is now the saved one: ads back is a change', /реклама Spotify: не показывать/.test(await a.status()), await a.status());
  await a.ev(`set({ hideAds: false })`);
  check('back to the saved one: clean', (await a.status()) === '' && !await a.ev('dirty'), await a.status());

  // a delayed answer while editing: what was edited meanwhile is compared with the saved one
  await mock({ settingsDelay: 900 });
  await a.ev(`set({ quietScenes: 'Игра' }); save()`); await sleep(200);
  await a.ev(`set({ hideAds: true })`); await sleep(1500);
  check('the answer came after more edits: the line compares with the saved text', /реклама Spotify: не показывать/.test(await a.status()) && !/тихие сцены/.test(await a.status()), await a.status());
  await mock({ settingsDelay: 0 });
  await a.ev(`save()`); await sleep(700);

  // a lost answer: the base is not known
  await mock({ settingsDrop: true, settingsFail: true });
  await a.ev(`set({ hideAds: false }); save()`); await sleep(900);
  await a.ev(`set({ quietScenes: 'Z' })`);
  check('a lost answer: no false comparison', /Что сейчас в OBS, неизвестно/.test(await a.status()) && !/тихие сцены/.test(await a.status()), await a.status());
  await mock({ settingsDrop: false, settingsFail: false });
  await a.ev(`save()`); await sleep(900);
  check('after the check the base is known again', !(await a.ev(`stopped`)), await a.status());
  await a.ev(`set({ quietScenes: 'Y' })`);
  check('and the line compares again', /тихие сцены: Z → Y/.test(await a.status()), await a.status());

  // a conflict leaves the base unknown too
  await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ hideAds: true, quietScenes: 'Other window' }) });
  await a.ev(`set({ margin: 61 }); save()`); await sleep(1000);
  await a.ev(`set({ margin: 62 })`);
  check('a conflict: the line does not compare with a stale base', /Что сейчас в OBS, неизвестно/.test(await a.status()), await a.status());
  check('no script errors', a.errors.length === 0, a.errors.slice(0, 2));
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
