// what the test server (srv.mjs) may hand out: the pages and their scripts by name, nothing else, and only on loopback
import { APP } from '../out.mjs';
import { existsSync } from 'node:fs';
export const HOST = '127.0.0.1';
const FILES = new Set(['settings.html', 'settings.css', 'settings-data.js', 'settings-controls.js', 'settings-templates.js', 'settings-save.js', 'settings-preview.js', 'settings-tools.js', 'settings-report.js', 'settings-main.js', 'toast.html', 'dock.html', 'look.js', 'icons.js', 'qr.js', 'fonts.js', 'presets.js', 'demo-tracks.js', 'img/logo.svg', 'img/logo-full.svg', 'img/favicon.svg']);
// the path of a request -> the file to read, or null
export function publicFile(p) {
  let name;
  try { name = decodeURIComponent(p.split('?')[0]); } catch { return null; }
  if (name === '/') name = '/settings.html';
  if (!name.startsWith('/')) return null;
  name = name.slice(1);
  if (!FILES.has(name) && !/^covers\/[a-z0-9-]+\.webp$/.test(name)) return null; // by whole name: no dots between, nothing the list does not know
  const file = APP + '/' + (name.startsWith('settings') ? 'editor/' : '') + name;
  return existsSync(file) ? file : null;
}
