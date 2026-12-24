const qrFrame = document.getElementById('qrPreview');
const frame = document.getElementById('preview');
const stage = document.getElementById('stage');
const presetSel = document.getElementById('preset');
let statusTimer = 0, statusVersion = 0;
const status = (t, error = false, short = '') => {
  const box = document.getElementById('status');
  box.textContent = t;
  if (t.startsWith('Есть несохранённые') && !t.includes('остановлена')) box.dataset.short = 'Не сохранено';
  else if (t.startsWith('Сохранено, ')) box.dataset.short = 'Сохранено';
  else if (short) box.dataset.short = short;
  else delete box.dataset.short;
  box.tabIndex = t ? 0 : -1; // focus or a click shows the whole text
  box.classList.toggle('err', error);
  statusVersion++;
  applyStatus.textContent = t;
  applyStatus.classList.toggle('err', error);
  clearTimeout(statusTimer); // news goes after a while; a problem or unsaved edits stay
  if (t.startsWith('Сохранено, ')) statusTimer = setTimeout(() => status(''), 6000);
};
document.getElementById('status').onkeydown = (e) => { if (e.key === 'Escape') e.currentTarget.blur(); };
const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
// text with key names in it («Ctrl+S»): the keys are drawn as keys
function keys(to, text) { text.split(/((?:Ctrl|Shift|Alt)(?:\+(?:Shift|Alt|[A-Z0-9]))*|Esc|Enter)/).forEach((x, i) => to.append(i % 2 ? make('kbd', '', x) : x)); }
const button = (cls, html, label) => { const b = make('button', cls, html); b.type = 'button'; if (label) { b.title = label; b.setAttribute('aria-label', label); } return b; };
// the shared start of every dropdown: a box with a button (its label, a chevron) that opens a list
const picker = (cls) => { const box = make('div', cls), current = button(null), name = make('span'); current.append(name); current.insertAdjacentHTML('beforeend', svg('chev')); return { box, current, name }; };
let S = {};
const views = []; // {node, when, sync}: everything refresh() updates

// Only the preview knows the actual background, including the cover palette.
let autoInk = { t: false, a: false };
addEventListener('message', (e) => {
  const m = e.data;
  if (e.source !== frame.contentWindow || m?.type !== 'ink' || (m.t === autoInk.t && m.a === autoInk.a)) return;
  autoInk = m;
  for (const v of views) if (v.node.matches('.ink-hint')) {
    v.node.parentElement.hidden = v.node.hidden = !v.when(S);
  }
});
let previewSettings = TOAST_DEFAULTS;
function send(msg) {
  if (['replay', 'rest', 'next', 'track', 'playing'].includes(msg.type)) stopEntries();
  if (msg.type === 'settings') {
    const next = TOAST_NORMALIZE(msg.settings);
    if (MOTION_KEYS.some(k => String(next[k]) !== String(previewSettings[k]))) stopEntries();
    if (!reducedMotion.matches && Object.keys(next).some(k =>
      (k.startsWith('idle') || k === 'cardIdle' || k === 'calm') && next[k] !== previewSettings[k])) {
      // Blend the previous pose into the running loop, including changes to speed and pivot.
      for (const [source, selector] of [[frame,'.idlebox'], [qrFrame,'.cin']]) {
        const node = source.contentDocument?.querySelector(selector);
        if (node) node.animate([{transform:getComputedStyle(node).transform, offset:0}], {duration:180, easing:'ease-out'});
      }
    }
    previewSettings = next;
  }
  frame.contentWindow.postMessage(msg.type === 'view' ? { type: 'view', value: 'toast' } : msg, '*');
  qrFrame.contentWindow.postMessage(msg.type === 'view' ? { type: 'view', value: 'card' } : msg.type === 'place' ? { type: 'place', value: msg.card } : msg, '*');
}
function push() { clearTimeout(tryTimer); send({ type: 'settings', settings: S }); send({ type: 'view' }); fitStage(); }
// try a value on the preview without keeping it
function tryOn(extra) { send({ type: 'settings', settings: { ...S, ...extra } }); }

// A look to try under the pointer: only when the mouse itself moves onto it (a wheel scrolls options under a still one).
// A heavy one may wait for the mouse to stay; push() puts the real settings back and drops a try that waits
let tryTimer = 0, mouseAt = '', mouseMoved = false;
document.addEventListener('pointermove', (e) => { const at = e.screenX + ',' + e.screenY; mouseMoved = at !== mouseAt; mouseAt = at; }, true);
function tryLater(fn, ms) { clearTimeout(tryTimer); tryTimer = setTimeout(fn, ms); }
function tryOnHover(b, fn, ms = 0) {
  let on = false;
  b.addEventListener('pointermove', () => { if (mouseMoved && !on) { on = true; if (ms) tryLater(fn, ms); else fn(); } });
  b.addEventListener('pointerleave', () => { if (on) clearTimeout(tryTimer); on = false; });
}

// changing how the card arrives or leaves plays the exit and the entrance once
const MOTION_KEYS = ['side', 'cardSide', 'exitTo', 'animation', 'animVariant', 'enterMs', 'exitMs', 'animDistance', 'animScale', 'animBlur', 'stagger',
  'enterCurve', 'exitCurve', 'enterBezier', 'exitBezier'];
let cycleTimer = 0;
function cycle(keys) {
  clearTimeout(cycleTimer);
  if (reducedMotion.matches) return;
  const only = keys.every(k => k === 'side' || k === 'exitTo') ? 'toastEntry' : keys.every(k => k === 'cardSide') ? 'cardEntry' : '';
  cycleTimer = setTimeout(() => replayEntries(only && document.getElementById(only)), 350);
}
// undo: a copy of the settings before each change; quick changes of one control make a single step
let lastSide = '';
const UNDO = [], REDO = []; let lastSet = { keys: '', at: 0 };
const HISTORY_MAX = 100; // snapshots (pictures inside make them heavy): one limit for field edits, template switches, undo and redo
const pushHistory = (list) => { list.push({ settings: structuredClone(S), base: LASTBASE }); if (list.length > HISTORY_MAX) list.shift(); };
function updateUndoBtns() { document.getElementById('undo').disabled = !UNDO.length; document.getElementById('redo').disabled = !REDO.length; }
function historyStep(keys) {
  const k = keys.sort().join(), now = Date.now();
  if (k !== lastSet.keys || now - lastSet.at > 900) { pushHistory(UNDO); REDO.length = 0; }
  lastSet = { keys: k, at: now };
  updateUndoBtns();
}
function stepHistory(from, to) {
  if (!from.length) return;
  pushHistory(to); const snapshot = from.pop(); S = snapshot.settings; setBase(snapshot.base); lastSet = { keys: '', at: 0 };
  refresh(); push(); draftChanged(); updateUndoBtns();
}
function set(values) {
  // the toast is pressed to the wall it comes from until its place is chosen apart
  if (values.side && !('anchor' in values) && S.anchor === S.side) values = { ...values, anchor: values.side };
  historyStep(Object.keys(values));
  if (!EXPERT) lastSide = Object.keys(values).some((k) => k.startsWith('card')) ? 'card' : 'toast';
  Object.assign(S, values);
  if (S.preset) setBase(S.preset);
  S.preset = '';
  refresh();
  push();
  draftChanged();
  if (Object.keys(values).join() === 'size') holdScale();
  const motion = Object.keys(values).filter(k => MOTION_KEYS.includes(k));
  if (motion.length) cycle(motion);
  // the preview follows the block being set up
  const keys = Object.keys(values), of = keys.some((k) => k.startsWith('card')) ? 'card' : keys.some((k) => ['anchor', 'side', 'width', 'size', 'media', 'progress', 'showMode', 'showSec'].includes(k)) ? 'toast' : '';
  if (of && of !== FOCUS) setFocus(of);
}
const set1 = (key, value) => set({ [key]: value });
const typed = (key, v) => (typeof TOAST_DEFAULTS[key] === 'number' ? +v : v);

