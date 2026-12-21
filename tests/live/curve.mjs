// the own curve can be typed (four labelled numbers in «Всё»), in step with the handles, one edit one undo step
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9355;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1600,1000', `--user-data-dir=${OUT}curveprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Runtime.enable'); await call('Input.setIgnoreInputEvents', { ignore: false });
  await call('Page.navigate', { url: BASE + '/settings.html' }); await sleep(1800);
  const key = (k, code, mods = 0) => call('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, modifiers: mods, ...(k === 'Enter' ? { text: '\r', unmodifiedText: '\r' } : {}), windowsVirtualKeyCode: k === 'Enter' ? 13 : k === 'z' ? 90 : 0 }).then(() => call('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, modifiers: mods }));
  const typeInto = async (idx, text) => { await ev(`(() => { const i = document.querySelectorAll('.curvenum input')[${idx}]; i.focus(); i.select(); })()`); await call('Input.insertText', { text }); await key('Enter', 'Enter'); await sleep(150); };
  const vals = (n = 0) => ev(`JSON.stringify([...document.querySelectorAll('.curvenum')[${n}].querySelectorAll('input')].map((i) => +i.value))`).then(JSON.parse);

  check('simple mode: no number fields shown', (await ev(`[...document.querySelectorAll('.curvenum')].every((n) => n.hidden)`)) === true);
  await ev(`document.querySelector('[data-expert="1"]').click(); 1`); await sleep(400);
  check('«Всё»: the fields are there, four to a curve', (await ev(`[...document.querySelectorAll('.curvenum')].filter((n) => !n.hidden).length`)) === 2 && (await ev(`document.querySelectorAll('.curvenum input').length`)) === 8);
  const names = await ev(`JSON.stringify([...document.querySelectorAll('.curvenum input')].slice(0, 4).map((i) => i.getAttribute('aria-label')))`);
  check('every field has a name that says which and its limits', /Кривая появления: x первой точки, от 0 до 1/.test(names) && /y второй точки, от -0.5 до 1.5/.test(names), names);

  check('graphs start collapsed', await ev(`[...document.querySelectorAll('.graphbox')].every((n) => !n.open)`));
  await ev(`document.querySelector('.graphbox summary').click()`); await sleep(150);
  // keyboard only
  const before = await ev(`JSON.stringify(S.enterBezier)`);
  await typeInto(0, '0.5');
  check('typed x₁: the curve becomes its own, with that value', (await ev(`S.enterCurve`)) === 'custom' && (await ev(`S.enterBezier[0]`)) === 0.5, await ev(`JSON.stringify([S.enterCurve, S.enterBezier])`));
  await typeInto(1, '3');
  check('a value over the limit is held to it', (await ev(`S.enterBezier[1]`)) === 1.5, await ev(`S.enterBezier[1]`));
  await typeInto(2, '-1');
  check('and under it', (await ev(`S.enterBezier[2]`)) === 0, await ev(`S.enterBezier[2]`));
  await ev(`(() => { const i = document.querySelectorAll('.curvenum input')[3]; i.focus(); i.select(); })()`); await call('Input.insertText', { text: 'abc' }); await ev(`document.querySelectorAll('.curvenum input')[3].dispatchEvent(new Event('change'))`);
  check('text that is not a number is put back', (await ev(`typeof S.enterBezier[3]`)) === 'number', await ev(`S.enterBezier[3]`));
  check('the fields show the curve', JSON.stringify(await vals(0)) === (await ev(`JSON.stringify(S.enterBezier)`)), [await vals(0), await ev(`JSON.stringify(S.enterBezier)`)]);
  check('the other curve is untouched', (await ev(`S.exitCurve`)) !== 'custom', await ev(`S.exitCurve`));

  // one edit, one undo step (edits further apart than a second)
  await ev(`document.activeElement.blur(); 0`);
  await sleep(1100); await typeInto(0, '0.25'); await sleep(1100); await typeInto(0, '0.75'); await ev(`document.activeElement.blur(); 0`);
  check('two edits', (await ev(`S.enterBezier[0]`)) === 0.75);
  await key('z', 'KeyZ', 2);
  check('one undo takes back one edit', (await ev(`S.enterBezier[0]`)) === 0.25, await ev(`S.enterBezier[0]`));
  await key('z', 'KeyZ', 2);
  check('and the next one the one before', (await ev(`S.enterBezier[0]`)) !== 0.25 && (await ev(`S.enterBezier[0]`)) !== 0.75, await ev(`S.enterBezier[0]`));

  // dragging a handle moves the numbers
  await ev(`document.activeElement.blur(); set({ enterCurve: 'custom', enterBezier: [0.2, 0, 0, 1] }); 0`); await sleep(300);
  const h = JSON.parse(await ev(`(() => { const e = document.querySelectorAll('.graph .h')[0].getBoundingClientRect(); return JSON.stringify([e.x + e.width / 2, e.y + e.height / 2]); })()`));
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0], y: h[1] });
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: h[0], y: h[1], button: 'left', clickCount: 1 });
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: h[0] + 40, y: h[1] - 30, button: 'left' });
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: h[0] + 40, y: h[1] - 30, button: 'left', clickCount: 1 });
  await sleep(200);
  const moved = await ev(`JSON.stringify(S.enterBezier)`);
  check('dragging a handle still works', JSON.parse(moved)[0] > 0.2, moved);
  check('and the numbers follow it', JSON.stringify(await vals(0)) === moved, [await vals(0), moved]);
  check('no script errors', errors.length === 0, errors.slice(0, 2));
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
