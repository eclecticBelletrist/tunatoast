const STORE_KEY = 'tunaToastSettings';
const SERVED = location.protocol.startsWith('http');
// The browser's own settings of this page (fold state, zoom, recent colours...) are minor: when the storage is denied, full or holds junk the editor
// goes on and keeps them in memory for this visit. The settings and templates themselves never go through here.
const memory = {};
const store = {
  get(k) { if (k in memory) return memory[k]; try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { memory[k] = String(v); try { localStorage.setItem(k, v); } catch { /* denied or full: memory has it */ } },
};

// ---- 16px line icons
const I = {
  plug: '<path d="M5.5 2v3M10.5 2v3M3.5 5h9v2a4 4 0 0 1-4 4h-1a4 4 0 0 1-4-4zM8 11v3"/>',
  chev: '<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>',
  guides: '<path d="M5 1v14M11 1v14M1 5h14M1 11h14"/>',
  again: '<path d="M2 7a6 6 0 1 1 1 5M2 2v5h5"/>',
  plus: '<path d="M8 3.5v9M3.5 8h9"/>',
  minus: '<path d="M3.5 8h9"/>',
  width: '<path d="M2.5 8h11M5 5.5 2.5 8 5 10.5M11 5.5l2.5 2.5-2.5 2.5"/>',
  padding: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><rect x="5.5" y="5.5" width="5" height="5" rx=".5"/>',
  rotate: '<path d="M12.5 8a4.5 4.5 0 1 1-1.3-3.2M12.5 2.5v3h-3"/>',
  skew: '<path d="M5.5 3.5h8l-3 9h-8z"/>',
  size: '<path d="M3 13 13 3M8.5 3H13v4.5M3 8.5V13h4.5"/>',
  radius: '<path d="M3 13V8a5 5 0 0 1 5-5h5"/>',
  corner: '<path d="M4 12V7.5A3.5 3.5 0 0 1 7.5 4H12"/>',
  fontsize: '<path d="M1.5 4.5v-1h8v1M5.5 3.5v9M4 12.5h3M9.5 9v-1h5v1M12 8v4.5M11 12.5h2"/>',
  spacing: '<path d="M2 3v10M14 3v10M5 12l3-8 3 8M6.2 9.5h3.6"/>',
  italic: '<path d="M7 3.5h5M4 12.5h5M10 3.5l-4 9"/>',
  caps: '<path d="m1.5 12 3-8 3 8M2.6 9.5h3.8M8.5 12l3-8 3 8M9.6 9.5h3.8"/>',
  speed: '<path d="M3.2 11.5a5.5 5.5 0 1 1 9.6 0M8 9l2.5-2.5"/>',
  pixel: '<path d="M2.5 2.5h3.7v3.7H2.5zM9.8 2.5h3.7v3.7H9.8zM6.2 6.2h3.6v3.6H6.2zM2.5 9.8h3.7v3.7H2.5zM9.8 9.8h3.7v3.7H9.8z" fill="currentColor" stroke="none"/>',
  angle: '<path d="M2.5 13h11M2.5 13l8-8M7.5 13a5 5 0 0 0-1.5-3.5"/>',
  blur: '<path d="M8 2.2c2.5 2.8 4.3 5 4.3 7.3a4.3 4.3 0 0 1-8.6 0c0-2.3 1.8-4.5 4.3-7.3z"/>',
  opacity: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M8 2.5h3.5a2 2 0 0 1 2 2V8H8zM8 8v5.5H4.5a2 2 0 0 1-2-2V8z" fill="currentColor"/>',
  step: '<rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M6.2 2.5v11M9.8 2.5v11M2.5 6.2h11M2.5 9.8h11"/>',
  stroke: '<path d="M2.5 4h11"/><path d="M2.5 8h11" stroke-width="2"/><path d="M2.5 12.5h11" stroke-width="3"/>',
  dx: '<path d="M2.5 8h10M10 5.5l2.5 2.5-2.5 2.5"/>',
  dy: '<path d="M8 2.5v10M5.5 10 8 12.5l2.5-2.5"/>',
  spread: '<rect x="5" y="5" width="6" height="6" rx="1"/><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" stroke-dasharray="2 2"/>',
  split: '<rect x="2.5" y="3.5" width="11" height="9" rx="1.5"/><path d="M7 3.5 9 12.5"/>',
  round: '<path d="M3.5 13V8.5a5 5 0 0 1 5-5H13"/>',
  cut: '<path d="M3.5 13V7.5l4-4H13"/>',
  link: '<path d="M6.5 9.5l3-3M7 4.5l1.2-1.2a2.6 2.6 0 0 1 3.7 3.7L10.7 8.2M9 11.5l-1.2 1.2a2.6 2.6 0 0 1-3.7-3.7L5.3 7.8"/>',
  soft: '<path d="M2.5 13.5V8a5.5 5.5 0 0 1 5.5-5.5h5.5"/><path d="M6 13.5V9a3 3 0 0 1 3-3h4.5"/>',
  hug: '<path d="M1.5 8h5M4.5 6l2 2-2 2M14.5 8h-5M11.5 6l-2 2 2 2"/>',
  fixed: '<path d="M2.5 3v10M13.5 3v10M2.5 8h11"/>',
  graph: '<path d="M2.5 13.5V2.5M2.5 13.5h11"/><path d="M2.5 13.5c5 0 4-10 11-10"/>',
  play: '<path d="M5 3.5v9l7-4.5z"/>',
  // sections
  pipette: '<path d="m9.5 3.5 3 3M10.5 5.5l-6 6-.5 2.5 2.5-.5 6-6M11 2.5a1.4 1.4 0 0 1 2.5 2l-1 1-2-2z"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  eyeOff: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/><path d="M2.5 13.5 13.5 2.5"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2v3.6M8 5.2v.1"/>',
  alert: '<path d="M8 2.2 14 12.8H2z"/><path d="M8 6.6v2.8M8 11.2v.1"/>',
  frame: '<rect x="2" y="4.5" width="12" height="7" rx="2"/>',
  fill: '<path d="M7 3.5 11.8 8.3l-4.3 4.3a1.2 1.2 0 0 1-1.8 0l-3-3a1.2 1.2 0 0 1 0-1.8zM5 1.5l2 2M2.5 8.5h9"/><path d="M13.5 10.5s1.2 1.5 1.2 2.4a1.2 1.2 0 0 1-2.4 0c0-.9 1.2-2.4 1.2-2.4z"/>',
  outline: '<rect x="2" y="2" width="12" height="12" rx="3.5"/><rect x="4.75" y="4.75" width="6.5" height="6.5" rx="1.25"/>',
  sparkle: '<path d="M8 2.5 9.3 6.7 13.5 8 9.3 9.3 8 13.5 6.7 9.3 2.5 8 6.7 6.7z"/>',
  image: '<rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="m2.5 11 3.5-3.5 3 3 1.5-1.5 3 3"/><circle cx="10.5" cy="5.5" r="1"/>',
  text: '<path d="M3 4.5v-2h10v2M8 2.5v11M6 13.5h4"/>',
  title: '<path d="M4 3v10M12 3v10M4 8h8"/>',
  person: '<circle cx="8" cy="5.5" r="2.5"/><path d="M3 13.5a5 5 0 0 1 10 0"/>',
  tag: '<path d="M2.5 2.5h5l6 6-5 5-6-6z"/><circle cx="5.5" cy="5.5" r=".8"/>',
  accent: '<path d="M8 2a6 6 0 1 0 0 12c.9 0 1.4-.6 1.4-1.3 0-.8-.7-1.1-.7-1.9s.6-1.3 1.4-1.3h1.5A2.4 2.4 0 0 0 14 7.1C14 4.3 11.3 2 8 2z"/><path d="M4.8 8.2v.1M6 5.2v.1M9.6 4.8v.1" stroke-width="2"/>',
  clock: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.5"/>',
  motion: '<path d="M2.5 8h5M2.5 5h3M2.5 11h3"/><circle cx="11" cy="8" r="2.5"/>',
  // left element
  cover: '<rect x="2" y="2" width="12" height="12" rx="2.5"/><path d="M7.3 10.5V5l3.2 1.2"/><circle cx="5.9" cy="10.5" r="1.4"/>',
  note: '<path d="M6 12V3.5l7-1.5V10"/><circle cx="4.5" cy="12" r="1.5"/><circle cx="11.5" cy="10" r="1.5"/>',
  bars: '<path d="M3.5 13V8M6.5 13V4M9.5 13V7M12.5 13v-3"/>',
  upload: '<path d="M8 10.5V2.5M5 5.5l3-3 3 3"/><path d="M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10"/>',
  none: '<circle cx="8" cy="8" r="5.5"/><path d="M4.2 11.8l7.6-7.6"/>',
  disc: '<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="1.5"/>',
  album: '<rect x="2" y="3.5" width="8" height="9" rx="1"/><path d="M10 4.3a4 4 0 0 1 0 7.4"/>',
  // outline alignment and style
  inside: '<rect x="2.5" y="2.5" width="11" height="11" rx="2" stroke-dasharray="1.5 2"/><rect x="5" y="5" width="6" height="6" rx="1" stroke-width="2"/>',
  center: '<rect x="2.5" y="2.5" width="11" height="11" rx="2" stroke-width="2"/>',
  outside: '<rect x="5" y="5" width="6" height="6" rx="1" stroke-dasharray="1.5 2"/><rect x="2.5" y="2.5" width="11" height="11" rx="2.5" stroke-width="2"/>',
  solid: '<path d="M2.5 8h11" stroke-width="2"/>',
  dashed: '<path d="M2.5 8h11" stroke-dasharray="2.6 1.6" stroke-linecap="butt" stroke-width="2"/>',
  dotted: '<path d="M2.6 8h11" stroke-dasharray="0 3.6" stroke-width="2.2"/>',
  // entrances
  aSlide: '<rect x="8" y="4.5" width="5.5" height="7" rx="1"/><path d="M2 8h4M4.5 6.5 6 8 4.5 9.5"/>',
  aRise: '<rect x="4.5" y="2.5" width="7" height="6" rx="1"/><path d="M8 14v-3.5M6.5 12 8 10.5 9.5 12"/>',
  aFocus: '<path d="M2 6V3a1 1 0 0 1 1-1h3m4 0h3a1 1 0 0 1 1 1v3m0 4v3a1 1 0 0 1-1 1h-3m-4 0H3a1 1 0 0 1-1-1v-3"/><circle cx="8" cy="8" r="2"/>',
  aZoom: '<circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.5 3.5M7 5v4M5 7h4"/>',
  aCenter: '<path d="M8 3v10M1.5 8h4m-2-2-2 2 2 2M14.5 8h-4m2-2 2 2-2 2"/>',
  aFade: '<rect x="3" y="4.5" width="10" height="7" rx="1" stroke-dasharray="2 2"/>',
  aWipe: '<rect x="2.5" y="4.5" width="11" height="7" rx="1" stroke-dasharray="2 2"/><path d="M2.5 4.5h5v7h-5z" fill="currentColor"/>',
  aFlip: '<path d="M8 2v12" stroke-dasharray="1.5 2"/><path d="M5.5 4.5v7H2zM10.5 4.5v7H14z"/>',
  aSwing: '<path d="M3 2.5v11"/><path d="M3 3.5 11.5 5.5v5L3 12.5"/>',
  aDrop: '<path d="M8 2v4M6.3 4.5 8 6.2l1.7-1.7"/><rect x="4" y="9" width="8" height="4.5" rx="1"/>',
  idle: '<path d="M2 9c1.5-3.5 3-3.5 4.5 0S9.5 12.5 11 9s2-3.5 3-1"/>',
};
Object.assign(I, {
  rest: '<path d="M13.5 9.5A5.8 5.8 0 0 1 6.5 2.5a5.8 5.8 0 1 0 7 7z"/>',
  undo: '<path d="M6 3.5 3 6.5l3 3M3 6.5h6.5a3.5 3.5 0 0 1 0 7H7"/>',
  redo: '<path d="m10 3.5 3 3-3 3M13 6.5H6.5a3.5 3.5 0 0 0 0 7H9"/>',
  loop: '<path d="M3 8a5 5 0 0 1 8.5-3.5L13 6M13 8a5 5 0 0 1-8.5 3.5L3 10M13 3v3h-3M3 13v-3h3"/>',
  qr: '<rect x="2.5" y="2.5" width="4" height="4" rx=".8"/><rect x="9.5" y="2.5" width="4" height="4" rx=".8"/><rect x="2.5" y="9.5" width="4" height="4" rx=".8"/><path d="M9.5 9.5h1.5v1.5H9.5zM12 12h1.5v1.5H12zM12 9.5h1.5M9.5 12.5V14"/>',
  pause: '<path d="M5.5 3.5v9M10.5 3.5v9"/>',
  skip: '<path d="M3.5 3.5 10 8l-6.5 4.5zM12.5 3.5v9"/>',
  simple: '<path d="M2.5 8h11"/><circle cx="6" cy="8" r="1.9" fill="currentColor"/>',
  all: '<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/><circle cx="5" cy="4" r="1.5" fill="currentColor"/><circle cx="10.5" cy="8" r="1.5" fill="currentColor"/><circle cx="7" cy="12" r="1.5" fill="currentColor"/>',
  journal: '<path d="M4 2.5h8v11H4zM6.5 5.5h3M6.5 8h3M6.5 10.5h2"/>',
  save: '<path d="M3 3.5a1 1 0 0 1 1-1h6.5l2.5 2.5v7.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M5.5 2.5v3h4v-3M5.5 13.5v-4h5v4"/>',
  copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5v-2a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2"/>',
  check: '<path d="m3.5 8.5 3 3 6-7"/>',
  shot: '<path d="M2.5 5.5a1 1 0 0 1 1-1h2l1-1.5h3l1 1.5h2a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1z"/><circle cx="8" cy="8.5" r="2.3"/>',
  picture: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="m3 11.5 3-3 2.5 2.5 2-2 3 3"/><circle cx="10.5" cy="6" r=".8"/>',
  drag: '<path d="M6 3.5v.01M6 8v.01M6 12.5v.01M10 3.5v.01M10 8v.01M10 12.5v.01" stroke-width="2.2"/>',
});
const svg = (name) => `<svg class="i" viewBox="0 0 16 16" aria-hidden="true">${I[name]}</svg>`;

// ---- curves: a small SVG of any easing, from a bezier or a sampled spring
const bez = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
function curvePoints(c, n = 48) {
  if (Array.isArray(c)) return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [bez(t, c[0], c[2]), bez(t, c[1], c[3])]; });
  const pts = toastSpring(c.spring, n);
  return pts.map((y, i) => [i / n, y]);
}
// x 0..1 over [x0, x1], y lo..hi over [y1, y0] (SVG y grows down)
function curvePath(c, box, lo = -0.5, hi = 1.5) {
  const [x0, y0, x1, y1] = box;
  return 'M' + curvePoints(c).map(([x, y]) => `${(x0 + x * (x1 - x0)).toFixed(1)} ${(y1 - (y - lo) / (hi - lo) * (y1 - y0)).toFixed(1)}`).join('L');
}
const thumb = (c) => `<svg class="thumb" viewBox="0 0 22 22" aria-hidden="true"><path d="${curvePath(c, [3, 3, 19, 19], -0.35, 1.35)}"/></svg>`;
// run a dot along a track with the curve itself
function roll(ball, easing, ms = 700) {
  const dot = ball.firstChild;
  dot.style.transition = 'none';
  dot.style.transform = 'translateX(0)';
  void dot.offsetWidth;
  dot.style.transition = `transform ${ms}ms ${easing}`;
  dot.style.transform = `translateX(${ball.clientWidth - 4}px)`;
}

