// the dock against srv.mjs: its widths, a lost or slow connection, what is on air and why, the music block and what it says after a button.
// Each scenario has a mock of its own, so they run side by side. A part of the names runs only those: node tests/obs/dock.test.mjs why
import { OUT } from '../out.mjs';
import { writeFileSync } from 'node:fs';
import { mock, browser, suite, sleep, until } from '../lib.mjs';

const br = await browser();
const { check, add: queue, run } = suite();
const add = (name, rows) => queue(name, () => scenario(name, rows));

// a picture as a data: address stands for i.scdn.co, which the test must not touch
const pic = (c) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${c}"/></svg>`);
const next = (title, cover = pic('#3a7')) => ({ title, artist: 'Next Band with a rather long name', cover });
const LONG = 'A very long track name that does not fit';
const track = { hasTrack: true, playing: true, title: 'Song A', artist: 'Band', player: 'Spotify.exe', source: 'spicetify', version: '1.0.0', toastAgoMs: 100 };
const waits = { on: false, why: ['wait', 'Появляется по клавише или из пульта'], obs: true };
const base = { view: 'hidden', pinned: false, obs: true, mode: 'change', scene: 'Игра', live: null, script: true, sceneKnown: true };
const shown = { ...base, view: 'full', pinned: true, live: true, why: ['shown', 'Показан, закреплён'] };

