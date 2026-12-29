// ---- «Сообщить разработчику»: what is needed to see the same thing, in one zip the person hands over. Nothing is sent from here:
// «Открыть GitHub» opens a new issue with the words in it, and the person drags the file there.
(() => {
  const $r = (id) => document.getElementById('report-' + id);
  const box = document.getElementById('report');
  // Where «Отправить» posts the zip. Empty until publication: the window then has no such button and nothing leaves the computer
  // (like UPDATE_REPO). The receiver answers 2xx and allows this origin and `Content-Type: application/zip` (CORS with preflight).
  // Sent only on the press, never by itself.
  const REPORT_URL = '';
  const PRIVATE = ['quietScenes', 'cardLink', 'cardTitle', 'cardText', 'headerText'];
  const BUILTIN = new Set(TOAST_PRESETS.flatMap((p) => PRIVATE.map((k) => p.settings[k]))); // the templates' own texts are nobody's secret
  // log and saved: what the server said when the window was opened; asked resolves when both are in. The words and the picture stay
  // over a close: Escape by mistake must not lose them. After a saved file the next opening starts clean
  let shot = null, log = null, saved = null, asked = null, done = false, busy = false;

  // the person's own words in the settings and their pictures
  const clean = (s) => s && Object.fromEntries(Object.entries(s).map(([k, v]) => [k,
    typeof v === 'string' && v.startsWith('data:') ? `(картинка, ${Math.round(v.length / 1365)} КБ)`
      : PRIVATE.includes(k) && v && !BUILTIN.has(v) ? `(скрыто, знаков: ${String(v).length})` : v]));
  // the journal names tracks, scenes, links and folders: those parts go, the rest of each line stays
  const scrub = (text) => text
    .replace(/(трек: ).*?( \(\d+:\d\d\))?$/gm, '$1…$2')
    .replace(/(реклама: ).*$/gm, '$1…')
    .replace(/(сцена: ).*?( \([^()]*\))?$/gm, '$1…$2')
    .replace(/(сцена «).*»/g, '$1…»') // to the last quote on the line: a scene name may have its own
    .replace(/https?:\/\/(?!127\.0\.0\.1)[^\s"'»]+/g, 'https://…')
    .replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/\r\n"']+/g, '$1…')
    .replace(/(?:\b[A-Za-z]:\\+|\\\\)(?:[^\\/:*?"<>|\r\n]+\\+)*|\b[A-Za-z]:\/+(?:[^\\/:*?"<>|\r\n]+\/+)*/g, '…\\'); // of a path only the file's name stays

  function text() {
    const keep = $r('keep').checked, sys = log?.system;
    const d = log && !keep ? { ...log, toast: log.toast && { ...log.toast, scene: log.toast.scene && '…' }, ads: log.ads && { ...log.ads, last: [] } } : log;
    const rest = [
      '== Версии',
      `TunaToast ${log?.version || '?'}${sys ? `, Windows ${sys.os}, PowerShell ${sys.ps}` : ''}`,
      `Редактор: ${navigator.userAgent}`,
      `Окно ${innerWidth}×${innerHeight}, масштаб ${devicePixelRatio}`,
      ...(sys ? ['К серверу обращались:', ...new Set(sys.clients)] : []),
      '', '== Журнал', d ? journalText(d) : 'Сервер не ответил, журнала нет.',
      ...(sys?.errors?.length ? ['', '== Ошибки запуска сервера', ...sys.errors.filter((line) => line.trim())] : []),
    ].join('\n');
    return `Отчёт TunaToast, ${new Date().toLocaleString('ru-RU')}\n\n== Что случилось\n${$r('what').value.trim() || '(не написано)'}\n\n${keep ? rest : scrub(rest)}\n`;
  }
  function settings() {
    const as = $r('keep').checked ? (s) => s : clean;
    return JSON.stringify({ unsaved: dirty, form: as(S), saved: as(saved) }, null, 2);
  }
  const shotName = () => `screenshot.${shot.type.split('/')[1].replace(/\W.*/, '')}`;
  const preview = () => {
    $r('files').textContent = ['report.txt', 'settings.json', ...(shot ? [shotName()] : [])].join(', ');
    if ($r('preview').closest('details').open) $r('preview').textContent = `${text()}\n== settings.json\n${settings()}`;
  };

  // a zip with the files stored as they are
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = (bytes) => { let c = -1; for (const x of bytes) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  function zip(files) {
    const u16 = (n) => [n & 255, (n >>> 8) & 255], u32 = (n) => [...u16(n), ...u16(n >>> 16)];
    const parts = [], dir = [];
    let at = 0;
    for (const [name, data] of files) {
      const nm = new TextEncoder().encode(name);
      const head = [...u16(20), ...u16(0x800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc32(data)), ...u32(data.length), ...u32(data.length), ...u16(nm.length), ...u16(0)];
      parts.push(new Uint8Array([...u32(0x04034b50), ...head]), nm, data);
      dir.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...head, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(at)]), nm);
      at += 30 + nm.length + data.length;
    }
    const size = dir.reduce((n, x) => n + x.length, 0);
    const end = new Uint8Array([...u32(0x06054b50), ...u32(0), ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(at), ...u16(0)]);
    return new Blob([...parts, ...dir, end], { type: 'application/zip' });
  }

  const say = (words) => { $r('shot-state').textContent = words; };
  function picture(file) {
    shot = file;
    URL.revokeObjectURL($r('img').src);
    if (file) $r('img').src = URL.createObjectURL(file); else $r('img').removeAttribute('src');
    $r('full').hidden = !file;
    $r('empty').hidden = !!file;
    $r('shot').classList.toggle('has', !!file);
    zoom(false); say(''); preview();
  }
  function zoom(on) {
    $r('shot').classList.toggle('big', on);
    $r('zoom').setAttribute('aria-expanded', String(on));
    $r('zoom').dataset.tip = on ? 'Уменьшить' : 'Увеличить'; // the hint bubble has taken the title
    $r('zoom').setAttribute('aria-label', `${$r('zoom').dataset.tip} снимок`);
    $r('zoom').removeAttribute('title');
  }
  const image = (files) => [...files].find((f) => f.type.startsWith('image/'));
  const take = (files) => { if (image(files)) picture(image(files)); else if (files.length) say('Это не картинка: приложить можно только снимок.'); };

  // one frame of this very tab: the browser asks once, the window steps out of the picture meanwhile
  async function snap() {
    say('');
    let stream;
    try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { width: { ideal: 4096 }, height: { ideal: 4096 } }, preferCurrentTab: true, selfBrowserSurface: 'include' }); } // unasked, it may hand over a shrunk frame
    catch (e) { say(e.name === 'NotAllowedError' ? 'Снимка нет: доступ не дан. Можно вставить свой.' : 'Браузер не смог сделать снимок. Вставьте свой.'); return; }
    busy = true;
    box.close();
    let frame = null;
    try {
      const video = Object.assign(document.createElement('video'), { muted: true, srcObject: stream });
      await video.play();
      await new Promise((r) => setTimeout(r, 500)); // until the frames are without the window
      const canvas = Object.assign(document.createElement('canvas'), { width: video.videoWidth, height: video.videoHeight });
      canvas.getContext('2d').drawImage(video, 0, 0);
      frame = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    } catch { /* said below */ } finally {
      stream.getTracks().forEach((t) => t.stop());
      busy = false;
      box.showModal();
    }
    if (frame) { picture(frame); $r('drop').focus(); } else say('Браузер не смог сделать снимок. Вставьте свой.');
  }

  function view(isDone) {
    box.style.minHeight = isDone ? `${box.offsetHeight}px` : ''; // the window keeps its size, its head and buttons their place
    $r('form').hidden = $r('ask').hidden = isDone;
    $r('saved').hidden = $r('after').hidden = !isDone;
  }
  const ask = async (url) => { try { const r = await fetch(url, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; } };
  async function open() {
    if (box.open || busy) return;
    if (done) { $r('what').value = ''; $r('keep').checked = false; picture(null); done = false; }
    if (!busy) fail('');
    view(false);
    box.showModal();
    $r('what').focus();
    asked = (SERVED ? Promise.all([ask('/api/log'), ask('/api/settings')]) : Promise.resolve([null, null]))
      .then((got) => { [log, saved] = got; $r('offline').hidden = !!log; preview(); });
  }

  async function build() {
    await asked; // a quick press must not make a file without the journal
    const enc = new TextEncoder();
    const files = [['report.txt', enc.encode(text())], ['settings.json', enc.encode(settings())]];
    if (shot) files.push([shotName(), new Uint8Array(await shot.arrayBuffer())]);
    const now = new Date(), two = (n) => String(n).padStart(2, '0');
    const name = `tunatoast-report-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}.zip`;
    return { name, blob: zip(files) };
  }
  // one at a time: makes the zip, hands it over, and says where it went
  const fail = (words, warn = false) => { $r('fail').textContent = words; $r('fail').classList.toggle('warn', warn); };
  async function finish(hand, title, where) {
    if (busy || $r('form').hidden) return;
    busy = true;
    $r('save').disabled = $r('send').disabled = true;
    fail('');
    try {
      const file = await build();
      await hand(file);
      $r('name').textContent = file.name;
      $r('saved-title').textContent = title;
      $r('where').textContent = where;
      done = true;
      view(true);
      $r('saved-title').focus();
    } finally { busy = false; $r('save').disabled = $r('send').disabled = false; }
  }
  // a new issue with the words filled in. The address has room for about 8000 characters, a Russian letter takes six
  function issue(file) {
    const words = $r('what').value.trim(), short = [...words].slice(0, 700).join('');
    const body = `${short}${short === words ? '' : '… (целиком в файле)'}\n\nTunaToast ${log?.version || '?'}\n\nПеретащите сюда файл ${file}`;
    return `https://github.com/${UPDATE_REPO}/issues/new?${new URLSearchParams({ title: [...words.split('\n')[0]].slice(0, 70).join(''), body })}`;
  }
  const save = () => finish(({ name, blob }) => {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
    box.append(a); a.click(); a.remove(); // inside the window: outside it everything is inert
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    if (UPDATE_REPO) { $r('github').href = issue(name); $r('issue').hidden = false; }
  }, 'Файл готов', UPDATE_REPO ? 'Обычно он в «Загрузках». Перетащите его в сообщение на GitHub.' : 'Обычно он в «Загрузках». Передайте его разработчику.');
  const send = () => finish(async ({ blob }) => {
    fail('Отправляю…');
    $r('issue').hidden = true;
    const r = await fetch(REPORT_URL, { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: blob, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    fail('');
  }, 'Отправлено', 'Отчёт ушёл разработчику.').catch(() => fail('Не отправилось. Сохраните файл и передайте его сами.', true));

  $r('open').onclick = open;
  addEventListener('keydown', (e) => { if (e.code === 'F8') { e.preventDefault(); open(); } });
  box.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || !['Enter', 'NumpadEnter', 'KeyS'].includes(e.code)) return;
    e.preventDefault(); e.stopPropagation(); // Ctrl+S here means this file, not «Применить в OBS» behind the window
    if (REPORT_URL && e.code !== 'KeyS') send(); else save();
  });
  box.addEventListener('paste', (e) => { if (image(e.clipboardData.files) && !$r('form').hidden) { e.preventDefault(); take(e.clipboardData.files); } });
  const over = (on) => $r('shot').classList.toggle('over', on);
  box.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); over(true); } });
  box.addEventListener('dragleave', (e) => { if (!box.contains(e.relatedTarget)) over(false); });
  box.addEventListener('drop', (e) => { if (e.dataTransfer.files.length) { e.preventDefault(); over(false); if (!$r('form').hidden) take(e.dataTransfer.files); } });
  $r('snap').hidden = !navigator.mediaDevices?.getDisplayMedia;
  $r('snap').onclick = snap;
  $r('zoom').onclick = () => zoom(!$r('shot').classList.contains('big'));
  $r('pick').onclick = () => $r('file').click();
  $r('file').onchange = () => { take($r('file').files); $r('file').value = ''; };
  $r('drop').onclick = () => { picture(null); $r($r('snap').hidden ? 'pick' : 'snap').focus(); };
  for (const id of ['x', 'close', 'ok']) $r(id).onclick = () => box.close();
  $r('back').onclick = () => { done = false; view(false); $r('what').focus(); };
  $r('save').onclick = save;
  if (REPORT_URL) {
    $r('send').hidden = false;
    $r('send').onclick = send;
    $r('save').className = 'ghost';
    $r('close').hidden = true; // three buttons do not fit in a line; the cross and Escape close it
    $r('enter').textContent = 'отправить';
    $r('about').textContent = 'Соберу один файл с настройками и журналом. Разработчику он уйдёт только по кнопке «Отправить».';
  }
  $r('keep').onchange = preview;
  $r('what').oninput = preview;
  $r('preview').closest('details').ontoggle = preview;
})();