// A dropdown under a button: closes on Escape, outside clicks and a second press. While it is
// open, leaving the list puts the real settings back on the preview.
// The list opens beside the inspector, level with its button, like a Figma popover, so it never
// covers the panel or stretches its scroll.
// ↑ ↓ Home End walk the buttons of a list or a menu; focus tries a value on the toast, Enter keeps it
function arrowStep(e, list) {
  if (!/^(ArrowUp|ArrowDown|Home|End)$/.test(e.key)) return;
  e.preventDefault();
  const all = [...list.querySelectorAll('button:not(.na)')].filter((b) => b.getClientRects().length);
  const i = all.indexOf(document.activeElement);
  const to = { Home: 0, End: all.length - 1, ArrowUp: i < 0 ? all.length - 1 : i - 1, ArrowDown: i + 1 }[e.key];
  all[Math.max(0, Math.min(all.length - 1, to))]?.focus();
}

function dropdown(box, trigger, list, onOpen) {
  trigger.setAttribute('aria-expanded', 'false');
  list.hidden = true;
  const place = (e) => {
    if (list.hidden || e?.target === list) return;
    const t = trigger.getBoundingClientRect(), m = 8, vh = document.documentElement.clientHeight, st = list.style;
    if (t.bottom < 0 || t.top > vh) { close(); return; }
    st.maxWidth = document.documentElement.clientWidth - 2 * m + 'px';
    st.maxHeight = Math.min(560, vh - 2 * m) + 'px';
    const side = box.closest('.inspector'); // the controls under the preview open theirs upwards
    st.left = Math.max(m, side ? side.getBoundingClientRect().left - m - list.offsetWidth : Math.min(t.left, document.documentElement.clientWidth - m - list.offsetWidth)) + 'px';
    st.top = Math.max(m, box.classList.contains('bgpick') ? Math.min(t.bottom + 6, vh - m - list.offsetHeight) : side ? Math.min(t.top - 5, vh - m - list.offsetHeight) : t.top - 4 - list.offsetHeight) + 'px';
  };
  const close = () => {
    if (list.hidden) return;
    list.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    removeEventListener('scroll', place, true);
    removeEventListener('resize', place);
    push();
  };
  trigger.onclick = () => {
    if (!list.hidden) { close(); return; }
    onOpen?.();
    list.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    place();
    addEventListener('scroll', place, true);
    addEventListener('resize', place);
    const on = list.querySelector('[aria-pressed=true]');
    if (on) list.scrollTop = on.offsetTop - (list.clientHeight - on.offsetHeight) / 2;
  };
  box.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !box.contains(e.relatedTarget)) close();
  });
  list.onmouseleave = () => push();
  document.addEventListener('click', (e) => { if (!box.contains(e.target)) close(); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !list.hidden) { close(); trigger.focus(); }
    if (!list.matches('.pop:not(.cpop)')) return; // the colour popover has sliders that use the arrows
    if (list.hidden) { // an arrow on the button opens the list on the current value
      if (!/^Arrow(Up|Down)$/.test(e.key)) return;
      e.preventDefault();
      trigger.click();
      (list.querySelector('[aria-pressed=true]') || list.querySelector('button'))?.focus();
    } else arrowStep(e, list);
  });
  return close;
}

// the weights a font really has, from its Google axis spec (system fonts: regular and bold)
function weightsOf(name) {
  const f = TOAST_FONTS.flatMap(([, l]) => l).find((x) => x.name === name);
  if (!f || f.g === undefined) return [400, 700];
  if (f.g === '') return [400];
  const spec = f.g.split('@')[1] || '';
  const range = spec.match(/(\d+)\.\.(\d+)/);
  if (range) return Object.keys(WEIGHT_NAMES).map(Number).filter((w) => w >= +range[1] && w <= +range[2]);
  return [...new Set(spec.split(';').map((p) => +p.split(',').pop()))].sort((a, b) => a - b);
}

// ---- controls: each returns [node, sync()]
// ---- colour maths and the recently used colours (kept in the browser)
function hexToRgb(x) { x = x.replace('#', ''); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); }
const rgbToHex = (r, g, b) => '#' + [r, g, b].map((n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0')).join('');
function hsvToRgb(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
  return [f(5), f(3), f(1)];
}
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx];
}
let RECENT = [];
try { RECENT = JSON.parse(store.get('tunatoast:recent') || '[]').filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 14); } catch { /* none yet */ }
function remember(x) {
  x = x.toLowerCase();
  RECENT = [x, ...RECENT.filter((y) => y !== x)].slice(0, 14);
  store.set('tunatoast:recent', JSON.stringify(RECENT));
}

