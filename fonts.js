// Fonts for the toast. g: Google Fonts axis spec ('' = the default weight only), absent = installed on
// Windows. Every Google font here has Cyrillic.
window.TOAST_FONTS = [
  ['Системные Windows', [
    { name: 'Segoe UI' }, { name: 'Arial' }, { name: 'Arial Black' }, { name: 'Impact' },
    { name: 'Trebuchet MS' }, { name: 'Georgia' }, { name: 'Consolas' }, { name: 'Comic Sans MS' },
  ]],
  ['Гротески', [
    { name: 'Montserrat', g: 'ital,wght@0,100..900;1,100..900' },
    { name: 'Rubik', g: 'ital,wght@0,300..900;1,300..900' },
    { name: 'Manrope', g: 'wght@200..800' },
    { name: 'Golos Text', g: 'wght@400..900' },
    { name: 'Onest', g: 'wght@100..900' },
    { name: 'Exo 2', g: 'ital,wght@0,100..900;1,100..900' },
    { name: 'Ubuntu', g: 'ital,wght@0,400;0,700;1,400;1,700' },
    { name: 'Oswald', g: 'wght@200..700' },
    { name: 'Jura', g: 'wght@300..700' },
    { name: 'Comfortaa', g: 'wght@300..700' },
  ]],
  ['Акцидентные', [
    { name: 'Unbounded', g: 'wght@200..900' },
    { name: 'Russo One', g: '' },
    { name: 'Dela Gothic One', g: '' },
    { name: 'Rubik Mono One', g: '' },
    { name: 'Days One', g: '' },
    { name: 'Tektur', g: 'wght@400..900' },
    { name: 'Rubik Glitch', g: '' },
    { name: 'Press Start 2P', g: '' },
  ]],
  ['Моноширинные', [
    { name: 'JetBrains Mono', g: 'ital,wght@0,100..800;1,100..800' },
  ]],
  ['С засечками', [
    { name: 'Playfair Display', g: 'ital,wght@0,400..900;1,400..900' },
    { name: 'PT Serif', g: 'ital,wght@0,400;0,700;1,400;1,700' },
  ]],
  ['Рукописные', [
    { name: 'Caveat', g: 'wght@400..700' },
    { name: 'Lobster', g: '' },
    { name: 'Pacifico', g: '' },
  ]],
];

// Adds the stylesheet of a Google font once; one link per font, so a bad one breaks only itself.
window.loadToastFont = (name) => {
  const f = TOAST_FONTS.flatMap(([, list]) => list).find((x) => x.name === name);
  if (!f || f.g === undefined || document.querySelector(`link[data-font="${name}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.dataset.font = name;
  const query = `family=${name.replace(/ /g, '+')}${f.g ? ':' + f.g : ''}&display=swap`;
  // through server.ps1, which keeps a copy on disk; straight from Google when opened as a file
  link.href = location.protocol.startsWith('http') ? '/fonts/css?' + query : 'https://fonts.googleapis.com/css2?' + query;
  link.onerror = () => { if (!link.href.startsWith('https://fonts.googleapis')) link.href = 'https://fonts.googleapis.com/css2?' + query; };
  document.head.append(link);
};
