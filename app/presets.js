// Every setting of the toast, once: a new one is added here. The editor's controls hold the lists of values and take the limits from here.
// tests/stage0/settings.test.mjs finds what is easy to forget: a limit, `own`, the copy in the script of OBS.
//   def       where every template starts from. Not what a new user gets: that is the first template, «Спокойный», which has its own width, sizes and more.
//             A changed def changes every template that does not name the setting
//   min, max  what a number may be
//   zeroOff   0 is allowed under the limit: the layer is off
//   own       set up for the stream, not a look: a template leaves it alone and is shared without it (the size of the code is fitted to phones).
//             A link or a text of the streamer's without it would leave in a shared template
//   motion    how it arrives or leaves: a change plays the exit and the entrance once
const SETTINGS = {
  // place, entrance and exit
  size:               { def: 1, min: 0.7, max: 2, own: true }, // the limits and the default of «Спокойный» are also in saved_look(), tunatoast.lua
  side:               { def: 'auto', own: true, motion: true },
  anchor:             { def: 'auto', own: true },
  cardSide:           { def: 'auto', own: true, motion: true },
  exitTo:             { def: 'back', motion: true },
  animation:          { def: 'slide', motion: true },
  animVariant:        { def: 'fade', motion: true },
  animDistance:       { def: 24, min: 4, max: 120, motion: true },
  animScale:          { def: 0.9, min: 0.3, max: 1, motion: true },
  animBlur:           { def: 12, min: 0, max: 40, motion: true },
  stagger:            { def: false, motion: true },
  enterMs:            { def: 550, min: 100, max: 1500, motion: true },
  enterCurve:         { def: 'emph-decel', motion: true },
  enterBezier:        { def: [0.2, 0, 0, 1], motion: true },
  exitMs:             { def: 400, min: 100, max: 1500, motion: true },
  exitCurve:          { def: 'emph-accel', motion: true },
  exitBezier:         { def: [0.3, 0, 0.8, 0.15], motion: true },
  // when it shows
  showMode:           { def: 'change', own: true },
  showSec:            { def: 6, min: 0, max: 60, own: true },
  dimOpacity:         { def: 0.35, min: 0, max: 1, own: true },
  minPlaySec:         { def: 0, min: 0, max: 15, own: true },
  resumeSec:          { def: 0, min: 0, max: 600, own: true },
  remindMin:          { def: 0, min: 0, max: 30, own: true },
  remindMid:          { def: false, own: true },
  hideOnPause:        { def: true, own: true },
  onLive:             { def: true, own: true },
  onScene:            { def: true, own: true },
  onlyLive:           { def: false, own: true },
  quietScenes:        { def: '', own: true },
  hideAds:            { def: true, own: true },
  cleanTitle:         { def: true, own: true },
  calm:               { def: false, own: true },
  waveOnPause:        { def: false, own: true },
  fps:                { def: '30', own: true }, // of what moves without end; the entrance and the exit are always smooth
  // the plate
  fit:                { def: 'fixed' },
  width:              { def: 420, min: 200, max: 760 }, // the limits and the default of «Спокойный» are also in saved_look(), tunatoast.lua
  padding:            { def: 14, min: 4, max: 36 },
  padX:               { def: 0, min: 0, max: 60 },
  padY:               { def: 0, min: 0, max: 60 },
  gap:                { def: 0, min: 0, max: 60 },
  corner:             { def: 'round' },
  rTL:                { def: 30, min: 0, max: 100 },
  rTR:                { def: 30, min: 0, max: 100 },
  rBR:                { def: 30, min: 0, max: 100 },
  rBL:                { def: 30, min: 0, max: 100 },
  cornersSplit:       { def: false },
  cornersSoft:        { def: true },
  skew:               { def: 0, min: -20, max: 20 },
  rotate:             { def: 0, min: -12, max: 12 },
  toastOpacity:       { def: 1, min: 0, max: 1 },
  accentBar:          { def: 'none' },
  accentBarW:         { def: 4, min: 1, max: 24 },
  // fill
  bg:                 { def: 'solid' },
  bgColor:            { def: '#121316' },
  bgColor2:           { def: '#2a2d35' },
  bgThree:            { def: false },
  bgColor3:           { def: '#6c1f9d' },
  bgAngle:            { def: 115, min: 0, max: 360 },
  bgSplit:            { def: 50, min: 0, max: 100 },
  bgMid:              { def: 50, min: 5, max: 95 },
  bgCenterY:          { def: 50, min: 0, max: 100 },
  bgRadius:           { def: 75, min: 20, max: 200 },
  bgShape:            { def: 'circle' },
  bgOpacity:          { def: 0.9, min: 0, max: 1 },
  bgSpeed:            { def: 1, min: 0.1, max: 4 },
  coverBlur:          { def: 28, min: 0, max: 80 },
  seeThrough:         { def: false },
  // pattern
  pattern:            { def: 'none' },
  patternSource:      { def: 'custom' },
  patternColor:       { def: '#ffffff' },
  patternOpacity:     { def: 0.15, min: 0, max: 1 },
  patternSize:        { def: 8, min: 3, max: 40 },
  patternAngle:       { def: 0, min: -180, max: 180 },
  patternX:           { def: 0, min: -60, max: 60 },
  patternY:           { def: 0, min: -60, max: 60 },
  patternBlend:       { def: 'normal' },
  patternMotion:      { def: 'none' },
  patternSpeed:       { def: 1, min: 0.1, max: 4 },
  // border, shadow, glow, second layer
  borderWidth:        { def: 0, min: 0.5, max: 12, zeroOff: true },
  borderColor:        { def: '#ffffff' },
  borderSource:       { def: 'custom' },
  borderAlign:        { def: 'outside' },
  borderStyle:        { def: 'solid' },
  borderMotion:       { def: 'none' },
  shadow:             { def: true },
  shadowTint:         { def: 'custom' },
  shadowColor:        { def: '#000000' },
  shadowOpacity:      { def: 0.45, min: 0, max: 1 },
  shadowBlur:         { def: 16, min: 0, max: 80 },
  shadowSpread:       { def: 0, min: 0, max: 40 },
  shadowX:            { def: 0, min: -40, max: 40 },
  shadowY:            { def: 10, min: -40, max: 60 },
  shadowInner:        { def: 0, min: 0, max: 60, zeroOff: true },
  shadowInnerOpacity: { def: 0.4, min: 0, max: 1 },
  glow:               { def: false },
  glowSource:         { def: 'accent' },
  glowColor:          { def: '#ffffff' },
  glowSize:           { def: 14, min: 0, max: 80 },
  glowSpread:         { def: 0, min: 0, max: 40 },
  glowStrength:       { def: 0.7, min: 0, max: 1 },
  glowMotion:         { def: 'none' },
  underOn:            { def: false },
  underColor:         { def: '#e11d2a' },
  underX:             { def: 8, min: -40, max: 40 },
  underY:             { def: 8, min: -40, max: 40 },
  underRotate:        { def: 0, min: -15, max: 15 },
  underScale:         { def: 1, min: 0.8, max: 1.3 },
  underOpacity:       { def: 1, min: 0, max: 1 },
  underBlur:          { def: 0, min: 0, max: 20 },
  // picture
  media:              { def: 'cover' },
  mediaPos:           { def: 'left' },
  mediaAlign:         { def: 'center' },
  mediaSize:          { def: 72, min: 20, max: 140 },
  mediaRadius:        { def: 24, min: 0, max: 100 },
  mediaStroke:        { def: 0, min: 0.5, max: 8, zeroOff: true },
  mediaStrokeColor:   { def: '#ffffff' },
  mediaZoom:          { def: 1, min: 1, max: 3 },
  mediaX:             { def: 0, min: -50, max: 50 },
  mediaY:             { def: 0, min: -50, max: 50 },
  mediaBright:        { def: 1, min: 0.4, max: 1.6 },
  mediaSat:           { def: 1, min: 0, max: 2 },
  mediaGray:          { def: 0, min: 0, max: 1 },
  mediaShadow:        { def: 0, min: 0, max: 40 },
  mediaGlow:          { def: 0, min: 0, max: 40 },
  coverStyle:         { def: 'plain' },
  pixelSize:          { def: 16, min: 4, max: 48 },
  discType:           { def: 'label' },
  discPrint:          { def: 'cover' },
  discSpeed:          { def: 1, min: 0, max: 3 },
  icon:               { def: 'lucide:music' },
  iconData:           { def: '' },
  live:               { def: 'eq' },
  liveSpeed:          { def: 1, min: 0.25, max: 3 },
  liveMotion:         { def: 'none' },
  liveData:           { def: '' },
  // text
  text:               { def: 'title-artist' },
  lineOrder:          { def: 'artist' },
  separator:          { def: '—' },
  sepSource:          { def: 'accent' },
  textAlign:          { def: 'start' },
  lineHeight:         { def: 1.3, min: 1, max: 2 },
  textFit:            { def: 'marquee' },
  longText:           { def: 'wait', own: true }, // a running line longer than the showing
  maxLines:           { def: 2, min: 1, max: 4 },
  textContrast:       { def: 'auto' },
  textColor:          { def: '#ffffff' },
  subColor:           { def: '#b4b6bd' },
  accent:             { def: '#1ed760' },
  // title
  tFont:              { def: 'Segoe UI' },
  titleSize:          { def: 19, min: 9, max: 72 },
  tWeight:            { def: 700, min: 100, max: 900 },
  tItalic:            { def: false },
  tUpper:             { def: false },
  tSpacing:           { def: 0, min: -10, max: 50 },
  tStroke:            { def: 0, min: 0.5, max: 8, zeroOff: true },
  tStrokeColor:       { def: '#000000' },
  tShadow:            { def: 'none' },
  tShadowColor:       { def: '#000000' },
  tBox:               { def: 'none' },
  tBoxColor:          { def: '#000000' },
  tInvert:            { def: false },
  // artist
  aFont:              { def: 'Segoe UI' },
  artistSize:         { def: 14, min: 9, max: 72 },
  aWeight:            { def: 400, min: 100, max: 900 },
  aItalic:            { def: false },
  aUpper:             { def: false },
  aSpacing:           { def: 0, min: -10, max: 50 },
  aStroke:            { def: 0, min: 0.5, max: 8, zeroOff: true },
  aStrokeColor:       { def: '#000000' },
  aShadow:            { def: 'none' },
  aShadowColor:       { def: '#000000' },
  aBox:               { def: 'none' },
  aBoxColor:          { def: '#000000' },
  aInvert:            { def: false },
  // line above
  header:             { def: 'none' },
  headerText:         { def: 'Сейчас играет' },
  headerPos:          { def: 'above' },
  headerGap:          { def: 3, min: 0, max: 24 },
  headerSource:       { def: 'accent' },
  headerColor:        { def: '#ffffff' },
  headerBox:          { def: false },
  headerDot:          { def: false },
  hSame:              { def: true },
  hFont:              { def: 'Segoe UI' },
  headerSize:         { def: 12, min: 8, max: 40 },
  hWeight:            { def: 700, min: 100, max: 900 },
  hItalic:            { def: false },
  hUpper:             { def: false },
  hSpacing:           { def: 0, min: -10, max: 50 },
  hStroke:            { def: 0, min: 0, max: 8, zeroOff: true },
  hStrokeColor:       { def: '#000000' },
  hShadow:            { def: 'none' },
  hShadowColor:       { def: '#000000' },
  // progress and time
  progress:           { def: 'inline' },
  progressStyle:      { def: 'line' },
  progressSize:       { def: 4, min: 1, max: 12 },
  progressCaps:       { def: 'round' },
  progressFill:       { def: 'accent' },
  progressColor:      { def: '#ffffff' },
  progressTrack:      { def: 0.18, min: 0, max: 1 },
  progressCase:       { def: '' },
  progressHead:       { def: 'none' },
  progressGlow:       { def: 0, min: 0, max: 24 },
  progressMotion:     { def: 'none' },
  progressGap:        { def: 8, min: 0, max: 24 },
  progressOpacity:    { def: 1, min: 0, max: 1 },
  time:               { def: 'none' },
  timePlace:          { def: 'end' },
  // idle motion
  idle:               { def: 'none' },
  idleAmp:            { def: 1, min: 0.2, max: 2.5 },
  idleSpeed:          { def: 1, min: 0.3, max: 3 },
  idlePivot:          { def: 'center' },
  idleDir:            { def: 'v' },
  idleFps:            { def: 6, min: 2, max: 15 },
  idleEvery:          { def: 5, min: 1, max: 30 },
  idleAxis:           { def: 'y' },
  // QR card
  cardSource:         { def: 'custom', own: true },
  cardLink:           { def: '', own: true },
  cardTitle:          { def: 'Ссылка', own: true },
  cardTitleOn:        { def: true, own: true },
  cardText:           { def: '', own: true },
  cardTextOn:         { def: true, own: true },
  cardShowSec:        { def: 0, min: 0, max: 120, own: true },
  cardEvery:          { def: 0, min: 0, max: 60, own: true },
  cardWithToast:      { def: false, own: true },
  cardQR:             { def: 168, min: 96, max: 320, own: true },
  cardQRStyle:        { def: 'square' },
  cardInk:            { def: '#111111' },
  cardPaper:          { def: '#ffffff' },
  cardLayout:         { def: 'stack' },
  cardStyle:          { def: 'toast' },
  cardInherit:        { def: true },
  cardIdle:           { def: 'toast' },
  cardFill:           { def: 'toast' },
  cardFillColor:      { def: '#121316' },
  cardRadius:         { def: 0, min: 0, max: 80 },
  cardPadding:        { def: 0, min: 0, max: 60 },
  cardRotate:         { def: 0, min: -15, max: 15 },
  cardTextScale:      { def: 0.9, min: 0.5, max: 1.5 },
  cardTextSource:     { def: 'toast' },
  cardTitleColor:     { def: '#ffffff' },
  cardSubColor:       { def: '#b4b6bd' },
  cardFontSource:     { def: 'toast' },
  cardTFont:          { def: 'Segoe UI' },
  cardAFont:          { def: 'Segoe UI' },
};
const having = (flag) => Object.keys(SETTINGS).filter((k) => SETTINGS[k][flag]);
const base = Object.fromEntries(Object.entries(SETTINGS).map(([k, x]) => [k, x.def]));
window.TOAST_RANGES = Object.fromEntries(Object.entries(SETTINGS).filter(([, x]) => 'min' in x).map(([k, x]) => [k, [x.min, x.max]]));
window.TOAST_OWN = having('own');
window.TOAST_MOTION = having('motion');
const corners = (tl, tr = tl, br = tl, bl = tr) => ({ rTL: tl, rTR: tr, rBR: br, rBL: bl, cornersSplit: !(tl === tr && tr === br && br === bl) });

