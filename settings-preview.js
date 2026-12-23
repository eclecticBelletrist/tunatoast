// ---- preview: keep both source viewports at their native sizes
// the same as tunatoast.lua adds: the toast's box grows with «Размер», and with a plate wider than it
const toastBox = (s) => [Math.round(Math.max(640, s.width + 100) * s.size), Math.round(260 * s.size)];
const CARD_BOX = [640, 520];
// The source as it is in OBS, when the script tells its size. One that has the size the script gives it follows «Размер» at «Применить в OBS»,
// one resized by hand stays as it is
function sourceBox(s) {
  const p = LIVE.place;
  if (!p?.w || p.turned) return toastBox(s);
  const own = confirmed && toastBox({ ...TOAST_DEFAULTS, ...JSON.parse(confirmed) });
  return own && Math.abs(own[0] - p.w) < 3 && Math.abs(own[1] - p.h) < 3 ? toastBox(s) : [p.w, p.h];
}
let FOCUS = store.get('tunatoast:focus') === 'card' ? 'card' : 'toast';
let layoutQueued = false;
const fitStage = () => { if (!layoutQueued) { layoutQueued = true; requestAnimationFrame(() => { layoutQueued = false; layoutStage(); }); } };
const measurePreview = new ResizeObserver(fitStage);
// Moving to another anchor changes offsets without resizing. Align before the next paint.
const placementChanges = new MutationObserver(layoutStage);
function measureBlock(el) {
  // Only the composition moves guides. Source animations run inside the resting footprint.
  const css = getComputedStyle(el);
  const pose = css.getPropertyValue('--pose');
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!pose) return { width: w, height: h, dx: 0, dy: 0 };
  const m = new DOMMatrix((css.getPropertyValue('--base') + ' ' + pose).trim());
  const [ox, oy] = css.transformOrigin.split(' ').map(parseFloat);
  const width = Math.abs(m.a*w) + Math.abs(m.c*h);
  const height = Math.abs(m.b*w) + Math.abs(m.d*h);
  const dx = ox + m.a*(w/2-ox) + m.c*(h/2-oy) - width/2;
  const dy = oy + m.b*(w/2-ox) + m.d*(h/2-oy) - height/2;
  return { width, height, dx, dy };
}
// The source stays logically visible. A replay owns only its temporary keyframes,
// so changing a setting can cancel the preview without leaving either source hidden.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const playingEntries = new Map();
const repeatPreview = document.getElementById('repeatPreview');
function stopEntries() {
  clearTimeout(cycleTimer);
  for (const stop of playingEntries.values()) stop();
}
function replayEntries(only, slow = false) {
  clearTimeout(cycleTimer);
  const buttons = only ? [only] : stage.querySelectorAll('.entry');
  if (!only && playingEntries.size === 2) return;
  if (!only) stopEntries();
  for (const button of buttons) {
    if (button.disabled || playingEntries.has(button)) continue;
    const source = button.id === 'toastEntry' ? frame : qrFrame;
    const target = source.contentDocument.getElementById(source === frame ? 'toast' : 'card');
    const css = getComputedStyle(target);
    const prop = key => css.getPropertyValue('--' + key).trim();
    const reduced = reducedMotion.matches;
    const factor = slow ? 4 : 1;
    const exit = reduced ? 120 : factor * Math.max(100, Math.min(1500, previewSettings.exitMs));
    const enter = reduced ? 150 : factor * Math.max(100, Math.min(1500, previewSettings.enterMs));
    const duration = exit + 500 + enter;
    const easing = key => CSS.supports('animation-timing-function', prop(key)) ? prop(key) : 'ease';
    const out = easing('ease-exit'), into = easing('ease-enter');
    const opacity = css.opacity;
    const animations = [];
    function sequence(node, visible, hidden, leave = out, arrive = into, delay = 0, fadeOut = exit, fadeIn = enter) {
      const start = exit + 500 + delay, total = Math.max(duration, start + fadeIn);
      animations.push(node.animate([
        { ...visible, easing: leave }, { ...hidden, offset: fadeOut/total },
        { ...hidden, offset: start/total, easing: arrive }, { ...visible, offset: (start+fadeIn)/total }, visible
      ], { duration: total, fill: 'forwards' }));
    }
    const idle = target.getAnimations({subtree:true}).filter(a =>
      a.playState === 'running' && ['i-idle','i-cidle','i-glint','i-glint-c'].includes(a.animationName));
    const stop = () => {
      if (playingEntries.get(button) !== stop) return;
      playingEntries.delete(button);
      source.classList.remove('replaying');
      for (const a of animations) a.cancel();
      for (const a of idle) if (a.playState === 'paused') a.play();
      button.removeAttribute('aria-busy');
      if (!playingEntries.size) repeatPreview.removeAttribute('aria-busy');
    };
    playingEntries.set(button, stop);
    source.classList.toggle('replaying', button.classList.contains('arrow'));
    button.setAttribute('aria-busy','true');
    repeatPreview.setAttribute('aria-busy','true');
    try {
      for (const a of idle) {
        a.pause();
        // A coin held edge-on would be invisible for the whole replay.
        const loop = source === frame || previewSettings.cardIdle === 'toast' ? previewSettings.idle : previewSettings.cardIdle;
        if (loop === 'flip') {
          const node = a.effect.target;
          node.animate([{ transform:getComputedStyle(node).transform, offset:0 }], {duration:exit, easing:'ease-out'});
          a.currentTime = 0;
        }
      }
      if (!reduced && previewSettings.animation === 'reveal') {
        sequence(target, {clipPath: prop('clip')}, {clipPath: prop('clip-from')});
      } else if (!reduced) {
        const base = prop('base') + ' ';
        sequence(target, {transform: base + prop('pose'), filter: prop('fx')},
          {transform: base + prop('from'), filter: prop('fx-from')});
      }
      if (reduced || prop('o-from') === '0') {
        sequence(target, {opacity}, {opacity: 0}, 'ease-in', 'ease-out', 0, exit, reduced ? enter : enter * .6);
      }
      sequence(target, {visibility:'visible'}, {visibility:'hidden'}, 'linear', 'linear');
      if (!reduced && target.classList.contains('stagger')) {
        for (const node of target.querySelectorAll('.media,.meta')) {
          const delay = enter * (node.matches('.media') ? .3 : .42);
          sequence(node, {opacity: getComputedStyle(node).opacity}, {opacity:0}, 'ease', 'ease-out', delay, exit*.5, enter*.7);
          sequence(node, {transform:'none'}, {transform:'translateY(6px)'}, 'steps(1, end)', into, delay);
        }
      }
      Promise.all(animations.map(a => a.finished)).then(stop, stop);
    } catch (error) { stop(); throw error; }
  }
}
const motionNote = make('small', '', 'Система сократила анимацию превью. Эфир без изменений.');
repeatPreview.parentElement.before(motionNote);
motionNote.hidden = !reducedMotion.matches;
reducedMotion.addEventListener('change', () => { stopEntries(); motionNote.hidden = !reducedMotion.matches; });
function replayBoth(e) { replayEntries(null, e.shiftKey); }
repeatPreview.onclick = replayBoth;
for (const button of stage.querySelectorAll('.entry')) button.onclick = e => replayEntries(button, e.shiftKey);

