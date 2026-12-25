// commands that reach the toast page: from the script through the file on OBS 28, from the dock through the server
import { mock, browser, suite, sleep, until } from '../lib.mjs';

const br = await browser();
const { check, add, run } = suite();
const OBS = 'window.obsstudio = { pluginVersion: "2.24", getStatus() {} };';

// a server and toast pages of one scenario
async function world(patch = {}) {
  const m = await mock();
  await m.settings({ showMode: 'hotkey', showSec: 5 });
  await m.set({ hasTrack: true, playing: true, title: 'T', artist: 'A', album: 'B', durationMs: 200000, positionMs: 5000, ...patch });
  return {
    m,
    relay: (cmds) => m.set({ script: cmds === null ? null : { v: 1, state: { scene: 'S' }, cmds } }),
    async tab(obs) {
      const t = await br.tab();
      if (obs) await t.call('Page.addScriptToEvaluateOnNewDocument', { source: OBS });
      t.from = Date.now();
      await t.go(m.base + '/toast.html');
      await t.wait('typeof settingsRev === "number" && settingsRev >= 0'); await t.sync();
      return t;
    },
    // what this page has run from the script or the dock by the second poll from now, out of the journal it is made to send
    async ran(t) {
      await t.sync(); await t.ev('report()'); await sleep(150);
      return (await m.get('/api/log')).entries.filter((e) => e.t >= t.from && /команда «/.test(e.msg)).map((e) => e.msg.match(/«(.+?)» \((.+?)\)/).slice(1).join('/'));
    },
    async close(t) { await t.close(); await m.close(); },
  };
}
const is = (label, got, want) => check(label, JSON.stringify(got) === JSON.stringify(want), got);
const old = (n, cmd, id, ago = 4000) => ({ n, cmd, id, t: Date.now() - ago });
const fresh = (n, cmd, id) => ({ n, cmd, id, t: Date.now() });
const HIT = 'toast.show/горячая клавиша', HIDE = 'toast.hide/горячая клавиша';

// ---- the script's press queue on OBS 28 to 29.0
add('press before the page', async () => {
  const w = await world();
  await w.relay([old(9000001, 'toast.show', 'a-1')]);
  const t = await w.tab(true);
  is('a press made before the page opened is not run at its first look', await w.ran(t), []);
  await w.close(t);
});

add('the queue', async () => {
  const w = await world();
  const t = await w.tab(true); // the first reply has no file at all
  await w.relay([old(9000001, 'toast.show', 'a-1')]);
  is('an empty first reply, then the old queue: not run', await w.ran(t), []);
  await w.relay([old(9000001, 'toast.show', 'a-1'), fresh(9000002, 'toast.show', 'a-2')]);
  is('and a real press in the same batch runs, once', await w.ran(t), [HIT]);
  is('later polls of the same file do not repeat it', await w.ran(t), [HIT]);
  // several new presses between two polls
  await w.relay([fresh(9000002, 'toast.show', 'a-2'), fresh(9000003, 'toast.show', 'a-3'), fresh(9000004, 'toast.hide', 'a-4')]);
  is('several new presses in one batch all run, each once', await w.ran(t), [HIT, HIT, HIDE]);
  // the script was reloaded: new ids, counters that begin again below the old ones
  await w.relay([fresh(5, 'toast.hide', 'b-1')]);
  is('a reloaded script with a smaller counter: its press runs', await w.ran(t), [HIT, HIT, HIDE, HIDE]);
  await w.relay([fresh(5, 'toast.hide', 'b-1'), fresh(5, 'toast.show', 'b-2')]);
  is('and an equal counter with a new id runs too', await w.ran(t), [HIT, HIT, HIDE, HIDE, HIT]);
  await w.close(t);
});

// the example enters three times off air: «again» has to survive the file
add('example through the file', async () => {
  const w = await world();
  const t = await w.tab(true);
  await w.relay([{ ...fresh(1, 'toast.sample', 'd-1'), again: true }]);
  await w.ran(t);
  is('two further entrances are booked', await t.ev('replayTimers.length'), 4);
  await w.close(t);
});

// a real press that the page's first look finds already in the file (the page was starting when it was made)
add('press at the start', async () => {
  const w = await world();
  const t = await w.tab(true);
  const start = await t.ev('pageStart');
  await w.relay([{ n: 1, cmd: 'toast.show', id: 'c-1', t: start + 200 }]);
  is('a press just after the page began runs once', await w.ran(t), [HIT]);
  await w.close(t);
});

// ---- the dock, through the server: a counter that restarts, with a generation of the server beside it
add('dock', async () => {
  const w = await world({ gen: 'G1', cmd: { n: 5, cmd: 'toast.hide' }, cmds: [{ n: 5, cmd: 'toast.hide' }] });
  const t = await w.tab(false);
  const press = (gen, ...list) => w.m.set({ gen, cmd: list.at(-1), cmds: list });
  const hide = (n) => ({ n, cmd: 'toast.hide' }), show = (n) => ({ n, cmd: 'toast.show' });
  const S = 'toast.show/пульт', H = 'toast.hide/пульт';
  is('dock: what was pressed before the page opened is not run', await w.ran(t), []);
  await press('G1', hide(5), show(6));
  is('dock: a new press runs', await w.ran(t), [S]);
  await press('G2', hide(1), show(2));
  is('dock: a restarted server with a smaller counter: the whole batch runs', await w.ran(t), [S, H, S]);
  await press('G3', show(2));
  is('dock: a restarted server with an equal counter: its press runs', await w.ran(t), [S, H, S, S]);
  is('dock: nothing repeats', await w.ran(t), [S, H, S, S]);
  await w.close(t);
});

// the script goes silent: the page keeps what it was told and says the news is old
add('silent script', async () => {
  const w = await world();
  const t = await w.tab(true);
  const script = async (label, want) => {
    let v;
    await t.ev('report()');
    check(label, await until(async () => (v = (await w.m.get('/api/log')).toast)?.script === want, 3000), v);
  };
  await t.emit('tunaToast:script', { scene: 'A' });
  await script('the page says the script is heard', true);
  await t.ev('scriptSeen -= 7000'); // 7 s without a word
  await script('and says its news of the script is old when it falls silent', false);
  await t.emit('tunaToast:script', { scene: 'B' });
  await script('and hears it again', true);
  await w.close(t);
});

await run(br);
