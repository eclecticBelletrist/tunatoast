loadToastFont('Golos Text'); // the editor's own font: before, it came only with the list of fonts and changed the look midway

// ---- Просто / Всё: the simple mode keeps three sections and the main controls in them
// opened from the dock in OBS: «Просто», whatever was chosen last time (the choice stays)
const FROM_DOCK = new URLSearchParams(location.search).has('dock');
let EXPERT = !FROM_DOCK && store.get('tunatoast:expert') === '1';
const SIMPLE_SECTIONS = ['Когда показывать', 'QR-карточка'];
const SIMPLE_KEYS = new Set(['cardStyle', 'showMode', 'showSec', 'dimOpacity', 'hideOnPause',
  'cardSource', 'cardLink', 'cardTitle', 'cardText', 'cardSide', 'cardQR', 'cardShowSec', 'cardEvery', 'cardWithToast']);
for (const sec of SECTIONS) {
  const isCard = sec.title === 'QR-карточка', w = sec.when;
  const mine = () => !EXPERT || isCard === (FOCUS === 'card'); // the switch Тост / QR-карточка
  if (!SIMPLE_SECTIONS.includes(sec.title)) { sec.when = (s) => EXPERT && mine() && (!w || w(s)); continue; }
  sec.when = (s) => mine() && (!w || w(s));
  // conditional notes are help for what is on screen; fixed notes and the other controls are for «Всё»
  for (const r of sec.rows) for (const c of Array.isArray(r) ? r : [r]) {
    if (!(SIMPLE_KEYS.has(c.key) || c.t === 'frame' || (c.t === 'note' && c.when))) c.adv = true;
  }
}
const simple = () => !EXPERT;
const STEPS = [
  { title: '1. Шаблон', fixed: true, when: simple, rows: [{ t: 'note', text: 'Задаёт весь вид сразу.' }] },
  { title: '2. Откуда выезжает', fixed: true, when: simple, rows: [
  { t: 'frame' },
  ...SIDE_ROWS,
  { t: 'seg', key: 'anchor', label: 'Положение в источнике', opts: PLACES, when: placeOnly },
  ] },
  { title: '4. Внешний вид', fixed: true, when: simple, rows: [
  { t: 'range', key: 'size', cap: 'Размер', label: 'Размер плашки целиком', ...limits('size'), step: 0.05 },
  [{ t: 'flip', label: 'Обложка', read: (s) => s.media === 'cover', write: (on) => ({ media: on ? 'cover' : 'none' }) },
   { t: 'flip', label: 'Полоса прогресса', read: (s) => s.progress !== 'none', write: (on) => ({ progress: !on ? 'none' : baseOf().settings.progress !== 'none' ? baseOf().settings.progress : 'inline' }) }],
  num('width', 'Ширина', 'width', 4, 'px', { word: 'Ширина' }),
  { t: 'font', key: 'tFont', also: ['aFont'], cap: 'Шрифт названия и исполнителя' },
  [num('titleSize', 'Размер названия', 'Название', 1, 'px'), num('artistSize', 'Размер исполнителя', 'Исполнитель', 1, 'px')],
  [{ t: 'color', key: 'textColor', label: 'Цвет названия' }, { t: 'color', key: 'subColor', label: 'Цвет исполнителя' }],
  [{ t: 'color', key: 'accent', label: 'Акцентный цвет' },
   { t: 'color', key: 'bgColor', label: 'Цвет заливки', when: (s) => !dyn(s) && s.bg !== 'none' }],
] },
];
const inspector = document.getElementById('inspector');
const [pickStep, placeStep, lookStep] = STEPS.map(section);
const applyBar = make('div', 'applybar');
const applyBtn = button('primary'); applyBtn.textContent = 'Применить в OBS'; applyBtn.onclick = () => save();
const applyStatus = make('div');
applyStatus.setAttribute('aria-hidden', 'true');
applyBar.append(applyStatus, applyBtn);
const pickBtn = button('ghost', 'Выбрать шаблон');
pickBtn.setAttribute('aria-haspopup', 'dialog');
pickBtn.onclick = () => (drawer.classList.contains('open') && drawerFrom === pickBtn ? closeDrawer() : openDrawer(pickBtn));
pickStep.append(pickBtn);
const built = SECTIONS.map(section), whenAt = SECTIONS.findIndex((x) => x.title === 'Когда показывать');
inspector.append(pickStep, placeStep, ...built);
built[whenAt].after(lookStep);
built[whenAt].classList.add('step');
inspector.append(applyBar);
const whenTitle = built[whenAt].querySelector('h2');
const focusBar = make('div', 'focus', `<div class="seg" role="group" aria-label="Что настраивать">
  <button type="button" data-focus="toast">${svg('frame')}Тост</button><button type="button" data-focus="card">${svg('qr')}QR-карточка</button></div>`);
