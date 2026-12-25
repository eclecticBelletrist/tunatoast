// Shared by toast.html and settings.html: velocity curves and plate patterns.

// [id, name, note, curve]: curve is a cubic-bezier [x1, y1, x2, y2] or { spring: damping ratio }
window.TOAST_EASINGS = [
  ['Вход', [
    ['standard', 'Стандартная', 'Быстро стартует и мягко останавливается. Подходит почти всегда (Standard)', [0.2, 0, 0, 1]],
    ['emph-decel', 'Резкий старт, долгая остановка', 'Резкий старт и долгое плавное торможение (Emphasized Decelerate)', [0.05, 0.7, 0.1, 1]],
    ['out-quart', 'Мягкая остановка', 'Мягкое торможение в конце (Ease Out Quart)', [0.25, 1, 0.5, 1]],
    ['out-quint', 'Сильная остановка', 'Торможение сильнее, чем у Quart (Ease Out Quint)', [0.22, 1, 0.36, 1]],
    ['out-expo', 'Рывок и долгая остановка', 'Почти мгновенный рывок и очень долгая остановка (Ease Out Expo)', [0.16, 1, 0.3, 1]],
    ['out-back', 'С перелётом', 'Чуть проскакивает цель и возвращается (Ease Out Back)', [0.34, 1.56, 0.64, 1]],
    ['spring-gentle', 'Пружина мягкая', 'Пружина: один небольшой отскок (Spring · Gentle)', { spring: 0.75 }],
    ['spring-bouncy', 'Пружина прыгучая', 'Пружина: несколько заметных отскоков (Spring · Bouncy)', { spring: 0.45 }],
  ]],
  ['Выход', [
    ['emph-accel', 'Медленно, потом рывок', 'Медленно начинает, потом быстро уходит (Emphasized Accelerate)', [0.3, 0, 0.8, 0.15]],
    ['in-cubic', 'Плавный разгон', 'Плавный разгон (Ease In Cubic)', [0.32, 0, 0.67, 0]],
    ['in-quint', 'Сильный разгон', 'Долго стоит и резко уходит (Ease In Quint)', [0.64, 0, 0.78, 0]],
    ['in-back', 'С замахом', 'Сначала отступает назад, потом уходит (Ease In Back)', [0.36, 0, 0.66, -0.56]],
  ]],
  ['Симметричные', [
    ['in-out-cubic', 'Плавно с двух сторон', 'Плавный разгон и плавная остановка (Ease In Out Cubic)', [0.65, 0, 0.35, 1]],
    ['in-out-sine', 'Мягко с двух сторон', 'Мягче Cubic: почти незаметные начало и конец (Ease In Out Sine)', [0.37, 0, 0.63, 1]],
    ['linear', 'Равномерно', 'Ровная скорость без разгона и торможения (Linear)', [0, 0, 1, 1]],
  ]],
];

// A damped spring sampled over t = 0..1; it has settled (to 0.2%) by t = 1.
window.toastSpring = (zeta, n = 60) => {
  const w = 6.2 / zeta, wd = w * Math.sqrt(1 - zeta * zeta);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return i === n ? 1 : 1 - Math.exp(-zeta * w * t) * (Math.cos(wd * t) + zeta * w / wd * Math.sin(wd * t));
  });
};

// The curve of an id: a bezier array or { spring }; 'custom' takes the stored bezier.
window.toastCurve = (id, custom) => {
  if (id === 'custom') return custom;
  for (const [, list] of TOAST_EASINGS) for (const e of list) if (e[0] === id) return e[3];
  return [0.2, 0, 0, 1];
};

// How far a springy entrance swings past the plate's place, [above, below] in the page's pixels. from: the start pose motion() in toast.html makes,
// h: the plate's height, which its percentages are of. Only the way up or down counts: the card stands there
window.toastBounce = (id, custom, from, h) => {
  const c = toastCurve(id, custom), y = /^translate\([^,]+, (calc\([^)]*\)|[^)]+)\)/.exec(from || '')?.[1] || '';
  let d = 0;
  for (const [, op, n, unit] of y.matchAll(/(?:\s([+-])\s)?(-?[\d.]+)(%|px)/g)) d += (op === '-' ? -1 : 1) * n * (unit === '%' ? h / 100 : 1);
  if (Array.isArray(c) || !d) return [0, 0];
  // OBS 28-30 play a bezier with one swing instead of the spring (see toastEasing)
  let over = c.spring < 0.6 ? 0.1 : 0, back = 0;
  if (CSS.supports('transition-timing-function', 'linear(0, 1)')) {
    const v = toastSpring(c.spring), peak = v.indexOf(Math.max(...v));
    over = v[peak] - 1; back = 1 - Math.min(...v.slice(peak));
  }
  const on = Math.abs(d) * over, off = Math.abs(d) * back; // on: carried past, the way it was going
  return d < 0 ? [off, on] : [on, off];
};

// CSS for a curve: cubic-bezier() or linear() for springs
window.toastEasing = (id, custom) => {
  const c = toastCurve(id, custom);
  if (Array.isArray(c)) return `cubic-bezier(${c.join(', ')})`;
  // linear() needs Chromium 113; OBS 28-30 have 103, where it would drop the whole transition
  if (!CSS.supports('transition-timing-function', 'linear(0, 1)')) return c.spring < 0.6 ? 'cubic-bezier(0.34, 1.56, 0.64, 1)' : 'cubic-bezier(0.22, 1, 0.36, 1)';
  return `linear(${toastSpring(c.spring).map((v) => +v.toFixed(4)).join(', ')})`;
};

