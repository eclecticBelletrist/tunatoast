// the page and the Lua script read ?only= the same way: this is the page's side of tests/stage0/only-urls.txt
import { readFileSync } from 'node:fs';
import { ROOT } from '../out.mjs';
let fails = 0;
for (const line of readFileSync(ROOT + '/tests/stage0/only-urls.txt', 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [want, url] = line.split('\t');
  // as toast.html does: new URLSearchParams(location.search), only the two known values count
  const v = new URLSearchParams(new URL(url).search).get('only');
  const got = ['card', 'toast'].includes(v) ? v : '-';
  const ok = got === want; if (!ok) fails++;
  console.log((ok ? 'ok   ' : 'FAIL ') + url + ' -> ' + got + (ok ? '' : ' want ' + want));
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
