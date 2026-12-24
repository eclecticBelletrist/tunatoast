// what is gone from the screen costs nothing: with any choice the editor offers, a hidden toast or card runs no animation and asks for no frame.
// The choices come from the editor's own list, so a new effect is checked as soon as it can be chosen.
import { mock, browser, suite, sleep } from '../lib.mjs';

const br = await browser('--window-size=1920,1080');
const { check, add, run } = suite();

const m = await mock();
const ed = await br.tab(m.base + '/settings.html');
await ed.wait('typeof SECTIONS === "object" && typeof S === "object" && !!S');
// [key, value] of every choice in the form
const choices = await ed.ev(`(() => {
  const out = [], seen = new Set();
  (function walk(x) {
    if (!x || typeof x !== 'object' || x.nodeType || seen.has(x)) return;
    seen.add(x);
    if (typeof x.key === 'string') {
      const val = (v) => typeof v === 'function' ? v(S) : v;
      const sets = [val(x.opts), ...(val(x.groups) || []).map((g) => val(g[1]))].filter((o) => o && typeof o === 'object');
      for (const o of sets) for (const v of Object.keys(o)) if (typeof TOAST_DEFAULTS[x.key] === 'string') out.push([x.key, v]);
    }
    for (const v of Object.values(x)) walk(v);
  })(SECTIONS);
  return [...new Map(out.filter(([k]) => k !== 'showMode').map((c) => [c.join(), c])).values()]; // the mode itself brings the toast up
})()`);
await ed.close();
check('the editor lists its choices', Array.isArray(choices) && ['patternMotion,grain', 'bg,aura', 'idle,float', 'progressMotion,shimmer', 'borderMotion,spin', 'live,eq', 'coverStyle,disc'].every((c) => choices.some((x) => x.join() === c)), choices);

// everything a choice needs in order to be seen moving
const RICH = { showMode: 'change', showSec: 0, enterMs: 100, exitMs: 100, cardShowSec: 0, cardEvery: 0, cardLink: 'https://example.com', pattern: 'dots', glow: true, headerDot: true, header: 'playing',
  borderWidth: 2, borderStyle: 'dashed', borderSource: 'palette', textFit: 'marquee', underOn: true };
const COUNT = `window.__raf = 0; { const own = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { window.__raf++; return own(f); }; }`;
const MOVING = `[...document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).map((a) => a.animationName), ...(!document.querySelector('#sg').ownerSVGElement.animationsPaused() && document.querySelector('#sg animateTransform') ? ['smil'] : [])]`;

for (const [what, node, up, down] of [
  ['toast', '#toast', `present('full', 'test', true)`, `lower(); present('hidden', 'test')`],
  ['card', '#card', `cardShow('test')`, `cardHide('test')`],
]) add(what, async () => {
  const t = await br.tab();
  await t.call('Page.addScriptToEvaluateOnNewDocument', { source: COUNT });
  await t.call('Performance.enable');
  await m.set({ hasTrack: true, playing: true, title: 'A title that is much too long for the plate it is written on, so that it has to run', artist: 'An artist with a name that does not fit either, whatever is done', durationMs: 200000, positionMs: 60000, cover: '#c33,#fd0' });
  await t.go(m.base + `/toast.html?only=${what}`);
  await t.wait('settingsRev >= 0 && !!cur');
  const base = `{ ...TOAST_DEFAULTS, ...${JSON.stringify(RICH)} }`;
  await t.ev(`applySettings(${base}); ${up}; 1`);
  await sleep(500);
  const alive = await t.ev(MOVING);
  check(`${what}: on screen it moves`, what === 'card' || alive.length > 3, alive); // the card has nothing that moves by default
  await t.ev(`${down}; 1`);
  await t.wait(`document.querySelector('${node}').hasAttribute('data-rest')`, 4000);
  // changed while it is away
  const bad = await t.ev(`(async () => { const bad = [], base = ${base}, frame = () => new Promise((r) => setTimeout(r, 34));
    for (const [k, v] of ${JSON.stringify(choices)}) { applySettings({ ...base, [k]: v }); await frame(); const on = ${MOVING}; if (on.length) bad.push([k, v, on.join()]); }
    return bad; })()`);
  check(`${what}: hidden, nothing moves with any of ${choices.length} choices`, Array.isArray(bad) && !bad.length, bad);
  // the picture is not restyled either, and no frame is asked for
  const heavy = { bg: 'aura', glowSource: 'palette', glowMotion: 'breathe', patternMotion: 'crt', borderMotion: 'march', progressStyle: 'wave', progressMotion: 'breathe', idle: 'glint', cardIdle: 'float', coverStyle: 'disc' };
  await t.ev(`applySettings({ ...${base}, ...${JSON.stringify(heavy)} }); 1`);
  await sleep(1500);
  const count = async () => { const { result: { metrics } } = await t.call('Performance.getMetrics'); return [metrics.find((x) => x.name === 'RecalcStyleCount').value, await t.ev('window.__raf')]; };
  const [s0, r0] = await count();
  await sleep(2000);
  const [s1, r1] = await count();
  check(`${what}: hidden for 2 s, no restyling and no frames`, s1 - s0 <= 20 && r1 - r0 === 0, { styles: s1 - s0, frames: r1 - r0 });
  // and back it moves again
  await t.ev(`${up}; 1`);
  await sleep(500);
  const back = await t.ev(MOVING);
  check(`${what}: back on screen, it moves again`, back.length > 0 && !await t.ev(`document.querySelector('${node}').hasAttribute('data-rest')`), back);
  // whatever moves goes at 30 steps a second, or at the full rate when asked, with any choice
  const rate = (fps) => t.ev(`(async () => { const bad = [], base = { ...${base}, ...${JSON.stringify(heavy)}, fps: '${fps}' }; let n = 0;
    for (const [k, v] of [['fps', '${fps}'], ...${JSON.stringify(choices)}]) { if (k === 'fps' && v !== '${fps}') continue; applySettings({ ...base, [k]: v }); await new Promise((r) => setTimeout(r, 34));
      for (const a of document.getAnimations()) { const g = a.effect.getTiming(); if (g.iterations !== Infinity || a.currentTime < g.delay) continue; n++; // a long title waits a second before it runs
        if (/^steps/.test(g.easing) !== ${fps === '30'}) bad.push([k, v, a.animationName, g.easing]); } }
    return { n, bad }; })()`);
  for (const fps of ['30', '60']) { const got = await rate(fps); check(`${what}: at ${fps} everything endless keeps that rate`, got.n > 0 && !got.bad.length, got); }
  check(`${what}: no script errors`, !t.errors.length, t.errors.slice(0, 2));
  await t.close();
});
await run(br);