// sample palette for previews of fills drawn from the cover
const P1 = '#e4572e', P2 = '#21304f', P3 = '#ecdfc6';

// ---- what the inspector shows
const cover = (s) => s.media === 'cover';
const live = (s) => s.media === 'live';
const oneLine = (s) => s.text === 'line' || s.text === 'ticker';
const DYNAMIC = ['cover', 'liveBlur', 'coverColor', 'coverGradient', 'flow', 'aura', 'duotone'];
const dyn = (s) => DYNAMIC.includes(s.bg);
const limits = (key) => ({ min: TOAST_RANGES[key][0], max: TOAST_RANGES[key][1] });
const num = (key, label, icon, step, unit = '', more = {}) => ({ t: 'num', key, label, icon, ...limits(key), step, unit, ...more });
const pct = (key, label, more) => num(key, label, 'opacity', 0.01, '%', { scale: 100, ...more });
const WEIGHT_NAMES = { 100: 'Тонкий', 200: 'Сверхсветлый', 300: 'Светлый', 400: 'Обычный', 500: 'Средний', 600: 'Полужирный', 700: 'Жирный', 800: 'Сверхжирный', 900: 'Чёрный' };

// the same block for the title (t) and the artist (a)
function textSection(r, title, icon, sizeKey, colorKey, when) {
  return { title, icon, when, rows: [
    { t: 'font', key: r + 'Font' },
    [{ t: 'weight', key: r + 'Weight', font: r + 'Font' }, num(sizeKey, 'Размер шрифта', 'fontsize', 1, 'px')],
    [num(r + 'Spacing', 'Разрядка', 'spacing', 1), { t: 'flags', opts: { [r + 'Italic']: ['italic', 'Курсив'], [r + 'Upper']: ['caps', 'Прописные'] } }],
    { t: 'color', key: colorKey, label: 'Цвет текста' },
    { t: 'note', kind: 'tip', text: '«Авто» заменяет цвет в превью для читаемости.', go: 'textContrast', when: (s) => s.textContrast !== 'off' && autoInk[r] },
  ], layers: [
    { name: 'Обводка', has: (s) => s[r + 'Stroke'] > 0, add: { [r + 'Stroke']: 2 }, remove: { [r + 'Stroke']: 0 },
      rows: [[{ t: 'color', key: r + 'StrokeColor', label: 'Цвет обводки' }, num(r + 'Stroke', 'Толщина обводки', 'stroke', 0.5, 'px')]] },
    { name: 'Тень', has: (s) => s[r + 'Shadow'] !== 'none', add: { [r + 'Shadow']: 'soft' }, remove: { [r + 'Shadow']: 'none' },
      rows: [[{ t: 'seg', key: r + 'Shadow', label: 'Вид тени', opts: { soft: 'Мягкая', hard: 'Жёсткая' } },
              { t: 'color', key: r + 'ShadowColor', label: 'Цвет тени', when: (s) => s[r + 'Shadow'] === 'hard' }]] },
    { name: 'Подложка', has: (s) => s[r + 'Box'] === 'box', add: { [r + 'Box']: 'box' }, remove: { [r + 'Box']: 'none' },
      rows: [{ t: 'color', key: r + 'BoxColor', label: 'Цвет подложки' }] },
    { name: 'Инверсия', has: (s) => !!s[r + 'Invert'], add: { [r + 'Invert']: true }, remove: { [r + 'Invert']: false },
      rows: [{ t: 'note', kind: 'tip', text: 'Белый текст, который переворачивает цвет того, что под ним: на светлом станет тёмным, на цветном — контрастным. Работает по плашке, обложке и узору внутри тоста и карточки, поверх видео в OBS — нет.' }] },
  ] };
}

const FILLS = [
  ['Статичные', {
    solid: { label: 'Цвет', bg: '#3a3d46' },
    split: { label: 'Два цвета', bg: `linear-gradient(110deg, ${P1} 50%, ${P2} 50%)` },
    gradient: { label: 'Градиент', bg: `linear-gradient(110deg, ${P1}, ${P2})` },
    radial: { label: 'Радиальный', bg: `radial-gradient(circle at 30% 50%, ${P1}, ${P2} 75%)` },
    none: { label: 'Без заливки', bg: 'conic-gradient(#3a3a40 0 25%, #26262a 0 50%, #3a3a40 0 75%, #26262a 0) 0 0 / 10px 10px' },
  }],
  ['По обложке трека', {
    cover: { label: 'Размытие', bg: `radial-gradient(circle at 25% 30%, ${P1}, transparent 60%), radial-gradient(circle at 80% 75%, ${P2}, transparent 60%), ${P3}` },
    coverColor: { label: 'Цвет обложки', bg: P1 },
    coverGradient: { label: 'Градиент', bg: `linear-gradient(110deg, ${P1}, ${P2}, ${P3})` },
    duotone: { label: 'Дуотон', bg: `linear-gradient(110deg, ${P2}, ${P1})` },
  }],
  ['По обложке, в движении', {
    liveBlur: { label: 'Живое размытие', bg: `radial-gradient(circle at 65% 35%, ${P1}, transparent 60%), radial-gradient(circle at 20% 80%, ${P2}, transparent 60%), ${P3}` },
    flow: { label: 'Переливы', bg: `radial-gradient(circle at 25% 20%, ${P3}, transparent 55%), radial-gradient(circle at 75% 85%, ${P2}, transparent 55%), ${P1}` },
    aura: { label: 'Аура', bg: `conic-gradient(from 40deg, ${P1}, ${P2}, ${P3}, ${P1})` },
  }],
];
const PATTERN_NAMES = { dots: 'Точки', halftone: 'Полутон', lines: 'Штрих', grid: 'Сетка', scan: 'Строки', checker: 'Шахматка', cross: 'Плюсы', waves: 'Волны', noise: 'Зерно' };
const patternCards = Object.fromEntries(Object.entries(PATTERN_NAMES).map(([k, label]) => {
  const p = toastPattern(k, '#d6d6de', k === 'noise' ? 14 : 8);
  return [k, { label, bg: `${p.bg}, #1a1a1d`, mask: k === 'halftone' }];
}));
const DISC = (layers) => `radial-gradient(circle closest-side, #0b0b0c 0 8%, transparent 9%), ${layers}`;
const PRINT = `conic-gradient(from 30deg, ${P1}, ${P2}, ${P3}, ${P1})`;

