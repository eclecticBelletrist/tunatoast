// NAME: TunaToast
// DESCRIPTION: Sends the current track, its exact position, cover and links to TunaToast in OBS, and takes play/next/previous/like commands back.
// VERSION: 2

/// <reference path="../globals.d.ts" />

// Built to survive Spotify and Spicetify updates: it reads only Spicetify.Player (data, getProgress, events,
// toggles), every field has a fallback, and any failure just stops the messages: the server then falls back to
// Windows by itself within 5 s. No settings: the one knob is the port.
//
// Spotify cannot open a port, so this connects out to the TunaToast server at ws://127.0.0.1:8787/spicetify
// and reconnects whenever the server comes up. Another port: localStorage['tunatoast:port'].
//
// Messages, all JSON. To the server:
//   {type:'hello', v, spotify, ext}
//   {type:'state', hasTrack, ad, playing, buffering, title, artist, album, durationMs, positionMs, uri, links:{track,album,artist}, liked,
//     next:{title, artist, cover(url)}|null}
//     on every change, and each second for the position
//   {type:'cover', key, mime, data(base64)} or, when the image cannot be read here, {type:'cover', key, url}
//   {type:'nextcover', url, mime, data(base64)}: the picture of next, once, for the dock (the large one, as for a cover: Spotify
//     has usually loaded it ahead, while a small one may have to come over the network)
// From the server:
//   {type:'cmd', cmd:'toggle'|'next'|'prev'|'like'}

