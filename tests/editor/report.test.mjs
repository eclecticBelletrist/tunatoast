// «Сообщить разработчику»: the zip opens, holds the words and the picture, and by default none of the person's names, links or folders.
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { browser, mock, sleep, editorReady, suite } from '../lib.mjs';
import { OUT } from '../out.mjs';

const br = await browser('--window-size=1500,900', '--auto-accept-this-tab-capture');
const { check, add, run } = suite();
// the stored files by the zip's own directory; a wrong offset, size or CRC shows
function unzip(file) {
  const b = readFileSync(file), end = b.length - 22, files = {};
  let at = b.readUInt32LE(end + 16);
  for (let n = 0; n < b.readUInt16LE(end + 10); n++) {
    const len = b.readUInt32LE(at + 24), nameLen = b.readUInt16LE(at + 28), head = b.readUInt32LE(at + 42), name = b.toString('utf8', at + 46, at + 46 + nameLen);
    const data = b.subarray(head + 30 + nameLen, head + 30 + nameLen + len);
    files[name] = b.readUInt32LE(head) === 0x04034b50 && crc32(data) === b.readUInt32LE(at + 16) ? data : null;
    at += 46 + nameLen;
  }
  return files;
}

const b64ok = (files, names) => names.every((n) => files[n]) && Object.keys(files).length === names.length;

