// ---- template drawer and the style icon
const SLEEVE = ['#e0629f', '#4fcfc2', '#f6d44c'];
const hx = (h) => { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
const rgbaOf = (h, a = 1) => `rgba(${hx(h).join(',')},${a})`;
function plateCss(s) {
  const o = s.bgOpacity ?? 1, a = s.bgAngle ?? 115;
  switch (s.bg) {
    case 'none': return null;
    case 'solid': return rgbaOf(s.bgColor, Math.max(.85, o));
    case 'split': { const p = s.bgSplit ?? 50; return `linear-gradient(${a}deg, ${s.bgColor} ${p}%, ${s.bgColor2} ${p}%)`; }
    case 'gradient': return s.bgThree ? `linear-gradient(${a}deg, ${s.bgColor}, ${s.bgColor3} ${s.bgMid ?? 50}%, ${s.bgColor2})` : `linear-gradient(${a}deg, ${s.bgColor}, ${s.bgColor2})`;
    case 'cover': return `linear-gradient(${a}deg, ${SLEEVE[0]}aa, ${SLEEVE[1]}aa), #2a2d35`;
    case 'coverGradient': return `linear-gradient(${a}deg, ${SLEEVE[0]}, ${SLEEVE[1]})`;
    default: return `linear-gradient(${a}deg, ${rgbaOf(s.bgColor, o)}, ${rgbaOf(s.bgColor2, o)})`;
  }
}
function patternCss(s) {
  if (!s.pattern || s.pattern === 'none') return '';
  const c = rgbaOf(s.patternColor || '#fff', Math.min(.8, (s.patternOpacity ?? .15) * 3));
  if (/line|stripe|diag|hatch/i.test(s.pattern)) return `repeating-linear-gradient(135deg, ${c} 0 2px, transparent 2px 7px)`;
  if (/grid|check/i.test(s.pattern)) return `linear-gradient(${c} 1px, transparent 1px) 0 0 / 8px 8px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0 / 8px 8px`;
  return `radial-gradient(circle, ${c} 1.6px, transparent 2px) 0 0 / 7px 7px`;
}
function styleIcon(s, z = 1) {
  const f = plateCss(s), has = s.progress && s.progress !== 'none';
  const accent = s.accent || '#fff';
  const cr = (v) => Math.min(16, Math.round((v ?? 0) * .55));
  const rad = s.cornersSplit ? [s.rTL, s.rTR, s.rBR, s.rBL].map(cr).join('px ') + 'px' : cr(s.rTL) + 'px';
  const edge = s.borderSource === 'accent' ? accent : s.borderColor || '#fff';
  const ring = s.borderWidth > 0 ? `border:${Math.min(3, Math.max(1.5, s.borderWidth))}px ${s.borderStyle || 'solid'} ${edge};` : '';
  const shade = [
    s.shadow ? `${s.shadowBlur ? '0 4px 6px' : '5px 5px 0'} ${rgbaOf(s.shadowColor, .8)}` : '',
    s.underOn ? `-4px 4px 0 ${s.underColor}` : '',
    s.glow ? `0 0 9px 2px ${s.glowSource === 'custom' ? s.glowColor : accent}` : '',
    s.shadowInner > 0 ? 'inset 0 0 10px rgb(0 0 0 / .8)' : '',
  ].filter(Boolean).join(',');
  const cov = `linear-gradient(135deg, ${SLEEVE[0]}, ${SLEEVE[1]} 60%, ${SLEEVE[2]})`;
  let cv;
  if (s.coverStyle === 'disc') cv = `border-radius:50%;background:radial-gradient(circle,#111 0 11%,${SLEEVE[2]} 12% 26%,transparent 27%),repeating-radial-gradient(#26282f 0 2px,#16171b 2px 4px)`;
  else if (s.coverStyle === 'album') cv = `border-radius:50%;background:radial-gradient(circle,#111 0 7%,transparent 8%),${cov}`;
  else if (s.coverStyle === 'pixel') cv = `border-radius:2px;background:conic-gradient(rgb(0 0 0 / .32) 25%, transparent 0 50%, rgb(0 0 0 / .32) 0 75%, transparent 0) 0 0 / 12px 12px,${cov}`;
  else cv = `border-radius:${Math.min(50, Math.round((s.mediaRadius ?? 20) * .9))}%;background:${cov}`;
  // the picture: none, the cover in its shape, the chosen icon or the chosen indicator
  let pic = '';
  if (s.media !== 'none') {
    const ringed = s.progress === 'ring' ? `outline:2px solid ${accent};outline-offset:2px;` : '';
    const frameCss = s.mediaStroke > 0 ? `border:2px solid ${s.mediaStrokeColor};` : '';
    if (s.media === 'icon') {
      const icon = TOAST_ICONS.flatMap((p) => p.icons).find((i) => i.id === s.icon);
      pic = `<i class="cv" style="color:${accent};${ringed}${frameCss}">${icon ? icon.svg : svg('note')}</i>`;
    } else if (s.media === 'live') {
      pic = `<i class="cv" style="color:${accent};${ringed}${frameCss}">${TOAST_LIVE[s.live] ? `<span class="lv ${s.live}" style="--accent:${accent}">${TOAST_LIVE[s.live]}</span>` : svg('note')}</i>`;
    } else pic = `<i class="cv" style="${cv};${ringed}${frameCss}"></i>`;
  }
  loadToastFont(s.tFont);
  const boxed = (r) => (s[r + 'Box'] === 'box' ? `background:${s[r + 'BoxColor']};` : '');
  const title = `<em style="font-family:'${s.tFont}','Golos Text',sans-serif;font-weight:${s.tWeight ?? 700};color:${s.textColor};${boxed('t')}${s.tItalic ? 'font-style:italic;' : ''}${s.tStroke > 0 ? `-webkit-text-stroke:1px ${s.tStrokeColor};` : ''}${s.tShadow === 'hard' ? `text-shadow:2px 2px 0 ${s.tShadowColor};` : s.tShadow === 'soft' ? 'text-shadow:0 2px 4px #000;' : ''}">${s.tUpper ? 'АА' : 'Аа'}</em>`;
  const col = s.progressFill === 'custom' ? s.progressColor : accent;
  const where = has ? s.progress : '';
  const prog = (cls) => `<span class="pr ${cls}" style="border-color:${col}"><i style="background:${col}"></i></span>`;
  const head = s.header && s.header !== 'none' ? `<i class="lab" style="background:${accent};${s.headerBox ? 'box-shadow:0 0 0 2px ' + accent + '55' : ''}"></i>` : '';
  const side = { left: 'left:0;top:0;bottom:0;width:4px', right: 'right:0;top:0;bottom:0;width:4px', top: 'left:0;right:0;top:0;height:4px', bottom: 'left:0;right:0;bottom:0;height:4px' }[s.accentBar];
  const cut = s.corner === 'cut' ? 'clip-path:polygon(9px 0,calc(100% - 9px) 0,100% 9px,100% calc(100% - 9px),calc(100% - 9px) 100%,9px 100%,0 calc(100% - 9px),0 9px);' : '';
  const plate = `border-radius:${cut ? 0 : rad};${cut}${f ? `background:${f};` : ''}${ring}${shade ? `box-shadow:${shade};` : ''}transform:rotate(${s.rotate || 0}deg) skewX(${s.skew || 0}deg)`;
  const pat = patternCss(s);
  return `<span class="pw" style="--z:${z}"><span class="pi"><span class="pl m-${s.mediaPos || 'left'} ${f ? '' : 'nof'}" style="${plate}">${pat ? `<i class="pt" style="background:${pat}"></i>` : ''}${side ? `<i class="ab" style="${side};background:${accent}"></i>` : ''}${pic}<span class="st a-${s.textAlign || 'start'}">${title}${s.text === 'title' ? '' : `<b style="background:${s.subColor}"></b>`}${where === 'inline' ? prog(`inline ${s.progressStyle}`) : ''}</span>${head}${where === 'edge' || where === 'top' ? prog(`${where} ${s.progressStyle}`) : ''}${where === 'outline' || where === 'wash' ? prog(where) : ''}</span></span></span>`;
}
// ---- my templates: saved next to the settings (presets.json), or in this browser when the page is opened from a file
const ICO = {
  save: I.save, plus: '<path d="M8 3.5v9M3.5 8h9"/>', pen: '<path d="m10.5 3.5 2 2-7 7H3.5v-2z"/>', out: '<path d="M8 10V2.5M5 5l3-3 3 3M3 9.5v3h10v-3"/>', in: '<path d="M8 2.5V10M5 7l3 3 3-3M3 9.5v3h10v-3"/>', del: '<path d="M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.5 8h5l.5-8"/>',
};
const ico = (n) => `<svg class="i" viewBox="0 0 16 16" aria-hidden="true">${ICO[n]}</svg>`;
const COLOR = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i; // with or without opacity
// the lists of values each setting may hold, read off the controls themselves; the numbers are TOAST_RANGES
let rules = null;
function settingRules() {
  if (rules) return rules;
  const lists = {}, seen = new Set();
  const allow = (k, values) => { lists[k] = [...new Set([...(lists[k] || []), ...values])]; };
  (function walk(x) {
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x.key && x.opts && x.t !== 'num') allow(x.key, Object.keys(x.opts));
    else if (x.key && x.groups) for (const [, opts] of x.groups) allow(x.key, Object.keys(opts));
    Object.values(x).forEach(walk);
  })([SECTIONS, STEPS]);
  // controls that draw their own choices
  allow('progressStyle', Object.values(PROGRESS_STYLES).flatMap(Object.keys));
  allow('corner', ['round', 'cut']);
  allow('icon', [...TOAST_ICONS.flatMap((p) => p.icons.map((i) => i.id)), 'custom']);
  for (const k of ['tShadow', 'aShadow', 'hShadow']) allow(k, ['none', 'soft', 'hard']);
  for (const k of ['tBox', 'aBox']) allow(k, ['none', 'box']);
  for (const k of ['enterCurve', 'exitCurve']) allow(k, [...TOAST_EASINGS.flatMap(([, l]) => l.map(([id]) => id)), 'custom']);
  delete lists.animation; // TOAST_MIGRATE knows the names of older versions
  return (rules = { lists });
}
// imported files are untrusted: keep only the keys the toast knows, with the type and the values the editor itself offers
function cleanSettings(raw) {
  raw = TOAST_NORMALIZE(raw) || {}; // the types are the toast's too: one check for both
  const { lists } = settingRules();
  const o = {};
  for (const k in TOAST_DEFAULTS) {
    const d = TOAST_DEFAULTS[k], v = raw && raw[k];
    if (typeof d === 'number') o[k] = v; // TOAST_NORMALIZE has held it to TOAST_RANGES
    else if (Array.isArray(d)) { // a hand-drawn easing curve: two points
      o[k] = Array.isArray(v) && v.length === 4 && v.every((n, i) => typeof n === 'number' && n >= (i % 2 ? -.5 : 0) && n <= (i % 2 ? 1.5 : 1)) ? [...v] : d;
    }
    else if (typeof d === 'boolean') o[k] = typeof v === 'boolean' ? v : d;
    else if (typeof v !== 'string') o[k] = d;
    else if (COLOR.test(d)) o[k] = COLOR.test(v) ? v : d;
    else if (lists[k] && !lists[k].includes(v)) o[k] = d;
    else if (/Font$/.test(k)) o[k] = /^[\p{L}\p{N} _'-]{1,60}$/u.test(v) ? v : d;
    else if (/Data$/.test(k)) o[k] = v.length <= 700000 && /^data:image\//i.test(v) ? v : d; // no pictures from the net
    else o[k] = v.length > 2000 ? d : v;
  }
  return TOAST_MIGRATE(o);
}
// what the streamer set up for the stream: a template changes the look and leaves these alone
const OWN_KEYS = ['size', 'anchor', 'side', 'cardSide', 'waveOnPause', 'showMode', 'showSec', 'dimOpacity', 'minPlaySec', 'resumeSec', 'remindMin', 'remindMid',
  'hideOnPause', 'onLive', 'onScene', 'onlyLive', 'quietScenes', 'cleanTitle', 'hideAds', 'calm',
  'cardSource', 'cardLink', 'cardTitle', 'cardText', 'cardTitleOn', 'cardTextOn', 'cardQR', 'cardShowSec', 'cardEvery']; // the size of the code is fitted to phones, not to a look
const sameSettings = (a, b) => { for (const k in TOAST_DEFAULTS) if (!OWN_KEYS.includes(k) && String(a[k]) !== String(b[k])) return false; return true; };
let USER = [], LASTBASE = store.get('tunatoast:base') || '';
const setBase = (id) => { LASTBASE = id; store.set('tunatoast:base', id); };
const ALL = () => TOAST_PRESETS.concat(USER);
const uid = () => 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const NAME_MAX = 40;
const cleanName = (n) => (n || '').trim().replace(/\s+/g, ' ').slice(0, NAME_MAX) || 'Мой стиль';
// Hands out names that differ from the taken ones (case aside) and from each other. The next suffix of a name is remembered, so a thousand
// namesakes cost a thousand steps, not a thousand times a thousand. The suffix fits inside the limit: a longer name would be cut again on the
// next load, and two different templates would be namesakes again.
function namer(names) {
  const taken = new Set(names.map((n) => n.toLowerCase())), next = new Map();
  return (raw) => {
    const n = cleanName(raw), key = n.toLowerCase();
    if (!taken.has(key)) { taken.add(key); return n; }
    for (let i = next.get(key) || 2; ; i++) {
      const tail = ` ${i}`, x = n.slice(0, NAME_MAX - tail.length).trimEnd() + tail;
      if (!taken.has(x.toLowerCase())) { taken.add(x.toLowerCase()); next.set(key, i + 1); return x; }
    }
  };
}
const uniqName = (n, skip) => namer(ALL().filter((p) => p.id !== skip).map((p) => p.name))(n);
// the browser words a dead server in English
const why = (e) => e.message === 'Failed to fetch' ? 'сервер не отвечает' : /^\d+$/.test(e.message) ? 'сервер ответил ' + e.message : e.message;
let userRev = null;   // the revision of the saved list we hold; null: not loaded
async function loadUser() {
  try {
    let r;
    if (SERVED) {
      const res = await fetch('/api/presets', { cache: 'no-store' });
      if (!res.ok) throw new Error(res.status);
      r = await res.json(); userRev = res.headers.get('X-Rev') || '';
    } else { r = JSON.parse(localStorage.getItem('tunatoast:presets') || '[]'); userRev = ''; }
    const list = Array.isArray(r) ? r : r.presets || [];
    USER = [];
    for (const x of list) if (x && x.id && x.name && x.settings) USER.push({ id: String(x.id), name: String(x.name).slice(0, 40), settings: cleanSettings(x.settings) });
  } catch { userRev = null; status('Мои шаблоны не загрузились, сохранить их пока нельзя', true); }
  renderDrawer(); syncPresetBtn();
  return userRev !== null;
}
const pack = (list) => JSON.stringify({ format: 'tunatoast-presets', v: 1, presets: list.map(({ id, name, settings }) => ({ id, name, settings })) }, null, 1);
const shared = (list) => pack(list.map((p) => ({ ...p, settings: Object.fromEntries(Object.entries(p.settings).filter(([k]) => !OWN_KEYS.includes(k))) })));
// every change is applied to the list as it is saved now: when another page saved meanwhile (409),
// its list is read again and the change applied on top, so both survive. Changes go by id.
let userQueue = Promise.resolve();
function changeUser(change) { return (userQueue = userQueue.then(() => saveChange(change))); }
async function saveChange(change) {
  try {
    for (let i = 0; i < 3; i++) {
      if (userRev === null && !(await loadUser())) throw new Error('список не загрузился');
      userNotes = []; if (change() === false) return false; // the change does not fit the list as it is now
      renderDrawer();
      if (!SERVED) { localStorage.setItem('tunatoast:presets', pack(USER)); return true; }
      const r = await fetch('/api/presets', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Rev': userRev }, body: pack(USER) });
      if (r.ok) { userRev = r.headers.get('X-Rev') || ''; return true; }
      userRev = null;
      if (r.status !== 409) throw new Error(r.status);
    }
    throw new Error('список всё время меняется');
  } catch (e) {
    status(e.message === '413' ? 'Шаблоны не сохранились: вместе они больше 20 МБ. Удалите лишние или уменьшите свои картинки' : 'Шаблоны не сохранились: ' + why(e), true);
    userRev = null; await loadUser(); // show what is really saved
    return false;
  }
}
// What a change had to do differently because the saved list is not the one this editor saw: {gone: p} the template was deleted elsewhere,
// {clash: p} its look was changed elsewhere too. Filled while the change is applied, read by whoever asked for it.
let userNotes = [];
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// base: the template as this editor saw it before the change (the change is p against base, put on top of what is saved now);
// undefined: a new template or an import, put as it is; null: bring back what was deleted, unless it is back already
const putUser = (p, at = 0, base) => () => {
  const i = USER.findIndex((x) => x.id === p.id), cur = USER[i];
  if (base) {
    if (!cur) { userNotes.push({ gone: p }); return; }
    const nameMine = p.name !== base.name, lookMine = !sameJson(p.settings, base.settings);
    const nameTheirs = cur.name !== base.name, lookTheirs = !sameJson(cur.settings, base.settings);
    if ((nameMine && nameTheirs && cur.name !== p.name) || (lookMine && lookTheirs && !sameJson(cur.settings, p.settings))) { userNotes.push({ clash: p }); return; }
    USER[i] = { ...cur, name: nameMine ? uniqName(p.name, p.id) : cur.name, settings: lookMine ? p.settings : cur.settings };
    return;
  }
  if (base === null && cur) return;
  p.name = uniqName(p.name, p.id);
  if (i >= 0) USER[i] = p; else USER.splice(Math.min(at, USER.length), 0, p);
};
// only what is still as this editor saw it goes: a template renamed or restyled elsewhere since stays ({kept: it})
const dropUser = (...seen) => () => {
  USER = USER.filter((x) => {
    const p = seen.find((q) => q.id === x.id);
    if (!p) return true;
    if (p.name === x.name && sameJson(p.settings, x.settings)) return false;
    userNotes.push({ kept: x });
    return true;
  });
};
const snapshot = () => cleanSettings(S);

const drawer = document.createElement('div');
drawer.id = 'drawer'; drawer.className = 'drawer'; drawer.setAttribute('role', 'dialog'); drawer.setAttribute('aria-label', 'Шаблоны');
drawer.innerHTML = `<h3>Шаблоны <small><kbd>Esc</kbd> закрывает</small><span class="dact"><button type="button" id="pImp">${ico('in')}Импорт</button><button type="button" id="pExp">${ico('out')}Экспорт</button></span></h3>
  <h4>Мои</h4><div class="pgrid" id="pmine"></div>
  <h4>Готовые</h4><div class="pgrid" id="pbuilt"></div>
  <div class="snack" role="status" hidden><span></span><button type="button">Отменить</button></div>
  <input type="file" id="pFile" accept=".json,application/json" hidden>`;
document.body.appendChild(drawer);
const pmine = drawer.querySelector('#pmine'), pbuilt = drawer.querySelector('#pbuilt'), snack = drawer.querySelector('.snack');
// the wheel scrolls a strip sideways while it has somewhere to go; after that the drawer scrolls as usual
for (const strip of [pmine, pbuilt]) strip.addEventListener('wheel', (e) => {
  const was = strip.scrollLeft;
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) strip.scrollLeft += e.deltaY * (e.deltaMode ? 40 : 1);
  if (strip.scrollLeft !== was) e.preventDefault();
}, { passive: false });
const presetBtn = document.getElementById('presetBtn');

let snackTimer = 0;
function note(text, undo, stay, label = 'Отменить') {
  clearTimeout(snackTimer);
  snack.hidden = false; snack.firstChild.textContent = text;
  const b = snack.querySelector('button'); b.hidden = !undo; b.textContent = label; b.onclick = () => { undo(); snack.hidden = true; };
  if (!stay) snackTimer = setTimeout(() => { snack.hidden = true; }, 7000);
}
let hoverShown = false;
function endTryOn() {
  clearTimeout(tryTimer);
  if (hoverShown) { hoverShown = false; swapLook(); }
}
drawer.addEventListener('mouseleave', endTryOn);
drawer.addEventListener('focusout', (e) => { if (!drawer.contains(e.relatedTarget)) endTryOn(); });
function pcard(p, mine) {
  const w = document.createElement('div'); w.className = 'pc'; w.dataset.id = p.id;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'pcard';
  b.innerHTML = styleIcon(p.settings, .8) + '<span class="nm"></span>'; b.lastChild.textContent = p.name;
  // the tip repeats the name only when the card cuts it
  b.onpointerover = () => { const nm = b.querySelector('.nm'); delete b.dataset.tip; if (nm && nm.scrollWidth > nm.clientWidth) b.title = p.name; else b.removeAttribute('title'); };
  b.onclick = () => { clearTimeout(tryTimer); hoverShown = false; usePreset(p.id); closeDrawer(); };
  // a look to try: the preview takes it after a pause, the settings stay as they are
  const look = () => { hoverShown = true; swapLook(() => tryOn({ ...p.settings, ...Object.fromEntries(OWN_KEYS.filter((k) => k in S).map((k) => [k, S[k]])) })); };
  tryOnHover(b, look, 350);
  b.onfocus = () => { b.onpointerover(); tryLater(look, 350); };
  b.onblur = () => clearTimeout(tryTimer);
  w.append(b);
  if (mine) {
    const acts = document.createElement('span'); acts.className = 'acts'; acts.id = `acts-${p.id}`; acts.setAttribute('popover', '');
    const more = document.createElement('button'); more.type = 'button'; more.className = 'more'; more.textContent = '⋯';
    more.setAttribute('aria-label', `Действия: ${p.name}`); more.setAttribute('popovertarget', acts.id);
    for (const [n, label, fn] of [['save', 'Обновить нынешним видом', () => updateUser(p)], ['pen', 'Переименовать', () => renameStart(w, p)], ['out', 'Экспортировать', () => download(shared([p]), `tunatoast-${p.name}`)], ['del', 'Удалить', () => removeUser(p)]]) {
      const x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', `${label}: ${p.name}`); x.innerHTML = ico(n) + label;
      x.onclick = () => { acts.hidePopover?.(); fn(); }; acts.append(x);
    }
    acts.addEventListener('toggle', (e) => {
      if (e.newState !== 'open') return;
      const r = more.getBoundingClientRect(), h = acts.offsetHeight;
      acts.style.left = Math.max(8, Math.min(r.right - acts.offsetWidth, innerWidth - acts.offsetWidth - 8)) + 'px';
      acts.style.top = Math.max(8, r.bottom + h + 4 > innerHeight ? r.top - h - 4 : r.bottom + 4) + 'px';
      acts.firstChild.focus();
    });
    acts.addEventListener('keydown', (e) => arrowStep(e, acts));
    w.append(more, acts);
  }
  return w;
}
function renderDrawer() {
  pbuilt.replaceChildren(...TOAST_PRESETS.map((p) => pcard(p, false)));
  const tiles = USER.map((p) => pcard(p, true));
  const add = document.createElement('button'); add.type = 'button'; add.className = 'pcard padd';
  add.innerHTML = '<span class="plus">' + ico('plus') + '</span><span class="nm">Сохранить как шаблон</span>'; add.onclick = saveFormOpen;
  pmine.replaceChildren(add, ...tiles);
  if (!USER.length) { const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'Настройте вид тоста и сохраните: он появится здесь рядом с готовыми.'; pmine.append(h); }
  syncPresetBtn();
}
function syncPresetBtn() {
  const all = ALL();
  const cur = all.find((p) => p.id === S.preset) || all.find((p) => sameSettings(p.settings, S));
  const base = !cur && all.find((p) => p.id === LASTBASE);
  presetBtn.querySelector('.pw').outerHTML = styleIcon(cur ? cur.settings : S, .34);
  document.getElementById('presetName').textContent = cur ? cur.name : 'Свой';
  // a tip only when it adds something: the base of an edited look, or a name the button cuts
  const nameBox = document.getElementById('presetName');
  delete presetBtn.dataset.tip;
  if (base) presetBtn.title = `Свой, на основе «${base.name}»`;
  else if (nameBox.scrollWidth > nameBox.clientWidth) presetBtn.title = cur ? cur.name : 'Свой';
  else presetBtn.removeAttribute('title');
  for (const c of drawer.querySelectorAll('.pc')) { c.classList.toggle('mod', !!base && c.dataset.id === base.id); c.firstChild.setAttribute('aria-pressed', String(!!cur && c.dataset.id === cur.id)); }
  const add = pmine.querySelector('.padd .pw'); if (add) add.outerHTML = styleIcon(S, .8);
}
// save form: a wide tile in place of the "save" tile
function saveFormOpen() {
  const old = pmine.querySelector('.sform'); if (old) { old.querySelector('input').focus(); return; }
  const all = ALL(), cur = all.find((p) => p.id === S.preset) || all.find((p) => sameSettings(p.settings, S));
  const base = cur ? null : USER.find((p) => p.id === LASTBASE);
  const f = document.createElement('form'); f.className = 'pcard sform';
  f.innerHTML = styleIcon(S, .72) + `<span class="fc"><label>Название<input maxlength="40" autocomplete="off" spellcheck="false"></label><span class="row"><button class="primary" type="submit">Сохранить</button>${base ? '<button type="button" class="upd"></button>' : ''}<button type="button" class="cx">Отмена</button></span></span>`;
  const inp = f.querySelector('input'); inp.value = uniqName(base ? base.name + ' (копия)' : cur ? cur.name + ' (копия)' : 'Мой стиль');
  if (base) f.querySelector('.upd').textContent = `Обновить «${base.name.length > 14 ? base.name.slice(0, 13) + '…' : base.name}»`;
  pmine.querySelector('.padd').after(f);
  pmine.querySelector('.padd').hidden = true;
  const close = () => { f.remove(); pmine.querySelector('.padd').hidden = false; };
  f.onsubmit = async (e) => { e.preventDefault(); const p = { id: uid(), name: uniqName(inp.value), settings: snapshot() }; close(); await commit(p, `Сохранено: «${p.name}»`); };
  if (base) f.querySelector('.upd').onclick = async () => { close(); await commit({ ...base, settings: snapshot() }, `Обновлено: «${base.name}»`, undefined, base); };
  f.querySelector('.cx').onclick = () => { close(); pmine.querySelector('.padd').focus(); };
  inp.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); f.querySelector('.cx').click(); } };
  f.cancel = close;
  inp.focus(); inp.select();
}
// the change met a list that moved on: say what was done instead (nothing is overwritten silently)
async function userNotice(notes) {
  const n = notes[0];
  if (n.gone) note(`«${n.gone.name}» удалён в другом окне, ваши правки не записаны.`, () => saveCopy({ ...n.gone, id: uid() }, (c) => `Сохранено копией «${c.name}».`), true, 'Сохранить копией');
  else await saveCopy({ ...n.clash, id: uid() }, (c) => `«${n.clash.name}» изменён и в другом окне: там оставлено как есть, ваш вариант сохранён копией «${c.name}».`);
}
// the work that did not get into the list: it is called saved only when it is, and can be tried again
async function saveCopy(p, said) {
  if (await changeUser(putUser(p))) note(said(p), null, true);
  else note(`Копия «${p.name}» не сохранилась: ваш вариант пока только здесь.`, () => saveCopy(p, said), true, 'Сохранить копией');
}
async function commit(p, msg, undo, base) {
  const ok = await changeUser(putUser(p, 0, base));
  const notes = userNotes;
  if (ok && notes.length) { await userNotice(notes); return; }
  if (ok) { S.preset = p.id; setBase(p.id); refresh(); note(msg, undo); if (!dirty) save(); } // a template is the current look now; unsaved edits stay off air until «Применить в OBS»
  pmine.querySelector(`.pc[data-id="${p.id}"] .pcard`)?.focus({ preventScroll: true });
}
function renameStart(w, p) {
  const nm = w.querySelector('.nm'), inp = document.createElement('input'); inp.className = 'nm rn'; inp.value = p.name; inp.maxLength = 40; inp.setAttribute('aria-label', 'Название');
  nm.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const end = async (ok) => { if (done) return; done = true; const name = inp.value.trim(); if (ok && name && name !== p.name) await renameUser(p, name); renderDrawer(); pmine.querySelector(`.pc[data-id="${p.id}"] .more`)?.focus({ preventScroll: true }); };
  inp.onkeydown = (e) => { if (e.key === 'Enter') end(true); else if (e.key === 'Escape') { e.stopPropagation(); end(false); } };
  inp.onblur = () => end(true);
}
async function renameUser(p, name) {
  if (!(await changeUser(putUser({ ...p, name }, 0, p)))) return;
  const n = userNotes[0];
  if (n?.gone) note(`«${p.name}» удалён в другом окне, переименовывать нечего.`);
  else if (n?.clash) note(`«${p.name}» уже переименован в другом окне: ваше имя «${name}» не записано.`);
}
async function updateUser(p) {
  const mine = { ...p, settings: snapshot() };
  // the undo is a change against what this write made: a rename or a look changed elsewhere since is not overwritten
  await commit(mine, `Обновлено: «${p.name}»`, async () => {
    if (!(await changeUser(putUser({ ...p }, 0, mine)))) return;
    if (userNotes.length) note(`«${p.name}» уже изменён или удалён в другом окне: отмена не применена.`);
  }, p);
}
async function removeUser(p) {
  const i = USER.indexOf(p); if (i < 0) return;
  if (!(await changeUser(dropUser(p)))) return;
  const k = userNotes[0]?.kept;
  if (k) note(`«${k.name}» изменён в другом окне и не удалён. Если всё же нужно, нажмите «Удалить» ещё раз.`);
  else note(`Удалено: «${p.name}»`, () => changeUser(putUser(p, i, null)), true);
}
function download(text, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name.replace(/[^\p{L}\p{N}._ -]+/gu, '_') + '.json'; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
// The library has to fit what the server takes (20 MB) and what the drawer builds without a pause: about a millisecond a card
// (measured: 800 cards import in 0.6 s, 3000 in 3.2 s), so 500 is far more than anybody keeps and still instant.
const LIB_MAX_BYTES = 20 * 1024 * 1024 - 256 * 1024, LIB_MAX_COUNT = 500;
const mb = (n) => (n / 1048576).toFixed(1).replace('.', ',');
async function importFile(file) {
  if (!file) return;
  if (file.size > 20 * 1024 * 1024) return note('Файл слишком большой для шаблонов');
  try {
    const j = JSON.parse(await file.text());
    let list = Array.isArray(j) ? j : j && j.presets ? j.presets : j && typeof j === 'object' && ('bg' in j || 'side' in j || 'position' in j) ? [{ name: file.name.replace(/\.json$/i, ''), settings: j }] : [];
    list = list.filter((x) => x && typeof x === 'object' && x.settings && typeof x.settings === 'object');
    if (!list.length) return note('В файле нет шаблонов');
    // what would be saved is counted before anything is built or changed: the number of cards, then the bytes, one entry at a time
    const have = USER.length, haveBytes = new Blob([pack(USER)]).size;
    if (have + list.length > LIB_MAX_COUNT) return note(`Не помещается: в файле ${list.length}, у вас уже ${have}, всего можно ${LIB_MAX_COUNT}. Ничего не изменено.`);
    const added = []; let bytes = haveBytes;
    for (const x of list) {
      const p = { id: uid(), name: String(x.name || 'Импорт'), settings: cleanSettings(x.settings) };
      bytes += new TextEncoder().encode(JSON.stringify(p, null, 1)).length + 8;
      if (bytes > LIB_MAX_BYTES) return note(`Не помещается: после ${added.length} из ${list.length} библиотека дошла бы до ${mb(LIB_MAX_BYTES)} МБ (сейчас занято ${mb(haveBytes)}). Ничего не изменено.`);
      added.push(p);
    }
    const given = added.map((p) => p.name);
    const add = () => { // the list may be newer than the one counted above: names and both limits are taken against it
      const name = namer(USER.map((p) => p.name));
      added.forEach((p, i) => { p.name = name(given[i]); });
      const next = [...[...added].reverse(), ...USER];
      if (next.length > LIB_MAX_COUNT || new Blob([pack(next)]).size > LIB_MAX_BYTES) {
        note(`Не помещается: пока читался файл, список пополнился в другом окне (теперь ${USER.length}). Ничего не изменено.`);
        renderDrawer(); return false;
      }
      USER = next;
    };
    const undo = async () => {
      if (await changeUser(dropUser(...added)) && userNotes.length) note(`Отменено не всё: изменённые с тех пор шаблоны оставлены (${userNotes.length}).`);
    };
    if (await changeUser(add)) note(`Добавлено шаблонов: ${added.length}`, undo);
  } catch { note('Не удалось прочитать файл: это не JSON'); }
}
drawer.querySelector('#pImp').onclick = () => drawer.querySelector('#pFile').click();
drawer.querySelector('#pFile').onchange = (e) => { importFile(e.target.files[0]); e.target.value = ''; };
drawer.querySelector('#pExp').onclick = () => (USER.length ? download(shared(USER), 'tunatoast-presets') : note('Пока нечего экспортировать: сохраните свой шаблон'));
drawer.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); drawer.classList.add('drop'); } });
drawer.addEventListener('dragleave', (e) => { if (!drawer.contains(e.relatedTarget)) drawer.classList.remove('drop'); });
drawer.addEventListener('drop', (e) => { e.preventDefault(); drawer.classList.remove('drop'); importFile(e.dataTransfer.files[0]); });

