// trying a look under the pointer: the mouse has to move onto an option, a wheel that scrolls options under it changes nothing
import { browser, editorReady, mock, sleep, suite } from '../lib.mjs';
const { check, add, run } = suite();
const m = await mock(), br = await browser('--window-size=1500,1000');
add('hover', async () => {
  const t = await br.tab(m.base + '/settings.html'); await editorReady(t.ev);
  await t.call('Emulation.setDeviceMetricsOverride', { width: 1500, height: 1000, deviceScaleFactor: 1, mobile: false });
  await t.ev(`document.querySelector('[data-expert="1"]').click(); window.__tries = []; { const own = tryOn; tryOn = (x) => { __tries.push(x); own(x); }; } goTo('idle'); 0`);
  await sleep(400);
  const at = (v) => t.ev(`(() => { const r = FIELDS.find((f) => f.c.key === 'idle').node.querySelector('[data-v=${v}]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const move = ([x, y]) => t.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  const tries = () => t.ev('__tries.map((x) => x.idle)');
  const p = await at('paper');
  await move([400, 60]); await move(p); await move([p[0] + 2, p[1]]);
  check('moved onto an option: it is tried', await t.wait(`__tries.some((x) => x.idle === 'paper')`, 3000), await tries());
  check('and is not kept', (await t.ev('S.idle')) === 'none', await t.ev('S.idle'));
  await move([400, 60]); await t.ev('__tries.length = 0'); await move(p);
  check('tried at once, without a wait', (await tries()).includes('paper'), await tries());
  const q = await at('sway'); // a place between cards of the section, so that the wheel brings others under it
  await move([q[0], q[1] + 120]); await sleep(300); await t.ev('__tries.length = 0');
  const top = await t.ev(`document.getElementById('inspector').scrollTop`);
  for (let i = 0; i < 6; i++) { await t.call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: q[0], y: q[1] + 120, deltaX: 0, deltaY: -30 }); await sleep(250); }
  check('the wheel did scroll', (await t.ev(`document.getElementById('inspector').scrollTop`)) !== top, top);
  check('scrolled under a still mouse: nothing is tried', (await t.ev('__tries.length')) === 0, await t.ev('__tries'));
  check('the guides are off until asked for', await t.ev(`getComputedStyle(document.getElementById('toastEntry')).visibility === 'hidden' && (guides.click(), !stage.classList.contains('clean')) && guides.getAttribute('aria-pressed') === 'true'`));
  const key = (type, extra = {}) => t.call('Input.dispatchKeyEvent', { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32, ...(type === 'keyDown' ? { text: ' ' } : {}), ...extra });
  const shown = () => t.ev(`!stage.classList.contains('clean') && getComputedStyle(document.getElementById('toastEntry')).opacity !== '0'`);
  const g = await t.ev(`(() => { const r = guides.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const press = async () => { for (const type of ['mousePressed', 'mouseReleased']) await t.call('Input.dispatchMouseEvent', { type, x: g[0], y: g[1], button: 'left', clickCount: 1 }); };
  await move(g); await press(); if (!await shown()) await press();
  check('clicked with the mouse: the guides are shown', await t.wait(`!stage.classList.contains('clean')`, 2000));
  await key('keyDown'); await key('keyDown', { autoRepeat: true });
  check('Space held right after the click hides them', await t.wait(`getComputedStyle(document.getElementById('toastEntry')).opacity === '0'`, 2000));
  check('and does not press the button', (await t.ev(`guides.getAttribute('aria-pressed')`)) === 'true');
  await key('keyUp');
  check('released: they are back', await t.wait(`!stage.classList.contains('clean') && getComputedStyle(document.getElementById('toastEntry')).opacity === '1'`, 2000));
  await t.ev('guides.blur(); guides.focus(); 0'); await key('keyDown'); await key('keyUp');
  check('reached from the keyboard, the button is pressed by Space', await t.wait(`stage.classList.contains('clean')`, 2000));
  check('no script errors', t.errors.length === 0, t.errors);
});
await run(br);
