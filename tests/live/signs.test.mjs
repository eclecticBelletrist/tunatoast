// the signs of movement in the guides: each arrow against the real poses of the toast and of the card, for every animation and side,
// and nothing out of place in extreme sizes, windows and sources
import { browser, editorReady, mock, sleep, suite } from '../lib.mjs';
const { check, add, run } = suite();
const br = await browser('--window-size=1500,1000');

// in the page: what a sign says and what the plate really does
const PROBE = `(() => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.MOVES = Object.entries(TOAST_ANIMS).flatMap(([a, f]) => Object.keys(f.variants).map((v) => [a, v]));
  window.settle = async () => { await frames(); await new Promise((r) => setTimeout(r, 30)); layoutStage(); await frames(); while (stage.classList.contains('gliding')) await frames(); };
  const parse = (b) => { const svg = b.querySelector('svg'), heads = [...svg.querySelectorAll('.head')].map((p) => p.getAttribute('transform').match(/-?[\\d.]+/g).map(Number));
    const count = (q) => (svg.querySelector(q)?.getAttribute('d').match(/M/g) || []).length, out = count('path.out');
    return { go: heads.slice(0, heads.length - out), out: heads.slice(heads.length - out), html: svg.innerHTML }; };
  // the corners of the plate in a pose, in its own pixels
  const corners = (el, pose, origin) => { const d = el.ownerDocument, e = d.createElement('div'); const w = el.offsetWidth, h = el.offsetHeight;
    e.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;width:' + w + 'px;height:' + h + 'px;transform-origin:' + origin + ';transform:' + pose;
    for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const c = d.createElement('i'); c.style.cssText = 'position:absolute;width:0;height:0;left:' + x * 100 + '%;top:' + y * 100 + '%'; e.append(c); }
    d.documentElement.append(e); const r = [...e.children].map((c) => { const b = c.getBoundingClientRect(); return [b.x, b.y]; }); e.remove(); return r; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (v) => Math.hypot(...v), mean = (l) => l.reduce((a, b) => [a[0] + b[0] / l.length, a[1] + b[1] / l.length], [0, 0]);
  const agree = (deg, v) => (Math.cos(deg * Math.PI / 180) * v[0] + Math.sin(deg * Math.PI / 180) * v[1]) / (len(v) || 1);
  // null when the sign tells the truth, otherwise what is wrong
  window.lies = (id) => {
    const el = (id === 'toast' ? frame : qrFrame).contentDocument.getElementById(id), css = getComputedStyle(el), get = (k) => css.getPropertyValue('--' + k).trim(), b = document.getElementById(id + 'Entry');
    const { go, out } = parse(b), short = softNow(previewSettings, id === 'toast' ? LIVE : LIVE.card), A = short ? 'rise' : previewSettings.animation, V = short ? 'fade' : previewSettings.animVariant, bad = [];
    const compare = (heads, far, origin, clip, leaving) => {
      if (A === 'reveal') {
        // the edges that are cut off open, or close when it leaves by its own way
        const v = clip.match(/inset\\(([^)]*?) round/)[1].split(' ').map((x) => x.endsWith('%') && parseFloat(x) > 0), way = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter((_, i) => v[i]).map((q) => leaving ? [-q[0], -q[1]] : q);
        if (heads.length !== way.length || !way.every((q) => heads.some((k) => agree(k[2], q) > .9))) bad.push('cut ' + clip);
        return;
      }
      const start = corners(el, get(far), origin), rest = corners(el, get('pose'), origin), move = rest.map((q, i) => leaving ? sub(start[i], q) : sub(q, start[i]));
      const still = move.every((q) => len(q) < 1);
      if (still !== !heads.length) return void bad.push(still ? 'an arrow for no movement' : 'no arrow for a movement');
      for (const [x, y, a] of heads) {
        let v;
        const W = parseFloat(b.style.width), H = parseFloat(b.style.height), spot = [[0, 0], [W, 0], [W, H], [0, H]];
        if (['slide', 'rise'].includes(A) || ['fall', 'toss'].includes(V)) v = mean(move);
        else if (A === 'flip') { // the edge that is nearer to the viewer, by the angle it starts or ends with
          const deg = +get(far).match(V === 'y' ? /rotateY\\((-?[\\d.]+)/ : /rotateX\\((-?[\\d.]+)/)[1];
          v = V === 'y' ? [mean(deg > 0 ? [move[0], move[3]] : [move[1], move[2]])[0], 0] : [0, mean(deg > 0 ? [move[2], move[3]] : [move[0], move[1]])[1]]; }
        else if (A === 'swing' && V !== 'corner') v = [...move].sort((p, q) => len(q) - len(p))[0];
        else v = move[spot.map((q, i) => [len(sub(q, [x, y])), i]).sort((p, q) => p[0] - q[0])[0][1]];
        if (V === 'door' && leaving) v = [Math.sign(v[0]), y < H / 2 ? -1 : 1]; // the leaf goes away from the viewer, on the sign away from the plate
        if (!(agree(a, v) > (Math.abs(previewSettings.skew) > 15 ? .4 : .5))) bad.push('arrow ' + a + ' against ' + v.map(Math.round));
      }
    };
    compare(go, 'from', get('origin'), get('clip-from'), false);
    if (previewSettings.exitTo === 'on' && get('to') && get('to') + get('clip-to') !== get('from') + get('clip-from')) {
      if (!out.length) bad.push('no way out'); else compare(out, 'to', get('origin-to'), get('clip-to'), true);
    } else if (out.length) bad.push('a way out that is not there');
    return bad.length ? [id, A, V, previewSettings[id === 'toast' ? 'side' : 'cardSide'], ...bad].join(' ') : null;
  };
  // null when the sign stands well
  window.astray = (id) => {
    const b = document.getElementById(id + 'Entry'), box = document.getElementById(id + 'Bounds'), other = document.getElementById(id === 'toast' ? 'cardEntry' : 'toastEntry'), bad = [];
    if (b.disabled) return id + ' disabled';
    if (/NaN|undefined|Infinity/.test(b.innerHTML + b.style.cssText + box.style.cssText)) bad.push('NaN');
    const q = (e) => e.getBoundingClientRect(), hit = (p, r, by) => p.right > r.left + by && p.left < r.right - by && p.bottom > r.top + by && p.top < r.bottom - by;
    const st = q(stage), cap = q(box.firstElementChild), plate = q(b), marks = [...b.querySelectorAll('svg > :not(linearGradient)')].map(q);
    if (marks.length < 1) bad.push('nothing drawn');
    const el = (id === 'toast' ? frame : qrFrame).contentDocument.getElementById(id), k = q(id === 'toast' ? frame : qrFrame), z = k.width / (id === 'toast' ? frame : qrFrame).offsetWidth, r0 = q(el);
    // the part of the plate its source shows
    const seen = { l: Math.max(k.x, k.x + r0.left * z), r: Math.min(k.right, k.x + r0.right * z), t: Math.max(k.y, k.y + r0.top * z), b: Math.min(k.bottom, k.y + r0.bottom * z) };
    if (Math.max(Math.abs(seen.l - plate.left), Math.abs(seen.r - plate.right), Math.abs(seen.t - plate.top), Math.abs(seen.b - plate.bottom)) > 4) bad.push('beside the plate');
    const src = q(box);
    for (const r of marks) {
      // a shift never leaves its source
      if (previewSettings.animation === 'rise' && (r.left < src.left - 1 || r.right > src.right + 1 || r.top < src.top - 1 || r.bottom > src.bottom + 1) && plate.left > src.left + 12 && plate.right < src.right - 12 && plate.top > src.top + 12 && plate.bottom < src.bottom - 12) bad.push('out of its source');
      if (r.left < st.left - 1 || r.right > st.right + 1 || r.top < st.top - 1 || r.bottom > st.bottom + 1) bad.push('out of the canvas ' + [r.left - st.left, st.right - r.right, r.top - st.top, st.bottom - r.bottom].map(Math.round));
      if (Math.max(r.width, r.height) > Math.max(plate.width, plate.height) + 170) bad.push('too long');
    }
    // the parts that stand in one place: none on a caption or on the other plate
    for (const r of [...b.querySelectorAll('.head, circle')].map(q)) {
      if (hit(r, cap, 1)) bad.push('on its caption'); if (hit(r, q(other), 1)) bad.push('on the other plate');
      if (hit(r, plate, 3)) bad.push('on the plate');
    }
    return bad.length ? id + ': ' + [...new Set(bad)].join(', ') : null;
  };
  return MOVES.length;
})()`;
const open = async () => {
  const m = await mock(); // its own: two editors at one address, and the earlier one goes to sleep
  const t = await br.tab(m.base + '/settings.html'); await editorReady(t.ev); await t.ev(PROBE);
  await t.ev(`usePreset('quiet'); set({ skew: 0, rotate: 0, cardRotate: 0, idle: 'none', cardIdle: 'none', showMode: 'always', animScale: .7, animDistance: 40 }); guides.click(); 0`); await sleep(1200);
  t.size = async (width, height) => { await t.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await sleep(250); };
  // a list of settings one after another; what is wrong with any of them
  t.walk = (list, what) => t.ev(`(async () => { const bad = [], seen = {}; for (const s of ${list}) { const { place, ...own } = s; if (place !== undefined) LIVE.place = place && { l: 0, r: 0, t: 0, b: 0, turned: false, ...place };
    set(own); stopEntries(); await settle(); for (const id of ['toast', 'card']) { let e = ${what}(id); if (e) { await new Promise((r) => setTimeout(r, 1100)); await settle(); e = ${what}(id); } if (e) bad.push(e + ' ' + JSON.stringify(s)); } } return [...new Set(bad)]; })()`);
  t.until = async (what) => { for (let i = 0; i < 60; i++) { if (await t.ev(what)) return true; await sleep(100); } return false; };
  return t;
};
const none = (name, bad) => check(name, Array.isArray(bad) && !bad.length, Array.isArray(bad) ? [bad.length, ...bad.slice(0, 6)] : bad);
const EVERY = `['l','r','t','b'].flatMap((side) => MOVES.map(([animation, animVariant]) => ({ animation, animVariant, side, cardSide: side, anchor: side })))`;