document.getElementById('inspector').prepend(focusBar);
// search: sections that have the words in a title, a label or a hint stay; the rest go
const find = Object.assign(make('input', 'find'), { type: 'search', placeholder: 'Найти настройку: тень, шрифт, курсив…', ariaLabel: 'Найти настройку' });
focusBar.append(find);
// the words that were found get a soft mark; a match that is only in a tooltip marks its control instead
function markFound(q) {
  const ranges = [];
  for (const el of document.querySelectorAll('#inspector .found')) el.classList.remove('found');
  if (q) for (const sec of document.querySelectorAll('#inspector .sec:not(.nomatch)')) {
    const walk = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.parentElement.closest('.pop')) continue;
      const text = n.data.toLowerCase();
      for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length)) { const r = new Range(); r.setStart(n, at); r.setEnd(n, at + q.length); ranges.push(r); }
    }
    for (const el of sec.querySelectorAll('[title],[data-tip],[aria-label]')) if (!el.closest('.pop, .reset') && tipOf(el).includes(q) && !el.textContent.toLowerCase().includes(q)) (el.closest('.row > *') || el).classList.add('found');
  }
  if (window.Highlight && CSS.highlights) CSS.highlights.set('find', new Highlight(...ranges));
}
const tipOf = (el) => [el.title, el.dataset.tip, el.getAttribute('aria-label')].filter(Boolean).join(' ').toLowerCase();
// hidden by a `when` or a missing layer, up to (not including) the section
const shownIn = (el, sec) => { for (let e = el; e && e !== sec; e = e.parentElement) if (e.hidden) return false; return true; };
function visibleText(sec) {
  const walk = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT), out = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement.closest('.pop, .menu, .hidhit') && shownIn(n.parentElement, sec)) out.push(n.data);
  return out.join(' ').toLowerCase();
}
const choices = (c) => {
  if (c.t === 'check') return [[true, 'включено'], [false, 'выключено']];
  if (c.pick || !(c.opts || c.groups) || !['seg', 'select', 'cards'].includes(c.t)) return [];
  const opts = c.opts || Object.assign({}, ...c.groups.map((g) => g[1]));
  return Object.entries(opts).map(([v, o]) => [typed(c.key, v), Array.isArray(o) ? o[1] : o.label || o]);
};
// what has to change for a hidden field to appear: found by trying each choice of the other controls on its `when`
function condition(f, sec) {
  const box = f.node.closest('.layer');
  if (box?.hidden) return `добавьте «${box.dataset.layer}» кнопкой +`;
  if (!f.when) return 'в других настройках раздела';
  for (const o of FIELDS) {
    if (o === f || !o.name) continue;
    const hit = choices(o.c).filter(([v]) => f.when({ ...S, [o.c.key]: v }));
    if (hit.length) return `«${o.name}»: ${hit.map(([, label]) => label).join(' или ')}`;
  }
  return sec.querySelector('h2').textContent === 'QR-карточка' ? 'при других настройках карточки' : 'при сочетании других настроек';
}
const nohit = make('div', 'nohit');
nohit.hidden = true;
nohit.setAttribute('role', 'status');
focusBar.after(nohit);
let order = null; // the sections as built, while the search has them sorted
function search(sort = false) {
  const q = EXPERT ? find.value.trim().toLowerCase() : '';
  const insp = document.getElementById('inspector');
  for (const e of insp.querySelectorAll('.hidhit')) e.remove();
  const rank = new Map(), secs = [...insp.querySelectorAll('.sec')];
  for (const sec of secs) {
    let score = q ? -1 : 0;
    if (q) {
      const hidden = FIELDS.filter((f) => f.name && sec.contains(f.node) && !shownIn(f.node, sec) && `${f.name} ${f.c.label || ''}`.toLowerCase().includes(q));
      if (visibleText(sec).includes(q)) score = 2;
      else if ([...sec.querySelectorAll('[title],[data-tip],[aria-label]')].some((e) => !e.closest('.pop, .reset') && shownIn(e, sec) && tipOf(e).includes(q))) score = 1;
      else if (hidden.length) score = 0;
      for (const f of hidden.slice(0, 3)) sec.append(make('p', 'note hidhit', `«${f.name}» скрыт. Появится: ${condition(f, sec)}`));
      if (hidden.length > 3) sec.append(make('p', 'note hidhit', `Ещё скрытых совпадений: ${hidden.length - 3}`));
    }
    rank.set(sec, score);
    sec.classList.toggle('nomatch', score < 0);
    sec.toggleAttribute('data-search', !!q);
    const head = sec.querySelector('.sec-head[role=button]');
    if (head) head.setAttribute('aria-expanded', String(!!q || !sec.hasAttribute('data-folded')));
  }
  // move the nodes (not CSS order), so Tab follows what is seen; only while typing in the search, a refresh never moves them
  if (sort) {
    if (q) { order ||= secs; insp.append(...[...order].sort((a, b) => rank.get(b) - rank.get(a))); }
    else if (order) { insp.append(...order, applyBar); order = null; }
  }
  markFound(q);
  emptyState(q, rank);
  if (sort && q) {
    for (const sec of insp.querySelectorAll('.sec:not(.nomatch):not([hidden])')) {
      const match = FIELDS.find(f => sec.contains(f.node) && f.node.getClientRects().length &&
        [f.name, f.c.label, f.node.dataset.tip, visibleText(f.node)].some(t => t?.toLowerCase().includes(q)));
      const target = match?.node || sec.querySelector('.found, .hidhit');
      if (target) { target.scrollIntoView({block:'center', inline:'nearest'}); break; }
    }
  }
}
function emptyState(q, rank) {
  const here = [...rank].some(([sec, n]) => n >= 0 && !sec.hidden);
  nohit.hidden = !q || here;
  if (nohit.hidden) { nohit.replaceChildren(); return; }
  const other = FOCUS === 'card' ? 'toast' : 'card', was = FOCUS, names = { toast: 'Тост', card: 'QR-карточка' };
  FOCUS = other;
  const there = built.filter((sec, i) => rank.get(sec) >= 0 && (!SECTIONS[i].when || SECTIONS[i].when(S))).length;
  FOCUS = was;
  const clear = button('ghost', 'Очистить поиск');
  clear.onclick = () => { find.value = ''; search(true); find.focus(); };
  const p = make('p');
  p.textContent = `На вкладке «${names[FOCUS]}» по запросу «${find.value.trim()}» ничего не найдено`;
  nohit.replaceChildren(p, clear);
  if (there) {
    const go = button('ghost', '');
    go.textContent = `Показать в «${names[other]}» (${there})`;
    go.onclick = () => { setFocus(other); find.focus(); };
    nohit.append(go);
  }
}
find.oninput = () => {
  const insp = document.getElementById('inspector');
  insp.scrollTop = 0; if (insp.getBoundingClientRect().top < 0) insp.scrollIntoView(); // a narrow window scrolls the page instead
  search(true);
};
afterRefresh = () => { if (find.value.trim() || order) search(); };
// the pinned search must not cover the field that gets the keyboard focus, in either direction
document.getElementById('inspector').addEventListener('focusin', (e) => {
  if (focusBar.contains(e.target) || !focusBar.offsetHeight || !e.target.matches(':focus-visible')) return;
  const under = focusBar.getBoundingClientRect().bottom + 4 - e.target.getBoundingClientRect().top;
  if (under <= 0) return;
  if (matchMedia('(max-width: 1035px)').matches) scrollBy(0, -under); else e.currentTarget.scrollTop -= under;
});
new ResizeObserver(() => {
  const h = focusBar.offsetHeight + 'px';
  document.getElementById('inspector').style.scrollPaddingTop = h;
  document.documentElement.style.scrollPaddingTop = h;
}).observe(focusBar);
function showFocus() {
  for (const b of focusBar.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.focus === FOCUS));
  focusBar.classList.toggle('off', !EXPERT);
  focusBar.title = EXPERT ? '' : 'Переключатель есть в режиме «Всё». В «Просто» все главные настройки сразу перед глазами';
}
for (const b of focusBar.querySelectorAll('button')) b.onclick = () => {
  if (!EXPERT) return;
  setFocus(b.dataset.focus);
};
// each tab of «Всё» keeps its own scroll position; a first visit starts at the top
const scrolls = {};
function setFocus(v) {
  const insp = document.getElementById('inspector'), narrow = matchMedia('(max-width: 1035px)').matches;
  const swap = v !== FOCUS && !document.body.classList.contains('simple'); // the inspector shows «Всё» right now
  const top = insp.getBoundingClientRect().top;
  if (swap) scrolls[FOCUS] = narrow ? Math.max(0, -top) : insp.scrollTop;
  FOCUS = v; store.set('tunatoast:focus', v);
  showFocus(); refresh(); fitStage();
  if (EXPERT && find.value.trim()) search(true);
  else if (swap) {
    if (!narrow) insp.scrollTop = scrolls[v] || 0;
    else if (top < 0) scrollBy(0, insp.getBoundingClientRect().top + (scrolls[v] || 0));
  }
}
const modeButtons = document.querySelectorAll('[data-expert]');
const showMode = () => { whenTitle.textContent = (EXPERT ? '' : '3. ') + 'Когда показывать'; document.body.classList.toggle('simple', !EXPERT); showFocus(); fitStage(); for (const b of modeButtons) b.setAttribute('aria-pressed', String((b.dataset.expert === '1') === EXPERT)); };
for (const b of modeButtons) b.onclick = () => {
  EXPERT = b.dataset.expert === '1';
  if (EXPERT && lastSide && !find.value.trim()) setFocus(lastSide); // the settings just edited stay in view
  store.set('tunatoast:expert', EXPERT ? '1' : '0');
  showMode(); refresh();
  search(true); // «Просто» drops the filter but keeps the text for «Всё»
};
showMode();

