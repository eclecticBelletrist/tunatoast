// the editor against srv.mjs: templates saved elsewhere survive, a second tab greys out the first
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799';
const port = 9342;
rmSync(OUT + 'presets.json', { force: true });
rmSync(OUT + 'editorprof', { recursive: true, force: true });
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1600,900', `--user-data-dir=${OUT}editorprof`, 'about:blank'], { stdio: 'ignore' });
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
  return { ev, call };
}
const saved = async () => (await (await fetch(BASE + '/api/presets')).json()).presets.map((p) => p.name).sort();
const saveNew = (t, name) => t.ev(`(async () => { openDrawer(); drawer.querySelector('.padd').click(); const f = drawer.querySelector('.sform'); f.querySelector('input').value = ${JSON.stringify(name)}; f.requestSubmit(); await new Promise((r) => setTimeout(r, 100)); await userQueue; closeDrawer(); })()`);
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const a = await tab();
  await saveNew(a, 'Первый');
  check('a template is saved', (await saved()).join() === 'Первый', await saved());

  // someone else (another browser) saves meanwhile: both must survive
  const other = { format: 'tunatoast-presets', v: 1, presets: [...(await (await fetch(BASE + '/api/presets')).json()).presets, { id: 'x1', name: 'Чужой', settings: {} }] };
  await fetch(BASE + '/api/presets', { method: 'POST', headers: { 'X-Rev': (await fetch(BASE + '/api/presets')).headers.get('x-rev') }, body: JSON.stringify(other) });
  await saveNew(a, 'Второй');
  check('a stale list does not erase a newer one', (await saved()).join() === 'Второй,Первый,Чужой', await saved());

  check('one tab: not greyed', (await a.ev(`nap.hidden`)) === true, await a.ev(`nap.hidden`));
  const b = await tab();
  check('second tab greys the first', (await a.ev(`!nap.hidden && document.getElementById('save').closest('[inert]') !== null`)) === true, await a.ev(`nap.hidden`));
  check('second tab works', (await b.ev(`nap.hidden`)) === true, await b.ev(`nap.hidden`));
  await a.ev(`nap.querySelector('button').click()`); await sleep(1500);
  check('«Работать здесь» wakes the first', (await a.ev(`nap.hidden`)) === true, await a.ev(`nap.hidden`));
  check('and greys the second', (await b.ev(`nap.hidden`)) === false, await b.ev(`nap.hidden`));

  // settings that did not load must not be overwritten
  const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
  await fetch(BASE + '/api/settings', { method: 'POST', body: '{"cardLink":"keep.me"}' });
  await mock({ settingsFail: true });
  const c = await tab();
  await c.ev(`save()`); await sleep(300);
  await mock({ settingsFail: false });
  check('save is blocked when settings did not load', (await (await fetch(BASE + '/api/settings')).json()).cardLink === 'keep.me', await c.ev(`document.getElementById('status').textContent`));

  // a fresh install: the server answers {} and OBS shows the defaults, so what is on air is known
  await fetch(BASE + '/api/settings', { method: 'POST', body: '{}' });
  const virgin = await tab();
  await virgin.ev(`set({ width: 500 })`);
  const fresh = await virgin.ev(`document.getElementById('status').textContent`);
  check('first edit of a fresh install: what is in OBS is known', fresh.startsWith('Есть несохранённые изменения') && !fresh.includes('неизвестно'), fresh);
  const dim = await virgin.ev(`TOAST_PRESETS.find((p) => p.id === 'cover').settings.bgOpacity`);
  check('«По обложке» lets the cover show through', dim === 0.45, dim);

  // a template changes the look only
  const d = await tab();
  await d.ev(`set({ cardLink: 'https://my.link/', side: 't', quietScenes: 'Пауза', showMode: 'always' }); usePreset('neon')`);
  const got = await d.ev(`JSON.stringify([S.cardLink, S.side, S.quietScenes, S.showMode, S.bg, S.preset, document.getElementById('status').textContent.startsWith('Есть несохранённые изменения')])`);
  check('a template keeps link, place, quiet scenes and mode', got === JSON.stringify(['https://my.link/', 't', 'Пауза', 'always', 'gradient', 'neon', true]), got);
  check('the drawer still names the template', (await d.ev(`document.getElementById('presetName').textContent`)) === 'Неон', await d.ev(`document.getElementById('presetName').textContent`));

  // saving a template must not put unsaved edits on air
  const air = async () => (await (await fetch(BASE + '/api/settings')).json()).width;
  await d.ev(`set({ width: 420 }); save()`); await sleep(500);
  await d.ev(`set({ width: 555 })`); await saveNew(d, 'Черновик'); await sleep(500);
  check('«Сохранить текущий» leaves the look on air alone', (await air()) === 420, await air());

  // imported values: only what the editor itself offers
  const e = await tab();
  const builtin = await e.ev(`JSON.stringify(TOAST_PRESETS.flatMap((p) => Object.keys(TOAST_DEFAULTS).filter((k) => JSON.stringify(cleanSettings(p.settings)[k]) !== JSON.stringify(p.settings[k])).map((k) => p.id + '.' + k + '=' + JSON.stringify(p.settings[k]))))`);
  check('every built-in template passes the check unchanged', builtin === '[]', builtin);
  const bad = await e.ev(`JSON.stringify((({ text, width, side, tFont, separator }) => [text, width, side, tFont, separator])(cleanSettings({ text: 'nope', width: 1e7, side: 'xx', tFont: 'a;b{', separator: '|' })))`);
  check('unknown names and huge numbers fall back to defaults', bad === JSON.stringify(['title-artist', 400, 'r', 'Onest', '|']), bad);
  const kept = await e.ev(`JSON.stringify((({ subColor, tStroke, enterBezier, exitCurve }) => [subColor, tStroke, enterBezier, exitCurve])(cleanSettings({ subColor: '#ffffffcc', tStroke: 0, enterBezier: [0.1, 1.2, 0.3, 1], exitCurve: 'custom' })))`);
  check('opacity, «no outline» and a drawn curve survive', kept === JSON.stringify(['#ffffffcc', 0, [0.1, 1.2, 0.3, 1], 'custom']), kept);

  // the sample track list is the editor's own, not the system's
  const g = await tab();
  const sys = await g.ev(`[...document.querySelectorAll('select')].filter((s) => s.getClientRects().length).map((s) => s.id)`);
  check('no system dropdown is on screen', Array.isArray(sys) && !sys.length, sys);
  const open = await g.ev(`(async () => { document.querySelector('#track > button').click(); await new Promise((r) => setTimeout(r, 100));
    const l = document.querySelector('#track .pop').getBoundingClientRect(), b = document.querySelector('#track > button').getBoundingClientRect();
    return [!document.querySelector('#track .pop').hidden, l.top >= 0 && l.left >= 0 && l.right <= innerWidth && l.bottom <= b.top]; })()`);
  check('the track list opens above its button, inside the window', JSON.stringify(open) === '[true,true]', open);
  const picked = await g.ev(`(async () => { document.querySelectorAll('#track [data-v]')[3].click(); await new Promise((r) => setTimeout(r, 800));
    return [document.querySelector('#track .pop').hidden, document.querySelector('#track > button > span').textContent, document.getElementById('preview').contentDocument.querySelector('.toast').textContent.includes('Can! Pow! Tuna!')]; })()`);
  check('a picked track closes the list and reaches the preview', JSON.stringify(picked) === '[true,"Can! Pow! Tuna!",true]', picked);
  const next = await g.ev(`(async () => { document.getElementById('next').click(); await new Promise((r) => setTimeout(r, 800));
    return [document.querySelector('#track > button > span').textContent, document.querySelector('#track [aria-pressed=true]').textContent]; })()`);
  check('«Дальше» moves the list too', JSON.stringify(next) === '["Рекламная пауза","Рекламная пауза"]', next);
  const esc = await g.ev(`(() => { const t = document.querySelector('#track > button'); t.click(); t.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    return [document.querySelector('#track .pop').hidden, document.activeElement === t]; })()`);
  check('Escape closes the list and keeps focus', JSON.stringify(esc) === '[true,true]', esc);

  // nothing on the page is drawn by the system
  const looks = await g.ev(`(async () => { document.querySelector('[data-expert="1"]').click(); document.getElementById('journal-open').click(); await new Promise((r) => setTimeout(r, 500));
    const out = [getComputedStyle(document.getElementById('inspector')).scrollbarWidth, getComputedStyle(document.querySelector('.check input')).appearance,
      [...document.querySelectorAll('.jfilter button')].filter((b) => b.scrollWidth > b.clientWidth || b.clientWidth - parseFloat(getComputedStyle(b).fontSize) < b.textContent.length * 3).map((b) => b.textContent),
      [...document.querySelectorAll('.jfilter button')].map((b) => parseFloat(getComputedStyle(b).paddingLeft) >= 8)];
    document.getElementById('journal-close').click(); return out; })()`);
  check('thin scrollbars, own checkboxes, journal filter has room', JSON.stringify(looks) === '["thin","none",[],[true,true,true,true]]', looks);

  // the widest faces must fit their row in the font list, name and sample both; the mock serves no font files,
  // so the width of «Press Start 2P» and «Rubik Mono One» is made with letter spacing
  const cut = await g.ev(`(async () => { const b = [...document.querySelectorAll('.pick.font > button')].find((x) => x.getClientRects().length); b.scrollIntoView({ block: 'center' }); b.click();
    await new Promise((r) => setTimeout(r, 300)); await document.fonts.ready; await new Promise((r) => setTimeout(r, 1500));
    const list = b.parentElement.querySelector('.pop'), spans = [...list.querySelectorAll('[data-font] span')];
    spans.forEach((x) => { x.style.letterSpacing = '6px'; });
    const out = [list.hidden, spans.length, spans.filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent), list.clientWidth]; b.click(); return out; })()`);
  check('no font name or sample is cut off in the font list', cut[0] === false && cut[1] > 40 && cut[3] > 0 && !cut[2].length, cut);

  // arrows walk every list of its own: open on the current value, move, leave with Escape; Enter picks
  const key = async (k) => { for (const type of ['keyDown', 'keyUp']) await g.call('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: { Tab: 9, ArrowDown: 40, ArrowUp: 38, Home: 36, End: 35, Escape: 27, Enter: 13 }[k], ...(k === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) }); await sleep(60); };
  const where = () => g.ev(`(() => { const a = document.activeElement, l = a.closest('.pop'); if (!l) return [false, a.tagName]; const all = [...l.querySelectorAll('button:not(.na):not([hidden])')]; return [!l.hidden, all.indexOf(a), all.length, all.findIndex((x) => x.getAttribute('aria-pressed') === 'true')]; })()`);
  for (const [name, sel] of [['track', '#track > button'], ['font', '.pick.font > button'], ['weight', '.pick.small[title="Насыщенность"] > button'], ['curve', '.curve-row .pick > button'], ['select', '.inspector .pick.small:not([title="Насыщенность"]) > button[aria-expanded]']]) {
    const found = await g.ev(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(sel)})].find((x) => x.getClientRects().length); if (!b) return false; b.scrollIntoView({ block: 'center' }); b.focus(); window.trigger = b; return true; })()`);
    await key('ArrowDown'); const first = await where();
    await key(first[1] === first[2] - 1 ? 'ArrowUp' : 'ArrowDown'); const second = await where();
    await key('Home'); const top = await where();
    await key('ArrowUp'); const above = await where();
    await key('End'); const last = await where();
    await key('Escape'); const back = await g.ev(`document.activeElement === window.trigger`);
    check(`arrows walk the ${name} list`, found && first[0] && first[1] === Math.max(0, first[3]) && Math.abs(second[1] - first[1]) === 1 && top[1] === 0 && above[1] === 0 && last[1] === last[2] - 1 && back, [found, first, second, top, above, last, back]);
  }
  await g.ev(`document.querySelector('#track > button').focus()`);
  await key('ArrowDown'); await key('Home'); await key('ArrowDown'); await key('Enter'); await sleep(600);
  const entered = await g.ev(`[document.querySelector('#track .pop').hidden, document.querySelector('#track > button > span').textContent, SAMPLES[1]]`);
  check('Enter picks what the arrows reached', entered[0] === true && entered[1] === entered[2], entered);

  await g.ev(`window.fontBtn = [...document.querySelectorAll('.pick.font > button')].find(x => x.offsetWidth); fontBtn.scrollIntoView({block:'center'}); fontBtn.focus()`);
  await key('ArrowDown'); await key('End'); await key('Tab'); await sleep(300);
  check('Tab cancels the font preview', await g.ev(`fontBtn.nextElementSibling.hidden && frame.contentWindow.eval('S.tFont') === S.tFont`) === true);
  const legacy = await g.ev(`(() => {
    set({idle:'flip', cardIdle:'flip', animation:'drop', animVariant:'fall'});
    const field = key => FIELDS.find(f => f.c.key === key).node;
    const flips = ['idle', 'cardIdle'].map(k => field(k).querySelector('[data-v="flip"]'));
    const before = flips.every(b => !b.hidden) && field('idleAmp').querySelector('input').disabled;
    const sides = field('side').querySelector('button').disabled && !field('cardSide').querySelector('button').disabled;
    set({idle:'none',cardIdle:'none'});
    return [before, sides, flips.every(b => b.hidden)];
  })()`);
  check('legacy idle flip, disabled amplitude and separate sides', JSON.stringify(legacy) === '[true,true,true]', legacy);
  const foundTime = await g.ev(`(() => {
    setFocus('card'); find.value = 'Сколько висит'; search(true);
    modeButtons[0].click(); modeButtons[1].click();
    const y = FIELDS.find(f => f.c.key === 'cardShowSec').node.getBoundingClientRect().y;
    return y > focusBar.getBoundingClientRect().bottom && y < innerHeight - 30;
  })()`);
  check('the search result stays in view after switching modes', foundTime === true, foundTime);

  // a save that cannot reach the server says so in Russian, settings and templates alike
  const down = await g.ev(`(async () => { const real = window.fetch; window.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
    set({ margin: 41 }); await save(); const one = document.getElementById('status').textContent; await changeUser(() => {}); const two = document.getElementById('status').textContent; window.fetch = real; return [one, two]; })()`);
  check('a server that is gone is named in Russian', down[0].startsWith('Неизвестно, записалось ли: сервер не отвечает') && !/fetch/i.test(down[1]), down);

  // nothing sticks out of the window at any width
  const f = await tab();
  for (const width of [861, 1035, 1036, 1200, 1000]) {
    await f.call('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false }); await sleep(400);
    const over = await f.ev(`Math.round(document.getElementById('save').getBoundingClientRect().right - document.documentElement.clientWidth)`);
    check(`«Сохранить» is inside the window at ${width} px`, over <= 0, over);
  }
  await f.ev(`document.querySelector('[data-expert="1"]').click(); setFocus("toast"); 1`); await sleep(500);
  const graph = await f.ev(`[...document.querySelectorAll('.graph > svg')].filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().width))`);
  check('the curve graph stays a modest size in a narrow window', graph.length > 0 && Math.max(...graph) <= 360, graph);
} finally { ch.kill(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
