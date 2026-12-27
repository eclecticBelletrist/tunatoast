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

// Text the streamer types is theirs: without `own` it leaves in a shared template and a template writes over it. These are a part of the look,
// or kept by TOAST_KEEP and TOAST_STRIP below
const LOOK = ['iconData', 'liveData', 'headerText', 'separator', 'progressCase'];
none('an empty text is own, or listed here as a part of the look',
  all.filter(([k, x]) => x.def === '' && !x.own && !LOOK.includes(k)).map(([k]) => k));

// the streamer's words and files stay over a change of template and do not leave in a shared one
const { TOAST_KEEP: keep, TOAST_STRIP: strip } = box.window;
const t = (id) => TOAST_PRESETS.find((p) => p.id === id).settings, byName = (n) => TOAST_PRESETS.find((p) => p.name === n).settings;
const mine = { ...t('calm'), header: 'custom', headerText: 'Моё радио', media: 'icon', icon: 'custom', iconData: 'data:a', live: 'custom', liveData: 'data:b' };
const gazette = byName('Газета'), bare = byName('Спокойный'), titles = byName('Титры'), comic = byName('Комикс');
const through = keep(gazette, keep(bare, mine)), viaTitles = keep(bare, keep(titles, mine));
none('own words survive a template without a label and one with other words', [
  through.headerText === 'Моё радио' && through.header === 'custom' ? '' : 'through', keep(comic, mine).header === 'custom' ? '' : 'comic', bare.header === 'none' && keep(bare, mine).header === 'none' ? '' : 'none'].filter(Boolean));
none('own files survive, and stay in use where the template has a place for them', [
  through.iconData === 'data:a' && through.liveData === 'data:b' ? '' : 'lost', through.media === 'icon' && through.icon === 'custom' && through.live === 'custom' ? '' : 'unused',
  keep(titles, mine).media === 'none' && viaTitles.media === 'icon' && viaTitles.icon === 'custom' ? '' : 'titles'].filter(Boolean));
const plain = { ...t('calm'), headerText: 'Сейчас играет' };
none('with nothing of one\'s own a template applies as it is', JSON.stringify(keep(gazette, plain)) === JSON.stringify(gazette) ? [] : ['changed']);
none('a saved template with its own words brings them', keep({ ...gazette, headerText: 'Ночь' }, mine).headerText === 'Ночь' ? [] : ['overwritten']);
const out = strip(mine);
none('a shared template carries no words and no files of the streamer', [out.headerText === 'Сейчас играет', !out.iconData && !out.liveData, out.icon !== 'custom' && out.live !== 'custom', strip(gazette).headerText === gazette.headerText].every(Boolean) ? [] : ['leaks']);

// the script of OBS reads two settings by itself to size the source: a wider limit here alone would cut the toast off on air
const lua = readFileSync(ROOT + '/tunatoast.lua', 'utf8');
none('tunatoast.lua has the same limits and defaults', ['size', 'width'].filter((k) => {
  const m = lua.match(new RegExp(`number\\("${k}", ([\\d.]+), ([\\d.]+), ([\\d.]+)\\)`));
  return !m || +m[1] !== SETTINGS[k].min || +m[2] !== SETTINGS[k].max || +m[3] !== TOAST_DEFAULTS[k];
}));
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
