// the lamps in the editor's header keep their nodes (and the focus) between polls; a slow or failed answer does not pile up requests;
// the check for a new version asks once, waits an hour after a failure, reads only a proper tag, and does not ask at all with no repository.
import { mock, browser, suite, sleep, until } from '../lib.mjs';

const br = await browser('--window-size=1600,1000');
const { check, add, run } = suite();

// the editor on its own server; GitHub is played by the test: `gh.mode` and `gh.body` are its answer, `repo` is set in the page on the way
async function editor(patch, { repo = '', mode = 'ok', body = '' } = {}) {
  const m = await mock();
  await m.set(patch);
  const t = await br.tab(), gh = [];
  t.on(async (d) => {
    if (d.method !== 'Fetch.requestPaused') return;
    const u = d.params.request.url, requestId = d.params.requestId;
    if (u.startsWith('https://api.github.com/')) {
      gh.push(u);
      if (mode === 'fail') return t.call('Fetch.fulfillRequest', { requestId, responseCode: 500, body: btoa('x') });
      if (mode === 'hang') return; // never answers
      return t.call('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: '*' }], body: btoa(body) });
    }
    if (u.endsWith('/settings-main.js') && repo) { // the script with a repository set, which is not yet so in the file
      const b = await t.call('Fetch.getResponseBody', { requestId });
      const js = Buffer.from(b.result.body, b.result.base64Encoded ? 'base64' : 'utf8').toString('utf8').replace("const UPDATE_REPO = '';", `const UPDATE_REPO = '${repo}';`);
      return t.call('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'text/javascript; charset=utf-8' }], body: Buffer.from(js).toString('base64') });
    }
    return t.call('Fetch.continueRequest', { requestId });
  });
  await t.call('Fetch.enable', { patterns: [{ urlPattern: 'https://api.github.com/*' }, { urlPattern: '*/settings-main.js', requestStage: 'Response' }] });
  await t.go(m.base + '/settings.html');
  await t.wait(`document.querySelector('#health')?.children.length > 0 && !document.documentElement.classList.contains('opening')`); // hidden until it is put together: nothing takes the focus before
  return { m, t, gh, async close() { check('no script errors', !t.errors.length, t.errors.slice(0, 2)); await t.close(); await m.close(); } };
}

// ---- no toast in OBS: the help lamp is a button, and it stays the same node while the state does
add('lamps', async () => {
  const e = await editor({ toastAgoMs: -1, player: true }), { m, t } = e;
  await t.ev(`window.__lamp = document.querySelector('#health button'); window.__lamp && window.__lamp.focus(); 1`);
  check('the help lamp is a button', await t.ev(`!!window.__lamp`) === true, await t.ev(`document.getElementById('health').outerHTML`));
  await t.sync();
  check('after polls it is the same node', await t.ev(`document.querySelector('#health button') === window.__lamp`) === true);
  check('and still in focus', await t.ev(`document.activeElement === window.__lamp`) === true);
  await m.set({ toastAgoMs: 100 });
  check('the toast comes back: the lamp is text, "Тост в OBS", not a button', await t.wait(`!document.querySelector('#health button') && /Тост в OBS/.test(document.getElementById('health').textContent)`, 5000), await t.ev(`document.getElementById('health').textContent`));
  await m.set({ toastAgoMs: -1 });
  check('and goes back to the help button', await t.wait(`!!document.querySelector('#health button')`, 5000));
  await e.close();
});

// ---- a slow server: one request at a time, no lie when it goes
add('slow server', async () => {
  const e = await editor({ toastAgoMs: 100, player: true }), { m, t } = e;
  const health = () => t.ev(`document.getElementById('health').textContent`);
  const says = async (label, test, ms) => { let v; check(label, await until(async () => test(v = await health()), ms), v); };
  await m.set({ nowLag: 8000 }); await t.ev(`window.__polls = 0`);
  await sleep(11000);
  const n = await t.ev(`window.__polls`);
  check('a server that answers in 8 s: not a request every 3 s (one at a time, and cut at 5 s)', n <= 4, n);
  await says('and the header says the server does not answer', (v) => /Сервер не отвечает/.test(v) && !/Тост в OBS|Spotify/.test(v), 1000);
  await m.set({ nowLag: 0, nowFail: true }); await t.sync();
  await says('a 500 is the same: not trusted', (v) => /Сервер не отвечает/.test(v), 2000);
  await m.set({ nowFail: false });
  await says('and the lamps come back', (v) => /Тост в OBS/.test(v) && !/Сервер не отвечает/.test(v), 6000);
  await e.close();
});

// ---- the check for a new version
const banner = (t) => t.ev(`document.getElementById('update').textContent`);
const hidden = (t) => t.ev(`document.getElementById('update').hidden`);
const asked = async (e) => { await until(() => e.gh.length > 0, 8000); await e.t.sync(); await e.t.sync(); };

add('no repository', async () => {
  const e = await editor({ version: '1.0.0' });
  await e.t.sync(); await e.t.sync();
  check('UPDATE_REPO empty: no request to GitHub, however many polls', e.gh.length === 0, e.gh);
  await e.close();
});
const repo = 'owner/tunatoast';
add('a failing answer', async () => {
  const e = await editor({ version: '1.0.0' }, { repo, mode: 'fail' });
  await asked(e);
  check('a failing answer: asked once, not at every poll', e.gh.length === 1, e.gh.length);
  check('and the banner is not shown', await hidden(e.t) === true);
  check('the next try waits (an hour)', +(await e.t.ev(`localStorage.getItem('tunatoast:updateWait')`)) === 3600000, await e.t.ev(`localStorage.getItem('tunatoast:updateWait')`));
  await e.close();
});
add('a tag that is not a version', async () => {
  const e = await editor({ version: '1.0.0' }, { repo, body: '{"tag_name":"<img src=x onerror=alert(1)>"}' });
  await asked(e);
  check('a tag that is not a version is not taken', e.gh.length === 1 && await hidden(e.t) === true && !/img/.test(await banner(e.t)), [e.gh.length, await banner(e.t)]);
  await e.close();
});
add('a newer version', async () => {
  const e = await editor({ version: '1.0.0' }, { repo, body: '{"tag_name":"v9.9.9"}' });
  await asked(e);
  check('a good tag newer than ours shows the banner', e.gh.length === 1 && await hidden(e.t) === false && /9\.9\.9/.test(await banner(e.t)), [e.gh.length, await banner(e.t)]);
  await e.close();
});
add('no answer', async () => {
  const e = await editor({ version: '1.0.0' }, { repo, mode: 'hang' });
  await until(() => e.gh.length > 0, 8000); await sleep(9000);
  check('an answer that never comes: still one request (the next waits for it to end)', e.gh.length === 1, e.gh.length);
  await e.close();
});

await run(br);
