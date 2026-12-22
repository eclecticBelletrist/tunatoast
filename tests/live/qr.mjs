// one capacity rule for the page and the editor, the QR's real size and density in the editor
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { OUT, ROOT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799';
const port = 9353;
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
// ---- the encoder alone
const ctx = { TextEncoder, Array, Math, Object, String, Number, JSON }; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync(ROOT + '/qr.js', 'utf8'), ctx);
const info = (t) => ctx.toastQRInfo(t), pre = 'https://t.me/';
const ascii = (n) => pre + 'a'.repeat(n - pre.length);
check('666 ASCII bytes fit (version 20)', info(ascii(666)).version === 20 && ctx.toastQR(ascii(666)) !== null, info(ascii(666)));
check('667 ASCII bytes do not fit, in both the rule and the encoder', info(ascii(667)).tooLong === true && ctx.toastQR(ascii(667)) === null, info(ascii(667)));
check('the limit is 666 bytes', info('x').max === 666, info('x').max);
const cyr = 'Я'.repeat(334);
check('Cyrillic counts in bytes: 334 letters are 668 bytes, too long, though far under 666 characters', info(cyr).tooLong === true && info(cyr).bytes === 668 && cyr.length < 666, info(cyr));
check('333 Cyrillic letters (666 bytes) fit', info('Я'.repeat(333)).version === 20, info('Я'.repeat(333)));
check('spaces alone are nothing, for the rule and the encoder', info('   \n ').empty === true && ctx.toastQR('   ') === null, info('   '));
check('a link with spaces round it is the link', JSON.stringify(ctx.toastQR('  https://t.me/x \n')) === JSON.stringify(ctx.toastQR('https://t.me/x')));
check('the rule and the encoder agree on lengths round the edge', [660, 665, 666, 667, 668, 700].every((n) => !!info(ascii(n)).tooLong === (ctx.toastQR(ascii(n)) === null)));
check('the capsule with text draws 0.6 of the size, 96 gives 58', ctx.toastQRSide({ cardStyle: 'capsule', cardQR: 96, cardTitleOn: true, cardTitle: 'x', cardTextOn: false, cardText: '' }) === 58);
check('the capsule without any text keeps the size', ctx.toastQRSide({ cardStyle: 'capsule', cardQR: 96, cardTitleOn: false, cardTitle: 'x', cardTextOn: true, cardText: '' }) === 96);
check('another style keeps the size', ctx.toastQRSide({ cardStyle: 'toast', cardQR: 160, cardTitleOn: true, cardTitle: 'x' }) === 160);

// ---- in the editor
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1600,1000', `--user-data-dir=${OUT}qrprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Runtime.enable'); await call('Page.navigate', { url: BASE + '/settings.html' }); await sleep(1800);
  const notes = () => ev(`JSON.stringify([...document.querySelectorAll('p.note')].filter((n) => !n.hidden).map((n) => n.textContent))`).then(JSON.parse);
  const has = async (re) => (await notes()).some((n) => re.test(n));
  const setS = (o) => ev(`set(${JSON.stringify(o)}); 0`);
  await setS({ cardSource: 'custom', cardLink: ascii(667) });
  check('a link over the limit: the note says bytes and the limit', await has(/667 байт.*666/), await notes());
  await setS({ cardLink: 'Я'.repeat(334) });
  check('Cyrillic over the limit: the note says 668 bytes', await has(/668 байт/), await notes());
  await setS({ cardLink: '    ' });
  check('spaces alone: asks for the link and no size note', (await has(/Впишите ссылку/)) && !(await has(/px на модуль/)), await notes());
  await setS({ cardLink: ascii(40) });
  check('a fitting link: no warning', !(await has(/не поместится/)) && !(await has(/Впишите ссылку/)), await notes());

  await setS({ cardLink: ascii(60), cardStyle: 'capsule', cardQR: 96, cardTitleOn: true, cardTitle: 'Заходи', cardTextOn: true, cardText: 'x' });
  const n1 = await notes();
  check('the real side is shown: 58 px for the capsule with text at 96', n1.some((n) => /58 px/.test(n) && /px на модуль/.test(n)), n1);
  check('a dense QR in a small frame is called small and nothing is changed by itself', n1.some((n) => /Мелковато/.test(n)) && (await ev(`S.cardQR`)) === 96, n1);
  await setS({ cardQR: 320, cardStyle: 'toast' });
  const n2 = await notes();
  check('a big size: shown, no warning', n2.some((n) => /320 px/.test(n)) && !n2.some((n) => /Мелковато/.test(n)), n2);
  check('the density is per module with the quiet zone', n2.some((n) => /\(\d+ модулей и поле\)/.test(n)), n2);

  // Spotify sources: an example in the preview, nothing live
  await setS({ cardSource: 'track' });
  await sleep(3600);
  check('a Spotify source with no link now says the card hides on air, an example in the preview', await has(/Spotify не отдал ссылку на трек.*спрячется.*пример/), await notes());
  check('and the size note speaks of the example', await has(/по примеру ссылки/), await notes());
  await mock({ source: 'spicetify', links: { track: 'https://open.spotify.com/track/abc' } });
  await sleep(3600);
  check('when the link is there the note goes', !(await has(/Spotify не отдал ссылку/)), await notes());
  check('no script errors', errors.length === 0, errors.slice(0, 2));
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
