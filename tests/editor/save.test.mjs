// the editor's save against srv.mjs with settings revisions: a draft keeps the revision it is based on, one press saves one snapshot
import { OUT } from '../out.mjs';
import { chromium, mock as startMock, editorReady } from '../lib.mjs';
const BASE = (await startMock()).base;
const ch = await chromium('--window-size=1600,900'), port = ch.port;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
async function tab() {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Page.navigate', { url: BASE + '/settings.html' }); await editorReady(ev);
  return { ev, call, close: () => fetch(`http://127.0.0.1:${port}/json/close/${t.id}`) };
}
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const posts = async () => (await (await fetch(BASE + '/mockstate')).json()).posts;
const server = async () => JSON.parse(await (await fetch(BASE + '/api/settings')).text());
const statusOf = (t) => t.ev(`document.getElementById('status').textContent`);
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }

  // ---- a sleeping draft keeps the revision it grew from
  await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ cardLink: 'start' }) });
  const a = await tab();           // A: opened first
  const b = await tab();           // B: opened later, A goes to sleep
  await a.ev(`set({ resumeSec: 77 })`);                    // A has a draft
  await b.ev(`set({ showSec: 33 }); save()`); await sleep(500);   // B applies another field
  check('setup: B saved', (await server()).showSec === 33, await server());
  await a.ev(`nap.hidden ? 'awake' : (nap.querySelector('button').click(), 'woken')`); await sleep(1500);
  await a.ev(`save()`); await sleep(600);
  const s1 = await server();
  check('B\'s field survives A\'s save', s1.showSec === 33, s1);
  check('A\'s draft is not written over B', s1.resumeSec !== 77, s1.resumeSec);
  check('A sent the revision it was based on', (await posts()).at(-1)?.rev !== '', await posts());
  check('A tells about the conflict', /изменились в другом окне/.test(await statusOf(a)), await statusOf(a));
  check('A keeps the draft', (await a.ev(`S.resumeSec`)) === 77, await a.ev(`S.resumeSec`));
  // take the fresh version
  await a.ev(`takeFresh()`); await sleep(500);
  check('fresh version loaded', (await a.ev(`S.showSec`)) === 33, await a.ev(`S.showSec`));
  await a.ev(`set({ resumeSec: 55 }); save()`); await sleep(600);
  check('after taking the fresh one, A saves at first try', (await server()).resumeSec === 55, await server());

  // control: nobody changed anything meanwhile
  const c = await tab();
  await c.ev(`set({ resumeSec: 12 })`);
  await sleep(100);
  await c.ev(`save()`); await sleep(600);
  check('control: nobody else wrote, saved on the first try', (await server()).resumeSec === 12 && (await posts()).at(-1).status === 200, await posts());
  await a.close(); await b.close(); await c.close();

  // ---- one press, one snapshot
  const d = await tab();
  await d.ev(`set({ resumeSec: 100 })`);
  const n0 = (await posts()).length;
  await mock({ settingsDelay: 600 });
  await d.ev(`save(); save(); 0`);                   // double Ctrl+S: A and B
  await sleep(340);
  check('a pending save is visible by both buttons', await d.ev("applyStatus.textContent === 'Применяем…' && applyStatus.textContent === document.getElementById('status').textContent"), await statusOf(d));
  await d.ev(`set({ resumeSec: 200 }); 0`);             // C typed while the answers are on their way
  await sleep(2500);
  await mock({ settingsDelay: 0 });
  const sent = (await posts()).slice(n0);
  check('C was not sent without a press', sent.every((p) => JSON.parse(p.body).resumeSec === 100), sent.map((p) => JSON.parse(p.body).resumeSec));
  check('the server holds the pressed one', (await server()).resumeSec === 100, await server());
  check('the form keeps C, unsaved', (await d.ev(`S.resumeSec`)) === 200 && (await d.ev(`dirty`)) === true, await d.ev(`dirty`));
  check('status says unsaved', /несохранённые/.test(await statusOf(d)), await statusOf(d));
  check('two presses of one snapshot are one write', sent.length === 1, sent.length);

  // a lost answer after the write: the chain stops until it is checked, C does not leave
  await d.ev(`set({ resumeSec: 120 }); 0`);
  await mock({ settingsDrop: true, settingsFail: true });
  await d.ev(`save(); 0`); await sleep(800);
  check('lost answer: the editor says so', /неизвестно, записалось ли/i.test(await statusOf(d)), await statusOf(d));
  await d.ev(`set({ resumeSec: 220 }); 0`);
  await mock({ settingsDrop: false, settingsFail: false });
  await sleep(500);
  check('lost answer: the written snapshot is on the server', (await server()).resumeSec === 120, await server());
  check('lost answer: C is not sent', (await server()).resumeSec !== 220, await server());
  check('lost answer: the status stays honest after more typing', /остановлена/.test(await statusOf(d)), await statusOf(d));
  // pressing again reconciles: 120 is already there, 220 is C and goes now because it was pressed
  await d.ev(`save(); 0`); await sleep(800);
  check('after the check a new press goes through', (await server()).resumeSec === 220, await server());
  check('and the editor is clean', (await d.ev(`dirty`)) === false, await statusOf(d));

  await mock({ settingsDrop: true });
  await d.ev('set({ resumeSec: 201 }); save()');
  await mock({ settingsDrop: false });
  check('lost response with working GET: confirmed automatically', await d.ev('!stopped && !dirty && S.resumeSec === 201'), await statusOf(d));
  await d.ev('set({ resumeSec: 202 }); stepHistory(UNDO, REDO)');
  check('undo across a quick save returns to the saved state', await d.ev('!dirty && S.resumeSec === 201'), await statusOf(d));

  await mock({ settingsFail: true });
  const retry = await tab();
  await retry.ev('set({ resumeSec: 99 }); save()');
  await mock({ settingsFail: false });
  await retry.ev('save()');
  check('failed initial read: keep both versions until a decision', await retry.ev('conflict.open && S.resumeSec === 99') && (await server()).resumeSec === 201, await statusOf(retry));
  await retry.ev("conflict.close(); save()");
  check('deferring still protects the server version', await retry.ev('conflict.open') && (await server()).resumeSec === 201, await statusOf(retry));
  await retry.close();

  // the same failure, but nobody touched the form: there is nothing of the user's to choose, the saved settings just come
  await mock({ settingsFail: true });
  const idle = await tab();
  await mock({ settingsFail: false });
  await idle.ev('save()');
  check('failed initial read, form untouched: the saved settings load without a question', await idle.ev('!conflict.open && loaded && !dirty && S.resumeSec === 201 && !UNDO.length') && (await server()).resumeSec === 201, await statusOf(idle));

  // «Загрузить сохранённые»: a failure is said in the dialog, the draft is one undo away and saves without a second conflict
  await idle.ev('set({ resumeSec: 88 }); 0');
  await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ ...(await server()), resumeSec: 202 }) });
  await idle.ev('save()');
  await idle.ev(`document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', ctrlKey: true, bubbles: true })); 0`);
  check('undo does nothing behind the dialog', await idle.ev('conflict.open && S.resumeSec === 88'), await idle.ev('S.resumeSec'));
  await mock({ settingsFail: true });
  await idle.ev(`conflict.querySelector('#c-fresh').click(); 0`); await sleep(300);
  check('a failed load is said in the dialog', await idle.ev('conflict.open && conflictError.checkVisibility() && /не загрузились/.test(conflictError.textContent)'), await idle.ev('conflict.innerText'));
  await mock({ settingsFail: false });
  await idle.ev(`conflict.querySelector('#c-fresh').click(); 0`); await sleep(300);
  check('then it loads', await idle.ev('!conflict.open && !dirty && S.resumeSec === 202'), await statusOf(idle));
  await idle.ev(`document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ', ctrlKey: true, bubbles: true })); save()`);
  check('undo brings the draft back, and it saves at the first try', await idle.ev('!conflict.open && S.resumeSec === 88') && (await server()).resumeSec === 88, await statusOf(idle));
  await idle.ev(`(() => { const was = S.preset || 'quiet'; usePreset('neon'); usePreset(was); })()`);
  await idle.ev(`save()`);
  await idle.ev(`(() => { const was = S.preset; usePreset('neon'); usePreset(was); })()`);
  check('another template and back is not a change', await idle.ev('!dirty'), await statusOf(idle));
  await idle.close();
  await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ ...(await server()), resumeSec: 201 }) });

  // 409 in the middle of a chain: what is queued behind it does not leave after the conflict
  const e = await tab();
  await e.ev(`set({ resumeSec: 301 }); 0`);
  await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ ...(await server()), cardLink: 'elsewhere' }) }); // another page wrote
  const n1 = (await posts()).length;
  await e.ev(`save(); save(); 0`); await sleep(800);
  const after = (await posts()).slice(n1);
  check('409: the queued second snapshot did not leave', after.filter((p) => p.status === 200).length === 0, after);
  check('409: the other page\'s write is intact', (await server()).cardLink === 'elsewhere', await server());

  // ---- «Оставить мои» sends the form as it was at the click, not as it is when the GET answers
  const f = await tab();
  await f.ev(`set({ resumeSec: 1 }); 0`);
  await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ ...(await server()), cardLink: 'other-1' }) });
  await f.ev(`save(); 0`); await sleep(800);
  check('setup: conflict shown', (await f.ev(`conflict.open`)) === true, await statusOf(f));
  await mock({ settingsLag: 700 });
  await f.ev(`conflict.querySelector('#c-over').click(); 0`); await sleep(100);
  await f.ev(`set({ resumeSec: 2 }); 0`);
  await sleep(1500); await mock({ settingsLag: 0 });
  check('the clicked snapshot went out', (await server()).resumeSec === 1, (await server()).resumeSec);
  check('the later edit stays in the form, unsaved', (await f.ev(`S.resumeSec`)) === 2 && (await f.ev(`dirty`)) === true, await f.ev(`[S.resumeSec, dirty]`));

  // the draft typed back to what was last confirmed still replaces the other window's settings
  const g = await tab();
  await g.ev(`set({ resumeSec: 5 }); save()`); await sleep(600);
  await g.ev(`set({ resumeSec: 6 }); 0`);
  await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ ...(await server()), cardLink: 'other-2' }) });
  await g.ev(`save(); 0`); await sleep(800);
  await g.ev(`set({ resumeSec: 5 }); 0`);
  await g.ev(`conflict.querySelector('#c-over').click(); 0`); await sleep(800);
  check('«Оставить мои» writes even when the draft equals the old base', (await server()).cardLink !== 'other-2', (await server()).cardLink);

  // ---- after a resolved conflict the lost write is forgotten, the next edit is compared again
  for (const [btn, name] of [['#c-over', 'put over'], ['#c-fresh', 'take fresh']]) {
    const h = await tab();
    await h.ev(`set({ resumeSec: ${name === 'put over' ? 41 : 43} }); 0`);
    await mock({ settingsDrop: true, settingsFail: true });
    await h.ev(`save(); 0`); await sleep(800);
    await mock({ settingsDrop: false, settingsFail: false });
    await fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify({ ...(await server()), cardLink: 'other-' + btn }) });
    await h.ev(`save(); 0`); await sleep(800);
    check(`${name} setup: lost answer then conflict`, (await h.ev(`conflict.open && unknownBody !== null`)) === true, await statusOf(h));
    await h.ev(`conflict.querySelector('${btn}').click(); 0`); await sleep(900);
    await h.ev(`set({ hideAds: !S.hideAds }); 0`); await sleep(200);
    check(`${name}: the next edit says what changes on air`, /В эфире изменится/.test(await statusOf(h)), await statusOf(h));
    await h.close();
  }
  await f.close(); await g.close();
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
