// a template changed elsewhere meanwhile: the other window's rename, delete and look survive, nothing is overwritten silently
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799';
const port = 9344;
rmSync(OUT + 'presets.json', { force: true });
rmSync(OUT + 'tplprof', { recursive: true, force: true });
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1600,900', `--user-data-dir=${OUT}tplprof`, 'about:blank'], { stdio: 'ignore' });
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
const list = async () => (await (await fetch(BASE + '/api/presets')).json()).presets;
// another browser: reads the list and writes it back changed
async function elsewhere(fn) {
  const r = await fetch(BASE + '/api/presets'), rev = r.headers.get('x-rev'), j = await r.json();
  const out = { ...j, presets: fn(j.presets) };
  const w = await fetch(BASE + '/api/presets', { method: 'POST', headers: { 'X-Rev': rev }, body: JSON.stringify(out) });
  if (!w.ok) throw new Error('other write ' + w.status);
}
const add = (t, name) => t.ev(`(async () => { await changeUser(putUser({ id: ${JSON.stringify('t-' + name)}, name: ${JSON.stringify(name)}, settings: snapshot() })); })()`);
const upd = (t, id) => t.ev(`(async () => { await updateUser(USER.find((x) => x.id === ${JSON.stringify(id)})); await userQueue; })()`);
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const a = await tab();

  // renamed elsewhere, the look changed here: both survive
  await add(a, 'Альфа');
  await elsewhere((l) => l.map((p) => (p.id === 't-Альфа' ? { ...p, name: 'Бета' } : p)));
  await a.ev(`set({ margin: 91 }); 0`);
  await upd(a, 't-Альфа');
  let l = await list();
  check('look update keeps the rename made elsewhere', l.length === 1 && l[0].name === 'Бета' && l[0].settings.margin === 91, l.map((p) => [p.name, p.settings.margin]));

  // deleted elsewhere: not brought back, a copy is offered
  await elsewhere((l) => l.filter((p) => p.id !== 't-Альфа'));
  await a.ev(`set({ margin: 92 }); 0`);
  await upd(a, 't-Альфа');
  check('a template deleted elsewhere is not resurrected', (await list()).length === 0, await list());
  const said = await a.ev(`document.querySelector('.snack').hidden ? '' : document.querySelector('.snack').textContent`);
  check('the editor offers a copy', /удалён в другом окне/.test(said) && /Сохранить копией/.test(said), said);
  await a.ev(`document.querySelector('.snack button').click(); userQueue`); await sleep(500);
  l = await list();
  check('the copy is saved on request with the look it had', l.length === 1 && l[0].settings.margin === 92, l.map((p) => [p.name, p.settings.margin]));

  // both changed the look: the other one stays, mine is kept as a copy
  const id1 = l[0].id;
  await elsewhere((l) => l.map((p) => (p.id === id1 ? { ...p, settings: { ...p.settings, margin: 33 } } : p)));
  await a.ev(`set({ margin: 77 }); 0`);
  await upd(a, id1);
  l = await list();
  check('incompatible looks: the other window\'s one is kept', l.find((p) => p.id === id1)?.settings.margin === 33, l.map((p) => [p.name, p.settings.margin]));
  check('incompatible looks: mine is saved as a copy', l.length === 2 && l.some((p) => p.id !== id1 && p.settings.margin === 77), l.map((p) => [p.name, p.settings.margin]));

  // independent templates: both sides survive
  await elsewhere((l) => [...l, { id: 'x1', name: 'Чужой', settings: l[0].settings }]);
  await a.ev(`set({ margin: 55 }); 0`);
  await upd(a, id1);
  l = await list();
  check('different ids are independent', l.some((p) => p.id === 'x1') && l.find((p) => p.id === id1)?.settings.margin === 55, l.map((p) => [p.id, p.settings.margin]));

  // undo: the update is taken back, a rename made elsewhere since stays
  await elsewhere((l) => l.map((p) => (p.id === id1 ? { ...p, name: 'Переименован' } : p)));
  await a.ev(`document.querySelector('.snack button').click(); userQueue`); await sleep(700);
  l = await list();
  check('undo keeps a rename made elsewhere', l.find((p) => p.id === id1)?.name === 'Переименован' && l.find((p) => p.id === id1)?.settings.margin !== 55, l.map((p) => [p.name, p.settings.margin]));

  // undo after the look was changed elsewhere: not applied, said so
  await a.ev(`set({ margin: 66 }); 0`);
  await upd(a, id1);
  await elsewhere((l) => l.map((p) => (p.id === id1 ? { ...p, settings: { ...p.settings, margin: 11 } } : p)));
  await a.ev(`document.querySelector('.snack button').click(); userQueue`); await sleep(700);
  l = await list();
  check('undo over a look changed elsewhere does not overwrite it', l.find((p) => p.id === id1)?.settings.margin === 11, l.map((p) => [p.name, p.settings.margin]));
  const said2 = await a.ev(`document.querySelector('.snack').textContent`);
  check('and says so', /отмена не применена/.test(said2), said2);

  // the copy that did not save is not called saved, and it can be tried again
  const snackText = () => a.ev(`document.querySelector('.snack').hidden ? '' : document.querySelector('.snack').textContent`);
  const only = async (name, margin) => { await elsewhere(() => []); await a.ev(`(async () => { userRev = null; await loadUser(); })()`); await a.ev(`set({ margin: ${margin} }); 0`); await add(a, name); return 't-' + name; };
  let t = await only('Копия', 10);
  await elsewhere((l) => l.map((p) => ({ ...p, settings: { ...p.settings, margin: 33 } })));
  await a.ev(`set({ margin: 71 }); 0`);
  await fetch(BASE + '/mock?' + encodeURIComponent('{"presetsFailIn":3}')); // the stale write, the re-read one, then the copy
  await upd(a, t); await sleep(500);
  let said3 = await snackText();
  check('a failed copy is not reported as saved', !/сохранён копией/.test(said3) && /не сохранил/i.test(said3) && /Сохранить копией/.test(said3), said3);
  check('nothing of mine is on the server yet', (await list()).every((p) => p.settings.margin !== 71), await list());
  await a.ev(`document.querySelector('.snack button').click(); userQueue`); await sleep(600);
  check('the same work can be saved again', (await list()).some((p) => p.settings.margin === 71), (await list()).map((p) => p.settings.margin));

  // delete and rename over a change made elsewhere
  t = await only('Удаляемый', 10);
  await elsewhere((l) => l.map((p) => ({ ...p, settings: { ...p.settings, margin: 34 } })));
  await a.ev(`(async () => { await removeUser(USER.find((x) => x.id === '${t}')); })()`); await sleep(500);
  l = await list();
  check('a template changed elsewhere is not deleted on the first press', l.length === 1 && l[0].settings.margin === 34, l);
  check('and says so', /не удалён/.test(await snackText()), await snackText());
  await a.ev(`(async () => { await removeUser(USER.find((x) => x.id === '${t}')); })()`); await sleep(500);
  check('pressed again with the fresh one in view, it is deleted', (await list()).length === 0, await list());
  const rename = (id, name) => a.ev(`(() => { const p = USER.find((x) => x.id === '${id}'); openDrawer(); const w = pmine.querySelector('.pc[data-id="${id}"]'); renameStart(w, p); const i = w.querySelector('input'); i.value = '${name}'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); })()`);
  t = await only('Имя', 10);
  await elsewhere((l) => l.map((p) => ({ ...p, name: 'Их имя' })));
  await rename(t, 'Моё имя'); await sleep(700);
  check('a rename made elsewhere is not overwritten', (await list())[0]?.name === 'Их имя', (await list()).map((p) => p.name));
  check('and says so', /не записан/.test(await snackText()), await snackText());
  t = await only('Вид', 10);
  await elsewhere((l) => l.map((p) => ({ ...p, settings: { ...p.settings, margin: 35 } })));
  await rename(t, 'Новое'); await sleep(700);
  l = await list();
  check('an independent change of the look is merged with my rename', l[0]?.name === 'Новое' && l[0]?.settings.margin === 35, l.map((p) => [p.name, p.settings.margin]));
  t = await only('Пропавший', 10);
  await elsewhere(() => []);
  await rename(t, 'Ещё'); await sleep(700);
  check('a rename of a deleted template does not bring it back', (await list()).length === 0 && /удалён/.test(await snackText()), await snackText());
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
