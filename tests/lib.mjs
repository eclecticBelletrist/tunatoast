// one harness for the browser tests: a mock server and a chromium on free ports, pages with waits on their state
import { OUT, ROOT } from './out.mjs';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kids = new Set(), dirs = new Set();
process.on('exit', () => { for (const k of kids) k.kill('SIGKILL'); for (const d of dirs) try { rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch { /* chromium may still be writing */ } });
const dir = (name) => { const d = mkdtempSync(OUT + name + '-'); dirs.add(d); return d; };
const child = (cmd, args, o) => { const k = spawn(cmd, args, o); kids.add(k); k.on('exit', () => kids.delete(k)); return k; };
const kill = (k) => new Promise((r) => { if (k.exitCode !== null || k.signalCode) return r(); k.on('exit', r); k.kill(); });

// asks every 50 ms until fn() is truthy; false when the time is out
export async function until(fn, ms = 8000) {
  for (const end = Date.now() + ms; ;) {
    if (await fn()) return true;
    if (Date.now() > end) return false;
    await sleep(50);
  }
}

export async function mock() {
  const own = dir('mock'), env = { ...process.env, TMPDIR: own, TEMP: own, TMP: own }; // its own presets file; Windows does not read TMPDIR
  const k = child('node', [ROOT + '/tests/live/srv.mjs', '0', '600'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  const port = await new Promise((r, no) => { k.stdout.once('data', (d) => r(+d)); k.once('exit', (c) => no(new Error('mock exited ' + c))); });
  const base = 'http://127.0.0.1:' + port;
  const get = async (p) => (await fetch(base + p)).json();
  return {
    base, get,
    set: (o) => fetch(base + '/mock?' + encodeURIComponent(JSON.stringify(o))),
    settings: (o) => fetch(base + '/api/settings', { method: 'POST', body: JSON.stringify(o) }),
    close: () => kill(k),
  };
}

// the editor is ready when the settings and templates are in the form and the preview has them: an edit made earlier is overwritten by the load
export const editorReady = (ev) => until(async () => (await ev(`userRev !== null && !document.documentElement.classList.contains('opening') && document.getElementById('preview').contentDocument.head.lastElementChild.textContent.includes('.toast *, .card *')`)) === true, 15000);

// counts the page's polls, so that a test can wait until the page has seen what the mock was told
const COUNT = `window.__polls = 0; { const own = window.fetch; window.fetch = (u, o) => { if (String(u).startsWith('/api/now')) window.__polls++; return own(u, o); }; }`;

function socket(url) {
  const ws = new WebSocket(url), pending = new Map(), listeners = [];
  let id = 0;
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } else if (d.method) for (const f of listeners) f(d);
  };
  const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  return new Promise((r, no) => { ws.onopen = () => r({ call, on: (f) => listeners.push(f), close: () => ws.close() }); ws.onerror = no; });
}

// checks of a test file, and scenarios that run side by side. A part of the names on the command line runs only those.
export function suite() {
  let fails = 0, checks = 0;
  const all = [];
  const check = (label, ok, got) => { checks++; if (!ok) fails++; console.log(`${ok ? 'ok   ' : 'FAIL '}${label}${ok ? '' : '  got: ' + JSON.stringify(got)}`); };
  return {
    check,
    add: (name, fn) => all.push([name, fn]),
    async run(br, wide = 6) {
      const only = process.argv.slice(2), queue = all.filter(([name]) => !only.length || only.some((o) => name.includes(o))), started = Date.now();
      await Promise.all(Array.from({ length: wide }, async () => {
        while (queue.length) {
          const [name, fn] = queue.shift();
          try { await fn(name); } catch (e) { fails++; console.log(`FAIL ${name}: exception ${e.stack}`); }
        }
      }));
      await br.close();
      console.log(`${checks} checks, ${Math.round((Date.now() - started) / 1000)} s`);
      console.log(fails ? `${fails} FAILED` : 'all passed');
      process.exit(fails ? 1 : 0);
    },
  };
}

// a headless chromium of its own on a free port; kill() ends it, and so does the end of the test.
// It sees no internet: a font from outside would change what a test measures
export async function chromium(...flags) {
  const profile = dir('chrome');
  const k = child('chromium', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...flags, 'about:blank'], { stdio: 'ignore' });
  let at;
  if (!await until(() => { try { at = readFileSync(profile + '/DevToolsActivePort', 'utf8').split('\n'); return !!at[1]; } catch { return false; } }, 20000)) throw new Error('chromium did not start');
  k.port = +at[0]; k.path = at[1];
  return k;
}

export async function browser(...flags) {
  const k = await chromium(...flags), at = [k.port, k.path];
  const root = await socket(`ws://127.0.0.1:${at[0]}${at[1]}`);

  async function tab(url) {
    const { targetId } = (await root.call('Target.createTarget', { url: 'about:blank', newWindow: true })).result;
    const s = await socket(`ws://127.0.0.1:${at[0]}/devtools/page/${targetId}`);
    const errors = [];
    s.on((d) => { if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description); });
    await s.call('Runtime.enable'); await s.call('Page.enable');
    await s.call('Page.addScriptToEvaluateOnNewDocument', { source: COUNT });
    const ev = async (e) => {
      const r = await s.call('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true });
      return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value;
    };
    const wait = (e, ms) => until(async () => { const v = await ev(e); return !!v && !String(v).startsWith('ERR '); }, ms);
    const emit = (name, detail) => ev(`dispatchEvent(new CustomEvent(${JSON.stringify(name)}, { detail: ${JSON.stringify(detail)} })); 1`);
    const polls = () => ev('window.__polls');
    const t = {
      ev, wait, emit, errors, call: s.call, on: s.on,
      key: (cmd) => emit('tunaToast:command', { cmd }),
      // two new polls: the first began after this call, the second shows that the first is dealt with
      sync: async () => { const n = await polls(); return wait(`window.__polls >= ${n + 2}`, 8000); },
      async go(u) { await s.call('Page.navigate', { url: u }); },
      async reload() { await ev('window.__old = 1'); await s.call('Page.reload'); await wait(`!window.__old && document.readyState === 'complete'`); },
      async close() { s.close(); await root.call('Target.closeTarget', { targetId }); },
    };
    if (url) await t.go(url);
    return t;
  }
  return { tab, async close() { root.close(); await kill(k); } };
}
