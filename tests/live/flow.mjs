// live toast against srv.mjs: every show mode, hotkeys, pin, quiet scenes, going live, the card, the journal
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799';
const port = 9341;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1920,1080', `--user-data-dir=${OUT}flowprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const setS = (o) => fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify(o) });
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
try {
  let targets; for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  const st = () => ev(`({ view, show: el.classList.contains('show'), mini: el.classList.contains('mini'), dim: el.classList.contains('dim'), w: el.offsetWidth, op: +getComputedStyle(el).opacity, card: document.getElementById('card').classList.contains('show'), pinned })`);
  const fire = (name, detail) => ev(`dispatchEvent(new CustomEvent(${JSON.stringify(name)}, { detail: ${JSON.stringify(detail)} })); 1`);
  const shot = async (n) => { const s = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT + n + '.png', Buffer.from(s.result.data, 'base64')); };
  const base = { showSec: 2, enterMs: 300, exitMs: 200, hideOnPause: true };
  const mode = async (o) => { await setS({ ...base, ...o }); await sleep(1300); };

  await setS(base);
  await mock({ hasTrack: true, playing: true, title: 'Track A', artist: 'Band', durationMs: 200000, positionMs: 5000, cover: '#c33,#fd0' });
  await call('Page.navigate', { url: BASE + '/toast.html' });
  await sleep(1500);
  let s = await st(); check('change: shown on first track', s.view === 'full' && s.show, s);
  await sleep(2600); s = await st(); check('change: hidden after showSec', s.view === 'hidden' && !s.show, s);

  await mode({ showMode: 'mini' });
  await mock({ title: 'Track B', positionMs: 0 }); await sleep(1000);
  s = await st(); const fullW = s.w; check('mini: full on new track', s.view === 'full' && fullW > 200, s);
  await sleep(2800); s = await st(); check('mini: collapsed to the picture', s.view === 'mini' && s.mini && s.w === 72 + 2 * 12 || (s.view === 'mini' && s.w < 140), s);
  await shot('flow-mini');
  await mock({ title: 'Track C', positionMs: 0 }); await sleep(900);
  s = await st(); check('mini: expands on the next track', s.view === 'full' && !s.mini && s.w > 200, s);

  await mode({ showMode: 'dim', dimOpacity: 0.3 });
  await mock({ title: 'Track D', positionMs: 0 }); await sleep(3600);
  s = await st(); check('dim: rests faded', s.view === 'dim' && s.dim && Math.abs(s.op - 0.3) < 0.05, s);

  await mode({ showMode: 'always' });
  await sleep(3000); s = await st(); check('always: stays', s.view === 'full' && s.show, s);
  await mock({ playing: false }); await sleep(3000);
  s = await st(); check('pause hides after 2 s', s.view === 'hidden', s);
  await mock({ playing: true, positionMs: 30000 }); await sleep(900);
  s = await st(); check('resume shows again', s.view === 'full', s);

  await mode({ showMode: 'hotkey' });
  await mock({ title: 'Track E', positionMs: 0 }); await sleep(1500);
  s = await st(); check('hotkey: a new track stays hidden', s.view === 'hidden', s);
  await fire('tunaToast:command', { cmd: 'toast.show' }); await sleep(500);
  s = await st(); check('hotkey: show command', s.view === 'full', s);
  await sleep(2400); s = await st(); check('hotkey: hides after showSec', s.view === 'hidden', s);
  await fire('tunaToast:command', { cmd: 'toast.pin' }); await sleep(3000);
  s = await st(); check('pin keeps it up past showSec', s.view === 'full' && s.pinned, s);
  await fire('tunaToast:command', { cmd: 'toast.pin' }); await sleep(600);
  s = await st(); check('unpin returns to rest', s.view === 'hidden' && !s.pinned, s);
  await fire('tunaToast:command', { cmd: 'toast.toggle' }); await sleep(400);
  s = await st(); check('toggle shows', s.view === 'full', s);
  await fire('tunaToast:command', { cmd: 'toast.toggle' }); await sleep(400);
  s = await st(); check('toggle hides', s.view === 'hidden', s);

  await fire('tunaToast:command', { cmd: 'toast.show' }); await sleep(400); // or «hide» still holds this track
  await mode({ showMode: 'always', quietScenes: 'Перерыв*, начало' });
  await fire('tunaToast:script', { v: 1, scene: 'Игра', streaming: true, recording: false }); await sleep(600);
  s = await st(); check('always on a normal scene', s.view === 'full', s);
  await fire('tunaToast:script', { v: 1, scene: 'Перерыв 5 минут', streaming: true, recording: false }); await sleep(600);
  s = await st(); check('quiet scene hides', s.view === 'hidden', s);
  await fire('tunaToast:command', { cmd: 'toast.show' }); await sleep(400);
  s = await st(); check('a hotkey still shows on a quiet scene', s.view === 'full', s);
  await fire('tunaToast:script', { v: 1, scene: 'Игра', streaming: true, recording: false }); await sleep(600);
  s = await st(); check('back from the quiet scene', s.view === 'full', s);
  await fire('tunaToast:script', { v: 1, scene: 'Начало стрима', streaming: true, recording: false }); await sleep(600);
  s = await st(); check('a name without * is not matched by its part', s.view === 'full', s);

  await mode({ showMode: 'change', onlyLive: true, onLive: true, quietScenes: '' });
  await fire('tunaToast:script', { v: 1, scene: 'Игра', streaming: false, recording: false }); await sleep(2600);
  await mock({ title: 'Track F', positionMs: 0 }); await sleep(1200);
  s = await st(); check('only live: not shown off air', s.view === 'hidden', s);
  await fire('tunaToast:script', { v: 1, scene: 'Игра', streaming: true, recording: false }); await sleep(600);
  s = await st(); check('going live shows it', s.view === 'full', s);

  await mode({ showMode: 'change', onlyLive: false, minPlaySec: 1.5 });
  await sleep(2500);
  await mock({ title: 'Track G', positionMs: 0 }); await sleep(800);
  s = await st(); check('min play: not yet at 0.8 s', s.view === 'hidden', s);
  await mock({ title: 'Track H', positionMs: 0 }); await sleep(2200);
  s = await st(); check('min play: shown for the track that kept playing', s.view === 'full', s);

  await mode({ showMode: 'change', minPlaySec: 0, cardLink: 'https://t.me/example', cardShowSec: 2 });
  await sleep(2500);
  const j = await (await fetch(BASE + '/api/log')).json();
  const mine = j.entries.filter((e) => e.src === 'тост');
  check('journal: toast lines arrive', mine.length > 20, mine.length);
  check('journal: state arrives', j.toast && j.toast.mode === 'change' && j.toastAgoMs < 4000, j.toast);
  console.log('--- last toast lines');
  for (const e of mine.slice(-12)) console.log(new Date(e.t).toLocaleTimeString('ru-RU'), e.msg);
  const errs = j.entries.filter((e) => e.lvl === 'err');
  check('journal: no JS errors', !errs.length, errs);

  // progress: no frames are asked for while there is nothing to draw, and a card on its own keeps its ring moving
  await ev(`window.raf = 0; const own = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { window.raf++; return own(f); }; 1`);
  const frames = async () => { await ev(`window.raf = 0`); await sleep(1000); return ev(`window.raf`); };
  const ring = () => ev(`document.querySelector('.ptrace.card .tf path').getAttribute('stroke-dasharray')`);
  const bar = () => ev(`+document.querySelector('.foot .pbar').style.getPropertyValue('--p')`);
  await mode({ showMode: 'hotkey', progress: 'inline', cardShowSec: 0 });
  await sleep(2500);
  let n = await frames(); check('progress: a hidden toast asks for no frames', n === 0, n);
  await fire('tunaToast:command', { cmd: 'toast.show' }); await sleep(600);
  await fire('tunaToast:command', { cmd: 'toast.hide' }); await ev(`window.raf = 0`); await sleep(200);
  n = await ev(`window.raf`); check('progress: the way out still gets frames', n > 5, n);
  await sleep(1200);
  await fire('tunaToast:command', { cmd: 'card.show' }); await sleep(600);
  n = await frames(); check('progress: nor does the card on its own', n === 0, n);
  await fire('tunaToast:command', { cmd: 'card.show' }); await sleep(300);
  await mock({ positionMs: 100000 }); await sleep(1300);
  await fire('tunaToast:command', { cmd: 'toast.show' }); await sleep(150);
  const p1 = await bar(); await sleep(1500); const p2 = await bar();
  check('progress: the bar is current on entry and then moves', p1 > 0.49 && p2 > p1, [p1, p2]);

  await mode({ showMode: 'hotkey', progress: 'outline' });
  await fire('tunaToast:command', { cmd: 'toast.pin' }); await sleep(600);
  const d1 = await ring(); await sleep(1500); const d2 = await ring();
  check('progress: the outline around the toast moves', !!d1 && d1 !== d2, [d1, d2]);
  const after = (await (await fetch(BASE + '/api/log')).json()).entries.filter((e) => e.lvl === 'err');
  check('progress: no JS errors', !after.length, after);
  // the card is a source of its own
  await mode({ showMode: 'change', minPlaySec: 0, cardLink: 'https://t.me/example', cardShowSec: 2 });
  await call('Page.navigate', { url: BASE + '/toast.html?only=card' }); await sleep(1500);
  await fire('tunaToast:command', { cmd: 'card.show' }); await sleep(500);
  s = await st(); check('card shows', s.card, s);
  await shot('flow-card');
  await sleep(2200); s = await st(); check('card hides after its time', !s.card, s);
  await sleep(2500);
} finally { ch.kill(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); }
process.exit(fails ? 1 : 0);
