// the preview canvas: the backdrop moves with the camera, and neither block leaves the view during the camera's move.
// node tests/stage0/canvas.mjs http://127.0.0.1:8799/settings.html (the mock server of tests/live/srv.mjs)
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const URL_ = process.argv[2], port = 9344;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}prof-${Date.now()}`, '--window-size=1500,950', 'about:blank'], { stdio: 'ignore' });
const kill = setTimeout(() => { console.log('FAIL timeout'); ch.kill(); process.exit(1); }, 80000);
let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(t.find(x => x.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const call = (method, params) => new Promise(r => { const i = ++id; ws.addEventListener('message', function f(e) { const m = JSON.parse(e.data); if (m.id === i) { ws.removeEventListener('message', f); r(m.result); } }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
await call('Emulation.setDeviceMetricsOverride', { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
await call('Page.navigate', { url: URL_ });
for (let i = 0; i < 30; i++) { await sleep(500); if (await ev("typeof set === 'function' && !!document.getElementById('preview')")) break; }
await sleep(2500);
let fails = 0;
const check = (name, ok, more = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + more)); if (!ok) fails++; };
await ev(`document.querySelector('[data-zoom="0"]').click()`); await sleep(700);
const full = await ev(`JSON.stringify(document.querySelector('.bgl').getBoundingClientRect())`);
await ev(`send({ type: 'cmd', cmd: 'card.show' }); document.querySelector('[data-zoom="2"]').click()`); await sleep(900);
const close = await ev(`JSON.stringify([document.querySelector('.bgl').getBoundingClientRect(), document.getElementById('cam').getBoundingClientRect()])`);
const [bg, camBox] = JSON.parse(close), f = JSON.parse(full);
check('the backdrop is the canvas: it grows with the camera', bg.width > f.width * 1.5 && Math.abs(bg.width - camBox.width) < 1, `${f.width} -> ${bg.width}`);
const r = await ev(`(async () => { const bad = []; let n = 0; const sl = (ms) => new Promise(r => setTimeout(r, ms));
  for (const [p, q] of [['bl', 'tr'], ['br', 'tl'], ['tc', 'br']]) {
    set({ position: p, cardPos: q }); await sl(500);
    for (const z of [2, 0, 2, 0]) {
      document.querySelector('[data-zoom="' + z + '"]').click();
      for (let i = 0; i < 30; i++) {
        await sl(14); const s = stage.getBoundingClientRect(), fr = frame.getBoundingClientRect(), d = frame.contentDocument, k = fr.width / 1920; n++;
        for (const nm of ['card', 'toast']) {
          const e = d.getElementById(nm); if (!e.offsetWidth || !e.classList.contains('show')) continue;
          const m = nm === 'card' ? (e.style.translate || '0px 0px').split(' ').map(parseFloat) : [0, 0];
          const l = fr.left + (e.offsetLeft + m[0]) * k, tp = fr.top + (e.offsetTop + m[1]) * k;
          if (l < s.left - 2 || tp < s.top - 2 || l + e.offsetWidth * k > s.right + 2 || tp + e.offsetHeight * k > s.bottom + 2) bad.push(p + q + z + nm + i);
        } } } }
  return JSON.stringify([n, bad.length, bad.slice(0, 4)]); })()`);
const [n, out, sample] = JSON.parse(r);
check(`the toast and the card stay in view through ${n} frames of the camera's moves`, n > 300 && out === 0, `${out} outside: ${sample}`);
// a template swap: the toast changes size only while the preview is faded out
const sw = JSON.parse(await ev(`(async () => { const sl = (ms) => new Promise(r => setTimeout(r, ms)), d = frame.contentDocument; let last = null, jumps = 0, faded = 1;
  document.querySelector('[data-zoom="0"]').click(); await sl(600); usePreset('neon'); const t0 = performance.now();
  while (performance.now() - t0 < 1800) { await sl(16); const op = +getComputedStyle(frame).opacity, w = d.getElementById('toast').getBoundingClientRect().width;
    faded = Math.min(faded, op); if (last !== null && Math.abs(w - last) > 4 && op > 0.25) jumps++; last = w; }
  return JSON.stringify({ jumps, faded, end: +getComputedStyle(frame).opacity }); })()`));
