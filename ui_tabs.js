/* =====================================================================
   ui_tabs.js — ВКЛАДКИ «УЛУЧШЕНИЯ» И «ПРЕСТИЖ»: списки карточек, кнопки покупки,
   Перерождение, навыки Озарения. На карточках пассивных источников — полоска прогресса до
   следующей вехи (×2 каждые 25 уровней). Вкладку «Достижения» рисует achievements.js.
   v0.8.0: в подвкладке клика — блок «Механики клика» (сейчас Серия кликов и Резонанс знаний) с лимитом уровней.
   v0.8.2: тумблер автопокупки и Авто-архитектор (autoBuyStep) удалены.
   v0.8.3: механики клика закрыты порогом Перерождений (карточка «Заблокировано / Требуется: N перерождений», покупка блокируется и в buy()).
   Подключается СРАЗУ ПОСЛЕ ui.js. Всегда обращается к SC.state (не копирует ссылку).
   Общие вещи (setText, toast, updateHUD, renderAll, getActiveTab) берёт из ui.js через SC.
   ===================================================================== */
(function(){
'use strict';
if (!window.SC || !SC.ready || !SC.renderAll) return;   // core.js / ui.js не загрузились

const {
  $, ICONS, CLICK_UPGRADES, CLICK_MECHANICS, ONE_TIME, GENERATORS, PCFG, PRESTIGE_SKILLS, ALL_DEFS, SKILL_DEFS,
  save, backup,
  getLevel, getSkillLevel, skillValue, skillCost, skillText, skillDeltaText, getStartCapital,
  mechText, mechDeltaText, isMechUnlocked, mechReqResets, mechReqText,
  getRebirthGain, knowledgeForInsights, getGlobalMult, getClickMult, getClickPower, getGenUnit,
  costFor, getBuyCount, getGenIncome, getMilestoneMult, getNextMilestone, getMilestoneProgress, fmt,
  playBuy, playRebirth, playDeny, playUi,
  setText, toast, updateHUD, renderAll
} = SC;

let upgRefs = {};          // ссылки на DOM карточек обычных улучшений { id: {...} }
let skillRefs = {};        // ссылки на DOM карточек навыков Озарения { id: {...} }

/* ---------- Универсальная карточка (улучшения и навыки) ---------- */
function makeItem(def, refs){
  const mile = def.cps !== undefined    // только у пассивных источников: полоска до следующей вехи
    ? '<div class="mile"><div class="mileBar"><i></i></div><div class="mileTxt"></div></div>' : '';
  const el = document.createElement('div');
  el.className = 'upg';
  el.innerHTML =
    '<div class="upgTop">' +
      '<div class="ico"><svg viewBox="0 0 24 24">' + ICONS[def.icon] + '</svg></div>' +
      '<div class="upgInfo">' +
        '<div class="upgName"><span>' + def.name + '</span><span class="lvl"></span></div>' +
        '<div class="upgDesc">' + def.desc + '</div>' +
        '<div class="upgStat"></div>' +
        mile +
      '</div>' +
    '</div>' +
    '<button class="buy" data-id="' + def.id + '">' +
      '<span class="buyL"><span class="buyT"></span><span class="gain"></span></span>' +
      '<span class="buyC"></span>' +
    '</button>';
  refs[def.id] = {
    def: def,
    ico:  el.querySelector('.ico svg'),
    unlocked: null,
    lvl:  el.querySelector('.lvl'),
    stat: el.querySelector('.upgStat'),
    mileFill: el.querySelector('.mileBar i'),
    mileTxt:  el.querySelector('.mileTxt'),
    mileW: '',
    btn:  el.querySelector('.buy'),
    buyT: el.querySelector('.buyT'),
    gain: el.querySelector('.gain'),
    cost: el.querySelector('.buyC')
  };
  return el;
}
function makeLabel(text){
  const d = document.createElement('div');
  d.className = 'secLabel';
  d.textContent = text;
  return d;
}

/* ---------- Вкладка «Улучшения» ---------- */
function buildUpgradeList(){
  const box = $('upgradeList');
  box.innerHTML = '';
  upgRefs = {};
  if (SC.state.ui.upgTab === 'click') {
    CLICK_UPGRADES.forEach(d => box.appendChild(makeItem(d, upgRefs)));
    if (CLICK_MECHANICS.length) {
      box.appendChild(makeLabel('Механики клика'));
      CLICK_MECHANICS.forEach(d => box.appendChild(makeItem(d, upgRefs)));
    }
    box.appendChild(makeLabel('Одноразовые улучшения'));
    ONE_TIME.forEach(d => box.appendChild(makeItem(d, upgRefs)));
  } else {
    GENERATORS.forEach(d => box.appendChild(makeItem(d, upgRefs)));
  }
  box.scrollTop = 0;
  updateUpgradeUI();
}

/* Обновляет только тексты и состояние кнопок (DOM не пересоздаётся) */
function updateUpgradeUI(){
  if (SC.getActiveTab() !== 'upgrades') return;
  const k = SC.state.res.knowledge;
  for (const id in upgRefs) {
    const r = upgRefs[id], d = r.def;

    if (d.once) {                                   // одноразовое
      const owned = getLevel(id) > 0;
      setText(r.lvl, owned ? 'Куплено' : '');
      setText(r.stat, owned ? 'Активно: ×' + d.mult + ' к силе клика' : 'Бонус: ×' + d.mult + ' к силе клика');
      r.btn.classList.toggle('done', owned);
      if (owned) {
        setText(r.buyT, 'Куплено ✓'); setText(r.gain, ''); setText(r.cost, '');
        r.btn.disabled = true;
      } else {
        setText(r.buyT, 'Купить'); setText(r.gain, '×' + d.mult + ' за клик'); setText(r.cost, fmt(d.cost));
        r.btn.disabled = k < d.cost;
      }
      continue;
    }

    if (d.mech) {                                   // механика клика (с лимитом уровней)
      const ml = getLevel(id);
      const open = isMechUnlocked(d);
      if (r.unlocked !== open) {                    // замок вместо иконки, пока не набрано нужное число Перерождений
        r.unlocked = open;
        r.ico.innerHTML = open ? (ICONS[d.icon] || '') : ICONS.lock;
      }
      setText(r.lvl, 'Ур. ' + ml + '/' + d.max);
      if (!open) {                                  // заблокировано: купить нельзя (уже купленные уровни старых сейвов продолжают работать)
        r.btn.classList.remove('done');
        setText(r.stat, 'Перерождений: ' + fmt(SC.state.prestige.resets) + ' / ' + mechReqResets(d) +
                        (ml > 0 ? ' · сейчас: ' + mechText(id, ml) : ''));
        setText(r.buyT, 'Заблокировано');
        setText(r.gain, mechReqText(d));
        setText(r.cost, '');
        r.btn.disabled = true;
        continue;
      }
      if (ml >= d.max) {
        setText(r.stat, 'Сейчас: ' + mechText(id, ml) + ' (максимум)');
        r.btn.classList.add('done');
        setText(r.buyT, 'Максимум ✓'); setText(r.gain, ''); setText(r.cost, '');
        r.btn.disabled = true;
      } else {
        const mn = getBuyCount(d), mc = costFor(d, mn);
        r.btn.classList.remove('done');
        setText(r.stat, 'Сейчас: ' + mechText(id, ml) + ' → ' + mechText(id, ml + mn));
        setText(r.buyT, 'Купить ×' + fmt(mn));
        setText(r.gain, mechDeltaText(id, ml, mn));
        setText(r.cost, fmt(mc));
        r.btn.disabled = k < mc;
      }
      continue;
    }

    const lvl = getLevel(id), n = getBuyCount(d), cost = costFor(d, n);
    setText(r.lvl, 'Ур. ' + fmt(lvl));
    setText(r.buyT, 'Купить ×' + fmt(n));
    setText(r.cost, fmt(cost));
    r.btn.disabled = k < cost;
    if (d.cps !== undefined) {                       // пассивный источник
      const unit = getGenUnit(d);
      setText(r.stat, 'Всего ' + fmt(lvl * unit) + '/с · по ' + fmt(unit) + '/с за ур.');
      setText(r.gain, '+' + fmt(getGenIncome(d, lvl + n) - getGenIncome(d, lvl)) + '/с');   // с учётом вех на пути
      const next = getNextMilestone(lvl), w = (getMilestoneProgress(lvl) * 100).toFixed(1) + '%';
      setText(r.mileTxt, 'Веха ×' + fmt(getMilestoneMult(lvl)) + ' · следующая ×2 на ур. ' + fmt(next) + ' (ещё ' + fmt(next - lvl) + ')');
      if (r.mileW !== w) { r.mileW = w; r.mileFill.style.width = w; }
    } else {                                         // уровневый клик
      const per = d.perLevel * getClickMult() * getGlobalMult();
      setText(r.stat, 'Сейчас: ' + fmt(getClickPower()) + ' за клик');
      setText(r.gain, '+' + fmt(per * n) + ' за клик');
    }
  }
}

function renderUpgrades(){
  document.querySelectorAll('#upgSections button').forEach(b => {
    const on = b.dataset.sec === SC.state.ui.upgTab;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  document.querySelectorAll('#buyModes button').forEach(b =>
    b.classList.toggle('active', b.dataset.mode === SC.state.ui.buyMode));
  buildUpgradeList();
}

function buy(id){
  const d = ALL_DEFS[id];
  if (!d) return;
  if (d.once) {
    if (getLevel(id) > 0) return;
    if (SC.state.res.knowledge < d.cost) { playDeny(); return; }
    SC.state.res.knowledge -= d.cost;
    SC.state.upgrades[id] = 1;
  } else {
    if (d.mech && !isMechUnlocked(d)) { playDeny(); return; }   // механика закрыта порогом Перерождений
    if (d.max && getLevel(id) >= d.max) return;       // механики клика: достигнут максимум
    const n = getBuyCount(d), cost = costFor(d, n);
    if (!(cost <= SC.state.res.knowledge)) { playDeny(); return; }
    SC.state.res.knowledge -= cost;
    SC.state.upgrades[id] = getLevel(id) + n;
  }
  playBuy();
  updateHUD();
  save();
}

/* ---------- Вкладка «Престиж» ---------- */
function buildSkillList(){
  const box = $('skillList');
  box.innerHTML = '';
  skillRefs = {};
  PRESTIGE_SKILLS.forEach(d => box.appendChild(makeItem(d, skillRefs)));
  updateSkillUI();
}

function updateSkillUI(){
  const pts = SC.state.prestige.points;
  for (const id in skillRefs) {
    const r = skillRefs[id], d = r.def, l = getSkillLevel(id);
    setText(r.lvl, 'Ур. ' + l + '/' + d.max);
    const cur = skillText(id, skillValue(id, l));
    if (l >= d.max) {
      setText(r.stat, 'Сейчас: ' + cur + ' (максимум)');
      r.btn.classList.add('done');
      setText(r.buyT, 'Максимум ✓'); setText(r.gain, ''); setText(r.cost, '');
      r.btn.disabled = true;
    } else {
      const c = skillCost(d, l);
      r.btn.classList.remove('done');
      setText(r.stat, 'Сейчас: ' + cur + ' → След. ур.: ' + skillText(id, skillValue(id, l + 1)));
      setText(r.buyT, 'Улучшить');
      setText(r.gain, skillDeltaText(id, l));
      setText(r.cost, fmt(c) + ' ✦');
      r.btn.disabled = pts < c;
    }
  }
}

function updatePrestigeUI(){
  if (SC.getActiveTab() !== 'prestige') return;
  const p = SC.state.prestige, gain = getRebirthGain();
  const bonusPct = v => '+' + fmt(Math.round(v * PCFG.bonusPerPoint * 100)) + '%';
  setText($('prPoints'), fmt(p.points));
  setText($('prEarned'), fmt(p.earned));
  setText($('prResets'), fmt(p.resets));
  setText($('prMult'), bonusPct(p.earned));
  setText($('prRun'), fmt(Math.floor(p.runKnowledge)));
  setText($('prGain'), '+' + fmt(gain));
  setText($('prNext'), fmt(knowledgeForInsights(gain + 1)));
  setText($('prAfter'), bonusPct(p.earned + gain));
  $('btnRebirth').disabled = gain < 1;
  setText($('prNote'), gain < 1
    ? 'Нужно накопить ещё ' + fmt(Math.ceil(PCFG.minKnowledge - p.runKnowledge)) + ' Знаний за этот ран.'
    : 'Сбросятся: Знания и уровни улучшений. Сохранятся: Озарения, навыки, статистика.');
  updateSkillUI();
}

function renderPrestige(){
  $('prFormula').textContent =
    'Чем больше Знаний ты накопишь за ран, тем больше Озарений получишь при Перерождении. ' +
    'Например: 1 Озарение — от ' + fmt(knowledgeForInsights(1)) + ' Знаний за ран, 2 — от ' + fmt(knowledgeForInsights(2)) +
    ', 3 — от ' + fmt(knowledgeForInsights(3)) + '. Каждое следующее Озарение требует всё больше Знаний.';
  $('prBonusInfo').textContent =
    'Каждое Озарение даёт +' + Math.round(PCFG.bonusPerPoint * 100) +
    '% ко всем Знаниям (клики и пассивный доход) навсегда. Трата Озарений на навыки бонус не уменьшает.';
  buildSkillList();
  updatePrestigeUI();
}

function buySkill(id){
  const d = SKILL_DEFS[id];
  if (!d) return;
  const l = getSkillLevel(id);
  if (l >= d.max) return;
  const c = skillCost(d, l);
  if (SC.state.prestige.points < c) { playDeny(); return; }
  SC.state.prestige.points -= c;
  SC.state.prestige.skills[id] = l + 1;
  playBuy();
  updateHUD();
  save();
}

function doRebirth(){
  const gain = getRebirthGain();
  if (gain < 1) { playDeny(); toast('Пока рано: нужно больше Знаний за ран'); return; }
  const p = SC.state.prestige;
  const msg =
    'Совершить Перерождение?\n\n' +
    'Ты получишь Озарений: ' + gain + '\n' +
    'Бонус ко всем Знаниям станет ' + '+' + fmt(Math.round((p.earned + gain) * PCFG.bonusPerPoint * 100)) + '%\n\n' +
    'Сбросятся: Знания и уровни улучшений (включая механики клика).\n' +
    'Сохранятся: Озарения, навыки и статистика.';
  if (!confirm(msg)) return;
  backup();
  p.points += gain;
  p.earned += gain;
  p.resets += 1;
  p.runKnowledge = 0;
  SC.state.upgrades = {};
  SC.state.res.knowledge = getStartCapital();
  save();
  renderAll();
  playRebirth();
  toast('Перерождение! Получено Озарений: ' + gain);
}

/* =====================================================================
   СОБЫТИЯ ВКЛАДОК «УЛУЧШЕНИЯ» И «ПРЕСТИЖ»
   ===================================================================== */
$('upgSections').addEventListener('click', e => {
  const b = e.target.closest('button[data-sec]');
  if (!b || SC.state.ui.upgTab === b.dataset.sec) return;
  SC.state.ui.upgTab = b.dataset.sec;
  renderUpgrades();
  playUi();
  save();
});
$('buyModes').addEventListener('click', e => {
  const b = e.target.closest('button[data-mode]');
  if (!b || SC.state.ui.buyMode === b.dataset.mode) return;
  SC.state.ui.buyMode = b.dataset.mode;
  document.querySelectorAll('#buyModes button').forEach(x =>
    x.classList.toggle('active', x.dataset.mode === SC.state.ui.buyMode));
  updateUpgradeUI();
  playUi();
  save();
});
$('upgradeList').addEventListener('click', e => {
  const b = e.target.closest('button.buy');
  if (!b || b.disabled) return;
  buy(b.dataset.id);
});

$('skillList').addEventListener('click', e => {
  const b = e.target.closest('button.buy');
  if (!b || b.disabled) return;
  buySkill(b.dataset.id);
});
$('btnRebirth').addEventListener('click', doRebirth);

/* =====================================================================
   ЭКСПОРТ В ОБЩИЙ ОБЪЕКТ SC
   ===================================================================== */
Object.assign(SC, {
  makeItem, makeLabel,
  buildUpgradeList, updateUpgradeUI, renderUpgrades, buy,
  buildSkillList, updateSkillUI, updatePrestigeUI, renderPrestige, buySkill, doRebirth
});

})();