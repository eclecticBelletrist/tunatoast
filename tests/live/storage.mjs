// the editor starts and saves with the browser's storage denied, full or holding junk; in file mode «unsaved» ends only on a real save
import { OUT, ROOT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9348;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--allow-file-access-from-files', `--user-data-dir=${OUT}storprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
async function tab(url, before) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Runtime.enable'); await call('Page.enable');
  if (before) await call('Page.addScriptToEvaluateOnNewDocument', { source: before });
  await call('Page.navigate', { url }); await sleep(1800);
  return { ev, errors, close: () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`) };
}
const server = async () => (await (await fetch(BASE + '/api/settings')).text());
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const cases = [
    ['access denied', `Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });`],
    ['a broken folded list', `try { localStorage.clear(); } catch {} localStorage.setItem('tunatoast:folded', '{oops'); localStorage.setItem('tunatoast:zoom', 'abc'); localStorage.setItem('tunatoast:focus', 'nonsense');`],
    ['a folded list of the wrong kind', `try { localStorage.clear(); } catch {} localStorage.setItem('tunatoast:folded', '5');`],
    ['a full storage', `try { localStorage.clear(); } catch {} Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };`],
  ];
  let n = 0;
  for (const [name, src] of cases) {
    const t = await tab(BASE + '/settings.html', src);
    check(`${name}: the editor starts`, (await t.ev(`typeof S === 'object' && 'bg' in S && document.getElementById('inspector').children.length > 0`)) === true, [await t.ev(`typeof S`), t.errors.slice(0, 2)]);
    await t.ev(`set({ margin: ${70 + n} }); save()`); await sleep(700);
    check(`${name}: the settings are saved to the server`, JSON.parse(await server()).margin === 70 + n, await server().then((x) => x.slice(0, 60)));
    check(`${name}: and the editor is clean`, (await t.ev(`dirty`)) === false, await t.ev(`document.getElementById('status').textContent`));
    check(`${name}: no script errors`, t.errors.length === 0, t.errors.slice(0, 2));
    await t.ev(`document.querySelector('[data-expert="1"]').click(); 1`); await sleep(200);
    check(`${name}: the mode switch works`, (await t.ev(`EXPERT`)) === true, await t.ev(`EXPERT`));
    await t.close(); n++;
  }
  // file mode: the document lives in the browser's storage, so a refused write is a failed save
  const f = await tab('file://' + ROOT + '/settings.html', `Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };`);
  await f.ev(`set({ margin: 10 }); save()`); await sleep(500);
  check('file mode, storage refuses: the change stays unsaved', (await f.ev(`dirty`)) === true && /Не сохранилось/.test(await f.ev(`document.getElementById('status').textContent`)), await f.ev(`document.getElementById('status').textContent`));
  await f.close();
  const g = await tab('file://' + ROOT + '/settings.html');
  await g.ev(`set({ margin: 11 }); 0`);
  check('file mode: an edit is unsaved', (await g.ev(`dirty`)) === true);
  await g.ev(`save()`); await sleep(500);
  check('file mode: a real save clears it', (await g.ev(`dirty`)) === false && /Сохранено/.test(await g.ev(`document.getElementById('status').textContent`)), await g.ev(`document.getElementById('status').textContent`));
  check('file mode: no script errors', g.errors.length === 0, g.errors.slice(0, 2));
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