// mini drawings of where the progress goes and how it looks
const FG = '#e9e9ec', DIM = '#4a4a52';
const MINI = (inner, plain) => `<svg class="mini" viewBox="0 0 48 26" aria-hidden="true"><rect x="1" y="1" width="46" height="24" rx="4" fill="#2c2c31"/>` +
  `<rect x="5" y="5" width="11" height="11" rx="2" fill="#55555c"/><rect x="20" y="6" width="17" height="3" rx="1.5" fill="#8a8a93"/>` +
  (plain ? '' : `<rect x="20" y="11" width="11" height="2" rx="1" fill="#5e5e66"/>`) + inner + '</svg>';
const LINE = (inner) => `<svg class="mini line" viewBox="0 0 48 12" aria-hidden="true">${inner}</svg>`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const TL = (inner) => `<svg class="mini" viewBox="0 0 48 26" aria-hidden="true"><path d="M2 23.5h44" stroke="${DIM}"/>` +
  `<path d="M4 20v7M27 20v7" stroke="${FG}" stroke-opacity=".5"/>${inner}</svg>`;
const BLOCK = (x, w, h = 12, o = 1) => `<rect x="${x}" y="${21 - h}" width="${w}" height="${h}" rx="2" fill="${FG}" fill-opacity="${o}"/>`;
const SHOW_MODES = {
  change: { label: 'Смена', html: TL(BLOCK(4, 11) + BLOCK(27, 11)) },
  mini: { label: 'До обложки', html: TL(BLOCK(4, 10) + BLOCK(14, 13, 6) + BLOCK(27, 10) + BLOCK(37, 9, 6)) },
  dim: { label: 'Тускло', html: TL(BLOCK(4, 10) + BLOCK(14, 13, 12, 0.3) + BLOCK(27, 10) + BLOCK(37, 9, 12, 0.3)) },
  always: { label: 'Всегда', html: TL(BLOCK(4, 42)) },
  hotkey: { label: 'По клавише', html: TL(`<rect x="13" y="3" width="10" height="7" rx="1.5" fill="none" stroke="${FG}"/>` + BLOCK(16, 14)) },
};
SHOW_MODES.mini.off = (s) => s.media === 'none' ? 'Нет картинки: сворачивать нечего' : '';
const MODE_HELP = {
  change: 'Появляется при смене трека на время ниже и уходит.',
  mini: 'Появляется целиком при смене трека, потом сворачивается до обложки и остаётся. Следующий трек, горячая клавиша или напоминание снова раскрывают название.',
  dim: 'Появляется при смене трека, потом остаётся полупрозрачным: видно, что играет, но не отвлекает.',
  always: 'Висит, пока играет музыка. На каждом новом треке заново проигрывает появление.',
  hotkey: 'Сам не появляется: только по горячей клавише «Тост: показать» и по напоминаниям ниже, если они включены.',
};
// what the server says is playing now: the links Spicetify gives (known: the first answer has come)
const LIVE = { known: false, heard: false, script: false, links: null, place: null, size: [400, 84], aim: { wall: 'r', at: 'r', soft: false, on: false }, card: { heard: false, place: null, size: [170, 197], aim: { wall: 'r', at: 'r', soft: false, on: false } } }; // place: the source in the frame, as OBS has it; aim: what the preview makes of it; card: the same of the card's source, and the size of the card itself; heard: the source is in OBS and answers; script: so does the OBS script
// side of the QR in the frame and how many pixels a module gets, quiet zone of two modules a side included; null: there is nothing to draw.
// The example link of the preview stands in for a Spotify source. Measured (tests/qr, ZXing-C++ on 90 frames at 1080p and brought down to 720p): from 3.5 px a module 36 of 36 are read in both;
// 2.5 to 3.5: all at 1080p, 10 of 12 at 720p; under 2.5 px even 1080p loses frames. Dots lose earlier than squares.
const SAMPLE_LINK = 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC';
function qrSmall(s) {
  const link = s.cardSource === 'custom' ? s.cardLink : SAMPLE_LINK, info = toastQRInfo(link);
  // measured: under 3.5 px for a module (with the quiet zone) phones fail more and more often
  return !info.empty && !info.tooLong && toastQRSide(s) / (info.modules + 4) < 3.5;
}
const luminance = (h) => { const n = parseInt(h.slice(1), 16), f = (v) => ((v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    return .2126 * f(n >> 16 & 255) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255); };
const QR_CONTRAST = (s) => { // QR needs dark modules on a light paper; warn when they are too close
  return (luminance(s.cardPaper) + .05) / (luminance(s.cardInk) + .05);
};
const PROGRESS_WHERE = {
  none: { label: 'Нет', icon: 'none' },
  inline: { label: 'Под текстом', html: MINI(`<rect x="20" y="18" width="23" height="2" rx="1" fill="${DIM}"/><rect x="20" y="18" width="12" height="2" rx="1" fill="${FG}"/>`) },
  edge: { label: 'Снизу', html: MINI(`<path d="M1 22.5h46" stroke="${DIM}" stroke-width="2"/><path d="M1 22.5h24" stroke="${FG}" stroke-width="2"/>`) },
  top: { label: 'Сверху', html: MINI(`<path d="M1 2.5h46" stroke="${DIM}" stroke-width="2"/><path d="M1 2.5h24" stroke="${FG}" stroke-width="2"/>`) },
  outline: { label: 'По контуру', html: MINI(`<rect x="1" y="1" width="46" height="24" rx="4" fill="none" stroke="${DIM}" stroke-width="1.5"/>` +
    `<path d="M24 1H43a4 4 0 0 1 4 4V21a4 4 0 0 1-4 4H30" fill="none" stroke="${FG}" stroke-width="1.5"/>`) },
  ring: { label: 'Вокруг обложки', html: MINI(`<rect x="3" y="3" width="15" height="15" rx="3" fill="none" stroke="${DIM}" stroke-width="1.5"/>` +
    `<path d="M10.5 3H15a3 3 0 0 1 3 3V15a3 3 0 0 1-3 3H10" fill="none" stroke="${FG}" stroke-width="1.5"/>`) },
  wash: { label: 'Заливкой', html: MINI(`<path d="M5 1H26V25H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4z" fill="${FG}" opacity=".18"/><path d="M26 1v24" stroke="${FG}" stroke-width="1.5"/>`, true) },
};
const LINE_STYLES = ['line', 'segments', 'dots'];
const PROGRESS_STYLES = {
  line: { label: 'Линия', html: LINE(`<path d="M3 6h42" stroke="${DIM}" stroke-width="3" stroke-linecap="round"/><path d="M3 6h22" stroke="${FG}" stroke-width="3" stroke-linecap="round"/>`) },
  segments: { label: 'Блоки', html: LINE(range(8, (i) => `<rect x="${2 + i * 5.6}" y="4.5" width="4" height="3" fill="${i < 4 ? FG : DIM}"/>`)) },
  dots: { label: 'Точки', html: LINE(range(11, (i) => `<circle cx="${3 + i * 4.2}" cy="6" r="1.4" fill="${i < 6 ? FG : DIM}"/>`)) },
  wave: { label: 'Волна', html: LINE(`<path d="M3 6q2.5-4 5 0t5 0 5 0 5 0" fill="none" stroke="${FG}" stroke-width="1.6" stroke-linecap="round"/><path d="M27 6h18" stroke="${DIM}" stroke-width="1.6" stroke-linecap="round"/>`) },
  bars: { label: 'Пики', html: LINE(range(15, (i) => { const h = [3, 5, 8, 6, 10, 7, 9, 5, 8, 10, 6, 7, 4, 6, 3][i];
    return `<rect x="${2 + i * 3}" y="${6 - h / 2}" width="2" height="${h}" fill="${i < 8 ? FG : DIM}"/>`; })) },
};
const PROGRESS_FAMILIES = { line: PROGRESS_STYLES.line, wave: PROGRESS_STYLES.wave, bars: PROGRESS_STYLES.bars };
PROGRESS_FAMILIES.line = { ...PROGRESS_STYLES.line, label: 'Линия' };
PROGRESS_WHERE.ring.off = PROGRESS_WHERE.wash.off = (s) => s.media === 'none' ? 'Нет картинки: включите её в разделе «Картинка»' : '';
const bar = (s) => ['inline', 'edge', 'top'].includes(s.progress);
const trace = (s) => ['outline', 'ring'].includes(s.progress);
const drawn = (s) => bar(s) || trace(s);

const ANIM_ICON = { slide: 'aSlide', rise: 'aRise', fade: 'aFade', reveal: 'aWipe', flip: 'aFlip', swing: 'aSwing', drop: 'aDrop' };
const ANIM_CARDS = Object.fromEntries(Object.entries(TOAST_ANIMS).map(([k, f]) => [k, { label: f.label, icon: ANIM_ICON[k] }]));
// variants that read best with an overshoot: the curve follows them, unless the user chose their own
const CURVE_HINT = { 'flip/x': 'out-back', 'flip/y': 'out-back', 'slide/stretch': 'out-back', 'rise/stretch': 'out-back', 'drop/sticker': 'out-back', 'drop/toss': 'out-back', 'drop/fall': 'spring-bouncy' };
function curveFor(anim, variant) {
  const mine = new Set([TOAST_DEFAULTS.enterCurve, ...Object.values(CURVE_HINT)]);
  if (!mine.has(S.enterCurve)) return {};
  return { enterCurve: CURVE_HINT[anim + '/' + variant] || TOAST_DEFAULTS.enterCurve };
}
// the still part of each thumbnail: where the plate goes, so motions differ without hovering
const IDLE_PATH = {
  float: '<path d="M7 4v18M4 7l3-3 3 3M4 19l3 3 3-3"/><rect x="13" y="1.5" width="22" height="8" rx="2" stroke-dasharray="2 2"/>',
  paper: '<path d="M10 4 7 7l3 2M38 4l3 3-3 2M10 17l-3 3 3 2M38 17l3 3-3 2"/>',
  sway: '<rect x="13" y="8" width="22" height="10" rx="2" transform="rotate(18 24 13)" stroke-dasharray="2 2"/><path d="M12 3q12-5 24 0M15 1l-3 2 3 2M33 1l3 2-3 2"/>',
  breathe: '<rect x="8" y="3" width="32" height="20" rx="4" stroke-dasharray="2 2"/>',
  drift: '<path d="M24 2 43 13 24 24 5 13z" stroke-dasharray="2 2"/><path d="m39 7 4 6-7 1"/>',
  flip: '<path d="M39 3l5 2v16l-5 2z"/><path d="M13 5q11-6 22 0M32 1l3 4-5 1"/>',
  glint: '<path class="g" d="M22 20l7-14M27 20l7-14"/>',
};
const IDLE = Object.fromEntries([['none', 'Нет'], ['float', 'Левитация'], ['paper', 'Бумага'], ['sway', 'Качание'], ['breathe', 'Дыхание'], ['drift', 'Смещение'], ['flip', 'Переворот'], ['glint', 'Блик']]
  .map(([k, label]) => [k, k === 'none' ? { label, icon: 'none' } : { label, html: `<span class="ibw"><svg viewBox="0 0 48 26" aria-hidden="true"${k === 'glint' ? ' class="over"' : ''}>${IDLE_PATH[k]}</svg><span class="ib ${k}"></span></span>` }]));
// a QR card sketch: the code and the lines of text beside or under it
const QRM = (stack, title, text) => {
  const qr = stack ? 'x="17" y="3"' : 'x="6" y="5"', q = stack ? [17, 3] : [6, 5];
  const tx = stack ? 14 : 24, w = stack ? 20 : 18, y0 = stack ? 18 : 8;
  return `<svg class="mini" viewBox="0 0 48 26" aria-hidden="true"><rect x="1" y="1" width="46" height="24" rx="4" fill="#2c2c31"/>` +
    `<rect ${qr} width="14" height="14" rx="2" fill="#e6e6ea"/><path d="M${q[0] + 2} ${q[1] + 2}h4v4h-4zM${q[0] + 8} ${q[1] + 8}h4v4h-4zM${q[0] + 8} ${q[1] + 2}h2v2h-2z" fill="#2c2c31"/>` +
    (title ? `<rect x="${tx}" y="${y0}" width="${w}" height="3" rx="1.5" fill="${FG}"/>` : '') +
    (text ? `<rect x="${tx}" y="${y0 + (title ? 5 : 0)}" width="${w * .75}" height="2" rx="1" fill="#8a8a93"/>` : '') + '</svg>';
};
const QRD = (kind) => {
  const qr = (x, y, n = 14) => `<rect x="${x}" y="${y}" width="${n}" height="${n}" rx="2" fill="#e6e6ea"/><path d="M${x + 2} ${y + 2}h4v4h-4zM${x + 8} ${y + 8}h4v4h-4z" fill="#2c2c31"/>`;
  const line = (x, y, w, c = FG) => `<rect x="${x}" y="${y}" width="${w}" height="2.6" rx="1.3" fill="${c}"/>`;
  const wrap = (b) => `<svg class="mini" viewBox="0 0 48 26" aria-hidden="true">${b}</svg>`;
  return {
    toast: wrap(`<rect x="1" y="1" width="46" height="24" rx="4" fill="#2c2c31"/>${qr(6, 6, 14)}${line(24, 9, 18)}${line(24, 14, 12, DIM)}`),
    ticket: wrap(`<path d="M3 3h42a2 2 0 0 1 2 2v5.5a2.5 2.5 0 0 0 0 5V21a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-5.5a2.5 2.5 0 0 0 0-5V5a2 2 0 0 1 2-2z" fill="#2c2c31" transform="translate(0 0)"/><path d="M22 4v18" stroke="${DIM}" stroke-dasharray="1.5 1.5"/>${qr(5, 6, 14)}${line(26, 9, 16)}${line(26, 14, 10, DIM)}`),
    sticker: wrap(`<g transform="rotate(-4 24 13)"><rect x="9" y="1.5" width="30" height="23" rx="5" fill="#e8b03a" stroke="#fff" stroke-width="1.6"/>${qr(17, 4, 10)}${line(14, 17, 20, '#222')}</g>`),
    minimal: wrap(`${qr(17, 2, 13)}${line(14, 18, 20)}${line(18, 22, 12, DIM)}`),
    brackets: wrap(`<path d="M9 8V4h4M35 4h4v4M39 18v4h-4M13 22H9v-4" fill="none" stroke="${FG}" stroke-width="1.4"/>${qr(17, 6, 14)}${line(18, 22.5, 12, DIM)}`),
    capsule: wrap(`<rect x="2" y="6" width="44" height="14" rx="7" fill="#2c2c31"/>${qr(5, 8, 10)}${line(19, 10, 20)}${line(19, 14.5, 13, DIM)}`),
  }[kind];
};
const QRS = (dots) => `<svg class="mini" viewBox="0 0 48 26" aria-hidden="true"><rect x="1" y="1" width="46" height="24" rx="4" fill="#2c2c31"/>` +
  [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => (r + c) % 2 === 0 || (r === 1 && c === 1) ? (dots ? `<circle cx="${17 + c * 7}" cy="${6.5 + r * 6.5}" r="2.4" fill="${FG}"/>` : `<rect x="${14.8 + c * 7}" y="${4.3 + r * 6.5}" width="4.4" height="4.4" fill="${FG}"/>`) : '')).join('') + '</svg>';

