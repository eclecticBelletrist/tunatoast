// a settings file with wrong types or names: the toast takes what is valid, keeps its last good look when the document is unusable
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9347;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}badprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const setRaw = (txt) => fetch(BASE + '/api/settings', { method: 'POST', body: txt });
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
async function tab(url) {
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  const call = (method, params) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Runtime.enable', {});
  await call('Page.navigate', { url: BASE + url }); await call('Page.bringToFront'); await sleep(1800);
  return { ev, errors };
}
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  await mock({ hasTrack: true, playing: true, title: 'T', artist: 'A', album: 'B', durationMs: 200000, positionMs: 5000 });
  await setRaw(JSON.stringify({ showSec: 7, showMode: 'always', padding: 8 }));
  const t = await tab('/toast.html');
  check('good settings are applied', (await t.ev(`S.showSec`)) === 7, await t.ev(`S.showSec`));

  // a settings file with a bad field here and there
  await setRaw(JSON.stringify({ showSec: 9, showMode: 'always', padding: 8, quietScenes: 5, animation: 'pop', enterBezier: [0.1, 0.2, 0.3, 0.4], exitBezier: 'oops', tSize: 'big',
    titleSize: '20', hideAds: 'yes', iconData: png, liveData: png, cardTitle: 12, accent: { x: 1 }, separator: ['a'], side: 5, enterMs: 0, bgOpacity: 0 }));
  await sleep(2500);
  const got = JSON.parse(await t.ev(`JSON.stringify({ showSec: S.showSec, q: S.quietScenes, anim: S.animation, variant: S.animVariant, eb: S.enterBezier, xb: S.exitBezier, title: S.titleSize, ads: S.hideAds, icon: S.iconData === ${JSON.stringify(png)}, live: S.liveData === ${JSON.stringify(png)}, ct: S.cardTitle, accent: S.accent, sep: S.separator, pos: S.side, enterMs: S.enterMs, dflt: TOAST_DEFAULTS.enterMs, op: S.bgOpacity })`));
  check('a valid field next to bad ones is taken', got.showSec === 9, got);
  check('zero is a value', got.op === 0, got);
  check('a number out of range takes the default, as in the editor', got.enterMs === got.dflt, got);
  check('a number in the quiet scenes is not a list', got.q === '', got);
  check('an old animation name is migrated', got.anim === 'fade' && got.variant === 'scale', got);
  check('a hand-drawn curve is kept, a bad one falls back', JSON.stringify(got.eb) === '[0.1,0.2,0.3,0.4]' && Array.isArray(got.xb) && got.xb.length === 4, got);
  check('wrong types fall back to defaults', got.title === 17 && got.ads === true && got.ct === 'Заходи на стрим' && got.pos === 'r' && typeof got.accent === 'string' && typeof got.sep === 'string', got);
  check('both pictures are kept', got.icon && got.live, got);
  await t.ev(`dispatchEvent(new CustomEvent('tunaToast:script', { detail: { scene: 'Сцена' } })); 1`); await sleep(500);
  check('no script errors', t.errors.length === 0, t.errors);
  check('the toast still draws', (await t.ev(`view`)) === 'full', await t.ev(`view`));

  // a document that is not usable: the last good look stays
  for (const [name, txt] of [['an array', '[1,2,3]'], ['a number', '5'], ['null', 'null']]) {
    await setRaw(txt); await mock({ settingsRev: Date.now() % 100000 }); await sleep(2500);
    check(`${name} as a document: the last look stays`, (await t.ev(`S.showSec`)) === 9, await t.ev(`S.showSec`));
  }
  check('and still no script errors', t.errors.length === 0, t.errors);
  // the file is fixed: it is applied
  await setRaw(JSON.stringify({ showSec: 4, showMode: 'always' })); await mock({ settingsRev: 123456 }); await sleep(2500);
  check('after the file is fixed the new look is taken', (await t.ev(`S.showSec`)) === 4, await t.ev(`S.showSec`));
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