add('truth', async () => {
  const t = await open();
  check('every animation has its sign', await t.ev('MOVES.length') === 21, await t.ev('MOVES.length'));
  none('each arrow goes the way the plate goes: 21 animations, 4 sides, the toast and the card', await t.walk(EVERY, 'lies'));
  none('and on the way out, when it leaves onward', await t.walk(EVERY + `.map((s) => ({ ...s, exitTo: 'on' }))`, 'lies'));
  await t.ev(`set({ exitTo: 'back' }); 0`);
  for (const [name, tilt] of [['turned', '{ rotate: 8, skew: 0 }'], ['skewed', '{ rotate: 0, skew: -15 }'], ['turned and skewed to the ends', '{ rotate: -12, skew: 20 }']])
    none('the same for a toast ' + name, await t.walk(EVERY + `.map((s) => ({ ...s, ...${tilt} }))`, 'lies'));
  await t.ev(`set({ rotate: 0, skew: 0 }); 0`);
  none('a scale of 100% has no arrows', await t.walk(`['scale', 'focus'].map((animVariant) => ({ animation: 'fade', animVariant, animScale: 1 }))`, 'lies'));
  await t.ev(`set({ animScale: .7 }); 0`);
  // two movements that look different have different signs
  const same = await t.ev(`(async () => { const by = {}; set({ side: 'r', cardSide: 'r', anchor: 'r' }); for (const [animation, animVariant] of MOVES) { set({ animation, animVariant }); await settle(); (by[toastEntry.querySelector('svg').innerHTML] ||= []).push(animation + '/' + animVariant); } return Object.values(by).filter((l) => l.length > 1).map(String); })()`);
  check('no two animations share a sign', !same.length, same);
  check('no script errors', t.errors.length === 0, t.errors);
});
// «Авто»: OBS tells where the source stands, and the sign follows the side that comes of it
add('auto', async () => {
  const t = await open();
  const PLACES = { 'at the left edge': ['l', { l: 0, r: 1280, t: 400, b: 420 }], 'at the right edge': ['r', { l: 1280, r: 0, t: 400, b: 420 }], 'at the top': ['t', { l: 600, r: 680, t: 0, b: 820 }], 'at the bottom': ['b', { l: 600, r: 680, t: 820, b: 0 }],
    'in a corner': ['r', { l: 1280, r: 0, t: 820, b: 0 }], 'in the middle': ['b', { l: 640, r: 640, t: 500, b: 320 }, true], 'turned': ['r', { l: 900, r: 380, t: 400, b: 420, turned: true }, true], 'past the edge': ['r', { l: 1340, r: -60, t: 400, b: 420 }] };
  await t.ev(`set({ side: 'auto', anchor: 'auto', cardSide: 'auto' }); 0`);
  for (const [name, [wall, gaps, short = false]] of Object.entries(PLACES)) {
    await t.ev(`(() => { const p = ${JSON.stringify({ turned: false, ...gaps, w: 640, h: 260 })}; send({ type: 'place', value: p, card: { ...p, h: 520 } }); })()`);
    check(name + ': the side is known', await t.until(`LIVE.aim.wall === '${wall}' && LIVE.aim.soft === ${short} && LIVE.place?.l === ${gaps.l} && LIVE.card.aim.wall === '${wall}' && LIVE.card.aim.soft === ${short}`), await t.ev(`JSON.stringify([LIVE.aim, LIVE.place])`));
    const each = `['back', 'on'].flatMap((exitTo) => MOVES.map(([animation, animVariant]) => ({ exitTo, animation, animVariant })))`;
    none(name + ': every sign is true', await t.walk(each, 'lies'));
    none(name + ': and stands well', await t.walk(each, 'astray'));
    const gate = await t.ev(`(async () => { set({ exitTo: 'back', animation: 'slide', animVariant: 'plain' }); await settle(); return toastBounds.style.getPropertyValue('--notch') !== 'none'; })()`);
    check(name + (short ? ': a slide becomes a shift, the frame stays shut' : ': a slide opens the frame'), gate !== short, gate);
  }
  check('no script errors', t.errors.length === 0, t.errors);
});
add('sizes', async () => {
  const t = await open();
  for (const [w, h] of [[1500, 950], [1000, 800], [400, 800], [320, 568]]) {
    await t.size(w, h);
    none(`every sign stands well at ${w} px`, await t.walk(EVERY, 'astray'));
  }
  check('no script errors', t.errors.length === 0, t.errors);
});
add('extremes', async () => {
  const t = await open();
  // the ends of every setting that moves or resizes the plate, with sources of any shape
  const CASES = `[{ place: { w: 2560, h: 1440 } }, { place: { w: 1500, h: 260 } }, { place: { w: 300, h: 100 } }, { place: { w: 200, h: 1600 } }, { place: { w: 4000, h: 60 } }, { place: null, size: .7 }, { size: 2 }, { size: 1, width: 200 }, { width: 760 },
    { width: 400, rotate: 8, skew: 12 }, { rotate: -8, skew: -12 }, { rotate: 0, skew: 0, anchor: 'c' }, { anchor: 'l' }, { anchor: 'r' }, { anchor: 't' }, { anchor: 'b' }, { titleSize: 72, artistSize: 72 }]`;
  const mix = (sides) => `${CASES}.flatMap((c, i) => ${sides}.flatMap((side, j) => MOVES.filter((_, n) => (n + i + j) % 3 === 0).map(([animation, animVariant]) => ({ place: null, size: 1, width: 400, rotate: 0, skew: 0, titleSize: 16, artistSize: 13, anchor: side, ...c, animation, animVariant, side, cardSide: side }))))`;
  for (const [w, h, sides] of [[1500, 950, `['l','b']`], [400, 800, `['r','t']`]]) {
    await t.size(w, h);
    none(`any source, size and tilt at ${w} px`, await t.walk(mix(sides), 'astray'));
  }
  // the geometry alone, a hundred thousand plates and gaps, also where the plate sticks out of its source
  const wild = await t.ev(`(() => { let seed = 7; const rnd = (a, b) => a + (seed = seed * 16807 % 2147483647) / 2147483647 * (b - a), bad = new Set();
    for (let i = 0; i < 100000; i++) { const [animation, animVariant] = MOVES[i % MOVES.length], side = 'lrtb'[(i / 21 | 0) % 4], w = rnd(1, 1600), h = rnd(1, 900), gap = { l: rnd(-200, 900), r: rnd(-200, 900), t: rnd(-200, 900), b: rnd(-200, 900) }, u = rnd(.5, 1);
      const s = motionSign({ animation, animVariant, animScale: rnd(.3, 1) }, side, w, h, gap, u, i % 2 === 0, i % 3 === 0, { l: rnd(-200, 900), r: rnd(-200, 900), t: rnd(-200, 900), b: rnd(-200, 900) }), text = JSON.stringify([s.go, s.out, s.bars, s.dots, s.gate || 0]);
      if (/null|NaN|undefined/.test(text) || !(s.go.length || s.dots.length)) bad.add(animation + '/' + animVariant + ' ' + side + ' ' + text.slice(0, 160));
      for (const a of [...s.go, ...s.out]) if (![a.x, a.y, a.a].every(Number.isFinite)) bad.add('head ' + animation); }
    return [...bad]; })()`);
  none('no broken numbers in 100 000 random plates', wild);
  check('no script errors', t.errors.length === 0, t.errors);
});
add('life', async () => {
  const t = await open();
  const both = `['toast', 'card'].map(astray).filter(Boolean)`;
  const calm = async (name) => { // the plate plays the last change to its end, the sign waits where it arrives
    for (let i = 0, still = 0; i < 60 && still < 5; i++) { await sleep(150); still = await t.ev(`[[frame, 'toast'], [qrFrame, 'card']].some(([f, id]) => f.contentDocument.getElementById(id).getAnimations().length)`) ? 0 : still + 1; }
    none(name, await t.ev(`settle().then(() => ${both})`)); };
  // everything at once: settings, windows of the stage, the guides and replays, faster than anything can finish
  const wild = await t.ev(`(async () => { let seed = 11; const rnd = (n) => (seed = seed * 16807 % 2147483647) % n, bad = new Set(), one = (l) => l[rnd(l.length)];
    for (let i = 0; i < 400; i++) {
      const [animation, animVariant] = one(MOVES), what = rnd(6);
      if (what < 3) set({ animation, animVariant, side: one(['l','r','t','b']), cardSide: one(['l','r','t','b']), anchor: one(['l','r','t','b','c']), animScale: one([.3, .7, 1]), animDistance: one([5, 40, 200]) });
      else if (what === 3) set({ size: one([.7, 1, 2]), width: one([200, 400, 760]), rotate: one([0, 12]), skew: one([0, -20]) });
      else if (what === 4) one([toastEntry, cardEntry, repeatPreview]).click(); else guides.click();
      if (rnd(3) === 0) await new Promise((r) => setTimeout(r, rnd(40)));
      if (/NaN|undefined|Infinity/.test(stage.innerHTML)) bad.add('NaN after ' + animation + '/' + animVariant);
    }
    stopEntries(); if (stage.classList.contains('clean')) guides.click(); set({ size: 1, width: 400, rotate: 0, skew: 0, animScale: .7, animDistance: 40 }); return [...bad]; })()`);
  none('400 quick changes one over another', wild); await calm('and after them everything stands in its place');
  check('one sign for each plate, no leftovers', await t.ev(`stage.querySelectorAll('.entry svg').length === 2 && stage.querySelectorAll('.entry').length === 2`));
  for (const cardStyle of ['ticket', 'capsule', 'sticker', 'minimal', 'brackets']) { await t.ev(`set({ cardStyle: '${cardStyle}', animation: 'reveal', animVariant: 'eyelid' }); 0`); await calm('the card as ' + cardStyle); }
  await t.ev(`set({ animation: 'rise', animVariant: 'blur', animBlur: 12 }); 0`); await calm('a shift out of focus');
  for (const bg of ['paper', 'acid', 'checker', 'plan']) {
    await t.ev(`document.querySelector('[data-bg=${bg}]').click()`); await sleep(400);
    check('the sign takes the colour of the frame on ' + bg, await t.ev(`(() => { const probe = stage.appendChild(document.createElement('i')); probe.style.color = 'var(--ink)'; const want = getComputedStyle(probe).color; probe.remove(); return [...toastEntry.querySelectorAll('svg *')].every((e) => getComputedStyle(e).color === want); })()`));
  }
  await t.ev(`actualSize.click(); 0`); await calm('at 1:1'); await t.ev(`actualSize.click(); 0`);
  // the signs travel with the plates and come up together with the frames, both ways
  await t.ev(`window.onWay = async () => { guides.click(); const bad = []; let seen = 0;
    for (;;) { await new Promise((r) => requestAnimationFrame(r)); if (!stage.classList.contains('gliding')) return { seen, bad: bad.slice(0, 4) };
      await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); // after the page's own work for this picture
      if (!stage.classList.contains('gliding')) continue; seen++;
      for (const [f, b, box] of [[frame, toastEntry, 'toastBounds'], [qrFrame, cardEntry, 'cardBounds']]) { const k = f.getBoundingClientRect(), p = f.contentDocument.getElementById(b.id.replace('Entry', '')).getBoundingClientRect(), z = k.width / f.offsetWidth, r = b.getBoundingClientRect();
        const off = Math.max(Math.abs(k.x + p.x * z - r.x), Math.abs(k.y + p.y * z - r.y), Math.abs(p.width * z - r.width)), dim = Math.abs(getComputedStyle(b).opacity - getComputedStyle(document.getElementById(box)).opacity);
        if (off > 4 || dim > .05) bad.push([b.id, Math.round(off), dim.toFixed(2)]); } } }; 0`);
  for (const way of ['off', 'on']) { const w = await t.ev(`onWay()`); check('the signs travel with the plates and the frames, guides ' + way, w.seen > 5 && !w.bad.length, w); }
  // the plate in the very middle, as much room on either side: the sign keeps to one
  const flips = await t.ev(`(async () => { const bad = []; for (const animVariant of ['x', 'y']) for (const side of ['r', 'b']) { set({ animation: 'flip', animVariant, side, cardSide: side, anchor: side }); stopEntries(); await settle();
    for (let way = 0; way < 2; way++) { guides.click(); const held = stageWindow.getAnimations({ subtree: true }).filter((a) => a.transitionProperty), seen = { toastEntry: new Set(), cardEntry: new Set() }; held.forEach((a) => a.pause());
      for (let i = 1; i < 25; i++) { held.forEach((a) => { a.currentTime = i * 16; }); signsOnWay(); for (const b of [toastEntry, cardEntry]) { const r = b.getBoundingClientRect(), h = b.querySelector('.head').getBoundingClientRect(); seen[b.id].add([h.x + h.width / 2 > r.x + r.width / 2, h.y + h.height / 2 > r.y + r.height / 2][animVariant === 'x' ? 0 : 1]); } }
      held.forEach((a) => a.finish()); await settle(); for (const id in seen) if (seen[id].size !== 1) bad.push([id, animVariant, side, way]); } } return bad; })()`);
  none('a turn keeps its sign on one side of the plate on the way', flips);
  await t.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await t.ev(`guides.click(); 0`); await sleep(200); await t.ev(`guides.click(); 0`); await calm('with reduced motion');
  check('no script errors', t.errors.length === 0, t.errors);
});
add('button', async () => {
  const t = await open();
  await t.ev(`set({ animation: 'flip', animVariant: 'x' }); 0`); await t.until(`playingEntries.size === 2`); // a change shows itself first
  const at = await t.ev(`(() => { const r = cardEntry.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await t.ev(`stopEntries(); 0`);
  for (const type of ['mousePressed', 'mouseReleased']) await t.call('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 });
  check('a click on the card plays the card alone', await t.ev(`playingEntries.size === 1 && playingEntries.has(cardEntry)`));
  await t.ev(`stopEntries(); toastEntry.focus(); 0`);
  for (const type of ['keyDown', 'keyUp']) await t.call('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined });
  check('Enter on the toast plays the toast', await t.ev(`playingEntries.size === 1 && playingEntries.has(toastEntry)`));
  await t.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at[0], y: at[1] }); await sleep(900);
  check('pointing at a plate covers nothing with a hint', await t.ev(`cardEntry.matches(':hover') && getComputedStyle(cardEntry).cursor === 'pointer' && !document.querySelector('#tip.on')`));
  check('it says what it is', /Переворот · Кувырок/.test(await t.ev(`toastEntry.getAttribute('aria-label')`)));
  await t.ev(`stopEntries(); guides.click(); 0`);
  check('without the guides there are no signs and nothing to press', await t.until(`[toastEntry, cardEntry].every((b) => getComputedStyle(b).visibility === 'hidden')`));
  check('no script errors', t.errors.length === 0, t.errors);
});
await run(br, 2); // each part keeps the browser busy