const CONTROL = {
  // a number field; drag its icon sideways or use the arrow keys (Shift for ×10)
  num(c) {
    const keys = () => (typeof c.keys === 'function' ? c.keys() : c.keys || [c.key]);
    const scale = c.scale || 1;
    const box = make('div', 'num');
    if (c.label !== c.word && c.label !== c.icon) box.title = c.label; // a tip only when it says more than the visible word
    const k = make('span', I[c.icon] ? 'k' : 'k t', I[c.icon] ? svg(c.icon) : c.icon);
    if (c.turn) k.firstChild.style.transform = `rotate(${c.turn}deg)`;
    const input = make('input');
    Object.assign(input, { inputMode: 'decimal', spellcheck: false });
    input.setAttribute('aria-label', c.label);
    const unit = make('span', 'u', c.unit);
    box.append(k, input, unit);
    if (c.word) k.after(make('span', 'w', c.word));
    const now = () => S[keys()[0]];
    const show = (force) => {
      if (!force && document.activeElement === input) return;
      const v = now();
      const z = !!c.zero && v === 0;
      input.value = z ? c.zero : +(v * scale).toFixed(2);
      unit.hidden = z;
    };
    const put = (v) => {
      v = +Math.min(c.max, Math.max(c.min, Math.round(v / c.step) * c.step)).toFixed(4);
      set(Object.fromEntries(keys().map((x) => [x, v])));
    };
    input.onchange = () => {
      const v = parseFloat(input.value.replace(',', '.'));
      if (Number.isFinite(v)) put(v / scale);
      show(true);
    };
    input.onkeydown = (e) => {
      if (e.key === 'Enter') input.blur();
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      put(now() + (e.key === 'ArrowUp' ? 1 : -1) * c.step * (e.shiftKey ? 10 : 1));
      show(true);
    };
    // drag by the icon to change the value (a click in the field edits); Shift: ×10
    let moved = false;
    box.onpointerdown = (e) => {
      if (e.button !== 0 || (e.target === input && document.activeElement === input)) return;
      if (!e.target.closest('.k, .w')) return; // only the icon or the caption drags: the field is too easy to catch by accident
      const onInput = e.target === input, x0 = e.clientX, v0 = now();
      if (onInput) e.preventDefault(); // focus only if it turns out to be a click
      moved = false;
      box.setPointerCapture(e.pointerId);
      box.onpointermove = (m) => {
        const dx = m.clientX - x0;
        if (!moved && Math.abs(dx) < 4) return;
        moved = true;
        put(v0 + Math.round(dx / 2) * c.step * (m.shiftKey ? 10 : 1)); show(true);
      };
      box.onpointerup = box.onpointercancel = () => {
        box.onpointermove = box.onpointerup = box.onpointercancel = null;
        if (!moved && onInput) { input.focus(); input.select(); }
      };
    };
    box.onclick = (e) => { if (moved) { moved = false; return; } if (e.target === box || e.target === unit || e.target.closest?.('.k, .w')) input.focus(); };
    return [box, () => show()];
  },
  select(c) {
    const { box, current, name } = picker('pick small');
    current.setAttribute('aria-label', c.label);
    const list = make('div', 'pop');
    list.append(make('small', null, c.label));
    for (const [v, label] of Object.entries(c.opts)) {
      const b = button(null);
      b.dataset.v = v;
      b.append(make('span', null, label));
      b.onfocus = () => { if (!b.classList.contains('na')) tryOn({ [c.key]: typed(c.key, v) }); };
      tryOnHover(b, b.onfocus);
      b.onclick = () => { if (b.classList.contains('na')) return; close(); set1(c.key, typed(c.key, v)); };
      list.append(b);
    }
    const close = dropdown(box, current, list);
    box.append(current, list);
    return [box, () => {
      name.textContent = c.opts[S[c.key]] ?? S[c.key];
      current.setAttribute('aria-label', `${c.label}: ${name.textContent}`);
      for (const b of list.querySelectorAll('[data-v]')) {
        b.setAttribute('aria-pressed', b.dataset.v === String(S[c.key]));
        const why = c.off?.[b.dataset.v]?.(S) || '';
        b.classList.toggle('na', !!why);
        b.setAttribute('aria-disabled', !!why);
        b.hidden = c.key === 'cardIdle' && b.dataset.v === 'flip' && S.cardIdle !== 'flip';
        if (why) b.dataset.tip = why; else delete b.dataset.tip;
      }
    }];
  },
  // options are 'label' or [icon, label]; iconOnly keeps the label for the tooltip
  seg(c) {
    const box = make('div', 'seg');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', c.label);
    for (const [v, o] of Object.entries(c.opts)) {
      const [icon, label] = Array.isArray(o) ? o : [null, o];
      const b = button(null, icon ? svg(icon) : '', c.iconOnly ? label : null);
      if (!c.iconOnly) b.append(label);
      b.dataset.v = v;
      b.onclick = () => { if (!b.classList.contains('na')) set({ [c.key]: typed(c.key, v), ...c.brings?.(v, S) }); };
      box.append(b);
    }
    return [box, () => {
      for (const b of box.children) {
        b.setAttribute('aria-pressed', b.dataset.v === String(c.read ? c.read(S) : S[c.key]));
        const why = c.off?.[b.dataset.v]?.(S) || '';
        b.classList.toggle('na', !!why);
        b.setAttribute('aria-disabled', !!why);
        if (why) b.dataset.tip = why; else delete b.dataset.tip;
      }
    }];
  },
  flags(c) {
    const box = make('div', 'flags');
    for (const [key, [icon, label]] of Object.entries(c.opts)) {
      const b = button('icon-btn', svg(icon), label);
      b.dataset.k = key;
      b.onclick = () => set1(key, !S[key]);
      box.append(b);
    }
    return [box, () => { for (const b of box.children) b.setAttribute('aria-pressed', !!S[b.dataset.k]); }];
  },
  // quick sets of several values at once
  chips(c) {
    const box = make('div', 'chips');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', c.label);
    const items = c.opts.map(([label, values]) => {
      const b = button(null);
      b.textContent = label;
      b.onclick = () => set(values);
      tryOnHover(b, () => tryOn(values));
      box.append(b);
      return [b, values];
    });
    box.onmouseleave = () => push();
    return [box, () => { for (const [b, values] of items) b.setAttribute('aria-pressed', Object.entries(values).every(([k, v]) => S[k] === v)); }];
  },
  // a grid of previews; hovering one tries it on the toast at once
  cards(c) {
    const box = make('div');
    const buttons = [];
    for (const [group, opts] of c.groups) {
      if (group) box.append(make('p', 'cap', group));
      const grid = make('div', 'cards');
      if (c.cols) grid.style.setProperty('--cols', c.cols);
      for (const [v, o] of Object.entries(opts)) {
        const b = button(null);
        b.dataset.v = v;
        const pv = make('span', 'pv' + (o.disc ? ' disc' : ''), o.icon ? svg(o.icon) : '');
        if (o.html) pv.innerHTML = o.html;
        if (o.bg) pv.style.background = o.bg;
        if (o.disc) pv.style.setProperty('--d', o.disc);
        if (o.mask) pv.style.webkitMask = 'linear-gradient(105deg, #000 5%, transparent 80%)';
        b.append(pv, o.label);
        const pick = () => (c.pick ? c.pick(v, S) : { [c.key]: v, ...c.brings?.(v, S) });
        b.onclick = () => { if (!b.classList.contains('na')) set(pick()); };
        if (c.hover !== false) tryOnHover(b, () => { if (!b.classList.contains('na')) tryOn(pick()); });
        b._o = o;
        grid.append(b);
        buttons.push(b);
      }
      if (c.hover !== false) grid.onmouseleave = () => push();
      box.append(grid);
    }
    return [box, () => {
      for (const b of buttons) {
        b.setAttribute('aria-pressed', b.dataset.v === (c.val ? c.val(S) : S[c.key]));
        b.hidden = c.key === 'idle' && b.dataset.v === 'flip' && S.idle !== 'flip';
        const why = b._o.off ? b._o.off(S) : '';
        b.classList.toggle('na', !!why);
        b.setAttribute('aria-disabled', !!why);
        if (why) b.dataset.tip = `${b._o.label}: ${why}`; else delete b.dataset.tip; // the name is already on the card
      }
    }];
  },
  color(c) {
    const readColor = c.read || (() => S[c.key]);
    const writeColor = c.write || ((x) => set1(c.key, x));
    const box = make('div', 'clr');
    const sw = make('button', 'sw'); sw.type = 'button'; sw.setAttribute('aria-label', c.label); sw.setAttribute('aria-haspopup', 'dialog');
    const hex = Object.assign(make('input', 'hex'), { maxLength: 7, spellcheck: false });
    hex.setAttribute('aria-label', c.label + ', код');
    const pop = make('div', 'pop cpop'); pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', c.label);
    pop.innerHTML = `<div class="sv" tabindex="-1"><i class="kn"></i>
      <input type="range" aria-label="Насыщенность" min="0" max="100">
      <input type="range" aria-label="Яркость" min="0" max="100"></div>
      <div class="row"><button type="button" class="eye" title="Пипетка: взять цвет с экрана" aria-label="Пипетка" hidden>${svg('pipette')}</button><div class="hue" tabindex="0" role="slider" aria-label="Оттенок" aria-valuemin="0" aria-valuemax="360"><i class="kn"></i></div></div>
      <div class="row"><span class="now"></span><label class="hexrow"><span>HEX</span><input maxlength="7" spellcheck="false" aria-label="Код цвета"></label></div>
      <h5>В этом стиле</h5><div class="sws" data-s="style"></div>
      <h5>Недавние</h5><div class="sws" data-s="recent"></div>`;
    const $q = (s) => pop.querySelector(s);
    const sv = $q('.sv'), hue = $q('.hue'), phex = $q('.hexrow input'), eye = $q('.eye');
    const [sat, value] = sv.querySelectorAll('input');
    const clearError = (input) => { input.setCustomValidity(''); input.removeAttribute('aria-invalid'); };
    let h = 0, s = 0, v = 0, drag = false; // the picker keeps its own hue and saturation: grey and black have none to read back
    const toHex = () => rgbToHex(...hsvToRgb(h, s, v));
    const draw = () => {
      const hx = toHex();
      pop.style.setProperty('--v', hx); pop.style.setProperty('--h', h);
      sv.style.setProperty('--h', h);
      const k = sv.firstChild, kh = hue.firstChild;
      k.style.left = s * 100 + '%'; k.style.top = (1 - v) * 100 + '%'; k.style.setProperty('--k', hx);
      kh.style.left = h / 360 * 100 + '%'; kh.style.setProperty('--k', `hsl(${h} 100% 50%)`);
      hue.setAttribute('aria-valuenow', Math.round(h));
      sat.value = Math.round(s * 100); value.value = Math.round(v * 100);
      const active = document.activeElement;
      sv.dataset.value = active === sat || active === value ? active.getAttribute('aria-label') + ' ' + active.value + '%' : '';
      if (active !== phex && !phex.hasAttribute('aria-invalid')) phex.value = hx.slice(1);
    };
    const apply = () => { clearError(phex); clearError(hex); draw(); writeColor(toHex()); };
    for (const input of [sat, value]) {
      input.onfocus = draw;
      input.oninput = () => {
        if (input === sat) s = +sat.value / 100; else v = +value.value / 100;
        apply();
      };
      input.onchange = () => remember(toHex());
    }
    const fromHex = (x) => { [h, s, v] = rgbToHsv(...hexToRgb(x)); };
    const dragOn = (el, move) => {
      el.onpointerdown = (e) => { if (e.button) return; drag = true; try { el.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ } move(e); e.preventDefault(); el.focus({ preventScroll: true }); };
      el.onpointermove = (e) => { if (drag) move(e); };
      el.onpointerup = el.onpointercancel = () => { if (drag) { drag = false; remember(toHex()); } };
    };
    const clamp01 = (x) => Math.max(0, Math.min(1, x));
    dragOn(sv, (e) => { const r = sv.getBoundingClientRect(); s = clamp01((e.clientX - r.left) / r.width); v = 1 - clamp01((e.clientY - r.top) / r.height); apply(); });
    dragOn(hue, (e) => { const r = hue.getBoundingClientRect(); h = clamp01((e.clientX - r.left) / r.width) * 360; apply(); });
    sv.onkeydown = (e) => {
      if (e.target !== sv) return;
      const d = (e.shiftKey ? 10 : 1) / 100, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[e.key];
      if (!m) return; e.preventDefault(); s = clamp01(s + m[0]); v = clamp01(v + m[1]); apply(); remember(toHex());
    };
    hue.onkeydown = (e) => {
      const d = e.shiftKey ? 10 : 1, m = { ArrowLeft: -d, ArrowDown: -d, ArrowRight: d, ArrowUp: d }[e.key];
      if (m === undefined) return; e.preventDefault(); h = (h + m + 360) % 360; apply(); remember(toHex());
    };
    const commitHex = (inp) => {
      let x = '#' + inp.value.trim().replace(/^#/, '');
      if (/^#[0-9a-f]{3}$/i.test(x)) x = '#' + [...x.slice(1)].map((y) => y + y).join('');
      if (!/^#[0-9a-f]{6}$/i.test(x)) {
        inp.setAttribute('aria-invalid', 'true');
        inp.setCustomValidity('Введите 3 или 6 символов HEX, например FF8800');
        inp.reportValidity();
        return;
      }
      clearError(hex); clearError(phex);
      x = x.toLowerCase(); fromHex(x); draw(); writeColor(x); remember(x);
      inp.value = readColor().slice(1);
    };
    for (const input of [phex, hex]) {
      input.oninput = () => clearError(input);
      input.onchange = () => commitHex(input);
      input.onkeydown = (e) => { if (e.key === 'Enter') input.blur(); };
    }
    if (window.EyeDropper) {
      eye.hidden = false;
      eye.onclick = async () => { try { const r = await new EyeDropper().open(); fromHex(r.sRGBHex); apply(); remember(toHex()); } catch { /* cancelled */ } };
    }
    const swatches = (where, list, empty) => {
      const el = $q(`[data-s=${where}]`); el.replaceChildren();
      for (const x of list) {
        const b = make('button'); b.type = 'button'; b.style.setProperty('--v', x); b.title = x.toUpperCase(); b.setAttribute('aria-label', x.toUpperCase());
        b.onclick = () => { fromHex(x); apply(); remember(x); };
        el.append(b);
      }
      if (!list.length) el.append(Object.assign(make('em'), { textContent: empty }));
    };
    const close = dropdown(box, sw, pop, () => {
      fromHex(readColor()); draw();
      const used = {};
      for (const k in S) if (k !== c.key && typeof S[k] === 'string' && /^#[0-9a-f]{6}$/i.test(S[k])) used[S[k].toLowerCase()] = (used[S[k].toLowerCase()] || 0) + 1;
      swatches('style', Object.keys(used).sort((a, b) => used[b] - used[a]).slice(0, 18), 'Других цветов нет');
      swatches('recent', RECENT, 'Выбранные цвета появятся здесь');
    });
    pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); sw.focus(); } });
    box.append(sw, hex, pop);
    const sync = () => {
      const x = readColor();
      if (sw.style.getPropertyValue('--v') !== x) { clearError(hex); clearError(phex); }
      sw.style.setProperty('--v', x);
      if (document.activeElement !== hex && !hex.hasAttribute('aria-invalid')) hex.value = x.slice(1);
      if (!drag && rgbToHex(...hsvToRgb(h, s, v)) !== x) { fromHex(x); }
      if (!pop.hidden) draw();
    };
    return [box, sync];
  },
  text(c) {
    const box = make('div', 'txtin');
    const input = make('input');
    input.setAttribute('aria-label', c.label);
    input.placeholder = c.label;
    input.oninput = () => set1(c.key, input.value);
    box.append(input);
    let eye = null;
    if (c.eye) { // like a layer in Figma: the eye hides the text, a crossed eye means hidden
      eye = button('icon-btn', '', 'Показать или скрыть: ' + c.label);
      eye.onclick = () => set1(c.eye, !S[c.eye]);
      box.append(eye);
    }
    return [box, () => {
      if (input.value !== S[c.key]) input.value = S[c.key];
      if (eye) {
        const on = S[c.eye] !== false;
        eye.innerHTML = svg(on ? 'eye' : 'eyeOff');
        eye.setAttribute('aria-pressed', String(!on));
        box.classList.toggle('hid', !on);
      }
    }];
  },
  // a number as a slider, in percent
  range(c) {
    const box = make('div', 'slider');
    const input = Object.assign(make('input'), { type: 'range', min: c.min, max: c.max, step: c.step, ariaLabel: c.label });
    const out = make('output');
    input.oninput = () => set1(c.key, +input.value);
    box.append(input, out);
    return [box, () => { input.value = S[c.key]; out.textContent = Math.round(S[c.key] * 100) + '%'; input.setAttribute('aria-valuetext', out.textContent); }];
  },
  // a checkbox over a setting that is not a flag: on(s) says what to write
  flip(c) {
    const box = make('label', 'check');
    const input = Object.assign(make('input'), { type: 'checkbox' });
    input.onchange = () => set(c.write(input.checked));
    box.append(input, c.label);
    return [box, () => { input.checked = c.read(S); }];
  },
  check(c) {
    const box = make('label', 'check');
    const input = Object.assign(make('input'), { type: 'checkbox' });
    input.onchange = () => set1(c.key, input.checked);
    box.append(input, c.label);
    return [box, () => { input.checked = S[c.key]; }];
  },
  // kinds: (none) caption · head — group heading · tip / warn — callout with an icon. **bold** marks the key words
  // text may be a function of the settings: the note is then filled again on every refresh
  note(c) {
    const p = make('p', 'note' + (c.kind ? ' ' + c.kind : ''));
    if (c.go === 'textContrast') p.classList.add('ink-hint');
    const fill = () => {
      const text = typeof c.text === 'function' ? c.text(S) : c.text;
      const bold = (to, t) => t.split('**').forEach((x, i) => { if (i % 2) to.append(Object.assign(make('b'), { textContent: x })); else keys(to, x); });
      p.textContent = '';
      if (c.kind === 'tip' || c.kind === 'warn') {
        p.innerHTML = svg(c.kind === 'tip' ? 'info' : 'alert');
        const span = make('span'); bold(span, text); p.append(span);
        if (c.go) { const b = button('golink'); b.textContent = 'К настройке'; b.onclick = () => goTo(c.go); span.append(b); }
      } else if (c.kind === 'head') p.textContent = text;
      else bold(p, text);
    };
    fill();
    return [p, typeof c.text === 'function' ? fill : () => {}];
  },
  // the variants of the chosen entrance family; the list is rebuilt when the family changes
  variant() {
    const box = make('div', 'seg');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Вариант появления');
    let fam = null;
    return [box, () => {
      if (fam !== S.animation) {
        fam = S.animation;
        box.textContent = '';
        for (const [v, label] of Object.entries(TOAST_ANIMS[fam].variants)) {
          const b = button(null, '');
          b.textContent = label;
          b.dataset.v = v;
          b.onclick = () => set({ animVariant: v, ...curveFor(S.animation, v) });
          box.append(b);
        }
      }
      for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.v === S.animVariant);
    }];
  },
  tiles(c) {
    const box = make('div');
    const grid = make('div', 'tiles');
    const cap = make('p', 'note');
    for (const [v, [title, glyph]] of Object.entries(c.opts)) {
      const b = button(null, glyph, title);
      b.dataset.v = v;
      b.onclick = () => set1(c.key, v);
      grid.append(b);
    }
    box.append(grid, cap);
    cap.style.marginTop = '6px';
    return [box, () => {
      for (const b of grid.children) b.setAttribute('aria-pressed', b.dataset.v === S[c.key]);
      cap.textContent = c.opts[S[c.key]][0];
    }];
  },
  sep(c) {
    const box = make('div', 'sepbox');
    const [field, syncField] = CONTROL.text({ key: c.key, label: c.label });
    field.querySelector('input').maxLength = 6;
    const picks = make('div', 'picks');
    for (const p of c.picks) {
      const b = button(null);
      b.textContent = p;
      b.onclick = () => set1(c.key, p);
      picks.append(b);
    }
    box.append(field, picks);
    return [box, () => {
      syncField();
      for (const b of picks.children) b.setAttribute('aria-pressed', b.textContent === S[c.key]);
    }];
  },
  font(c) {
    const { box, current, name } = picker('pick font');
    const list = make('div', 'pop fonts');
    for (const [group, fonts] of TOAST_FONTS) {
      list.append(Object.assign(make('small'), { textContent: group }));
      for (const font of fonts) {
        const b = button(null);
        b.dataset.font = font.name;
        b.style.fontFamily = `'${font.name}', 'Golos Text', sans-serif`;
        b.append(make('span', null, font.name), make('span', 'm', 'Сейчас играет'));
        b.lastChild.style.fontFamily = 'inherit';
        const both = (v) => Object.fromEntries([c.key, ...(c.also || [])].map((k) => [k, v]));
        b.onfocus = () => tryOn(both(font.name));
        tryOnHover(b, b.onfocus);
        b.onclick = () => { close(); set(both(font.name)); };
        list.append(b);
      }
    }
    const close = dropdown(box, current, list, () => { for (const font of TOAST_FONTS.flatMap(([, l]) => l)) loadToastFont(font.name); });
    box.append(current, list);
    return [box, () => {
      const font = S[c.key];
      loadToastFont(font);
      name.textContent = font;
      current.style.fontFamily = `'${font}', 'Golos Text', sans-serif`;
      current.setAttribute('aria-label', 'Шрифт: ' + font);
      for (const b of list.querySelectorAll('[data-font]')) b.setAttribute('aria-pressed', b.dataset.font === font);
    }];
  },
  // weights of the current font, each shown in itself; hovering one tries it on the toast
  weight(c) {
    const { box, current, name } = picker('pick small');
    const list = make('div', 'pop weights');
    let shownFor = '';
    const fill = () => {
      const font = S[c.font];
      const ws = weightsOf(font);
      if (!ws.includes(S[c.key])) ws.push(S[c.key]);
      shownFor = font + ws.join();
      list.replaceChildren(...ws.sort((a, b) => a - b).map((w) => {
        const b = button(null);
        b.dataset.w = w;
        b.style.font = `${w} 16px '${font}', 'Golos Text', sans-serif`;
        b.append(make('span', null, WEIGHT_NAMES[w] || w), make('span', 'm', String(w)));
        b.onfocus = () => tryOn({ [c.key]: w });
        tryOnHover(b, b.onfocus);
        b.onclick = () => { close(); set1(c.key, w); };
        b.setAttribute('aria-pressed', w === S[c.key]);
        return b;
      }));
    };
    const close = dropdown(box, current, list, fill);
    box.append(current, list);
    box.title = 'Насыщенность';
    return [box, () => {
      const w = S[c.key];
      name.textContent = WEIGHT_NAMES[w] || w;
      current.style.font = `${w} 13px '${S[c.font]}', 'Golos Text', sans-serif`;
      current.setAttribute('aria-label', 'Насыщенность: ' + (WEIGHT_NAMES[w] || w));
      if (!list.hidden && shownFor !== S[c.font] + weightsOf(S[c.font]).join()) fill();
    }];
  },
  // a velocity curve: a list with a thumbnail of each (hover runs a dot with it), and a graph
  // whose two handles bend a cubic-bezier
  curve(c) {
    const box = make('div');
    box.style.display = 'grid';
    box.style.gap = '8px';
    const row = make('div', 'curve-row');
    const { box: pick, current, name } = picker('pick small');
    const cThumb = make('span');
    cThumb.style.display = 'contents';
    current.prepend(cThumb);
    const list = make('div', 'pop curves');
    const items = [];
    for (const [group, curves] of TOAST_EASINGS) {
      list.append(make('small', null, group));
      for (const [id, label, note, curve] of curves) {
        const b = button(null, thumb(curve));
        b.dataset.id = id;
        const ball = make('span', 'ball', '<i></i>');
        b.append(make('span', null, label), ball);
        if (note) b.title = note;
        ball.dataset.curve = id;
        b.onfocus = () => tryOn({ [c.key]: id });
        tryOnHover(b, b.onfocus);
        b.onclick = () => { close(); set1(c.key, id); };
        list.append(b);
        items.push(b);
      }
    }
    const close = dropdown(pick, current, list);
    pick.append(current, list);
    row.append(pick);

    // the graph: x 0..1 → 20..220, y −0.5..1.5 → 190..10
    const G = [20, 10, 220, 190], LO = -0.5, HI = 1.5;
    const gx = (x) => G[0] + x * (G[2] - G[0]), gy = (y) => G[3] - (y - LO) / (HI - LO) * (G[3] - G[1]);
    const graph = make('div', 'graph');
    graph.innerHTML = `<svg viewBox="0 0 240 200" role="img" aria-label="${c.label}">
      <rect class="axis" x="${G[0]}" y="${gy(1)}" width="${G[2] - G[0]}" height="${gy(0) - gy(1)}"/>
      <line class="guide l1"/><line class="guide l2"/><path class="curve"/>
      <circle class="h" r="6" data-h="0"/><circle class="h" r="6" data-h="1"/></svg>
      <div class="foot"><code></code></div>
      <div class="foot"><span class="ball"><i></i></span><button type="button">${svg('play')}Проиграть</button></div>`;
    const gsvg = graph.querySelector('svg');
    const [h1, h2] = graph.querySelectorAll('.h');
    const code = graph.querySelector('code');
    const gball = graph.querySelector('.ball');
    graph.querySelector('.foot button').onclick = replayBoth;
    // the balls run all the time: the list's while it is open, the graph's always
    const lap = () => {
      if (!list.hidden) for (const bl of list.querySelectorAll('.ball')) roll(bl, toastEasing(bl.dataset.curve), 900);
      roll(gball, toastEasing(S[c.key], S[c.bez]), Math.min(1200, Math.max(500, S[c.ms] || 700)));
    };
    const lapTimer = setInterval(() => { if (!gsvg.isConnected) clearInterval(lapTimer); else lap(); }, 1600);
    setTimeout(lap, 60);
    for (const h of [h1, h2]) {
      h.onpointerdown = (e) => {
        e.preventDefault();
        h.setPointerCapture(e.pointerId);
        h.onpointermove = (m) => {
          const r = gsvg.getBoundingClientRect(), k = 240 / r.width;
          const x = Math.min(1, Math.max(0, ((m.clientX - r.left) * k - G[0]) / (G[2] - G[0])));
          const y = Math.min(HI, Math.max(LO, LO + (G[3] - (m.clientY - r.top) * k) / (G[3] - G[1]) * (HI - LO)));
          const cur = toastCurve(S[c.key], S[c.bez]);
          const b = Array.isArray(cur) ? [...cur] : [0.2, 0, 0, 1];
          b.splice(+h.dataset.h * 2, 2, +x.toFixed(2), +y.toFixed(2));
          set({ [c.key]: 'custom', [c.bez]: b });
        };
        h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; };
      };
    }
    // the same four numbers as the handles, typed: for the keyboard and for exact values (WCAG 2.1.1, 2.5.7). Only in «Всё»
    const nums = make('div', 'curvenum');
    nums.setAttribute('role', 'group'); nums.setAttribute('aria-label', c.label + ': числа');
    const fields = [['x₁', 'x первой точки', 0, 1], ['y₁', 'y первой точки', LO, HI], ['x₂', 'x второй точки', 0, 1], ['y₂', 'y второй точки', LO, HI]].map(([cap, what, lo, hi], i) => {
      const w = make('div', 'num'), k = make('span', 'k t', cap), inp = Object.assign(make('input'), { type: 'number', min: lo, max: hi, step: 0.01 });
      inp.setAttribute('aria-label', `${c.label}: ${what}, от ${lo} до ${hi}`);
      inp.onchange = () => {
        const v = parseFloat(inp.value);
        if (!isFinite(v)) { const cv = toastCurve(S[c.key], S[c.bez]); inp.value = Array.isArray(cv) ? cv[i] : ''; return; } // not a number: back to what it was
        const cur = toastCurve(S[c.key], S[c.bez]), b = Array.isArray(cur) ? [...cur] : [0.2, 0, 0, 1];
        b[i] = +Math.min(hi, Math.max(lo, v)).toFixed(2);
        inp.value = b[i]; // the held value, also while the field keeps focus
        set({ [c.key]: 'custom', [c.bez]: b });
      };
      w.append(k, inp); nums.append(w);
      return inp;
    });
    // the motion and its duration stay in sight; the graph and its numbers open on request
    const more = make('details', 'graphbox');
    more.append(Object.assign(make('summary'), { textContent: 'График и координаты' }), graph, nums);
    more.ontoggle = () => { if (more.open) lap(); };
    box.append(row, more);
    const sync = () => {
      const curve = toastCurve(S[c.key], S[c.bez]);
      nums.hidden = !EXPERT || !Array.isArray(curve);
      if (Array.isArray(curve)) fields.forEach((f, i) => { if (document.activeElement !== f) f.value = curve[i]; });
    };
    return [box, () => {
      sync();
      setTimeout(lap, 0);
      const id = S[c.key], curve = toastCurve(id, S[c.bez]);
      const found = TOAST_EASINGS.flatMap(([, l]) => l).find((e) => e[0] === id);
      name.textContent = found ? found[1] : 'Своя кривая';
      cThumb.innerHTML = thumb(curve);
      for (const b of items) b.setAttribute('aria-pressed', b.dataset.id === id);
      graph.querySelector('.curve').setAttribute('d', curvePath(curve, G, LO, HI));
      const bezier = Array.isArray(curve);
      for (const el of [h1, h2, ...graph.querySelectorAll('.guide')]) el.style.display = bezier ? '' : 'none';
      if (bezier) {
        const [x1, y1, x2, y2] = curve;
        Object.entries({ cx: gx(x1), cy: gy(y1) }).forEach(([a, v]) => h1.setAttribute(a, v));
        Object.entries({ cx: gx(x2), cy: gy(y2) }).forEach(([a, v]) => h2.setAttribute(a, v));
        const [l1, l2] = graph.querySelectorAll('.guide');
        Object.entries({ x1: gx(0), y1: gy(0), x2: gx(x1), y2: gy(y1) }).forEach(([a, v]) => l1.setAttribute(a, v));
        Object.entries({ x1: gx(1), y1: gy(1), x2: gx(x2), y2: gy(y2) }).forEach(([a, v]) => l2.setAttribute(a, v));
      }
      code.textContent = bezier ? `cubic-bezier(${curve.join(', ')})` : `пружина, затухание ζ ${curve.spring}`;
    }];
  },
  icons() {
    const box = make('div', 'icons');
    const buttons = [];
    for (const p of TOAST_ICONS) {
      const pack = make('div', 'pack');
      const row = make('div');
      for (const i of p.icons) {
        const b = button(null, i.svg);
        b.setAttribute('aria-label', `${i.name} (${p.name})`);
        b.dataset.v = i.id;
        b.onclick = () => set1('icon', i.id);
        row.append(b);
        buttons.push(b);
      }
      pack.append(Object.assign(make('small'), { textContent: `${p.name} · ${p.license}` }), row);
      box.append(pack);
    }
    const [own, syncOwn] = CONTROL.upload({ key: 'iconData', hint: 'Своя: SVG, PNG или GIF до 300 КБ', also: { icon: 'custom' } });
    const thumbBox = own.querySelector('.thumb');
    thumbBox.onclick = () => S.iconData && set1('icon', 'custom');
    box.append(own);
    return [box, () => {
      for (const b of buttons) b.setAttribute('aria-pressed', b.dataset.v === S.icon);
      thumbBox.style.boxShadow = S.icon === 'custom' ? 'inset 0 0 0 1px var(--sel)' : '';
      syncOwn();
    }];
  },
  // a picture from disk, kept in the settings as a data URL
  upload(c) {
    const box = make('div', 'upload');
    const file = Object.assign(make('input'), { type: 'file', accept: 'image/*', hidden: true });
    const load = button('load');
    load.textContent = 'Загрузить файл';
    const pic = make('span', 'thumb');
    const hint = make('span');
    hint.textContent = c.hint;
    load.onclick = () => file.click();
    file.onchange = () => {
      const f = file.files[0];
      file.value = '';
      if (!f) return;
      if (f.size > 300 * 1024) { status(`Файл ${Math.round(f.size / 1024)} КБ, нужно до 300 КБ`, true); return; }
      const r = new FileReader();
      r.onload = () => set({ ...c.also, [c.key]: r.result });
      r.readAsDataURL(f);
    };
    box.append(file, load, pic, hint);
    return [box, () => {
      const src = S[c.key];
      if (pic.firstChild?.src !== src) pic.replaceChildren(...(src ? [Object.assign(make('img'), { src, alt: '' })] : []));
    }];
  },
  // the frame of OBS in small: the source where it stands in the scene, the edge the toast comes from, and the movement itself
  // the picture of the stream with both sources where OBS has them; the one being set up is bright and plays its entrance
  frame({ card }) {
    const box = make('div', 'frame-map'), screen = make('div', 'screen'), text = make('p'), of = card ? LIVE.card : LIVE, key = card ? 'cardSide' : 'side';
    const [other, mine] = [!card, card].map((qr) => { const source = make('div', 'source'), plate = make('div', qr ? 'plate qr' : 'plate'); source.append(plate); screen.append(source); return { qr, source, plate }; });
    other.source.classList.add('other');
    const plate = mine.plate;
    const edges = Object.keys(WALLS).map((w) => { // for the mouse: the same choice as the words below, which the keyboard has
      const b = button('wall');
      b.dataset.w = w; b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
      b.onclick = () => set1(!card && placeOnly(S) ? 'anchor' : key, w); // a movement without a side: the wall it stands at
      screen.append(b);
      return b;
    });
    box.append(screen, text);
    const W = 176, none = () => !card && !!sideUnavailable(S);
    let shown = '', running = null;
    const play = () => {
      running?.cancel();
      if (reducedMotion.matches || sideUnavailable(S)) return;
      const { wall: side, on } = of.aim, goes = ['slide', 'rise', 'drop'].includes(S.animation), wall = !goes ? '' : isFall(S) && !softNow(S, of) ? 't' : side, soft = !fromEdge(S, of), x = wall === 'l' ? -1 : wall === 'r' ? 1 : 0, y = wall === 't' ? -1 : wall === 'b' ? 1 : 0;
      const at = (n, o) => ({ transform: `translate(${x * n}px, ${y * n}px)`, opacity: o });
      const far = soft ? 10 : (x ? plate.offsetWidth : plate.offsetHeight) + 14, hidden = at(far, soft ? 0 : 1), rest = at(0, 1);
      running = plate.animate([
        { ...hidden, easing: 'cubic-bezier(.2, .8, .2, 1)' }, { ...rest, offset: .2 }, { ...rest, offset: .55, easing: 'ease-in' },
        { ...(on ? at(-16, 0) : hidden), offset: .7 }, { ...at(0, 0), offset: .701 }, { ...at(0, 0), offset: .85, easing: 'ease-out' }, rest,
      ], 3000);
    };
    screen.onpointerenter = () => { if (running?.playState !== 'running') play(); };
    // Where one source and what is drawn in it stand, in the pixels of the little frame. Not in the scene: an example at the chosen side, the toast below, the card above
    const put = ({ qr, source, plate }) => {
      const { place: p, aim: { wall, at } } = qr ? LIVE.card : LIVE, z = qr ? 1 : S.size;
      const [w, h] = p?.w ? [p.w, p.h] : qr ? CARD_BOX : toastBox(S), full = p ? [p.l + w + p.r, p.t + h + p.b] : [1920, 1080], k = W / full[0];
      const [left, top] = p ? [p.l, p.t] : [wall === 'l' ? 0 : wall === 'r' ? full[0] - w : (full[0] - w) / 2, wall === 't' ? 0 : wall === 'b' ? full[1] - h : qr ? 90 : full[1] - h - 90];
      Object.assign(source.style, { left: left * k + 'px', top: top * k + 'px', width: w * k + 'px', height: h * k + 'px' });
      const [x, y, pw, ph] = plateAt({ w, h }, qr ? LIVE.card.size : LIVE.size.map((v) => v * z), at, PAD * z), both = qr && S.cardSide === 'auto' && stackNow(S);
      Object.assign(plate.style, { left: (x + (both?.fits ? both.over : 0)) * k + 'px', top: (y + (both?.fits ? both.aside : 0)) * k + 'px', width: pw * k + 'px', height: ph * k + 'px' });
      return full[1] * k;
    };
    return [box, () => {
      screen.style.height = put(mine) + 'px';
      // the other one only where it really is: an example of it would be taken for its place
      other.source.hidden = !(card ? LIVE : LIVE.card).place;
      if (!other.source.hidden) put(other);
      const from = isFall(S) ? 't' : of.aim.wall;
      for (const b of edges) b.classList.toggle('on', !none() && !softNow(S, of) && b.dataset.w === from);
      text.innerHTML = sideNow(S, card);
      const now = [of.aim, S.animation, S.animVariant, S[key]].map((v) => JSON.stringify(v)).join();
      if (shown && shown !== now) play();
      shown = now;
    }];
  },
  // a sketch of the plate: drag a corner, or type its value; the cover inside shows the soft link
  corners() {
    const KEYS = ['rTL', 'rTR', 'rBR', 'rBL'];
    const NAMES = ['Левый верхний угол', 'Правый верхний угол', 'Правый нижний угол', 'Левый нижний угол'];
    const box = make('div', 'corners');
    const mini = make('div', 'mini');
    const media = make('div', 'mini-media');
    mini.append(media);
    mini.style.gridArea = 'mini';
    const H = 72, P = 9; // sketch height and padding
    const fields = KEYS.map((k, i) => {
      const [node, sync] = CONTROL.num({ keys: () => (S.cornersSplit ? [k] : KEYS), label: NAMES[i], icon: 'corner', turn: i * 90, min: 0, max: 100, step: 1, unit: '%' });
      node.style.gridArea = ['tl', 'tr', 'br', 'bl'][i];
      box.append(node);
      return sync;
    });
    const handles = KEYS.map((k, i) => {
      const h = make('span', 'hnd');
      h.onpointerdown = (e) => {
        e.preventDefault();
        h.setPointerCapture(e.pointerId);
        h.onpointermove = (m) => {
          const r = mini.getBoundingClientRect();
          const dx = i === 0 || i === 3 ? m.clientX - r.left : r.right - m.clientX;
          const dy = i < 2 ? m.clientY - r.top : r.bottom - m.clientY;
          // the handle is the centre of the corner's arc: its distance from the corner is the radius
          const v = Math.round(Math.min(100, Math.max(0, (dx + dy) / 2 / (Math.min(r.width, H) / 2) * 100)));
          set(Object.fromEntries((S.cornersSplit ? [k] : KEYS).map((x) => [x, v])));
        };
        h.onpointerup = h.onpointercancel = () => { h.onpointermove = null; };
      };
      mini.append(h);
      return h;
    });
    const tools = make('div', 'ctools');
    tools.style.gridArea = 'tools';
    const round = button('icon-btn', svg('round'), 'Скруглённые углы');
    const cut = button('icon-btn', svg('cut'), 'Срезанные углы');
    const link = button('icon-btn', svg('link'), 'Все углы одинаковые');
    const soft = button('soft', svg('soft') + '<span>Скруглять обложку как плашку</span>');
    round.onclick = () => set1('corner', 'round');
    cut.onclick = () => set1('corner', 'cut');
    link.onclick = () => set(S.cornersSplit ? { cornersSplit: false, rTR: S.rTL, rBR: S.rTL, rBL: S.rTL } : { cornersSplit: true });
    soft.onclick = () => set1('cornersSoft', !S.cornersSoft);
    tools.append(round, cut, make('span', 'div'), link, soft);
    box.append(mini, tools);

    const shape = (node, w, h, r) => {
      if (S.corner === 'cut') {
        const [a, b, c, d] = r;
        node.style.borderRadius = '0';
        node.style.clipPath = `polygon(${a}px 0, ${w - b}px 0, ${w}px ${b}px, ${w}px ${h - c}px, ${w - c}px ${h}px, ${d}px ${h}px, 0 ${h - d}px, 0 ${a}px)`;
      } else { node.style.clipPath = 'none'; node.style.borderRadius = r.map((x) => x + 'px').join(' '); }
    };
    // the same geometry as layoutShape() in toast.html
    const draw = () => {
      const w = mini.clientWidth || 150, max = Math.min(w, H) / 2;
      const r = KEYS.map((k) => S[k] / 100 * max);
      shape(mini, w, H, r);
      const m = H - 2 * P;
      media.hidden = !cover(S);
      if (S.coverStyle === 'disc') { media.style.clipPath = 'none'; media.style.borderRadius = '50%'; }
      else {
        const inset = S.corner === 'cut' ? P * (2 - Math.SQRT2) : P;
        const top = Math.max(0, r[0] - inset), bottom = Math.max(0, r[3] - inset);
        const mr = S.cornersSoft ? [top, top, bottom, bottom] : Array(4).fill(S.mediaRadius / 100 * m / 2);
        shape(media, m, m, mr.map((x) => Math.min(x, m / 2)));
      }
      handles.forEach((h, i) => {
        const d = Math.max(8, r[i]);
        h.style.left = (i === 0 || i === 3 ? d : w - d) + 'px';
        h.style.top = (i < 2 ? d : H - d) + 'px';
      });
    };
    new ResizeObserver(draw).observe(mini);
    return [box, () => {
      fields.forEach((sync) => sync());
      round.setAttribute('aria-pressed', S.corner === 'round');
      cut.setAttribute('aria-pressed', S.corner === 'cut');
      link.setAttribute('aria-pressed', !S.cornersSplit);
      soft.setAttribute('aria-pressed', S.cornersSoft);
      draw();
    }];
  },
};