let infoRoom = 60; // what the caption under a frame takes, with the space around it
const walls = { l:[-1,0,0,'слева'], r:[1,0,180,'справа'], t:[0,-1,90,'сверху'], b:[0,1,-90,'снизу'] };
function entryControl(el, side, cx, cy, width, height, margin, vertical) {
  const button = document.getElementById(el.id + 'Entry');
  const {animation, animVariant} = previewSettings;
  const family = TOAST_ANIMS[animation], variant = family.variants[animVariant];
  const direction = animation === 'drop' && animVariant === 'fall' ? 't'
    : ['slide','rise'].includes(animation) || (animation === 'reveal' && animVariant === 'wipe') ? side : null;
  let icon = ANIM_ICON[animation], label = variant;
  if (animation === 'fade') icon = {scale:'size', focus:'aFocus', zoom:'aZoom'}[animVariant] || icon;
  if (animation === 'reveal') icon = {eyelid:'eye', center:'aCenter'}[animVariant] || icon;
  if (animation === 'drop' && !direction) icon = 'motion';
  const what = el.id === 'toast' ? 'тоста' : 'QR-карточки';
  const name = family.label === variant ? variant : family.label + ' · ' + variant;
  const hint = name + (direction && animation !== 'drop' ? ' ' + walls[direction][3] : '');
  button.dataset.tip = hint + ' · Повторить анимацию ' + what;
  button.setAttribute('aria-label', 'Повторить анимацию ' + what + '. ' + hint);
  button.classList.toggle('arrow', !!direction);
  button.disabled = !el.classList.contains('show') || !el.offsetWidth;
  let x = cx, y = cy - height/2 - 22;
  if (direction) {
    const [ax,ay,angle] = walls[direction];
    const room = ax ? margin : vertical - (ay > 0 ? infoRoom : 0);
    const length = Math.max(24, Math.floor(room - 10));
    x += ax*(width/2 + length/2 + 5);
    y = cy + ay*(height/2 + length/2 + 5 + (ay > 0 ? infoRoom : 0));
    button.style.setProperty('--length', length+'px');
    button.style.setProperty('--angle', angle+'deg');
    const end = length - 5;
    label = '';
    icon = `<svg class="i" aria-hidden="true">
      <path d="M${end-7} 8H3"/>
      <path d="M${end} 8l-9-5 1.5 5-1.5 5z" fill="currentColor" stroke="none"/>
    </svg>`;
  } else icon = svg(icon);
  const symbol = direction ? 'arrow' + button.style.getPropertyValue('--length') : animation + '/' + animVariant;
  if (button.dataset.symbol !== symbol) {
    button.dataset.symbol = symbol;
    button.innerHTML = icon;
    if (label) button.append(document.createTextNode(label));
  }
  button.style.left = Math.round(x)+'px';
  button.style.top = Math.round(y)+'px';
  return family.label + (direction && animation !== 'drop' ? ' ' + walls[direction][3] : '') + (family.label === variant ? '' : ', ' + variant.toLowerCase());
}
// under the frame: the size of the source and of what is drawn in it, how it moves and for how long
function caption(box, name, source, el, z, move) {
  const s = previewSettings, sec = (ms) => (ms/1000).toLocaleString('ru-RU') + ' с', hold = el.id === 'toast' ? s.showMode !== 'always' && s.showSec : s.cardShowSec;
  const size = `Источник ${Math.round(source.width)} × ${Math.round(source.height)} · ${name} ${Math.round(el.offsetWidth*z)} × ${Math.round(el.offsetHeight*z)}`;
  const way = [move, 'вход ' + sec(s.enterMs), hold && 'держится ' + hold + ' с', 'уход ' + sec(s.exitMs)]
    .filter(Boolean).map((part) => part.replaceAll(' ', '\u00a0')).join('\u00a0· '); // a narrow caption breaks between the parts
  const [top, below] = box.firstElementChild.children;
  if (top.textContent !== size) top.textContent = size;
  if (below.textContent !== way) below.textContent = way;
}
const stageWindow = stage.parentElement;
const actualSize = document.getElementById('actualSize');
actualSize.onclick = () => {
  const full = actualSize.getAttribute('aria-pressed') !== 'true';
  actualSize.setAttribute('aria-pressed', String(full));
  stageWindow.classList.toggle('actual', full);
  actualSize.dataset.tip = full ? 'Вписать оба объекта в холст' : 'Показать в натуральную величину';
  actualSize.removeAttribute('title');
  layoutStage();
  stageWindow.scrollTop = (stageWindow.scrollHeight - stageWindow.clientHeight)/2;
  stageWindow.scrollLeft = full && FOCUS === 'card' ? stageWindow.scrollWidth : 0;
};
function layoutStage() {
  const cs = getComputedStyle(canvasEl), gap = parseFloat(cs.rowGap) || 0;
  let availH = canvasEl.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  for (const e of canvasEl.children) if (e !== stageWindow && e.offsetParent !== null) availH -= e.offsetHeight + gap;
  let w = stageWindow.offsetWidth;
  let h;
  const toast = frame.contentDocument?.getElementById('toast'), card = qrFrame.contentDocument?.getElementById('card');
  if (!toast || !card || !w) return;
  for (const el of [toast, card]) {
    measurePreview.observe(el);
    placementChanges.observe(el, { attributes: true, attributeFilter: ['class','style'] });
  }
  const framed = !stage.classList.contains('clean');
  const [boxW, boxH] = sourceBox(previewSettings);
  if (frame.width !== String(boxW)) frame.width = boxW;
  if (frame.height !== String(boxH)) frame.height = boxH;
  // the page scales itself by «Размер» and in a big source: what it measures is in its own pixels
  const big = Math.max(boxW, boxH) >= 1280 && Math.min(boxW, boxH) >= 720 ? Math.min(boxW, boxH) / 1080 : 1;
  const block = (el, z) => { const b = measureBlock(el); return { width: b.width*z, height: b.height*z, dx: (el.offsetLeft*z)+b.dx*z, dy: (el.offsetTop*z)+b.dy*z }; };
  // with the guides on the whole sources are laid out, without them only what is drawn in them
  const sources = [{ width: boxW, height: boxH, dx: 0, dy: 0 }, { width: CARD_BOX[0], height: CARD_BOX[1], dx: 0, dy: 0 }], zoom = previewSettings.size * big;
  const [plate, qr] = framed ? sources : [block(toast, zoom), block(card, 1)];
  const captions = [...stage.querySelectorAll('.bounds > span')], tall = () => Math.max(...captions.map((c) => c.offsetHeight)) + 16;
  infoRoom = tall();
  const wall = previewSettings.side, cardWall = previewSettings.cardSide;
  // Reserve both sides of each block, including when both arrows face the gap. Under a frame there is its caption, and an arrow from below
  const margin = framed ? Math.min(56, Math.max(36, w * .05)) : Math.min(88, Math.max(36, w * .098));
  const under = (side) => infoRoom + (side === 'b' ? 34 : 0), over = 44;
  const narrow = matchMedia('(max-width: 1035px)').matches; // the page scrolls there: the stage is as high as its contents ask
  const layout = (column) => {
    const room = narrow || column && framed ? 640 : 480, limit = narrow ? room : Math.min(room, Math.max(180, availH));
    const vertical = framed ? 0 : Math.max(narrow ? 36 : 64, Math.min(margin, limit * .21));
    const top = framed ? over : vertical;
    const bottom = !framed ? vertical : column ? under(cardWall) : Math.max(under(wall), under(cardWall));
    const gap = !framed ? (column ? margin : margin*2) : column ? under(wall) + over : margin*2;
    const width = column ? Math.max(plate.width, qr.width) : plate.width + qr.width;
    const height = column ? plate.height + qr.height : Math.max(plate.height, qr.height);
    const padX = 2*margin + (column ? 0 : gap), padY = top + bottom + (column ? gap : 0);
    const scale = Math.min(1.25, Math.max(1, w - padX) / Math.max(1, width), Math.max(1, limit - padY) / Math.max(1, height));
    return { column, top, bottom, gap, width, height, padX, padY, scale, limit };
  };
  // side by side, or one under the other when that shows them larger: a long toast, a narrow window
  const row = layout(false), stack = layout(true), it = stack.scale > row.scale * 1.08 ? stack : row;
  const { offsetWidth } = stageWindow;
  h = Math.round(narrow ? Math.max(220, it.height*it.scale + it.padY) : it.limit);
  stageWindow.style.height = h + 'px';
  if (stage.dataset.column && stage.dataset.column !== String(it.column)) glide();
  stage.dataset.column = it.column;
  stage.classList.toggle('compact', w < 480);
  const full = actualSize.getAttribute('aria-pressed') === 'true';
  // Let the browser subtract any scrollbar before measuring the other axis.
  stage.style.minWidth = full ? Math.ceil(it.width + it.padX) + 'px' : '';
  stage.style.minHeight = full ? Math.ceil(it.height + it.padY) + 'px' : '';
  // on its way to a new height the stage is measured by where it goes, not by where it is
  if (full) { w = stage.clientWidth; h = Math.max(h, stage.offsetHeight); } else w = offsetWidth;
  stage.style.setProperty('--info', (it.column ? w : w/2) - 16 + 'px');
  const k = full ? 1 : it.scale, middle = it.top + (h - it.top - it.bottom)/2;
  const left = (w - it.width*k - it.padX)/2 + margin, upper = middle - (it.height*k + (it.column ? it.gap : 0))/2;
  function place(source, el, box, block, x, y, side) {
    const dx = x - block.dx*k, dy = y - block.dy*k, first = el === toast;
    source.style.transform = `translate(${dx}px,${dy}px) scale(${k})`;
    // neither source is drawn past the middle of the gap between the two; a whole source ends before it anyway
    const long = it.column ? source.offsetHeight : source.offsetWidth, from = it.column ? dy : dx;
    const edge = it.column ? upper + plate.height*k + it.gap/2 : left + plate.width*k + it.gap/2;
    const cut = framed ? 0 : Math.max(0, first ? long - (edge - from)/k : (edge - from)/k);
    const only = (on) => (on ? cut : 0) + 'px';
    source.style.clipPath = `inset(${only(!first && it.column)} ${only(first && !it.column)} ${only(first && it.column)} ${only(!first && !it.column)})`;
    source.style.setProperty('--toward', it.column ? (first ? 'to bottom' : 'to top') : first ? 'to right' : 'to left');
    source.style.setProperty('--cut', (framed ? long + 24 : long - cut) + 'px');
    const bw = block.width*k, bh = block.height*k;
    Object.assign(box.style, { left: x+'px', top: y+'px', width: bw+'px', height: bh+'px' });
    const move = entryControl(el, side, x + bw/2, y + bh/2, bw, bh, margin, side === 'b' ? infoRoom + 34 : over);
    caption(box, first ? 'тост' : 'карточка', sources[+!first], el, first ? zoom : 1, move);
    // a caption wider than its frame stays on the canvas
    const info = box.firstElementChild, half = info.offsetWidth/2 + 8, mid = x + bw/2;
    info.style.left = Math.round(Math.max(half, Math.min(w - half, mid)) - x) + 'px';
  }
  const at = (b) => it.column ? left + (it.width - b.width)*k/2 : middle - b.height*k/2;
  if (it.column) {
    place(frame, toast, stage.querySelector('#toastBounds'), plate, at(plate), upper, wall);
    place(qrFrame, card, stage.querySelector('#cardBounds'), qr, at(qr), upper + plate.height*k + it.gap, cardWall);
  } else {
    place(frame, toast, stage.querySelector('#toastBounds'), plate, left, at(plate), wall);
    place(qrFrame, card, stage.querySelector('#cardBounds'), qr, left + plate.width*k + it.gap, at(qr), cardWall);
  }
  if (framed && tall() !== infoRoom) fitStage(); // the captions took another number of lines
}
// the sources, their frames and the stage itself travel to the new places together. Called before the places change
let glideTurn = 0;
async function glide() {
  if (reducedMotion.matches) return;
  const turn = ++glideTurn;
  stage.classList.add('gliding');
  await null; // the places are set by now
  const moves = stageWindow.getAnimations({ subtree: true }).filter((a) => a.transitionProperty);
  await Promise.race([Promise.allSettled(moves.map((a) => a.finished)), new Promise((r) => setTimeout(r, 1000))]);
  if (turn === glideTurn) stage.classList.remove('gliding');
}
const warnings = { toast: '', card: '' };
function previewCaption() {
  const cap = document.getElementById('dcap');
  cap.textContent = [warnings.toast, warnings.card].filter(Boolean).join(' ');
  cap.hidden = !cap.textContent;
}
addEventListener('message', (e) => {
  const m = e.data;
  if (e.source !== (m?.source === 'card' ? qrFrame : frame).contentWindow || m?.type !== 'overflow' || !Object.hasOwn(warnings, m.source)) return;
  warnings[m.source] = !m.overflow ? '' : m.source === 'toast'
    ? (m.fits ? 'Текст сокращён по высоте. Уменьшите шрифт или интервал.' : 'Тост не помещается. Уменьшите шрифт или отступы.')
    : m.suggest === 'height' ? 'Текст карточки обрезан по высоте. Сократите подпись или уменьшите шрифт.'
    : (m.suggest === 'stack' ? 'Текст уменьшен. Попробуйте расположение столбиком.' : 'Текст уменьшен. Сократите его или смените вид карточки.');
  previewCaption();
});
const pick = (sel, attr, val) => { for (const o of document.querySelectorAll(sel)) o.setAttribute('aria-pressed', String(o.dataset[attr] === String(val))); };
// the backdrop behind the block: three ready ones and a colour of your own
let bgValue = store.get('tunatoast:bg') || '#3b7a57';
if (!/^#[a-f0-9]{6}$/i.test(bgValue)) bgValue = '#3b7a57';
const [bgPick, syncBg] = CONTROL.color({ label: 'Свой цвет фона', read: () => bgValue, write: (v) => {
  bgValue = v; store.set('tunatoast:bg', v); syncBg(); setBg('custom');
} });
bgPick.className = 'bgpick';
const ownBg = bgPick.querySelector('.sw');
ownBg.id = 'bg-own';
bgPick.querySelector('.hex').hidden = true;
document.getElementById('bg-slot').replaceWith(bgPick);
const setBg = (v, keep = true) => {
  const lum = luminance(bgValue), light = lum > .179;
  // gradients do not animate: the backdrop that leaves fades out over the new one
  if (keep && v !== stage.dataset.bg && !reducedMotion.matches) {
    const { backgroundColor, backgroundImage, backgroundPosition, backgroundSize, backgroundRepeat } = getComputedStyle(stage);
    const was = make('div', 'was');
    Object.assign(was.style, { backgroundColor, backgroundImage, backgroundPosition, backgroundSize, backgroundRepeat });
    stage.prepend(was);
    was.animate({ opacity: [1, 0] }, { duration: 250, easing: 'ease' }).onfinish = () => was.remove();
  }
  stage.dataset.bg = v;
  stage.classList.toggle('light', lum > .22); // guides: white stays the pleasanter one on mid tones while it still reads
  stage.style.setProperty('--own-bg', bgValue);
  ownBg.style.setProperty('--plus', light ? 'black' : 'white');
  ownBg.setAttribute('aria-pressed', String(v === 'custom'));
  if (keep) store.set('tunatoast:stage', v);
  pick('[data-bg].bgb', 'bg', v);
  bgPick.classList.toggle('on', v === 'custom');
};
syncBg();
const wasBg = store.get('tunatoast:stage');
if (new URLSearchParams(location.search).has('dock')) setBg('plan', false); // from the dock: the dark one, as OBS itself
else setBg(['checker','paper','acid','custom'].includes(wasBg) ? wasBg : wasBg === 'light' ? 'checker' : 'plan');
ownBg.innerHTML = svg('plus');
ownBg.title = 'Свой цвет фона';
const endPeek = () => stage.classList.remove('peeking');
// a button clicked with the mouse keeps the focus, and Space should peek, not press it again.
// :focus-visible cannot tell: the key press itself turns it on
let clicked = null;
document.addEventListener('click', e => { clicked = e.detail ? e.target.closest('.canvas button') : null; }, true);
document.addEventListener('focusout', () => { clicked = null; });
addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
  if (e.target !== document.body && e.target !== stageWindow &&
      !(e.target === clicked && !e.target.closest('.pop'))) return;
  e.preventDefault();
  stage.classList.add('peeking');
});
addEventListener('keyup', e => { if (e.code === 'Space') endPeek(); });
addEventListener('blur', endPeek);
const guides = document.getElementById('guides');
guides.onclick = () => { guides.setAttribute('aria-pressed', String(!stage.classList.toggle('clean'))); glide(); layoutStage(); };
for (const b of document.querySelectorAll('.bgb')) b.onclick = () => setBg(b.dataset.bg);
ownBg.addEventListener('click', () => setBg('custom'));
for (const b of document.querySelectorAll('[data-i]')) {
  b.insertAdjacentHTML('afterbegin', svg(b.dataset.i));
  if (b.dataset.i2) { b.insertAdjacentHTML('afterbegin', svg(b.dataset.i2)); b.firstElementChild.classList.add('ico-on'); b.children[1].classList.add('ico-off'); }
}

