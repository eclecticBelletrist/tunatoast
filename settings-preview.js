// ---- preview: keep both source viewports at their native sizes
// the same as tunatoast.lua adds: the toast's box grows with «Размер», and with a plate wider than it
const toastBox = (s) => [Math.round(Math.max(640, s.width + 100) * s.size), Math.round(260 * s.size)];
const CARD_BOX = [640, 520];
const cardBox = () => { const p = LIVE.card.place; return p?.w && !p.turned ? [p.w, p.h] : CARD_BOX; };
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
    // gone: where it leaves to, when that is not where it comes from
    function sequence(node, visible, hidden, leave = out, arrive = into, delay = 0, fadeOut = exit, fadeIn = enter, gone = hidden) {
      const start = exit + 500 + delay, total = Math.max(duration, start + fadeIn);
      animations.push(node.animate([
        { ...visible, easing: leave }, { ...gone, offset: fadeOut/total },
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
    source.classList.toggle('replaying', button.classList.contains('travels'));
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
        sequence(target, {clipPath: prop('clip')}, {clipPath: prop('clip-from')}, out, into, 0, exit, enter, {clipPath: prop('clip-to') || prop('clip-from')});
      } else if (!reduced) {
        const base = prop('base') + ' ';
        const origin = prop('origin');
        sequence(target, {transform: base + prop('pose'), filter: prop('fx'), transformOrigin: prop('origin-to') || origin},
          {transform: base + prop('from'), filter: prop('fx-from'), transformOrigin: origin}, out, into, 0, exit, enter,
          {transform: base + (prop('to') || prop('from')), filter: prop('fx-from'), transformOrigin: prop('origin-to') || origin});
      }
      const faint = reduced ? '0' : prop('o-from'), gone = reduced ? '0' : prop('o-to') || faint;
      if (faint === '0' || gone === '0') {
        sequence(target, {opacity}, {opacity: faint === '0' ? 0 : opacity}, reduced ? 'ease-in' : prop('ease-gone') || 'ease-in', 'ease-out', 0, exit, reduced ? enter : enter * .6, {opacity: gone === '0' ? 0 : opacity});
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

const CAPTION = 42; // what the sizes under a frame take, with the space around them
const walls = { l:[-1,0,'слева'], r:[1,0,'справа'], t:[0,-1,'сверху'], b:[0,1,'снизу'] };
// A sign for every movement, by the same rules as motion() in toast.html: one line says where the plate goes, one mark what holds it.
// A slide opens the frame of its source, a shift stays inside it and starts at a bar or out of nothing, a fall has lines of speed, a door its hinge, dots stay where they are.
// centred: a tilted toast turns and grows round its middle, not round an edge. w, h: the plate; gap: from its edges to the frame, less than nothing when it sticks out; u: a pixel of the source on the canvas; all in pixels
function motionSign({ animation: A, animVariant: V, animScale, animBlur }, side, w, h, gap, u, onward, centred) {
  const go = [], out = [], bars = [], dots = [];
  let faint = false, gate = null; // faint: the arrows come out of nothing, for what appears gradually or out of a blur
  const n = (v) => Math.round(v * 10) / 10, dot = (x, y) => dots.push([n(x), n(y)]), bar = (...p) => bars.push('M' + p.map((q) => q.map(n).join(' ')).join('L'));
  // an arrow by its points: two make a line, three a curve. The line stops inside the head
  const arrow = (to, ...p) => {
    const [x, y] = p.at(-1), [cx, cy] = p.at(-2), a = Math.atan2(y - cy, x - cx), end = [x - 5*Math.cos(a), y - 5*Math.sin(a)];
    to.push({ from: p[0].map(n), d: 'M' + p[0].map(n).join(' ') + ['', '', 'L', 'Q'][p.length] + [...p.slice(1, -1), end].map((q) => q.map(n).join(' ')).join(' '), x: n(x), y: n(y), a: n(a * 180 / Math.PI) });
  };
  const sx = side === 'l' ? -1 : side === 'r' ? 1 : 0, up = side === 't', U = (v) => v * u;
  // out of the plate through its edge: how far from it and how far from the middle of the edge
  const from = (wall) => { const [ax, ay] = walls[wall]; return (far, off = 0) => ax ? [ax > 0 ? w + far : -far, h/2 + off] : [w/2 + off, ay > 0 ? h + far : -far]; };
  const roomy = (one, other, need) => gap[one] >= need || gap[one] >= gap[other] ? one : other;
  const back = { l: 'r', r: 'l', t: 'b', b: 't' };
  // a corner of the plate, x and y are -1 or 1; far: outwards from it
  const corner = (x, y, far = 0, fy = far) => [x < 0 ? -far : w + far, y < 0 ? -fy : h + fy];
  if (A === 'slide') {
    const wall = side, p = from(wall), edge = gap[wall], near = Math.max(U(8), edge - U(44));
    arrow(go, p(Math.max(edge + U(walls[wall][0] ? 22 : 14), near + 14)), p(near));
    const along = walls[wall][0] ? Math.min(gap.t, gap.b) + h/2 : Math.min(gap.l, gap.r) + w/2, half = Math.min(U(26), along - 3), jamb = Math.min(U(14), edge - 3);
    if (half > 5 && jamb > 2) {
      gate = { wall, half };
      const tick = Math.min(U(16), along - half);
      for (const q of [-1, 1]) {
        if (V === 'stretch') bars.push('M' + p(edge, q*(half + tick)).map(n).join(' ') + 'Q' + [...p(edge, q*half), ...p(edge - jamb, q*half)].map(n).join(' '));
        else bar(p(edge, q*(half + tick)), p(edge, q*half), p(edge - jamb, q*half));
      }
    }
    faint = V === 'fade';
    if (onward) arrow(out, from(back[wall])(U(8)), from(back[wall])(U(60)));
  } else if (A === 'rise') {
    const p = from(side);
    faint = V === 'blur' && animBlur > 0;
    const far = Math.max(U(faint ? 35 : 32), U(6) + 13), at = Math.max(U(6) + 10, gap[side] > 0 ? Math.min(far, gap[side] - 2) : far), wide = U(17);
    arrow(go, p(at - 1), p(U(6)));
    if (V === 'stretch') bars.push('M' + p(at - U(4), -wide).map(n).join(' ') + 'Q' + [...p(at + U(5)), ...p(at - U(4), wide)].map(n).join(' ')); else if (!faint) bar(p(at, -wide), p(at, wide));
    if (onward) arrow(out, from(back[side])(U(6)), from(back[side])(Math.max(U(34), U(6) + 13)));
  } else if (A === 'fade') {
    if (V === 'fade' || (V !== 'zoom' && animScale >= 1)) for (const x of [-1, 1]) for (const y of [-1, 1]) dot(...corner(x, y, U(10)));
    else {
      // it is held at the edge it comes from: the corners across move
      const ends = centred ? [[-1, -1], [1, 1]] : sx ? [[-sx, -1], [-sx, 1]] : [[-1, up ? 1 : -1], [1, up ? 1 : -1]], far = Math.max(U(40), U(8) + 13), fy = far * .78;
      ends.forEach(([x, y], i) => {
        const pair = [corner(x, y, U(8), U(8)), corner(x, y, far, fy)];
        arrow(onward && i ? out : go, ...(V === 'zoom' ? pair.reverse() : pair));
      });
    }
    faint = V === 'zoom' || (V === 'focus' && animBlur > 0);
  } else if (A === 'reveal') {
    // beside the plate, where there is more room; across: along its top or bottom, otherwise along its side
    const across = V === 'wipe' ? !!sx : V !== 'eyelid', lane = across ? roomy('t', 'b', U(32)) : roomy('l', 'r', U(32)), size = across ? w : h, p = from(lane);
    const cut = (off) => bar(p(U(4), off), p(U(28), off));
    if (V === 'wipe') {
      const q = sx || (up ? -1 : 1), long = Math.max(14, Math.min(U(58), size * .7));
      cut(q*size/2);
      arrow(go, p(U(16), q*size/2), p(U(16), q*(size/2 - long)));
      if (onward) arrow(out, p(U(16), -q*Math.max(size/2 - long, size/2 - U(58))), p(U(16), -q*size/2));
    } else {
      const inner = V === 'island' ? U(16) : 0, long = inner + Math.max(13, Math.min(U(40), size/2));
      if (V !== 'island') cut(0);
      for (const q of [-1, 1]) {
        arrow(go, p(U(16), q*inner), p(U(16), q*long));
        if (V === 'island') bars.push('M' + p(U(3), q*U(4)).map(n).join(' ') + 'Q' + [...p(U(16), q*U(19)), ...p(U(29), q*U(4))].map(n).join(' '));
      }
    }
  } else if (A === 'flip' || (centred && A === 'swing' && V !== 'corner')) {
    const lying = A === 'flip' && V !== 'y', wall = lying ? roomy(sx < 0 ? 'l' : 'r', sx < 0 ? 'r' : 'l', U(40)) : roomy('b', 't', U(40));
    // the near side of the turn goes down, up when it comes from above; round the upright axis it goes to the left, a door on the right to the right
    const way = lying ? (up ? -1 : 1) : A === 'swing' && sx > 0 ? 1 : -1;
    const turn = (to, at, q) => {
      const [ax, ay] = walls[at], c = from(at)(U(14)), long = U(28), deep = U(12), R = (long*long + deep*deep) / 2 / deep, end = Math.asin(long / R);
      // a part of a circle, the same on both sides of its middle; a: the angle from there. The head lies along it
      const point = (a) => { const along = q*R*Math.sin(a), bulge = R*Math.cos(a) - R + deep; return (lying ? [c[0] + ax*bulge, c[1] + along] : [c[0] + along, c[1] + ay*bulge]).map(n); };
      const [x, y] = point(end), [bx, by] = point(end - 9/R);
      to.push({ from: point(-end), d: `M${point(-end).join(' ')}A${n(R)} ${n(R)} 0 0 ${q * (lying ? -ax : ay) > 0 ? 0 : 1} ${point(end - 6/R).join(' ')}`, x, y, a: n(Math.atan2(y - by, x - bx) * 180 / Math.PI) });
    };
    turn(go, wall, way);
    if (onward) turn(out, back[wall], way);
  } else if (A === 'swing' && V !== 'corner') {
    const hinge = sx > 0 ? 1 : -1, lane = gap.t >= U(56) || gap.t >= gap.b ? -1 : 1;
    const door = (to, x, leaves) => {
      const at = corner(x, lane, U(11))[0], y = (far) => corner(x, lane, 0, U(far))[1], r = U(44);
      bar([at, 0], [at, h]); dot(at, 0); dot(at, h);
      const way = [[at, y(56)], [at, y(14)], [at - x*r, y(12)]];
      arrow(to, ...(leaves ? way.reverse() : way));
    };
    door(go, hinge);
    if (onward) door(out, -hinge, true);
  } else if (A === 'swing') {
    // it hangs by one corner and the end across swings into place, along a circle round that corner
    const pin = sx < 0 ? -1 : 1, foot = up ? -1 : 1, y = sx ? -1 : 1, way = sx > 0 ? -1 : 1;
    const swing = (to, held, leaves) => {
      if (!centred) dot(...corner(held, foot, U(9)));
      const at = corner(-held, y), rx = -held*w, ry = y === foot && !centred ? 0 : y*h, R = Math.hypot(rx, ry) || 1, out = [rx/R, ry/R], along = [-way*ry/R, way*rx/R], q = leaves ? 1 : -1;
      const point = (far, on) => [at[0] + out[0]*U(far) + along[0]*U(on)*q, at[1] + out[1]*U(far) + along[1]*U(on)*q];
      const line = [point(-6, 48), point(12, 26), point(12, 0)];
      arrow(to, ...(leaves ? line.reverse() : line));
    };
    swing(go, pin);
    if (onward) swing(out, -pin, true);
  } else if (V === 'fall') {
    // from far above and fast: the lines of speed stay behind it
    const p = from('t'), near = U(8), long = Math.max(U(46), 26);
    arrow(go, p(near + long), p(near));
    for (const q of [-1, 1]) bar(p(near + long * 1.1, q*U(11)), p(near + long * .55, q*U(11)));
    if (onward) arrow(out, from('b')(U(8)), from('b')(U(44)));
  } else if (V === 'sticker') {
    faint = true;
    // larger and tilted at first: the corner away from what holds it comes from outside and below, on the left wall from above
    const x = sx < 0 ? 1 : -1, y = -x;
    arrow(go, corner(x, y, U(54), U(32)), corner(x, y, U(28), U(32)), corner(x, y, U(9)));
    if (onward) arrow(out, corner(x, -y, U(10)), corner(x, -y, -U(6), U(28)), corner(x, -y, -U(34), U(30)));
  } else {
    // it turns round the middle of the edge that holds it, so the arrow comes in away from there
    faint = true;
    const p = from(up ? 't' : 'b'), over = from(up ? 'b' : 't'), x = sx < 0 ? 1 : -1, at = x*w/4;
    if (!centred) dot(...from(side)(U(9)));
    arrow(go, p(U(52), at + x*U(46)), p(U(48), at + x*U(6)), p(U(12), at));
    if (onward) arrow(out, over(U(12)), over(U(38), -x*U(4)), over(U(54), -x*U(28)));
  }
  return { go, out, bars, dots, faint, gate };
}
function entryControl(el, side, x, y, w, h, gap, u, box) {
  const button = document.getElementById(el.id + 'Entry');
  const own = el.id !== 'toast', short = softNow(previewSettings, own ? LIVE.card : LIVE); // in the middle of the frame «Авто» plays a short move instead
  const {animation, animVariant} = short ? {animation: 'rise', animVariant: 'fade'} : previewSettings;
  const family = TOAST_ANIMS[animation], variant = family.variants[animVariant];
  const direction = ['slide','rise'].includes(animation) || (animation === 'reveal' && animVariant === 'wipe');
  const what = el.id === 'toast' ? 'тоста' : 'QR-карточки';
  const name = family.label === variant ? variant : family.label + ' · ' + variant;
  const hint = name + (direction ? ' ' + walls[side][2] : '');
  button.setAttribute('aria-label', 'Повторить анимацию ' + what + '. ' + hint);
  button.classList.toggle('travels', direction || (animation === 'drop' && animVariant === 'fall'));
  button.disabled = !el.classList.contains('show') || !el.offsetWidth;
  const { go, out, bars, dots, faint, gate } = motionSign({ ...previewSettings, animation, animVariant }, side, w, h, gap, u,
    (own ? LIVE.card : LIVE).aim.on, !own && !!(previewSettings.rotate || previewSettings.skew));
  const lines = (list, css) => list.length ? `<path class="${css}" d="${list.map((a) => a.d ?? a).join('')}"/>` : '';
  const way = !faint ? lines(go, '') : go.map((a, i) => { const id = el.id + 'Way' + i, full = Math.max(.2, Math.min(.7, 1 - 12 / Math.hypot(a.x - a.from[0], a.y - a.from[1]))); // whole before the head, also in a short one
    return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${a.from[0]}" y1="${a.from[1]}" x2="${a.x}" y2="${a.y}"><stop stop-color="currentColor" stop-opacity="0"/><stop offset="${full.toFixed(2)}" stop-color="currentColor"/></linearGradient><path stroke="url(#${id})" d="${a.d}"/>`; }).join('');
  const sign = `<svg aria-hidden="true">${lines(bars, '')}${way}${lines(out, 'out')}`
    + [...go, ...out].map((a) => `<path class="head" transform="translate(${a.x} ${a.y}) rotate(${a.a})" d="M0 0l-9-5 1.5 5-1.5 5z"/>`).join('')
    + dots.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="2.2"/>`).join('') + '</svg>';
  if (button.sign !== sign) button.innerHTML = button.sign = sign;
  Object.assign(button.style, { left: x+'px', top: y+'px', width: w+'px', height: h+'px' });
  button.style.setProperty('--reach', u*32 + 'px');
  // the frame is open where a slide comes in
  let notch = 'none';
  if (gate) {
    const ax = walls[gate.wall][0], W = gap.l + w + gap.r + 2, H = gap.t + h + gap.b + 2, far = 'rb'.includes(gate.wall);
    const long = ax ? H : W, deep = ax ? W : H, mid = (ax ? h/2 + gap.t : w/2 + gap.l) + 1, a = mid - gate.half, b = mid + gate.half, edge = far ? deep : 0, inner = far ? deep - 4 : 4;
    notch = `polygon(${[[0, edge], [a, edge], [a, inner], [b, inner], [b, edge], [long, edge], [long, deep - edge], [0, deep - edge]].map((q) => (ax ? q.reverse() : q).map((v) => v + 'px').join(' ')).join()})`;
  }
  box.style.setProperty('--notch', notch);
  // the sizes under the frame make way for a sign that comes out there
  const low = Math.max(...[...go, ...out].map((a) => a.y + 5), ...dots.map((p) => p[1] + 3)) - h - gap.b;
  box.style.setProperty('--down', Math.round(Math.max(side === 'b' ? 24 : 8, low + 6)) + 'px');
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
// while «Размер» is being changed the canvas keeps its scale: otherwise the toast stands still and the card shrinks. It fits both in again afterwards
let heldScale = 0, lastScale = 1, holdTimer = 0;
function holdScale() {
  heldScale ||= lastScale;
  clearTimeout(holdTimer);
  holdTimer = setTimeout(() => { heldScale = 0; glide(); layoutStage(); }, 600);
}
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
  const [cardW, cardH] = cardBox();
  if (qrFrame.width !== String(cardW)) qrFrame.width = cardW;
  if (qrFrame.height !== String(cardH)) qrFrame.height = cardH;
  // the page scales itself by «Размер» and in a big source: what it measures is in its own pixels
  const bigOf = (w, h) => (Math.max(w, h) >= 1280 && Math.min(w, h) >= 720 ? Math.min(w, h) / 1080 : 1), big = bigOf(boxW, boxH), cardZoom = bigOf(cardW, cardH);
  const block = (el, z) => { const b = measureBlock(el); return { width: b.width*z, height: b.height*z, dx: (el.offsetLeft*z)+b.dx*z, dy: (el.offsetTop*z)+b.dy*z }; };
  // with the guides on the whole sources are laid out, without them only what is drawn in them
  const sources = [{ width: boxW, height: boxH, dx: 0, dy: 0 }, { width: cardW, height: cardH, dx: 0, dy: 0 }], zoom = previewSettings.size * big;
  const blocks = [block(toast, zoom), block(card, cardZoom)], [plate, qr] = framed ? sources : blocks;
  const wall = LIVE.aim.wall, cardWall = LIVE.card.aim.wall;
  // Reserve both sides of each block, for the signs that reach out of a frame. Under it there are the sizes, lower for what comes from below
  const margin = framed ? Math.min(56, Math.max(36, w * .05)) : Math.min(88, Math.max(36, w * .098));
  const under = (side) => CAPTION + (side === 'b' ? 18 : 0), over = 30;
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
  const row = layout(false), stack = layout(true), it = heldScale ? (stage.dataset.column === 'true' ? stack : row) : stack.scale > row.scale * 1.08 ? stack : row;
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
  const k = full ? 1 : heldScale || it.scale; if (!full) lastScale = k;
  const middle = it.top + (h - it.top - it.bottom)/2;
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
    // the source, and in brackets what is drawn in it
    const size = (a, b) => Math.round(a) + ' × ' + Math.round(b), z = first ? zoom : cardZoom, area = sources[+!first];
    // where the plate itself is on the canvas and how far the frame is from it. What a small source cuts off is not seen on air either
    const b = blocks[+!first], W = area.width*k, H = area.height*k, hold = (v, to) => Math.max(0, Math.min(to, v));
    const l = hold(b.dx*k, W - 1), t = hold(b.dy*k, H - 1), pw = Math.max(1, hold((b.dx + b.width)*k, W) - l), ph = Math.max(1, hold((b.dy + b.height)*k, H) - t);
    entryControl(el, side, dx + l, dy + t, pw, ph, { l, t, r: W - l - pw, b: H - t - ph }, Math.max(.5, Math.min(1, k)), box);
    const label = `${size(area.width, area.height)} (${size(el.offsetWidth*z, el.offsetHeight*z)})`;
    if (box.firstElementChild.textContent !== label) box.firstElementChild.textContent = label;
  }
  const at = (b) => it.column ? left + (it.width - b.width)*k/2 : middle - b.height*k/2;
  if (it.column) {
    place(frame, toast, stage.querySelector('#toastBounds'), plate, at(plate), upper, wall);
    place(qrFrame, card, stage.querySelector('#cardBounds'), qr, at(qr), upper + plate.height*k + it.gap, cardWall);
  } else {
    place(frame, toast, stage.querySelector('#toastBounds'), plate, left, at(plate), wall);
    place(qrFrame, card, stage.querySelector('#cardBounds'), qr, left + plate.width*k + it.gap, at(qr), cardWall);
  }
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
  if (e.source === qrFrame.contentWindow && e.data?.type === 'state') return follow(LIVE.card, { aim: e.data.cardAim, place: e.data.place, size: e.data.cardSize });
  if (e.source !== frame.contentWindow || e.data?.type !== 'state') return;
  const m = e.data;
  const pause = document.getElementById('pause');
  pause.setAttribute('aria-pressed', String(!m.playing));
  pause.setAttribute('aria-label', pause.title = m.playing ? 'Пауза' : 'Продолжить');
  pause.innerHTML = svg(m.playing ? 'pause' : 'play') + `<span>${pause.title}</span>`;
  restButton.setAttribute('aria-pressed', String(m.view === 'mini' || m.view === 'dim'));
  showSample(m.track);
  follow(LIVE, { aim: m.aim, place: m.place, size: m.size });
});
function follow(of, now) {
  if (Object.keys(now).every((k) => JSON.stringify(now[k]) === JSON.stringify(of[k]))) return;
  Object.assign(of, now);
  if (loaded) { refresh(); fitStage(); } // the load itself does both
}
for (const f of [frame, qrFrame]) f.addEventListener('load', () => send({ type: 'ask' }));

