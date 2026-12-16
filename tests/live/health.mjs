// the lamps in the editor's header keep their nodes (and the focus) between polls; a slow or failed answer does not pile up requests;
// the check for a new version asks once, waits an hour after a failure, reads only a proper tag, and does not ask at all with no repository.
import { OUT } from '../out.mjs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8799', port = 9356;
const ch = spawn('chromium', ['--headless=new', `--remote-debugging-port=${port}`, '--window-size=1600,1000', `--user-data-dir=${OUT}healthprof`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
const mock = (o) => fetch(BASE + '/mock?' + encodeURIComponent(JSON.stringify(o)));
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/json`); break; } catch { await sleep(200); } }
  const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r);
  let id = 0; const pending = new Map(); const errors = []; let repo = ''; let gh = [], ghMode = 'ok', ghBody = '{"tag_name":"v9.9.9"}';
  const hooks = {};
  ws.onmessage = async (m) => {
    const d = JSON.parse(m.data);
    if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); }
    else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description);
    else if (d.method === 'Fetch.requestPaused') {
      const u = d.params.request.url, rid = d.params.requestId;
      if (u.startsWith('https://api.github.com/')) {
        gh.push(u);
        if (ghMode === 'fail') return call('Fetch.fulfillRequest', { requestId: rid, responseCode: 500, body: btoa('x') });
        if (ghMode === 'hang') return; // never answers
        return call('Fetch.fulfillRequest', { requestId: rid, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: '*' }], body: btoa(ghBody) });
      }
      if (u.endsWith('/settings.html') && repo) { // the page with a repository set, which is not yet so in the file
        const b = await call('Fetch.getResponseBody', { requestId: rid });
        const html = Buffer.from(b.result.body, b.result.base64Encoded ? 'base64' : 'utf8').toString('utf8').replace("const UPDATE_REPO = '';", `const UPDATE_REPO = '${repo}';`);
        return call('Fetch.fulfillRequest', { requestId: rid, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/html; charset=utf-8' }], body: Buffer.from(html).toString('base64') });
      }
      return call('Fetch.continueRequest', { requestId: rid });
    }
  };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
  const open = async () => { await call('Page.navigate', { url: BASE + '/settings.html' }); for (let i = 0; i < 40; i++) { await sleep(250); if ((await ev(`document.querySelector('#health')?.children.length > 0`)) === true) break; } };
  await call('Runtime.enable'); await call('Page.enable');
  await call('Fetch.enable', { patterns: [{ urlPattern: 'https://api.github.com/*' }, { urlPattern: '*/settings.html', requestStage: 'Response' }] });

  // ---- no toast in OBS: the help lamp is a button, and it stays the same node while the state does
  await mock({ toastAgoMs: -1, player: true });
  await open();
  await ev(`window.__lamp = document.querySelector('#health button'); window.__lamp && window.__lamp.focus(); 1`);
  check('the help lamp is a button', (await ev(`!!window.__lamp`)) === true, await ev(`document.getElementById('health').outerHTML`));
  await sleep(7200); // two more polls
  check('after polls it is the same node', (await ev(`document.querySelector('#health button') === window.__lamp`)) === true);
  check('and still in focus', (await ev(`document.activeElement === window.__lamp`)) === true);
  await mock({ toastAgoMs: 100 });
  await sleep(3500);
  check('the toast comes back: the lamp is text, "Тост в OBS", not a button', (await ev(`document.querySelector('#health button')`)) === null && /Тост в OBS/.test(await ev(`document.getElementById('health').textContent`)), await ev(`document.getElementById('health').textContent`));
  await mock({ toastAgoMs: -1 }); await sleep(3500);
  check('and goes back to the help button', (await ev(`!!document.querySelector('#health button')`)) === true);

  // ---- a slow server: one request at a time, no lie when it goes
  await ev(`window.__n = 0; const f = window.fetch; window.fetch = (u, o) => { if (String(u).includes('/api/now')) window.__n++; return f(u, o); }; 1`);
  await mock({ nowLag: 8000 });
  await sleep(11000);
  check('a server that answers in 8 s: not a request every 3 s (one at a time, and cut at 5 s)', (await ev(`window.__n`)) <= 4, await ev(`window.__n`));
  check('and the header says the server does not answer', /Сервер не отвечает/.test(await ev(`document.getElementById('health').textContent`)) && !/Тост в OBS|Spotify/.test(await ev(`document.getElementById('health').textContent`)), await ev(`document.getElementById('health').textContent`));
  await mock({ nowLag: 0, nowFail: true }); await sleep(3600);
  check('a 500 is the same: not trusted', /Сервер не отвечает/.test(await ev(`document.getElementById('health').textContent`)), await ev(`document.getElementById('health').textContent`));
  await mock({ nowFail: false, player: true, toastAgoMs: 100 }); await sleep(3600);
  check('and the lamps come back', /Тост в OBS/.test(await ev(`document.getElementById('health').textContent`)) && !/Сервер не отвечает/.test(await ev(`document.getElementById('health').textContent`)), await ev(`document.getElementById('health').textContent`));

  // ---- no repository: no request, nothing in the storage about it
  gh = []; await mock({ version: '1.0.0' }); await open(); await sleep(7000);
  check('UPDATE_REPO empty: no request to GitHub, however many polls', gh.length === 0, gh);

  // with a repository
  repo = 'owner/tunatoast';
  await ev(`localStorage.clear(); 1`); gh = []; ghMode = 'fail'; await open(); await sleep(10000);
  check('a failing answer: asked once, not at every poll', gh.length === 1, gh.length);
  check('and the banner is not shown', (await ev(`document.getElementById('update').hidden`)) === true);
  check('the next try waits (an hour)', (+(await ev(`localStorage.getItem('tunatoast:updateWait')`)) || 0) === 3600000, await ev(`localStorage.getItem('tunatoast:updateWait')`));
  await ev(`localStorage.clear(); 1`); gh = []; ghMode = 'ok'; ghBody = '{"tag_name":"<img src=x onerror=alert(1)>"}'; await open(); await sleep(4500);
  check('a tag that is not a version is not taken', gh.length === 1 && (await ev(`document.getElementById('update').hidden`)) === true && !/img/.test(await ev(`document.getElementById('update').textContent`)), [gh.length, await ev(`document.getElementById('update').textContent`)]);
  await ev(`localStorage.clear(); 1`); gh = []; ghBody = '{"tag_name":"v9.9.9"}'; await open(); await sleep(4500);
  check('a good tag newer than ours shows the banner', gh.length === 1 && (await ev(`document.getElementById('update').hidden`)) === false && /9\.9\.9/.test(await ev(`document.getElementById('update').textContent`)), [gh.length, await ev(`document.getElementById('update').textContent`)]);
  await ev(`localStorage.clear(); 1`); gh = []; ghMode = 'hang'; await open(); await sleep(10500);
  check('an answer that never comes: still one request (the next waits for it to end)', gh.length === 1, gh.length);
  check('no script errors', errors.length === 0, errors.slice(0, 2));
} catch (err) { console.log('FAIL exception', err); fails++; }
ch.kill();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
