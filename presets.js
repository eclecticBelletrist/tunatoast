// Starting points for the editor. Every template is a full settings object, so `base` is also the
// list of everything the toast can be configured with.
const base = {
  side: 'auto', anchor: 'auto', exitTo: 'back', size: 1, cardSide: 'auto', animation: 'slide', enterMs: 550, exitMs: 400, showSec: 6, hideOnPause: true, calm: false, waveOnPause: false, cleanTitle: true, hideAds: true,
  showMode: 'change', dimOpacity: 0.35, minPlaySec: 0, resumeSec: 0, remindMin: 0, remindMid: false,
  onLive: true, onScene: true, onlyLive: false, quietScenes: '',
  cardSource: 'custom', cardLink: '', cardTitle: 'Заходи на стрим', cardText: '', cardLayout: 'stack',
  cardQR: 168, cardQRStyle: 'square', cardInk: '#111111', cardPaper: '#ffffff', cardShowSec: 0, cardEvery: 0,
  media: 'cover', coverStyle: 'plain', pixelSize: 16, discSpeed: 1, mediaSize: 72, mediaRadius: 24,
  icon: 'lucide:music', iconData: '', live: 'eq', liveSpeed: 1, liveData: '', liveMotion: 'none',
  text: 'title-artist', lineOrder: 'artist', separator: '—',
  tFont: 'Segoe UI', titleSize: 19, tWeight: 700, tItalic: false, tUpper: false, tSpacing: 0,
  tStroke: 0, tStrokeColor: '#000000', tShadow: 'none', tShadowColor: '#000000', tBox: 'none', tBoxColor: '#000000', tInvert: false,
  aFont: 'Segoe UI', artistSize: 14, aWeight: 400, aItalic: false, aUpper: false, aSpacing: 0,
  aStroke: 0, aStrokeColor: '#000000', aShadow: 'none', aShadowColor: '#000000', aBox: 'none', aBoxColor: '#000000', aInvert: false,
  header: 'none', headerText: 'Сейчас играет', headerBox: false,
  corner: 'round', rTL: 30, rTR: 30, rBR: 30, rBL: 30, cornersSplit: false, cornersSoft: true,
  skew: 0, rotate: 0, width: 420, padding: 14,
  bg: 'solid', bgColor: '#121316', bgColor2: '#2a2d35', bgAngle: 115, bgOpacity: 0.9, coverBlur: 28,
  pattern: 'none', patternColor: '#ffffff', patternOpacity: 0.15, patternSize: 8,
  shadow: true, glow: false, borderWidth: 0, borderColor: '#ffffff',
  underOn: false, underColor: '#e11d2a', underX: 8, underY: 8, underRotate: 0,
  fit: 'fixed', discType: 'label', discPrint: 'cover', bgSplit: 50, bgSpeed: 1,
  patternMotion: 'none', patternSpeed: 1,
  shadowColor: '#000000', shadowOpacity: 0.45, shadowBlur: 16, shadowX: 0, shadowY: 10, shadowTint: 'custom',
  glowSource: 'accent', glowColor: '#ffffff', glowSize: 14, glowSpread: 0, glowStrength: 0.7, glowMotion: 'none',
  borderAlign: 'outside', borderStyle: 'solid', borderSource: 'custom', borderMotion: 'none',
  mediaStroke: 0, mediaStrokeColor: '#ffffff', headerDot: false,
  animVariant: 'fade', animDistance: 24, animScale: 0.9, animBlur: 12, stagger: false,
  // layout
  mediaPos: 'left', mediaAlign: 'center', gap: 0, padX: 0, padY: 0, accentBar: 'none', accentBarW: 4, toastOpacity: 1,
  // fills and patterns
  patternAngle: 0, patternX: 0, patternY: 0, patternBlend: 'normal', patternSource: 'custom',
  bgThree: false, bgColor3: '#6c1f9d', bgMid: 50, bgCenterY: 50, bgRadius: 75, bgShape: 'circle',
  // picture
  mediaZoom: 1, mediaX: 0, mediaY: 0, mediaBright: 1, mediaSat: 1, mediaGray: 0, mediaShadow: 0, mediaGlow: 0,
  // text
  textAlign: 'start', lineHeight: 1.3, textFit: 'marquee', maxLines: 2, sepSource: 'accent',
  hSame: true, hFont: 'Segoe UI', headerSize: 12, hWeight: 700, hItalic: false, hUpper: false, hSpacing: 0,
  hStroke: 0, hStrokeColor: '#000000', hShadow: 'none', hShadowColor: '#000000',
  headerSource: 'accent', headerColor: '#ffffff', headerPos: 'above', headerGap: 3,
  // shadow, second layer, progress, QR card
  shadowSpread: 0, shadowInner: 0, shadowInnerOpacity: 0.4, underOpacity: 1, underBlur: 0, underScale: 1,
  progressGap: 8, progressOpacity: 1,
  cardRadius: 0, cardPadding: 0, cardRotate: 0, cardFill: 'toast', cardFillColor: '#121316',
  idle: 'none', idleAmp: 1, idleSpeed: 1, idlePivot: 'center', idleDir: 'v', idleFps: 6, idleEvery: 5, idleAxis: 'y', cardTitleOn: true, cardTextOn: true, cardStyle: 'toast', cardInherit: true, cardIdle: 'toast', cardTextScale: 0.9, textContrast: 'auto',
  cardTextSource: 'toast', cardTitleColor: '#ffffff', cardSubColor: '#b4b6bd', cardFontSource: 'toast', cardTFont: 'Segoe UI', cardAFont: 'Segoe UI',
  enterCurve: 'emph-decel', exitCurve: 'emph-accel', enterBezier: [0.2, 0, 0, 1], exitBezier: [0.3, 0, 0.8, 0.15],
  progress: 'inline', time: 'none', timePlace: 'end',
  progressStyle: 'line', progressSize: 4, progressCaps: 'round', progressFill: 'accent', progressColor: '#ffffff',
  progressTrack: 0.18, progressCase: '', progressHead: 'none', progressGlow: 0, progressMotion: 'none',
  textColor: '#ffffff', subColor: '#b4b6bd', accent: '#1ed760',
};
const corners = (tl, tr = tl, br = tl, bl = tr) => ({ rTL: tl, rTR: tr, rBR: br, rBL: bl, cornersSplit: !(tl === tr && tr === br && br === bl) });

