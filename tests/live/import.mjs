// an import that does not fit is refused before anything changes; names stay apart and fit the limit
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799';
const port = 9346;
rmSync(OUT + 'presets.json', { force: true });
rmSync(OUT + 'impprof', { recursive: true, force: true });
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1600,900', `--user-data-dir=${OUT}impprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
async function tab() {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Page.navigate', { url: BASE + '/settings.html' }); await sleep(1500);
  return { ev };
}
const count = async () => (await (await fetch(BASE + '/api/presets')).json()).presets.length;
// import a generated file: n entries named `name`, `big` of them with a picture of ~0.7 MB
const imp = (t, n, { name = 'A', big = false } = {}) => t.ev(`(async () => {
  const f = new File([JSON.stringify({ format: 'tunatoast-presets', v: 1, presets: Array.from({ length: ${n} }, () => ({ name: ${JSON.stringify(name)}, settings: { bg: 'solid'${big ? ", iconData: 'data:image/png;base64,' + 'A'.repeat(699000)" : ''} } })) })], 'x.json');
  const before = JSON.stringify([USER.map((p) => p.id), S]); const t0 = performance.now();
  await importFile(f); await userQueue;
  return JSON.stringify({ ms: Math.round(performance.now() - t0), same: before === JSON.stringify([USER.map((p) => p.id), S]), have: USER.length, note: document.querySelector('.snack').hidden ? '' : document.querySelector('.snack').textContent });
})()`).then((v) => { if (typeof v === 'string' && v.startsWith('ERR')) console.log(v.slice(0, 300)); return JSON.parse(v); });
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const a = await tab();

  // many short identical entries: refused at once, nothing changes
  let r = await imp(a, 5000);
  check('5000 short identical entries are refused', r.same && r.have === 0 && /Не помещается/.test(r.note), r);
  check('and refused quickly, before the work is done', r.ms < 1500, r.ms);
  check('the server list is unchanged', (await count()) === 0, await count());
  check('the refusal says how many and how much room is left', /5000/.test(r.note) && /\d/.test(r.note.replace(/5000/g, '')), r.note);

  // identical names inside the limit: all kept, all different, fast
  r = await imp(a, 300);
  check('300 identical names are added', r.have === 300 && (await count()) === 300, r);
  check('in reasonable time', r.ms < 3000, r.ms);
  check('the names are all different', (await a.ev(`new Set(USER.map((p) => p.name.toLowerCase())).size`)) === 300, await a.ev(`new Set(USER.map((p) => p.name.toLowerCase())).size`));

  // the border by count: a file that fills the library exactly is accepted, one more is not
  const room = (await a.ev(`LIB_MAX_COUNT`)) - 300;
  r = await imp(a, room + 1);
  check('one over the count limit is refused', r.same && /Не помещается/.test(r.note), r);
  r = await imp(a, room);
  check('exactly to the limit is accepted', r.have === room + 300 && !r.same, r);
  r = await imp(a, 1);
  check('a re-import onto a full library is refused, nothing changed', r.same && r.have === room + 300, r);
  await fetch(BASE + '/api/presets', { method: 'POST', headers: { 'X-Rev': (await fetch(BASE + '/api/presets')).headers.get('x-rev') }, body: '{"presets":[]}' });
  await a.ev(`userRev = null; loadUser()`); await sleep(500);

  // the border by bytes: pictures of 0.7 MB
  r = await imp(a, 10, { big: true });
  check('ten big templates fit', r.have === 10, r);
  r = await imp(a, 10, { big: true });
  check('a re-import of the same file fits too', r.have === 20, r);
  r = await imp(a, 10, { big: true });
  check('the third time it does not: refused before anything changes', r.same && r.have === 20 && /Не помещается/.test(r.note), r);
  check('the server holds the twenty', (await count()) === 20, await count());
  await fetch(BASE + '/api/presets', { method: 'POST', headers: { 'X-Rev': (await fetch(BASE + '/api/presets')).headers.get('x-rev') }, body: '{"presets":[]}' });
  await a.ev(`userRev = null; loadUser()`); await sleep(500);

  // the limit is checked against the list the import is applied to, not the one first read
  const other = async (n) => { const g = await fetch(BASE + '/api/presets'), j = await g.json(); await fetch(BASE + '/api/presets', { method: 'POST', headers: { 'X-Rev': g.headers.get('x-rev') }, body: JSON.stringify({ ...j, presets: [...j.presets, ...Array.from({ length: n }, (_, i) => ({ id: 'o' + i + '-' + j.presets.length, name: 'Чужой ' + i + '-' + j.presets.length, settings: { bg: 'solid' } }))] }) }); };
  const max = await a.ev(`LIB_MAX_COUNT`);
  await imp(a, max - 1);
  await other(1); // another window filled the last place
  r = await imp(a, 1);
  check('an import over a list filled meanwhile is refused', (await count()) === max && /Не помещается/.test(r.note), { server: await count(), r });
  await fetch(BASE + '/api/presets', { method: 'POST', headers: { 'X-Rev': (await fetch(BASE + '/api/presets')).headers.get('x-rev') }, body: '{"presets":[]}' });
  await a.ev(`userRev = null; loadUser()`); await sleep(500);

  // the undo of an import keeps what was changed since
  await imp(a, 2, { name: 'Свежий' });
  const g = await fetch(BASE + '/api/presets'), j = await g.json();
  j.presets[0].settings.margin = 36;
  await fetch(BASE + '/api/presets', { method: 'POST', headers: { 'X-Rev': g.headers.get('x-rev') }, body: JSON.stringify(j) });
  await a.ev(`document.querySelector('.snack button').click(); userQueue`); await sleep(700);
  check('undo of an import leaves the template changed elsewhere', (await count()) === 1, await count());
  await fetch(BASE + '/api/presets', { method: 'POST', headers: { 'X-Rev': (await fetch(BASE + '/api/presets')).headers.get('x-rev') }, body: '{"presets":[]}' });
  await a.ev(`userRev = null; loadUser()`); await sleep(500);

  // names fit 40 characters with their suffix and stay different after a reload
  const long = 'Очень длинное название шаблона для проверки!!';
  r = await imp(a, 3, { name: long });
  const names = await a.ev(`JSON.stringify(USER.map((p) => p.name))`);
  const back = JSON.parse(names);
  check('every name fits 40', back.every((n) => [...n].length <= 40), back);
  await a.ev(`userRev = null; loadUser()`); await sleep(600);
  const after = JSON.parse(await a.ev(`JSON.stringify(USER.map((p) => p.name))`));
  check('after a reload the three are still three different names', new Set(after.map((n) => n.toLowerCase())).size === 3, after);

  // one limit of 100 snapshots for fields and for template switches
  const histRaw = await a.ev(`(() => { UNDO.length = 0; REDO.length = 0; for (let i = 0; i < 101; i++) usePreset(TOAST_PRESETS[i % 2].id); const u = UNDO.length;
    for (let i = 0; i < 60; i++) set({ margin: 10 + i, ...(i % 2 ? {} : {}) }); const f = UNDO.length; return JSON.stringify({ u, f }); })()`); const hist = JSON.parse(histRaw);
  check('101 template switches keep 100 snapshots', hist.u === 100, hist);
  check('then field edits stay under the same limit', hist.f <= 100, hist);
  const redo = await a.ev(`(() => { while (UNDO.length) stepHistory(UNDO, REDO); const r = REDO.length; while (REDO.length) stepHistory(REDO, UNDO); return JSON.stringify([r, UNDO.length]); })()`);
  check('undo and redo walk the same 100', redo === '[100,100]', redo);
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
