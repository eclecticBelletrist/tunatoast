// What viewers must not see, and what must not be lost: the rules of going on air, of the first read, of a seek and of long lines.
import { browser, mock, sleep, suite } from '../lib.mjs';

const br = await browser();
const { check, add, run } = suite();
const track = { hasTrack: true, playing: true, title: 'Song', artist: 'Band', durationMs: 200000, positionMs: 60000 };
const long = 'A title that is much too long for the plate it is written on, so that it has to run and run';
async function page(settings, patch = track) {
  const m = await mock();
  await m.settings({ enterMs: 100, exitMs: 100, side: 'r', ...settings });
  await m.set(patch);
  const t = await br.tab(m.base + '/toast.html?only=toast');
  await t.wait('settingsRev >= 0'); await t.sync();
  const script = (o) => t.emit('tunaToast:script', { v: 1, scene: 'Игра', streaming: false, recording: false, ...o });
  return { m, t, script, view: () => t.ev('view'), end: async () => { await t.close(); await m.close(); } };
}

add('a save on air', async () => {
  const s = await page({ showMode: 'change', showSec: 1 });
  await s.t.wait(`view === 'full'`); await s.t.wait(`view === 'hidden'`);
  await s.script({ streaming: true }); await s.m.settings({ enterMs: 100, side: 'r', showSec: 1, cardTitle: 'x' }); await sleep(1200);
  check('a save on air does not bring the toast', (await s.view()) === 'hidden', await s.t.ev(`__w`));
  await s.script({}); await s.m.settings({ enterMs: 100, side: 'r', showSec: 3, cardTitle: 'y' });
  check('off air it does', await s.t.wait(`view === 'full'`, 3000), await s.view());
  await s.end();
});
add('the replay buffer is air', async () => {
  const s = await page({ showMode: 'change', showSec: 1 }, { hasTrack: false });
  await s.script({ replay: true }); await s.t.emit('tunaToast:command', { cmd: 'toast.sample', id: 'r' }); await sleep(600);
  check('no made-up track while it runs', (await s.view()) === 'hidden', await s.view());
  await s.end();
});
add('seek back', async () => {
  const s = await page({ showMode: 'change', showSec: 8 });
  await s.t.wait(`view === 'full'`);
  await s.t.ev(`command('toast.hide', 'тест')`);
  await s.m.set({ positionMs: 500 }); await s.t.sync(); await sleep(600);
  check('a seek from the middle to the start keeps it hidden', (await s.view()) === 'hidden', await s.view());
  await s.m.set({ positionMs: 195000 }); await s.t.sync(); await sleep(600);
  await s.m.set({ positionMs: 500 }); await s.t.sync();
  check('from the end it is the next turn of the track', await s.t.wait(`view === 'full'`, 3000), await s.view());
  await s.end();
});
add('quiet scene and «onScene» off', async () => {
  const s = await page({ showMode: 'change', showSec: 8, quietScenes: 'Пауза', onScene: false });
  await s.t.wait(`view === 'full'`);
  await s.script({ scene: 'Пауза' }); await s.t.wait(`view === 'hidden'`);
  await s.script({}); await sleep(500);
  check('leaving it does not bring the toast', (await s.view()) === 'hidden', await s.view());
  await s.end();
});
for (const [how, at, most] of [['wait', 9000, 12500], ['cut', 4000, 5200], ['fast', 4000, 5200]]) add('long line: ' + how, async () => {
  const s = await page({ showMode: 'change', showSec: 5, longText: how, width: 420 }, { ...track, title: long });
  await s.t.wait(`view === 'full'`);
  const from = Date.now();
  await sleep(1500);
  const sec = await s.t.ev(`parseFloat($('.marquee').style.getPropertyValue('--marquee-time'))`);
  if (how === 'fast') check('fast: the line ends before the toast leaves', 1 + 0.85 * sec <= 4.1, sec);
  await s.t.wait(`view === 'hidden'`, 14000);
  const ms = Date.now() - from, want = how === 'wait' ? Math.min(10000, Math.max(5000, 2000 + 850 * sec)) : 5000;
  check(`${how}: it stays ${Math.round(want / 100) / 10} s`, Math.abs(ms - want) < 900, { ms, sec });
  await s.end();
});
add('settings not read yet', async () => {
  const m = await mock();
  await m.settings({ showMode: 'hotkey', side: 'r' }); await m.set(track);
  const t = await br.tab();
  await t.call('Page.addScriptToEvaluateOnNewDocument', { source: `window.__fail = 3; { const own = window.fetch; window.fetch = (u, o) => String(u).startsWith('/api/settings') && window.__fail-- > 0 ? Promise.reject(new TypeError('Failed to fetch')) : own(u, o); }` });
  await t.go(m.base + '/toast.html?only=toast'); await t.wait('window.__fail <= 2');
  await sleep(400);
  check('nothing shows before the first read', (await t.ev(`settingsRev < 0 && window.__fail >= 0 && view === 'hidden'`)) === true, await t.ev(`[settingsRev, __fail, view]`));
  await t.wait('settingsRev >= 0', 5000); await t.sync(); await sleep(300);
  check('and «По клавише» holds after it', (await t.ev(`view`)) === 'hidden' && (await t.ev(`S.showMode`)) === 'hotkey', await t.ev(`[view, S.showMode]`));
  await t.close(); await m.close();
});
add('an unknown animation in the file', async () => {
  const m = await mock();
  await m.settings({ animation: 'constructor', bgShape: 'circle,red),url(x' });
  const t = await br.tab(m.base + '/settings.html'); await sleep(1500);
  const got = await t.ev(`({ a: S.animation, shape: S.bgShape, made: document.getElementById('inspector').children.length })`);
  check('the editor opens and takes the usual one', got.a === 'slide' && got.shape === 'circle' && got.made > 0 && !t.errors.length, [got, t.errors.slice(0, 2)]);
  await t.close(); await m.close();
});

await run(br, 4);
