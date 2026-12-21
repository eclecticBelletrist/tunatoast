// the dock's music block (cover, «Далее») and what it says after a button, against srv.mjs
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799', port = 9358;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}dockmusicprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
// a picture as a data: address stands for i.scdn.co, which the test must not touch
const pic = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${c}"/></svg>`);
const next = (title, cover = pic('#3a7')) => ({ title, artist: 'Next Band with a rather long name', cover });
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Runtime.enable');
  const size = (w, h = 700) => call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w === 80 ? 1.5 : 1, mobile: false });
  await mock({ hasTrack: true, playing: true, title: 'A very long track name that does not fit', artist: 'Band', player: 'Spotify.exe', source: 'spicetify', version: '1.0.0', toastAgoMs: 100, cover: '#935,#eee', next: next('After this one') });
  await size(300);
  await call('Page.navigate', { url: BASE + '/dock.html' }); await sleep(2200);
  const txt = (i) => ev(`document.getElementById('${i}').textContent`);
  // what a box shows: hidden, a picture's address, or an empty place
  const art = (i) => ev(`(() => { const b = document.getElementById('${i}'); if (!b.offsetWidth) return 'hidden'; const m = b.querySelector('img'); return m ? m.getAttribute('src') : 'empty'; })()`);
  const shown = (i) => ev(`document.getElementById('${i}').offsetHeight > 0`);

  check('the cover of the current track', /^\/api\/art\?/.test(await art('art')), await art('art'));
  check('it is 44 px', (await ev(`document.getElementById('art').offsetWidth`)) === 44);
  check('the words of both tracks start at one place', (await ev(`new Set([...document.querySelectorAll('.track .txt')].map((e) => e.getBoundingClientRect().left)).size`)) === 1);
  check('«Далее»: title, artist and a 28 px cover', (await shown('next')) && (await txt('nextTitle')) === 'After this one' && /Next Band/.test(await txt('nextArtist')) && (await art('nextArt')) === pic('#3a7') && (await ev(`document.getElementById('nextArt').offsetWidth`)) === 28, [await txt('nextTitle'), await art('nextArt')]);

  // no new request while nothing changes
  await ev(`window.__img = document.querySelector('#art img'); window.__n = document.querySelector('#nextArt img'); 1`); await sleep(3200);
  check('polls do not fetch the pictures again', await ev(`window.__img === document.querySelector('#art img') && window.__n === document.querySelector('#nextArt img')`));

  await mock({ next: next('Queue changed', pic('#c33')) }); await sleep(1800);
  check('the queue changed while the song stayed', (await txt('nextTitle')) === 'Queue changed' && (await art('nextArt')) === pic('#c33'), [await txt('nextTitle'), await art('nextArt')]);
  await mock({ next: next('No picture', '') }); await sleep(1800);
  check('a next track without a picture takes no place for one', (await art('nextArt')) === 'hidden' && (await shown('next')), await art('nextArt'));
  // a picture that never comes must not leave the one of another track
  await mock({ next: next('Slow picture', BASE + '/hang.png') }); await sleep(1800);
  check('while the new picture is coming the old one is not shown', (await art('nextArt')) === 'empty', await art('nextArt'));
  await mock({ next: next('Broken picture', 'data:image/png;base64,AAAA') }); await sleep(1800);
  check('a broken picture leaves no empty square', (await art('nextArt')) === 'hidden', await art('nextArt'));

  for (const [why, patch] of [['an old extension', { next: undefined, source: 'spicetify' }], ['Windows instead of Spicetify', { next: null, source: 'windows' }], ['an ad', { hasTrack: false, next: null, ad: { title: 'Ad' } }]]) {
    await mock({ hasTrack: true, source: 'spicetify', next: next('Back') }); await sleep(1800);
    await mock({ ...patch, next: patch.next === undefined ? null : patch.next }); await sleep(1800);
    check(`«Далее» is gone with no empty space: ${why}`, (await ev(`document.getElementById('next').offsetHeight`)) === 0, await txt('nextTitle'));
  }
  check('during an ad there is no cover either', (await art('art')) === 'hidden', await art('art'));
  await mock({ hasTrack: true, source: 'windows', next: null, ad: null }); await sleep(1800);
  check('without the extension the current track and cover still work', (await txt('title')).startsWith('A very long') && /^\/api\/art/.test(await art('art')), await art('art'));
  await mock({ cover: '' }); await sleep(1800);
  check('no cover: the text takes the room', (await art('art')) === 'hidden', await art('art'));
  await mock({ cover: '#259,#fff', source: 'spicetify', next: next('After this one') }); await sleep(1800);
  check('and a cover that comes later is shown', /^\/api\/art/.test(await art('art')), await art('art'));

  await mock({ nowFail: true }); await sleep(4500);
  check('lost connection: the queue is put away', !(await shown('next')));
  await mock({ nowFail: false }); await sleep(2200);
  check('and is back', await shown('next'));

  // ---- what a button says
  const click = (sel) => ev(`document.querySelector('${sel}').click(); 1`);
  const said = () => txt('said');
  const top = () => ev(`Math.round(document.getElementById('editor').getBoundingClientRect().top)`);
  const t0 = await top();
  await mock({ controlLag: 700, playing: true }); await sleep(1600);
  await click('[data-sp=toggle]'); await sleep(200);
  check('sending is said at once', (await said()).startsWith('Отправляю'), await said());
  check('and nothing below jumps', (await top()) === t0, [t0, await top()]);
  await sleep(1000);
  check('through Spicetify: sent, not yet done', /Отправлено.*жду/.test(await said()), await said());
  await mock({ controlLag: 0, playing: false }); await sleep(1900);
  check('once the player shows it, only what is seen is said', (await said()) === 'Плеер на паузе', await said());
  await click('[data-sp=next]'); await sleep(5500);
  check('nothing changed: no confirmation, not a success', (await said()) === 'Отправлено, подтверждения нет', await said());
  await click('[data-sp=next]'); await sleep(600); await mock({ title: 'The next one' }); await sleep(1900);
  check('next: another title is told as such', (await said()) === 'Трек сменился', await said());
  await mock({ control: { ok: true, how: 'windows', confirmed: true } });
  await click('[data-sp=prev]'); await sleep(500);
  check('Windows says done: done', (await said()) === 'Выполнено', await said());
  await mock({ control: { ok: false, unknown: true }, controlCode: 202 });
  await click('[data-sp=toggle]'); await sleep(500);
  check('unknown outcome: neither success nor refusal', /неизвестно.*не нажимайте/.test(await said()), await said());
  await mock({ control: null, controlCode: 0, refuse: true });
  await click('[data-sp=next]'); await sleep(500);
  check('a refusal', (await said()).startsWith('Spotify не выполнил'), await said());
  await mock({ refuse: false, controlDrop: true });
  await click('[data-sp=like]'); await sleep(700);
  check('a connection cut after sending: unknown', /неизвестно.*не нажимайте/.test(await said()), await said());
  await mock({ controlDrop: false, playing: true, liked: false }); await sleep(1700);
  await click('[data-sp=toggle]'); await sleep(100); await click('[data-sp=toggle]'); await sleep(300); await mock({ playing: false }); await sleep(2000);
  check('two quick toggles: no claim which of them is seen', /по быстрым нажатиям/.test(await said()), await said());
  await click('[data-sp=like]'); await sleep(300); await mock({ liked: true }); await sleep(1900);
  check('like: the heart is told, not claimed', (await said()) === 'Лайк поставлен', await said());
  await click('#toast'); await sleep(400);
  check('a command for the toast is only «sent»', (await said()) === 'Отправлено тосту', await said());
  await click('#card'); await sleep(400);
  check('the card button says when no card source listens', /карточка в OBS не на связи/.test(await said()), await said());
  await mock({ toastAgoMs: 60000 }); await sleep(1700); await click('#toast'); await sleep(400);
  check('and says so when no toast listens', /не на связи/.test(await said()), await said());
  await mock({ toastAgoMs: 100, toggle: 0 }); await sleep(1700);

  // ---- a late answer of an earlier press says nothing over a newer one, and leaves its watch alone
  const later = { controlLag: 0, refuse: false, controlCode: 0, control: null, controlDrop: false };
  for (const [what, early] of [['refusal', { refuse: true }], ['202', { controlCode: 202, control: { ok: false, unknown: true } }], ['cut connection', { controlDrop: true }]]) {
    await mock({ ...later, playing: true }); await sleep(1700);
    await mock({ controlLag: 900, ...early }); await click('[data-sp=next]'); await sleep(200);
    await mock(later); await click('[data-sp=toggle]'); await sleep(1300);
    check(`late ${what}: the newer press keeps the line`, /жду/.test(await said()), await said());
    await mock({ playing: false }); await sleep(1900);
    check(`late ${what}: the newer press is still watched`, (await said()) === 'Плеер на паузе', await said());
  }

  // ---- widths
  for (const [w, h] of [[80, 640], [120, 640], [180, 620], [220, 620], [300, 600], [400, 560]]) {
    await size(w, h); await sleep(500);
    await mock({ title: 'A very long track name that does not fit' }); await sleep(1700);
    const over = await ev(`JSON.stringify([document.documentElement.scrollWidth - document.documentElement.clientWidth, [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)])`);
    check(`nothing cut sideways at ${w} px`, over === '[0,[]]', over);
    const room = await ev(`Math.min(...[...document.querySelectorAll('.now .txt')].map((e) => e.offsetWidth))`);
    check(`the text keeps room at ${w} px (${room})`, room >= Math.min(70, w - 20), room);
    const s = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT + 'dockmusic-' + w + '.png', Buffer.from(s.result.data, 'base64'));
  }
  check('no script errors', errors.length === 0, errors.slice(0, 2));
} catch (e) { console.log('FAIL exception', e); fails++; } finally { ch.kill(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
