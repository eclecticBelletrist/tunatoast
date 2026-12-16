// the dock after a lost connection and on a slow one, and «Почему сейчас не видно?» with what the toast page reports
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8799', port = 9357;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${OUT}dockwhyprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
const report = (state) => fetch(BASE + '/api/log', { method: 'POST', body: JSON.stringify({ entries: [], state }) });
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
  await mock({ hasTrack: true, playing: true, title: 'Song A', artist: 'Band', player: 'Spotify.exe', source: 'spicetify', version: '1.0.0', liked: true, nowLag: 0, nowFail: false });
  await report({ view: 'full', pinned: true, obs: true, mode: 'change', scene: 'Игра', live: true, script: true, sceneKnown: true, why: ['shown', 'Показан, закреплён'], cardWhy: ['wait', 'Появляется по хоткею или из пульта'] });
  await call('Page.navigate', { url: BASE + '/dock.html' }); await sleep(1800);
  const txt = (i) => ev(`document.getElementById('${i}').textContent`);
  const dis = () => ev(`JSON.stringify([...document.querySelectorAll('[data-cmd],[data-sp]')].map((b) => b.disabled))`).then(JSON.parse);

  // ---- a lost or slow connection
  check('connected: Song A, pinned, liked, buttons usable', (await txt('title')) === 'Song A' && (await txt('pin')) === 'Закреплён' && (await txt('like')) === 'Лайк ✓' && (await dis()).filter(Boolean).length === 0, [await txt('title'), await txt('pin'), await dis()]);
  await mock({ nowFail: true });
  await sleep(1800);
  check('one failed poll: the server lamp says so at once, the data is not yet written off', (await ev(`document.getElementById('l-server').className`)) === 'lamp err' && (await ev(`document.body.classList.contains('lost')`)) === false);
  await sleep(2500);
  check('two in a row: marked as old, "no connection"', (await ev(`document.body.classList.contains('lost')`)) === true && /Нет связи/.test(await txt('artist')), await txt('artist'));
  check('the pin does not claim a state and the like does not claim to be liked', (await ev(`document.getElementById('pin').hasAttribute('aria-pressed')`)) === false && (await txt('like')) === 'Лайк', [await txt('pin'), await txt('like')]);
  check('every command button is put away', (await dis()).every(Boolean), await dis());
  await mock({ nowFail: false });
  await sleep(2000);
  check('back without a reload: current data, buttons usable', (await ev(`document.body.classList.contains('lost')`)) === false && (await txt('title')) === 'Song A' && (await txt('pin')) === 'Закреплён' && (await dis()).filter(Boolean).length === 0, [await txt('title'), await txt('pin'), await dis()]);
  check('the like button is back with its tip', (await ev(`document.getElementById('like').title`)) === '', await ev(`document.getElementById('like').title`));

  // slow answers do not overlap and an old one does not lie over a new one
  await ev(`window.__n = 0; const f = window.fetch; window.fetch = (u, o) => { if (String(u).includes('/api/now')) window.__n++; return f(u, o); }; 1`);
  await mock({ nowLag: 1800 }); await sleep(7000);
  check('an answer in 1.8 s: never two polls at once (about every 3 s)', (await ev(`window.__n`)) <= 3, await ev(`window.__n`));
  await mock({ nowLag: 0, title: 'Song B' }); await sleep(2200);
  check('the new answer shows', (await txt('title')) === 'Song B', await txt('title'));
  // a reply that is late: the poll that began before the track changed must not put the old one back
  await mock({ nowLag: 1500 }); await sleep(100); await mock({ title: 'Song C' }); await sleep(3500); await mock({ nowLag: 0 }); await sleep(2200);
  check('after slow polls the last track is the shown one', (await txt('title')) === 'Song C', await txt('title'));

  // ---- why it is not shown
  await report({ view: 'full', pinned: true, obs: true, mode: 'change', scene: 'Игра', live: true, script: true, sceneKnown: true, why: ['shown', 'Показан, закреплён'], cardWhy: ['wait', 'Появляется по хоткею или из пульта'] });
  await ev(`document.getElementById('whyBtn').click(); 1`); await sleep(2600);
  const why = () => txt('why');
  check('the panel opens and names toast and QR separately', /Тост:.*Показан, закреплён/.test(await why()) && /QR:.*хоткею/.test(await why()), await why());
  check('freshness is told', /Сведения от тоста: (только что|\d+ с назад)/.test(await why()), await why());
  check('the scene is named when it is known', /Сцена:.*«Игра».*идёт эфир/.test(await why()), await why());
  check('it does not promise anything about layers in OBS', /слоями OBS, пульт не видит/.test(await why()), await why());
  const reason = async (state, re, name) => { await report(state); await sleep(2300); check(name, re.test(await why()), await why()); };
  const base = { view: 'hidden', pinned: false, obs: true, mode: 'change', scene: 'Игра', live: null, script: true, sceneKnown: true, cardWhy: ['wait', 'Появляется по хоткею или из пульта'] };
  await reason({ ...base, why: ['quiet', 'Тихая сцена: сцена «Начало» в списке тихих'], cardWhy: ['quiet', 'Тихая сцена: сцена «Начало» в списке тихих'] }, /Тост: Тихая сцена.*\n?.*QR: Тихая сцена/s, 'a quiet scene: for the toast and, said apart, for the card');
  await reason({ ...base, why: ['hand', 'Спрятан вручную до следующего трека'] }, /Тост: Спрятан вручную/, 'hidden by hand');
  await reason({ ...base, why: ['wait', 'Режим «по хоткею»: ждёт клавишу или пульт'] }, /ждёт клавишу или пульт/, 'waiting for a hotkey');
  await reason({ ...base, why: ['done', 'Показ закончился: появится на следующем треке или по напоминанию'] }, /Показ закончился/, 'a finished show');
  await reason({ ...base, why: ['no-track', 'Трека нет: Spotify ничего не играет или не найден'] }, /Трека нет/, 'no track');
  await reason({ ...base, why: ['done', 'Показ закончился'], cardWhy: ['elsewhere', 'В этой сцене карточку показывает отдельный источник, его состояние пульту не видно'] }, /QR: В этой сцене карточку показывает отдельный источник, его состояние пульту не видно/, 'a card source of its own is not guessed at');
  await reason({ ...base, sceneKnown: false, script: false, why: ['quiet', 'Тихая сцена: сцена «Начало» в списке тихих'] }, /скрипт.*не отвечает: сцена и эфир неизвестны/, 'the OBS script gone quiet: the scene is unknown and the reasons by scene are marked');
  check('and the quiet-scene reason carries the warning that it is the script\'s word', /со слов скрипта/.test(await why()), await why());
  await reason({ ...base, obs: false, why: ['wait', 'x'] }, /вкладка браузера/, 'a browser tab is not taken for OBS');
  // the toast stops reporting: the last is labelled, not told as the present
  await mock({ toastAgoMs: 9000 });
  // srv.mjs derives the age from the time of the last report: wait for it to grow
  await sleep(6500);
  check('a toast that is silent: "unknown now", the last known labelled', /не отвечает \d+ с.*Текущая причина неизвестна/s.test(await why()) && /\(последнее известное\)/.test(await why()), await why());
  // two toast sources: the panel and the lamp say there are two, not only the one that spoke last
  await mock({ toastAgoMs: 0 });
  const two = { ...base, why: ['hand', 'Спрятан вручную до следующего трека'] };
  await report({ ...two, page: 'p1' }); await report({ ...two, page: 'p2' }); await sleep(2400);
  check('two toasts in OBS: the panel says the reason is one of theirs', /несколько тостов \(2\)/.test(await why()), await why());
  check('and the lamp counts them', /: 2/.test(await ev(`document.getElementById('l-toast').textContent`)), await ev(`document.getElementById('l-toast').textContent`));
  await sleep(6200); await report({ ...two, page: 'p2' }); await sleep(2400);
  check('one left: no warning', !/несколько тостов/.test(await why()) && !/: 2/.test(await ev(`document.getElementById('l-toast').textContent`)), await why());
  // lost connection
  await mock({ nowFail: true }); await ev(`window.fetch = ((f) => (u, o) => String(u).includes('/api/log') ? Promise.reject(new TypeError('x')) : f(u, o))(window.fetch); 1`); await sleep(2500);
  check('the connection is lost: the panel says the cause is unknown', /Нет связи с сервером: причина неизвестна/.test(await why()), await why());
  await mock({ nowFail: false });
  // narrow dock
  await ev(`document.getElementById('whyBtn').click(); document.getElementById('whyBtn').click(); 1`);
  for (const [w, h] of [[80, 900], [120, 800], [220, 700]]) {
    await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w === 80 ? 1.5 : 1, mobile: false }); await sleep(400);
    const over = await ev(`JSON.stringify([document.documentElement.scrollWidth - document.documentElement.clientWidth, [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent)])`);
    check(`panel open at ${w} px: nothing cut sideways`, over === '[0,[]]', over);
    const s = await call('Page.captureScreenshot', { format: 'png' }); writeFileSync(OUT + 'dockwhy-' + w + '.png', Buffer.from(s.result.data, 'base64'));
  }
  check('the button stays one line at 80 px', (await ev(`document.getElementById('whyBtn').offsetHeight`)) <= 30, await ev(`document.getElementById('whyBtn').offsetHeight`));
  check('no script errors', errors.length === 0, errors.slice(0, 2));
} catch (e) { console.log('FAIL exception', e); fails++; } finally { ch.kill(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
