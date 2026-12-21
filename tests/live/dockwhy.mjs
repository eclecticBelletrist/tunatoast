// the dock after a lost connection and on a slow one, and its status lines and buttons with what the toast and card pages report
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799', port = 9357;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}dockwhyprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const report = (state, card) => fetch(BASE + '/api/log', { method: 'POST', body: JSON.stringify({ entries: [], state, card }) });
const waits = { on: false, why: ['wait', 'Появляется по хоткею или из пульта'], obs: true };
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Runtime.enable');
  await mock({ hasTrack: true, playing: true, title: 'Song A', artist: 'Band', player: 'Spotify.exe', source: 'spicetify', version: '1.0.0', liked: true, nowLag: 0, nowFail: false, toastAgoMs: 100 });
  await report({ view: 'full', pinned: true, obs: true, mode: 'change', scene: 'Игра', live: true, script: true, sceneKnown: true, why: ['shown', 'Показан, закреплён'] }, waits);
  await call('Page.navigate', { url: BASE + '/dock.html' }); await sleep(1800);
  const txt = (i) => ev(`document.getElementById('${i}').textContent`);
  const dis = () => ev(`JSON.stringify([...document.querySelectorAll('[data-sp],#toast,#card,#pin')].map((b) => b.disabled))`).then(JSON.parse);

  // ---- a lost or slow connection
  check('connected: Song A, pinned, liked, buttons usable', (await txt('title')) === 'Song A' && (await ev(`document.getElementById('pin').checked`)) === true && (await ev(`document.getElementById('like').getAttribute('aria-pressed')`)) === 'true' && (await dis()).filter(Boolean).length === 0, [await txt('title'), await dis()]);
  await mock({ nowFail: true });
  await sleep(1800);
  check('one failed poll: the server lamp says so at once, the data is not yet written off', (await ev(`document.getElementById('l-server').className`)) === 'lamp err' && (await ev(`document.body.classList.contains('lost')`)) === false);
  await sleep(2500);
  check('two in a row: marked as old, "no connection"', (await ev(`document.body.classList.contains('lost')`)) === true && /Нет связи/.test(await txt('artist')), await txt('artist'));
  check('the pin and the air buttons do not claim a state and the like does not claim to be liked', (await ev(`document.getElementById('pin').indeterminate && !document.getElementById('toast').hasAttribute('aria-pressed')`)) === true && !(await ev(`document.getElementById('like').hasAttribute('aria-pressed')`)));
  check('every command button is put away', (await dis()).every(Boolean), await dis());
  await mock({ nowFail: false });
  await sleep(2000);
  check('back without a reload: current data, buttons usable', (await ev(`document.body.classList.contains('lost')`)) === false && (await txt('title')) === 'Song A' && (await ev(`document.getElementById('pin').checked`)) === true && (await dis()).filter(Boolean).length === 0, [await txt('title'), await dis()]);
  check('the like button is back with its tip', (await ev(`document.getElementById('like').title`)) === 'Лайк', await ev(`document.getElementById('like').title`));

  // slow answers do not overlap and an old one does not lie over a new one
  await ev(`window.__n = 0; const f = window.fetch; window.fetch = (u, o) => { if (String(u).includes('/api/now')) window.__n++; return f(u, o); }; 1`);
  await mock({ nowLag: 1800 }); await sleep(7000);
  check('an answer in 1.8 s: never two polls at once (about every 3 s)', (await ev(`window.__n`)) <= 3, await ev(`window.__n`));
  await mock({ nowLag: 0, title: 'Song B' }); await sleep(2200);
  check('the new answer shows', (await txt('title')) === 'Song B', await txt('title'));
  // a reply that is late: the poll that began before the track changed must not put the old one back
  await mock({ nowLag: 1500 }); await sleep(100); await mock({ title: 'Song C' }); await sleep(3500); await mock({ nowLag: 0 }); await sleep(2200);
  check('after slow polls the last track is the shown one', (await txt('title')) === 'Song C', await txt('title'));

  // ---- what is on air and why
  await report({ view: 'full', pinned: true, obs: true, mode: 'change', scene: 'Игра', live: true, script: true, sceneKnown: true, why: ['shown', 'Показан, закреплён'] }, waits);
  await sleep(2000);
  const why = () => ev(`document.getElementById('status').innerText`);
  const btn = (i) => ev(`document.getElementById('${i}').querySelector('.long').textContent + ' ' + document.getElementById('${i}').getAttribute('aria-pressed')`);
  check('toast and QR are named separately', /Тост: показан, закреплён/.test(await why()) && /QR: появляется по хоткею/.test(await why()), await why());
  check('the scene is named when it is known', /Сцена «Игра», идёт эфир/.test(await why()), await why());
  check('each button says what a press will do', (await btn('toast')) === 'Спрятать тост true' && (await btn('card')) === 'Показать QR false', [await btn('toast'), await btn('card')]);
  await ev(`window.__sent = []; const f0 = window.fetch; window.fetch = (u, o) => { if (o && o.method === 'POST') window.__sent.push(String(u) + ' ' + (o.body || '')); return f0(u, o); }; document.getElementById('toast').click(); document.getElementById('card').click(); document.getElementById('pin').click(); document.getElementById('editor').click(); 1`);
  await sleep(1800);
  check('the presses send hide, show, pin and ask for the editor window', (await ev(`window.__sent.join('|')`)) === '/api/cmd {"cmd":"toast.hide"}|/api/cmd {"cmd":"card.show"}|/api/cmd {"cmd":"toast.unpin"}|/api/open ', await ev(`window.__sent.join('|')`));
  check('an unpinned box stays unpinned while the toast has not answered yet', (await ev(`document.getElementById('pin').checked`)) === false);
  await sleep(3500);
  check('and takes the server\'s word when it never does', (await ev(`document.getElementById('pin').checked`)) === true);
  const reason = async (state, re, name, card = waits) => { await report(state, card); await sleep(2000); check(name, re.test(await why()), await why()); };
  const base = { view: 'hidden', pinned: false, obs: true, mode: 'change', scene: 'Игра', live: null, script: true, sceneKnown: true };
  const quiet = ['quiet', 'Тихая сцена: сцена «Начало» в списке тихих'];
  await reason({ ...base, why: quiet }, /Тост: тихая сцена.*QR: тихая сцена/s, 'a quiet scene: for the toast and, said apart, for the card', { ...waits, why: quiet });
  await reason({ ...base, why: ['hand', 'Спрятан вручную до следующего трека'] }, /Тост: спрятан вручную/, 'hidden by hand');
  await reason({ ...base, why: ['wait', 'Режим «по хоткею»: ждёт клавишу или пульт'] }, /ждёт клавишу или пульт/, 'waiting for a hotkey');
  await reason({ ...base, why: ['done', 'Показ закончился: появится на следующем треке или по напоминанию'] }, /показ закончился/, 'a finished show');
  await reason({ ...base, why: ['no-track', 'Трека нет: Spotify ничего не играет или не найден'] }, /трека нет/, 'no track');
  await reason({ ...base, sceneKnown: false, script: false, why: quiet }, /Скрипт OBS не отвечает: сцена и эфир неизвестны/, 'the OBS script gone quiet: the scene is unknown');
  await sleep(5500); await report({ ...base, why: ['hand', 'Спрятан вручную'] }); await sleep(2000);
  check('a card source that stopped reporting is not guessed at', /QR: источник в OBS не на связи/.test(await why()), await why());
  await mock({ toastAgoMs: 9000 }); await sleep(2000);
  check('a toast that is silent: said so, with no old reason', /Тост в OBS не отвечает/.test(await why()) && !/спрятан вручную/.test(await why()), await why());
  // two toast sources: the status line says there are two, not only the one that spoke last
  await mock({ toastAgoMs: 100 });
  const two = { ...base, why: ['hand', 'Спрятан вручную до следующего трека'] };
  await report({ ...two, page: 'p1' }); await report({ ...two, page: 'p2' }); await sleep(2000);
  check('two toasts in OBS: the line says the reason is one of theirs', /тостов в OBS: 2/.test(await why()), await why());
  await sleep(6200); await report({ ...two, page: 'p2' }); await sleep(2000);
  check('one left: no warning', !/тостов в OBS: 2/.test(await why()), await why());
  // the journal does not come: the reason is unknown, the rest goes on
  await ev(`window.fetch = ((f) => (u, o) => String(u).includes('/api/log') ? Promise.reject(new TypeError('x')) : f(u, o))(window.fetch); 1`); await sleep(2000);
  check('no reasons to be had: said so', /Тост: причина неизвестна/.test(await why()), await why());
  // narrow dock
  for (const [w, h] of [[80, 900], [120, 800], [220, 700]]) {
    await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w === 80 ? 1.5 : 1, mobile: false }); await sleep(400);
    const over = await ev(`JSON.stringify([document.documentElement.scrollWidth - document.documentElement.clientWidth, [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)])`);
    check(`at ${w} px: nothing cut sideways`, over === '[0,[]]', over);
    const s = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT + 'dockwhy-' + w + '.png', Buffer.from(s.result.data, 'base64'));
  }
  check('the editor button stays one line', (await ev(`document.getElementById('editor').offsetHeight`)) <= 30, await ev(`document.getElementById('editor').offsetHeight`));
  check('no script errors', errors.length === 0, errors.slice(0, 2));
} catch (e) { console.log('FAIL exception', e); fails++; } finally { ch.kill(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