check('a template swap fades out, changes unseen and fades back in', sw.jumps === 0 && sw.faded < 0.1 && sw.end === 1, JSON.stringify(sw));
// the inspector: simple mode has size, colour and one font for both lines; undo; folding; search
const R = JSON.parse(await ev(`(async () => { const sl = (ms) => new Promise(r => setTimeout(r, ms)), out = {};
  document.querySelector('[data-expert="0"]').click(); await sl(300);
  const vis = (e) => e && e.getBoundingClientRect().width > 0;
  out.simpleSwitchHidden = !vis(document.querySelector('.focus'));
  out.simpleSizes = !!document.querySelector('#inspector input[aria-label="Размер названия"]');
  out.simpleColours = !!document.querySelector('#inspector [aria-label="Цвет названия"]');
  const w0 = S.width; set({ width: w0 + 20 }); await sl(1000); set({ titleSize: 22 });
  out.undoSteps = UNDO.length; document.getElementById('undo').click(); out.afterUndo = S.titleSize; document.getElementById('redo').click(); out.afterRedo = S.titleSize;
  const fnt = TOAST_DEFAULTS.tFont; set({ tFont: 'Onest', aFont: 'Manrope' }); document.querySelector('#inspector .pop [data-font="Golos Text"]')?.click(); out.both = S.tFont + '|' + S.aFont;
  document.querySelector('[data-expert="1"]').click(); await sl(300);
  const sec = [...document.querySelectorAll('#inspector .sec')].find((e) => e.querySelector('h2')?.textContent === 'Заливка');
  sec.querySelector('.sec-head').click(); await sl(100); out.folded = sec.hasAttribute('data-folded') && !vis(sec.querySelector('.cards'));
  sec.querySelector('.sec-head').click(); await sl(100); out.unfolded = !sec.hasAttribute('data-folded');
  const f = document.querySelector('.find'); f.value = 'курсив'; f.dispatchEvent(new Event('input')); await sl(100);
  out.searchKeeps = [...document.querySelectorAll('#inspector .sec:not([hidden]):not(.nomatch)')].length; out.searchDrops = document.querySelectorAll('#inspector .sec.nomatch').length;
  f.value = ''; f.dispatchEvent(new Event('input'));
  return JSON.stringify(out); })()`));
check('simple mode: no greyed switch, sizes and colours present', R.simpleSwitchHidden && R.simpleSizes && R.simpleColours, JSON.stringify(R));
check('undo and redo step through the changes', R.undoSteps >= 2 && R.afterUndo !== 22 && R.afterRedo === 22, JSON.stringify(R));
check('a section folds and unfolds', R.folded && R.unfolded, JSON.stringify(R));
check('search keeps matching sections and hides the rest', R.searchKeeps > 0 && R.searchDrops > 0, JSON.stringify(R));
// one setting goes back to its template; the status badge keeps one width
const Q = JSON.parse(await ev(`(async () => { const sl = (ms) => new Promise(r => setTimeout(r, ms)), out = {};
  document.querySelector('[data-expert="0"]').click(); usePreset('quiet'); await sl(900);
  const base = S.width; set({ width: base + 40 }); await sl(200);
  const num = document.querySelector('#inspector input[aria-label="Ширина"]').closest('.rs'), rb = num.querySelector('.reset');
  out.shown = !!rb && !rb.hidden; rb.click(); await sl(200); out.back = S.width === base; out.hidden = rb.hidden;
  return JSON.stringify(out); })()`));
check('a changed setting shows a way back and goes back to the template', Q.shown && Q.back && Q.hidden, JSON.stringify(Q));
const W = JSON.parse(await ev(`(async () => { const sl = (ms) => new Promise(r => setTimeout(r, ms)), ws = new Set(), b = document.getElementById('badge');
  for (const m of [['hidden', true, false], ['full', false, true], ['mini', true, true], ['dim', false, false], ['full', true, false]]) {
    document.getElementById('b-view').dataset.k = m[0]; document.getElementById('b-pause').classList.toggle('off', m[1]); document.getElementById('b-card').classList.toggle('off', !m[2]); await sl(50);
    ws.add(Math.round(b.getBoundingClientRect().width * 10) / 10); }
  return JSON.stringify([...ws]); })()`));
check('the status badge keeps one width in every state', W.length === 1, JSON.stringify(W));
clearTimeout(kill); ws.close(); ch.kill(); process.exit(fails ? 1 : 0);