// ---- health: is Spotify found, is the toast in OBS alive; and a newer version, once a day
const UPDATE_REPO = ''; // 'owner/tunatoast' once the project is published
// the lamps are kept between polls: a node is made again only when its kind changes (a button when there is help to open), so the focus on it stays
const lamps = {};
let healthBusy = false;
function lamp(h, key, cls, text, tip, act) {
  let e = lamps[key];
  if (!e || e.isConnected === false || !!e.onclick !== !!act) { // new, or button <-> text
    const n = act ? button(cls) : make('span', cls);
    if (e && e.isConnected) { const had = document.activeElement === e; e.replaceWith(n); if (had && act) n.focus(); } else h.append(n);
    e = lamps[key] = n; n.onclick = act || null;
  }
  if (e.className !== cls) e.className = cls;
  if (e.textContent !== text) e.textContent = text;
  if ((e.title || '') !== (tip || '')) e.title = tip || '';
  if (act) e.onclick = act;
}
async function health() {
  const h = document.getElementById('health');
  if (!SERVED) { h.innerHTML = '<span class="err">Это файл, OBS настроек не увидит. Откройте <a href="http://127.0.0.1:8787/">http://127.0.0.1:8787/</a></span>'; return; }
  if (healthBusy) return; // a slow answer must not meet the next one
  healthBusy = true;
  try {
    const r = await fetch('/api/now', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error('http ' + r.status);
    const now = await r.json();
    const spice = now.source === 'spicetify', ago = now.toastAgoMs;
    const toastOk = ago >= 0 && ago < 6000;
    const had = !!(LIVE.links && LIVE.links[S.cardSource]), was = LIVE.known;
    LIVE.known = true; LIVE.links = now.links || null;
    const heard = [toastOk, now.cardAgoMs >= 0 && now.cardAgoMs < 6000, !!now.scriptOk];
    if (heard.join() !== [LIVE.heard, LIVE.card.heard, LIVE.script].join()) { [LIVE.heard, LIVE.card.heard, LIVE.script] = heard; if (loaded) refresh(); }
    if (now.place || now.cardPlace) send({ type: 'place', value: now.place, card: now.cardPlace }); // the preview answers with what «Авто» makes of it
    if (loaded && (!was || had !== !!(LIVE.links && LIVE.links[S.cardSource]))) refresh(); // the notes about the link follow what plays (before the settings are in, the load does it)
    if (lamps.down) { lamps.down.remove(); delete lamps.down; }
    lamp(h, 'player', spice || now.player ? 'ok' : 'err', spice ? 'Spotify (Spicetify)' : now.player ? 'Spotify' : 'Запустите Spotify',
      spice || now.player ? '' : 'Запустите приложение Spotify и включите любой трек. Веб-плеер в браузере не подходит');
    lamp(h, 'toast', toastOk ? 'ok' : 'warn', toastOk ? 'Тост в OBS' : 'Нет тоста в OBS: помощь',
      toastOk ? '' : 'Добавьте тост в сцену кнопкой в скрипте tunatoast.lua и проверьте, что источник включён. Нажмите, чтобы увидеть, как добавить вручную', toastOk ? null : () => srcToggle(true));
    if (LIVE.card.heard) lamp(h, 'card', 'ok', 'Карточка в OBS', '');
    else if (lamps.card) { lamps.card.remove(); delete lamps.card; } // not everybody has one: nothing to warn of
    checkUpdate(now.version);
  } catch {
    // the server does not answer: the old lamps would lie, so they go; the one line stays while it is so
    for (const k of ['player', 'toast', 'card']) if (lamps[k]) { lamps[k].remove(); delete lamps[k]; }
    if (!lamps.down) { lamps.down = make('span', 'err', 'Сервер не отвечает: перезапустите OBS (или start.cmd)'); h.append(lamps.down); }
  } finally { healthBusy = false; }
}
let updateBusy = false;
async function checkUpdate(version) {
  if (!UPDATE_REPO || !version || updateBusy) return; // no repository, no request; one at a time
  const day = 86400000, hour = 3600000, last = +store.get('tunatoast:updateAt') || 0;
  const wait = +store.get('tunatoast:updateWait') || day; // a day after a good answer, an hour after a bad one
  let latest = store.get('tunatoast:latest') || '';
  if (Date.now() - last > wait) {
    updateBusy = true;
    try {
      const r = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('http ' + r.status);
      const tag = String((await r.json()).tag_name || '').replace(/^v/, '');
      if (!/^\d+(\.\d+){0,2}$/.test(tag)) throw new Error('bad tag');
      latest = tag; store.set('tunatoast:latest', latest); store.set('tunatoast:updateWait', String(day));
    } catch { store.set('tunatoast:updateWait', String(hour)); } // the next try in an hour, not in three seconds
    finally { store.set('tunatoast:updateAt', String(Date.now())); updateBusy = false; }
  }
  const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  const u = document.getElementById('update');
  if (latest && /^\d+(\.\d+){0,2}$/.test(latest) && newer(latest, version)) {
    u.hidden = false; u.textContent = `Есть версия ${latest}`; u.href = `https://github.com/${UPDATE_REPO}/releases/latest`;
  }
}
health();
setInterval(health, 3000);
// the preview takes what is left of the column, so only the inspector scrolls
const canvasEl = document.querySelector('.canvas');
const relayout = new ResizeObserver(fitStage);
for (const e of [canvasEl, ...canvasEl.children]) if (e !== stageWindow) relayout.observe(e);
// ---- one editor at a time: a newly opened one greys out the others of this browser
let asleep = false, dirty = false;
addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('tunatoast-editor') : null;
const nap = Object.assign(document.createElement('div'), { id: 'nap', hidden: true });
nap.setAttribute('role', 'alertdialog'); nap.setAttribute('aria-label', 'Редактор открыт в другой вкладке');
nap.innerHTML = '<p>Редактор открыт в другой вкладке</p><button type="button" class="primary">Работать здесь</button>';
document.body.append(nap);
function setAsleep(on) {
  asleep = on; nap.hidden = !on;
  if (on && conflict.open) { conflictWaits = true; conflictFocus = conflict.contains(document.activeElement) ? document.activeElement : null; conflict.close(); }
  if (on && J.box.open) J.box.close();
  for (const e of document.body.children) if (e !== nap) e.inert = on;
  if (on) nap.querySelector('button').focus();
  else if (conflictWaits) { conflictWaits = false; showConflict(); conflictFocus?.focus(); }
}
nap.querySelector('button').onclick = async () => {
  if (!dirty && !conflictWaits) return location.reload(); // pick up what the other tab saved
  setAsleep(false); tabs.postMessage('claim'); userRev = null; await loadUser(); // the draft keeps the settings revision it grew from: a newer one is a conflict
};
if (tabs) { tabs.onmessage = (e) => { if (e.data === 'claim') setAsleep(true); }; tabs.postMessage('claim'); }

const ready = [frame, qrFrame].map(f => f.contentDocument?.readyState === 'complete' && f.contentWindow.location.href !== 'about:blank'
  ? Promise.resolve() : new Promise(resolve => f.addEventListener('load', resolve, { once: true })));
frame.addEventListener('load', push);
qrFrame.addEventListener('load', push);
// the toast of the splash flies to the one in the preview while the editor appears around it; everything can be used at once
function reveal() {
  document.documentElement.classList.remove('opening');
  const splash = document.querySelector('.splash'), to = document.getElementById('toastEntry').getBoundingClientRect(), still = reducedMotion.matches || !to.width;
  const fade = (e, from, to, duration, delay = 0) => e.animate({ opacity: [from, to] }, { duration, delay, easing: 'ease-out', fill: 'both' });
  const shown = [...document.querySelectorAll('.top, .app')].map((e) => fade(e, 0, 1, still ? 150 : 300));
  if (!still) {
    for (const e of splash.children) fade(e, 1, 0, 240); // its words are gone before it lands, so that they do not lie on the real ones
    shown.push(fade(frame, 0, 1, 60, 280));
    splash.animate({ transform: `translate(${to.x + to.width / 2 - innerWidth / 2}px, ${to.y + to.height / 2 - innerHeight / 2}px) scale(${to.width / splash.offsetWidth}, ${to.height / splash.offsetHeight})` }, { duration: 360, easing: 'cubic-bezier(.3, 0, .1, 1)', fill: 'forwards' });
  }
  fade(splash, 1, 0, 150, still ? 0 : 320).onfinish = () => { splash.remove(); for (const x of shown) x.cancel(); openedNow(); };
}
const settled = Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1000))]); // the editor's own font changes the widths
Promise.all([...ready, load(), settled]).then(() => {
  for (const source of [frame, qrFrame]) {
    const doc = source.contentDocument;
    const style = doc.createElement('style');
    style.textContent = `
      @media (prefers-reduced-motion: reduce) {
        .toast, .card, .toast *, .card *, ::before, ::after { animation: none !important; transition: none !important; }
        .toast:not(.show), .card:not(.show) { opacity: 0 !important; transform: var(--at) !important; filter: var(--fx) !important; clip-path: none !important;
          transition: opacity var(--exit) ease-in, visibility 0s linear var(--exit) !important; }
        .toast.show, .card.show { transition: opacity var(--enter) ease-out !important; }
        .toast, .card { --exit: 120ms !important; --enter: 150ms !important; } /* cycle() in toast.html waits by these */
        .toast { --at: var(--pose); } .card { --at: translate(var(--over, 0px), var(--aside, 0px)) var(--base) var(--pose); }
      }`;
    doc.head.append(style);
  }
  push();
  send({ type: 'cmd', cmd: 'card.show' });
  requestAnimationFrame(() => requestAnimationFrame(reveal)); // the preview has drawn them
});
loadUser();