window.TOAST_PRESETS = [
  // a quiet dark mini player: the safe default
  { id: 'quiet', name: 'Тихий', settings: { ...base, ...corners(26),
    animation: 'rise', animDistance: 16, enterMs: 520, exitMs: 360, enterCurve: 'out-quint',
    mediaSize: 64, padding: 10, width: 400, mediaRadius: 20,
    tFont: 'Onest', titleSize: 17, tWeight: 600, aFont: 'Onest', artistSize: 14,
    bgColor: '#0e0e10', bgOpacity: 0.94, progressSize: 3,
    cardPaper: '#f4f4f5', cardInk: '#0e0e10', cardFill: 'toast', cardRadius: 22, cardQR: 150, cardTitle: 'Заходи на стрим', cardText: '',
    textColor: '#f4f4f5', subColor: '#9a9aa3', accent: '#f4f4f5' } },
  // frosted glass over the stream: the cover blurred behind the text
  { id: 'glass', name: 'Стекло', settings: { ...base, ...corners(30),
    animation: 'fade', animVariant: 'focus', animBlur: 14, enterMs: 650, exitMs: 450,
    mediaSize: 70, mediaRadius: 22, padding: 12, width: 420,
    tFont: 'Manrope', titleSize: 19, tWeight: 700, aFont: 'Manrope', artistSize: 14, aWeight: 500,
    bg: 'cover', coverBlur: 34, bgOpacity: 0.72, borderWidth: 1, borderColor: '#ffffff', borderSource: 'custom',
    shadowBlur: 28, shadowOpacity: 0.35, shadowY: 14, shadowInner: 0.35, shadowInnerOpacity: 0.25,
    progressSize: 3, time: 'both', timePlace: 'split', idle: 'float', idleAmp: 0.5, idleSpeed: 0.6,
    cardFill: 'toast', cardRadius: 26, cardTitle: 'Заходи на стрим', cardText: '', cardPaper: '#ffffff', cardInk: '#16161a', cardQRStyle: 'dots',
    textColor: '#ffffff', subColor: '#dcdce2', accent: '#ffffff' } },
  // no card at all: text straight on the stream, like captions
  { id: 'bare', name: 'Без подложки', settings: { ...base,
    animation: 'fade', animVariant: 'focus', animBlur: 10, animScale: 0.97, enterMs: 600, exitMs: 500,
    mediaSize: 56, cornersSoft: false, mediaRadius: 22, padding: 8, width: 520,
    tFont: 'Golos Text', titleSize: 24, tWeight: 700, tShadow: 'soft', tStroke: 2, aStroke: 1.5, aFont: 'Golos Text', artistSize: 16, aWeight: 500, aShadow: 'soft',
    mediaShadow: 0.5, bg: 'none', progress: 'none',
    cardFill: 'custom', cardFillColor: '#000000', cardRadius: 18, cardTitle: 'Заходи на стрим', cardText: '',
    textColor: '#ffffff', subColor: '#e4e4e7' } },
  // a magazine page: cream paper, italic serif, a record sliding out of its sleeve
  { id: 'paper', name: 'Газета', settings: { ...base, ...corners(8),
    animation: 'rise', enterMs: 520, exitMs: 320, enterCurve: 'out-quart', rotate: -1,
    coverStyle: 'album', discSpeed: 0.5, mediaSize: 76, padding: 14, width: 460,
    header: 'custom', headerText: 'Сейчас звучит', headerSize: 11, hSpacing: 20, hUpper: true,
    tFont: 'Playfair Display', titleSize: 22, tWeight: 700, tItalic: true,
    aFont: 'Golos Text', artistSize: 11, aWeight: 600, aUpper: true, aSpacing: 14,
    bgColor: '#f1ebdf', bgOpacity: 1, time: 'both', progressSize: 2, progressCaps: 'square',
    pattern: 'noise', patternColor: '#6f6455', patternOpacity: 0.12, patternSize: 14,
    shadowOpacity: 0.3, shadowY: 8, shadowBlur: 20, idle: 'paper', idleAmp: 0.6, idleSpeed: 0.45,
    cardFill: 'toast', cardRadius: 8, cardRotate: -2, cardTitle: 'Заходи на стрим', cardText: '', cardPaper: '#f1ebdf', cardInk: '#1c1814',
    textColor: '#1c1814', subColor: '#6f6455', accent: '#b4441c' } },
  // a race broadcast graphic: red block under the cover, slanted cut, italic caps, live tag
  { id: 'air', name: 'Эфир', settings: { ...base, corner: 'cut', ...corners(0, 70, 0, 0),
    animation: 'reveal', animVariant: 'wipe', enterMs: 620, exitMs: 320, enterCurve: 'out-expo', exitCurve: 'in-cubic', stagger: true,
    mediaSize: 60, padding: 16, width: 540,
    header: 'custom', headerText: 'В ЭФИРЕ', headerBox: true, headerDot: true,
    tFont: 'Exo 2', titleSize: 25, tWeight: 800, tItalic: true, tUpper: true,
    aFont: 'Exo 2', artistSize: 13, aWeight: 600, aUpper: true, aSpacing: 8,
    bg: 'split', bgColor: '#e10600', bgColor2: '#15151e', bgAngle: 98, bgSplit: 16, bgOpacity: 1,
    pattern: 'lines', patternColor: '#ffffff', patternOpacity: 0.04, patternSize: 6,
    progress: 'edge', progressSize: 3, time: 'left',
    cardFill: 'toast', cardTitle: 'Заходи на стрим', cardText: '', cardLayout: 'side',
    textColor: '#ffffff', subColor: '#9a9aab', accent: '#ffffff' } },
  // an amber monochrome terminal
  { id: 'term', name: 'Терминал', settings: { ...base, ...corners(0),
    animation: 'fade', animVariant: 'fade', enterMs: 250, exitMs: 200,
    coverStyle: 'pixel', pixelSize: 12, mediaSize: 60, padding: 12, width: 440,
    header: 'custom', headerText: '> сейчас играет',
    tFont: 'JetBrains Mono', titleSize: 16, tWeight: 700, aFont: 'JetBrains Mono', artistSize: 13,
    bgColor: '#0c0a05', bgOpacity: 0.95, pattern: 'scan', patternColor: '#ffb000', patternOpacity: 0.09, patternSize: 9, patternMotion: 'crt',
    glow: true, glowSize: 18, glowStrength: 0.22,
    borderWidth: 1, borderColor: '#ffb000', shadow: false, time: 'both', timePlace: 'split',
    progressStyle: 'segments', progressSize: 6, progressCaps: 'square', progressTrack: 0.16,
    cardFill: 'toast', cardTitle: 'Заходи на стрим', cardText: '', cardPaper: '#ffb000', cardInk: '#0c0a05', cardRadius: 0, cardQR: 150,
    textColor: '#ffb000', subColor: '#b07a00', accent: '#ffb000' } },
  // a neon night: violet to pink gradient, glow, a wave for progress
  { id: 'neon', name: 'Неон', settings: { ...base, ...corners(22),
    animation: 'rise', animVariant: 'fade', enterMs: 600, exitMs: 400, enterCurve: 'out-expo',
    mediaSize: 72, mediaRadius: 22, padding: 12, width: 460, mediaGlow: 0.5,
    tFont: 'Unbounded', titleSize: 17, tWeight: 700, aFont: 'Manrope', artistSize: 14, aWeight: 600,
    bg: 'gradient', bgColor: '#1a0b3d', bgColor2: '#6a1066', bgThree: true, bgColor3: '#ff2e88', bgMid: 55, bgAngle: 120, bgOpacity: 0.96,
    pattern: 'grid', patternColor: '#ff7ac8', patternOpacity: 0.1, patternSize: 12,
    glow: true, glowSource: 'custom', glowColor: '#ff2e88', glowSize: 22, glowStrength: 0.5, glowMotion: 'breathe',
    borderWidth: 1, borderColor: '#ff7ac8', shadow: false,
    progressStyle: 'wave', progressSize: 4, progressFill: 'custom', progressColor: '#ff7ac8', progressHead: 'dot', time: 'both',
    idle: 'float', idleAmp: 0.8, idleSpeed: 1.5,
    cardFill: 'toast', cardRadius: 20, cardTitle: 'Заходи на стрим', cardText: '', cardPaper: '#ffe9f4', cardInk: '#2a0a3a', cardQRStyle: 'dots',
    textColor: '#ffffff', subColor: '#f5b3da', accent: '#ff7ac8' } },
  // a record player: warm dark wood tones, a spinning disc, a slow breathing
  { id: 'vinyl', name: 'Винил', settings: { ...base, ...corners(18),
    animation: 'slide', animVariant: 'fade', animDistance: 40, enterMs: 700, exitMs: 450, enterCurve: 'out-quart',
    coverStyle: 'disc', discSpeed: 0.7, discType: 'label', mediaSize: 88, padding: 12, width: 440,
    header: 'custom', headerText: 'На проигрывателе', headerSize: 11, hUpper: true, hSpacing: 16,
    tFont: 'Playfair Display', titleSize: 21, tWeight: 700, aFont: 'Onest', artistSize: 14, aWeight: 500,
    bg: 'gradient', bgColor: '#2a1a12', bgColor2: '#120b08', bgAngle: 160, bgOpacity: 0.97,
    borderWidth: 1, borderColor: '#e8c9a0', shadowOpacity: 0.5, shadowBlur: 24, shadowY: 12,
    progressSize: 2, progressCaps: 'square', progressFill: 'custom', progressColor: '#e8c9a0', time: 'both', timePlace: 'split',
    cardFill: 'toast', cardRadius: 16, cardTitle: 'Заходи на стрим', cardText: '', cardPaper: '#f0e2cc', cardInk: '#2a1a12',
    textColor: '#f3e6d2', subColor: '#b89e82', accent: '#e8c9a0' } },
  // colours taken from the cover itself (a gradient from its palette)
  { id: 'cover', name: 'По обложке', settings: { ...base, ...corners(34),
    animation: 'reveal', animVariant: 'center', enterMs: 650, exitMs: 400, enterCurve: 'out-expo',
    mediaSize: 68, mediaRadius: 26, padding: 12, width: 430,
    tFont: 'Montserrat', titleSize: 18, tWeight: 800, aFont: 'Montserrat', artistSize: 13, aWeight: 500,
    bg: 'coverGradient', bgAngle: 120, bgOpacity: 0.45, borderWidth: 0, shadowOpacity: 0.4, shadowBlur: 26,
    progressSize: 4, progressFill: 'custom', progressColor: '#ffffff', progressTrack: 0.25, progressHead: 'dot',
    cardFill: 'toast', cardRadius: 30, cardTitle: 'Заходи на стрим', cardText: '', cardQRStyle: 'dots', cardPaper: '#ffffff', cardInk: '#16161a',
    textColor: '#ffffff', subColor: '#ffffffcc', accent: '#ffffff' } },
  { id: 'riot', name: 'Бунт', settings: { ...base,
    corner: 'cut', ...corners(0, 55, 0, 35),
    animation: 'drop', animVariant: 'sticker', enterMs: 520, exitMs: 260, enterCurve: 'out-back', skew: -8, rotate: -2, width: 470, padding: 16,
    mediaSize: 84, header: 'custom', headerText: 'Сейчас играет', headerBox: true,
    tFont: 'Oswald', titleSize: 27, tWeight: 700, tUpper: true, tBox: 'box', tBoxColor: '#ffffff',
    aFont: 'Russo One', artistSize: 14, aItalic: true, aUpper: true, aBox: 'box', aBoxColor: '#e11d2a', aSpacing: 4,
    bg: 'solid', bgColor: '#0d0d0d', bgOpacity: 1,
    pattern: 'halftone', patternColor: '#e11d2a', patternOpacity: 0.6, patternSize: 7,
    borderWidth: 3, borderColor: '#ffffff', underOn: true, underColor: '#e11d2a', underX: 12, underY: 9, underRotate: 2,
    progress: 'edge', progressSize: 3,
    cardFill: 'toast', cardRadius: 0, cardRotate: 3, cardTextScale: 0.6, cardTitle: 'Заходи на стрим', cardText: '', cardPaper: '#ffffff', cardInk: '#0d0d0d',
    textColor: '#0d0d0d', subColor: '#ffffff', accent: '#e11d2a' } },
  { id: 'mascot', name: 'Маскот', settings: { ...base,
    ...corners(70, 18, 70, 18), animation: 'fade', animVariant: 'scale', animScale: 0.6, enterMs: 640, enterCurve: 'spring-bouncy', rotate: -1.5, width: 450, padding: 14,
    coverStyle: 'disc', discSpeed: 0.6, mediaSize: 78, header: 'air', headerBox: true,
    tFont: 'Dela Gothic One', titleSize: 22, tWeight: 400, tStroke: 4, tStrokeColor: '#15070c', tShadow: 'hard', tShadowColor: '#15070c',
    aFont: 'Rubik', artistSize: 13, aWeight: 800, aUpper: true, aBox: 'box', aBoxColor: '#15070c', aSpacing: 6,
    bg: 'split', bgColor: '#6c1f9d', bgColor2: '#f9cf2f', bgAngle: 112, bgOpacity: 1,
    pattern: 'dots', patternColor: '#d7ccd7', patternOpacity: 0.2, patternSize: 9,
    borderWidth: 3, borderColor: '#15070c', underOn: true, underColor: '#15070c', underX: 6, underY: 7,
    time: 'elapsed', idle: 'sway', idleAmp: 0.6,
    // the plate is half purple, half yellow: the bar brings its own dark casing, grey track, white fill and marker
    progressFill: 'custom', progressColor: '#ffffff', progressCase: '#15070c', progressTrack: 0.5, progressHead: 'tick',
    cardFill: 'toast', cardRadius: 28, cardRotate: -3, cardTextScale: 0.8, cardTitle: 'Заходи на стрим', cardText: '', cardPaper: '#ffffff', cardInk: '#15070c',
    textColor: '#ffffff', subColor: '#f9cf2f', accent: '#f9cf2f' } },
  // malachite and cream paper: a green band under the cover, a printed shadow, a serif pair
  { id: 'belletrist', name: 'Беллетрист', settings: { ...base, ...corners(5),
    enterMs: 700, exitMs: 380, cardTitle: 'Ссылка', cardQR: 160, cardInk: '#000000', coverStyle: 'album', mediaRadius: 3,
    tFont: 'PT Serif', titleSize: 23, aFont: 'Georgia', artistSize: 15, aItalic: true, rotate: -1.2, width: 470, bg: 'split', bgColor: '#0b4f3b',
    bgColor2: '#f0e9d3', bgAngle: 90, bgOpacity: 1, pattern: 'waves', patternColor: '#8af2c0', patternOpacity: 0.5, patternSize: 16,
    borderColor: '#0b4f3b', underOn: true, underColor: '#0b4f3b', underY: 6, underRotate: 1.6, discPrint: 'accent', bgSplit: 22, patternMotion: 'drift',
    patternSpeed: 0.2, shadowColor: '#04251c', shadowOpacity: 0.4, shadowBlur: 26, shadowY: 16, mediaStroke: 3, mediaStrokeColor: '#f0e9d3',
    animVariant: 'plain', patternBlend: 'soft-light', lineHeight: 1.2, textFit: 'ellipsis', progressGap: 5, cardRotate: -2.5, cardFill: 'custom',
    cardFillColor: '#f0edd8', idle: 'float', idleAmp: 0.5, idleSpeed: 2, cardTextOn: false, cardIdle: 'float', cardTextScale: 1,
    enterCurve: 'in-out-cubic', time: 'elapsed', progressSize: 2, progressCaps: 'square', progressFill: 'custom', progressColor: '#0b6a4c',
    progressTrack: 0.1, textColor: '#0b2a21', subColor: '#3f7561', accent: '#0b6a4c', } },
];
// Entrances: a family and its variants. The first variant is the family's default.
window.TOAST_ANIMS = {
  slide:  { label: 'Выезд',     variants: { fade: 'Проявление', plain: 'Простой', stretch: 'Резинка' } },
  rise:   { label: 'Сдвиг',     variants: { fade: 'Проявление', stretch: 'Резинка', blur: 'Размытие' } },
  fade:   { label: 'Плавно',    variants: { fade: 'Проявление', scale: 'Масштаб', focus: 'Фокус', zoom: 'Наезд' } },
  reveal: { label: 'Раскрытие', variants: { wipe: 'Шторка', center: 'От центра', island: 'Капсула', eyelid: 'Веко' } },
  flip:   { label: 'Переворот', variants: { x: 'Кувырок', y: 'Разворот' } },
  swing:  { label: 'Взмах',     variants: { door: 'Дверца', corner: 'Из угла' } },
  drop:   { label: 'Бросок',    variants: { fall: 'Падение', sticker: 'Наклейка', toss: 'Вброс' } },
};
// names from older versions and saved settings
const LEGACY_ANIM = { pop: ['fade', 'scale'], blur: ['fade', 'focus'], wipe: ['reveal', 'wipe'], unfold: ['reveal', 'center'], expand: ['reveal', 'island'], stamp: ['drop', 'sticker'] };
window.TOAST_MIGRATE = (s) => {
  const old = LEGACY_ANIM[s.animation];
  if (old) { s.animation = old[0]; s.animVariant = old[1]; return s; }
  const fam = window.TOAST_ANIMS[s.animation] || window.TOAST_ANIMS.slide;
  if (!window.TOAST_ANIMS[s.animation]) s.animation = 'slide';
  if (!(s.animVariant in fam.variants)) s.animVariant = Object.keys(fam.variants)[0];
  return s;
};
for (const p of window.TOAST_PRESETS) window.TOAST_MIGRATE(p.settings);
window.TOAST_DEFAULTS = window.TOAST_PRESETS[0].settings;
// What a number may be, the same for the toast and the editor (tests/live/ranges.test.mjs holds it against the editor's controls).
window.TOAST_RANGES = {
  size: [0.7, 2], width: [200, 760], padding: [4, 36], rotate: [-12, 12], skew: [-20, 20], padX: [0, 60], padY: [0, 60], gap: [0, 60], accentBarW: [1, 24],
  toastOpacity: [0, 1], bgOpacity: [0, 1], bgAngle: [0, 360], bgSplit: [0, 100], bgMid: [5, 95], bgCenterY: [0, 100], bgRadius: [20, 200],
  coverBlur: [0, 80], bgSpeed: [0.1, 4], patternOpacity: [0, 1], patternSize: [3, 40], patternSpeed: [0.1, 4], patternAngle: [-180, 180],
  patternX: [-60, 60], patternY: [-60, 60], borderWidth: [0.5, 12], shadowOpacity: [0, 1], shadowX: [-40, 40], shadowY: [-40, 60],
  shadowBlur: [0, 80], shadowSpread: [0, 40], shadowInner: [0, 60], shadowInnerOpacity: [0, 1], glowSize: [0, 80], glowSpread: [0, 40],
  glowStrength: [0, 1], underRotate: [-15, 15], underX: [-40, 40], underY: [-40, 40], underOpacity: [0, 1], underBlur: [0, 20],
  underScale: [0.8, 1.3], mediaSize: [20, 140], pixelSize: [4, 48], discSpeed: [0, 3], mediaZoom: [1, 3], mediaBright: [0.4, 1.6], mediaX: [-50, 50],
  mediaY: [-50, 50], mediaSat: [0, 2], mediaGray: [0, 1], mediaShadow: [0, 40], mediaGlow: [0, 40], mediaRadius: [0, 100], liveSpeed: [0.25, 3],
  mediaStroke: [0.5, 8], lineHeight: [1, 2], maxLines: [1, 4], titleSize: [9, 72], tSpacing: [-10, 50], tStroke: [0.5, 8], artistSize: [9, 72],
  aSpacing: [-10, 50], aStroke: [0.5, 8], headerSize: [8, 40], headerGap: [0, 24], hSpacing: [-10, 50], progressSize: [1, 12], progressGap: [0, 24],
  progressOpacity: [0, 1], progressTrack: [0, 1], progressGlow: [0, 24], animDistance: [4, 120], animScale: [0.3, 1], animBlur: [0, 40],
  enterMs: [100, 1500], exitMs: [100, 1500], idleAmp: [0.2, 2.5], idleSpeed: [0.3, 3], idleFps: [2, 15], idleEvery: [1, 30], showSec: [0, 60],
  dimOpacity: [0, 1], minPlaySec: [0, 15], resumeSec: [0, 600], remindMin: [0, 30], cardTextScale: [0.5, 1.5], cardPadding: [0, 60],
  cardRadius: [0, 80], cardRotate: [-15, 15], cardQR: [96, 320], cardShowSec: [0, 120], cardEvery: [0, 60], rTL: [0, 100], rTR: [0, 100],
  rBR: [0, 100], rBL: [0, 100], tWeight: [100, 900], aWeight: [100, 900], hWeight: [100, 900], hStroke: [0, 8]
};
const ZERO_IS_OFF = ['tStroke', 'aStroke', 'hStroke', 'borderWidth', 'mediaStroke', 'shadowInner']; // a removed layer
// A settings document from outside (the file on disk, a stored copy, an import): only the keys the toast knows, each with the type of its
// default (a number in its range, a flag, text, a colour, a curve of numbers); anything else takes the default. The lists of values are
// the editor's business. null when the document is not an object at all: the caller keeps what it has.
window.TOAST_NORMALIZE = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const k in window.TOAST_DEFAULTS) {
    const d = window.TOAST_DEFAULTS[k], v = raw[k];
    if (typeof d === 'number') {
      const r = window.TOAST_RANGES[k];
      out[k] = typeof v === 'number' && isFinite(v) && (!r || (v >= r[0] && v <= r[1]) || (v === 0 && ZERO_IS_OFF.includes(k))) ? v : d;
    }
    else if (typeof d === 'boolean') out[k] = typeof v === 'boolean' ? v : d;
    else if (Array.isArray(d)) out[k] = Array.isArray(v) && v.length === d.length && v.every((n) => typeof n === 'number' && isFinite(n)) ? [...v] : [...d];
    else if (typeof v !== 'string') out[k] = d;
    else if (/Data$/.test(k)) out[k] = v === '' || (v.length <= 700000 && /^data:image\//i.test(v)) ? v : d; // pictures are inside the file, none from the net
    else if (/^#/.test(d)) { // anything but a colour would go into CSS, url() too; #fff is written out in full
      const c = /^#[0-9a-f]{3}$/i.test(v) ? v.replace(/[0-9a-f]/gi, '$&$&') : v;
      out[k] = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(c) ? c : d;
    }
    else out[k] = v.length > 2000 ? d : v;
  }
  // the toast used to have a place on a full-screen source (tl … br); now the source is placed in OBS and the page only needs its wall
  const WALL = { tl: 'l', bl: 'l', tr: 'r', br: 'r', tc: 't', bc: 'b' };
  for (const [was, k] of [['position', 'side'], ['cardPos', 'cardSide']]) {
    if (raw[k] === undefined && Object.hasOwn(WALL, raw[was])) out[k] = WALL[raw[was]];
    if (!Object.values(WALL).includes(out[k]) && raw[k] !== 'auto') out[k] = 'r';
  }
  // «Авто» is for new installs: a document that has settings but no side was made when the side was the right one
  if (!Object.keys(raw).length) out.side = out.cardSide = 'auto';
  // Older scenes were aligned to the entrance edge. Freeze that edge on migration.
  if (!Object.hasOwn(raw, 'anchor') && (raw.side || raw.position)) out.anchor = out.side;
  if (!['auto','c','l','r','t','b'].includes(out.anchor)) out.anchor = 'c';
  if (!/^#[0-9a-f]{6}$/i.test(out.progressCase)) out.progressCase = '';
  return window.TOAST_MIGRATE(out);
};
