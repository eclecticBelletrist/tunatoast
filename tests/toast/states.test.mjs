// when the toast and the card are on screen: rows of «what happens → what we expect», per mode and condition.
// Each scenario has a mock of its own, so they run side by side. A part of the names runs only those: node tests/toast/states.test.mjs pin
import { OUT } from '../out.mjs';
import { writeFileSync } from 'node:fs';
import { mock, browser, suite, sleep, until } from '../lib.mjs';

const STATE = `({ view, pinned, card: cardOn, show: el.classList.contains('show'), mini: el.classList.contains('mini'), dim: el.classList.contains('dim'),
  w: el.offsetWidth, op: +getComputedStyle(el).opacity, onScreen: document.getElementById('card').classList.contains('show') })`;
const br = await browser('--window-size=1920,1080');
const { check, add: queue, run } = suite();

// ---- what can happen. Each is run with the scenario it belongs to
const key = (cmd) => (s) => s.each((t) => t.key(cmd));
const scene = (name) => (s) => s.each((t) => t.emit('tunaToast:script', { scene: name }));
const live = (on, name = 'Игра') => (s) => s.each((t) => t.emit('tunaToast:script', { v: 1, scene: name, streaming: on, recording: false }));
const play = (title, extra) => mocked({ hasTrack: true, playing: true, title, positionMs: 0, ...extra });
const mocked = (patch) => async (s) => { await s.m.set(patch); await s.each((t) => t.sync()); };
const pause = mocked({ playing: false }), resume = mocked({ playing: true });
const set = (patch) => async (s) => {
  await s.m.settings({ ...s.base, ...patch });
  const { settingsRev } = await s.m.get('/mockstate');
  await s.each((t) => t.wait(`settingsRev === ${settingsRev}`));
  await s.each((t) => t.sync());
};
const reload = async (s) => { await s.t.reload(); await s.t.wait('settingsRev >= 0'); await s.t.sync(); };
const wait = (ms) => () => sleep(ms);

// ---- a scenario: its own server, its own pages
async function scenario(name, { settings, track = {}, only, url }, rows) {
  const m = await mock(), tabs = [];
  const s = {
    m, base: settings, t: null,
    each: async (f) => { for (const t of tabs) await f(t); },
    async open(u) { const t = await br.tab(m.base + u); tabs.push(t); if (!/demo/.test(u)) await t.wait('typeof settingsRev === "number" && settingsRev >= 0'); await t.sync(); return t; },
    state: (t = s.t) => t.ev(STATE),
    check: (label, ok, got) => check(`${name}: ${label}`, ok, got),
    // the expected fields, or a test of the state; it is given `within` ms to come true
    async is(label, expected, within = 1500, t = s.t) {
      const match = typeof expected === 'function' ? expected : (v) => Object.entries(expected).every(([k, x]) => v?.[k] === x);
      let v;
      const ok = await until(async () => match(v = await s.state(t)), within);
      s.check(label, ok, v);
    },
    // rows: [label, action or actions, expected, {within, on}]; a row without a label only acts
    async run(table) {
      for (const [label, acts, expected, o = {}] of table) {
        for (const a of [acts].flat()) await a?.(s);
        if (label) await s.is(label, expected, o.within, o.on);
      }
    },
  };
    await m.settings(settings);
    await m.set({ hasTrack: true, playing: true, title: 'A', artist: 'Band', album: 'Album', durationMs: 200000, positionMs: 5000, ...track });
    if (url !== null) s.t = await s.open(url || '/toast.html' + (only ? '?only=' + only : ''));
    await rows(s);
    const errors = tabs.flatMap((t) => t.errors);
    s.check('no script errors', !errors.length, errors.slice(0, 2));
  for (const t of tabs) await t.close();
  await m.close();
}

const full = { view: 'full' }, hidden = { view: 'hidden' };
const quick = { enterMs: 100, exitMs: 100 };
const add = (name, opts, rows) => queue(name, () => scenario(name, opts, rows));

// ---- every mode: where the toast goes after a new track, a pause, a key
add('modes', { settings: { fit: 'fixed', showSec: 2, enterMs: 300, exitMs: 200, hideOnPause: true }, track: { cover: '#c33,#fd0' } }, async (s) => {
  const mode = (o) => set({ showMode: o });
  await s.run([
    ['change: shown on first track', null, { view: 'full', show: true }],
    ['change: hidden after showSec', null, { view: 'hidden', show: false }, { within: 3000 }],
    ['mini: full on new track', [mode('mini'), play('B')], (v) => v.view === 'full' && v.w > 200],
    ['mini: collapsed to the picture', null, (v) => v.view === 'mini' && v.mini && v.w < 140, { within: 3500 }],
    ['mini: expands on the next track', play('C'), (v) => v.view === 'full' && !v.mini && v.w > 200],
    ['dim: rests faded', [set({ showMode: 'dim', dimOpacity: 0.3 }), play('D')], (v) => v.view === 'dim' && v.dim && Math.abs(v.op - 0.3) < 0.05, { within: 4000 }],
    ['always: stays', [mode('always'), wait(2500)], { view: 'full', show: true }],
    ['pause hides after 2 s', pause, hidden, { within: 2500 }],
    ['resume shows again', mocked({ playing: true, positionMs: 30000 }), full],
    ['hotkey: a new track stays hidden', [mode('hotkey'), play('E')], hidden],
    ['hotkey: show command', key('toast.show'), full],
    ['hotkey: hides after showSec', null, hidden, { within: 3000 }],
    ['pin keeps it up past showSec', [key('toast.pin'), wait(2600)], { view: 'full', pinned: true }],
    ['unpin returns to rest', key('toast.pin'), { view: 'hidden', pinned: false }],
    ['toggle shows', key('toast.toggle'), full],
    ['toggle hides', key('toast.toggle'), hidden],
  ]);
});

// a hidden toast comes out together with its cover, but does not wait for it for long
add('waits for the cover', { settings: { ...quick, showMode: 'change', showSec: 1 }, track: { cover: '#c33,#fd0' } }, async (s) => {
  await s.t.wait(`view === 'hidden'`);
  await s.t.ev(`(() => { window.__at = {}; const p = present; present = (v, ...a) => { if (v === 'full' && view === 'hidden') __at[cur.title] = [performance.now() - coverAt, $('.art').classList.contains('loading')]; return p(v, ...a); }; })()`);
  await s.m.set({ title: 'Late', positionMs: 0, cover: '' }); await s.t.wait(`cur.title === 'Late'`); await s.m.set({ cover: '#3c3,#0df' });
  await s.t.wait(`__at.Late`);
  const late = await s.t.ev(`__at.Late`);
  check('a late cover brings the toast', late[1] === false && late[0] < 590, late);
  await s.t.wait(`view === 'hidden'`);
  await s.m.set({ title: 'None', positionMs: 0, cover: '' }); await s.t.wait(`__at.None`);
  const none = await s.t.ev(`__at.None`);
  check('without one it comes by itself', none[1] === true && none[0] >= 590 && none[0] < 1500, none);
});

