// Compare the editor and both source pages at the same local time, without encoding a video.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { args, page, sleep } from './lib.mjs';

if (args.cdp || args.mock) throw Error('Use a private browser');
const server = fork(new URL('./server.mjs', import.meta.url), ['0']);
let browser;
try {
  const [url] = await once(server, 'message');
  browser = await page('/visual.html', url + (args.quick ? '?quick' : args.part ? '?part=' + args.part : ''));
  const { call, ev } = browser;
  await call('Emulation.setDeviceMetricsOverride', { width: 1400, height: 720, deviceScaleFactor: 1, mobile: false });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  for (let i = 0; i < 60 && !await ev('window.ready'); i++) await sleep(200);
  if (!await ev('window.ready')) throw Error(await ev('window.failure') || 'Fixture did not load');
  for (const key of await ev('plan')) {
    await ev('prepare(' + JSON.stringify(key) + ')');
    const result = await ev(`(() => {
      const children = t => [...t.querySelectorAll('.media,.meta')].map(el => {
        const s = getComputedStyle(el);
        return [+s.opacity, s.transform === 'none' ? 0 : Math.round(new DOMMatrix(s.transform).m42 * 100) / 100];
      });
      let count = 0, first;
      for (let ms = 0; ms < durations[plan.indexOf(name)]; ms += 40) {
        if (!idle && ms > entry && ms - 40 < entry) sample(entry);
        const row = sample(ms);
        if (name.endsWith('stagger')) for (const i of [0, 2]) row[i].push(children(targets[i]));
        for (const i of [0, 1]) {
          if (JSON.stringify(row[i]) !== JSON.stringify(row[i + 2])) {
            first ||= { ms, object: i ? 'QR' : 'toast', preview: row[i], source: row[i + 2] };
          }
        }
        count++;
      }
      return { count, first };
    })()`);
    console.log(key, result.count, result.first || 'OK');
    if (!result.count || result.first) process.exitCode = 1;
  }
} finally {
  browser?.close();
  server.kill();
}
