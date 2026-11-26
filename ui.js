/* =====================================================================
   ui.js — ОБЩИЙ ИНТЕРФЕЙС: верхняя панель, вкладка «Добыча» (клик, вылетающие цифры, индикатор серии),
   переключение нижних вкладок, вкладка «Настройки» (звуковые эффекты, фоновая музыка, две громкости,
   экспорт / импорт / сброс, статистика), всплывающие уведомления (toast).
   Подключается ПОСЛЕ audio.js, ПЕРЕД ui_tabs.js. Всегда обращается к SC.state (не копирует ссылку).
   Вкладки «Улучшения» и «Престиж» рисует ui_tabs.js, вкладку «Достижения» — achievements.js:
   они грузятся позже, поэтому их функции (renderUpgrades, renderPrestige, updateUpgradeUI,
   updatePrestigeUI, renderAchievements) здесь вызываются через SC.
   v0.8.0: серия кликов (comboHit, индикатор), ползунок громкости музыки.
   v0.8.1: «Эврика» удалена из doClick (остался только крит навыка «Удачный клик»).
   v0.8.2: в статистике настроек — строка «Перерождений совершено» (stResets).
   ===================================================================== */
(function(){
'use strict';
if (!window.SC || !SC.ready) return;

const {
  $, GAME_VERSION, SAVE_VERSION, SKILL_DEFS,
  save, backup, exportCode, parseSaveCode, freshState,
  getManualClickPower, getCritChance, getPerSecond, addKnowledge, fmt, fmtTime,
  comboHit, getComboStreak, getComboMult, getComboMax,
  applyVolume, applyMusicVolume, playTap, playCrit, playUi
} = SC;

/* =====================================================================
   7. ИНТЕРФЕЙС: ОБЩЕЕ
   ===================================================================== */
const fx = $('fx');
const brainBtn = $('brainBtn');
const comboEl = $('comboBadge'), cbMult = $('cbMult'), cbInfo = $('cbInfo'), cbFill = $('cbFill');
let activeTab = 'mine';
let toastTimer = null;
let flip = 1;
let comboOn = false, comboW = '';

brainBtn.innerHTML = '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + window.BRAIN_SHAPES + '</svg>';

function setText(el, t){ if (el && el.textContent !== t) el.textContent = t; }

function toast(msg){
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function updateHUD(){
  setText($('resKnowledge'), fmt(Math.floor(SC.state.res.knowledge)));
  setText($('resClick'), '+' + fmt(getManualClickPower()));
  setText($('resSec'), fmt(getPerSecond()));
  setText($('mineSub'), 'Кликов: ' + fmt(SC.state.stats.clicks));
  SC.updateUpgradeUI();      // ui_tabs.js (подключается после ui.js, поэтому вызов через SC)
  SC.updatePrestigeUI();
  updateComboUI();
}

/* Индикатор серии кликов рядом с нейроядром (левый верхний угол «Добычи»): множитель, длина серии, максимум и полоска времени до обрыва.
   Показывается только при купленной механике и живой серии. При обрыве серии «за клик» в верхней панели возвращается к обычному значению. */
function updateComboUI(){
  if (!comboEl) return;
  const s = getComboStreak();
  if (s > 0) {
    const mult = getComboMult(), mx = getComboMax();
    const win = (SC.MECH_DEFS.combo && SC.MECH_DEFS.combo.window) || 0.8;
    const left = Math.max(0, Math.min(1, 1 - (Date.now() - SC.temp.combo.last) / 1000 / win));
    if (!comboOn) { comboOn = true; comboEl.classList.add('show'); }
    setText(cbMult, '×' + (Math.round(mult * 100) / 100));
    setText(cbInfo, s + ' кл. · макс ×' + (Math.round(mx * 100) / 100));
    comboEl.classList.toggle('max', mult >= mx);
    const w = (left * 100).toFixed(0) + '%';
    if (w !== comboW) { comboW = w; cbFill.style.width = w; }
  } else if (comboOn) {
    comboOn = false; comboW = '';
    comboEl.classList.remove('show', 'max');
    setText($('resClick'), '+' + fmt(getManualClickPower()));
  }
}

/* ---------- Вкладка «Настройки», общий рендер, переключение вкладок ---------- */
function renderStats(){
  $('stClicks').textContent = fmt(SC.state.stats.clicks);
  $('stTotal').textContent = fmt(SC.state.stats.totalKnowledge);
  $('stTime').textContent = fmtTime(SC.state.stats.playTime);
  if ($('stResets')) $('stResets').textContent = fmt(SC.state.prestige.resets);   // Перерождений совершено (prestige.resets)
}

function renderSettings(){
  $('soundSwitch').setAttribute('aria-checked', String(!!SC.state.settings.sound));
  if ($('musicSwitch')) $('musicSwitch').setAttribute('aria-checked', String(!!SC.state.settings.music));
  $('volume').value = SC.state.settings.volume;
  setText($('volVal'), Math.round(SC.state.settings.volume * 100) + '%');
  if ($('musicVolume')) {
    $('musicVolume').value = SC.state.settings.musicVolume;
    setText($('musicVolVal'), Math.round(SC.state.settings.musicVolume * 100) + '%');
  }
  $('verInfo').textContent = 'Версия игры ' + GAME_VERSION + ' · формат сохранения ' + SAVE_VERSION;
  renderStats();
}

function renderAll(){
  applyVolume();
  applyMusicVolume();         // audio.js: громкость музыки нового state (импорт / сброс)
  if (SC.syncMusic) SC.syncMusic();   // audio.js: музыка по настройке нового state (импорт / сброс)
  SC.renderUpgrades();       // ui_tabs.js
  SC.renderPrestige();       // ui_tabs.js
  if (SC.renderAchievements) SC.renderAchievements();   // achievements.js
  if (SC.renderExams) SC.renderExams();                 // exams.js: герои и окно экзаменов
  updateHUD();
  renderSettings();
}

function setTab(name){
  activeTab = name;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + name));
  document.querySelectorAll('#nav button').forEach(b => {
    const on = b.dataset.tab === name;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  if (name === 'settings') renderSettings();
  if (name === 'prestige') SC.renderPrestige();
  if (name === 'upgrades') SC.renderUpgrades();
  if (name === 'achievements' && SC.renderAchievements) SC.renderAchievements();
  if (name === 'mine' && SC.updateExamUI) SC.updateExamUI();
}

/* ---------- Экспорт / импорт / сброс (кнопки вкладки «Настройки») ---------- */
async function copyText(text){
  try { await navigator.clipboard.writeText(text); return true; }
  catch(e){
    try {
      const ta = $('saveBox');
      ta.value = text; ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
      return document.execCommand('copy');
    } catch(e2){ return false; }
  }
}
async function doExport(){
  save();
  const code = exportCode();
  $('saveBox').value = code;
  const ok = await copyText(code);
  toast(ok ? 'Код сохранения скопирован ✓' : 'Скопируй код из поля вручную');
}
async function doImport(){
  const box = $('saveBox');
  let text = box.value.trim();
  if (!text && navigator.clipboard && navigator.clipboard.readText) {
    try { text = (await navigator.clipboard.readText()).trim(); box.value = text; } catch(e){}
  }
  if (!text) { toast('Вставь код сохранения в поле'); return; }
  try {
    const next = parseSaveCode(text);
    if (!confirm('Заменить текущий прогресс импортированным сохранением?')) return;
    backup();
    SC.state = next;
    save();
    renderAll();
    toast('Сохранение загружено ✓');
  } catch(e){
    toast('Неверный код сохранения');
  }
}
function doReset(){
  if (!confirm('Сбросить весь прогресс, включая Озарения и навыки? Это действие нельзя отменить.')) return;
  backup();
  SC.state = freshState();
  save();
  renderAll();
  toast('Прогресс сброшен');
}

/* =====================================================================
   8. КЛИК
   ===================================================================== */
function spawnFloat(x, y, text, crit){
  const el = document.createElement('div');
  el.className = 'float';
  el.textContent = text;
  if (crit) { el.style.fontSize = '36px'; el.style.color = '#f2a93b'; }   // крит — янтарный, крупнее
  el.style.left = (x + (Math.random() * 40 - 20)) + 'px';
  el.style.top  = (y - 30) + 'px';
  el.style.setProperty('--dx', (Math.random() * 80 - 40) + 'px');
  el.addEventListener('animationend', () => el.remove());
  fx.appendChild(el);
  while (fx.childElementCount > 40) fx.firstElementChild.remove();
}

function squish(){
  if (!brainBtn.animate) return;
  flip = -flip;
  brainBtn.animate(
    [{ transform: 'scale(1)' },
     { transform: 'scale(.9) rotate(' + (1.8 * flip) + 'deg)' },
     { transform: 'scale(1)' }],
    { duration: 130, easing: 'ease-out' }
  );
}

function doClick(x, y){
  comboHit();                       // серия кликов: регистрируем клик ДО расчёта силы (множитель включает этот клик)
  let p = getManualClickPower();    // с учётом «Гиперфокуса», серии и «Резонанса»
  let crit = false;
  const cc = getCritChance();
  if (cc > 0 && Math.random() < cc) { p *= SKILL_DEFS.crit.critMult; crit = true; }   // крит навыка «Удачный клик»
  addKnowledge(p);
  SC.state.stats.clicks += 1;
  if (SC.examClick) SC.examClick();   // exams.js: клик засчитывается в идущий экзамен
  spawnFloat(x, y, '+' + fmt(p) + (crit ? '!' : ''), crit);
  squish();
  if (crit) playCrit(); else playTap();
  updateHUD();
}

brainBtn.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  doClick(e.clientX, e.clientY);
});
brainBtn.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
    e.preventDefault();
    const r = brainBtn.getBoundingClientRect();
    doClick(r.left + r.width / 2, r.top + r.height / 2);
  }
});

