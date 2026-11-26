/* =====================================================================
   formulas.js — ВСЕ РАСЧЁТЫ: бонусы, цены, престиж, форматирование.
   Подключается ПОСЛЕ core.js. Работает только с SC.state и данными из SC.
   Здесь нет DOM — только числа. Все бонусы считать только здесь.
   v0.8.0: механики клика (серия, Резонанс), getManualClickPower с серией и Резонансом.
   v0.8.1: механика «Шанс «Эврики»» удалена (getEurekaChance / getEurekaMult больше нет).
   v0.8.2: навык «Авто-архитектор» удалён (hasArchitect больше нет).
   v0.8.3: isMechUnlocked / mechReqText (порог Перерождений для механик клика); achievementTarget и тип 'all' («Красный аттестат»).
   v0.8.4: achievementValue — тип 'skill' (уровень навыка Озарения d.skill; достижения за навыки).
   ===================================================================== */
(function(){
'use strict';
if (!window.SC || !SC.ready) return;

const { ONE_TIME, CLICK_UPGRADES, GENERATORS, PCFG, SKILL_DEFS, MECH_DEFS, MCFG, ACH_CFG, ACHIEVEMENTS, PULSE_CFG, temp, EXAMS } = SC;

/* =====================================================================
   4. ФОРМУЛЫ
   ===================================================================== */
function getLevel(id){ return Math.floor(SC.state.upgrades[id] || 0); }
function getSkillLevel(id){ return Math.floor(SC.state.prestige.skills[id] || 0); }

/* --- Навыки Озарения: значение навыка на уровне l --- */
function skillValue(id, l){
  const d = SKILL_DEFS[id];
  if (!d) return 0;
  switch (id) {
    case 'capital':  return l > 0 ? d.base * Math.pow(d.mult, l - 1) : 0;   // Знаний на старте
    case 'offline':  return 1 + l * d.perLevel;                              // множитель офлайн-дохода
    case 'crit':     return Math.min(1, l * d.perLevel);                     // шанс крита
    case 'discount': return Math.min(0.9, l * d.perLevel);                   // доля скидки
    case 'autoclick': return l * d.perLevel;                                 // авто-кликов в секунду
    default:         return 0;
  }
}
function skillCost(d, l){ return Math.ceil(d.baseCost * Math.pow(d.growth, l)); }
function pct(v){ return Math.round(v * 1000) / 10; }   // 0.03 -> 3, 1.2 -> 120
function skillText(id, v){   // значение навыка простыми словами (для «Сейчас: … → След. ур.: …»)
  switch (id) {
    case 'capital':  return fmt(v) + ' Знаний на старте';
    case 'offline':  return pct(v) + '% офлайн-дохода';
    case 'crit':     return '×' + SKILL_DEFS.crit.critMult + ' с шансом ' + pct(v) + '%';
    case 'discount': return '−' + pct(v) + '% к цене';
    case 'autoclick': return fmt(v) + ' авто-кл/с';
    default:         return '';
  }
}
/* Прирост от покупки следующего уровня l -> l+1 (короткий текст для кнопки навыка) */
function skillDeltaText(id, l){
  const a = skillValue(id, l), b = skillValue(id, l + 1);
  switch (id) {
    case 'capital':  return '+' + fmt(b - a) + ' Знаний';
    case 'offline':  return '+' + pct(b - a) + '% офлайн';
    case 'crit':     return '+' + pct(b - a) + '% шанса';
    case 'discount': return '−' + pct(b - a) + '% цен';
    case 'autoclick': return '+' + fmt(b - a) + ' авто-кл/с';
    default:         return '';
  }
}
function getStartCapital(){ return skillValue('capital', getSkillLevel('capital')); }
function getOfflineMult(){ return skillValue('offline', getSkillLevel('offline')); }
function getCritChance(){ return skillValue('crit', getSkillLevel('crit')); }
function getDiscountMult(){ return 1 - skillValue('discount', getSkillLevel('discount')); }
function getAutoClickRate(){ return skillValue('autoclick', getSkillLevel('autoclick')); }   // авто-кликов в секунду

/* --- Механики клика: значение на уровне l --- */
function mechValue(id, l){
  const d = MECH_DEFS[id];
  if (!d) return 0;
  switch (id) {
    case 'combo':     return l > 0 ? 1 + l * d.perLevel : 1;        // максимум множителя серии (1 = серии нет)
    case 'resonance': return l * d.perLevel;                         // доля дохода в секунду на каждый ручной клик
    default:          return 0;
  }
}
function fmtMult(v){ return String(Math.round(v * 100) / 100); }
function mechText(id, l){   // значение механики простыми словами
  const v = mechValue(id, l);
  switch (id) {
    case 'combo':     return l > 0 ? 'макс. серия ×' + fmtMult(v) : 'не куплено';
    case 'resonance': return l > 0 ? '+' + pct(v) + '% дохода/с за клик' : 'не куплено';
    default:          return '';
  }
}
/* Прирост от покупки n уровней l -> l+n (короткий текст для кнопки) */
function mechDeltaText(id, l, n){
  n = n || 1;
  const a = mechValue(id, l), b = mechValue(id, l + n);
  switch (id) {
    case 'combo':     return 'макс. ×' + fmtMult(b);
    case 'resonance': return '+' + pct(b - a) + '% дохода/с';
    default:          return '';
  }
}
function getComboMax(){ return mechValue('combo', getLevel('combo')); }
function hasCombo(){ return getLevel('combo') > 0; }
/* Текущая длина серии: 0, если механика не куплена или пауза между кликами дольше окна (window секунд) */
function getComboStreak(){
  const d = MECH_DEFS.combo;
  if (!d || getLevel('combo') < 1) return 0;
  const c = temp.combo;
  if (!c || !(c.streak > 0)) return 0;
  return (Date.now() - c.last) / 1000 <= d.window ? c.streak : 0;
}
/* Множитель серии для ручного клика: 1 на первом клике, дальше +step за клик, не выше максимума */
function getComboMult(){
  const s = getComboStreak();
  if (s < 1) return 1;
  return Math.min(getComboMax(), 1 + (s - 1) * MECH_DEFS.combo.step);
}
/* Регистрирует ручной клик в серии (вызывается из ui.js ПЕРЕД расчётом силы клика) */
function comboHit(){
  if (!hasCombo()) { temp.combo.streak = 0; return; }
  const s = getComboStreak();
  temp.combo.streak = s + 1;
  temp.combo.last = Date.now();
}
/* Резонанс: добавка к каждому ручному клику = доля текущего дохода в секунду */
function getResonanceFrac(){ return mechValue('resonance', getLevel('resonance')); }
function getResonanceBonus(){
  const f = getResonanceFrac();
  return f > 0 ? getPerSecond() * f : 0;
}

/* --- Перерождение --- */
function getInsightBonus(){ return SC.state.prestige.earned * PCFG.bonusPerPoint; }       // +доля ко всем Знаниям
function insightsFor(run){
  if (!(run >= PCFG.minKnowledge)) return 0;
  return Math.floor(Math.pow(run / PCFG.divisor, PCFG.exponent));
}
function getRebirthGain(){ return insightsFor(SC.state.prestige.runKnowledge); }
function knowledgeForInsights(n){ return Math.ceil(PCFG.divisor * Math.pow(n, 1 / PCFG.exponent)); }

/* --- Достижения: каждое открытое даёт +ACH_CFG.bonusPer ко всем Знаниям (складывается с Озарениями) --- */
function getAchievementCount(){
  let n = 0;
  ACHIEVEMENTS.forEach(d => { if (SC.state.achievements[d.id]) n++; });
  return n;
}
function getAchievementBonus(){ return getAchievementCount() * ACH_CFG.bonusPer; }

/* --- Доступ к механикам клика по числу Перерождений (поле reqResets в data.js) --- */
function pluralRu(n, one, few, many){
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
function mechReqResets(d){ return (d && d.reqResets > 0) ? d.reqResets : 0; }
function isMechUnlocked(d){ return SC.state.prestige.resets >= mechReqResets(d); }
function mechReqText(d){
  const n = mechReqResets(d);
  return 'Требуется: ' + n + ' ' + pluralRu(n, 'перерождение', 'перерождения', 'перерождений');
}
/* Порог достижения: у type:'all' («Красный аттестат») — число ВСЕХ остальных достижений (динамически), у прочих — d.target */
function achievementTarget(d){
  if (d.type === 'all') {
    let n = 0;
    ACHIEVEMENTS.forEach(a => { if (a.type !== 'all') n++; });
    return Math.max(1, n);
  }
  return d.target;
}
/* Текущее значение счётчика, с которым сравнивается achievementTarget(d) */
function achievementValue(d){
  switch (d.type) {
    case 'all': {                                   // сколько ОСТАЛЬНЫХ достижений уже открыто
      let n = 0;
      ACHIEVEMENTS.forEach(a => { if (a.type !== 'all' && SC.state.achievements[a.id]) n++; });
      return n;
    }
    case 'clicks': return SC.state.stats.clicks;
    case 'total':  return SC.state.stats.totalKnowledge;
    case 'level':  return getLevel(d.gen);
    case 'resets': return SC.state.prestige.resets;
    case 'skill':  return getSkillLevel(d.skill);   // уровень навыка Озарения (порог = d.target, обычно 1)
    case 'exam':   return getExamsPassed();   // сколько экзаменов сдано (порог = номер экзамена)
    default:       return 0;
  }
}

/* --- Множители-вехи пассивных источников: ×MCFG.mult каждые MCFG.step уровней --- */
function getMilestoneCount(level){ return Math.floor(level / MCFG.step); }
function getMilestoneMult(level){ return Math.pow(MCFG.mult, getMilestoneCount(level)); }
function getNextMilestone(level){ return (getMilestoneCount(level) + 1) * MCFG.step; }   // уровень следующей вехи
function getMilestoneProgress(level){ return (level % MCFG.step) / MCFG.step; }           // 0..1 до следующей вехи

/* --- Множители дохода --- */
function getGlobalMult(){ return 1 + getInsightBonus() + getAchievementBonus(); }
function getClickMult(){
  let m = 1;
  ONE_TIME.forEach(u => { if (getLevel(u.id) > 0) m *= u.mult; });
  return m;
}
/* --- Экзамены: допуск, прогресс, постоянный бонус к пассиву --- */
function getExamsPassed(){ return Math.max(0, Math.min(EXAMS.length, Math.floor((SC.state.exams && SC.state.exams.passed) || 0))); }
function getCurrentExam(){ return EXAMS[getExamsPassed()] || null; }          // следующий по очереди (null — всё сдано)
function getExamBonus(){ let b = 0; for (let i = 0; i < getExamsPassed(); i++) b += EXAMS[i].reward; return b; }   // Σ наград сданных экзаменов
function getUpgradeLevels(){ let n = 0; CLICK_UPGRADES.concat(GENERATORS).forEach(d => { n += getLevel(d.id); }); return n; }   // сумма уровней улучшений клика и источников (механики клика НЕ считаются)
function examReqValue(d){ return d.req.type === 'resets' ? SC.state.prestige.resets : getUpgradeLevels(); }
function examReqMet(d){ return examReqValue(d) >= d.req.value; }

function getGenMult(){ return getGlobalMult() * (1 + getExamBonus()); }   // общий множитель пассива: бонусы Озарений/достижений × бонус экзаменов (вехи источников — в getMilestoneMult)
function getClickBase(){
  let b = 1;
  CLICK_UPGRADES.forEach(u => { b += getLevel(u.id) * u.perLevel; });
  return b;
}
function getClickPower(){ return getClickBase() * getClickMult() * getGlobalMult(); }
/* «Гиперфокус» (нейроимпульс): ×hyperMult ТОЛЬКО к ручным кликам, пока не истёк temp.hyperUntil */
function getHyperMult(){ return Date.now() < temp.hyperUntil ? PULSE_CFG.hyperMult : 1; }
/* Сила ручного клика (без крита навыка — он бросается в ui.js doClick):
   getClickPower × Гиперфокус × серия кликов + Резонанс (доля дохода в секунду). Авто-клики берут getClickPower. */
function getManualClickPower(){ return getClickPower() * getHyperMult() * getComboMult() + getResonanceBonus(); }
function getGenUnit(def){ return def.cps * getMilestoneMult(getLevel(def.id)) * getGenMult(); }   // доход одного уровня источника сейчас
function getGenIncome(def, level){ return level * def.cps * getMilestoneMult(level) * getGenMult(); } // доход источника на заданном уровне
function getPerSecond(){
  let s = 0;
  GENERATORS.forEach(g => { s += getGenIncome(g, getLevel(g.id)); });
  return s;
}

/* --- Стоимость обычных улучшений (с учётом скидки) --- */
function costFor(def, n){
  const lvl = getLevel(def.id), g = def.growth;
  return Math.ceil(def.baseCost * Math.pow(g, lvl) * (Math.pow(g, n) - 1) / (g - 1) * getDiscountMult());
}
/* Сколько уровней можно купить на текущие знания */
function maxAffordable(def){
  const k = SC.state.res.knowledge, g = def.growth;
  const first = def.baseCost * Math.pow(g, getLevel(def.id)) * getDiscountMult();
  if (!isFinite(first) || first <= 0 || k < first) return 0;
  let n = Math.floor(Math.log(k * (g - 1) / first + 1) / Math.log(g));
  if (!isFinite(n) || n < 0) n = 0;
  while (n > 0 && costFor(def, n) > k) n--;
  while (n < 100000 && costFor(def, n + 1) <= k) n++;
  return n;
}
/* Сколько уровней покупается за раз (×1 / ×10 / MAX); у улучшений с лимитом уровней (механики клика, def.max) — не больше оставшегося */
function getBuyCount(def){
  const m = SC.state.ui.buyMode;
  let n = 1;
  if (m === '10') n = 10;
  else if (m === 'max') n = Math.max(1, maxAffordable(def));
  if (def.max) n = Math.max(1, Math.min(n, def.max - getLevel(def.id)));
  return n;
}

/* Единственная точка начисления Знаний (общая статистика + счётчик прогона) */
function addKnowledge(x){
  SC.state.res.knowledge += x;
  SC.state.stats.totalKnowledge += x;
  SC.state.prestige.runKnowledge += x;
}

/* Форматирование больших чисел */
const SUFFIX = ['','K','M','B','T','Qa','Qi','Sx','Sp','Oc','No','Dc'];
function fmt(n){
  if (!isFinite(n)) return '∞';
  if (n < 1000) {
    if (n > 0 && n < 10) return String(Math.round(n * 100) / 100);
    return String(Math.round(n * 10) / 10);
  }
  let e = Math.floor(Math.log10(n) / 3);
  if (e >= SUFFIX.length) return n.toExponential(2).replace('+','');
  let v = n / Math.pow(1000, e);
  if (parseFloat(v.toFixed(2)) >= 1000 && e + 1 < SUFFIX.length) { v /= 1000; e++; }
  return String(parseFloat(v.toFixed(2))) + SUFFIX[e];
}
function fmtTime(sec){
  sec = Math.floor(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return h + ' ч ' + m + ' мин';
  if (m > 0) return m + ' мин ' + s + ' с';
  return s + ' с';
}

/* =====================================================================
   ЭКСПОРТ В ОБЩИЙ ОБЪЕКТ SC
   ===================================================================== */
Object.assign(SC, {
  getLevel, getSkillLevel,
  skillValue, skillCost, skillText, skillDeltaText, pct,
  mechValue, mechText, mechDeltaText, fmtMult,
  getComboMax, hasCombo, getComboStreak, getComboMult, comboHit, getResonanceFrac, getResonanceBonus,
  getStartCapital, getOfflineMult, getCritChance, getDiscountMult, getAutoClickRate,
  getInsightBonus, insightsFor, getRebirthGain, knowledgeForInsights,
  getAchievementCount, getAchievementBonus, achievementValue, achievementTarget,
  mechReqResets, isMechUnlocked, mechReqText,
  getExamsPassed, getCurrentExam, getExamBonus, getUpgradeLevels, examReqValue, examReqMet,
  getMilestoneCount, getMilestoneMult, getNextMilestone, getMilestoneProgress,
  getGlobalMult, getClickMult, getGenMult, getClickBase, getClickPower, getHyperMult, getManualClickPower, getGenUnit, getGenIncome, getPerSecond,
  costFor, maxAffordable, getBuyCount,
  addKnowledge,
  fmt, fmtTime
});

})();