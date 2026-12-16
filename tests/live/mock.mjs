// mock server.ps1 + headless chromium: steps through live-data scenarios and shoots the toast
import { ROOT, OUT } from '../out.mjs';
import http from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { HOST, publicFile } from './pub.mjs';
const settings = process.env.SETTINGS ? readFileSync(process.env.SETTINGS) : '{}';
const svg = (c1, c2) => `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="${c1}"/><circle cx="150" cy="150" r="90" fill="${c2}"/></svg>`;
let st = { hasTrack: false, playing: false, title: '', artist: '', album: '', durationMs: 0, positionMs: 0, art: 0, settingsRev: 1 };
let art = null, dead = false;
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript' };
http.createServer((q, s) => {
  const p = q.url.split('?')[0];
  if (p === '/api/now' && dead) return s.destroy();
  if (p === '/api/now') { s.setHeader('content-type', 'application/json'); return s.end(JSON.stringify(st)); }
  if (p === '/api/settings') return s.end(settings);
  if (p === '/api/art') { if (!art) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', 'image/svg+xml'); return s.end(art); }
  const file = publicFile(p);
  if (!file) { s.statusCode = 404; return s.end(); }
  s.setHeader('content-type', types[file.split('.').pop()] || 'text/plain'); s.end(readFileSync(file));
}).listen(8799, HOST);
const port = 9334;
const ch = spawn('chromium', ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, '--window-size=1920,1080', `--user-data-dir=${OUT}prof-mock`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
const call = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (e) => { const r = await call('Runtime.evaluate', { expression: e, returnByValue: true }); return r.result.exceptionDetails ? 'ERR ' + r.result.exceptionDetails.exception?.description : r.result.result.value; };
const shot = async (n) => { const s = await call('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 0.5 } }); writeFileSync(OUT + n + '.png', Buffer.from(s.result.data, 'base64')); };
const probe = () => ev(`(() => { const c = document.querySelector('.cover'); const r = document.querySelector('#toast .plate')?.getBoundingClientRect();
  return JSON.stringify({ show: document.querySelector('#toast').classList.contains('show'), src: c.getAttribute('src'), loaded: c.complete && c.naturalWidth,
   l1: document.querySelector('#l1').textContent, l2: document.querySelector('#l2').textContent, l2hidden: document.querySelector('#l2').classList.contains('hidden'),
   p: getComputedStyle(document.querySelector('#toast')).getPropertyValue('--p'), t1: document.querySelector('.t1').textContent, w: r && Math.round(r.width) }); })()`);
try {
  let targets;
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.onopen = r);
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
  await call('Runtime.enable');
  ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') console.log('EXC', d.params.exceptionDetails.exception?.description); });
  await call('Page.navigate', { url: 'http://127.0.0.1:8799/toast.html' });
  await sleep(1500);
  const step = async (name, patch, a, wait = 1500) => { Object.assign(st, patch); if (a !== undefined) { art = a; } await sleep(wait); console.log(name, await probe()); await shot(name); };
  // 1 normal track with cover
  await step('s1-normal', { hasTrack: true, playing: true, title: 'First Song', artist: 'Band', durationMs: 200000, positionMs: 30000, art: 1 }, svg('#c33', '#fd0'));
  // 2 new track, cover not yet there (server bumps art, 404), arrives a poll later
  await step('s2-nocoveryet', { title: 'Second Song', artist: 'Other Band', positionMs: 0, art: 2 }, null, 800);
  await step('s2-coverlate', { art: 3 }, svg('#136', '#0cf'));
  // 3 ad / podcast: empty artist, duration 0
  await step('s3-ad', { title: 'Advertisement', artist: '', durationMs: 0, positionMs: 0, art: 4 }, null);
  // 4 long mixed-script title
  await step('s4-long', { title: '夜に駆ける (Yoru ni Kakeru) 🌙 — Remastered 2011 Version feat. Someone', artist: 'YOASOBI, Ikura, Ayase & Friends', durationMs: 261000, positionMs: 100000, art: 5 }, svg('#111', '#222'), 2500);
  // 5 RTL
  await step('s5-rtl', { title: 'أغنية طويلة جدا عن الليل والقمر', artist: 'فنان', art: 6 }, svg('#fff', '#eee'), 2500);
  await step('s7-back', { hasTrack: true, title: 'Paused Song', artist: 'X', durationMs: 100000, positionMs: 1000, art: 7 }, svg('#333', '#888'), 1500);
  await ev(`applySettings({ ...S, hideOnPause: true })`);
  await step('s8-pause-1s', { playing: false }, undefined, 1000);
  await step('s8-pause-3s', {}, undefined, 2000);
  await step('s9-resume', { playing: true }, undefined, 1200);
  dead = true;
  await step('s10-dead-1s', {}, undefined, 1000);
  await step('s10-dead-5s', {}, undefined, 4000);
  dead = false;
  // 6 spotify closed
  await step('s6-gone', { hasTrack: false }, undefined, 1500);
} finally { ch.kill(); process.exit(0); }