add('quiet and live', { settings: { showSec: 2, enterMs: 300, exitMs: 200, hideOnPause: true } }, async (s) => {
  const always = set({ showMode: 'always', quietScenes: 'Перерыв*, начало' });
  await s.run([
    ['always on a normal scene', [always, live(true)], full],
    ['quiet scene hides', live(true, 'Перерыв 5 минут'), hidden],
    ['a hotkey still shows on a quiet scene', key('toast.show'), full],
    ['back from the quiet scene', live(true), full],
    ['a name without * is not matched by its part', live(true, 'Начало стрима'), full],
    ['only live: not shown off air', [set({ showMode: 'change', onlyLive: true, onLive: true }), live(false), wait(2100), play('F')], hidden],
    ['going live shows it', live(true), full],
    ['min play: not yet at 0.8 s', [set({ showMode: 'change', minPlaySec: 1.5 }), wait(2100), mocked({ title: 'G', positionMs: 0 })], hidden],
    ['min play: shown for the track that kept playing', play('H'), full, { within: 2000 }],
  ]);
  await s.t.wait('logBuf.length === 0', 3000);
  const j = await s.m.get('/api/log');
  const mine = j.entries.filter((e) => e.src === 'тост');
  s.check('journal: toast lines arrive', mine.length > 10, mine.length);
  s.check('journal: state arrives', j.toast?.mode === 'change' && j.toastAgoMs < 4000, j.toast);
  s.check('journal: no JS errors', !j.entries.some((e) => e.lvl === 'err'), j.entries.filter((e) => e.lvl === 'err'));
});

