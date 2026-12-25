// The table of settings (SETTINGS in presets.js) against the mistakes that show nowhere: each check says what would go wrong
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { APP, ROOT } from '../out.mjs';
const box = { window: {} };
vm.createContext(box);
vm.runInContext(readFileSync(APP + '/presets.js', 'utf8') + ';window.SETTINGS = SETTINGS;', box);
const { SETTINGS, TOAST_DEFAULTS, TOAST_PRESETS } = box.window, all = Object.entries(SETTINGS);
let fails = 0;
const none = (name, bad) => { console.log((bad.length ? 'FAIL ' : 'ok   ') + name + (bad.length ? ': ' + bad.join(', ') : '')); fails += !!bad.length; };

none('a number has both limits, or the toast silently takes the default or anything at all',
  all.filter(([, x]) => typeof x.def === 'number' && !(Number.isFinite(x.min) && Number.isFinite(x.max) && x.min < x.max)).map(([k]) => k));
none('its default is within them',
  all.filter(([, x]) => typeof x.def === 'number' && !(x.def >= x.min && x.def <= x.max) && !(x.zeroOff && x.def === 0)).map(([k]) => k));
none('a template names only settings that exist, a mistyped one would be ignored',
  TOAST_PRESETS.flatMap((p) => Object.keys(p.settings).filter((k) => !(k in SETTINGS)).map((k) => p.id + '.' + k)));

// Text the streamer types is theirs: without `own` it leaves in a shared template and a template writes over it. These are a part of the look
const LOOK = ['iconData', 'liveData', 'headerText', 'separator', 'progressCase'];
none('an empty text is own, or listed here as a part of the look',
  all.filter(([k, x]) => x.def === '' && !x.own && !LOOK.includes(k)).map(([k]) => k));

// the script of OBS reads two settings by itself to size the source: a wider limit here alone would cut the toast off on air
const lua = readFileSync(ROOT + '/tunatoast.lua', 'utf8');
none('tunatoast.lua has the same limits and defaults', ['size', 'width'].filter((k) => {
  const m = lua.match(new RegExp(`number\\("${k}", ([\\d.]+), ([\\d.]+), ([\\d.]+)\\)`));
  return !m || +m[1] !== SETTINGS[k].min || +m[2] !== SETTINGS[k].max || +m[3] !== TOAST_DEFAULTS[k];
}));
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
