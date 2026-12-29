// The preview's tracks: every one has its picture, only the picture on screen is fetched, and nothing is asked outside or on air.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { APP } from '../out.mjs';
import { browser, mock, sleep, suite } from '../lib.mjs';

const br = await browser();
const { check, add, run } = suite();
const window = {}; new Function('window', readFileSync(APP + '/demo-tracks.js', 'utf8'))(window);
const tracks = window.DEMO_TRACKS, files = readdirSync(APP + '/covers');
const asked = `performance.getEntriesByType('resource').map((r) => r.name)`;

add('files', async () => {
  const want = new Set(tracks.filter((t) => t.cover).map((t) => t.cover + '.webp'));
  check('every track has its picture and no picture is left over', files.length > 0 && files.length === want.size && files.every((f) => want.has(f)), [files.length, want.size]);
  const originals = readdirSync(APP + '/../tests/covers/originals').filter((f) => f.endsWith('.webp'));
  check('every picture has its original', originals.length === files.length && files.every((f) => originals.includes(f)), originals.length);
  const heavy = files.filter((f) => statSync(APP + '/covers/' + f).size > 100000);
  check('no picture is over 100 KB', !heavy.length, heavy);
});

add('preview', async () => {
  const m = await mock(), e = await br.tab();
  await e.go(m.base + '/toast.html?demo&embed');
  await e.wait(`document.querySelector('.cover').naturalWidth === 400`);
  check('the first track has its picture', await e.ev('cur.title') === tracks[0].title, await e.ev('cur.title'));
  await e.wait(`${asked}.some((u) => u.includes('/covers/'))`); await sleep(200); // the entry of a request comes a moment after its picture
  const covers = await e.ev(`${asked}.filter((u) => u.includes('/covers/')).length`);
  check('only the picture on screen is fetched', covers === 1, covers);
  await e.ev(`demoNext(${tracks.length - 1}); 1`); await e.wait(`cur.ad || !cur.artist`);
  check('the ad comes without a picture', !(await e.ev('cur.cover')), await e.ev('cur.cover'));
  await e.ev('demoNext(); 1'); await e.wait(`cur.title === DEMO_TRACKS[0].title`);
  check('after the last comes the first', true);
  const out = await e.ev(`${asked}.filter((u) => !u.startsWith(location.origin) && !u.includes('fonts.googleapis.com'))` /* the mock has no fonts, the real server does */);
  check('nothing is asked outside', Array.isArray(out) && !out.length, out);
  check('no errors', !e.errors.length, e.errors);
  await m.close();
});

add('on air', async () => {
  const m = await mock(), e = await br.tab();
  await m.set({ hasTrack: true, playing: true, title: 'A', artist: 'B', durationMs: 200000, positionMs: 1000 });
  await e.go(m.base + '/toast.html?only=toast'); await e.wait('!!cur'); await e.sync(); await sleep(200);
  const all = await e.ev(`${asked}.filter((u) => /demo-tracks|covers\\//.test(u))`);
  check('the air loads neither the list nor the pictures', Array.isArray(all) && !all.length, all);
  await m.close();
});

run(br);
