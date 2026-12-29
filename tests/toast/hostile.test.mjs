// the toast against srv.mjs: hostile text stays text, two dock commands between polls, a pin over a reload
import { mock, browser, suite, sleep } from '../lib.mjs';

const br = await browser();
const { check, add, run } = suite();
const quick = { showSec: 2, enterMs: 100, exitMs: 100 };

add('hostile', async () => {
  const m = await mock();
  const x = '<img src=x onerror="window.pwned=1">', css = '"; } body { background: url(http://192.0.2.1/x) } "';
  await m.settings({ ...quick, showMode: 'always', header: 'custom', headerText: x, separator: x, cardTitle: x, cardText: x, cardLink: x, quietScenes: x,
    tFont: css, bgColor: css, accent: css, icon: x, live: x, media: x, position: x, underColor: 'url(http://192.0.2.1/u)', underOn: true, text: 'title-artist' });
  await m.set({ hasTrack: true, playing: true, title: x, artist: x, album: x, durationMs: 200000, positionMs: 5000 });
  const t = await br.tab(m.base + '/toast.html');
  const ready = async () => { await t.wait('typeof settingsRev === "number" && settingsRev >= 0'); await t.sync(); };
  const settings = async (o) => { await m.settings(o); await t.wait(`settingsRev === ${(await m.get('/mockstate')).settingsRev}`); await t.sync(); };
  const view = (want) => t.wait(`view === '${want}'`, 4000);
  const state = () => t.ev(`({ view, pinned })`);
  await ready();
  await t.key('card.show'); await t.sync();
  const got = await t.ev(`({ pwned: window.pwned || 0, imgs: [...document.querySelectorAll('img')].filter((i) => i.getAttribute('src') === 'x').length, far: performance.getEntriesByType('resource').filter((e) => e.name.includes('192.0.2.1')).length, title: document.body.textContent.includes('<img'), t0: document.querySelector('.t0').textContent })`);
  check('hostile strings are shown as text and load nothing', !got.pwned && !got.imgs && !got.far && got.title, got);
  const c = await br.tab(m.base + '/toast.html?only=card'); // the card is a page of its own: the one above drops its commands
  await c.wait('typeof settingsRev === "number" && settingsRev >= 0'); await c.key('card.show'); await c.sync();
  const cg = await c.ev(`({ pwned: window.pwned || 0, imgs: document.querySelectorAll('.card img[src="x"]').length, title: document.querySelector('.ct').textContent })`);
  check('the card shows them as text too', !cg.pwned && !cg.imgs && cg.title.startsWith('<img'), cg);
  await c.close();

  await settings(quick); await m.set({ title: 'A', artist: 'B' }); await t.sync(); await view('hidden');
  await m.set({ cmd: { n: 1, cmd: 'toast.hide' }, cmds: [{ n: 1, cmd: 'toast.hide' }] }); await t.sync();
  await m.set({ cmd: { n: 3, cmd: 'toast.pin' }, cmds: [{ n: 1, cmd: 'toast.hide' }, { n: 2, cmd: 'toast.show' }, { n: 3, cmd: 'toast.pin' }] }); await t.sync();
  check('two commands between polls: both run', await view('full') && await t.ev('pinned') === true, await state());
  await m.set({ cmd: { n: 1, cmd: 'toast.hide' }, cmds: [{ n: 1, cmd: 'toast.hide' }] }); await t.sync();
  check('a restarted server: its first command runs', await view('hidden'), await state());
  await t.ev(`command('toast.unpin', 'тест'); 1`);

  // a hand-edited settings.json with names the toast does not know must not stop it
  await settings({ ...quick, showMode: 'always', discType: 'vinyl', discPrint: 'x', text: 'nope' }); await m.set({ title: 'Plain', artist: 'Name' });
  check('unknown discType and text: the toast still draws', await t.wait(`document.querySelector('#l1')?.textContent.includes('Plain') && view === 'full'`, 4000), await t.ev(`[document.querySelector('#l1')?.textContent, view]`));
  await settings(quick); await view('hidden');

  const reload = async () => { await t.reload(); await ready(); };
  await t.key('toast.pin'); await reload(); await sleep(2500); // past showSec: only a pin keeps it up now
  check('a pin survives a reload', await view('full') && await t.ev('pinned') === true, await state());
  await t.key('toast.pin'); await reload();
  check('an unpinned toast stays unpinned', await view('hidden') && await t.ev('pinned') === false, await state());
  check('no script errors', !t.errors.length, t.errors.slice(0, 2));
  await t.close(); await m.close();
});

await run(br);
