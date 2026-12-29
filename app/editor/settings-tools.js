// ---- the journal: what server.ps1 and the toast in OBS did in the last 15 minutes
const J = { box: document.getElementById('journal'), list: document.getElementById('journal-list'), state: document.getElementById('journal-state'),
  data: null, filter: 'all', timer: 0 };
const VIEW_NAME = { hidden: 'скрыт', full: 'показан', mini: 'свёрнут', dim: 'притушен' };
const MODE_NAME = Object.fromEntries(Object.entries(SHOW_MODES).map(([k, v]) => [k, v.label.toLowerCase()]));
const clock = (t) => new Date(t).toLocaleTimeString('ru-RU', { hour12: false });
function journalState(d) {
  const src = `Версия ${d.version}. ` + (d.source === 'spicetify' ? 'Данные из Spotify через Spicetify. ' : 'Данные из Windows. ');
  return src + toastState(d);
}
function toastState(d) {
  if (d.toastAgoMs < 0) return 'Тост в OBS ещё не выходил на связь. Добавьте источник «Браузер» с адресом ' + location.origin + '/toast.html?only=toast';
  if (d.toastAgoMs > 6000) return `Тост не отвечает ${Math.round(d.toastAgoMs / 1000)} с: источник выключен, скрыт с «выключать, когда не виден» или OBS закрыт`;
  const t = d.toast || {};
  return [`Тост на связи: ${VIEW_NAME[t.view] || t.view}`, `режим «${MODE_NAME[t.mode] || t.mode}»`, t.pinned ? 'закреплён' : '',
    t.obs ? 'в OBS' : 'это вкладка браузера, не OBS', `скрипт горячих клавиш: ${t.script ? 'подключён' : 'нет'}`, t.scene ? `сцена «${t.scene}»` : '',
    t.live === true ? 'идёт эфир или запись' : t.live === false ? 'эфира нет' : '', d.card?.on ? 'карточка на экране' : ''].filter(Boolean).join(' · ');
}
function journalLines(d, filter = 'all') {
  return [...d.entries].sort((a, b) => a.t - b.t)
    .filter((e) => filter === 'all' || (filter === 'err' ? e.lvl !== 'info' : e.src === filter));
}
function journalText(d) {
  return `Журнал тоста, ${new Date(d.now).toLocaleString('ru-RU')}\n${journalState(d)}\n\n` +
    (d.problems && d.problems.length ? `Ошибки и предупреждения с запуска сервера:\n${d.problems.map((p) => `${clock(p.t)}  ×${p.count}  ${p.src}: ${p.msg}`).join('\n')}\n\n` : '') +
    (d.ads && d.ads.count ? `Реклам с запуска сервера: ${d.ads.count}. Последние:\n${[].concat(d.ads.last).join('\n')}\n\n` : '') +
    'Подробно за 15 минут:\n' +
    journalLines(d).map((e) => `${clock(e.t)}  ${e.src.padEnd(6)}  ${e.lvl === 'info' ? '' : e.lvl.toUpperCase() + ': '}${e.msg}`).join('\n');
}
function journalDraw() {
  const d = J.data;
  if (!d) return;
  J.state.textContent = journalState(d);
  const atEnd = J.list.scrollTop + J.list.clientHeight >= J.list.scrollHeight - 8;
  const rows = journalLines(d, J.filter);
  J.list.replaceChildren(...rows.map((e) => {
    const r = make('div', 'jrow ' + e.lvl);
    const src = make('span', 'jsrc'), msg = make('span', 'jmsg');
    src.textContent = e.src; msg.textContent = e.msg; // track titles and toast lines are text, never markup
    r.append(make('time', null, clock(e.t)), src, msg);
    return r;
  }));
  if (!rows.length) J.list.append(make('p', 'note', 'Пока пусто'));
  if (atEnd) J.list.scrollTop = J.list.scrollHeight; // stay at the newest line unless scrolled up
}
async function journalLoad() {
  try { J.data = await (await fetch('/api/log', { cache: 'no-store' })).json(); journalDraw(); }
  catch { J.state.textContent = 'Сервер не отвечает: OBS со скриптом tunatoast.lua запущен?'; }
}
document.getElementById('journal-open').onclick = () => {
  J.box.showModal();
  if (!SERVED) { J.state.textContent = 'Журнал ведёт сервер TunaToast: откройте настройки по адресу http://127.0.0.1:8787/'; return; }
  journalLoad();
  J.timer = setInterval(journalLoad, 2000);
};
J.box.addEventListener('close', () => clearInterval(J.timer));
document.getElementById('journal-close').onclick = () => J.box.close();
for (const b of J.box.querySelectorAll('.jfilter button')) b.onclick = () => {
  J.filter = b.dataset.f;
  for (const x of J.box.querySelectorAll('.jfilter button')) x.setAttribute('aria-pressed', x === b);
  journalDraw();
};
document.getElementById('journal-copy').onclick = async () => {
  if (!J.data) return;
  await navigator.clipboard.writeText(journalText(J.data));
  const b = document.getElementById('journal-copy');
  b.textContent = 'Скопировано';
  clearTimeout(b.resetTimer);
  b.resetTimer = setTimeout(() => { b.textContent = 'Скопировать'; }, 2500);
};
document.getElementById('journal-save').onclick = () => {
  if (!J.data) return;
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([journalText(J.data)], { type: 'text/plain;charset=utf-8' })),
    download: `toast-log-${new Date().toISOString().slice(0, 16).replace(':', '-')}.txt`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
};
document.getElementById('save').onclick = save;
document.getElementById('undo').onclick = () => stepHistory(UNDO, REDO);
document.getElementById('redo').onclick = () => stepHistory(REDO, UNDO);
addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyZ' || e.code === 'KeyY') && !e.target.closest?.('input, textarea, select, [contenteditable]')) { // a text field keeps its own undo
    e.preventDefault();
    if (conflict.open) return; // the draft is behind the dialog: it must not change unseen
    if (e.code === 'KeyY' || e.shiftKey) stepHistory(REDO, UNDO); else stepHistory(UNDO, REDO);
    return;
  }
  if (!(e.ctrlKey || e.metaKey) || e.code !== 'KeyS') return; // by the key, not the letter: the layout may be Russian
  e.preventDefault();
  const typing = document.activeElement;
  if (typing?.matches('input, textarea')) { typing.blur(); typing.focus(); } // a number or a colour being typed goes into the form first
  save();
});