(function tunaToast() {
  if (!window.Spicetify || !Spicetify.Player || !Spicetify.Player.addEventListener) {
    setTimeout(tunaToast, 300);
    return;
  }
  // installed both by hand and from Marketplace: the server keeps one connection, two copies would throw each other out for ever
  if (window.tunatoastLoaded) return;
  window.tunatoastLoaded = true;
  const VERSION = 2;
  const PORT = +localStorage.getItem('tunatoast:port') || 8787;
  let ws = null, wait = 1000;
  let coverPair = '', coverSeq = 0, curUri = '', nextUrl = ''; // the track and picture address actually asked for; a counter that tells the newest request

  // spotify:album:ID -> https://open.spotify.com/album/ID
  const link = (uri) => {
    const p = (uri || '').split(':');
    return p[0] === 'spotify' && ['track', 'album', 'artist', 'episode', 'show'].includes(p[1]) ? `https://open.spotify.com/${p[1]}/${p[2]}` : '';
  };
  // the largest picture; spotify:image:ID -> https://i.scdn.co/image/ID
  function coverUrl(item) {
    const order = ['xlarge', 'large', 'standard', 'small'];
    const rank = (l) => { const i = order.indexOf(l); return i < 0 ? order.length : i; }; // an unknown size is the last choice
    const imgs = [...(item.images || [])].sort((a, b) => rank(a.label) - rank(b.label));
    const u = (imgs[0] && imgs[0].url) || (item.metadata && (item.metadata.image_xlarge_url || item.metadata.image_url)) || '';
    if (u.startsWith('spotify:image:')) return 'https://i.scdn.co/image/' + u.slice(14);
    return u.startsWith('https://') ? u : ''; // local files have no picture Spotify can give out
  }

  const isAd = (it) => it.type === 'ad' || /^ad/.test(it.provider || '') || it.metadata?.is_advertisement === 'true' || /^spotify:ad:/.test(it.uri || '');
  const artistsOf = (it) => (it.artists || []).map((a) => a.name).filter(Boolean).join(', ') || it.metadata?.artist_name || '';
  // what plays after this: the first of the queue, and only when it is a song or an episode (not an ad, not the end of the list)
  function upNext(d) {
    const it = d.nextItems?.[0];
    const title = it?.name || it?.metadata?.title;
    if (!title || !/^spotify:(track|episode|local):/.test(it.uri || '') || isAd(it)) return null;
    return { title, artist: artistsOf(it), cover: coverUrl(it) };
  }

  // getProgress() is the stable call; the raw fields are the fallback if it ever disappears
  function position(d) {
    try { return Math.round(Spicetify.Player.getProgress()); } catch { /* fall through */ }
    const at = +d.positionAsOfTimestamp || 0;
    return Math.round(d.isPaused || !d.timestamp ? at : at + (Date.now() - d.timestamp));
  }

  function state() {
    const d = Spicetify.Player.data;
    const it = d && d.item;
    if (!it) return { hasTrack: false };
    const m = it.metadata || {};
    const ad = isAd(it);
    return {
      hasTrack: !ad, ad, playing: !d.isPaused, buffering: !!d.isBuffering,
      title: it.name || m.title || '',
      artist: artistsOf(it),
      album: (it.album && it.album.name) || m.album_title || '',
      durationMs: +(d.duration || (it.duration && it.duration.milliseconds) || m.duration || 0),
      positionMs: position(d),
      uri: it.uri || '',
      links: {
        track: it.isLocal ? '' : link(it.uri),
        album: link((it.album && it.album.uri) || m.album_uri),
        artist: link((it.artists && it.artists[0] && it.artists[0].uri) || m.artist_uri),
      },
      liked: !!(Spicetify.Player.getHeart && Spicetify.Player.getHeart()),
      cover: coverUrl(it),
      next: ad ? null : upNext(d),
    };
  }

  const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

  async function sendCover(key, url, mine) {
    // a newer request, or another track since: this answer is stale. When it is only the track that moved on, forget the request,
    // so that coming back to this track asks again
    const current = () => { if (mine !== coverSeq) return false; if (key === curUri) return true; coverPair = ''; return false; };
    try {
      const picture = await read(url);
      if (current()) send({ type: 'cover', key, ...picture });
    } catch {
      if (current()) send({ type: 'cover', key, url }); // let the server download it
    }
  }
  // Spotify's own page is busy just after a change: there a picture that has already come waits half a second for its turn, in a worker it does
  // not. No worker, or one that is not let out to the network: the page does it. Runs in both places, so it uses nothing from around it
  async function grab(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    const b = new Uint8Array(await r.arrayBuffer());
    let s = '';
    for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
    return { mime: r.headers.get('content-type') || 'image/jpeg', data: btoa(s) };
  }
  let worker = null;
  const reading = new Map(); // address -> { answer, done }: right after a change Spotify names the same track as the next one too
  function read(url) {
    if (!reading.has(url)) {
      const one = {};
      const asked = worker && new Promise((done) => { one.done = done; worker.postMessage(url); });
      one.answer = (asked ? asked.then((picture) => picture || grab(url)) : grab(url)).finally(() => reading.delete(url));
      reading.set(url, one);
    }
    return reading.get(url).answer;
  }
  // the dock cannot count on reaching Spotify's picture servers itself. No picture: the dock shows the words alone
  async function sendNext(url) {
    try { const picture = await read(url); if (url === nextUrl) send({ type: 'nextcover', url, ...picture }); } catch { /* none, then */ }
  }

  // also each second: the position, and a sign of life for the server
  let failed = false;
  function push() {
    try {
      const { cover, ...out } = state();
      curUri = out.uri || '';
      send({ type: 'state', ...out });
      // the picture is asked for once per track and address, and only while the server is there to take it: a picture that turns up later
      // for the same track is a new address, a new connection starts over
      const pair = out.uri + '\n' + cover;
      if (out.uri && cover && pair !== coverPair && ws && ws.readyState === 1) { coverPair = pair; sendCover(out.uri, cover, ++coverSeq); }
      const next = (out.next && out.next.cover) || '';
      if (next && next !== nextUrl && ws && ws.readyState === 1) { nextUrl = next; sendNext(next); }
      failed = false;
    } catch (e) {
      // say nothing: the server notices the silence and reads Windows instead
      if (!failed) console.warn('[TunaToast] cannot read the player, Spotify changed?', e);
      failed = true;
    }
  }

  function command(cmd) {
    const P = Spicetify.Player;
    try { ({ toggle: () => P.togglePlay(), next: () => P.next(), prev: () => P.back(), like: () => P.toggleHeart() }[cmd] || (() => {}))(); }
    catch (e) { console.warn('[TunaToast] command failed:', cmd, e); }
    setTimeout(push, 300);
  }

  function connect() {
    try { ws = new WebSocket(`ws://127.0.0.1:${PORT}/spicetify`); } catch { setTimeout(connect, wait); return; }
    ws.onopen = () => {
      wait = 1000; coverPair = ''; coverSeq++; nextUrl = '';
      send({ type: 'hello', v: VERSION, ext: String(VERSION), spotify: (Spicetify.Platform && Spicetify.Platform.version) || '' });
      push();
    };
    ws.onmessage = (e) => {
      try { const m = JSON.parse(e.data); if (m.type === 'cmd') command(m.cmd); } catch { /* not ours */ }
    };
    ws.onclose = () => { ws = null; setTimeout(connect, wait); wait = Math.min(wait * 2, 10000); };
  }

  Spicetify.Player.addEventListener('songchange', push);
  Spicetify.Player.addEventListener('onplaypause', push);
  // Chromium throttles a hidden window's timers to one a minute, and Spotify is usually minimised while streaming:
  // the server would take the silence for a closed Spotify. A worker's timer is not throttled.
  try {
    const code = `${grab}
      setInterval(() => postMessage(0), 1000);
      onmessage = async ({ data: url }) => postMessage({ url, picture: await grab(url).catch(() => null) });`;
    const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    w.onmessage = ({ data }) => { worker = w; if (data) reading.get(data.url)?.done?.(data.picture); else push(); };
  } catch { setInterval(push, 1000); }
  connect();
})();