// ---- building the inspector
const CAPS = { position: 'Где на экране', margin: 'Отступ от края', tFont: 'Шрифт', accent: 'Акцентный цвет', bgColor: 'Цвет заливки',
  cardLink: 'Ссылка для QR', cardTitle: 'Заголовок карточки', cardText: 'Подпись', dimOpacity: 'Яркость притушенного' };
// the template a setting can go back to: the one in use, else the last one picked, else the first
const baseOf = () => { const all = ALL(); return (all.find((p) => p.id === S.preset) || all.find((p) => p.id === LASTBASE) || all[0]); };
const CAP_TYPES = new Set(['seg', 'select', 'color', 'text', 'font', 'weight', 'curve']);
const FIELDS = []; // every named control, for the search
function row(spec) {
  const cells = (Array.isArray(spec) ? spec : [spec]).map((c) => {
    let [node, sync] = CONTROL[c.t](c);
    const when = c.adv ? (s) => (EXPERT || !!c.need?.(s)) && (!c.when || c.when(s)) : c.when; // need: a warning on screen asks for it in «Просто» too
    // every field with a name shows it over the control; numbers keep the compact icon form and a tooltip
    const cap = c.cap || CAPS[c.key] || (CAP_TYPES.has(c.t) && c.label ? c.label.split(':')[0] : '');
    if (cap) {
      const f = make('div', 'field');
      f.append(make('span', 'fl', cap), node);
      node = f;
    }
    views.push({ node, when, sync });
    if (c.key === 'titleSize' && c.label === 'Размер шрифта') node.dataset.tip = 'Размер названия';
    if (c.t !== 'note') FIELDS.push({ node, c, when, name: cap || c.label || '' });
    const rk = [c.key, ...(c.also || []), c.bez].filter((k) => k && k in TOAST_DEFAULTS);
    if (rk.length && !c.pick && !['note', 'corners', 'flags'].includes(c.t) && !['anchor', 'side', 'cardSide'].includes(c.key)) { // a way back to the template for this one setting
      const rb = button('reset', svg('undo'));
      rb.hidden = true;
      node.classList.add('rs'); node.append(rb);
      rb.onclick = (e) => { e.stopPropagation(); const b = baseOf().settings; set(Object.fromEntries(rk.map((k) => [k, b[k] ?? TOAST_DEFAULTS[k]]))); };
      views.push({ node, sync: () => {
        const b = baseOf(), same = rk.every((k) => JSON.stringify(S[k]) === JSON.stringify(b.settings[k] ?? TOAST_DEFAULTS[k]));
        rb.hidden = same; node.classList.toggle('chg', !same);
        rb.title = `Вернуть как в шаблоне «${b.name}»`; rb.setAttribute('aria-label', rb.title);
      } });
    }
    if (c.off && typeof c.off === 'function') views.push({ node, sync: () => {
      const why = c.off(S);
      node.classList.toggle('na-block', !!why);
      for (const input of node.querySelectorAll('input, button:not(.reset)')) {
        input.disabled = !!why;
        if (why) input.setAttribute('aria-disabled', 'true');
        else if (!input.classList.contains('na')) input.removeAttribute('aria-disabled');
      }
      if (why) node.dataset.tip = why; else delete node.dataset.tip;
    } });
    return { node, when };
  });
  const el = make('div', 'row');
  el.append(...cells.map((c) => c.node));
  // a row is as many columns as it has visible cells
  views.push({ node: el, sync: () => {
    const n = cells.filter((c) => !c.when || c.when(S)).length;
    el.hidden = !n;
    el.style.setProperty('--n', n);
  } });
  return el;
}