let drawerFrom = presetBtn; // the button that opened the drawer: it hangs there and gets the focus back
const drawerAnchor = () => (drawerFrom.getClientRects().length ? drawerFrom : presetBtn);
function placeDrawer() {
  const r = drawerAnchor().getBoundingClientRect(), room = document.documentElement.clientWidth, st = drawer.style;
  const below = innerHeight - r.bottom - 14, above = r.top - 14, up = below < 320 && above > below;
  st.maxWidth = room - 16 + 'px';
  st.maxHeight = Math.max(160, Math.min(560, up ? above : below)) + 'px';
  st.left = Math.max(8, Math.min(r.left, room - drawer.offsetWidth - 8)) + 'px';
  st.top = up ? 'auto' : Math.max(8, Math.min(r.bottom + 6, innerHeight - drawer.offsetHeight - 8)) + 'px';
  st.bottom = up ? Math.max(8, innerHeight - r.top + 6) + 'px' : 'auto';
}
addEventListener('resize', () => { if (drawer.classList.contains('open')) placeDrawer(); });
addEventListener('scroll', (e) => { if (drawer.classList.contains('open') && !drawer.contains(e.target)) placeDrawer(); }, true);
function openDrawer(from = presetBtn) { drawerFrom.setAttribute('aria-expanded', 'false'); drawerFrom = from; syncPresetBtn(); placeDrawer(); drawer.classList.add('open'); from.setAttribute('aria-expanded', 'true'); const at = drawer.querySelector('.pcard[aria-pressed=true]') || pbuilt.querySelector('.pcard'); at.focus({ preventScroll: true }); at.scrollIntoView({ block: 'nearest', inline: 'center' }); }
function closeDrawer(back = true) { if (!drawer.classList.contains('open')) return; drawer.querySelectorAll('.acts').forEach((m) => m.hidePopover?.()); pmine.querySelector('.sform')?.cancel(); drawer.classList.remove('open'); drawerFrom.setAttribute('aria-expanded', 'false'); endTryOn(); if (back) drawerAnchor().focus(); }
presetBtn.onclick = () => (drawer.classList.contains('open') && drawerFrom === presetBtn ? closeDrawer() : openDrawer());
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.querySelector('input:focus') && !e.target.closest?.('.acts')) closeDrawer(); }, true); // Esc in a card's menu closes the menu only
document.addEventListener('pointerdown', (e) => { if (drawer.classList.contains('open') && !drawer.contains(e.target) && !presetBtn.contains(e.target) && !drawerFrom.contains(e.target)) closeDrawer(false); });

