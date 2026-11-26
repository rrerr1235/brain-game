/* =====================================================================
   game.js — ИГРОВОЙ ЦИКЛ, ОФЛАЙН-ПРОГРЕСС, АВТОСОХРАНЕНИЕ, СТАРТ.
   Подключается ПОСЛЕДНИМ (после ui_tabs.js и achievements.js). Логики интерфейса здесь нет;
   проверку достижений и обновление их вкладки делает achievements.js, здесь только вызовы.
   v0.8.0: каждый тик обновляется индикатор серии кликов (SC.updateComboUI), чтобы серия гасла вовремя.
   v0.8.2: автопокупка Авто-архитектора удалена из игрового цикла.
   ===================================================================== */
(function(){
'use strict';
if (!window.SC || !SC.ready || !SC.renderAll) return;   // core.js / ui.js не загрузились

const {
  AUTOSAVE_MS, OFFLINE_CAP,
  save, addKnowledge, getPerSecond, getOfflineMult, getAutoClickRate, getClickPower, fmt,
  updateHUD, renderStats, renderAll, setTab, toast, getActiveTab
} = SC;

/* =====================================================================
   10. ИГРОВОЙ ЦИКЛ, ОФЛАЙН, АВТОСОХРАНЕНИЕ
   ===================================================================== */
let lastTick = Date.now(), uiAcc = 0;
let autoAcc = 0;      // накопитель Авто-синапса (кликов)

function tick(){
  const now = Date.now();
  let dt = (now - lastTick) / 1000;
  lastTick = now;
  if (dt <= 0) return;
  dt = Math.min(dt, 1);

  let changed = false;
  const ps = getPerSecond();
  if (ps > 0) { addKnowledge(ps * dt); changed = true; }

  // Авто-синапс: уровень = кликов в секунду; сила клика без «Гиперфокуса», серии, резонанса, без летящих цифр и не идёт в счётчик кликов
  const rate = getAutoClickRate();
  if (rate > 0 && !SC.temp.exam) {   // во время экзамена Авто-синапс на паузе
    autoAcc += rate * dt;
    const n = Math.floor(autoAcc);
    if (n > 0) { autoAcc -= n; addKnowledge(getClickPower() * n); changed = true; }
  } else autoAcc = 0;

  if (changed) updateHUD();
  if (SC.updateComboUI) SC.updateComboUI();   // ui.js: индикатор серии кликов (полоска времени, гашение при обрыве)
  SC.state.stats.playTime += dt;
  if (SC.examTick) SC.examTick(dt);   // exams.js: таймер и откат кликов идущего экзамена
  if (SC.checkAchievements) SC.checkAchievements();   // achievements.js: выдаёт новые достижения

  uiAcc += dt;
  if (uiAcc >= 1) {
    uiAcc = 0;
    const tab = getActiveTab();
    if (SC.updateExamUI) SC.updateExamUI();   // индикатор «экзамен готов»
    if (tab === 'settings') renderStats();
    if (tab === 'achievements' && SC.updateAchievementsUI) SC.updateAchievementsUI();
  }
}

function applyOfflineProgress(){
  const last = SC.state.meta.lastSeen;
  if (!last) return;
  const sec = Math.min((Date.now() - last) / 1000, OFFLINE_CAP);
  const ps = getPerSecond();
  if (sec > 5 && ps > 0) {
    const gain = ps * sec * getOfflineMult();
    addKnowledge(gain);
    updateHUD();
    toast('Пока тебя не было: +' + fmt(gain) + ' знаний');
  }
}

setInterval(tick, 100);
setInterval(save, AUTOSAVE_MS);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { save(); }
  else { applyOfflineProgress(); lastTick = Date.now(); save(); }
});
window.addEventListener('pagehide', save);

/* =====================================================================
   11. СТАРТ
   ===================================================================== */
renderAll();
setTab('mine');
applyOfflineProgress();
if (SC.checkAchievements) SC.checkAchievements(true);   // retro: достижения за уже выполненные условия (одно общее уведомление)
save();

SC.tick = tick;
SC.applyOfflineProgress = applyOfflineProgress;

})();