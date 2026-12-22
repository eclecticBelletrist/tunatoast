// ---- preview: keep both source viewports at their native sizes
// the same as tunatoast.lua adds: the toast's box grows with «Размер», and with a plate wider than it
const toastBox = (s) => [Math.round(Math.max(640, s.width + 100) * s.size), Math.round(260 * s.size)];
const CARD_BOX = [640, 520];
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
    const room = ax ? margin : vertical - (ay > 0 ? 30 : 0);
    const length = Math.max(24, Math.floor(room - 10));
    x += ax*(width/2 + length/2 + 5);
    y = cy + ay*(height/2 + length/2 + 5 + (ay > 0 ? 30 : 0));
    button.style.setProperty('--length', length+'px');
    button.style.setProperty('--angle', angle+'deg');
    const end = length - 5;
    label = '';
    icon = `<svg class="i" aria-hidden="true">
      <path d="M${end-7} 8H3" stroke-dasharray="4 4"/>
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
  let h = Math.round(Math.min(480, matchMedia('(max-width: 1035px)').matches ? Math.max(220, w * .5) : Math.max(180, availH)));
  stageWindow.style.height = h + 'px';
  const toast = frame.contentDocument?.getElementById('toast'), card = qrFrame.contentDocument?.getElementById('card');
  const qrBox = stage.querySelector('#cardBounds');
  if (!toast || !card || !w) return;
  for (const el of [toast, card]) {
    measurePreview.observe(el);
    placementChanges.observe(el, { attributes: true, attributeFilter: ['class','style'] });
  }
  const [boxW, boxH] = toastBox(previewSettings);
  if (frame.width !== String(boxW)) frame.width = boxW;
  if (frame.height !== String(boxH)) frame.height = boxH;
  // the page scales itself by «Размер»: what it measures is in its own pixels
  const size = previewSettings.size, raw = measureBlock(toast), qr = measureBlock(card);
  const plate = { width: raw.width * size, height: raw.height * size, dx: raw.dx * size, dy: raw.dy * size };
  // Reserve both sides of each block, including when both arrows face the gap.
  const margin = Math.min(88, Math.max(36, w * .098));
  const space = margin*2;
  stage.classList.toggle('compact', w < 480);
  stage.style.setProperty('--gutter', Math.round(margin - 6) + 'px');
  const width = plate.width + qr.width;
  const height = Math.max(plate.height, qr.height);
  const vertical = Math.max(64, Math.min(margin, h * .21));
  const full = actualSize.getAttribute('aria-pressed') === 'true';
  // Let the browser subtract any scrollbar before measuring the other axis.
  stage.style.minWidth = full ? Math.ceil(width + 4*margin) + 'px' : '';
  stage.style.minHeight = full ? Math.ceil(height + 2*vertical) + 'px' : '';
  w = stage.clientWidth;
  h = stage.clientHeight;
  const scale = full ? 1 : Math.min(1.25, Math.max(1,w - 2*margin - space) / Math.max(1,width), (h - 2*vertical) / Math.max(1,height));
  const start = (w - width*scale - space)/2;
  stage.style.setProperty('--outer-x', start+'px');
  const split = start + plate.width*scale + space/2;
  function place(source, el, box, x, side) {
    const block = el === toast ? plate : qr, k = scale, z = el === toast ? size : 1;
    const dx = x-(el.offsetLeft*z+block.dx)*k, dy = (h-block.height*k)/2-(el.offsetTop*z+block.dy)*k;
    source.style.transform = `translate(${dx}px,${dy}px) scale(${k})`;
    const cut = (split-dx)/k;
    source.style.clipPath = el === toast ? `inset(0 ${Math.max(0,source.offsetWidth-cut)}px 0 0)` : `inset(0 0 0 ${Math.max(0,cut)}px)`;
    source.style.setProperty('--toward', el === toast ? 'to right' : 'to left');
    source.style.setProperty('--cut', Math.min(source.offsetWidth, el === toast ? cut : source.offsetWidth-cut)+'px');
    const bw = block.width*k, bh = block.height*k, y = (h-bh)/2;
    box.style.setProperty('--outer-y', y+'px');
    Object.assign(box.style, { left: x+'px', top: y+'px', width: bw+'px', height: bh+'px' });
    const label = Math.round(el.offsetWidth*z) + ' × ' + Math.round(el.offsetHeight*z) + ' px';
    if (box.firstElementChild.textContent !== label) box.firstElementChild.textContent = label;
    entryControl(el, side, x + bw/2, h/2, bw, bh, margin, vertical);
  }
  place(frame,toast,stage.querySelector('#toastBounds'),start,previewSettings.side);
  place(qrFrame,card,qrBox,split+space/2,previewSettings.cardSide);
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
  const light = luminance(bgValue) > .179;
  stage.dataset.bg = v;
  stage.classList.toggle('light', light);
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
addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
  if (e.target !== document.body && e.target !== stageWindow &&
      !(e.target.matches('.canvas button:not(:focus-visible)') && !e.target.closest('.pop'))) return;
  e.preventDefault();
  stage.classList.add('peeking');
});
addEventListener('keyup', e => { if (e.code === 'Space') endPeek(); });
addEventListener('blur', endPeek);
const guides = document.getElementById('guides');
guides.onclick = () => guides.setAttribute('aria-pressed', String(!stage.classList.toggle('clean')));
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
  pause.innerHTML = svg(m.playing ? 'pause' : 'play');
  restButton.setAttribute('aria-pressed', String(m.view === 'mini' || m.view === 'dim'));
  showSample(m.track);
});
frame.addEventListener('load', () => send({ type: 'ask' }));

