// the test servers hand out the pages and their scripts, and nothing beside them; a control file outside the list is refused
import { APP, OUT, ROOT } from '../out.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { publicFile, HOST } from '../mock/pub.mjs';
import { mock } from '../lib.mjs';
const BASE = (await mock()).base;
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
const status = async (path) => (await fetch(BASE + path, { redirect: 'manual' })).status;
const raw = (path) => new Promise((res) => { // a path as it is, with no tidying by the client
  import('node:net').then(({ default: net }) => { const c = net.connect(+new URL(BASE).port, '127.0.0.1', () => c.write(`GET ${path} HTTP/1.0\r\nHost: x\r\n\r\n`)); let d = ''; c.on('data', (b) => (d += b)); c.on('end', () => res(+d.split(' ')[1])); c.on('error', () => res(0)); });
});
writeFileSync(OUT + 'control.txt', 'harmless control file');
for (const f of ['/settings.html', '/settings.css', '/settings-data.js', '/settings-controls.js', '/settings-templates.js', '/settings-save.js', '/settings-preview.js', '/settings-tools.js', '/settings-report.js', '/settings-main.js', '/toast.html', '/dock.html', '/look.js', '/icons.js', '/qr.js', '/fonts.js', '/presets.js', '/demo-tracks.js', '/covers/fin.webp', '/img/logo.svg', '/img/favicon.svg', '/']) check(`page and parts load: ${f}`, (await status(f)) === 200, await status(f));
for (const f of ['/CLAUDE.md', '/README.md', '/LICENSE', '/server.ps1', '/tunatoast.lua', '/tests/out.mjs', '/tests/mock/srv.mjs', '/tests/server/http.sh', '/.git/config', '/fonts/', '/tests/', '/covers/', '/covers/none.webp', '/covers/../server.ps1']) check(`outside the list: ${f}`, (await status(f)) === 404, await status(f));
const control = OUT.replace(/\/$/, '') + '/control.txt', up = ROOT.split('/').filter(Boolean).map(() => '..').join('/');
for (const f of [`/../${control.slice(1)}`, `/${up}${control}`, `/%2e%2e/%2e%2e/${control.slice(1)}`, `/..%2f..%2f${control.slice(1)}`, '/fonts/../server.ps1', '/./settings.html/../server.ps1', '//etc/passwd', '/settings.html%00.js'])
  check(`a way round: ${f}`, (await raw(f)) === 404, await raw(f));
check('the pages are the real files', (await (await fetch(BASE + '/qr.js')).text()) === readFileSync(APP + '/qr.js', 'utf8'));
check('loopback only: HOST', HOST === '127.0.0.1', HOST);
for (const f of ['srv.mjs']) check(`${f} listens on HOST`, /\.listen\(port, HOST\b/.test(readFileSync(ROOT + '/tests/mock/' + f, 'utf8')));
check('the file list function: a name it does not know', publicFile('/package.json') === null && publicFile('/../x') === null && publicFile('/toast.html')?.endsWith('/toast.html') === true);
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
