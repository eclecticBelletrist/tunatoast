// the guides: the frame of each source as it is in OBS, the toast at its place inside, and the two arranged the larger way
import { browser, editorReady, mock, sleep, suite } from '../lib.mjs';
const { check, add, run } = suite();
const m = await mock(), br = await browser('--window-size=1500,1000');
add('frames', async () => {
  const t = await br.tab(m.base + '/settings.html'); await editorReady(t.ev);
  const size = async (width, height) => { await t.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(500); };
  // places on the page, after the move has ended
  const look = async () => { await sleep(600); await t.ev(`stopEntries(); 0`); return t.ev(`(() => {
    const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
    const inner = (f, id) => { const a = f.getBoundingClientRect(), k = a.width / f.offsetWidth, b = f.contentDocument.getElementById(id).getBoundingClientRect(); return { x: a.x + b.x * k, y: a.y + b.y * k, w: b.width * k, h: b.height * k }; };
    return { toast: r(toastBounds), card: r(cardBounds), frame: r(frame), plate: inner(frame, 'toast'), qr: inner(qrFrame, 'card'), stage: r(stage), label: toastBounds.querySelector('b').textContent.split(' · ')[0], box: [+frame.width, +frame.height],
      scroll: stageWindow.scrollWidth > stageWindow.clientWidth || stageWindow.scrollHeight > stageWindow.clientHeight };
  })()`); };
  const near = (a, b, d = 1.5) => Math.abs(a - b) <= d;
  const within = (a, b) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;
  const above = (s) => s.toast.y + s.toast.h < s.card.y, beside = (s) => s.toast.x + s.toast.w < s.card.x;
  await size(1500, 950);
  await t.ev(`set({ width: 400, side: 'r', anchor: 'r', size: 1, animation: 'slide', animVariant: 'plain' }); 0`);
  const off = await look();
  await t.ev(`guides.click(); 0`);
  const on = await look();
  const info = (await t.ev(`toastBounds.textContent`)).replaceAll('\u00a0', ' ');
  check('the caption tells the sizes and the animation', /тост 400 × \d+/.test(info) && info.includes('Выезд справа, простой') && /вход [\d,]+ с/.test(info) && /уход [\d,]+ с/.test(info), info);
  // the switch, frame by frame: nothing jumps ahead and nothing is thrown back
  const trip = async () => t.ev(`(async () => { stopEntries(); const seen = [], at = () => { const q = (e) => e.getBoundingClientRect(), a = q(frame), c = q(qrFrame); return [a.x, a.y, a.width, c.x, c.y, c.width, q(stageWindow).height]; };
    seen.push(at()); guides.click(); const t0 = performance.now(); while (performance.now() - t0 < 900) { await new Promise(requestAnimationFrame); seen.push(at()); }
    const a = seen[0], z = seen.at(-1); return a.map((v, i) => { const way = z[i] - v; let back = 0; for (let j = 1; j < seen.length; j++) back = Math.max(back, -(seen[j][i] - seen[j - 1][i]) * Math.sign(way)); return { way: Math.round(way), first: Math.abs(seen[1][i] - v) / Math.max(20, Math.abs(way)), back }; }); })()`);
  for (const [name, setup] of [['side by side', ''], ['a long toast', 'set({ width: 760 });']]) {
    await size(name === 'a long toast' ? 1240 : 1500, 950); await t.ev(setup + '0'); await sleep(2200);
    for (const dir of ['back', 'there']) { const r = await trip(); check(`${name}, ${dir}: it glides`, r.every((x) => x.first < .3 && x.back < 2.5), r.map((x) => [x.way, +x.first.toFixed(2), +x.back.toFixed(1)])); }
  }
  await size(1500, 950); await t.ev(`set({ width: 400 }); 0`); await sleep(1500);
  check('without the guides the toast is larger', off.plate.w > on.plate.w * 1.3, [off.plate.w, on.plate.w]);
  check('the frame is the whole source, in its own proportions', near(on.toast.w, on.frame.w) && near(on.toast.x, on.frame.x) && near(on.toast.w / on.toast.h, 640 / 260, .02) && on.label === 'Источник 640 × 260', on);
  check('the toast stands inside at its edge', within(on.plate, on.toast) && near(on.toast.x + on.toast.w - on.plate.x - on.plate.w, 40 * on.toast.w / 640, 2), on);
  check('side by side, all on the canvas', beside(on) && within(on.toast, on.stage) && within(on.card, on.stage) && !on.scroll, on);
  await t.ev(`LIVE.place = { l: 0, r: 0, t: 0, b: 0, w: 1500, h: 260, turned: false }; fitStage(); 0`);
  const long = await look();
  check('a source stretched in OBS: its real size, and the card goes under it', long.label === 'Источник 1500 × 260' && long.box[0] === 1500 && above(long) && within(long.toast, long.stage) && within(long.card, long.stage) && !long.scroll, long);
  await t.ev(`LIVE.place = { l: 0, r: 0, t: 0, b: 0, w: 2560, h: 1440, turned: false }; fitStage(); 0`);
  const full = await look();
  check('a source as large as the frame scales its picture as on air', near(full.plate.w / full.toast.w, 400 * 1440 / 1080 / 2560, .01) && within(full.plate, full.toast), full);
  await t.ev(`confirmed = snap(); LIVE.place = { l: 0, r: 0, t: 0, b: 0, w: 640, h: 260, turned: false }; set({ size: 1.5 }); 0`);
  const grown = await look();
  check('the size the script gives follows «Размер»', grown.label === 'Источник 960 × 390', grown.label);
  await t.ev(`LIVE.place = null; set({ size: 1, width: 760 }); 0`); await size(1240, 950);
  const wide = await look();
  check('a long toast: the card goes under it', above(wide) && within(wide.toast, wide.stage) && within(wide.card, wide.stage), wide);
  await t.ev(`set({ width: 400 }); 0`); await size(400, 800);
  const phone = await look();
  check('a narrow window: one under the other, nothing cut', above(phone) && within(phone.toast, phone.stage) && within(phone.card, phone.stage) && !phone.scroll, phone);
  await t.ev(`guides.click(); 0`);
  const small = await look();
  check('and without the guides', small.plate.y + small.plate.h < small.qr.y && within(small.plate, small.stage) && within(small.qr, small.stage) && !small.scroll, small);
  // a colour of your own: the caption is readable as soon as the backdrops have changed over
  await t.ev(`guides.click(); bgValue = '#4aa3ff'; document.getElementById('bg-own').click(); 0`); await sleep(400);
  const ink = await t.ev(`(() => { const c = getComputedStyle(toastBounds.firstElementChild), k = document.createElement('canvas').getContext('2d'), lum = (v) => { k.fillStyle = v; k.fillRect(0, 0, 1, 1); return luminance('#' + [...k.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => x.toString(16).padStart(2, '0')).join('')); };
    const [a, b] = [lum(c.color), lum(c.backgroundColor)].sort((x, y) => y - x); return (a + .05) / (b + .05); })()`);
  check('the caption reads on a colour of your own', ink > 7, ink);
  check('no script errors', t.errors.length === 0, t.errors);
});
await run(br);