let openMenu = null;
function closeMenu() { openMenu?.remove(); openMenu = null; }
document.addEventListener('click', (e) => { if (openMenu && !openMenu.contains(e.target) && !e.target.closest('.add')) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

const FOLDED = new Set((() => { try { const a = JSON.parse(store.get('tunatoast:folded') || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } })());
function section(sec) {
  const el = make('section', 'sec');
  const head = make('div', 'sec-head', sec.icon ? svg(sec.icon) : '');
  head.append(make('h2', null, sec.title));
  if (!sec.fixed) { // a section folds to its title; the choice is remembered
    el.toggleAttribute('data-folded', FOLDED.has(sec.title));
    head.tabIndex = 0; head.setAttribute('role', 'button'); head.setAttribute('aria-expanded', String(!FOLDED.has(sec.title)));
    const fold = () => {
      if (el.hasAttribute('data-search')) return; // search holds sections open; the manual choice waits
      const on = el.toggleAttribute('data-folded');
      FOLDED[on ? 'add' : 'delete'](sec.title); head.setAttribute('aria-expanded', String(!on));
      store.set('tunatoast:folded', JSON.stringify([...FOLDED]));
    };
    head.onclick = (e) => { if (!e.target.closest('button')) fold(); };
    head.onkeydown = (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === head) { e.preventDefault(); fold(); } };
  }
  el.append(head);
  for (const r of sec.rows || []) el.append(row(r));
  const layers = sec.layers || [];
  // a section that is only one thing (the outline, the header) turns it on and off from its title
  const toggle = !sec.rows && layers.length === 1;
  for (const l of layers) {
    const box = make('div', 'layer');
    box.dataset.layer = l.name || sec.title;
    if (!toggle) {
      const lh = make('div', 'layer-head');
      lh.append(make('span', null, l.name));
      if (l.note) lh.append(make('small', null, l.note));
      const rm = button('icon-btn', svg('minus'), 'Убрать: ' + l.name);
      rm.onclick = () => set(l.remove);
      lh.append(rm);
      box.append(lh);
    }
    for (const r of l.rows || []) box.append(row(r));
    el.append(box);
    views.push({ node: box, when: l.has });
  }
  if (layers.length) {
    const add = button('icon-btn add', svg('plus'), 'Добавить');
    const rm = button('icon-btn', svg('minus'), 'Убрать: ' + sec.title.toLowerCase());
    head.append(add);
    add.onclick = () => {
      const missing = layers.filter((l) => !l.has(S));
      if (missing.length === 1) { set(missing[0].add); return; }
      if (openMenu) { closeMenu(); return; }
      openMenu = make('div', 'menu');
      openMenu.setAttribute('role', 'menu');
      openMenu.onkeydown = (e) => arrowStep(e, e.currentTarget);
      for (const l of missing) {
        const b = button(null);
        b.setAttribute('role', 'menuitem');
        b.textContent = l.name;
        b.onclick = () => { closeMenu(); set(l.add); };
        openMenu.append(b);
      }
      el.append(openMenu);
      openMenu.firstChild.focus();
    };
    if (toggle) { head.append(rm); rm.onclick = () => set(layers[0].remove); }
    views.push({ node: el, sync: () => {
      const on = layers.filter((l) => l.has(S)).length;
      add.hidden = on === layers.length;
      rm.hidden = !toggle || !on;
      const missing = layers.filter((l) => !l.has(S));
      add.title = 'Добавить: ' + missing.map((l) => l.name.toLowerCase()).join(', ');
      add.setAttribute('aria-label', add.title);
      el.classList.toggle('empty', !sec.rows && !on);
    } });
  }
  views.push({ node: el, when: sec.when });
  return el;
}

// from a note to the control it speaks of: the search is cleared and the section opened if they hide it
function goTo(key) {
  const f = FIELDS.find((x) => x.c.key === key);
  if (!f) return;
  if (find.value) { find.value = ''; search(true); }
  const sec = f.node.closest('.sec');
  if (sec.hasAttribute('data-folded')) sec.querySelector('.sec-head').click();
  const b = f.node.querySelector('button[aria-pressed=true]') || f.node.querySelector('button');
  b?.focus({ preventScroll: true });
  b?.scrollIntoView({ block: 'center' });
}

function refresh() {
  for (const v of views) {
    if (v.when) v.node.hidden = !v.when(S);
    v.sync?.();
  }
  document.getElementById('rest').disabled = !['mini', 'dim'].includes(S.showMode);
  presetSel.value = S.preset || '';
  syncPresetBtn();
  afterRefresh();
}
let afterRefresh = () => {};