// progress: no frames are asked for while there is nothing to draw, and a card on its own keeps its ring moving
add('progress', { settings: { showSec: 2, enterMs: 300, exitMs: 200, hideOnPause: true, showMode: 'hotkey', progress: 'inline', cardShowSec: 0, cardLink: 'https://t.me/example' } }, async (s) => {
  const t = s.t;
  await t.ev(`window.raf = 0; const own = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { window.raf++; return own(f); }; 1`);
  const frames = async (ms = 1000) => { await t.ev(`window.raf = 0`); await sleep(ms); return t.ev(`window.raf`); };
  const ring = () => t.ev(`document.querySelector('.poutline .tf path').getAttribute('stroke-dasharray')`);
  const bar = () => t.ev(`+document.querySelector('.foot .pbar').style.getPropertyValue('--p')`);
  await sleep(500);
  let n = await frames(); s.check('a hidden toast asks for no frames', n === 0, n);
  await s.run([[null, key('toast.show')]]);
  await s.run([[null, [key('toast.hide')]]]);
  n = await frames(200); s.check('the way out still gets frames', n > 5, n);
  await sleep(1200);
  await s.run([[null, key('card.show')]]); await sleep(600);
  n = await frames(); s.check('nor does the card on its own', n === 0, n);
  await s.run([[null, [key('card.show'), mocked({ positionMs: 100000 }), key('toast.show')]]]);
  await sleep(150);
  const p1 = await bar(); await sleep(1500); const p2 = await bar();
  s.check('the bar is current on entry and then moves', p1 > 0.49 && p2 > p1, [p1, p2]);
  await s.run([[null, [set({ progress: 'outline' }), key('toast.pin')]]]); await sleep(600);
  const d1 = await ring(); await sleep(1500); const d2 = await ring();
  s.check('the outline around the toast moves', !!d1 && d1 !== d2, [d1, d2]);
  writeFileSync(OUT + 'states-progress.png', Buffer.from((await t.call('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'));
});

add('card source', { settings: { showSec: 2, enterMs: 300, exitMs: 200, cardLink: 'https://t.me/example', cardShowSec: 2 }, only: 'card' }, async (s) => {
  await s.run([
    ['card shows', key('card.show'), { card: true }],
    ['card hides after its time', null, { card: false }, { within: 2500 }],
  ]);
});

// two sources, as in OBS: both hear the scene and the key, each answers its own commands
add('two sources', { settings: { showSec: 2, ...quick, hideOnPause: true, quietScenes: 'Пауза', cardShowSec: 15, cardLink: 'https://t.me/x' }, track: { playing: false }, url: '/toast.html' }, async (s) => {
  await s.run([[null, resume]]);
  const log = await s.t.ev(`logBuf.map((x) => x.msg).join('|')`);
  s.check('first pause: no absurd duration', !/паузы \d{4,}/.test(log), log);
  await s.run([
    ['back from «always»: the toast leaves', [set({ showMode: 'always' }), wait(2500), set({})], hidden],
    [null, set({ resumeSec: 30 })],
    ['a track first seen on pause is announced as new', [mocked({ playing: false, title: 'Skipped', positionMs: 0 }), resume], full],
  ]);
  const t = s.t, c = await s.open('/toast.html?only=card');
  const both = async (label, acts, view, card) => {
    for (const a of [acts].flat()) await a(s);
    let v;
    const ok = await until(async () => { v = { view: (await s.state(t)).view, card: (await s.state(c)).card }; return (view === null || v.view === view) && v.card === card; }, 1500);
    if (label) s.check(label, ok, v);
  };
  await s.run([[null, [scene('Игра'), key('card.show')]]]);
  await both('quiet scene hides the card and the toast', scene('Пауза'), 'hidden', false);
  await both('a hotkey still shows it there', key('card.show'), 'hidden', true);
  await both('a card hidden by hand stays hidden', [key('card.hide'), scene('Игра')], null, false);
  s.check('the toast source has no card of its own', (await s.state(t)).card === false);
  await s.run([[null, [set({ showSec: 30, quietScenes: '' }), scene('Чат'), key('toast.show'), key('card.show')]]]);
  await both('both are up', [], 'full', true);
  await both('a scene turned quiet takes both away', set({ showSec: 30, quietScenes: 'Чат' }), 'hidden', false);
  await s.run([
    ['hotkey mode: leaving a quiet scene shows nothing', [set({ showMode: 'hotkey' }), scene('Пауза'), scene('Игра'), wait(300)], hidden, { on: t }],
    // «Спрятать» through a pause, «always» and the next track
    ['a new track is up before «hide»', [set({}), scene('Игра'), play('H1', { positionMs: 50000 })], full, { on: t }],
    ['«hide» holds through a pause and resume', [key('toast.hide'), pause, resume], hidden, { on: t }],
    ['«hide» holds in «always» mode', set({ showMode: 'always' }), hidden, { on: t }],
    ['«show» takes it back', key('toast.show'), full, { on: t }],
    ['the next track ends «hide»', [key('toast.hide'), mocked({ title: 'H2' })], full, { on: t }],
  ]);
});

// OBS 28 to 29.0: the script cannot reach the page, its words come with /api/now
add('relay', { settings: { showSec: 2, ...quick, hideOnPause: true, quietScenes: 'Пауза', showMode: 'hotkey' } }, async (s) => {
  const relay = (name, cmds) => mocked({ script: { v: 1, state: { scene: name }, cmds } });
  const show = { n: 5000, cmd: 'toast.show', id: '5-1' };
  await s.run([
    ['a browser tab ignores it', relay('Игра', [show]), hidden],
    [null, [() => s.t.ev(`window.obsstudio = {}; 1`), relay('Игра', [show])]],
    ['a new press is run', relay('Игра', [show, { n: 5001, cmd: 'toast.show', id: '5-2' }]), full],
    ['the scene arrives', relay('Пауза', [show]), hidden],
  ]);
});

add('card on its own', { settings: { ...quick, quietScenes: 'Пауза', cardShowSec: 0, cardLink: 'https://t.me/x' }, only: 'card' }, async (s) => {
  await s.run([
    ['shows on its own', null, { card: true }],
    ['hidden on a quiet scene', scene('Пауза'), { card: false }],
    ['back after it', scene('Игра'), { card: true }],
    ['put away by hand stays away', [key('card.hide'), scene('Пауза'), scene('Игра')], { card: false }],
  ]);
});

// settings that cannot be read: nothing shows, however long it takes, and the dock is told why
add('unread settings', { settings: { showMode: 'always' }, url: null }, async (s) => {
  await s.m.set({ settingsFail: true });
  const t = await br.tab(s.m.base + '/toast.html');
  await t.wait('settingsFailed > 22', 20000); await t.sync();
  s.check('still nothing after more than twenty failed reads', (await s.state(t)).view === 'hidden', await s.state(t));
  s.check('and the reason is named', (await t.ev('toastWhy()[0]')) === 'settings', await t.ev('toastWhy()'));
  await s.m.set({ settingsFail: false });
  s.check('once they are read it shows', await t.wait(`view === 'full'`, 3000));
  await t.close();
});

// the journal of an outage: its lines wait for the server, and a second outage is written too
add('journal over an outage', { settings: { showMode: 'always' } }, async (s) => {
  const { t } = s, own = `window.__fetch ||= window.fetch;`;
  const outage = async (n) => {
    await t.ev(`${own} window.fetch = () => Promise.reject(new TypeError('down')); log('во время сбоя ${n}'); 1`); await sleep(2600);
    await t.ev(`window.fetch = window.__fetch; 1`); await t.sync(); await sleep(2300);
  };
  await outage(1); await outage(2);
  const msgs = (await s.m.get('/api/log')).entries.map((e) => e.msg);
  s.check('lines written meanwhile arrive once', [1, 2].every((n) => msgs.filter((x) => x === `во время сбоя ${n}`).length === 1), msgs.slice(-8));
  s.check('both failures are written', msgs.filter((x) => x.includes('опрос не удался')).length === 2, msgs.slice(-8));
});

add('hide and pin', { settings: { showMode: 'change', showSec: 3, ...quick, hideOnPause: false, quietScenes: 'Пауза' } }, async (s) => {
  const up = { view: 'full', pinned: true };
  await s.run([
    ['a pinned toast is up', key('toast.pin'), up],
    ['«hide» takes a pinned toast away', key('toast.hide'), hidden],
    ['a colour applied after «hide»: still hidden', set({ accent: '#ff0000' }), hidden],
    ['a pause and a resume: still hidden', [pause, resume], hidden],
    ['another change of settings, always mode: still hidden', set({ accent: '#00ff00', showMode: 'always' }), hidden],
    ['the next track: the pin shows it again', mocked({ title: 'H2' }), full],
    ['an explicit show takes it back', [key('toast.hide'), key('toast.show')], full],
    ['«pin» after «hide» is an explicit show', [key('toast.hide'), key('toast.pin')], up],
    ['the dock box unpins a hidden toast without showing it', [key('toast.hide'), key('toast.unpin')], { view: 'hidden', pinned: false }],
    ['a second «unpin» changes nothing', key('toast.unpin'), { pinned: false }],
    ['a pinned toast shows on a quiet scene', [key('toast.pin'), scene('Пауза')], full],
    ['a hidden one stays hidden on the quiet scene', [key('toast.hide'), scene('Игра'), scene('Пауза')], hidden],
    ['the dock box pins', [scene('Игра'), key('toast.unpin'), key('toast.pinon')], up],
    ['pinned a moment ago by a hotkey, it stays pinned', key('toast.pinon'), up],
    ['the dock box after «hide» shows and pins', [key('toast.hide'), key('toast.pinon')], up],
    ['«hide» holds over a reload of the source', [key('toast.unpin'), set({ showMode: 'always' }), key('toast.hide'), reload, wait(700)], hidden],
    ['and over a moment without a track', [mocked({ hasTrack: false }), mocked({ hasTrack: true })], hidden],
    ['until the next track', mocked({ title: 'H3' }), full],
    ['which a reload does not undo', [reload, wait(700)], full],
  ]);
});

// a source of its own for the QR card waits for the first usable settings before it shows anything
const link = { cardLink: 'https://example.com/' };
for (const lag of [100, 1200]) {
  add(`card waits, settings after ${lag} ms`, { settings: { ...link, cardEvery: 5, cardShowSec: 15 }, track: { hasTrack: false }, url: null }, async (s) => {
    await s.m.set({ settingsLag: lag });
    let t = s.t = await s.open('/toast.html?only=card'); await sleep(1500);
    let v = await t.ev(`({ on: cardOn, stays: cardStays() })`);
    s.check('plan 5/15: the card waits for its first interval', !v.on && !v.stays, v);
    // a permanent card: not before the settings, then shown
    await s.m.settings({ ...link, cardEvery: 0 });
    await t.go(s.m.base + '/toast.html?only=card&again');
    if (lag > 900) { await sleep(500); v = await t.ev('cardOn'); s.check('permanent card, settings still on their way: nothing yet', v === false, v); }
    await t.wait('settingsRev >= 0');
    await s.is('permanent card: shown', { card: true }, 2000);
    s.check('and stays', await t.ev('cardStays()') === true);
  });
}
add('card schedule', { settings: { ...link, cardEvery: 5, cardShowSec: 2 }, track: { hasTrack: false }, only: 'card' }, async (s) => {
  await s.run([[null, () => s.t.ev(`cardLast = Date.now() - 5 * 60000 - 100; 1`)]]);
  await s.is('when the interval has come the card shows', { card: true }, 2000);
  await s.is('and goes after its seconds', { card: false }, 2600);
});
add('card and a failing server', { settings: { ...link, cardEvery: 0 }, track: { hasTrack: false }, url: null }, async (s) => {
  await s.m.set({ settingsFail: true });
  const t = s.t = await br.tab(s.m.base + '/toast.html?only=card');
  await sleep(2000);
  s.check('settings that do not load: no card yet', await t.ev('cardOn') === false);
  await s.m.set({ settingsFail: false });
  await s.is('after the server recovers the card shows', { card: true }, 3000);
  // put away by hand: stays away through a settings change
  await t.key('card.hide');
  await s.m.settings({ ...link, cardEvery: 0, accent: '#123456' });
  await t.wait('settingsRev === 3', 3000); await sleep(600);
  await s.is('hidden by hand: stays hidden after a settings change', { card: false });
  await t.close();
});
add('card on a quiet start', { settings: { ...link, cardEvery: 0, quietScenes: 'Пауза' }, track: { hasTrack: false }, url: null }, async (s) => {
  // the scene comes before the settings
  await s.m.set({ settingsLag: 800 });
  s.t = await br.tab(s.m.base + '/toast.html?only=card');
  await s.t.wait(`typeof scriptState === 'function'`);
  await s.t.emit('tunaToast:script', { scene: 'Пауза' }); await sleep(2000);
  await s.is('quiet scene: no card', { card: false });
  await s.t.emit('tunaToast:script', { scene: 'Игра' });
  await s.is('the quiet scene is over: the card is back', { card: true });
  await s.t.close();
});
add('demo', { settings: { ...link, cardEvery: 5 }, url: null }, async (s) => {
  await s.m.set({ settingsLag: 1200 });
  const t = await br.tab(s.m.base + '/toast.html?demo');
  s.check('the demo runs without the settings', await t.wait(`typeof DEMO !== 'undefined' && DEMO === true && cur !== null && settingsRev < 0`, 1000), await t.ev(`typeof DEMO`));
  await t.close();
});

// going live, a quiet scene, a pause and a pin together
const base = { ...quick, showSec: 3, showMode: 'always', onLive: false };
add('on air, quiet, pause', { settings: { ...base, onlyLive: true, quietScenes: 'Пауза' }, only: 'toast' }, async (s) => {
  const asked = [live(true, 'Пауза'), key('toast.show'), live(true, 'Игра')];
  await s.run([
    ['off air: hidden', live(false), hidden],
    ['going live brings it to its rest without the «on live» trigger', live(true), full],
    ['asked for in a quiet scene, on pause: a change of scene leaves it', [...asked, pause, ...asked], full],
    [null, [resume, pause, set({ onlyLive: true, quietScenes: 'Пауза', hideOnPause: false }), wait(2100)]],
    ['a quiet scene hides it', live(true, 'Пауза'), hidden],
    ['after a quiet scene, on pause, it comes back', live(true, 'Игра'), full],
  ]);
});

add('asked for on pause, reminders, links', { settings: base, track: { playing: false }, only: 'toast' }, async (s) => {
  await s.run([
    ['on pause: hidden', null, hidden, { within: 2500 }],
    ['«show» on pause outlasts the 2 s pause timer', [key('toast.show'), wait(2300)], full],
    ['and leaves after its time', null, hidden, { within: 1500 }],
    ['a pin is stronger than a pause', [key('toast.pin'), wait(3000)], full],
    ['unpinned on pause: hidden', key('toast.pin'), hidden],
    ['no reminder right after the page loads', [set({ showMode: 'hotkey', remindMin: 10 }), resume, reload, wait(1200)], hidden],
    [null, [set({ showMode: 'change', minPlaySec: 3 }), play('B'), pause, wait(3000), resume, set({ showMode: 'change', minPlaySec: 3, resumeSec: 600 })]],
    ['a track paused over its wait is still announced', null, full, { within: 3000 }],
    [null, reload],
  ]);
  const size = await s.t.ev(`Object.defineProperty(window, 'innerWidth', { value: 1920, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 340, configurable: true }); fitStage(); document.body.style.transform`);
  s.check('a wide low source keeps the toast size', size === '', size);
  s.check('a short colour is written out in full', await s.t.ev(`TOAST_NORMALIZE({ accent: '#fff' }).accent`) === '#ffffff');
  s.check('a number out of range takes the default', await s.t.ev(`TOAST_NORMALIZE({ titleSize: 90 }).titleSize === TOAST_DEFAULTS.titleSize`) === true);
});

add('card: air and links', { settings: { ...base, onlyLive: true, cardEvery: 0, cardShowSec: 0, cardLink: 'https://t.me/x' }, only: 'card' }, async (s) => {
  const track = { ...base, cardEvery: 0, cardShowSec: 0, cardSource: 'track' };
  await s.run([
    ['off air: the card that stays is put away', live(false), { card: false }],
    ['on air: it is back', live(true), { card: true }],
    [null, set({ cardEvery: 0, cardShowSec: 0, cardSource: 'track' })],
  ]);
  s.check('a track card without a link is not on screen', await s.t.ev(`!card.classList.contains('show') && cardWhy()[0] === 'nolink'`) === true, await s.t.ev('cardWhy()'));
  s.base = track;
  await s.run([
    ['and comes with the link', play('C', { links: { track: 'https://open.spotify.com/track/abc' } }), { onScreen: true }],
    [null, [key('card.hide'), set({ cardSource: 'custom' }), set({}), play('D', { links: null })]],
    ['the hotkey does not switch off a card that waits for a link', [key('card.show'), key('card.toggle')], { card: true }],
  ]);
});

add('pin over reload, lost server', { settings: base, track: { title: 'E' }, only: 'toast' }, async (s) => {
  await s.run([
    ['a pinned toast comes back after a reload on pause', [key('toast.pin'), pause, wait(2100), reload], full],
    ['pinned and hidden by hand: the next track brings it back', [key('toast.hide'), play('F')], full],
    [null, [key('toast.pin'), set({ showMode: 'hotkey', showSec: 6 }), pause, wait(2100)]],
    ['asked for on pause, then play: it stays its time', [key('toast.show'), wait(800), resume], full],
    ['and then leaves', null, hidden, { within: 6000 }],
    ['«always», loaded on pause: on screen', [set({ hideOnPause: false }), pause, reload], full],
  ]);
  // the cover comes a poll after the track, and the server goes away
  const src = `document.querySelector('.cover').getAttribute('src')`;
  await s.run([[null, [mocked({ cover: '' }), play('No cover yet'), mocked({ cover: '#136,#0cf' })]]]);
  s.check('a cover that arrives late is taken', await s.t.wait(`(() => { const c = document.querySelector('.cover'); return c.complete && c.naturalWidth > 0 && c.getAttribute('src').startsWith('/api/art'); })()`, 3000), await s.t.ev(src));
  await s.m.set({ dead: true }); await sleep(1500);
  await s.is('one missed poll: still there', full);
  await s.is('the server is gone: hidden', hidden, 6000);
  await s.m.set({ dead: false });
  await s.is('it is back: shown again', full, 2500);
});

// what the toast page tells the dock about its own state: toast and card apart, each with a code
const told = { showMode: 'change', showSec: 3, cardShowSec: 15, ...quick, hideOnPause: false, quietScenes: 'Пауза', cardEvery: 0, cardSource: 'custom', cardLink: 'https://t.me/x' };
add('what the dock is told', { settings: told, track: { hasTrack: false, playing: false }, url: '/toast.html' }, async (s) => {
  const t = s.t, c = await s.open('/toast.html?only=card');
  const why = async () => [await t.ev('toastWhy()[0]'), await c.ev('cardWhy()[0]')];
  const says = async (label, i, code, within = 1500) => { let v; const ok = await until(async () => (v = await why())[i] === code, within); s.check(label, ok, v); };
  const act = (...acts) => s.run([[null, acts]]);
  await says('no track', 0, 'no-track');
  await act(play('W1'));
  await says('a new track: shown', 0, 'shown');
  await says('after the show: done, the track is playing', 0, 'done', 4000);
  await act(key('toast.pin'));
  await says('pinned: shown', 0, 'shown');
  s.check('and says so', (await t.ev('toastWhy()[1]')).includes('закреплён'), await t.ev('toastWhy()'));
  await act(key('toast.hide'));
  await says('hidden by hand', 0, 'hand');
  await act(mocked({ title: 'W2' }), key('toast.hide'), key('toast.show'), wait(3500));
  if (await t.ev('pinned')) await act(key('toast.pin'), wait(3500)); // a pin shows even on a quiet scene: let it go
  await act(scene('Пауза'));
  await says('a quiet scene: for the toast', 0, 'quiet');
  await says('and for the card, apart', 1, 'quiet');
  await act(scene('Игра'), set({ showMode: 'hotkey' }));
  await says('the hotkey mode waits', 0, 'wait', 4000);
  await act(set({ showMode: 'hotkey', hideOnPause: true }), pause);
  await says('a pause with «hide on pause»', 0, 'paused', 3000);
  await act(resume, set({}));
  await says('the card says it waits for a hotkey', 1, 'wait');
  await c.ev(`cardShow('тест'); 1`);
  await says('the card up', 1, 'shown');
  await c.ev(`cardHide('тест'); 1`);
  await act(set({ cardLink: '' }));
  await says('no link: no QR, said so', 1, 'nolink');
  await c.ev(`cardShow('тест'); 1`);
  const empty = await c.ev(`[document.querySelector('.card').classList.contains('show'), cardWhy()[1], TOAST_DEFAULTS.cardLink + TOAST_DEFAULTS.cardText]`);
  s.check('no link: no card on air, and it asks for the link', empty[0] === false && empty[1].includes('Впишите ссылку') && empty[2] === '', empty);
  await c.ev(`cardHide('тест'); 1`);
  await act(set({}));
  let posted;
  s.check('the state sent with the journal carries each source\'s reason and whether the scene is known', await until(async () => {
    posted = await s.m.get('/api/log');
    return Array.isArray(posted.toast?.why) && typeof posted.toast?.sceneKnown === 'boolean' && Array.isArray(posted.card?.why);
  }, 3000), posted);
  // OBS takes the card source off air: the report must not claim it is on screen
  const report = async (test) => { let v; const ok = await until(async () => test(v = (await s.m.get('/api/log')).card), 3000); return [ok, v]; };
  await c.emit('obsSourceActiveChanged', { active: false });
  s.check('a source off air: not reported as shown', ...await report((v) => v.on === false && v.why[0] === 'offscene'));
  await c.emit('obsSourceActiveChanged', { active: true });
  s.check('a source on air again: its own reason', ...await report((v) => v.why[0] !== 'offscene'));
});

// the dock's commands come with the poll: each is run once, and a reload does not run the last one again
add('commands from the dock', { settings: { showMode: 'always' } }, async (s) => {
  const cmd = (n, name) => mocked({ cmd: { n, cmd: name } });
  await s.run([
    ['up to begin with', null, full],
    ['toast hides on a dock command', cmd(1, 'toast.hide'), hidden],
    ['and shows on the next one', cmd(2, 'toast.show'), full],
    ['reload does not replay the old command', [cmd(3, 'toast.show'), key('toast.hide'), reload, wait(700)], hidden],
  ]);
});

add('card links', { settings: { cardSource: 'album', showMode: 'always' }, track: { links: { track: 'https://open.spotify.com/track/X', album: 'https://open.spotify.com/album/Y' } }, only: 'card' }, async (s) => {
  const got = await s.t.ev('cardLink()');
  s.check('the chosen link reaches the card', got === 'https://open.spotify.com/album/Y', got);
});

// «Показать тост для примера» in the OBS script window: a sample when nothing plays, off air it enters three times
add('sample', { settings: { ...quick, showSec: 1, minPlaySec: 1 }, track: { hasTrack: false }, only: 'toast' }, async (s) => {
  const press = (id, again = true) => (s) => s.t.emit('tunaToast:command', { cmd: 'toast.sample', id, again });
  // entrances that can be seen: «show» going on after a frame without it
  await s.t.ev(`window.__in = 0; let on = false; new MutationObserver(() => { const now = el.classList.contains('show'); if (now && !on) __in++; on = now; })
    .observe(el, { attributes: true, attributeFilter: ['class'] }); 1`);
  const entered = async (label, n) => { const got = await s.t.ev('__in'); s.check(label, got === n, got); };
  await s.run([
    ['shown with nothing playing', press('1'), full],
    ['«nothing plays» and showSec do not take it away', [wait(2500), (s) => s.t.sync()], full],
    ['still up after the third entrance', wait(4500), full],
  ]);
  await entered('it entered three times', 3);
  await s.run([['«Спрятать» takes it', key('toast.hide'), hidden]]);
  await s.run([['put away between entrances, it stays away', [press('2'), key('toast.hide'), wait(3500)], hidden]]);
  await entered('one entrance of the second sample', 4);
  await s.run([['shown again, then on air: the made-up track goes', [press('3'), live(true), wait(3500)], hidden]]);
  await entered('no replays on air', 5);
  await s.run([['without «again», once', [key('toast.hide'), live(false), press('4', false), wait(3500)], full]]);
  await entered('one entrance', 6);
});

// OBS gives every browser source «body { margin: 0px auto }»: a body narrowed by «Размер» must stay at the left
add('size under the css of OBS', { settings: { ...quick, size: 1.5 }, only: 'toast' }, async (s) => {
  await s.t.ev(`document.head.insertAdjacentHTML('beforeend', '<style>body { margin: 0px auto; overflow: hidden; }</style>'); 1`);
  const x = await s.t.ev('document.body.getBoundingClientRect().x');
  s.check('the body is not pushed aside', x === 0, x);
});

// the dock's «Показать тост»: one plain showing for showSec, on air or not, with a track or without
add('dock show', { settings: { ...quick, showSec: 2, showMode: 'hotkey' }, only: 'toast' }, async (s) => {
  await s.t.ev(`window.__in = 0; let on = el.classList.contains('show'); new MutationObserver(() => { const now = el.classList.contains('show'); if (now && !on) __in++; on = now; })
    .observe(el, { attributes: true, attributeFilter: ['class'] }); 1`);
  const entered = async (label, n) => { const got = await s.t.ev('__in'); s.check(label, got === n, got); };
  const lasts = async (label) => { const got = await s.t.ev('settleMs'); s.check(label, got === 2000, got); };
  await s.run([['off air', [live(false), mocked({ cmd: { n: 1, cmd: 'toast.show' } })], full]]);
  await lasts('for showSec, not for the time of the sample');
  await s.run([['and leaves', wait(2600), hidden], ['stays away', wait(3500), hidden]]);
  await entered('it entered once', 1);
  await s.run([['on air', [live(true), mocked({ cmd: { n: 2, cmd: 'toast.show' } })], full], ['«Спрятать» takes it at once', mocked({ cmd: { n: 3, cmd: 'toast.hide' } }), hidden]]);
  await entered('once more', 2);
  await s.run([['no track, off air: the made-up one', [live(false), mocked({ hasTrack: false }), mocked({ cmd: { n: 4, cmd: 'toast.show' } })], full]]);
  await lasts('for showSec too');
  await s.run([['and leaves', wait(2600), hidden], ['stays away', wait(1500), hidden]]);
  await entered('and once', 3);
  s.check('nothing of it is left', await s.t.ev('cur === null') === true);
  // pressed while the sample of the script window is running: the further entrances are off
  await s.run([[null, (s) => s.t.emit('tunaToast:command', { cmd: 'toast.sample', id: 'ds', again: true })], ['over a running sample', mocked({ cmd: { n: 5, cmd: 'toast.show' } }), full], ['leaves after showSec', wait(2600), hidden], ['no more entrances', wait(4000), hidden]]);
  await entered('one for the sample', 4);
});

// «Авто»: the side by the place of the source in the frame, told by the OBS script
const at = (l, r, t, b, turned = false) => (s) => s.each((x) => x.emit('tunaToast:script', { scene: 'Игра', streaming: s.air || false, place: { l, r, t, b, turned } }));
add('auto side', { settings: { ...quick, side: 'auto', anchor: 'auto', animation: 'slide', animVariant: 'plain', showSec: 0 }, only: 'toast' }, async (s) => {
  const show = [key('toast.hide'), wait(250), key('toast.show')];
  // from: where it starts, as a sign on each axis (0: does not move) and whether it fades
  const aim = async (label, want) => { await sleep(150); const got = await s.t.ev(`(() => { const [x, y] = el.style.getPropertyValue('--from').match(/translate\\((.*?), (.*?)\\) scale/).slice(1);
    const sign = (v) => (v === '0px' ? 0 : v.includes('-') ? -1 : 1);
    return [el.className.match(/side-(.)/)[1], sign(x), sign(y), +el.style.getPropertyValue('--o-from')].join(); })()`); s.check(label, got === want, got); };
  await s.run([['up', [], full]]);
  await aim('nothing known: from the right', 'r,1,0,1');
  await s.run([['at the left edge, on screen', [live(false), at(0, 1280, 400, 420)], full]]);
  await aim('it does not jump while it is up', 'r,1,0,1');
  await s.run([['put away', key('toast.hide'), hidden]]);
  await aim('and leaves by the new side from where it stood', 'r,-1,0,1');
  await s.run([['shown again', [wait(250), key('toast.show')], full]]);
  await aim('then it stands and enters at the left', 'l,-1,0,1');
  for (const [label, place, want] of [
    ['a corner: from the side', at(0, 1280, 820, 0), 'l,-1,0,1'],
    ['the bottom', at(600, 680, 820, 0), 'b,0,1,1'],
    ['the top, within two pixels', at(600, 680, 2, 818), 't,0,-1,1'],
    ['a gap of 30: a short move with a fade', at(30, 1250, 400, 420), 'l,-1,0,0'],
    ['rotated at the right edge: the same', at(1280, 0, 400, 420, true), 'r,1,0,0'],
    ['a strip from edge to edge: as before, the right', at(0, 0, 820, 0), 'r,1,0,1'],
    ['pulled out by less than the margin: at its edge', at(-30, 1310, 400, 420), 'l,-1,0,1'],
    ['pulled out by more: the plate stays in the picture', at(-200, 1480, 400, 420), 'r,-1,0,1'],
  ]) { await s.run([[null, [place, ...show]]]); await aim(label, want); }
  await s.run([[null, [set({ animation: 'drop', animVariant: 'fall' }), at(1280, 0, 820, 0), ...show]]]);
  await aim('a fall away from the top is a short move', 'r,1,0,0');
  await s.run([[null, [set({ side: 'l', anchor: 'l' }), at(500, 780, 400, 420), ...show]]]);
  await aim('a side chosen by hand is literal in the middle of the picture', 'l,-1,0,1');
});

// the card has «Авто» too: it stands and enters by the side of its own source, not of the toast's
add('card auto side', { settings: { ...quick, exitMs: 200, cardSide: 'auto', animation: 'slide', animVariant: 'plain', cardShowSec: 0, cardLink: 'https://t.me/x' }, only: 'card' }, async (s) => {
  const put = (l, r, t, b, scene = 'Игра', air = false) => s.t.emit('tunaToast:script', { scene, streaming: air, place: { l: 640, r: 640, t: 820, b: 0 }, cardPlace: { l, r, t, b, w: 640, h: 520, turned: false } });
  const is = async (label, want, ms = 1000) => { let got; for (const end = Date.now() + ms; ;) { got = await s.t.ev(`(() => { const [x, y] = card.style.getPropertyValue('--from').match(/translate\\((.*?), (.*?)\\) scale/).slice(1);
    const sign = (v) => (v === '0px' ? 0 : v.includes('-') ? -1 : 1); return [card.className.match(/side-(.)/)[1], sign(x), sign(y), card.style.getPropertyValue('--o-from').trim(), card.classList.contains('show')].join(); })()`); if (got === want || Date.now() > end) break; await sleep(50); } s.check(label, got === want, got); };
  await is('without the script it comes from the right', 'r,1,0,1,true', 4000);
  await put(0, 1280, 0, 560); await is('told the place for the first time: over to the left', 'l,-1,0,1,true');
  await put(640, 640, 560, 0); await sleep(150); await is('dragged: it waits until the source rests', 'l,-1,0,1,true', 0);
  await is('then stands at the bottom', 'b,0,1,1,true', 1500);
  await put(640, 640, 300, 260); await is('in the middle: a short move with a fade', 'b,0,1,0,true', 1500);
  await put(1280, 0, 0, 560, 'Игра', true); await sleep(1000); await is('on air a card that hangs does not move', 'b,0,1,0,true', 0);
  await s.t.key('card.toggle'); await sleep(300); await s.t.key('card.toggle'); await is('shown anew: at the new side', 'r,1,0,1,true');
  await put(0, 1280, 0, 560, 'Игра', true); await sleep(900); await is('moved on air again: it stays', 'r,1,0,1,true', 0);
  await put(0, 1280, 0, 560, 'Игра', false); await is('the broadcast is over: over to its side', 'l,-1,0,1,true');
  await put(0, 1280, 0, 560, 'Разговор', true); await is('another scene on air: it moves over', 'l,-1,0,1,true');
  await s.t.emit('obsSourceActiveChanged', { active: false }); await s.t.emit('obsSourceActiveChanged', { active: true }); await is('its scene comes on: out of sight first', 'l,-1,0,1,false', 0);
  await put(1280, 0, 0, 560, 'Чат', true); await is('and in from the right side', 'r,1,0,1,true');
});

// how long the card stays in the picture after `act` sends it away, ms
const leaves = (t, exit, act) => t.ev(`(async () => { ${act} const t = performance.now(); while (getComputedStyle(card).visibility === 'visible' && performance.now() - t < ${exit} * 4) await new Promise((r) => setTimeout(r, 10)); return Math.round(performance.now() - t); })()`);

// both at one place: the card stands on the toast's line and makes way for it
add('one place for two', { settings: { ...quick, fit: 'fixed', exitMs: 200, side: 'auto', anchor: 'auto', cardSide: 'auto', animation: 'slide', cardShowSec: 0, cardLink: 'https://t.me/x', showMode: 'change', showSec: 0 }, only: 'toast' }, async (s) => {
  const c = await s.open('/toast.html?only=card'), T = { l: 1280, r: 0, t: 820, b: 0, w: 640, h: 260 }, C = { l: 1280, r: 0, t: 560, b: 0, w: 640, h: 520 };
  for (const [t, h] of [[s.t, 260], [c, 520]]) await t.call('Emulation.setDeviceMetricsOverride', { width: 640, height: h, deviceScaleFactor: 1, mobile: false });
  let at = [T, C]; const tell = async (a = at[0], b = at[1], scene = 'Игра') => { at = [a, b]; for (const t of [s.t, c]) await t.emit('tunaToast:script', { scene, streaming: true, place: a, cardPlace: b }); };
  // the bottom and the top edge of the card and the toast in the frame
  const edges = async () => { const q = await c.ev(`(() => { const r = card.getBoundingClientRect(); return [r.top, r.bottom, +card.classList.contains('show')]; })()`), p = await s.t.ev(`(() => [el.offsetTop, el.offsetTop + el.offsetHeight])()`); return [q[0] + at[1].t, q[1] + at[1].t, p[0] + (at[0]?.t ?? 0), p[1] + (at[0]?.t ?? 0), q[2]].map(Math.round); };
  const is = async (label, ok, ms = 2500) => { let got; for (const end = Date.now() + ms; ;) { got = await edges(); if (ok(...got) || Date.now() > end) break; await sleep(60); } s.check(label, ok(...got), got.join()); };
  const near = (a, b) => Math.abs(a - b) < 2;
  await tell(); await s.t.wait('!!cur'); await sleep(500); await s.t.key('toast.show'); // past the start of the broadcast
  await is('the toast is up: the card stands above it', (ct, cb, tt, tb, on) => on && near(cb, tt - 12));
  await s.t.key('toast.hide'); await is('the toast has gone: the card is on its line', (ct, cb, tt, tb, on) => on && near(cb, tb));
  await tell({ ...T, l: 640, r: 640 }, { ...C, l: 640, r: 640 }); await is('both moved to the bottom while it is away: the card is on the new line', (ct, cb, tt, tb) => near(cb, tb) && tb > 1030, 5000);
  await tell(T, C);
  await s.t.key('toast.show'); await is('and up again', (ct, cb, tt) => near(cb, tt - 12));
  // the toast comes up while the card is on its way out: the card goes on leaving from where it is
  await s.t.key('toast.hide'); await is('alone on its line', (ct, cb, tt, tb, on) => on && near(cb, tb)); await sleep(400);
  const away = await leaves(c, 200, `dispatchEvent(new CustomEvent('tunaToast:command', { detail: { cmd: 'card.hide' } })); toastSays = { ...toastSays, up: true, at: Date.now() }; makeWay();`);
  s.check('the toast comes while the card leaves: it is not cut off', away > 150, away);
  await c.key('card.show'); await s.t.key('toast.show'); await is('both are up again', (ct, cb, tt, tb, on) => on && near(cb, tt - 12));
  await tell({ ...T, t: 0, b: 820 }, { ...C, t: 0, b: 560 }, 'Вверху'); await is('at the top it steps down', (ct, cb, tt, tb) => near(ct, tb + 12));
  await tell(T, C, 'Игра'); await s.each((x) => x.ev(`applySettings({ ...S, size: .8, rotate: 0, cardRotate: 4 }); 0`)); // the plate's margin follows its size, the card's does not
  const ends = async () => [await c.ev('card.offsetLeft + card.offsetWidth + parseFloat(card.style.getPropertyValue("--over"))'), await s.t.ev('(el.offsetLeft + el.offsetWidth) * stageScale')];
  s.check('a smaller toast: both end on one line', await until(async () => { const [a, b] = await ends(); return near(a, b); }, 5000), await ends());
  await s.t.key('toast.show'); // new settings put it back to where its mode rests
  const top = async () => 820 + await s.t.ev('el.offsetTop * stageScale'); let gap;
  s.check('a tilted card keeps the gap from its lowest corner', await until(async () => { gap = await top() - (await edges())[1]; return gap > 8 && gap < 16; }, 5000), gap);
  await s.each((x) => x.ev(`applySettings({ ...S, size: 1, cardRotate: 0 }); 0`)); await s.t.key('toast.show');
  await tell({ ...T, l: 0, r: 1280 }, C, 'Порознь'); await is('apart: the card stands in the middle of its source', (ct, cb) => near((ct + cb) / 2, 820));
  await tell(T, C, 'Игра'); await is('together again', (ct, cb, tt) => near(cb, tt - 12));
  await tell(null, C, 'Без тоста'); await is('no toast in the scene: as if alone', (ct, cb) => near((ct + cb) / 2, 820));
  await tell(T, C, 'Игра'); await s.each((x) => x.ev(`applySettings({ ...S, cardQR: 320 }); 0`));
  await is('no room for both: the card is away while the toast is up', (ct, cb, tt, tb, on) => !on);
  s.check('and says so', (await c.ev(`cardWhy()[1]`)).startsWith('Уступила место'));
  await s.t.key('toast.hide'); await is('and back after it', (ct, cb, tt, tb, on) => on === 1);
  await s.each((x) => x.ev(`applySettings({ ...S, showMode: 'always' }); 0`)); await s.t.key('toast.show');
  await sleep(600); await is('a toast that stays does not keep it away', (ct, cb, tt, tb, on) => on === 1 && near((ct + cb) / 2, 820));
  await s.each((x) => x.ev(`applySettings({ ...S, showMode: 'change', cardQR: 150, cardSide: 'r' }); 0`)); await is('a side chosen by hand: the card stays where it was put', (ct, cb) => near((ct + cb) / 2, 820));
});

// the schedule keeps for its scene; a card without a link and a toast without a track show an example, off air only
const seen = async (s, label, on, within) => s.check(label, await until(async () => await s.t.ev(`card.classList.contains('show')`) === on, within));
add('card waits for its scene', { settings: { ...quick, cardEvery: 5, cardShowSec: 15, cardLink: 'https://t.me/x' }, track: { hasTrack: false }, only: 'card' }, async (s) => {
  const shown = () => s.t.ev(`card.classList.contains('show')`);
  await s.t.ev(`sourceActive = false; cardLast = Date.now() - 6 * 60000; 0`); await sleep(2200);
  s.check('due while the scene is away: it is not spent', await shown() === false);
  await s.t.ev(`sourceActive = true; 0`); await seen(s, 'and comes with the scene', true, 3000);
});
add('examples', { settings: { ...quick, cardShowSec: 0, cardLink: '' }, track: { hasTrack: false }, only: 'card' }, async (s) => {
  const shown = () => s.t.ev(`card.classList.contains('show')`), air = (on, more = {}) => s.each((t) => t.emit('tunaToast:script', { scene: 'Игра', streaming: on, recording: false, ...more }));
  const press = (cmd, id) => s.t.emit('tunaToast:command', { cmd, id });
  await air(false); await sleep(300); s.check('no link: nothing is up', await shown() === false);
  await press('card.sample', 'x1'); await seen(s, 'an example card off air', true, 2000);
  await air(true); await seen(s, 'the broadcast starts: it goes', false, 2000);
  await press('card.sample', 'x2'); await press('card.show', 'x3'); await sleep(400); s.check('on air no example comes', await shown() === false);
  await air(false, { virtualcam: true }); await press('card.sample', 'x4'); await sleep(400); s.check('nor to the virtual camera', await shown() === false && await s.t.ev('live') === true);
  const t = await s.open('/toast.html?only=toast'); await air(false); await sleep(300);
  await t.emit('tunaToast:command', { cmd: 'toast.show', id: 'x5' }); await sleep(900); s.check('the hotkey without a track off air: the sample', await t.ev(`el.classList.contains('show') && !!el.innerText.trim()`) === true);
});
add('card onward', { settings: { ...quick, exitMs: 300, exitTo: 'on', animation: 'slide', animVariant: 'plain', side: 'r', cardSide: 'r', cardShowSec: 0, cardLink: 'https://t.me/x' }, only: 'card' }, async (s) => {
  await seen(s, 'it is up', true, 3000); await sleep(500);
  const x = () => s.t.ev(`new DOMMatrix(getComputedStyle(card).transform).e`);
  await s.t.key('card.hide'); await sleep(600); s.check('in from the right, out to the left', await x() < -5, await x());
  await s.t.key('card.show'); await sleep(40); const back = await x(); s.check('and in from the right again', back >= 0, back);
  // OBS 28 (Chromium 103) hands «0.0px» back as «0px»: the round every two seconds must not take that for a move and cut the card off
  await sleep(500); const ms = await leaves(s.t, 300, `card.style.setProperty('--aside', '0px'); cardHide('пульт'); await new Promise((r) => setTimeout(r, 60)); makeWay();`);
  s.check('leaves to the end when the round comes', ms > 200, ms);
});

// «Дальше по ходу»: in by one edge, out by the other, in by the first again
add('passing through', { settings: { ...quick, enterMs: 300, exitMs: 300, side: 'r', anchor: 'l', exitTo: 'on', animation: 'slide', animVariant: 'plain', showSec: 0 }, only: 'toast' }, async (s) => {
  // positions of the plate's left edge while it moves, sampled by the page itself
  const path = async (cmd) => JSON.parse(await s.t.ev(`(async () => { const xs = []; dispatchEvent(new CustomEvent('tunaToast:command', { detail: { cmd: '${cmd}' } }));
    const t = performance.now(); while (performance.now() - t < 450) { await new Promise((r) => setTimeout(r, 15)); if (getComputedStyle(el).visibility === 'visible') xs.push(Math.round(el.getBoundingClientRect().left)); }
    return JSON.stringify(xs); })()`));
  const monotone = (xs) => xs.every((v, i) => !i || v <= xs[i - 1] + 1);
  await s.run([['up at the left', wait(500), full]]);
  for (const round of [1, 2]) {
    const out = await path('toast.hide'); s.check(`${round}: leaves to the left`, monotone(out) && out.at(-1) < 0, out.join());
    await s.t.wait(`getComputedStyle(el).visibility === 'hidden'`);
    const into = await path('toast.show'); s.check(`${round}: enters from the right`, monotone(into) && into[0] > 300 && into.at(-1) >= 0 && into.at(-1) < 100, into.join());
  }
  // called back on its way out: from where it is, not from the start
  await s.t.key('toast.hide'); await sleep(150);
  const back = await path('toast.show'); s.check('called back: returns from where it was', Math.max(...back) < 100, back.join());
  await s.run([[null, [set({ side: 'auto', anchor: 'auto' }), at(1280, 0, 820, 0), key('toast.hide'), wait(400), key('toast.show'), wait(400)]]]);
  const out = await path('toast.hide'); s.check('«Авто»: goes on a little and dissolves, no wide source needed', monotone(out) && out[0] - out.at(-1) > 40 && out.at(-1) > 0 && await s.t.ev(`getComputedStyle(el).getPropertyValue('--o-from').trim()`) === '0', out.join());
});

// the source comes on air in a scene where it stands elsewhere: the script says so a moment later
add('auto side, a new scene', { settings: { ...quick, side: 'auto', anchor: 'auto', animation: 'slide', animVariant: 'plain', showMode: 'always' }, only: 'toast' }, async (s) => {
  const active = (on) => (s) => s.t.emit('obsSourceActiveChanged', { active: on });
  const side = async (label, want) => { const got = await s.t.ev(`el.className.match(/side-(.)/)[1] + el.classList.contains('show')`); s.check(label, got === want, got); };
  await s.run([['up at the right', at(1280, 0, 820, 0), full], [null, [active(false), active(true)]]]);
  await side('waits out of sight', 'rfalse');
  await s.run([[null, [at(0, 1280, 820, 0), wait(300)]]]);
  await side('enters at the left', 'ltrue');
  await s.run([[null, [active(true), active(false)]]]);
  await side('gone again at once: not left hidden', 'ltrue');
});

// the source is dragged while the sample is up: it enters again from the new side, once it rests
add('auto side, dragged', { settings: { ...quick, side: 'auto', anchor: 'auto', animation: 'slide' }, track: { hasTrack: false }, only: 'toast' }, async (s) => {
  const sampled = (s) => s.t.emit('tunaToast:command', { cmd: 'toast.sample', id: 'd' + Math.random() });
  await s.t.ev(`window.__in = 0; let on = false; new MutationObserver(() => { const now = el.classList.contains('show'); if (now && !on) __in++; on = now; })
    .observe(el, { attributes: true, attributeFilter: ['class'] }); 1`);
  const entered = async (label, n) => { const got = await s.t.ev(`__in + el.className.match(/side-(.)/)[1]`); s.check(label, got === n, got); };
  await s.run([['sample at the right', [live(false), at(1280, 0, 820, 0), sampled], full]]);
  for (const x of [900, 600, 300, 0]) await s.run([[null, [at(x, 1280 - x, 820, 0), wait(200)]]]);
  await entered('nothing while it moves', '1r');
  await s.run([['still up', wait(1000), full]]);
  await entered('once more, from the left', '2l');
  await s.run([['moved along the same edge', [at(0, 1280, 500, 320), wait(1000)], full]]);
  await entered('the way in is the same: no entrance', '2l');
  s.air = true;
  await s.run([['on air: the made-up track goes', [at(1280, 0, 820, 0), wait(1000)], hidden]]);
  await entered('nothing enters in front of viewers', '2r');
});

await run(br);