/* =====================================================================
   9. СОБЫТИЯ ИНТЕРФЕЙСА
   ===================================================================== */
$('nav').addEventListener('click', e => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  setTab(b.dataset.tab);
  playUi();
});
$('soundSwitch').addEventListener('click', () => {
  SC.state.settings.sound = !SC.state.settings.sound;
  renderSettings();
  if (SC.state.settings.sound) playUi();
  save();
});
if ($('musicSwitch')) $('musicSwitch').addEventListener('click', () => {
  SC.state.settings.music = !SC.state.settings.music;
  renderSettings();
  if (SC.syncMusic) SC.syncMusic();   // плавно включает / выключает музыку
  if (SC.state.settings.sound) playUi();
  save();
});
$('volume').addEventListener('input', e => {
  SC.state.settings.volume = parseFloat(e.target.value);
  setText($('volVal'), Math.round(SC.state.settings.volume * 100) + '%');
  applyVolume();
});
$('volume').addEventListener('change', () => { playTap(); save(); });
if ($('musicVolume')) {
  $('musicVolume').addEventListener('input', e => {     // применяется на лету, без перезапуска мелодии
    SC.state.settings.musicVolume = parseFloat(e.target.value);
    setText($('musicVolVal'), Math.round(SC.state.settings.musicVolume * 100) + '%');
    applyMusicVolume();
  });
  $('musicVolume').addEventListener('change', () => { save(); });
}

$('btnExport').addEventListener('click', doExport);
$('btnImport').addEventListener('click', doImport);
$('btnReset').addEventListener('click', doReset);

/* Запрет зума и контекстного меню (кроме полей ввода) */
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (!e.target.closest('textarea,input')) e.preventDefault(); });

/* =====================================================================
   ЭКСПОРТ В ОБЩИЙ ОБЪЕКТ SC
   ===================================================================== */
Object.assign(SC, {
  setText, toast, updateHUD, updateComboUI,
  renderStats, renderSettings, renderAll, setTab,
  copyText, doExport, doImport, doReset,
  spawnFloat, squish, doClick,
  getActiveTab: () => activeTab
});

})();