// ---- load / save
let loaded = false;   // saving over settings that did not load would lose them
async function load() {
  let saved = null, text = '';
  try {
    if (SERVED) {
      const r = await fetch('/api/settings', { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      settingsRev = r.headers.get('X-Rev') || null;
      text = await r.text(); saved = JSON.parse(text);
    } else saved = JSON.parse(localStorage.getItem(STORE_KEY));
    loaded = true;
  } catch {
    if (SERVED) status('Настройки не загрузились. Нажмите «Применить в OBS», чтобы повторить чтение', true);
    else loaded = true; // nothing readable in this browser: start over
  }
  if (saved && Object.keys(saved).length) {
    // keep only keys the toast knows, so settings from older versions fall back to defaults
    S = { preset: typeof saved.preset === 'string' ? saved.preset : '', ...cleanSettings(saved) };
    refresh(); push();
    fromFile(saved, text); draftChanged();
  } else {
    usePreset(TOAST_PRESETS[0].id);
    // no settings yet: what is on air is the defaults, the very thing just put into the form
    if (SERVED && loaded) { confirmed = snap(); draftChanged(); }
  }
}

// What the form is based on and what is saved. settingsRev: the revision of the document the form grew from (null: unknown); a save over a
// newer one is refused. `confirmed`: the text last known to be on the server; the form is compared with it, not with the last attempt.
// The chain of saves stops (`stopped`) on a conflict or a lost answer: snapshots queued before are dropped (epoch) and nothing goes out until it is checked.
let settingsRev = null, confirmed = null, stopped = false, saveEpoch = 0, unknownBody = null; // unknownBody: sent, the answer lost
const snap = () => JSON.stringify(S, null, 2);
// a hand-edited file can hold a value out of the editor's range: the toast shows it, the form does not, so it is not saved until applied
const clamped = (saved) => { const air = TOAST_NORMALIZE(saved); return !!air && Object.keys(saved).some((k) => k in TOAST_DEFAULTS && String(air[k]) !== String(S[k])); };
// What goes on air with the press, against the last text known to be on the server (`confirmed`): the few settings that decide whether something shows at all or where
// the QR leads. No dialog: a line in the status. A colour or a font says nothing here. When the base is not known (a lost answer, a stopped chain, no server) it says so
// and compares nothing.
const QR_WHERE = (s) => {
  if (s.cardSource !== 'custom') return `Spotify (${{ track: 'трек', album: 'альбом', artist: 'исполнитель' }[s.cardSource] || s.cardSource})`;
  const i = toastQRInfo(s.cardLink);
  if (i.empty) return 'ссылки нет';
  if (i.tooLong) return 'ссылка не поместится';
  try { return new URL(toastQRText(s.cardLink)).host || 'не ссылка'; } catch { return 'не ссылка'; }
};
const quietList = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean).join(', ') || 'нет';
function onAirDiff() {
  if (!SERVED || confirmed === null || unknownBody !== null || stopped) return null; // the base is not known
  let B;
  try { B = TOAST_NORMALIZE(JSON.parse(confirmed)); } catch { return null; } // a hand-edited file holds only some keys
  const out = [];
  if (!!B.hideAds !== !!S.hideAds) out.push(`реклама Spotify: ${S.hideAds ? 'не показывать' : 'показывать'}`);
  if (quietList(B.quietScenes) !== quietList(S.quietScenes)) out.push(`тихие сцены: ${quietList(B.quietScenes)} → ${quietList(S.quietScenes)}`);
  const was = QR_WHERE(B), now = QR_WHERE(S);
  if (was !== now) out.push(`QR ведёт: ${was} → ${now}`);
  else if (S.cardSource === 'custom' && B.cardSource === 'custom' && toastQRText(B.cardLink) !== toastQRText(S.cardLink)) out.push('Изменится ссылка QR на ' + now);
  return out;
}
// numbers of the file that neither the toast nor the form takes as written
function outOfRange(saved) {
  const off = Object.keys(TOAST_RANGES).filter((k) => typeof saved[k] === 'number' && saved[k] !== S[k]);
  if (!off.length) return '';
  const k = off[0], seen = new Set();
  let label = k;
  (function walk(x) {
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x.key === k && x.label) label = x.label;
    Object.values(x).forEach(walk);
  })([SECTIONS, STEPS]);
  return `В файле значение вне пределов: «${label}» ${saved[k]}${off.length > 1 ? ` и ещё ${off.length - 1}` : ''}. «Применить» заменит на ${S[k]}`;
}
let fileNote = null; // { text, snap }: said instead of «не сохранено» while the form is as it was read
function fromFile(saved, text) {
  const note = outOfRange(saved);
  fileNote = note ? { text: note, snap: snap() } : null;
  confirmed = note || clamped(saved) ? text : snap();
}
function draftChanged() {
  dirty = stopped || snap() !== confirmed;
  if (!loaded && SERVED) return status('Настройки не загрузились. Нажмите «Применить в OBS», чтобы проверить сервер. Черновик останется здесь.', true);
  if (dirty && !stopped && fileNote?.snap === snap()) return status(fileNote.text, false, 'Значение вне пределов');
  status(dirty ? dirtyStatus() + (stopped ? '. Отправка остановлена до проверки сервера' : '') : '', stopped);
}
function dirtyStatus() {
  const base = 'Есть несохранённые изменения';
  if (!SERVED) return base;
  const d = onAirDiff();
  if (d === null) return base + '. Что сейчас в OBS, неизвестно';
  return d.length ? `${base}. В эфире изменится: ${d.join('; ')}` : base;
}
const settingsHeaders = () => (settingsRev ? { 'Content-Type': 'application/json', 'X-Rev': settingsRev } : { 'Content-Type': 'application/json' });
function markSaved(body, rev) { // the server holds `body`
  confirmed = body; if (rev !== undefined) settingsRev = rev || null;
  stopped = false;
  dirty = snap() !== body;
  status(dirty ? dirtyStatus() : 'Сохранено, тост в OBS обновится сам');
}
function halt(lost = null) { stopped = true; saveEpoch++; unknownBody = lost; }
// the stopped chain: look at what the server holds. Returns true when the pressed snapshot still has to be sent
async function reconcile(body) {
  let r, text;
  try { r = await fetch('/api/settings', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); text = await r.text(); }
  catch (e) { status('Неизвестно, записалось ли: ' + why(e) + '. Нажмите «Применить в OBS» ещё раз', true, 'Повторите «Применить»'); return false; }
  const rev = r.headers.get('X-Rev') || null;
  if (text === body) { unknownBody = null; markSaved(body, rev); return false; } // the write did happen, only its answer was lost
  if (unknownBody !== null && text === unknownBody) { // the lost write did happen; the pressed snapshot is newer than it
    confirmed = unknownBody; settingsRev = rev; unknownBody = null; stopped = false; return true;
  }
  if (rev && rev === settingsRev) { stopped = false; return true; } // nothing was written
  showConflict(); return false;
}
async function saveNow(body, epoch) {
  if (asleep) return;
  if (epoch !== saveEpoch) return; // the chain stopped after this press
  try {
    if (SERVED) {
      if (!loaded) {
        const check = await fetch('/api/settings', { cache: 'no-store' });
        if (!check.ok || !check.headers.get('X-Rev')) throw new Error(check.status);
        const saved = await check.json();
        if (Object.keys(saved).length) { halt(); showConflict(); return; }
        settingsRev = check.headers.get('X-Rev');
        loaded = true;
      }
      if (stopped && !(await reconcile(body))) return;
      if (body === confirmed) { markSaved(body); return; }
      let r;
      try { r = await fetch('/api/settings', { method: 'POST', headers: settingsHeaders(), body }); }
      catch (e) {
        halt(body);
        status('Проверяем, применились ли настройки…');
        if (await reconcile(body)) {
          unknownBody = null;
          status('Сервер не получил изменения. Нажмите «Применить в OBS» ещё раз', true, 'Повторите «Применить»');
        }
        return;
      }
      if (r.status === 409) { halt(body); if (await reconcile(body)) showConflict(); return; } // may be the browser's own repeat of a write that landed: look first
      if (!r.ok) throw new Error(r.status);
      markSaved(body, r.headers.get('X-Rev')); // edited while the request was on its way: that part is not saved yet
    } else {
      localStorage.setItem(STORE_KEY, body);
      confirmed = body; dirty = false;
      status('Сохранено только в этом браузере, OBS этого не увидит: откройте настройки по адресу http://127.0.0.1:8787/', true);
    }
  } catch (e) { status('Не сохранилось: ' + why(e), true); }
}
// one save at a time, one press = the snapshot of that moment: two at once carry the same revision and the second would be refused as stale
let saving = Promise.resolve();
const save = () => {
  lastSet = { keys: '', at: 0 };
  const body = snap(), epoch = saveEpoch;
  return (saving = saving.then(async () => {
    const version = statusVersion;
    const timer = setTimeout(() => { if (version === statusVersion) status('Применяем…'); }, 250);
    try { await saveNow(body, epoch); } finally { clearTimeout(timer); }
  }));
};