// Starting points for the editor: every template is a full settings object.
window.TOAST_PRESETS = [
  // the safe default: a new installation starts from it
  { id: 'calm', name: 'Спокойный', settings: { ...base, ...corners(28),
    animation: 'fade', animVariant: 'scale', animDistance: 16, animScale: 0.94, enterMs: 520, enterCurve: 'out-quart', exitMs: 360, fit: 'hug', width: 430, padding: 12, gap: 14,
    bgColor: '#17181c', bgOpacity: 1, borderWidth: 1, borderColor: '#ffffff1f', borderAlign: 'inside', shadowOpacity: 0.4, shadowBlur: 18, shadowY: 6,
    mediaSize: 62, mediaRadius: 20, textColor: '#f6f6f8', subColor: '#b6b9c3', accent: '#f6f6f8', tFont: 'Golos Text', titleSize: 20, tWeight: 600,
    aFont: 'Golos Text', artistSize: 16, progressSize: 3, progressFill: 'cover', cardQR: 150, cardInk: '#0e0e10', cardPaper: '#f4f4f5',
    cardRadius: 20, cardTextScale: 1 } },
  // a quiet dark mini player
  { id: 'quiet', name: 'Плеер', settings: { ...base, ...corners(26),
    animation: 'rise', animDistance: 16, enterMs: 520, exitMs: 360, enterCurve: 'out-quint',
    mediaSize: 64, padding: 10, width: 400, mediaRadius: 20,
    tFont: 'Onest', titleSize: 17, tWeight: 600, aFont: 'Onest', artistSize: 14,
    bgColor: '#0e0e10', bgOpacity: 1, progressSize: 3,
    cardPaper: '#f4f4f5', cardInk: '#0e0e10', cardFill: 'toast', cardRadius: 22, cardQR: 150, cardTitle: 'Ссылка', cardText: '',
    textColor: '#f4f4f5', subColor: '#9a9aa3', accent: '#f4f4f5' } },
  // frosted glass over the stream: the cover blurred behind the text
  { id: 'glass', name: 'Стекло', settings: { ...base, ...corners(30),
    animation: 'fade', animVariant: 'focus', animBlur: 14, enterMs: 650, exitMs: 450,
    mediaSize: 70, mediaRadius: 22, padding: 12, width: 420,
    tFont: 'Manrope', titleSize: 19, tWeight: 700, aFont: 'Manrope', artistSize: 14, aWeight: 500,
    bg: 'cover', coverBlur: 34, seeThrough: true, bgOpacity: 0.72, borderWidth: 1, borderColor: '#ffffff', borderSource: 'custom',
    shadowBlur: 28, shadowOpacity: 0.35, shadowY: 14, shadowInner: 0.35, shadowInnerOpacity: 0.25,
    progressSize: 3, time: 'both', timePlace: 'split', idle: 'float', idleAmp: 0.5, idleSpeed: 0.6,
    cardFill: 'toast', cardRadius: 26, cardTitle: 'Ссылка', cardText: '', cardPaper: '#ffffff', cardInk: '#16161a', cardQRStyle: 'dots',
    textColor: '#ffffff', subColor: '#dcdce2', accent: '#ffffff' } },
  // no card at all: text straight on the stream, like captions
  { id: 'bare', name: 'Без фона', settings: { ...base,
    animation: 'fade', animVariant: 'focus', animBlur: 10, animScale: 0.97, enterMs: 600, exitMs: 500,
    mediaSize: 56, cornersSoft: false, mediaRadius: 22, padding: 8, width: 520,
    tFont: 'Golos Text', titleSize: 24, tWeight: 700, tShadow: 'soft', tStroke: 3, aStroke: 2.5, aFont: 'Golos Text', artistSize: 17, aWeight: 700, aShadow: 'soft',
    mediaShadow: 0.5, bg: 'none', progress: 'none',
    cardFill: 'custom', cardFillColor: '#000000', cardRadius: 18, cardTitle: 'Ссылка', cardText: '',
    textColor: '#ffffff', subColor: '#ffffff' } },
  // one line of text, nothing else
  { id: 'line', name: 'Строка', settings: { ...base, ...corners(35),
    animation: 'fade', animVariant: 'scale', animDistance: 16, animScale: 0.98, enterMs: 310, enterCurve: 'out-quart', exitMs: 210,
    exitCurve: 'standard', fit: 'hug', width: 478, padding: 10, padX: 15, padY: 9, gap: 8, bgColor: '#f9faf7', bgOpacity: 1, borderWidth: 1.5,
    borderColor: '#a5bdb5', shadow: false, media: 'icon', mediaSize: 38, mediaRadius: 20, icon: 'phosphor:headphones', text: 'line',
    lineOrder: 'title', separator: '•', sepSource: 'text', textColor: '#101d22', subColor: '#38525a', accent: '#006555', tFont: 'Golos Text',
    aFont: 'Golos Text', artistSize: 18, aWeight: 500, progress: 'none', progressSize: 3, cardQR: 150, cardInk: '#103831', cardLayout: 'side',
    cardRadius: 18, cardPadding: 15, cardTextScale: 1.06 } },
  // film credits: text without a plate
  { id: 'credits', name: 'Титры', settings: { ...base, ...corners(26),
    animation: 'fade', animDistance: 16, enterMs: 350, enterCurve: 'out-quint', exitMs: 300, width: 520, padding: 8, bg: 'none', bgColor: '#0e0e10',
    bgOpacity: 1, shadow: false, media: 'none', mediaSize: 64, mediaRadius: 20, textAlign: 'center', lineHeight: 1.2, textFit: 'wrap',
    subColor: '#d9d9de', accent: '#f1dfb4', tFont: 'Golos Text', titleSize: 25, tWeight: 600, tBox: 'box', tBoxColor: '#0c0c0f', aFont: 'Golos Text',
    artistSize: 19, aWeight: 500, aBox: 'box', aBoxColor: '#0c0c0f', progress: 'none', progressSize: 3, cardQR: 150, cardInk: '#0e0e10',
    cardFill: 'custom', cardFillColor: '#0c0c0f', cardRadius: 6, cardPadding: 12 } },
  // the plate takes its colour from the cover
  { id: 'sleeve', name: 'В цвет обложки', settings: { ...base, ...corners(44),
    animation: 'fade', animVariant: 'focus', animDistance: 16, animScale: 0.94, enterMs: 600, enterCurve: 'out-quint', exitMs: 360, fit: 'hug',
    width: 470, gap: 16, bg: 'cover', bgColor: '#101116', bgOpacity: 0.62, coverBlur: 34, borderWidth: 1, borderColor: '#ffffff38',
    borderAlign: 'inside', shadowOpacity: 0.38, shadowBlur: 20, shadowY: 7, mediaSize: 76, mediaRadius: 20, mediaShadow: 10, subColor: '#e4e5ea',
    accent: '#ffffff', tFont: 'Manrope', titleSize: 21, tWeight: 800, aFont: 'Manrope', artistSize: 16, aWeight: 600, progressTrack: 0.28,
    time: 'left', cardQR: 150, cardInk: '#101116', cardRadius: 26, cardPadding: 14, cardTextScale: 0.95 } },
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
    cardFill: 'toast', cardRadius: 8, cardRotate: -1.5, cardPadding: 23, cardTitle: 'Ссылка', cardText: '', cardPaper: '#f1ebdf', cardInk: '#1c1814',
    textColor: '#1c1814', subColor: '#6f6455', accent: '#b4441c' } },
  // a neon night: violet to pink gradient, glow, a wave for progress
  { id: 'neon', name: 'Неон', settings: { ...base, ...corners(22),
    animation: 'rise', animVariant: 'fade', enterMs: 600, exitMs: 400, enterCurve: 'out-expo',
    mediaSize: 72, mediaRadius: 22, padding: 12, width: 460, mediaGlow: 0.5,
    tFont: 'Unbounded', titleSize: 17, tWeight: 700, aFont: 'Manrope', artistSize: 14, aWeight: 600,
    bg: 'gradient', bgColor: '#1a0b3d', bgColor2: '#6a1066', bgThree: true, bgColor3: '#ff2e88', bgMid: 55, bgAngle: 120, bgOpacity: 1,
    pattern: 'grid', patternColor: '#ff7ac8', patternOpacity: 0.1, patternSize: 12,
    glow: true, glowSource: 'custom', glowColor: '#ff2e88', glowSize: 22, glowStrength: 0.5, glowMotion: 'breathe',
    borderWidth: 1, borderColor: '#ff7ac8', shadow: false,
    progressStyle: 'wave', progressSize: 4, progressFill: 'custom', progressColor: '#ff7ac8', progressHead: 'dot', time: 'both',
    idle: 'float', idleAmp: 0.8, idleSpeed: 1.5,
    cardFill: 'toast', cardRadius: 20, cardTitle: 'Ссылка', cardText: '', cardPaper: '#ffe9f4', cardInk: '#2a0a3a', cardQRStyle: 'dots',
    textColor: '#ffffff', subColor: '#f5b3da', accent: '#ff7ac8' } },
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
    cardFill: 'toast', cardRadius: 0, cardRotate: 3, cardTextScale: 0.6, cardTitle: 'Ссылка', cardText: '', cardPaper: '#ffffff', cardInk: '#0d0d0d',
    textColor: '#0d0d0d', subColor: '#ffffff', accent: '#e11d2a' } },
  // a comic panel, half purple, half yellow
  { id: 'mascot', name: 'Комикс', settings: { ...base,
    animation: 'drop', animVariant: 'sticker', animDistance: 16, enterMs: 620, enterCurve: 'out-back', exitMs: 360, width: 480, gap: 16, rTL: 12,
    rTR: 12, rBR: 12, rBL: 12, cornersSplit: true, skew: -5, bg: 'split', bgColor: '#6c1f9d', bgColor2: '#f9cf2f', bgAngle: 68, bgSplit: 72,
    bgOpacity: 1, pattern: 'dots', patternColor: '#d7ccd7', patternOpacity: 0.2, patternSize: 9, borderWidth: 2, borderColor: '#15070c',
    underOn: true, underColor: '#15070c', underX: 6, underY: 7, mediaPos: 'right', mediaAlign: 'start', mediaSize: 78, mediaRadius: 20,
    mediaStroke: 4, mediaStrokeColor: '#15070c', coverStyle: 'disc', discSpeed: 0.6, subColor: '#f9cf2f', accent: '#f9cf2f', tFont: 'Dela Gothic One',
    titleSize: 22, tWeight: 400, tStroke: 4, tStrokeColor: '#15070c', tShadow: 'hard', tShadowColor: '#15070c', aFont: 'Rubik', artistSize: 13,
    aWeight: 800, aUpper: true, aSpacing: 6, aBox: 'box', aBoxColor: '#15070c', header: 'now', headerGap: 5, headerBox: true, progressSize: 7,
    progressTrack: 0.2, progressCase: '#15070c', progressHead: 'tick', idle: 'paper', idleAmp: 0.5, idleSpeed: 0.6, cardQR: 150, cardInk: '#15070c',
    cardRadius: 10, cardRotate: -2 } },
  // malachite and cream paper: a green band under the cover, a printed shadow, a serif pair
  { id: 'belletrist', name: 'Беллетрист', settings: { ...base, ...corners(5),
    enterMs: 700, exitMs: 380, cardTitle: 'Ссылка', cardQR: 160, cardInk: '#000000', coverStyle: 'album', mediaRadius: 3,
    tFont: 'PT Serif', titleSize: 23, aFont: 'PT Serif', artistSize: 15, aItalic: true, rotate: -1.2, width: 470, bg: 'split', bgColor: '#0b4f3b',
    bgColor2: '#f0e9d3', bgAngle: 90, bgOpacity: 1, pattern: 'waves', patternColor: '#8af2c0', patternOpacity: 0.5, patternSize: 16,
    borderColor: '#0b4f3b', underOn: true, underColor: '#0b4f3b', underY: 6, underRotate: 1.6, discPrint: 'accent', bgSplit: 22, patternMotion: 'drift',
    patternSpeed: 0.2, shadowColor: '#04251c', shadowOpacity: 0.4, shadowBlur: 26, shadowY: 16, mediaStroke: 3, mediaStrokeColor: '#f0e9d3',
    animVariant: 'plain', patternBlend: 'soft-light', lineHeight: 1.2, textFit: 'ellipsis', progressGap: 5, cardRotate: -2.5, cardFill: 'custom',
    cardFillColor: '#f0edd8', idle: 'float', idleAmp: 0.5, idleSpeed: 2, cardTextOn: false, cardIdle: 'float', cardTextScale: 1,
    enterCurve: 'in-out-cubic', time: 'elapsed', progressSize: 2, progressCaps: 'square', progressFill: 'custom', progressColor: '#0b6a4c',
    progressTrack: 0.1, textColor: '#0b2a21', subColor: '#3f7561', accent: '#0b6a4c', } },
  // a scoreboard of a sports broadcast
  { id: 'match', name: 'Матч', settings: { ...base, ...corners(0),
    animDistance: 16, enterMs: 340, enterCurve: 'out-expo', exitMs: 260, fit: 'hug', width: 540, padding: 8, padX: 18, gap: 12, cornersSoft: false,
    skew: -9, accentBar: 'left', accentBarW: 7, bgColor: '#10141b', bgOpacity: 1, shadowOpacity: 0.5, shadowBlur: 10, shadowY: 4, mediaSize: 36,
    mediaRadius: 0, text: 'line', lineOrder: 'title', separator: '/', subColor: '#c3cad6', accent: '#ff5a36', tFont: 'Oswald', titleSize: 22,
    tWeight: 600, tUpper: true, tSpacing: 2, aFont: 'Oswald', artistSize: 20, aUpper: true, aSpacing: 2, progress: 'wash', progressSize: 3,
    progressOpacity: 0.6, cardQR: 150, cardInk: '#0e0e10', cardPaper: '#f4f4f5', cardInherit: false, cardRadius: 1, cardPadding: 14, cardTextScale: 1 } },
  // an 8-bit game
  { id: 'pixels', name: 'Пиксели', settings: { ...base, ...corners(0),
    animation: 'reveal', animVariant: 'eyelid', animDistance: 16, enterMs: 320, enterCurve: 'linear', exitMs: 240, exitCurve: 'linear', width: 480,
    padding: 18, gap: 16, corner: 'cut', cornersSoft: false, bgColor: '#1b1f4b', bgOpacity: 1, borderWidth: 4, borderColor: '#fff6d8',
    borderAlign: 'inside', shadow: false, underOn: true, underColor: '#0a0b1e', underX: 6, underY: 6, mediaRadius: 0, coverStyle: 'pixel',
    pixelSize: 12, lineHeight: 1.7, textColor: '#fff6d8', subColor: '#8fd3ff', accent: '#ffcf3f', tFont: 'Press Start 2P', titleSize: 16,
    tWeight: 400, tUpper: true, aFont: 'Press Start 2P', artistSize: 12, aUpper: true, progressStyle: 'segments', progressSize: 8,
    progressCaps: 'square', progressTrack: 0.2, progressGap: 6, idle: 'sway', idleAmp: 0.5, idleSpeed: 1.4, cardQR: 150, cardInk: '#0e0e10',
    cardPaper: '#f4f4f5', cardRadius: 1, cardPadding: 14, cardTextScale: 0.8 } },
  // a code editor window
  { id: 'code', name: 'Код', settings: { ...base, ...corners(12),
    animation: 'reveal', animVariant: 'wipe', animDistance: 16, enterMs: 450, enterCurve: 'out-quart', exitMs: 360, width: 490, padding: 16, padX: 20,
    gap: 16, accentBarW: 5, bgColor: '#1b1f2a', bgOpacity: 1, pattern: 'grid', patternColor: '#5b6b8c', patternOpacity: 0.12, patternSize: 14,
    borderWidth: 1, borderColor: '#3a4358', borderAlign: 'inside', shadowOpacity: 0.42, shadowY: 6, mediaSize: 68, mediaRadius: 10,
    textColor: '#ffcc66', subColor: '#8fd6e8', accent: '#87d96c', tFont: 'JetBrains Mono', titleSize: 21, aFont: 'JetBrains Mono', artistSize: 16,
    header: 'custom', headerText: '// сейчас играет', headerGap: 4, headerSource: 'custom', headerColor: '#8b96a8', headerSize: 13, hWeight: 400,
    hItalic: true, progressStyle: 'segments', progressSize: 5, progressCaps: 'square', progressTrack: 0.16, time: 'both', cardQR: 150,
    cardInk: '#0e0e10', cardPaper: '#f4f4f5', cardRadius: 12, cardTextScale: 1 } },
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
  // hasOwn: a name like «constructor» from a file is not a family
  const old = Object.hasOwn(LEGACY_ANIM, s.animation) && LEGACY_ANIM[s.animation];
  if (old) { s.animation = old[0]; s.animVariant = old[1]; return s; }
  if (!Object.hasOwn(window.TOAST_ANIMS, s.animation)) s.animation = 'slide';
  const fam = window.TOAST_ANIMS[s.animation];
  if (!Object.hasOwn(fam.variants, s.animVariant)) s.animVariant = Object.keys(fam.variants)[0];
  return s;
};
for (const p of window.TOAST_PRESETS) window.TOAST_MIGRATE(p.settings);
window.TOAST_DEFAULTS = window.TOAST_PRESETS[0].settings;
// What the streamer typed or uploaded stays over a change of template: the template says whether there is a label and a picture and how they
// look, not what is in them. A template of one's own that carries its own words or files brings them.
const TEMPLATE_WORDS = new Set(window.TOAST_PRESETS.map((p) => p.settings.headerText));
const ownWords = (t) => !!t && !TEMPLATE_WORDS.has(t);
window.TOAST_KEEP = (next, now) => {
  const s = { ...next };
  if (ownWords(now.headerText) && !ownWords(s.headerText)) {
    s.headerText = now.headerText;
    if (s.header !== 'none' && (now.header === 'custom' || now.header === 'none')) s.header = 'custom';
  }
  if (now.iconData && !s.iconData) {
    s.iconData = now.iconData;
    if (now.icon === 'custom' && now.media !== 'cover') Object.assign(s, { icon: 'custom', media: s.media === 'none' ? 'none' : 'icon' });
  }
  if (now.liveData && !s.liveData) {
    s.liveData = now.liveData;
    if (s.live !== 'none' && (now.live === 'custom' || now.live === 'none')) s.live = 'custom';
  }
  return s;
};
// for a template that leaves the computer: without them
window.TOAST_STRIP = (settings) => {
  const s = { ...settings }, d = window.TOAST_DEFAULTS;
  if (ownWords(s.headerText)) s.headerText = d.headerText;
  if (s.iconData) Object.assign(s, { iconData: '', icon: s.icon === 'custom' ? d.icon : s.icon });
  if (s.liveData) Object.assign(s, { liveData: '', live: s.live === 'custom' ? d.live : s.live });
  return s;
};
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
      out[k] = typeof v === 'number' && isFinite(v) && (!r || (v >= r[0] && v <= r[1]) || (v === 0 && SETTINGS[k].zeroOff)) ? v : d;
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
  if (out.bgShape !== 'ellipse') out.bgShape = 'circle'; // the one word that goes into CSS as written
  return window.TOAST_MIGRATE(out);
};