const sideUnavailable = (s) => {
  const fixed = (s.animation === 'reveal' && s.animVariant !== 'wipe') ||
    (s.animation === 'flip' && s.animVariant === 'y') ||
    (s.animation === 'fade' && s.animVariant === 'fade');
  return fixed ? 'Для этого эффекта сторона не влияет на движение' : '';
};
const WALLS = { l: 'Слева', r: 'Справа', t: 'Сверху', b: 'Снизу' };
const isFall = (s) => s.animation === 'drop' && s.animVariant === 'fall';
const softNow = (s, of = LIVE) => of.aim.soft && (s.animation === 'slide' || isFall(s)); // in the middle of the frame: a short move with a fade
const fromEdge = (s, of = LIVE) => (s.animation === 'slide' || isFall(s)) && !of.aim.soft; // it comes from behind the edge; the others start beside their place
// the caption of the little frame: what happens now, and why. Our own words only: it goes in as markup
// the card and the toast at one place, as the pages in OBS will share it (toastStack in look.js); null: each has its own
const stackNow = (s) => {
  const p = LIVE.place, c = LIVE.card.place;
  if (!p?.w || !c?.w) return null;
  const plate = plateAt(p, LIVE.size.map((v) => v * s.size), LIVE.aim.at, PAD * s.size), own = plateAt(c, LIVE.card.size, LIVE.card.aim.at, PAD);
  return toastStack(p, toastSeen(s, plate, s.size, 'c'), c, toastSeen(s, own, 1, LIVE.card.aim.wall, true), LIVE.bounce);
};
const PAD = 40; // --pad in toast.html
// what is drawn in a source: its box in the source's pixels
const plateAt = ({ w, h }, [pw, ph], at, pad) => {
  pw = Math.min(w, pw); ph = Math.min(h, ph);
  const x = w - pw, y = h - ph;
  return [at === 'l' ? Math.min(pad, x) : at === 'r' ? Math.max(0, x - pad) : x / 2, at === 't' ? Math.min(pad, y) : at === 'b' ? Math.max(0, y - pad) : y / 2, pw, ph];
};
const sideNow = (s, card) => {
  const of = card ? LIVE.card : LIVE, p = of.place, side = card ? s.cardSide : s.side, [it, its, whom] = card ? ['карточка', 'карточки', 'карточку'] : ['тост', 'тоста', 'тост'];
  const wall = isFall(s) ? 't' : of.aim.wall, edge = { l: 'левого', r: 'правого', t: 'верхнего', b: 'нижнего' }[wall], say = (name, text) => `<b>${name}</b>${text}`;
  if (sideUnavailable(s) && !card) return say('На месте', 'Эта анимация никуда не едет. Выберите, где тост стоит.');
  if (side !== 'auto' && card && stackNow(s)?.touch) return say(WALLS[wall], 'Карточка налезает на тост. С «Авто» они поделят место.');
  if (side !== 'auto') return p && !p.turned && p[wall] > 2 && ['slide', 'drop'].includes(s.animation)
    ? say(WALLS[wall], `Источник не у ${edge} края, ${whom} обрежет. С «Авто» такого не будет.`) : say(WALLS[wall], 'Всегда, где бы ни стоял источник.');
  const one = card && stackNow(s);
  if (one) return one.fits ? say('Вместе с тостом', 'Место одно: карточка сторонится, когда тост выходит.') : say('По очереди с тостом', 'Вдвоём в источник карточки не поместятся: пока виден тост, она прячется.');
  if (!p) return say(WALLS[wall], !of.heard ? `Добавьте ${whom} в сцену, и здесь появится место.` : !LIVE.script ? `Скрипт OBS не отвечает, без него ${it} всегда справа.` : `В этой сцене ${its} нет.`);
  if (p.turned) return say(softNow(s, of) ? 'Короткий сдвиг' : WALLS[wall], `Источник повёрнут, отражён или их два. Выберите сторону сами.`);
  if (softNow(s, of)) return say('Короткий сдвиг', `До края далеко. Придвиньте источник, и ${it} будет выезжать.`);
  return say(WALLS[wall], of.aim.soft ? 'Это ближайший к источнику край кадра.' : `Источник у ${edge} края. Сдвинете его, сменится и сторона.`);
};
// movements that ignore the side: what is left to choose is where the toast stands
const placeOnly = (s) => !!sideUnavailable(s) || isFall(s);
const PLACES = { auto: 'Авто', c: 'Центр', ...WALLS };
const SIDE_ROWS = [
  { t: 'seg', key: 'side', label: 'Сторона появления', opts: { auto: 'Авто', ...WALLS }, when: (s) => !placeOnly(s) },
  { t: 'seg', key: 'side', label: 'Сторона появления', opts: { auto: 'Авто', t: 'Всегда сверху' }, read: (s) => (s.side === 'auto' ? 'auto' : 't'), when: isFall },
];
// the ways in that have a way on; the rest open from the middle or only fade
const goesOn = (s) => !(s.animation === 'fade' && s.animVariant === 'fade') && !(s.animation === 'reveal' && s.animVariant !== 'wipe');
// what a look of the card leaves without effect, and why
const noFill = (s) => ['minimal', 'brackets'].includes(s.cardStyle) ? 'У этого вида нет фона' : '';
const noRadius = (s) => s.cardStyle === 'brackets' ? 'У уголков нет скругления' : s.cardStyle === 'capsule' && toastQRSide(s) !== s.cardQR ? 'Капсула всегда круглая' : s.corner === 'cut' && s.cardStyle !== 'sticker' && s.cardStyle !== 'capsule' ? 'Углы срезаны, как у тоста' : '';
const ownIdle = (s) => !['toast', 'none'].includes(s.cardIdle);
const SECTIONS = [
  { title: 'Плашка', icon: 'frame', rows: [
    { t: 'frame' },
    ...SIDE_ROWS,
    { t: 'seg', key: 'anchor', label: 'Положение в источнике', opts: PLACES, when: (s) => placeOnly(s) || s.side !== 'auto' || s.anchor !== 'auto' },
    { t: 'range', key: 'size', cap: 'Размер', label: 'Размер плашки целиком', ...limits('size'), step: 0.05 },
    { t: 'corners' },
    { t: 'seg', key: 'fit', label: 'Ширина', opts: { hug: ['hug', 'По содержимому'], fixed: ['fixed', 'Фиксированная'] },
      off: { hug: (s) => s.text === 'ticker' ? 'Бегущая строка всегда на всю ширину' : '' } },
    [num('width', 'Ширина (при «по содержимому» — наибольшая)', 'width', 4, 'px'), num('padding', 'Поля', 'padding', 1, 'px', { word: 'Поля' })],
    [num('rotate', 'Поворот', 'rotate', 0.5, '°', { word: 'Поворот' }), num('skew', 'Наклон', 'skew', 0.5, '°', { word: 'Наклон' })],
    [num('padX', 'Поля слева и справа, 0 — как общие', 'По ширине', 1, 'px', { zero: 'как все' }), num('padY', 'Поля сверху и снизу, 0 — как общие', 'По высоте', 1, 'px', { zero: 'как все' })],
    num('gap', 'Зазор между картинкой и текстом, 0 — по полям', 'Зазор', 1, 'px', { zero: 'авто' }),
    { t: 'seg', key: 'accentBar', label: 'Полоса акцента', cap: 'Полоса акцента на краю', opts: { none: 'Нет', left: 'Слева', top: 'Сверху', right: 'Справа', bottom: 'Снизу' } },
    num('accentBarW', 'Толщина полосы', 'Толщина', 1, 'px', { when: (s) => s.accentBar !== 'none' }),
    pct('toastOpacity', 'Непрозрачность всей плашки, вместе с текстом: 100% — видна полностью', { word: 'Непрозрачность всего' }),
  ] },
  { title: 'Заливка', icon: 'fill', rows: [
    // a cover fill under the usual 94% dark tint shows almost nothing, so switching to one lowers the tint (and back)
    { t: 'cards', key: 'bg', groups: FILLS, pick: (v, s) => {
      const to = DYNAMIC.includes(v), from = dyn(s);
      return { bg: v, ...(to && !from && s.bgOpacity > 0.65 ? { bgOpacity: 0.45 } : {}), ...(!to && from && s.bgOpacity < 0.85 ? { bgOpacity: 1 } : {}) };
    } },
    [{ t: 'color', key: 'bgColor', label: 'Цвет заливки', when: (s) => !dyn(s) && s.bg !== 'none' },
     pct('bgOpacity', 'Непрозрачность заливки', { when: (s) => !dyn(s) && s.bg !== 'none' })],
    [{ t: 'color', key: 'bgColor2', label: 'Второй цвет', when: (s) => ['split', 'gradient', 'radial'].includes(s.bg) },
     num('bgAngle', 'Угол', 'angle', 1, '°', { when: (s) => ['split', 'gradient', 'coverGradient', 'duotone'].includes(s.bg) }),
     num('bgSplit', 'Граница цветов', 'split', 1, '%', { when: (s) => s.bg === 'split' }),
     num('bgSplit', 'Центр по горизонтали', 'dx', 1, '%', { when: (s) => s.bg === 'radial' })],
    { t: 'check', key: 'bgThree', label: 'Третий цвет посередине', when: (s) => ['gradient', 'radial'].includes(s.bg) },
    [{ t: 'color', key: 'bgColor3', label: 'Третий цвет', when: (s) => ['gradient', 'radial'].includes(s.bg) && s.bgThree },
     num('bgMid', 'Где третий цвет', 'Середина', 1, '%', { when: (s) => ['gradient', 'radial'].includes(s.bg) && s.bgThree })],
    [num('bgCenterY', 'Центр по вертикали', 'dy', 1, '%', { when: (s) => s.bg === 'radial' }),
     num('bgRadius', 'Размер радиального', 'Размер', 1, '%', { when: (s) => s.bg === 'radial' })],
    { t: 'seg', key: 'bgShape', label: 'Форма', opts: { circle: 'Круг', ellipse: 'Эллипс' }, when: (s) => s.bg === 'radial' },
    { t: 'note', text: 'Затемнение поверх обложки — чтобы текст читался на любой', when: dyn },
    [{ t: 'color', key: 'bgColor', label: 'Цвет затемнения', when: dyn }, pct('bgOpacity', 'Сила затемнения', { when: dyn })],
    [num('coverBlur', 'Размытие', 'blur', 1, 'px', { word: 'Размытие', when: (s) => ['cover', 'liveBlur', 'flow', 'aura'].includes(s.bg) }),
     num('bgSpeed', 'Скорость движения', 'speed', 0.05, '×', { when: (s) => ['liveBlur', 'flow', 'aura'].includes(s.bg) })],
    { t: 'check', key: 'seeThrough', label: 'Кадр просвечивает сквозь обложку', when: (s) => ['cover', 'liveBlur'].includes(s.bg) },
  ], layers: [
    { name: 'Узор', has: (s) => s.pattern !== 'none', add: { pattern: 'dots' }, remove: { pattern: 'none' }, rows: [
      { t: 'cards', key: 'pattern', groups: [[null, patternCards]] },
      [{ t: 'color', key: 'patternColor', label: 'Цвет узора', when: (s) => s.patternSource === 'custom' }, pct('patternOpacity', 'Видимость узора')],
      [num('patternSize', 'Шаг узора', 'step', 1, 'px'),
       { t: 'select', key: 'patternMotion', label: 'Движение узора', opts: { none: 'Без движения', drift: 'Смещение', rise: 'Вверх', slide: 'Вбок',
         breathe: 'Дыхание', flicker: 'Мерцание', crt: 'Развёртка ЭЛТ', grain: 'Плёночное зерно' } }],
      num('patternSpeed', 'Скорость узора', 'speed', 0.05, '×', { when: (s) => s.patternMotion !== 'none' }),
      { t: 'seg', key: 'patternSource', label: 'Откуда цвет узора', opts: { custom: 'Свой', accent: 'Акцент', cover: 'Обложка' } },
      [num('patternAngle', 'Поворот узора', 'rotate', 1, '°'), { t: 'select', key: 'patternBlend', label: 'Смешивание узора',
        opts: { normal: 'Обычное', multiply: 'Умножение', screen: 'Экран', overlay: 'Перекрытие', 'soft-light': 'Мягкий свет', difference: 'Разница' } }],
      [num('patternX', 'Сдвиг узора вбок', 'dx', 1, 'px', { word: 'X' }), num('patternY', 'Сдвиг узора вниз', 'dy', 1, 'px', { word: 'Y' })],
    ] },
  ] },
  { title: 'Обводка', icon: 'outline', layers: [
    { name: 'Обводка', has: (s) => s.borderWidth > 0, add: { borderWidth: 2 }, remove: { borderWidth: 0 }, rows: [
      { t: 'seg', key: 'borderSource', label: 'Цвет обводки', opts: { custom: 'Свой', accent: 'Акцент', cover: 'Обложка', palette: 'Палитра' } },
      [{ t: 'color', key: 'borderColor', label: 'Цвет обводки', when: (s) => s.borderSource === 'custom' }, num('borderWidth', 'Толщина обводки', 'stroke', 0.5, 'px')],
      [{ t: 'seg', key: 'borderAlign', label: 'Положение', iconOnly: true, opts: { inside: ['inside', 'Внутри'], center: ['center', 'По центру края'], outside: ['outside', 'Снаружи'] } },
       { t: 'seg', key: 'borderStyle', label: 'Линия', iconOnly: true, opts: { solid: ['solid', 'Сплошная'], dashed: ['dashed', 'Пунктир'], dotted: ['dotted', 'Точки'] } }],
      { t: 'select', key: 'borderMotion', label: 'Движение обводки', when: (s) => s.borderStyle !== 'solid' || s.borderSource === 'palette',
        opts: { none: 'Без движения', march: 'Бегущий пунктир', spin: 'Вращение палитры' } },
    ] },
  ] },
  { title: 'Эффекты', icon: 'sparkle', layers: [
    { name: 'Тень', has: (s) => s.shadow, add: { shadow: true }, remove: { shadow: false }, rows: [
      { t: 'chips', label: 'Вид тени', opts: [
        ['Мягкая', { shadowX: 0, shadowY: 10, shadowBlur: 16, shadowOpacity: 0.45 }],
        ['Парящая', { shadowX: 0, shadowY: 24, shadowBlur: 40, shadowOpacity: 0.35 }],
        ['Плотная', { shadowX: 0, shadowY: 4, shadowBlur: 6, shadowOpacity: 0.6 }],
        ['Жёсткая', { shadowX: 6, shadowY: 6, shadowBlur: 0, shadowOpacity: 1 }],
      ] },
      { t: 'seg', key: 'shadowTint', label: 'Откуда цвет тени', opts: { custom: 'Свой цвет', cover: 'Цвет обложки' } },
      [{ t: 'color', key: 'shadowColor', label: 'Цвет тени', when: (s) => s.shadowTint === 'custom' }, pct('shadowOpacity', 'Плотность тени')],
      [num('shadowX', 'Сдвиг тени вбок', 'dx', 1, 'px', { word: 'X' }), num('shadowY', 'Сдвиг тени вниз', 'dy', 1, 'px', { word: 'Y' })],
      [num('shadowBlur', 'Размытие тени', 'blur', 1, 'px', { word: 'Размытие' }), num('shadowSpread', 'Размах тени: тень шире плашки', 'spread', 1, 'px', { word: 'Размах' })],
    ] },
    { name: 'Внутренняя тень', has: (s) => s.shadowInner > 0, add: { shadowInner: 16 }, remove: { shadowInner: 0 }, rows: [
      // from 1 here, from 0 in the table: «Стекло» has 0.35, finer than a hand needs
      [num('shadowInner', 'Размытие внутренней тени', 'blur', 1, 'px', { word: 'Размытие', min: 1 }), pct('shadowInnerOpacity', 'Плотность внутренней тени')],
    ] },
    { name: 'Свечение', has: (s) => s.glow, add: { glow: true }, remove: { glow: false }, rows: [
      { t: 'seg', key: 'glowSource', label: 'Цвет свечения', opts: { accent: 'Акцент', cover: 'Обложка', palette: 'Палитра', custom: 'Свой' } },
      { t: 'color', key: 'glowColor', label: 'Цвет свечения', when: (s) => s.glowSource === 'custom' },
      [num('glowSize', 'Размытие свечения', 'blur', 1, 'px', { word: 'Размытие' }), num('glowSpread', 'Размах свечения', 'spread', 1, 'px', { word: 'Размах' })],
      [pct('glowStrength', 'Сила свечения'), { t: 'select', key: 'glowMotion', label: 'Движение свечения', opts: { none: 'Ровное', breathe: 'Дыхание' } }],
    ] },
    { name: 'Второй слой', note: 'копия формы под плашкой', has: (s) => s.underOn, add: { underOn: true }, remove: { underOn: false }, rows: [
      [{ t: 'color', key: 'underColor', label: 'Цвет слоя' }, num('underRotate', 'Поворот слоя', 'rotate', 0.5, '°')],
      [num('underX', 'Сдвиг вбок', 'dx', 1, 'px', { word: 'X' }), num('underY', 'Сдвиг вниз', 'dy', 1, 'px', { word: 'Y' })],
      [pct('underOpacity', 'Непрозрачность слоя: 100% — видно полностью'), num('underBlur', 'Размытие слоя', 'blur', 1, 'px', { word: 'Размытие' })],
      num('underScale', 'Размер слоя', 'size', 0.01, '%', { scale: 100 }),
    ] },
  ] },
  { title: 'Картинка', icon: 'image', rows: [
    { t: 'cards', key: 'media', cols: 4, groups: [[null, {
      cover: { label: 'Обложка', icon: 'cover' }, icon: { label: 'Иконка', icon: 'note' }, live: { label: 'Индикатор', icon: 'bars' }, none: { label: 'Ничего', icon: 'none' },
    }]] },
    { t: 'cards', key: 'coverStyle', cols: 4, when: cover, groups: [[null, {
      plain: { label: 'Обычная', icon: 'cover' }, pixel: { label: 'Пиксели', icon: 'pixel' }, disc: { label: 'Пластинка', icon: 'disc' }, album: { label: 'Альбом', icon: 'album' },
    }]] },
    { t: 'cards', key: 'discType', cols: 4, when: (s) => cover(s) && ['disc', 'album'].includes(s.coverStyle), groups: [[null, {
      label: { label: 'Этикетка', disc: DISC(`radial-gradient(circle closest-side, transparent 0 36%, #111 37%), ${PRINT}`) },
      picture: { label: 'Весь диск', disc: DISC(PRINT) },
      rim: { label: 'По краю', disc: DISC(`radial-gradient(circle closest-side, #161618 0 32%, transparent 33%), ${PRINT}`) },
      solid: { label: 'Цельный', disc: DISC(P1) },
    }]] },
    { t: 'seg', key: 'discPrint', label: 'Чем печатать', when: (s) => cover(s) && ['disc', 'album'].includes(s.coverStyle),
      opts: { cover: 'Обложка', color: 'Её цвет', accent: 'Акцент' } },
    { t: 'cards', key: 'live', when: live, groups: [[null, {
      eq: { label: 'Эквалайзер', html: `<span class="lv eq">${TOAST_LIVE.eq}</span>` },
      wave: { label: 'Волна', html: `<span class="lv wave">${TOAST_LIVE.wave}</span>` },
      dot: { label: 'Точка', html: `<span class="lv dot">${TOAST_LIVE.dot}</span>` },
      disc: { label: 'Пластинка', html: `<span class="lv disc">${TOAST_LIVE.disc}</span>` },
      ring: { label: 'Круги', html: `<span class="lv ring">${TOAST_LIVE.ring}</span>` },
      custom: { label: 'Свой файл', icon: 'upload' },
    }]] },
    { t: 'cards', key: 'liveMotion', cols: 3, when: (s) => live(s) && s.live === 'custom', groups: [[null, {
      none: { label: 'Без движения', html: `<span class="lvw"><span class="lvm">${svg('note')}</span></span>` },
      pulse: { label: 'Пульс', html: `<span class="lvw"><svg viewBox="0 0 48 26" aria-hidden="true"><circle cx="24" cy="13" r="12" stroke-dasharray="2 2"/><path d="M6 8q-3 5 0 10M42 8q3 5 0 10"/></svg><span class="lvm pulse">${svg('note')}</span></span>` },
      spin: { label: 'Вращение', html: `<span class="lvw"><svg viewBox="0 0 48 26" aria-hidden="true"><path d="M35 13a11 11 0 1 1-4-8.5M31 0v5h-5"/></svg><span class="lvm spin">${svg('note')}</span></span>` },
    }]] },
    [num('mediaSize', 'Размер', 'size', 2, 'px', { when: (s) => s.media !== 'none' }),
     num('pixelSize', 'Пикселей в ряд', 'pixel', 1, '', { when: (s) => cover(s) && s.coverStyle === 'pixel' }),
     num('discSpeed', 'Скорость вращения', 'speed', 0.05, '×', { zero: 'стоп', when: (s) => cover(s) && ['disc', 'album'].includes(s.coverStyle) })],
    { t: 'seg', key: 'mediaPos', label: 'Где картинка', cap: 'Где картинка', opts: { left: 'Слева', right: 'Справа', top: 'Сверху' }, when: (s) => s.media !== 'none' },
    { t: 'seg', key: 'mediaAlign', label: 'Выравнивание картинки', cap: 'Выравнивание', opts: { start: 'К началу', center: 'По центру', end: 'К концу' }, when: (s) => s.media !== 'none' },
    [num('mediaZoom', 'Масштаб обложки внутри рамки', 'Масштаб', 0.05, '×', { when: cover }), num('mediaBright', 'Яркость обложки', 'Яркость', 0.05, '%', { scale: 100, when: cover })],
    [num('mediaX', 'Сдвиг обложки вбок', 'dx', 1, '%', { when: cover, word: 'X' }), num('mediaY', 'Сдвиг обложки вниз', 'dy', 1, '%', { when: cover, word: 'Y' })],
    [num('mediaSat', 'Насыщенность обложки', 'Насыщ.', 0.05, '%', { scale: 100, when: cover }), num('mediaGray', 'Чёрно-белая обложка', 'Ч/Б', 0.05, '%', { scale: 100, when: cover })],
    [num('mediaShadow', 'Тень картинки, 0 — нет', 'Тень', 1, 'px', { zero: 'нет', when: (s) => s.media !== 'none' }), num('mediaGlow', 'Свечение картинки, 0 — нет', 'Свет', 1, 'px', { zero: 'нет', when: (s) => s.media !== 'none' })],
    num('mediaRadius', 'Скругление обложки', 'radius', 1, '%', { when: (s) => cover(s) && s.coverStyle !== 'disc' && !s.cornersSoft }),
    { t: 'icons', when: (s) => s.media === 'icon' },
    { t: 'upload', key: 'liveData', hint: 'GIF, PNG или SVG до 300 КБ', when: (s) => live(s) && s.live === 'custom' },
    [num('liveSpeed', 'Скорость индикатора', 'speed', 0.05, '×', { when: (s) => live(s) && (s.live !== 'custom' || s.liveMotion !== 'none') })],
  ], layers: [
    { name: 'Обводка картинки', has: (s) => s.mediaStroke > 0, add: { mediaStroke: 2 }, remove: { mediaStroke: 0 },
      rows: [[{ t: 'color', key: 'mediaStrokeColor', label: 'Цвет обводки картинки' }, num('mediaStroke', 'Толщина обводки картинки', 'stroke', 0.5, 'px')]] },
  ] },
  { title: 'Текст', icon: 'text', rows: [
    { t: 'tiles', key: 'text', opts: {
      'title-artist': ['Название сверху, исполнитель снизу', '<i></i><i class="a"></i>'],
      'artist-title': ['Исполнитель сверху, название снизу', '<i class="a"></i><i></i>'],
      'title': ['Только название', '<i></i>'],
      'artist': ['Только исполнитель', '<i class="a"></i>'],
      'line': ['В одну строку', '<span class="r"><i></i><i class="a"></i></span>'],
      'ticker': ['Бегущая строка', '<i class="run"></i>'],
    } },
    { t: 'seg', key: 'textAlign', label: 'Выравнивание текста', cap: 'Выравнивание текста', opts: { start: 'Слева', center: 'По центру', end: 'Справа' } },
    [num('lineHeight', 'Межстрочный интервал', 'Интервал', 0.05, '×'), num('maxLines', 'Сколько строк разрешено', 'Строк', 1, '', { when: (s) => s.textFit === 'wrap' })],
    { t: 'seg', key: 'textFit', label: 'Длинный текст', cap: 'Если не влезает', opts: { marquee: 'Бежит', ellipsis: 'Обрезать …', wrap: 'Переносить' }, when: (s) => s.text !== 'ticker' },
    { t: 'seg', key: 'longText', label: 'Строка длиннее показа: держать тост, пока не добежит (не дольше двух «Висит»), ускорить строку или не досматривать', cap: 'Если не успевает', opts: { wait: 'Держать', fast: 'Ускорять', cut: 'Как есть' }, when: (s) => s.text !== 'ticker' && s.textFit === 'marquee' && s.showMode !== 'always' && s.showSec > 0 },
    { t: 'seg', key: 'textContrast', label: 'Читаемость', cap: 'Если цвет текста сливается с фоном', opts: { auto: 'Авто', off: 'Мой цвет' } },
    { t: 'note', kind: 'tip', text: '**Авто** меняет цвет на чёрный или белый, только когда текст не читается на заливке (учитывает обводку и подложку). Без плашки добавляет мягкую тень. Так же работает карточка QR. Инверсию включают отдельно у названия и исполнителя, в слое «Инверсия».', when: (s) => s.textContrast !== 'off' },
    { t: 'seg', key: 'sepSource', label: 'Цвет разделителя', cap: 'Цвет разделителя «—»', opts: { accent: 'Акцент', sub: 'Исполнитель', text: 'Название' }, when: oneLine },
    { t: 'select', key: 'lineOrder', label: 'Порядок в строке', opts: { artist: 'Сначала исполнитель', title: 'Сначала название' }, when: oneLine },
    { t: 'sep', key: 'separator', label: 'Разделитель', picks: ['—', '·', '/', '|', '•', '✦', '★', '♪', '×'], when: oneLine },
    { t: 'check', key: 'cleanTitle', label: 'Чистить названия: без «Remastered», feat. — к исполнителю' },
  ] },
  textSection('t', 'Название', 'title', 'titleSize', 'textColor', (s) => s.text !== 'artist'),
  textSection('a', 'Исполнитель', 'person', 'artistSize', 'subColor', (s) => s.text !== 'title'),
  { title: 'Надпись сверху', icon: 'tag', layers: [
    { name: 'Надпись', has: (s) => s.header !== 'none', add: { header: 'now' }, remove: { header: 'none' }, rows: [
      { t: 'select', key: 'header', label: 'Надпись', opts: { now: 'Сейчас играет', air: 'В эфире', custom: 'Свой текст' } },
      { t: 'text', key: 'headerText', label: 'Свой текст надписи', when: (s) => s.header === 'custom' },
      [{ t: 'check', key: 'headerBox', label: 'На плашке акцента' }, { t: 'check', key: 'headerDot', label: 'Точка эфира' }],
      [num('headerSize', 'Размер надписи', 'fontsize', 1, 'px'), num('headerGap', 'Отступ до текста', 'Отступ', 1, 'px')],
      { t: 'seg', key: 'headerPos', label: 'Где надпись', opts: { above: 'Над текстом', below: 'Под текстом' } },
      { t: 'check', key: 'hSame', label: 'Шрифт как у названия' },
      { t: 'font', key: 'hFont', when: (s) => !s.hSame },
      [{ t: 'weight', key: 'hWeight', font: 'hFont' }, num('hSpacing', 'Разрядка надписи', 'spacing', 1)],
      { t: 'flags', opts: { hItalic: ['italic', 'Курсив'], hUpper: ['caps', 'Прописные'] } },
      { t: 'seg', key: 'headerSource', label: 'Цвет надписи', opts: { accent: 'Акцент', text: 'Название', sub: 'Исполнитель', custom: 'Свой' } },
      { t: 'color', key: 'headerColor', label: 'Цвет надписи', when: (s) => s.headerSource === 'custom' },
    ] },
  ] },
  { title: 'Акцент', icon: 'accent', rows: [
    { t: 'color', key: 'accent', label: 'Акцентный цвет' },
    { t: 'note', text: 'Иконка, индикатор, надпись, прогресс и свечение' },
  ] },
  { title: 'Прогресс и время', icon: 'clock', rows: [
    { t: 'cards', key: 'progress', cols: 4, groups: [[null, PROGRESS_WHERE]] },
    { t: 'cards', key: 'progressStyle', cols: 3, groups: [[null, PROGRESS_FAMILIES]], val: (s) => (LINE_STYLES.includes(s.progressStyle) ? 'line' : s.progressStyle),
      pick: (v, s) => ({ progressStyle: v === 'line' && LINE_STYLES.includes(s.progressStyle) ? s.progressStyle : v }),
      off: (s) => bar(s) ? '' : s.progress === 'none' ? 'Прогресс выключен' : 'Стили есть только у полосы: «Под текстом», «Снизу» или «Сверху»' },
    { t: 'seg', key: 'progressStyle', label: 'Вид линии', iconOnly: true, when: (s) => LINE_STYLES.includes(s.progressStyle),
      opts: { line: ['solid', 'Сплошная'], segments: ['dashed', 'Блоки'], dots: ['dotted', 'Точки'] },
      off: (s) => bar(s) ? '' : s.progress === 'none' ? 'Прогресс выключен' : 'Стили есть только у полосы: «Под текстом», «Снизу» или «Сверху»' },
    { t: 'note', text: 'Пики рисуются по названию трека, звук Windows не отдаёт. «Снизу» и «Сверху» растут от края плашки.', when: (s) => bar(s) && s.progressStyle === 'bars' },
    { t: 'note', text: 'На краю плашки («Снизу», «Сверху») волна становится уровнем: под ней заливка.', when: (s) => ['edge', 'top'].includes(s.progress) && s.progressStyle === 'wave' },
    [num('progressSize', 'Толщина', 'stroke', 0.5, 'px', { when: drawn }),
     { t: 'seg', key: 'progressCaps', label: 'Концы', opts: { round: 'Круглые', square: 'Прямые' },
       when: (s) => trace(s) || (bar(s) && ['line', 'wave'].includes(s.progressStyle)) }],
    { t: 'seg', key: 'progressFill', label: 'Цвет прогресса', opts: { accent: 'Акцент', cover: 'Обложка', palette: 'Палитра', custom: 'Свой' }, when: (s) => s.progress !== 'none' },
    [num('progressGap', 'Отступ полосы от текста', 'Отступ', 1, 'px', { when: (s) => s.progress === 'inline' }), pct('progressOpacity', 'Непрозрачность прогресса: 100% — видно полностью', { when: (s) => s.progress !== 'none' })],
    [{ t: 'color', key: 'progressColor', label: 'Цвет прогресса', when: (s) => s.progress !== 'none' && s.progressFill === 'custom' },
     pct('progressTrack', 'Видимость дорожки', { when: drawn })],
    { t: 'seg', key: 'progressHead', label: 'Бегунок', opts: { none: 'Без бегунка', dot: 'Точка', tick: 'Черта' }, when: bar },
    { t: 'seg', key: 'progressHead', label: 'Бегунок', opts: { none: 'Без бегунка', dot: 'Точка' }, when: trace },
    [num('progressGlow', 'Свечение прогресса', 'sparkle', 1, 'px', { when: drawn }),
     { t: 'select', key: 'progressMotion', label: 'Движение прогресса', opts: { none: 'Без движения', shimmer: 'Блик', breathe: 'Дыхание' }, when: bar,
       off: { shimmer: (s) => s.progressStyle === 'wave' ? 'У волны своё движение' : '' } },
     { t: 'select', key: 'progressMotion', label: 'Движение прогресса', opts: { none: 'Без движения', breathe: 'Дыхание' }, when: trace }],
    [{ t: 'select', key: 'time', label: 'Время', opts: { none: 'Без времени', elapsed: '0:15', both: '0:15 / 3:34', left: '−3:19' } },
     { t: 'seg', key: 'timePlace', label: 'Где время', opts: { end: 'Справа', split: 'По краям' }, when: (s) => ['both', 'left'].includes(s.time) }],
  ] },
  { title: 'Появление', icon: 'motion', rows: [
    { t: 'cards', key: 'animation', cols: 4, hover: false, groups: [[null, ANIM_CARDS]],
      pick: (v) => ({ animation: v, animVariant: Object.keys(TOAST_ANIMS[v].variants)[0], ...curveFor(v, Object.keys(TOAST_ANIMS[v].variants)[0]) }) },
    { t: 'variant' },
    { t: 'seg', key: 'exitTo', label: 'Куда уходит', opts: { back: 'Обратно', on: 'Дальше по ходу' }, when: goesOn,
      // dissolving wants a soft curve, flying off a sharp one; a curve chosen by hand stays
      brings: (v, s) => (['emph-accel', 'in-out-sine'].includes(s.exitCurve) ? { exitCurve: v === 'on' ? 'in-out-sine' : 'emph-accel' } : {}) },
    [num('animDistance', 'Расстояние подъёма', 'dy', 2, 'px', { when: (s) => s.animation === 'rise' }),
     num('animScale', 'Начальный масштаб', 'size', 0.01, '%', { scale: 100, when: (s) => s.animation === 'fade' && ['scale', 'focus'].includes(s.animVariant) }),
     num('animBlur', 'Начальное размытие', 'blur', 1, 'px', { when: (s) => (s.animation === 'fade' && ['focus', 'zoom'].includes(s.animVariant)) || (s.animation === 'rise' && s.animVariant === 'blur') })],
    { t: 'check', key: 'stagger', label: 'Поочерёдно: содержимое появляется следом за плашкой' },
    [num('enterMs', 'Длительность появления', 'Вход', 10, 'мс'), num('exitMs', 'Длительность исчезновения', 'Выход', 10, 'мс')],
    { t: 'curve', key: 'enterCurve', bez: 'enterBezier', ms: 'enterMs', label: 'Кривая появления' },
    { t: 'curve', key: 'exitCurve', bez: 'exitBezier', ms: 'exitMs', label: 'Кривая исчезновения' },
    { t: 'check', key: 'calm', label: 'Статично: без движения после появления' },
    { t: 'seg', key: 'fps', label: 'Плавность движения', opts: { 30: 'Обычная, 30 к/с', 60: 'Высокая, 60 к/с' } },
    { t: 'note', text: 'Появление и уход всегда плавные. 60 кадров заметны, только если в OBS тоже стоит 60, и сильнее нагружают компьютер.', when: (s) => s.fps === '60' },
    { t: 'check', key: 'waveOnPause', label: 'Волна движется и на паузе', when: (s) => s.progressStyle === 'wave' && s.progress !== 'none' && !s.calm },
    { t: 'note', text: 'На паузе волна движется ещё 2 секунды, затем тост скрывается.', when: (s) => s.waveOnPause && s.hideOnPause && s.progressStyle === 'wave' && s.progress !== 'none' && !s.calm },
    { t: 'note', kind: 'tip', text: 'Заливка, узор, индикатор, «Покачивание» и свечение стоят на месте. Бегущая строка всё равно движется, иначе длинное название обрежется.', when: (s) => s.calm },
  ] },
  { title: 'Покачивание', icon: 'idle', rows: [
    { t: 'note', text: 'Лёгкое движение плашки, пока она на экране, не связано с ожиданием трека. Наведите на вариант, чтобы увидеть его.' },
    { t: 'cards', key: 'idle', cols: 4, hover: true, groups: [[null, IDLE]] },
    [num('idleAmp', 'Сила движения', 'idle', 0.1, '×', { when: (s) => s.idle !== 'none', off: (s) => s.idle === 'flip' ? 'У переворота нет силы: плашка всегда переворачивается целиком' : '' }),
     num('idleSpeed', 'Скорость', 'speed', 0.1, '×', { when: (s) => s.idle !== 'none' })],
    { t: 'seg', key: 'idleDir', label: 'Направление', opts: { v: 'Вертикально', h: 'Горизонтально', o: 'По кругу' }, when: (s) => s.idle === 'float' },
    { t: 'seg', key: 'idlePivot', label: 'Точка подвеса', opts: { center: 'Центр', top: 'Верх', bottom: 'Низ' }, when: (s) => s.idle === 'sway' },
    { t: 'seg', key: 'idleAxis', label: 'Ось', opts: { y: 'Как дверь', x: 'Как страница' }, when: (s) => s.idle === 'flip' },
    num('idleFps', 'Кадров в секунду: меньше — рванее', 'Кадры', 1, 'к/с', { when: (s) => s.idle === 'paper' }),
    num('idleEvery', 'Пауза между повторами', 'Пауза', 1, 'с', { when: (s) => ['flip', 'glint'].includes(s.idle) }),
    { t: 'note', text: 'Блик: широкий проходит по плашке, а по картинке — узкий, чуть позже.', when: (s) => s.idle === 'glint' },
    { t: 'note', kind: 'warn', text: 'Включено **«Статично»** в разделе «Появление»: пока оно стоит, плашка не двигается.', when: (s) => s.idle !== 'none' && s.calm },
  ] },
  { title: 'Когда показывать', icon: 'eye', rows: [
    { t: 'cards', key: 'showMode', cols: 5, hover: false, groups: [[null, SHOW_MODES]] },
    ...Object.entries(MODE_HELP).map(([m, text]) => ({ t: 'note', text, when: (s) => s.showMode === m })),
    [num('showSec', 'Сколько держать целиком, 0 — пока не сменится. В превью тост остаётся на экране', 'Висит', 1, 'с', { zero: 'всегда', when: (s) => s.showMode !== 'always' }),
     pct('dimOpacity', 'Яркость притушенного: 100% — как обычная плашка', { when: (s) => s.showMode === 'dim' })],
    { t: 'check', key: 'hideOnPause', label: 'Прятать на паузе' },
    { t: 'note', kind: 'head', text: 'Ещё показывать' },
    [num('minPlaySec', 'Новый трек: показывать, когда отыграет столько (пролистывание не мигает)', 'Ждать после смены', 0.5, 'с', { when: (s) => s.showMode !== 'hotkey' })],
    [num('resumeSec', 'После паузы: показывать, если она была дольше', 'Если пауза дольше', 5, 'с', { when: (s) => s.showMode !== 'hotkey' })],
    [num('remindMin', 'Показывать тост ещё раз, пока играет тот же трек, 0 — нет', 'Напоминать каждые', 1, 'мин', { zero: 'нет', when: (s) => s.showMode !== 'always' })],
    [{ t: 'check', key: 'remindMid', label: 'На середине трека от 2 минут', when: (s) => s.showMode !== 'always' }],
    { t: 'check', key: 'onLive', when: (s) => s.showMode !== 'hotkey', label: 'Когда начинается эфир или запись' },
    { t: 'check', key: 'onScene', when: (s) => s.showMode !== 'hotkey', label: 'Когда сцена с тостом выходит в эфир' },
    { t: 'note', kind: 'head', text: 'Не показывать' },
    { t: 'check', key: 'hideAds', label: 'Рекламу Spotify' },
    { t: 'check', key: 'onlyLive', label: 'Вне эфира и записи' },
    { t: 'note', kind: 'tip', text: 'Вне эфира и записи прячутся и тост, и карточка.', when: (s) => s.onlyLive },
    { t: 'text', key: 'quietScenes', label: 'Тихие сцены: Начало, Перерыв', cap: 'Сцены без тоста и карточки, через запятую. Имя целиком; «Игра*» — все, что так начинаются' },
    { t: 'note', kind: 'tip', text: 'Горячие клавиши задаются в OBS: **Настройки → Горячие клавиши**, поиск «TunaToast». Нужен скрипт tunatoast.lua. Горячая клавиша и закрепление показывают тост даже на тихих сценах, а «Спрятать» сильнее закрепления: тост не вернётся до следующего трека или явного показа. Лайк работает только со **Spicetify**.' },
  ] },
  { title: 'QR-карточка', icon: 'qr', rows: [
    { t: 'cards', key: 'cardSource', cols: 4, cap: 'Куда ведёт QR', groups: [[null, {
      custom: { label: 'Своя', icon: 'link' }, track: { label: 'Трек', icon: 'note' }, album: { label: 'Альбом', icon: 'album' }, artist: { label: 'Исполнитель', icon: 'person' },
    }]] },
    { t: 'note', kind: 'warn', text: 'Ссылку на трек, альбом или исполнителя отдаёт только Spotify со **Spicetify** и расширением tunatoast-spicetify.js. Без него ссылки нет, и карточка не покажется. В превью — пример.', when: (s) => s.cardSource !== 'custom' },
    { t: 'text', key: 'cardLink', label: 'Ссылка для QR: https://t.me/…', when: (s) => s.cardSource === 'custom' },
    { t: 'note', kind: 'warn', text: 'Впишите ссылку: без неё **карточки в эфире не будет**. В превью — пример.', when: (s) => s.cardSource === 'custom' && toastQRInfo(s.cardLink).empty },
    { t: 'note', kind: 'warn', text: 'Ссылка без **https://**: часть телефонов покажет её простым текстом.', when: (s) => s.cardSource === 'custom' && !toastQRInfo(s.cardLink).empty && !/^[a-z][a-z0-9+.-]*:\S+$/i.test(toastQRText(s.cardLink)) },
    { t: 'note', kind: 'warn', text: (s) => { const i = toastQRInfo(s.cardLink); return `Ссылка не поместится в QR: **${i.bytes} байт**, предел **${i.max}**. Кириллица занимает два байта на букву. Карточка выйдет без QR: сократите ссылку.`; }, when: (s) => s.cardSource === 'custom' && toastQRInfo(s.cardLink).tooLong },
    { t: 'note', kind: 'warn', text: (s) => `Сейчас Spotify не отдал ссылку на ${{ track: 'трек', album: 'альбом', artist: 'исполнителя' }[s.cardSource]}: в эфире карточка **спрячется**, пока ссылки нет. В превью показан пример.`, when: (s) => s.cardSource !== 'custom' && LIVE.known && !(LIVE.links && LIVE.links[s.cardSource]) },
    { t: 'text', key: 'cardTitle', label: 'Заголовок', eye: 'cardTitleOn' },
    { t: 'text', key: 'cardText', label: 'Подпись', eye: 'cardTextOn' },
    num('cardTextScale', 'Размер текста карточки относительно тоста', 'Текст', 0.05, '×'),
    { t: 'frame', card: true },
    { t: 'seg', key: 'cardSide', label: 'Расположение и выезд', opts: { auto: 'Авто', ...WALLS } },
    { t: 'cards', key: 'cardStyle', cols: 3, cap: 'Вид карточки',
      brings: (v, s) => (v === 'sticker' && !s.cardRotate ? { cardRotate: -3 } : v !== 'sticker' && s.cardStyle === 'sticker' && s.cardRotate === -3 ? { cardRotate: 0 } : {}), groups: [[null, {
      toast: { label: 'Как плашка', html: QRD('toast') }, ticket: { label: 'Билет', html: QRD('ticket') }, sticker: { label: 'Наклейка', html: QRD('sticker') },
      minimal: { label: 'Без фона', html: QRD('minimal') }, brackets: { label: 'Уголки', html: QRD('brackets') }, capsule: { label: 'Капсула', html: QRD('capsule') },
    }]] },
    { t: 'select', key: 'cardIdle', label: 'Покачивание карточки', opts: { toast: 'Как у тоста', none: 'Нет', ...Object.fromEntries(Object.entries(IDLE).filter(([k]) => k !== 'none').map(([k, v]) => [k, v.label])) } },
    [num('idleAmp', 'Сила движения, общая с тостом', 'idle', 0.1, '×', { when: ownIdle }), num('idleSpeed', 'Скорость движения, общая с тостом', 'speed', 0.1, '×', { when: ownIdle })],
    { t: 'seg', key: 'cardTextSource', label: 'Цвет текста карточки', opts: { toast: 'Как у тоста', custom: 'Свой' } },
    [{ t: 'color', key: 'cardTitleColor', label: 'Цвет заголовка', when: (s) => s.cardTextSource === 'custom' }, { t: 'color', key: 'cardSubColor', label: 'Цвет подписи', when: (s) => s.cardTextSource === 'custom' }],
    { t: 'seg', key: 'cardFontSource', label: 'Шрифт текста карточки', opts: { toast: 'Как у тоста', custom: 'Свой' } },
    { t: 'font', key: 'cardTFont', cap: 'Шрифт заголовка', when: (s) => s.cardFontSource === 'custom' },
    { t: 'font', key: 'cardAFont', cap: 'Шрифт подписи', when: (s) => s.cardFontSource === 'custom' },
    { t: 'check', key: 'cardInherit', label: 'Брать у тоста узор, второй слой и наклон' },
    { t: 'note', text: '**Билет** и **капсула** всегда в строку, **наклейка**, **без фона** и **уголки** столбиком. Фон «без фона» и «уголков» — сам кадр: ставьте их туда, где цвет спокойный.', when: (s) => s.cardStyle !== 'toast' },
    [num('cardPadding', 'Поля карточки, 0 — как у плашки (авто)', 'Поля', 1, 'px', { zero: 'авто' }), num('cardRadius', 'Скругление карточки, 0 — как у плашки', 'Скругл.', 1, 'px', { zero: 'авто', off: noRadius })],
    [num('cardRotate', 'Поворот карточки', 'rotate', 0.5, '°'), { t: 'seg', key: 'cardFill', label: 'Фон карточки', opts: { toast: 'Плашки', custom: 'Свой' }, off: noFill }],
    { t: 'color', key: 'cardFillColor', label: 'Цвет фона карточки', when: (s) => s.cardFill === 'custom' && !noFill(s) },
    [{ t: 'cards', key: 'cardLayout', cols: 2, cap: 'Код и текст', when: (s) => s.cardStyle === 'toast', groups: [[null, { stack: { label: 'Столбиком', html: QRM(true, true, true) }, side: { label: 'В строку', html: QRM(false, true, true) } }]] },
     { t: 'cards', key: 'cardQRStyle', cols: 2, cap: 'Узор QR', groups: [[null, { square: { label: 'Квадраты', html: QRS(false) }, dots: { label: 'Точки', html: QRS(true) } }]] }],
    num('cardQR', 'Размер QR', 'Размер QR', 4, 'px'),
    { t: 'note', text: 'В капсуле с текстом QR выходит меньше выбранного размера.', when: (s) => toastQRSide(s) !== s.cardQR },
    { t: 'note', kind: 'warn', text: 'Телефону будет трудно прочитать QR: **увеличьте размер** или сократите ссылку.', when: qrSmall },
    [{ t: 'color', key: 'cardInk', label: 'Цвет QR', need: (s) => QR_CONTRAST(s) < 4 }, { t: 'color', key: 'cardPaper', label: 'Фон QR', need: (s) => QR_CONTRAST(s) < 4 }],
    { t: 'note', kind: 'warn', text: 'Мало контраста: телефон может не прочесть код. Нужен **тёмный QR на светлом фоне**.', when: (s) => QR_CONTRAST(s) < 4 },
    { t: 'check', key: 'cardWithToast', label: 'Только вместе с тостом' },
    [num('cardShowSec', 'Сколько висит, 0 — пока не спрячете клавишей или пультом', 'Висит', 1, 'с', { zero: 'всегда' }),
     num('cardEvery', 'Через сколько минут показывать снова, 0 — не повторять', 'Повторять каждые', 1, 'мин', { zero: 'нет', when: (s) => !s.cardWithToast })],
    { t: 'note', text: 'После первого показа карточка останется на экране. Для повторов укажите длительность в секундах.', when: (s) => !s.cardWithToast && s.cardEvery > 0 && !s.cardShowSec },
    { t: 'note', text: 'Карточка приходит и уходит вместе с тостом. «Висит» здесь только для показа клавишей и пультом.', when: (s) => s.cardWithToast },
    { t: 'note', text: 'Горячая клавиша в OBS: «TunaToast: QR-карточка, показать или спрятать». С тостом общие анимация и её скорость, тихие сцены и «Вне эфира и записи»: они на вкладке «Тост».' },
  ] },
];