const restButton = document.getElementById('rest');
restButton.onclick = () => send({ type: restButton.getAttribute('aria-pressed') === 'true' ? 'replay' : 'rest' });
document.getElementById('next').onclick = () => send({ type: 'next' });
document.getElementById('pause').onclick = () => send({ type: 'playing', value: document.getElementById('pause').getAttribute('aria-pressed') === 'true' });
const SAMPLES = ['TUNAMATICA', 'song for my lost coast friends', '≋≋🐟≋ ⟁⍜⋔⊙̴̛ ░▒▓ ⎋ⁱ≮⟆⟟🍞', 'Can! Pow! Tuna!', 'Рекламная пауза'];
const trackBox = document.getElementById('track'), trackBtn = trackBox.querySelector('button'), trackList = trackBox.querySelector('.pop');
trackBtn.insertAdjacentHTML('beforeend', svg('chev'));
const closeTracks = dropdown(trackBox, trackBtn, trackList);
SAMPLES.forEach((name, index) => {
  const b = button(null);
  b.dataset.v = index;
  b.append(make('span', null, name));
  b.onclick = () => { closeTracks(); showSample(index); send({ type: 'track', index }); };
  trackList.append(b);
});
function showSample(index) {
  if (!SAMPLES[index]) return;
  trackBtn.querySelector('span').textContent = SAMPLES[index];
  trackBtn.setAttribute('aria-label', 'Пример трека. ' + SAMPLES[index]);
  trackBtn.dataset.tip = SAMPLES[index];
  for (const b of trackList.querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', +b.dataset.v === index);
}
showSample(0);
// what the preview says about itself: shown or hidden, paused, which sample, whether the card is up
addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow || e.data?.type !== 'state') return;
  const m = e.data;
  const pause = document.getElementById('pause');
  pause.setAttribute('aria-pressed', String(!m.playing));
  pause.setAttribute('aria-label', pause.title = m.playing ? 'Пауза' : 'Продолжить');
  pause.innerHTML = svg(m.playing ? 'pause' : 'play') + `<span>${pause.title}</span>`;
  restButton.setAttribute('aria-pressed', String(m.view === 'mini' || m.view === 'dim'));
  showSample(m.track);
});
frame.addEventListener('load', () => send({ type: 'ask' }));