add('report', async () => {
  const m = await mock();
  await m.settings({ cardSource: 'custom', cardLink: 'https://secret.example/me', quietScenes: 'ТайнаяСцена', showMode: 'always', expert: true });
  await m.set({ hasTrack: true, playing: true, title: 'ТайныйТрек', artist: 'ТайныйАртист', durationMs: 200000, positionMs: 1000 });
  // the journal is written by the toast and the server: put lines of every kind with a secret in each
  const now = Date.now();
  await fetch(m.base + '/api/log', { method: 'POST', body: JSON.stringify({ entries: [
    'трек: ТайныйТрек — ТайныйАртист (3:20)', 'реклама: «ТайнаяРеклама»', 'сцена: ТайнаяСцена (скрипт)', 'не показываю (новый трек): сцена «ТайнаяСцена» в списке тихих',
    'не показываю (пауза): сцена «Игра «ночь» ТайнаяСцена» в списке тихих', 'ошибка: C:\\\\Users\\\\ТайноеИмя\\\\x',
    'редактор не открылся: C:\\Users\\ТайноеИмя\\file https://secret.example/x', 'пауза',
    'нет файла D:\\Тайная Папка\\TunaToast\\app\\toast.html', 'нет файла \\\\ТайныйПК\\общая\\look.js:12',
  ].map((msg) => ({ t: now, src: 'тост', lvl: 'info', msg })) }) });
  const e = await br.tab(m.base + '/settings.html'); await editorReady(e.ev); await sleep(500);
  await e.ev(`(() => { const make = URL.createObjectURL; URL.createObjectURL = (b) => { if (b.type === 'application/zip') window.__zip = b; return make(b); }; HTMLAnchorElement.prototype.click = function () {}; })(); 1`);
  const save = async () => {
    await e.ev(`window.__zip = null; document.getElementById('report-save').click(); 1`);
    await e.wait('!!window.__zip');
    const b64 = await e.ev(`(async () => { const b = new Uint8Array(await __zip.arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); })()`);
    const file = `${OUT}/report.zip`; writeFileSync(file, Buffer.from(b64, 'base64')); return file;
  };
  await e.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F8', code: 'F8', windowsVirtualKeyCode: 119 });
  check('F8 opens the window', await e.wait(`document.getElementById('report').open`, 3000));
  await sleep(500);
  await e.ev(`document.getElementById('report-what').value = 'Кнопка съехала'; const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'a.png', { type: 'image/png' }));
    document.getElementById('report-what').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); 1`);
  check('a pasted picture is shown', (await e.ev(`!document.getElementById('report-img').hidden`)) === true);
  let file = await save(), got = unzip(file);
  check('the zip is sound', b64ok(got, ['report.txt', 'settings.json', 'screenshot.png']), Object.keys(got));
  const text = String(got['report.txt']), set = String(got['settings.json']), all = text + set;
  check('the words are in it', text.includes('Кнопка съехала'));
  check('the journal is in it', text.includes('пауза') && text.includes('трек: … (3:20)'), text);
  check('of a path the file and the line stay', /нет файла …\\toast\.html/.test(text) && /нет файла …\\look\.js:12/.test(text), text.match(/нет файла.*/g));
  check('none of the secrets', !/Тайн|secret\.example/.test(all), all.match(/.{0,40}(Тайн|secret\.example).{0,20}/g));
  check('defaults stay readable', set.includes('"cardTitle": "Ссылка"'), set.slice(0, 400));
  check('the picture is the pasted one', got['screenshot.png']?.length === 4);
  check('after saving, the window says so', await e.ev(`!document.getElementById('report-saved').hidden && document.getElementById('report-form').hidden && document.getElementById('report-name').textContent.endsWith('.zip')`) === true);
  const link = new URL(await e.ev(`document.getElementById('report-issue').hidden ? 'none:' : document.getElementById('report-github').href`)), q = link.searchParams;
  check('the way to GitHub is offered, with the words and the name of the file', /^\/[^/]+\/tunatoast\/issues\/new$/.test(link.pathname) && q.get('title') === 'Кнопка съехала' && q.get('body').startsWith('Кнопка съехала') && /tunatoast-report-.*\.zip$/.test(q.get('body')), link.href);
  await e.ev(`document.getElementById('report-back').click(); document.getElementById('report-what').value = 'Щ'.repeat(3000); 1`); await save();
  const long = await e.ev(`document.getElementById('report-github').href`);
  check('a long story still fits the address', long.length < 8000 && new URL(long).searchParams.get('body').includes('целиком в файле'), long.length);
  await e.ev(`document.getElementById('report-back').click(); document.getElementById('report-keep').click(); 1`);
  got = unzip(await save());
  check('with the box ticked they are kept', /ТайныйТрек/.test(got['report.txt']) && String(got['settings.json']).includes('https://secret.example/me'));
  check('no script errors', !e.errors.length, e.errors.slice(0, 2));
});
const $ = (id) => `document.getElementById('report-${id}')`;
const key = (e, k, code, vk, modifiers = 0) => e.call('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk, modifiers });
const click = async (e, id) => {
  const [x, y] = await e.ev(`(() => { const r = ${$(id)}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await e.call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }); // a real press: capture needs one
};
const editor = async () => {
  const m = await mock(), e = await br.tab(m.base + '/settings.html');
  await editorReady(e.ev); await sleep(300);
  await e.ev(`(() => { const make = URL.createObjectURL; window.__zips = 0; URL.createObjectURL = (b) => { if (b.type === 'application/zip') { window.__zip = b; __zips++; } return make(b); }; HTMLAnchorElement.prototype.click = function () {};
    window.__posts = []; const real = window.fetch; window.fetch = (u, o) => { if (o?.method === 'POST') __posts.push(String(u)); return real(u, o); }; })(); 1`);
  return { m, e };
};
const drop = (e, type, name) => e.ev(`(() => { const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([1, 2, 3])], '${name}', { type: '${type}' }));
  ${$('what')}.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); })(); 1`);

add('draft and keys', async () => {
  const { m, e } = await editor();
  await click(e, 'open');
  check('the words have the focus', await e.ev(`document.activeElement === ${$('what')}`));
  await e.call('Input.insertText', { text: 'черновик' });
  await drop(e, 'text/plain', 'a.txt');
  check('a file that is no picture is refused aloud', (await e.ev(`${$('shot-state')}.textContent`)).includes('не картинка') && await e.ev(`${$('full')}.hidden`));
  const before = await e.ev(`${$('shot')}.getBoundingClientRect().height`);
  await drop(e, 'image/png', 'a.png');
  check('a dropped picture is taken', await e.ev(`!${$('full')}.hidden && ${$('empty')}.hidden`));
  check('the box keeps its height, nothing below jumps', await e.ev(`${$('shot')}.getBoundingClientRect().height`) === before, before);
  await click(e, 'zoom');
  check('a press on the picture enlarges it', await e.ev(`${$('zoom')}.getAttribute('aria-expanded') === 'true' && ${$('img')}.getBoundingClientRect().width > 400`));
  await key(e, 'Escape', 'Escape', 27);
  await e.wait(`!document.getElementById('report').open`, 3000);
  check('closing returns the focus to where it came from', await e.ev(`document.activeElement === ${$('open')}`), await e.ev('document.activeElement.id'));
  await key(e, 'F8', 'F8', 119);
  await e.wait(`document.getElementById('report').open`, 3000);
  check('Escape keeps the draft', await e.ev(`${$('what')}.value === 'черновик' && !${$('full')}.hidden`));
  await key(e, 's', 'KeyS', 83, 2);
  await e.wait('!!window.__zip');
  check('Ctrl+S saves this file and applies nothing', await e.ev(`__zips === 1 && !__posts.some((u) => u.includes('settings'))`), await e.ev('__posts'));
  await click(e, 'ok');
  await click(e, 'open');
  check('after a saved file the next report is clean', await e.ev(`${$('what')}.value === '' && ${$('full')}.hidden && !${$('keep')}.checked && !${$('form')}.hidden`));
  await e.call('Input.insertText', { text: 'два слова тут' });
  check('a space types a space', await e.ev(`${$('what')}.value`) === 'два слова тут');
  await e.ev('window.__zip = null; 1');
  await key(e, 'Enter', 'Enter', 13, 2);
  check('Ctrl+Enter saves', await e.wait('!!window.__zip'));
  check('no script errors', !e.errors.length, e.errors.slice(0, 2));
  await m.close();
});

add('a quick press and a silent server', async () => {
  const { m, e } = await editor();
  await e.ev(`(() => { const real = window.fetch; window.fetch = async (u, o) => { if (String(u).startsWith('/api/log')) await new Promise((r) => setTimeout(r, 700)); return real(u, o); }; })(); 1`);
  await e.ev(`${$('open')}.click(); ${$('save')}.click(); 1`);
  await e.wait('!!window.__zip', 5000);
  check('saving before the journal is in waits for it', !(await e.ev('__zip.text()')).includes('Сервер не ответил'));
  await e.ev(`${$('ok')}.click(); window.fetch = () => Promise.reject(new TypeError('down')); ${$('open')}.click(); 1`);
  check('a silent server is said before saving', await e.wait(`!${$('offline')}.hidden`, 3000));
  await m.close();
});

add('capture', async () => {
  const { m, e } = await editor();
  await click(e, 'open');
  await click(e, 'snap');
  const got = await e.wait(`document.getElementById('report').open && !${$('full')}.hidden && ${$('img')}.naturalWidth > 0`, 8000);
  check('a picture of the editor is attached and the window is back', got, await e.ev(`${$('shot-state')}.textContent`));
  if (got) check('it is the whole tab', await e.ev(`${$('img')}.naturalWidth >= 1000`), await e.ev(`${$('img')}.naturalWidth`));
  await m.close();
});

add('capture refused', async () => {
  const { m, e } = await editor();
  await e.ev(`navigator.mediaDevices.getDisplayMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); 1`);
  await click(e, 'open');
  await click(e, 'snap');
  check('a refusal is said and the other way offered', await e.wait(`${$('shot-state')}.textContent.includes('Можно вставить свой')`, 3000));
  await m.close();
});

add('sending, once there is an address', async () => {
  const m = await mock(), e = await br.tab('about:blank'), url = 'https://reports.invalid/in';
  await e.call('Fetch.enable', { patterns: [{ urlPattern: '*/settings-report.js' }] });
  e.on(async (d) => {
    if (d.method !== 'Fetch.requestPaused') return;
    const p = d.params, r = await (await fetch(p.request.url)).text();
    await e.call('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/javascript; charset=utf-8' }],
      body: Buffer.from(r.replace("const REPORT_URL = '';", `const REPORT_URL = '${url}';`)).toString('base64') });
  });
  await e.call('Page.navigate', { url: m.base + '/settings.html' });
  await editorReady(e.ev); await sleep(300);
  await e.ev(`(() => { window.__sent = []; window.__answer = 500; const real = window.fetch; window.fetch = (u, o) => String(u) === '${url}' ? (__sent.push(o), Promise.resolve(new Response('', { status: __answer }))) : real(u, o); })(); 1`);
  await click(e, 'open');
  check('with an address there is a button to send', await e.ev(`!${$('send')}.hidden && ${$('about')}.textContent.includes('Отправить') && ${$('enter')}.textContent === 'отправить'`));
  await e.call('Input.insertText', { text: 'слова' });
  check('nothing is sent before the press', await e.ev('__sent.length === 0'));
  await click(e, 'send');
  check('a refusal is said and the draft stays', await e.wait(`${$('fail')}.textContent.includes('Не отправилось')`, 5000) && await e.ev(`!${$('form')}.hidden && ${$('what')}.value === 'слова' && !${$('send')}.disabled`));
  await e.ev('__answer = 200; 1');
  await key(e, 'Enter', 'Enter', 13, 2);
  check('Ctrl+Enter sends', await e.wait(`!${$('saved')}.hidden && ${$('saved-title')}.textContent === 'Отправлено'`, 5000));
  check('the zip is what goes', await e.ev(`(async () => { const b = new Uint8Array(await __sent[1].body.arrayBuffer()); return __sent[1].method === 'POST' && b[0] === 0x50 && b[1] === 0x4b; })()`));
  check('no script errors', !e.errors.length, e.errors.slice(0, 2));
  await m.close();
});

await run(br, 1);
