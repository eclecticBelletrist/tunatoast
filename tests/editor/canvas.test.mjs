// Both sources share the canvas. Check placement, playback and the inspector.
import { OUT } from '../out.mjs';
import { chromium, mock } from '../lib.mjs';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const URL_ = (await mock()).base + '/settings.html';
const ch = await chromium('--window-size=1500,950'), port = ch.port;
const kill = setTimeout(() => { console.log('FAIL timeout'); ch.kill(); process.exit(1); }, 80000);
let t; for (let i = 0; i < 50; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(t.find(x => x.type === 'page').webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const call = (method, params) => new Promise(r => { const i = ++id; ws.addEventListener('message', function f(e) { const m = JSON.parse(e.data); if (m.id === i) { ws.removeEventListener('message', f); r(m.result); } }); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
await call('Emulation.setDeviceMetricsOverride', { width: 1500, height: 950, deviceScaleFactor: 1, mobile: false });
await call('Page.navigate', { url: URL_ });
for (let i = 0; i < 30; i++) { await sleep(500); if (await ev("typeof set === 'function' && !!document.getElementById('preview')")) break; }
await sleep(2500);
await ev(`usePreset('quiet')`); await sleep(1500); // a plate of a set width that fades: some checks below measure both
let fails = 0;
const check = (name, ok, more = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + more)); if (!ok) fails++; };
for (const [id, view, w, h, other] of [['preview', 'toast', 640, 260, 'card'], ['qrPreview', 'card', 640, 520, 'toast']]) {
  check(`the ${view} has its own visible ${w} × ${h} source`, await ev(`(() => {
    const f = document.getElementById('${id}'), d = f.contentDocument, target = d.getElementById('${view}');
    return f.getBoundingClientRect().width > 0 && f.clientWidth === ${w} && f.clientHeight === ${h}
      && target.offsetWidth > 0 && target.classList.contains('show') && !d.getElementById('${other}').offsetWidth;
  })()`));
}
const pw = () => ev(`Math.round(frame.contentDocument.getElementById('toast').getBoundingClientRect().width)`);
const was = await ev(`JSON.stringify({ width: S.width, fit: S.fit })`);
await ev(`set({ width: 300, fit: 'fixed' })`); await sleep(1200); const narrow = await pw();
await ev(`set({ width: 640, fit: 'fixed' })`); await sleep(1200); const wide = await pw();
check('the preview width follows the settings', wide > narrow + 100, `${narrow} -> ${wide}`);
await ev(`set(${was})`); await sleep(1200);
await ev(`document.getElementById('toastEntry').click()`);
check('the toast marker replays only the toast', await ev(`playingEntries.size === 1 && playingEntries.has(document.getElementById('toastEntry'))`));
await ev(`document.getElementById('repeatPreview').click()`);
check('the main replay starts both objects', await ev('playingEntries.size === 2'));
await ev(`stopEntries(); document.querySelector('[data-expert="1"]').click()`);
check('Shift on the graph slows both objects, and stopping brings both back at once', await ev(`(async () => {
  document.querySelector('.graph .foot button').dispatchEvent(new MouseEvent('click', { shiftKey: true }));
  const nodes = [[frame, 'toast'], [qrFrame, 'card']].map(([source, id]) => source.contentDocument.getElementById(id));
  await new Promise(r => setTimeout(r, 100));
  const slow = nodes.every(n => !n.classList.contains('show') && n.getAnimations().some(a => a.transitionProperty === 'opacity' && Math.abs(a.effect.getTiming().duration - 4 * S.exitMs) < 1));
  stopEntries(); await new Promise(r => setTimeout(r, 100));
  return slow && nodes.every(n => n.classList.contains('show') && getComputedStyle(n).opacity === '1' && n.style.getPropertyValue('--exit') === S.exitMs + 'ms');
})()`));
await ev(`document.getElementById('toastEntry').click()`);
check('a toast put away during its replay stays away', await ev(`(async () => {
  const wait = (ms) => new Promise(r => setTimeout(r, ms)), pause = document.getElementById('pause'), shown = () => frame.contentDocument.getElementById('toast').classList.contains('show');
  pause.click(); await wait(1700); document.getElementById('toastEntry').click(); await wait(S.exitMs + S.enterMs + 1100);
  const away = !shown() && !playingEntries.size; pause.click(); await wait(400);
  return away && shown();
})()`));
await ev(`document.getElementById('toastEntry').click()`);
check('a replay ends by itself, the toast is back', await ev(`(async () => {
  await new Promise(r => setTimeout(r, S.exitMs + S.enterMs + 900));
  return !playingEntries.size && !document.querySelector('.stage [aria-busy]') && frame.contentDocument.getElementById('toast').classList.contains('show');
})()`));
for (const focus of ['card', 'toast']) {
  await ev(`document.querySelector('[data-focus="${focus}"]').click()`); await sleep(250);
  check(`inspecting ${focus} keeps both previews visible`, await ev(`FOCUS === '${focus}' &&
    [frame, qrFrame].every(f => f.offsetWidth && +getComputedStyle(f).opacity === 1) &&
    [...stage.querySelectorAll('.entry')].every(b => !b.disabled)`));
}
await ev(`set({ showMode: 'dim' })`); await sleep(300);
await ev(`document.getElementById('rest').click()`); await sleep(500);
check('rest dims the toast and keeps QR visible', await ev(`frame.contentWindow.eval('view') === 'dim' && qrFrame.contentWindow.eval('cardOn')`));
await ev(`document.getElementById('rest').click()`); await sleep(500);
check('rest toggles back to full', await ev(`frame.contentWindow.eval('view') === 'full'`));
for (const wall of ['l', 'r', 't', 'b']) {
  await ev(`set({ animation: 'slide', animVariant: 'plain', anchor: 'c', side: '${wall}', showMode: 'always' }); send({ type: 'replay' })`); await sleep(2200);
  const q = JSON.parse(await ev(`(() => { const d = document.getElementById('preview').contentDocument, r = d.getElementById('toast').getBoundingClientRect(), w = d.documentElement.clientWidth, h = d.documentElement.clientHeight;
    return JSON.stringify([document.querySelector('#toastEntry .head').getAttribute('transform').match(/rotate\\((.*)\\)/)[1], r.left, r.top, w - r.right, h - r.bottom]); })()`));
  const [mark, left, top, right, bottom] = q;
  check(`from the '${wall}' wall: the wall is marked, the toast stays centered, all inside`, Math.abs(mark) === Math.abs({ l: 0, r: 180, t: 90, b: -90 }[wall]) && (wall !== 't' || +mark > 0) && (wall !== 'b' || +mark < 0) && Math.abs(left - right) < 3 && Math.abs(top - bottom) < 3 && Math.min(left, top, right, bottom) >= -1, JSON.stringify(q));
}
check('old sources keep the original edge', await ev(`TOAST_NORMALIZE({side:'l'}).anchor === 'l' && TOAST_NORMALIZE({ size: 1 }).side === 'r' && TOAST_NORMALIZE({ position: 'bl' }).side === 'l' && TOAST_NORMALIZE({}).side === 'auto' && TOAST_NORMALIZE({ side: 'r', anchor: 'c' }).anchor === 'c'`));
check('the toast stays at its wall while its place is not chosen apart', await ev(`(() => { set({ anchor: 'r', side: 'r' }); set({ side: 't' }); const follows = S.anchor === 't'; set({ anchor: 'c' }); set({ side: 'l' }); const kept = S.anchor === 'c'; return follows && kept; })()`));
// «Авто»: the sign and the words of the editor follow the place that the toast in OBS reported
const placed = async (p) => { await ev(`send({ type: 'place', value: ${JSON.stringify(p)} })`); await sleep(400);
  return JSON.parse(await ev(`JSON.stringify([+document.querySelector('#toastEntry .head').getAttribute('transform').match(/rotate\\((.*)\\)/)[1], sideNow(S), document.getElementById('toastEntry').getAttribute('aria-label'), S.anchor])`)); };
await ev(`set({ animation: 'slide', animVariant: 'plain', anchor: 'r', side: 'r' }); set({ side: 'auto' })`); await sleep(400);
let au = JSON.parse(await ev(`JSON.stringify([S.anchor, sideNow(S)])`));
check('«Авто» with nothing known: said so', au[0] === 'auto' && /Добавьте тост в сцену/.test(au[1]), JSON.stringify(au));
au = await placed({ l: 0, r: 1280, t: 400, b: 420, turned: false });
check('«Авто» at the left edge', au[0] === 0 && /Слева/.test(au[1]) && /левого края/.test(au[1]) && /Выезд/.test(au[2]), JSON.stringify(au));
au = await placed({ l: 600, r: 640, t: 700, b: 60, turned: false });
check('«Авто» away from the edges: a short move, and why', au[0] === -90 && /До края далеко/.test(au[1]) && /Сдвиг/.test(au[2]), JSON.stringify(au));
await ev(`stopEntries(); set({ side: 'r', anchor: 'l', exitTo: 'on' })`); await sleep(500);
const way = JSON.parse(await ev(`(async () => { const node = frame.contentDocument.getElementById('toast'), from = () => node.style.getPropertyValue('--from');
  stopEntries(); replayEntries(document.getElementById('toastEntry')); await new Promise(r => setTimeout(r, 100)); const out = from();
  await new Promise(r => setTimeout(r, S.exitMs + 500)); const into = from(); stopEntries(); return JSON.stringify([out, into]); })()`));
check('the replay of «Дальше по ходу» leaves by the other edge', /-100%/.test(way[0]) && !/-/.test(way[1].split(')')[0]), way.join(' | '));
const map = JSON.parse(await ev(`(() => { set({ side: 'auto', anchor: 'auto' }); send({ type: 'place', value: { l: 1280, r: 0, t: 820, b: 0, w: 640, h: 260, turned: false } });
  return new Promise((r) => setTimeout(() => { const b = [...document.querySelectorAll('.frame-map')].find((x) => x.offsetParent), s = b.querySelector('.source:not(.other)'), f = b.querySelector('.screen');
    r(JSON.stringify([s.offsetLeft / f.clientWidth, s.offsetTop / f.clientHeight, b.querySelector('.wall.on')?.dataset.w, !document.querySelector('#toastEntry .out'), S.exitCurve])); }, 400)); })()`));
check('the little frame shows the source where OBS has it, and the way out is drawn', Math.abs(map[0] - 2 / 3) < .02 && Math.abs(map[1] - .76) < .03 && map[2] === 'r' && map[3] === false, JSON.stringify(map));
await ev(`set({ exitTo: 'back' })`);
const both = JSON.parse(await ev(`(() => { set({ side: 'auto', anchor: 'auto', cardSide: 'auto' });
  send({ type: 'place', value: { l: 1280, r: 0, t: 820, b: 0, w: 640, h: 260, turned: false }, card: { l: 0, r: 3200, t: 0, b: 1640, w: 640, h: 520, turned: false } });
  return new Promise((r) => setTimeout(() => { const at = () => { const b = [...document.querySelectorAll('.frame-map')].find((x) => x.offsetParent), f = b.querySelector('.screen').getBoundingClientRect();
      return [...b.querySelectorAll('.source')].map((s) => { const q = s.getBoundingClientRect(); return [s.classList.contains('other'), !!s.querySelector('.qr'), +((q.x - f.x) / f.width).toFixed(2), +((q.right - f.x) / f.width).toFixed(2)].join(); }).join(' ') + ' ' + b.querySelector('.wall.on')?.dataset.w; };
    setFocus('toast'); const toast = at(); setFocus('card'); const card = at(); setFocus('toast'); r(JSON.stringify([toast, card, sideNow(S, true), LIVE.card.aim.wall, document.getElementById('cardEntry').querySelector('.head').getAttribute('transform').match(/rotate\\((.*)\\)/)[1]])); }, 500)); })()`));
check('one picture of the stream for both, each bright on its own tab', both[0] === 'true,true,0,0.17 false,false,0.67,1 r' && both[1] === 'true,false,0.67,1 false,true,0,0.17 l' && /Слева.*левого края/.test(both[2]) && both[3] === 'l' && both[4] === '0', JSON.stringify(both));
await ev(`send({ type: 'place', card: { l: 1280, r: 0, t: 0, b: 560, w: 640, h: 520, turned: false } }); set({ cardSide: 'r' })`);
await ev(`set({ size: 1.5, anchor: 'r', side: 'r' })`); await sleep(2800);
const grown = await ev(`(() => { const d = frame.contentDocument, r = d.getElementById('toast').getBoundingClientRect();
  return JSON.stringify([frame.width, frame.height, r.width / S.width, d.documentElement.clientWidth - r.right, qrFrame.contentDocument.body.style.transform]); })()`);
const g = JSON.parse(grown);
check('«Размер» grows the source and the toast in it', g[0] === '960' && g[1] === '390' && Math.abs(g[2] - 1.5) < .02 && Math.abs(g[3] - 60) < 3 && g[4] === '', grown);
await ev(`set({ size: 1 })`); await sleep(1200);
await ev(`document.getElementById('pause').click()`); await sleep(1100);
check('pause is reflected before hiding', await ev(`document.getElementById('pause').title === 'Продолжить'`));
await ev(`document.getElementById('pause').click()`); await sleep(300);
check('a second click resumes immediately', await ev(`frame.contentWindow.eval('cur.playing') && document.getElementById('pause').title === 'Пауза'`));
await ev(`send({ type: 'replay' })`); await sleep(800);
for (const bg of ['paper', 'checker', 'acid', 'custom', 'plan']) {
  await ev(bg === 'custom' ? `document.getElementById('bg-own').click()` : `document.querySelector('.bgb[data-bg="${bg}"]').click()`);
  check(`background ${bg}`, (await ev(`document.getElementById('stage').dataset.bg`)) === bg);
}
// a template swap: the toast changes size only while the preview is faded out
const sw = JSON.parse(await ev(`(async () => { const sl = (ms) => new Promise(r => setTimeout(r, ms)), d = frame.contentDocument; let last = null, lastOp = 1, jumps = 0, faded = 1;
  await sl(300); last = d.getElementById('toast').getBoundingClientRect().width; usePreset('neon'); const t0 = performance.now();
  while (performance.now() - t0 < 1800) { await sl(16); const op = +getComputedStyle(frame).opacity, w = d.getElementById('toast').getBoundingClientRect().width;
    faded = Math.min(faded, op); if (last !== null && Math.abs(w - last) > 4 && Math.min(op, lastOp) > 0.25) jumps++; last = w; lastOp = op; } // a late sample already shows the fade back: both sides of the change must be visible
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
// one setting goes back to its template
const Q = JSON.parse(await ev(`(async () => { const sl = (ms) => new Promise(r => setTimeout(r, ms)), out = {};
  document.querySelector('[data-expert="0"]').click(); usePreset('quiet'); await sl(900);
  const base = S.width; set({ width: base + 40 }); await sl(200);
  const num = document.querySelector('#inspector input[aria-label="Ширина"]').closest('.rs'), rb = num.querySelector('.reset');
  out.shown = !!rb && !rb.hidden; rb.click(); await sl(200); out.back = S.width === base; out.hidden = rb.hidden;
  return JSON.stringify(out); })()`));
check('a changed setting shows a way back and goes back to the template', Q.shown && Q.back && Q.hidden, JSON.stringify(Q));
await ev(`set({ titleSize: 72, artistSize: 72, lineHeight: 2, maxLines: 4, width: 420, textFit: 'wrap' }); send({ type: 'track', index: 19 })`);
await sleep(1300);
check('wrapping a long song keeps the artist and fits the source', await ev(`(() => {
  const d = frame.contentDocument, a = d.querySelector('#toast .a');
  return d.getElementById('toast').offsetHeight <= 340 && a?.textContent === 'shellcasting' && a.offsetHeight > 0;
})()`));
await call('Emulation.setDeviceMetricsOverride', { width: 320, height: 400, deviceScaleFactor: 1, mobile: false });
await sleep(400);
check('fit has no canvas scrollbars', await ev(`stageWindow.scrollWidth <= stageWindow.clientWidth && stageWindow.scrollHeight <= stageWindow.clientHeight`));
await ev(`actualSize.click()`); await sleep(200);
check('natural size allows horizontal scrolling', await ev(`stageWindow.scrollWidth > stageWindow.clientWidth && getComputedStyle(stageWindow).overflowX === 'auto'`));
await ev(`actualSize.click()`); await sleep(200);
check('a long song does not widen the page', await ev(`document.documentElement.scrollWidth <= innerWidth`));
await ev(`document.getElementById('bg-own').click()`);
check('the local background palette stays on screen', await ev(`(() => {
  const r = document.querySelector('.bgpick .cpop').getBoundingClientRect();
  return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
})()`));
clearTimeout(kill); ws.close(); ch.kill(); process.exit(fails ? 1 : 0);
