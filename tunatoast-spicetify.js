// NAME: TunaToast
// DESCRIPTION: Sends the current track, its exact position, cover and links to TunaToast in OBS, and takes play/next/previous/like commands back.
// VERSION: 1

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
//   {type:'state', hasTrack, ad, playing, buffering, title, artist, album, durationMs, positionMs, uri, links:{track,album,artist}, liked}
//     on every change, and each second for the position
//   {type:'cover', key, mime, data(base64)} or, when the image cannot be read here, {type:'cover', key, url}
// From the server:
//   {type:'cmd', cmd:'toggle'|'next'|'prev'|'like'}

(function tunaToast() {
  if (!window.Spicetify || !Spicetify.Player || !Spicetify.Player.addEventListener) {
    setTimeout(tunaToast, 300);
    return;
  }
  const VERSION = 1;
  const PORT = +localStorage.getItem('tunatoast:port') || 8787;
  let ws = null, wait = 1000, coverKey = '';

  // spotify:album:ID -> https://open.spotify.com/album/ID
  const link = (uri) => {
    const p = (uri || '').split(':');
    return p[0] === 'spotify' && ['track', 'album', 'artist', 'episode', 'show'].includes(p[1]) ? `https://open.spotify.com/${p[1]}/${p[2]}` : '';
  };
  // the largest picture; spotify:image:ID -> https://i.scdn.co/image/ID
  function coverUrl(item) {
    const order = ['xlarge', 'large', 'standard', 'small'];
    const imgs = [...(item.images || [])].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
    const u = (imgs[0] && imgs[0].url) || (item.metadata && (item.metadata.image_xlarge_url || item.metadata.image_url)) || '';
    if (u.startsWith('spotify:image:')) return 'https://i.scdn.co/image/' + u.slice(14);
    return u.startsWith('https://') ? u : ''; // local files have no picture Spotify can give out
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
    const ad = it.type === 'ad' || /^ad/.test(it.provider || '') || m.is_advertisement === 'true' || /^spotify:ad:/.test(it.uri || '');
    const artists = (it.artists || []).map((a) => a.name).filter(Boolean);
    return {
      hasTrack: !ad, ad, playing: !d.isPaused, buffering: !!d.isBuffering,
      title: it.name || m.title || '',
      artist: artists.join(', ') || m.artist_name || '',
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
    };
  }

  const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };

  async function sendCover(key, url) {
    if (!url) return;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(r.status);
      const blob = await r.blob();
      const data = await new Promise((ok, fail) => {
        const fr = new FileReader();
        fr.onload = () => ok(String(fr.result).split(',')[1]);
        fr.onerror = fail;
        fr.readAsDataURL(blob);
      });
      if (key === coverKey) send({ type: 'cover', key, mime: blob.type || 'image/jpeg', data });
    } catch {
      if (key === coverKey) send({ type: 'cover', key, url }); // let the server download it
    }
  }

  // also each second: the position, and a sign of life for the server
  let failed = false;
  function push() {
    try {
      const { cover, ...out } = state();
      send({ type: 'state', ...out });
      if (out.uri && out.uri !== coverKey) { coverKey = out.uri; sendCover(out.uri, cover); }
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
      wait = 1000; coverKey = '';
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
    const tick = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000)'], { type: 'text/javascript' })));
    tick.onmessage = push;
  } catch { setInterval(push, 1000); }
  connect();
})();