// ---- hint bubbles: title="…" becomes a styled tip on hover and keyboard focus
{
  const tip = Object.assign(document.createElement('div'), { id: 'tip' });
  tip.setAttribute('role', 'tooltip');
  document.body.append(tip);
  let timer = 0, cur = null;
  const hide = () => { clearTimeout(timer); tip.classList.remove('on'); cur = null; };
  const show = (el) => {
    const text = el.dataset.tip;
    if (!text || el.matches('#repeatPreview[aria-busy]')) return;
    if (el === trackBtn && el.firstElementChild.scrollWidth <= el.firstElementChild.clientWidth) return;
    tip.textContent = ''; keys(tip, text);
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8));
    const below = r.top < h + 14;
    tip.style.left = left + 'px';
    tip.style.top = (below ? r.bottom + 6 : r.top - h - 6) + 'px';
    tip.classList.add('on');
  };
  const arm = (e, delay) => {
    const el = e.target.closest?.('[title], [data-tip]');
    if (!el || el === cur) return;
    if (el.title) { el.dataset.tip = el.title; if (!el.getAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', el.title); el.removeAttribute('title'); }
    hide(); cur = el;
    timer = setTimeout(() => show(el), delay);
  };
  document.addEventListener('mouseover', (e) => arm(e, tip.classList.contains('on') ? 0 : 120));
  let walked = false; // the last key was one that moves between controls
  addEventListener('keydown', (e) => { walked = e.key === 'Tab' || e.key.startsWith('Arrow'); }, true);
  document.addEventListener('focusin', (e) => { if (walked && e.target.matches?.(':focus-visible')) arm(e, 150); });
  for (const ev of ['mouseout', 'focusout', 'pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, hide, true);
  addEventListener('scroll', hide, true);
}
const srcPop = document.getElementById('srcpop'), srcBtn = document.getElementById('src-open');
const srcItems = () => [...srcPop.querySelectorAll('a[href], button')];
const srcToggle = (open = srcPop.hidden) => {
  srcPop.hidden = !open; srcBtn.setAttribute('aria-expanded', String(open));
  if (open) { sources(); (srcItems()[0] || srcPop).focus(); } // the toast's box follows the settings
};
srcPop.tabIndex = -1;
// the popover sits under «Подключить», so Tab goes through it from there and on to «Журнал»
srcBtn.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey && !srcPop.hidden && srcItems().length) { e.preventDefault(); srcItems()[0].focus(); } });
srcPop.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  const all = srcItems(), i = all.indexOf(e.target);
  if (e.shiftKey && i <= 0) { e.preventDefault(); srcBtn.focus(); }
  else if (!e.shiftKey && i === all.length - 1) { e.preventDefault(); srcToggle(false); document.getElementById('journal-open').focus(); }
});
srcBtn.onclick = () => srcToggle();
document.addEventListener('pointerdown', (e) => { if (!srcPop.hidden && !srcPop.contains(e.target) && !srcBtn.contains(e.target)) srcToggle(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !srcPop.hidden) { srcToggle(false); srcBtn.focus(); } });
const TOAST_URL = location.origin + '/toast.html';
const SRC_COPY = async (btn, text) => {
  const label = btn.querySelector('span'), was = label.textContent;
  try { await navigator.clipboard.writeText(text); btn.classList.add('done'); label.textContent = 'Скопировано'; }
  catch { label.textContent = 'Не вышло, выделите адрес вручную'; }
  setTimeout(() => { btn.classList.remove('done'); label.textContent = was; }, 1600);
};
function sources() {
  const box = document.getElementById('sources');
  box.innerHTML = '';
  if (!SERVED) {
    box.append(make('div', 'src', `<div class="body"><div class="name">Это файл, а не страница сервера</div><div class="how">Здесь только демо, OBS ваши настройки не увидит. Запустите OBS со скриптом tunatoast.lua (или start.cmd) и откройте <code class="url">http://127.0.0.1:8787/</code></div></div>`));
    return;
  }
  box.append(make('p', 'hint', 'Проще всего кнопкой: в OBS «Сервис → Скрипты», выберите tunatoast.lua и нажмите «Добавить тост в сцену» или «Добавить QR-карточку в сцену». Вручную, без скрипта:'));
  const list = [['TunaToast', 'Тост', '?only=toast'], ['TunaToast QR', 'QR-карточка', '?only=card']];
  for (const [name, what, q] of list) {
    const [w, h] = q.endsWith('card') ? CARD_BOX : toastBox(S);
    const url = TOAST_URL + q, drag = `${url}&layer-name=${encodeURIComponent(name)}&layer-width=${w}&layer-height=${h}`;
    const c = make('div', 'src', `<a class="tile" href="${drag}" draggable="true" title="Схватите и бросьте в окно сцены OBS: источник добавится сам, ${w} × ${h}">${svg('drag')}</a>
      <div class="body"><div class="name">${name} <small>${what}</small></div>
      <button type="button" class="url" title="Нажмите, чтобы скопировать адрес">${svg('copy')}<span>${url}</span></button>
      <div class="how">Перетащите плитку в сцену OBS или вставьте адрес в источник «Браузер», ${w} × ${h}.</div></div>`);
    c.querySelector('.tile').onclick = (e) => e.preventDefault(); // it is for dragging, not opening
    c.querySelector('.url').onclick = (e) => SRC_COPY(e.currentTarget, url);
    box.append(c);
  }
  box.append(make('p', 'hint', 'Положение источников меняется мышью в OBS. Пульт — Док-панели → Пользовательские док-панели браузера, адрес http://127.0.0.1:8787/dock. Горячие клавиши — в настройках OBS, поиск «TunaToast».'));
}
sources();

