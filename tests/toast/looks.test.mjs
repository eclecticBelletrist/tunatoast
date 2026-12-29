// what the eye would catch on air: the «Пример» label, the outline progress, the aura fill, the colour of the ellipsis
import { mock, browser, suite } from '../lib.mjs';

const br = await browser();
const { check, add, run } = suite();
const quick = { showSec: 2, enterMs: 100, exitMs: 100, showMode: 'always' };
const long = 'Очень длинное название трека, которое точно не помещается в эту узкую плашку';

add('looks', async () => {
  const m = await mock();
  await m.set({ hasTrack: true, playing: true, title: long, artist: long, durationMs: 200000, positionMs: 90000 });
  const ready = async (t) => { await t.wait('typeof settingsRev === "number" && settingsRev >= 0'); await t.sync(); };
  const settings = async (t, o) => { await m.settings({ ...quick, ...o }); await t.wait(`settingsRev === ${(await m.get('/mockstate')).settingsRev}`); await t.sync(); };

  const own = { cardSource: 'custom', cardLink: 'https://example.org/me' };
  await m.settings({ ...quick, ...own });
  const c = await br.tab(m.base + '/toast.html?only=card'); await ready(c);
  const label = () => c.ev(`({ shown: document.querySelector('#card').classList.contains('show'), example: document.querySelector('#card').classList.contains('example') })`);
  await c.key('card.show'); await c.sync();
  let got = await label();
  check('a card with a link of its own is not called an example', got.shown && !got.example, got);
  await settings(c, { ...own, accent: '#eeeeee' });
  got = await label();
  check('nor after the settings are saved again', got.shown && !got.example, got);
  await c.close();

  await m.settings({ ...quick });
  const t = await br.tab(m.base + '/toast.html?only=toast'); await ready(t);
  const outline = () => t.ev(`(() => { const s = document.querySelector('.shape > .ptrace'), c = getComputedStyle(s);
    return { seen: c.display !== 'none' && c.visibility === 'visible' && +c.opacity > 0, drawn: !!s.querySelector('.tf path').getAttribute('stroke-dasharray') }; })()`);
  await settings(t, { progress: 'outline' });
  got = await outline();
  check('the outline progress is visible and drawn', got.seen && got.drawn, got);
  await settings(t, { progress: 'inline' });
  got = await outline();
  check('and gone with another kind of progress', !got.seen, got);

  // a square that turns about the middle of the plate covers it at every angle if its side is no less than the diagonal
  const aura = () => t.ev(`(() => { const p = document.querySelector('.plate'), c = getComputedStyle(p.querySelector('.dyn'), '::before'), n = (k) => parseFloat(c[k]);
    return { w: p.offsetWidth, h: p.offsetHeight, side: Math.min(n('width'), n('height')), dx: n('left') + n('width') / 2 - p.clientWidth / 2, dy: n('top') + n('height') / 2 - p.clientHeight / 2 }; })()`);
  for (const [name, o] of [['a wide plate', { width: 700, padding: 6 }], ['a tall one', { layout: 'banner', width: 220, mediaSize: 120 }]]) {
    await settings(t, { bg: 'aura', ...o });
    got = await aura();
    check('the aura covers ' + name, got.side >= Math.hypot(got.w, got.h) && Math.abs(got.dx) < 2 && Math.abs(got.dy) < 2, got);
  }

  await settings(t, { textFit: 'ellipsis', width: 260, textColor: '#ffeecc', subColor: '#88ccff', textContrast: 'off' });
  got = await t.ev(`[...document.querySelectorAll('.line:not(.hidden) .run')].map((r) => [getComputedStyle(r).color, getComputedStyle(r.lastElementChild).color, r.scrollWidth > r.clientWidth])`);
  check('the ellipsis has the colour of the line it cuts', got.length === 2 && got.every(([dots, text, cut]) => cut && dots === text), got);
  check('no errors on the page', !t.errors.length, t.errors);
  await m.close();
});

await run(br);