// ---- the settings were changed elsewhere: the draft stays here, a copy can be taken, the fresh version loaded, or the draft put over it
const draftCopy = () => JSON.stringify({ format: 'tunatoast-draft', v: 1, note: 'Личная копия несохранённых настроек. Это не шаблон: в «Импорт» шаблонов она не подходит', settings: S }, null, 1);
async function takeFresh() { // the other window's settings replace the form; the draft is gone unless a copy was taken
  try {
    const r = await fetch('/api/settings', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const rev = r.headers.get('X-Rev') || null, text = await r.text(), saved = JSON.parse(text);
    S = { preset: typeof saved.preset === 'string' ? saved.preset : '', ...cleanSettings(saved) };
    UNDO.length = 0; REDO.length = 0; updateUndoBtns();
    refresh(); push();
    loaded = true; settingsRev = rev; fromFile(saved, text); unknownBody = null; stopped = false; dirty = false;
    status('Загружена свежая версия настроек');
    if (confirmed !== snap()) draftChanged();
    return true;
  } catch (e) { status('Свежая версия не загрузилась: ' + why(e), true); return false; }
}
function putOver() { // the draft over the other window's settings, on the owner's word: the form as it was at the click
  lastSet = { keys: '', at: 0 };
  const body = snap(), epoch = saveEpoch;
  return (saving = saving.then(async () => {
    try {
      const r = await fetch('/api/settings', { cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      confirmed = await r.text(); loaded = true; settingsRev = r.headers.get('X-Rev') || null; unknownBody = null; stopped = false;
    } catch (e) { status('Не получилось: ' + why(e), true); return; }
    await saveNow(body, epoch);
  }));
}
const conflict = make('dialog', 'conflict');
conflict.setAttribute('aria-labelledby', 'conflict-title');
conflict.innerHTML = `<h2 id="conflict-title">Настройки изменились в другом окне</h2>
  <p>Сохранение отменено: иначе чужие правки затрутся. Ваши правки остались в редакторе.</p>
  <div class="cact"><button type="button" id="c-copy" aria-describedby="h-copy">Скачать мою копию</button><span id="h-copy">Ваши правки сохранятся в личный файл (это не шаблон). Настройки не изменятся.</span>
  <button type="button" autofocus id="c-later" aria-describedby="h-later">Решу позже</button><span id="h-later">Правки останутся в этом редакторе, сохранённое не изменится.</span></div>
  <div class="cact danger"><button type="button" id="c-fresh" aria-describedby="h-fresh">Взять свежую версию</button><span id="h-fresh">В редакторе и на сервере останется версия из другого окна. Ваши правки пропадут.</span>
  <button type="button" id="c-over" aria-describedby="h-over">Заменить своими</button><span id="h-over">На сервере и в OBS останутся ваши настройки. Правки из другого окна пропадут.</span></div>`;
document.body.append(conflict);
// while another tab has the control the dialog is put away (a modal would block that screen); the draft stays in S
let conflictWaits = false, conflictFocus = null;
function showConflict() {
  status(loaded ? 'Настройки изменились в другом окне. Сохранение отменено: ваши правки остались здесь'
    : 'Настройки найдены. Выберите версию перед сохранением. Черновик остался здесь.', true);
  if (asleep) { conflictWaits = true; return; }
  conflict.querySelector('h2').textContent = loaded ? 'Настройки изменились в другом окне' : 'На сервере уже есть настройки';
  if (!conflict.open) conflict.showModal();
}
conflict.querySelector('#c-copy').onclick = () => download(draftCopy(), 'tunatoast-draft-' + new Date().toISOString().slice(0, 16).replace(':', '-'));
conflict.querySelector('#c-fresh').onclick = async () => { if (await takeFresh()) conflict.close(); };
conflict.querySelector('#c-over').onclick = async () => { conflict.close(); await putOver(); };
conflict.querySelector('#c-later').onclick = () => conflict.close();

