// the Spicetify extension against a pretend Player: covers asked for once, at the right time, never over a newer track
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { ROOT } from '../out.mjs';
let fails = 0;
const check = (name, ok, got) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : '  got: ' + JSON.stringify(got))); if (!ok) fails++; };
const src = readFileSync(ROOT + '/spicetify/tunatoast-spicetify.js', 'utf8');
const tick = () => new Promise((r) => setTimeout(r, 5));

function world(worker) {
  const w = { asked: [], sockets: [], fetches: [], handlers: {}, data: null, timers: [] };
  class WS { constructor(url) { this.url = url; this.readyState = 0; this.sent = []; w.sockets.push(this); } send(m) { this.sent.push(JSON.parse(m)); } }
  const player = { addEventListener: (e, f) => { w.handlers[e] = f; }, getProgress: () => 1000, getHeart: () => false, get data() { return w.data; } };
  const ctx = {
    JSON, Date, Promise, Math, Array, Object, String, Number, Set, Map,
    console: { warn() {}, log() {} },
    localStorage: { getItem: () => null },
    setTimeout: (f) => { w.timers.push(f); return 0; }, setInterval: () => 0,
    WebSocket: WS,
    fetch: (url) => new Promise((res) => w.fetches.push({ url, done: () => res({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new Uint8Array([65]).buffer }) })),
    btoa, Uint8Array, URL: { createObjectURL: () => '' }, Blob: class {},
    ...(worker && { Worker: class { constructor() { w.worker = this; } postMessage(url) { w.asked.push(url); } } }),
    Spicetify: { Player: player, Platform: { version: 't' } },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  w.ctx = ctx;
  w.ws = () => w.sockets.at(-1);
  w.open = () => { const s = w.ws(); s.readyState = 1; s.onopen(); };
  w.set = (uri, images = []) => { w.data = { isPaused: false, duration: 200000, item: { type: 'track', uri, name: 'T', artists: [{ name: 'A' }], album: { name: 'B' }, images, metadata: {}, duration: { milliseconds: 200000 } } }; w.handlers.songchange(); };
  w.covers = () => w.ws().sent.filter((m) => m.type === 'cover');
  return w;
}
const img = (id, label = 'large') => ({ label, url: 'spotify:image:' + id });

{ // a cover that comes late for the same track
  const w = world(); w.open();
  w.set('spotify:track:1'); w.set('spotify:track:1');
  check('no picture yet: nothing is asked for', w.fetches.length === 0, w.fetches.length);
  w.set('spotify:track:1', [img('AAA')]); w.set('spotify:track:1', [img('AAA')]); w.set('spotify:track:1', [img('AAA')]);
  check('the late picture of the same track is asked for, once', w.fetches.length === 1 && w.fetches[0].url === 'https://i.scdn.co/image/AAA', w.fetches);
  w.fetches[0]?.done(); await tick(); await tick();
  check('and arrives once', w.covers().length === 1 && w.covers()[0].key === 'spotify:track:1', w.covers());
}
{ // by hand and from Marketplace at once
  const w = world(); vm.runInContext(src, w.ctx);
  check('a second copy does not connect', w.sockets.length === 1, w.sockets.length);
}
{ // no connection: nothing is downloaded, the connection brings it
  const w = world();
  w.set('spotify:track:1', [img('AAA')]);
  check('without a connection nothing is downloaded', w.fetches.length === 0, w.fetches.length);
  w.open();
  check('when it comes up the picture is asked for once', w.fetches.length === 1, w.fetches.length);
}
{ // A -> B -> A: an old answer never replaces the current one
  const w = world(); w.open();
  w.set('spotify:track:A', [img('a')]); w.set('spotify:track:B', [img('b')]); w.set('spotify:track:A', [img('a')]);
  check('a picture still on its way is not asked for again', w.fetches.length === 2, w.fetches.map((f) => f.url));
  w.fetches[1]?.done(); await tick(); await tick();
  check('a stale answer sends nothing', w.covers().length === 0, w.covers());
  w.fetches[0]?.done(); await tick(); await tick();
  check('the current one is sent', w.covers().length === 1 && w.covers()[0].key === 'spotify:track:A', w.covers());
}
{ // sizes: the largest known first, an unknown label last
  const w = world(); w.open();
  w.set('spotify:track:1', [{ label: 'weird', url: 'spotify:image:W' }, img('S', 'small'), img('L', 'large')]);
  check('an unknown size label does not win', w.fetches[0]?.url === 'https://i.scdn.co/image/L', w.fetches.map((f) => f.url));
  const w2 = world(); w2.open();
  w2.set('spotify:track:2', [{ label: 'weird', url: 'spotify:image:W' }]);
  check('an unknown label is still better than nothing', w2.fetches[0]?.url === 'https://i.scdn.co/image/W', w2.fetches.map((f) => f.url));
}
{ // a track without a picture came after: the answer for the one before is not for the one on now
  const w = world(); w.open();
  w.set('spotify:track:A', [img('a')]); w.set('spotify:track:B', []);
  w.fetches[0]?.done(); await tick(); await tick();
  check('an answer for an earlier track is dropped while a coverless one plays', w.covers().length === 0, w.covers());
  w.set('spotify:track:A', [img('a')]);
  check('coming back to the track asks again, because its answer was dropped', w.fetches.length === 2, w.fetches.length);
  w.fetches[1]?.done(); await tick(); await tick();
  check('and then the cover arrives', w.covers().length === 1 && w.covers()[0].key === 'spotify:track:A', w.covers());
}
{ // no picture at all, and a track of one picture that goes away
  const w = world(); w.open();
  w.set('spotify:track:1', []); w.set('spotify:track:2', []);
  check('no picture: no request', w.fetches.length === 0, w.fetches.length);
}
{ // after a reconnect the server has nothing: the same track's cover goes again, once
  const w = world(); w.open();
  w.set('spotify:track:1', [img('AAA')]); w.fetches[0]?.done(); await tick(); await tick();
  check('the first connection delivered it', w.covers().length === 1, w.covers());
  w.ws().readyState = 3; w.ws().onclose();
  w.timers.pop()(); // the extension reconnects from a timer
  w.open();
  check('a new connection asks again', w.fetches.length === 2, w.fetches.length);
  w.set('spotify:track:1', [img('AAA')]);
  check('and only once', w.fetches.length === 2, w.fetches.length);
  w.fetches[1]?.done(); await tick(); await tick();
  check('the new connection got the cover', w.covers().length === 1, w.covers());
}
{ // the track after this one, from the player's own queue; anything that is not a track is not named
  const w = world(); w.open();
  const state = () => w.ws().sent.filter((m) => m.type === 'state').at(-1);
  const pics = () => w.ws().sent.filter((m) => m.type === 'nextcover');
  const track = (uri, name, images, more = {}) => ({ type: 'track', uri, name, artists: [{ name: 'N1' }, { name: 'N2' }], images, metadata: {}, ...more });
  w.set('spotify:track:1');
  check('a player without a queue says nothing about the next one', state().next === null, state());
  w.data.nextItems = [track('spotify:track:2', 'After', [img('BIG'), img('NXT', 'small')]), track('spotify:track:3', 'Later', [])]; w.handlers.songchange();
  check('the first of the queue: name, artists, the large picture', JSON.stringify(state().next) === JSON.stringify({ title: 'After', artist: 'N1, N2', cover: 'https://i.scdn.co/image/BIG' }), state().next);
  w.handlers.songchange(); w.handlers.songchange();
  check('its picture is asked for once', w.fetches.length === 1 && w.fetches[0].url === 'https://i.scdn.co/image/BIG', w.fetches.map((f) => f.url));
  w.fetches[0]?.done(); await tick(); await tick();
  check('and sent once, under its address', pics().length === 1 && pics()[0].url === 'https://i.scdn.co/image/BIG' && pics()[0].data === 'QQ==', pics());
  w.data.nextItems = [track('spotify:track:9', 'Other', [img('OTH', 'small')])]; w.handlers.songchange();
  check('a changed queue shows while the song stays', state().next?.title === 'Other', state().next);
  w.data.nextItems = [track('spotify:track:8', 'Newer', [img('NEW', 'small')])]; w.handlers.songchange();
  w.fetches[1]?.done(); await tick(); await tick();
  check('a picture that comes after the queue moved on is dropped', pics().length === 1, pics());
  w.ws().readyState = 3; w.ws().onclose(); w.timers.pop()(); w.open();
  w.fetches.at(-1).done(); await tick(); await tick();
  check('a new connection gets the picture', pics().at(-1)?.url === 'https://i.scdn.co/image/NEW', pics());
  w.data.nextItems = [track('spotify:ad:x', 'Buy', [], { type: 'ad' })]; w.handlers.songchange();
  check('an ad is not named as the next song', state().next === null, state().next);
  w.data.nextItems = [{ uri: 'spotify:delimiter' }, track('spotify:track:3', 'Later', [])]; w.handlers.songchange();
  check('the end of the context is the end', state().next === null, state().next);
}
{ // right after a change Spotify names the same track as the next one too; and the worker reads the pictures once it has spoken
  const w = world(true); w.worker.onmessage({ data: 0 }); w.open();
  const same = { type: 'track', uri: 'spotify:track:1', name: 'T', artists: [{ name: 'A' }], images: [img('AAA')], metadata: {} };
  w.set('spotify:track:1', [img('AAA')]); w.data.nextItems = [same]; w.handlers.songchange();
  check('one request for both, and it is the worker\'s', w.asked.length === 1 && w.fetches.length === 0, [w.asked, w.fetches.length]);
  w.worker.onmessage({ data: { url: 'https://i.scdn.co/image/AAA', picture: { mime: 'image/png', data: 'Qg==' } } }); await tick();
  const got = w.ws().sent.filter((m) => m.data).map((m) => m.type + m.data);
  check('the cover goes first', got.join() === 'coverQg==,nextcoverQg==', got);
  w.set('spotify:track:2', [img('BBB')]);
  w.worker.onmessage({ data: { url: 'https://i.scdn.co/image/BBB', picture: null } }); await tick();
  check('a worker kept from the network: the page reads it', w.fetches.length === 1, w.fetches.length);
  w.fetches[0]?.done(); await tick(); await tick();
  check('and the cover arrives', w.covers().at(-1)?.key === 'spotify:track:2', w.covers());
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
