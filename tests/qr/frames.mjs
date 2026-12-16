// frames of the QR card as OBS would put it on air: the page laid out at 1920 x 1080, a grey scene behind. Writes PNGs and cases.json into the folder given.
// node tests/qr/frames.mjs OUTDIR   (needs srv.mjs on 8799, see tests/qr/run.sh)
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const dir = process.argv[2]; mkdirSync(dir, { recursive: true });
const BASE = 'http://127.0.0.1:8799', port = 9354;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const setS = (o) => fetch(BASE + '/api/settings', { method: 'POST', body: JSON.stringify(o) });
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1920,1080', '--force-device-scale-factor=1', `--user-data-dir=${dir}/prof`, 'about:blank'], { stdio: 'ignore' });
const pre = 'https://t.me/';
const links = {
  short: 'https://t.me/tuna',
  mid: 'https://www.twitch.tv/some_streamer_name?utm_source=obs&utm_medium=qr',
  long: 'https://example.com/' + 'a-long-path-segment/'.repeat(8) + 'end?ref=stream-overlay&campaign=winter',
  cyrillic: 'https://пример.рф/страница/заходи-на-стрим?из=оби',
  cyrlong: ('https://example.com/поиск?запрос=' + 'добро пожаловать на стрим '.repeat(6)).trim(), // the page trims a link: so does the case
};
const cases = [];
for (const [lname, link] of Object.entries(links))
  for (const style of ['square', 'dots'])
    for (const [cname, ink, paper] of [['black-white', '#111111', '#ffffff'], ['navy-cream', '#14213d', '#fdf6e3'], ['dark-grey-grey', '#222222', '#bbbbbb']])
      for (const [size, cardStyle] of [[96, 'capsule'], [160, 'toast'], [220, 'toast']])
        cases.push({ id: `${lname}-${style}-${cname}-${size}${cardStyle === 'capsule' ? 'c' : ''}`, link, style, ink, paper, size, cardStyle });
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  await call('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await call('Emulation.setDefaultBackgroundColorOverride', { color: { r: 70, g: 74, b: 85, a: 1 } }); // a scene behind the page
  await setS({ cardSource: 'custom', cardEvery: 0 });
  await call('Page.navigate', { url: BASE + '/toast.html?only=card' }); await sleep(2000);
  for (const c of cases) {
    // the page takes new settings through the editor's message, so every case is one call
    await ev(`window.postMessage ? 0 : 0; applySettings({ cardSource: 'custom', cardLink: ${JSON.stringify(c.link)}, cardQRStyle: ${JSON.stringify(c.style)}, cardInk: ${JSON.stringify(c.ink)}, cardPaper: ${JSON.stringify(c.paper)}, cardQR: ${c.size}, cardStyle: ${JSON.stringify(c.cardStyle)}, cardPos: 'tr', cardTitle: 'Заходи', cardText: 'на стрим', cardEvery: 0, enterMs: 1, exitMs: 1, calm: true, animation: 'fade' }); renderCard(); cardShow('frame'); 0`);
    await sleep(700);
    const box = await ev(`(() => { const r = document.querySelector('#card .qr').getBoundingClientRect(); return JSON.stringify([r.width, r.height, getComputedStyle(document.querySelector('#card')).opacity]); })()`);
    const shot = await call('Page.captureScreenshot', { format: 'png' });
    writeFileSync(`${dir}/${c.id}.png`, Buffer.from(shot.result.data, 'base64'));
    c.qrbox = JSON.parse(box);
    c.modules = await ev(`toastQRInfo(${JSON.stringify(c.link)}).modules`);
    c.bytes = new TextEncoder().encode(c.link).length;
  }
  writeFileSync(`${dir}/cases.json`, JSON.stringify(cases, null, 1));
  console.log('frames:', cases.length);
} catch (e) { console.log('FAIL', e); }
ch.kill(); process.exit(0);
