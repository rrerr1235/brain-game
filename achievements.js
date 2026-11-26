/* =====================================================================
   achievements.js — ДОСТИЖЕНИЯ: проверка условий, выдача наград, вкладка «Достижения»,
   всплывающее уведомление сверху (#achToast).
   Подключается ПОСЛЕ ui_tabs.js, ПЕРЕД game.js. Всегда обращается к SC.state (не копирует ссылку).
   Бонус (+2% ко всем Знаниям за каждое открытое достижение) считает formulas.js
   (getAchievementBonus), текущие значения счётчиков — achievementValue(), пороги — achievementTarget(); здесь только
   выдача наград и интерфейс. Список достижений и бонус — в data.js (ACHIEVEMENTS, ACH_CFG).
   ===================================================================== */
(function(){
'use strict';
if (!window.SC || !SC.ready || !SC.renderAll || !SC.renderUpgrades) return;   // core.js / ui.js / ui_tabs.js не загрузились

const {
  $, ICONS, ACHIEVEMENTS, ACH_CFG,
  save, achievementValue, achievementTarget, getAchievementCount, getAchievementBonus, pct, fmt,
  setText, makeLabel, updateHUD, playBuy
} = SC;

let refs = {};            // ссылки на DOM карточек { id: {def, el, svg, state, fill, num, done, w} }
let queue = [];           // очередь верхних уведомлений
let showing = false;

/* ---------- Верхнее уведомление ---------- */
function pump(){
  if (showing || !queue.length) return;
  const el = $('achToast');
  if (!el) { queue = []; return; }
  const n = queue.shift();
  showing = true;
  el.querySelector('svg').innerHTML = ICONS[n.icon] || ICONS.trophy;
  setText(el.querySelector('.at-t'), n.title);
  setText(el.querySelector('.at-n'), n.name);
  setText(el.querySelector('.at-b'), n.note);
  el.classList.add('show');
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => { showing = false; pump(); }, 350);
  }, 2800);
}
function notify(n){ queue.push(n); pump(); }

/* ---------- Выдача наград ----------
   Вызывается каждый тик из game.js. retro = true — проверка на старте: награды за уже выполненные
   условия выдаются одним общим уведомлением. Если за раз открылось больше 3 — тоже одно уведомление. */
/* Порядок показа и проверки: сначала все обычные, «Красный аттестат» (type:'all') — всегда последним.
   Поэтому, если за один проход открылись последние обычные достижения, финал засчитывается в том же проходе. */
function orderedAchievements(){
  return ACHIEVEMENTS.filter(d => d.type !== 'all').concat(ACHIEVEMENTS.filter(d => d.type === 'all'));
}

function checkAchievements(retro){
  const got = [];
  for (const d of orderedAchievements()) {
    if (SC.state.achievements[d.id]) continue;
    if (achievementValue(d) >= achievementTarget(d)) { SC.state.achievements[d.id] = 1; got.push(d); }
  }
  if (!got.length) return 0;
  if (retro || got.length > 3) {
    notify({ icon: 'trophy', title: 'Достижения', name: 'Открыто: ' + got.length,
             note: 'Бонус ко всем Знаниям: +' + pct(getAchievementBonus()) + '%' });
  } else {
    const note = '+' + pct(ACH_CFG.bonusPer) + '% ко всем Знаниям';
    got.forEach(d => notify({ icon: d.icon, title: 'Достижение открыто', name: d.name, note: note }));
  }
  playBuy();
  save();
  updateAchievementsUI();
  updateHUD();
  return got.length;
}

/* ---------- Вкладка «Достижения» ---------- */
function makeCard(d){
  const el = document.createElement('div');
  el.className = 'ach locked';
  el.innerHTML =
    '<div class="ico"><svg viewBox="0 0 24 24"></svg></div>' +
    '<div class="achInfo">' +
      '<div class="achName"><span class="achTitle"></span><span class="achState"></span></div>' +
      '<div class="achDesc"></div>' +
      '<div class="achBar"><i></i></div>' +
      '<div class="achNum"></div>' +
    '</div>';
  el.querySelector('.achTitle').textContent = d.name;
  el.querySelector('.achDesc').textContent = d.desc;
  refs[d.id] = {
    def: d, el: el,
    svg:   el.querySelector('svg'),
    state: el.querySelector('.achState'),
    fill:  el.querySelector('.achBar i'),
    num:   el.querySelector('.achNum'),
    done: null, w: ''
  };
  return el;
}

function renderAchievements(){
  const box = $('achList');
  if (!box) return;
  box.innerHTML = '';
  refs = {};
  let group = null;
  orderedAchievements().forEach(d => {
    if (d.group !== group) { group = d.group; box.appendChild(makeLabel(group)); }
    box.appendChild(makeCard(d));
  });
  $('achInfo').textContent =
    'Каждое открытое достижение даёт +' + pct(ACH_CFG.bonusPer) +
    '% ко всем Знаниям (клики и пассивный доход) навсегда. Перерождение достижения не сбрасывает.';
  updateAchievementsUI();
}

/* Обновляет только тексты, классы и ширину полосок (DOM не пересоздаётся) */
function updateAchievementsUI(){
  if (SC.getActiveTab() !== 'achievements') return;
  setText($('achCount'), getAchievementCount() + ' / ' + ACHIEVEMENTS.length);
  setText($('achBonus'), '+' + pct(getAchievementBonus()) + '%');
  for (const id in refs) {
    const r = refs[id], d = r.def, done = !!SC.state.achievements[id];
    if (r.done !== done) {
      r.done = done;
      r.el.classList.toggle('done', done);
      r.el.classList.toggle('locked', !done);
      r.svg.innerHTML = ICONS[done ? d.icon : 'lock'] || '';
      setText(r.state, done ? 'Открыто ✓' : 'Закрыто');
    }
    const v = achievementValue(d), tg = achievementTarget(d);
    const w = done ? '100%' : (Math.min(1, v / tg) * 100).toFixed(1) + '%';
    if (r.w !== w) { r.w = w; r.fill.style.width = w; }
    setText(r.num, done
      ? '+' + pct(ACH_CFG.bonusPer) + '% ко всем Знаниям'
      : fmt(Math.floor(Math.min(v, tg))) + ' / ' + fmt(tg));
  }
}

/* =====================================================================
   ЭКСПОРТ В ОБЩИЙ ОБЪЕКТ SC
   ===================================================================== */
Object.assign(SC, { checkAchievements, renderAchievements, updateAchievementsUI });

})();