// Plate patterns. Every one is a tile of w × h, so moving it by one tile loops seamlessly.
window.toastPattern = (kind, color, z) => {
  const c = color;
  const svg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'>${body}</svg>`)}") 0 0 / ${w}px ${h}px`;
  const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3));
  const s = Math.max(3, Math.round(z / 3));
  switch (kind) {
    case 'dots': case 'halftone':
      return { bg: `radial-gradient(${c} 28%, transparent 31%) 0 0 / ${z}px ${z}px`, w: z, h: z };
    case 'lines':
      return { bg: `linear-gradient(45deg, ${c} 0 12.5%, transparent 12.5% 50%, ${c} 50% 62.5%, transparent 62.5%) 0 0 / ${z}px ${z}px`, w: z, h: z };
    case 'grid':
      return { bg: `linear-gradient(${c} 1px, transparent 1px) 0 0 / ${z}px ${z}px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0 / ${z}px ${z}px`, w: z, h: z };
    case 'scan':
      return { bg: `linear-gradient(${c} 0 1px, transparent 1px) 0 0 / ${z}px ${s}px`, w: z, h: s };
    case 'checker':
      return { bg: `conic-gradient(${c} 0 25%, transparent 0 50%, ${c} 0 75%, transparent 0) 0 0 / ${z * 2}px ${z * 2}px`, w: z * 2, h: z * 2 };
    case 'cross': {
      const a = z * 0.3, b = z * 0.4;
      return { bg: svg(z, z, `<path d='M${z / 2} ${a}v${b}M${a} ${z / 2}h${b}' stroke='${c}' stroke-width='1.5' stroke-linecap='round'/>`), w: z, h: z };
    }
    case 'waves': {
      const w = z * 2, h = z;
      return { bg: svg(w, h, `<path d='M0 ${h / 2}Q${w / 4} ${h * 0.1} ${w / 2} ${h / 2}T${w} ${h / 2}' fill='none' stroke='${c}' stroke-width='1.5'/>`), w, h };
    }
    case 'noise': {
      const [r, g, b] = rgb(c), n = 128;
      return { bg: svg(n, n, `<filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${(2.4 / z).toFixed(3)}' numOctaves='2' stitchTiles='stitch'/>` +
        `<feColorMatrix values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 2 0 0 0 -0.8'/></filter><rect width='100%' height='100%' filter='url(#n)'/>`), w: n, h: n };
    }
    default: return { bg: 'none', w: 1, h: 1 };
  }
};

// the markup of the live indicators; their animations are CSS in toast.html (and a copy for the
// previews in settings.html)
window.TOAST_LIVE = {
  eq: '<i></i><i></i><i></i>',
  wave: [0, 1, 2, 3, 4].map((n) => `<i style="--n:${n}"></i>`).join(''),
  dot: '<b></b>', disc: '<b></b>', ring: '<b></b><b></b><u></u>',
};

// The box of a plate as it is seen: a tilted one is taller, and the second layer sticks out of it.
// k: how much its page is enlarged; pivot: the side it is turned about, the page's --origin or the wall
window.toastSeen = (s, [x, y, w, h], k, pivot, card) => {
  const turn = Math.sin((card ? s.cardRotate : s.rotate) * Math.PI / 180) * w, at = /^l/.test(pivot) ? 0 : /^r/.test(pivot) ? 1 : 0.5, ends = [-at * turn, (1 - at) * turn];
  const under = s.underOn && (!card || s.cardInherit) ? s.underY * k : 0, up = Math.min(...ends) + Math.min(0, under), down = Math.max(...ends) + Math.max(0, under);
  return [x, y + up, w, h + down - up];
};

// The toast and the QR card put at one place of the frame. The card stands on the toast's line and steps aside, to the middle of the frame, while the
// toast is up. t, c: where the sources stand (place_json() in tunatoast.lua); plate, own: what is drawn in them, [x, y, w, h] in the source's pixels.
// bounce: how far the entering toast swings past its place, [above, below] in its source's pixels; the card steps that much further.
// rest, aside: how far the card moves from where it stands alone; over: the same sideways, to end where the toast ends;
// fits: there is room for both in the card's source; touch: standing alone it lies on the toast. null: they have nothing to share
window.toastStack = (t, plate, c, own, bounce = [0, 0]) => {
  if (!t || !c || t.turned || c.turned) return null;
  const GAP = 12, EDGE = 8, q = (c.l + c.w + c.r) / (t.l + t.w + t.r); // the toast's pixels in the card's
  const x = (t.l + plate[0]) * q - c.l, y = (t.t + plate[1]) * q - c.t, w = plate[2] * q, h = plate[3] * q, middle = y + h / 2; // the toast, as seen from the card's source
  if (!(q > 0) || x >= own[0] + own[2] || x + w <= own[0] || middle < 0 || middle > c.h) return null;
  const up = middle >= c.h / 2 - 1, last = Math.max(EDGE, c.h - EDGE - own[3]);
  const rest = Math.max(EDGE, Math.min(last, up ? y + h - own[3] : y)), aside = up ? y - bounce[0] * q - GAP - own[3] : y + h + bounce[1] * q + GAP;
  const flush = [x - own[0], x + w - own[0] - own[2], x + (w - own[2]) / 2 - own[0]].reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
  const over = Math.abs(flush) > 40 ? 0 : Math.max(EDGE - own[0], Math.min(c.w - EDGE - own[2] - own[0], flush)); // further off they were put apart on purpose
  return { rest: rest - own[1], aside: aside - own[1], over, fits: aside >= EDGE && aside <= last, touch: y < own[1] + own[3] && y + h > own[1] };
};