// ---- templates
for (const p of TOAST_PRESETS) presetSel.add(new Option(p.name, p.id));
presetSel.add(new Option('Свой', ''));
renderDrawer();

function usePreset(id) {
  const p = ALL().find((x) => x.id === id) || TOAST_PRESETS[0];
  const had = 'bg' in S; // a first run has nothing to keep
  if (had) { pushHistory(UNDO); REDO.length = 0; lastSet = { keys: '', at: 0 }; updateUndoBtns(); }
  const own = had ? Object.fromEntries(OWN_KEYS.filter((k) => k in S).map((k) => [k, S[k]])) : {};
  S = { ...p.settings, ...own, preset: p.id };
  setBase(p.id);
  refresh();
  if (!had) push(); // the first run: nothing on view yet
  if (had) draftChanged();
  swapLook();
}
// Swap the two samples together when trying a template.
let swapTurn = 0;
async function swapLook(show = () => push()) {
  const turn = ++swapTurn;
  stopEntries();
  for (const f of [frame, qrFrame]) {
    f.style.transition = reducedMotion.matches ? '' : 'opacity .14s ease-out';
    f.style.opacity = reducedMotion.matches ? '' : '0';
  }
  if (reducedMotion.matches) return show();
  // the fade starts with the next frame, not now: wait for its end itself (a hidden tab draws no frames, so not forever)
  const fades = [frame, qrFrame].flatMap((f) => f.getAnimations()).filter((a) => a.transitionProperty === 'opacity');
  await Promise.race([Promise.allSettled(fades.map((a) => a.finished)), new Promise((r) => setTimeout(r, 400))]);
  if (turn !== swapTurn) return;
  show();
  for (const f of [frame, qrFrame]) f.style.opacity = '';
}