// a dock on its own server: what the mock says and what the pages in OBS report are set before it loads
async function scenario(name, rows) {
  const m = await mock();
  let t;
  const s = {
    m,
    report: (state, card) => fetch(m.base + '/api/log', { method: 'POST', body: JSON.stringify({ entries: [], state, card }) }),
    async open(patch, state, card) {
      await m.set({ ...track, ...patch });
      if (state) await s.report(state, card);
      t = s.t = await br.tab(m.base + '/dock.html');
      await t.wait(`document.getElementById('title').textContent === ${JSON.stringify(patch.title || track.title)}`);
      return t;
    },
    check: (label, ok, got) => check(`${name}: ${label}`, ok, got),
    // `test` of what `read` gives has `within` ms to come true
    async is(label, read, test, within = 4000) { let v; const ok = await until(async () => test(v = await read()), within); s.check(label, ok, v); },
    ev: (e) => t.ev(e),
    txt: (i) => t.ev(`document.getElementById('${i}').textContent`),
    click: (sel) => t.ev(`document.querySelector(${JSON.stringify(sel)}).click(); 1`),
    // the mock changes and the dock has seen it
    async set(patch) { await m.set(patch); await t.sync(); },
    size: (w, h) => t.call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w === 80 ? 1.5 : 1, mobile: false }),
    async shot(file) { writeFileSync(OUT + file + '.png', Buffer.from((await t.call('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); },
  };
  await rows(s);
  s.check('no script errors', !t.errors.length, t.errors.slice(0, 2));
  await t?.close();
  await m.close();
}

add('widths', async (s) => {
  // the fullest dock: long names, a next track, reasons under the buttons
  const why = ['quiet', 'Тихая сцена: сцена «Начало» в списке тихих'];
  await s.open({ title: LONG, cover: '#935,#eee', next: next('After this one') }, { ...base, why }, { ...waits, why });
  for (const [w, h] of [[80, 640], [120, 560], [180, 620], [220, 520], [300, 600], [400, 430]]) {
    await s.size(w, h); await sleep(400);
    const over = await s.ev(`JSON.stringify([document.documentElement.scrollWidth - document.documentElement.clientWidth, [...document.querySelectorAll('button')].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map((b) => b.textContent)])`);
    s.check(`nothing cut at ${w} px`, over === '[0,[]]', over);
    const room = await s.ev(`Math.min(...[...document.querySelectorAll('.now .txt')].map((e) => e.offsetWidth))`);
    s.check(`the text keeps room at ${w} px (${room})`, room >= Math.min(70, w - 20), room);
    if (w >= 120) {
      const rows = await s.ev(`new Set([...document.querySelectorAll('.sp button')].map((b) => b.offsetTop)).size`);
      s.check(`Spotify buttons at ${w} px: one row`, rows === 1, rows);
    }
    await s.shot('dock-' + w);
  }
  const editor = await s.ev(`document.getElementById('editor').offsetHeight`);
  s.check('the editor button stays one line', editor <= 30, editor);
});

add('first look', async (s) => {
  await s.open({ title: LONG, playing: false, source: 'windows' }, { pinned: true, obs: true });
  await s.is('pinned, paused and no like are visible', () => s.ev(`JSON.stringify([document.getElementById('pin').checked, document.getElementById('toggle').getAttribute('aria-label'), document.getElementById('like').disabled])`), (v) => v === '[true,"Играть",true]');
  s.check('nothing to say about a Spotify that is found', await s.ev(`document.getElementById('l-spotify').hidden`));
  await s.is('the toast in OBS is heard', () => s.txt('l-toast'), (v) => v.startsWith('Тост:'));
  await s.m.set({ refuse: true }); await s.click('[data-sp=next]');
  await s.is('a refused command says so', () => s.ev(`document.getElementById('said').hidden ? '' : document.getElementById('said').textContent`), (v) => v.startsWith('Spotify не выполнил'));
});

add('lost and slow', async (s) => {
  await s.open({ liked: true }, shown, waits);
  const dis = () => s.ev(`JSON.stringify([...document.querySelectorAll('[data-sp],#toast,#card,#pin')].map((b) => b.disabled))`).then(JSON.parse);
  const lost = () => s.ev(`document.body.classList.contains('lost')`);
  const pinned = () => s.ev(`document.getElementById('pin').checked`);
  const usable = async () => (await dis()).every((d) => !d);
  await s.is('connected: pinned, liked, buttons usable', async () => [await pinned(), await s.ev(`document.getElementById('like').getAttribute('aria-pressed')`), await usable()], (v) => v[0] === true && v[1] === 'true' && v[2]);
  await s.m.set({ nowFail: true });
  await s.is('a server that has just gone: the script will start it', () => s.txt('l-server'), (v) => /сам запустит/.test(v), 2500);
  await s.is('one failed poll: the server lamp says so at once', () => s.ev(`document.getElementById('l-server').className`), (v) => v === 'lamp err', 2500);
  s.check('and the data is not yet written off', await lost() === false);
  await s.is('two in a row: marked as old, "no connection"', async () => [await lost(), await s.txt('artist')], (v) => v[0] && /Нет связи/.test(v[1]));
  s.check('the pin and the air buttons do not claim a state and the like does not claim to be liked', await s.ev(`document.getElementById('pin').indeterminate && !document.getElementById('toast').hasAttribute('aria-pressed') && !document.getElementById('like').hasAttribute('aria-pressed')`) === true);
  s.check('every command button is put away', (await dis()).every(Boolean), await dis());
  await s.ev(`lostAt -= 60000; 1`);
  await s.is('gone for a minute: asks about the script', () => s.txt('l-server'), (v) => /скрипт TunaToast добавлен/.test(v));
  await s.m.set({ nowFail: false });
  await s.is('back without a reload: current data, buttons usable', async () => [await lost(), await s.txt('title'), await pinned(), await usable()], (v) => !v[0] && v[1] === 'Song A' && v[2] && v[3]);
  s.check('the like button is back with its tip', await s.ev(`document.getElementById('like').title`) === 'Убрать из любимых');

  // slow answers do not overlap and an old one does not lie over a new one
  await s.m.set({ nowLag: 1800 }); await s.ev(`window.__polls = 0`); await sleep(7000);
  const n = await s.ev(`window.__polls`);
  s.check('an answer in 1.8 s: never two polls at once (about every 3 s)', n <= 3, n);
  await s.m.set({ nowLag: 0, title: 'Song B' });
  await s.is('the new answer shows', () => s.txt('title'), (v) => v === 'Song B');
  // a reply that is late: the poll that began before the track changed must not put the old one back
  await s.m.set({ nowLag: 1500 }); await sleep(100); await s.m.set({ title: 'Song C' }); await sleep(3500); await s.set({ nowLag: 0 });
  s.check('after slow polls the last track is the shown one', await s.txt('title') === 'Song C', await s.txt('title'));
});

add('what is on air', async (s) => {
  await s.open({}, shown, waits);
  const why = () => s.ev(`document.getElementById('status').innerText`);
  const says = (label, re, within) => s.is(label, why, (v) => re.test(v), within);
  const btn = (i) => s.ev(`document.getElementById('${i}').querySelector('.long').textContent + ' ' + document.getElementById('${i}').getAttribute('aria-pressed')`);
  await says('toast and QR are named separately', /Тост: показан, закреплён[\s\S]*Карточка: появляется по клавише/);
  await says('the scene is named when it is known', /Сцена «Игра», идёт эфир/);
  s.check('each button says what a press will do', await btn('toast') === 'Спрятать тост true' && await btn('card') === 'Показать QR false', [await btn('toast'), await btn('card')]);
  await s.ev(`window.__sent = []; const f0 = window.fetch; window.fetch = (u, o) => { if (o && o.method === 'POST') window.__sent.push(String(u) + ' ' + (o.body || '')); return f0(u, o); }; document.getElementById('toast').click(); document.getElementById('card').click(); document.getElementById('pin').click(); document.getElementById('editor').click(); 1`);
  await sleep(1800);
  s.check('the presses send hide, show, pin and ask for the editor window', await s.ev(`window.__sent.join('|')`) === '/api/cmd {"cmd":"toast.hide"}|/api/cmd {"cmd":"card.show"}|/api/cmd {"cmd":"toast.unpin"}|/api/open ', await s.ev(`window.__sent.join('|')`));
  s.check('an unpinned box stays unpinned while the toast has not answered yet', await s.ev(`document.getElementById('pin').checked`) === false);
  await s.is('and takes the server\'s word when it never does', () => s.ev(`document.getElementById('pin').checked`), (v) => v === true, 5000);
  const reason = async (state, re, label, card = waits) => { await s.report(state, card); await says(label, re); };
  const quiet = ['quiet', 'Тихая сцена: сцена «Начало» в списке тихих'];
  await reason({ ...base, why: quiet }, /Тост: тихая сцена[\s\S]*Карточка: тихая сцена/, 'a quiet scene: for the toast and, said apart, for the card', { ...waits, why: quiet });
  await reason({ ...base, why: ['hand', 'Спрятан вручную до следующего трека'] }, /Тост: спрятан вручную/, 'hidden by hand');
  await s.report(base, { ...waits, waiting: true, nolink: true, why: ['nolink', 'Нет ссылки'] });
  await s.is('a card without a link is not called shown', () => btn('card'), (v) => v === 'Показать QR false');
  await s.report(base, { ...waits, waiting: true, why: ['nolink', 'Ждёт ссылку от Spotify'] });
  await s.is('one that waits for Spotify can be hidden', () => btn('card'), (v) => v === 'Спрятать QR true');
  await reason({ ...base, why: ['wait', 'Режим «По клавише»: ждёт клавишу или пульт'] }, /ждёт клавишу или пульт/, 'waiting for a hotkey');
  await reason({ ...base, why: ['done', 'Показ закончился: появится на следующем треке или по напоминанию'] }, /показ закончился/, 'a finished show');
  await reason({ ...base, why: ['no-track', 'Трека нет: Spotify ничего не играет или не найден'] }, /трека нет/, 'no track');
  await reason({ ...base, sceneKnown: false, script: false, why: quiet }, /Скрипт OBS не отвечает: сцена и эфир неизвестны/, 'the OBS script gone quiet: the scene is unknown');
  await sleep(5500); await s.report({ ...base, why: ['hand', 'Спрятан вручную'] });
  await says('a card source that stopped reporting is not guessed at', /QR-карточки в OBS нет/);
  await s.set({ toastAgoMs: 9000 });
  await s.is('a toast that is silent: said so, with no old reason', why, (v) => /Тост в OBS не отвечает/.test(v) && !/спрятан вручную/.test(v));
  // two toast sources: the status line says there are two, not only the one that spoke last
  await s.m.set({ toastAgoMs: 100 });
  const two = { ...base, why: ['hand', 'Спрятан вручную до следующего трека'] };
  await s.report({ ...two, page: 'p1' }); await s.report({ ...two, page: 'p2' });
  await says('two toasts in OBS: the line says the reason is one of theirs', /тостов в OBS: 2/);
  await sleep(6200); await s.report({ ...two, page: 'p2' });
  await s.is('one left: no warning', why, (v) => !/тостов в OBS: 2/.test(v));
  // the journal does not come: the reason is unknown, the rest goes on
  await s.ev(`window.fetch = ((f) => (u, o) => String(u).includes('/api/log') ? Promise.reject(new TypeError('x')) : f(u, o))(window.fetch); 1`);
  await says('no reasons to be had: said so', /Тост: причина неизвестна/);
});

add('music block', async (s) => {
  await s.open({ title: LONG, cover: '#935,#eee', next: next('After this one') });
  await s.size(300, 700);
  // what a box shows: hidden, a picture's address, or an empty place
  const art = (i) => s.ev(`(() => { const b = document.getElementById('${i}'); if (!b.offsetWidth) return 'hidden'; const m = b.querySelector('img'); return m ? m.getAttribute('src') : 'empty'; })()`);
  const up = (i) => s.ev(`(() => { const e = document.getElementById('${i}'); return e.offsetHeight > 0 && getComputedStyle(e).visibility === 'visible'; })()`);
  await s.is('the cover of the current track', () => art('art'), (v) => /^\/api\/art\?/.test(v));
  s.check('it is 44 px', await s.ev(`document.getElementById('art').offsetWidth`) === 44);
  s.check('the words of both tracks start at one place', await s.ev(`new Set([...document.querySelectorAll('.track .txt')].map((e) => e.getBoundingClientRect().left)).size`) === 1);
  await s.is('«Далее»: title, artist and a 28 px cover', async () => [await up('next'), await s.txt('nextTitle'), await s.txt('nextArtist'), await art('nextArt'), await s.ev(`document.getElementById('nextArt').offsetWidth`)],
    (v) => v[0] && v[1] === 'After this one' && /Next Band/.test(v[2]) && v[3] === pic('#3a7') && v[4] === 28);
  // no new request while nothing changes
  await s.ev(`window.__img = document.querySelector('#art img'); window.__next = document.querySelector('#nextArt img'); 1`); await s.t.sync();
  s.check('polls do not fetch the pictures again', await s.ev(`window.__img === document.querySelector('#art img') && window.__next === document.querySelector('#nextArt img')`));
  await s.set({ next: next('Queue changed', pic('#c33')) });
  await s.is('the queue changed while the song stayed', async () => [await s.txt('nextTitle'), await art('nextArt')], (v) => v[0] === 'Queue changed' && v[1] === pic('#c33'));
  await s.set({ next: next('No picture', '') });
  await s.is('a next track without a picture takes no place for one', async () => [await art('nextArt'), await up('next')], (v) => v[0] === 'hidden' && v[1]);
  // a picture that never comes must not leave the one of another track
  await s.set({ next: next('Slow picture', s.m.base + '/hang.png') });
  await s.is('while the new picture is coming the old one is not shown', () => art('nextArt'), (v) => v === 'empty');
  await s.set({ next: next('Broken picture', 'data:image/png;base64,AAAA') });
  await s.is('a broken picture leaves no empty square', () => art('nextArt'), (v) => v === 'hidden');
  for (const [why, patch] of [['the queue has ended', { source: 'spicetify' }], ['Windows instead of Spicetify', { source: 'windows' }], ['an ad', { hasTrack: false, ad: { title: 'Ad' } }]]) {
    await s.set({ hasTrack: true, source: 'spicetify', ad: null, next: next('Back') });
    const top = () => s.ev(`document.getElementById('toast').getBoundingClientRect().top`);
    await s.is('«Далее» is back', () => up('next'), (v) => v === true);
    const was = await top();
    await s.set({ next: null, ...patch });
    await s.is(`«Далее» is gone: ${why}`, () => up('next'), (v) => v === false);
    s.check(`and ${patch.source === 'windows' ? 'leaves no empty space' : 'no button moves'}: ${why}`, patch.source === 'windows' ? await top() < was : await top() === was, [was, await top()]);
  }
  await s.is('during an ad there is no cover either', () => art('art'), (v) => v === 'hidden');
  await s.set({ hasTrack: true, source: 'windows', next: null, ad: null });
  await s.is('without the extension the current track and cover still work', async () => [await s.txt('title'), await art('art')], (v) => v[0] === LONG && /^\/api\/art/.test(v[1]));
  await s.set({ cover: '' });
  await s.is('no cover: the text takes the room', () => art('art'), (v) => v === 'hidden');
  await s.set({ cover: '#259,#fff', source: 'spicetify', next: next('After this one') });
  await s.is('and a cover that comes later is shown', () => art('art'), (v) => /^\/api\/art/.test(v));
  await s.m.set({ nowFail: true });
  await s.is('lost connection: the queue is put away', () => up('next'), (v) => v === false, 6000);
  await s.m.set({ nowFail: false });
  await s.is('and is back', () => up('next'), (v) => v === true);
});

// a press shows on the button at once; the line speaks only of what did not work
add('what a button says', async (s) => {
  await s.open({ controlLag: 700, positionMs: 60000, durationMs: 180000 }, shown);
  const LATE = /^Spotify не отвечает, команда может выполниться позже$/;
  const said = () => s.txt('said'), says = (label, re, within) => s.is(label, said, (v) => re.test(v), within);
  const press = (k) => s.ev(`document.querySelector('[data-sp=${k}]').click(); 1`);
  const word = () => s.ev(`document.getElementById('toggle').getAttribute('aria-label')`), heart = () => s.ev(`document.getElementById('like').getAttribute('aria-pressed')`);
  const sent = (k) => s.ev(`document.querySelector('[data-sp=${k}]').classList.contains('sent')`);
  // everything the line has said since it was asked last
  await s.ev(`window.__said = []; new MutationObserver(() => { const v = document.getElementById('said').textContent; if (v) __said.push(v); }).observe(document.getElementById('said'), { childList: true }); 1`);
  const quiet = async (label) => { const v = await s.ev(`JSON.stringify(__said.splice(0))`); s.check(label + ': nothing is said', v === '[]', v); };
  const forget = () => s.ev(`__said.length = 0; 1`);

  await press('toggle');
  s.check('pause: the button and the words turn before the answer', await word() === 'Играть' && /^Пауза/.test(await s.txt('artist')), [await word(), await s.txt('artist')]);
  await s.m.set({ controlLag: 0, playing: false }); await sleep(4500);
  s.check('and stay so', await word() === 'Играть', await word()); await quiet('pause');
  await press('like');
  s.check('like: the heart fills at once', await heart() === 'true');
  await s.m.set({ liked: true }); await sleep(4500);
  s.check('and stays so', await heart() === 'true'); await quiet('like');
  await press('next');
  s.check('next: lit while the track is the old one', await sent('next') === true);
  await s.m.set({ title: 'The next one' });
  await s.is('and goes out with the new one', () => sent('next'), (v) => v === false); await quiet('next');
  await press('prev'); await s.m.set({ positionMs: 0 });
  await s.is('prev: a track begun anew is enough', () => sent('prev'), (v) => v === false, 3000); await quiet('prev');
  await press('toggle'); await sleep(100); await press('toggle'); await sleep(4500);
  s.check('two quick toggles: back where it was', await word() === 'Играть', await word()); await quiet('two quick toggles');

  await press('toggle');
  await says('nothing came of it', LATE, 6000);
  s.check('and the button goes back', await word() === 'Играть', await word());
  await press('next');
  s.check('a new press wipes the line', await said() === '', await said());
  await says('no new track', LATE, 6000);
  s.check('and the button goes out', await sent('next') === false);
  await forget(); await s.m.set({ control: { ok: true, how: 'windows', confirmed: true } }); await press('next');
  await s.is('Windows has confirmed it: the button goes out', () => sent('next'), (v) => v === false, 6000); await quiet('Windows has confirmed it');
  await s.m.set({ control: { ok: false, unknown: true }, controlCode: 202 }); await press('toggle');
  await says('unknown outcome', LATE, 6000);
  await s.m.set({ control: null, controlCode: 0, controlDrop: true }); await press('like');
  await says('a connection cut after sending', LATE, 6000);
  await s.m.set({ controlDrop: false, refuse: true }); await press('toggle');
  await says('a refusal', /^Spotify не выполнил/);
  s.check('and the button goes back at once', await word() === 'Играть', await word());
  await s.m.set({ refuse: false });
  await s.report(shown); await s.t.sync(); await forget(); await s.click('#toast'); await s.report(base); await sleep(3000);
  await quiet('the toast is put away');
  await s.click('#card');
  await says('no card source listens', /^QR-карточка в OBS не отвечает/);
  const tall = () => s.ev('document.documentElement.scrollHeight');
  await s.size(300, 200); await s.set({ toastAgoMs: 60000 }); await s.ev(`said(''); 1`); const was = await tall();
  await s.click('#toast');
  await says('no toast listens', /^Тост в OBS не отвечает/);
  s.check('a word takes no room: nothing moves', await tall() === was, [was, await tall()]);
  await s.shot('dock-said');
});

add('the strip and the press', async (s) => {
  const state = (o) => ({ ...base, view: 'full', why: ['shown', 'Показан'], ...o });
  await s.open({}, state({ until: [Date.now() + 9000, 10000] }), waits);
  const at = () => s.ev(`(() => { const e = document.querySelector('#toast .left'); return +(e.getBoundingClientRect().width / e.offsetWidth).toFixed(2); })()`);
  const on = (i) => s.ev(`document.getElementById('${i}').getAttribute('aria-pressed')`);
  await s.is('the strip stands at what is left', at, (v) => v > 0.6 && v < 0.9);
  await sleep(400); // it has run in
  const was = await at(); await sleep(1200); const now = await at();
  s.check('and goes down with the time', now < was - 0.08 && now > was - 0.25, [was, now]);
  await s.report(state({ until: null }), waits);
  await s.is('one that stays has none', at, (v) => v === 0);
  s.check('and is lit', await on('toast') === 'true');
  s.check('a press turns the button at once', await s.ev(`document.getElementById('toast').click(); document.getElementById('toast').getAttribute('aria-pressed')`) === 'false');
  await s.report(base, waits); await sleep(3000);
  s.check('the toast says the same: it stays so', await on('toast') === 'false');
  await s.report({ ...base, why: ['no-track', 'Трека нет: Spotify ничего не играет'] }, waits); await s.t.sync();
  await s.click('#toast');
  s.check('shown before the answer', await on('toast') === 'true');
  await s.is('no toast came: the button goes back', () => on('toast'), (v) => v === 'false', 5000);
  s.check('and says why', /Тост не появился: трека нет/.test(await s.txt('said')), await s.txt('said'));
  await s.report(state({ until: [Date.now() + 1500, 6000] }), waits);
  await s.is('two quick presses: the last one counts', async () => { await s.ev(`document.getElementById('card').click(); document.getElementById('card').click(); 1`); return on('card'); }, (v) => v === 'false');
});

// a late answer of an earlier press says nothing over a newer one, and leaves its button alone
for (const [what, early] of [['refusal', { refuse: true }], ['202', { controlCode: 202, control: { ok: false, unknown: true } }], ['cut connection', { controlDrop: true }]]) {
  add('late ' + what, async (s) => {
    await s.open({ controlLag: 900, ...early });
    await s.click('[data-sp=next]'); await sleep(200);
    await s.m.set({ controlLag: 0, refuse: false, controlCode: 0, control: null, controlDrop: false, playing: false });
    await s.click('[data-sp=toggle]'); await sleep(5000);
    s.check('the newer press keeps the line quiet', await s.txt('said') === '', await s.txt('said'));
    s.check('and its button', await s.ev(`document.getElementById('toggle').getAttribute('aria-label')`) === 'Играть');
  });
}

await run(br);
