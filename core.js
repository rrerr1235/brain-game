/* =====================================================================
   core.js — ЯДРО: константы, данные, state, миграции, сохранение.
   Подключается ПОСЛЕ data.js. Создаёт общий объект window.SC,
   через который модули (formulas.js, audio.js, ui.js, ui_tabs.js, achievements.js, game.js)
   видят друг друга.
   ВАЖНО: state может быть заменён целиком (импорт, сброс), поэтому
   во всех модулях всегда обращаемся к SC.state, а не копируем ссылку.
   v0.8.1: SAVE_VERSION 9 — миграция удаляет уровень убранной механики «Шанс «Эврики»».
   v0.8.2: SAVE_VERSION 10 — навык «Авто-архитектор» удалён; миграция чистит его уровень и ui.autoBuy (5 потраченных Озарений возвращаются).
   v0.8.3: только GAME_VERSION (формат сохранения прежний, SAVE_VERSION 10) — пороги Перерождений для механик клика, достижение «Красный аттестат».
   v0.8.4: только GAME_VERSION (SAVE_VERSION 10) — достижения за навыки Озарения (выдаются задним числом retro-проверкой на старте, миграция не нужна).
   ===================================================================== */
(function(){
'use strict';

const SC = window.SC = { ready: false };

/* Защита: data.js должен быть подключён перед core.js */
if (!window.GAME_DATA) {
  document.body.innerHTML = '<p style="padding:40px 20px;color:#fff;font:16px sans-serif">Не найден data.js. Положи его рядом с index.html и подключи перед core.js.</p>';
  return;
}

/* =====================================================================
   1. КОНСТАНТЫ
   ===================================================================== */
const GAME_VERSION = '0.8.4';
const SAVE_VERSION = 10;              // увеличивать при изменении структуры сейва + дописывать миграцию
const SAVE_KEY     = 'schoolClicker.save';
const BACKUP_KEY   = 'schoolClicker.backup';
const CORRUPT_KEY  = 'schoolClicker.corrupt';
const SAVE_PREFIX  = 'SCK1:';         // префикс кода экспорта (формат кода не менялся)
const AUTOSAVE_MS  = 5000;
const OFFLINE_CAP  = 8 * 3600;        // максимум секунд офлайн-прогресса

const $ = id => document.getElementById(id);

/* =====================================================================
   2. ДАННЫЕ ИЗ data.js
   ===================================================================== */
const D = window.GAME_DATA;
const ICONS = D.ICONS;
const CLICK_UPGRADES = D.CLICK_UPGRADES;
const CLICK_MECHANICS = D.CLICK_MECHANICS || [];          // механики клика (Серия кликов, Резонанс знаний)
const ONE_TIME = D.ONE_TIME;
const GENERATORS = D.GENERATORS;
const PCFG = D.PRESTIGE_CFG;
const PRESTIGE_SKILLS = D.PRESTIGE_SKILLS;
const MCFG = D.MILESTONE_CFG || { step: 25, mult: 2 };    // множители-вехи источников
const ACH_CFG = D.ACH_CFG || { bonusPer: 0.02 };          // бонус за достижение
const ACHIEVEMENTS = D.ACHIEVEMENTS || [];                // список достижений
const PULSE_CFG = D.PULSE_CFG || { minDelay: 90, maxDelay: 150, lifetime: 12, surgeSeconds: 30, surgeMinClicks: 50, hyperMult: 3, hyperDuration: 15 };   // нейроимпульсы
const EXAM_CFG = D.EXAM_CFG || { idleGrace: 0.6, rollback: 3 };     // параметры испытания экзамена
const EXAMS = D.EXAMS || [];                                        // 7 экзаменов (по порядку)

/* Временные эффекты (НЕ сохраняются, не относятся к данным игрока): pulse.js, exams.js, formulas.js, ui.js */
const temp = {
  hyperUntil: 0,     // Date.now() конца «Гиперфокуса»
  exam: null,        // идущее испытание { idx, def, clicks, left, idle } или null (exams.js; Авто-синапс и импульсы на это время на паузе)
  combo: { streak: 0, last: 0 }   // серия кликов: streak — число кликов в серии, last — Date.now() последнего клика (formulas.js, ui.js)
};

const ALL_DEFS = {};     // обычные улучшения и механики клика (state.upgrades)
CLICK_UPGRADES.concat(CLICK_MECHANICS, ONE_TIME, GENERATORS).forEach(d => { ALL_DEFS[d.id] = d; });
const MECH_DEFS = {};    // механики клика по id
CLICK_MECHANICS.forEach(d => { MECH_DEFS[d.id] = d; });
const SKILL_DEFS = {};   // навыки Озарения (state.prestige.skills)
PRESTIGE_SKILLS.forEach(d => { SKILL_DEFS[d.id] = d; });
const ACH_DEFS = {};     // достижения по id (state.achievements)
ACHIEVEMENTS.forEach(d => { ACH_DEFS[d.id] = d; });

/* =====================================================================
   3. STATE: ЕДИНСТВЕННОЕ МЕСТО ХРАНЕНИЯ ДАННЫХ
   Новые переменные добавляются ТОЛЬКО сюда (с дефолтом).
   Старые сейвы подхватят их через deepMerge.
   ===================================================================== */
const DEFAULT_STATE = {
  meta:     { saveVersion: SAVE_VERSION, created: 0, lastSave: 0, lastSeen: 0 },
  res:      { knowledge: 0 },
  stats:    { clicks: 0, totalKnowledge: 0, playTime: 0 },       // общая статистика: не сбрасывается Перерождением
  upgrades: {},                       // свободный словарь { [id]: уровень } (одноразовые: 0/1; механики клика — до max); сбрасывается Перерождением
  prestige: {
    points: 0,                        // Озарения: текущий баланс (тратятся на навыки)
    earned: 0,                        // Озарения: получено за всё время (от него считается бонус)
    resets: 0,                        // число Перерождений
    runKnowledge: 0,                  // Знания, накопленные в текущем ране (от них считаются Озарения)
    skills: {}                        // свободный словарь { [id навыка]: уровень }; не сбрасывается
  },
  achievements: {},                   // свободный словарь { [id достижения]: 1 }; не сбрасывается Перерождением
  exams:    { passed: 0 },            // сколько экзаменов сдано по порядку (0..7); не сбрасывается Перерождением; герои = сданные экзамены
  settings: { sound: true, music: true, volume: 0.6, musicVolume: 0.3 },   // sound — звуковые эффекты, music — фоновая музыка, volume 0..1 — громкость ЭФФЕКТОВ, musicVolume 0..1 — громкость музыки
  ui:       { upgTab: 'click', buyMode: '1' },   // 'click' | 'passive'; '1' | '10' | 'max'
  flags:    {}                        // произвольные флаги (туториал, достижения и т.п.)
};

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = v => JSON.parse(JSON.stringify(v));

/* Глубокое слияние: структура берётся из def, значения — из saved (если типы совпадают).
   Пустой объект {} в def считается свободным словарём и копируется из saved целиком. */
function deepMerge(def, saved){
  if (isObj(def)) {
    const savedObj = isObj(saved) ? saved : {};
    if (Object.keys(def).length === 0) return clone(savedObj);
    const out = {};
    for (const k of Object.keys(def)) {
      out[k] = Object.prototype.hasOwnProperty.call(savedObj, k)
        ? deepMerge(def[k], savedObj[k])
        : clone(def[k]);
    }
    return out;
  }
  if (Array.isArray(def)) return Array.isArray(saved) ? clone(saved) : clone(def);
  if (typeof def === 'number') return (typeof saved === 'number' && isFinite(saved)) ? saved : def;
  return (typeof saved === typeof def) ? saved : def;
}

/* Миграции старых сейвов (запускаются ДО deepMerge). */
function migrate(s){
  if (!isObj(s.meta)) s.meta = {};
  const from = typeof s.meta.saveVersion === 'number' ? s.meta.saveVersion : 0;
  // v1 -> v2: добавлен блок ui и уровни улучшений в upgrades — всё подхватывает deepMerge.
  // v2 -> v3: добавлены prestige.earned / runKnowledge / skills.
  //   Все Знания, накопленные до v0.3, считаем «знаниями текущего рана» — игрок сразу видит свои Озарения.
  if (from < 3) {
    if (!isObj(s.prestige)) s.prestige = {};
    const p = s.prestige;
    if (typeof p.runKnowledge !== 'number') {
      p.runKnowledge = (isObj(s.stats) && typeof s.stats.totalKnowledge === 'number') ? s.stats.totalKnowledge : 0;
    }
    if (typeof p.earned !== 'number') p.earned = (typeof p.points === 'number') ? p.points : 0;
  }
  // v3 -> v4: добавлен словарь achievements (достижения). Уже выполненные условия выдаются
  //   автоматически при первом запуске (retro-проверка в game.js), поэтому переносить нечего.
  if (from < 4) {
    if (!isObj(s.achievements)) s.achievements = {};
  }
  // v4 -> v5: v0.6.0 — навыки autoclick / architect (лежат в свободном словаре prestige.skills, миграция не нужна)
  //   и тумблер ui.autoBuy (по умолчанию ВКЛ). Прогресс не затрагивается.
  if (from < 5) {
    if (!isObj(s.ui)) s.ui = {};
    if (typeof s.ui.autoBuy !== 'boolean') s.ui.autoBuy = true;
  }
  // v5 -> v6: v0.7.0 — блок exams ({ passed: 0 }); безопасная инициализация счётчика Перерождений
  //   (prestige.resets нужен для допуска к экзаменам): если поля нет или оно битое — 0, а если Озарения уже получались — не меньше 1.
  if (from < 6) {
    if (!isObj(s.exams)) s.exams = { passed: 0 };
    if (!isObj(s.prestige)) s.prestige = {};
    const p6 = s.prestige;
    if (typeof p6.resets !== 'number' || !isFinite(p6.resets) || p6.resets < 0) p6.resets = 0;
    if (p6.resets < 1 && typeof p6.earned === 'number' && p6.earned > 0) p6.resets = 1;
  }
  // v6 -> v7: v0.7.1 — настройка фоновой музыки (по умолчанию ВКЛ) и достижения за уже сданные экзамены
  //   (по одному на экзамен, id = 'exam_' + id экзамена): выдаются сразу и без потери прогресса, +2% каждое.
  if (from < 7) {
    if (!isObj(s.settings)) s.settings = {};
    if (typeof s.settings.music !== 'boolean') s.settings.music = true;
    if (!isObj(s.achievements)) s.achievements = {};
    const passed7 = (isObj(s.exams) && typeof s.exams.passed === 'number' && isFinite(s.exams.passed)) ? Math.floor(s.exams.passed) : 0;
    EXAMS.forEach((d, i) => { if (i < passed7) s.achievements['exam_' + d.id] = 1; });
  }
  // v7 -> v8: v0.8.0 — отдельная громкость музыки settings.musicVolume (0..1). Раньше музыку регулировал общий ползунок volume,
  //   поэтому, чтобы музыка звучала так же, как раньше, берём volume / 2 (шина музыки усиливает musicVolume ×2, см. audio.js).
  //   Механики клика лежат в свободном словаре upgrades — миграция для них не нужна (уровень 0 = не куплено).
  if (from < 8) {
    if (!isObj(s.settings)) s.settings = {};
    if (typeof s.settings.musicVolume !== 'number' || !isFinite(s.settings.musicVolume)) {
      const v = s.settings.volume;
      s.settings.musicVolume = (typeof v === 'number' && isFinite(v)) ? Math.min(1, Math.max(0, v / 2)) : 0.3;
    }
  }
  // v8 -> v9: v0.8.1 — механика клика «Шанс «Эврики»» удалена: убираем её уровень из upgrades (потраченные Знания не возвращаются).
  //   Остальные механики (combo, resonance) остаются; их новые параметры подхватываются из data.js, уровни не меняются.
  if (from < 9) {
    if (isObj(s.upgrades)) delete s.upgrades.eureka;
  }
  // v9 -> v10: v0.8.2 — навык «Авто-архитектор» удалён целиком: убираем его уровень из prestige.skills и поле ui.autoBuy (тумблер автопокупки).
  //   Если навык был куплен, его цена (5 Озарений) возвращается в баланс points; earned (бонус Озарений) не трогаем. Остальной прогресс не затрагивается.
  if (from < 10) {
    if (isObj(s.ui)) delete s.ui.autoBuy;
    if (isObj(s.prestige) && isObj(s.prestige.skills)) {
      const lvA = s.prestige.skills.architect;
      if (typeof lvA === 'number' && isFinite(lvA) && lvA > 0) {
        const pts = (typeof s.prestige.points === 'number' && isFinite(s.prestige.points)) ? s.prestige.points : 0;
        s.prestige.points = pts + 5;
      }
      delete s.prestige.skills.architect;
    }
  }
  // пример на будущее:
  // if (from < 11) { s.res.newThing = s.res.oldThing || 0; delete s.res.oldThing; }
  s.meta.saveVersion = SAVE_VERSION;
  return s;
}

/* Проверка значений после слияния (защита от испорченных/ручных сейвов). */
function sanitize(s){
  if (!isFinite(s.res.knowledge) || s.res.knowledge < 0) s.res.knowledge = 0;
  for (const k of Object.keys(s.upgrades)) {
    const v = s.upgrades[k];
    let n = (typeof v === 'number' && isFinite(v) && v > 0) ? Math.floor(v) : 0;
    const d = ALL_DEFS[k];
    if (d && d.max && n > d.max) n = d.max;   // механики клика: уровень не больше max
    s.upgrades[k] = n;
  }
  const p = s.prestige;
  ['points', 'earned', 'resets', 'runKnowledge'].forEach(k => {
    if (typeof p[k] !== 'number' || !isFinite(p[k]) || p[k] < 0) p[k] = 0;
  });
  p.points = Math.floor(p.points); p.earned = Math.floor(p.earned); p.resets = Math.floor(p.resets);
  for (const id of Object.keys(p.skills)) {
    const d = SKILL_DEFS[id], v = p.skills[id];
    p.skills[id] = (d && typeof v === 'number' && isFinite(v) && v > 0) ? Math.min(d.max, Math.floor(v)) : 0;
  }
  for (const id of Object.keys(s.achievements)) {
    if (ACH_DEFS[id] && s.achievements[id]) s.achievements[id] = 1; else delete s.achievements[id];
  }
  s.exams.passed = (typeof s.exams.passed === 'number' && isFinite(s.exams.passed) && s.exams.passed > 0) ? Math.floor(s.exams.passed) : 0;   // верхний предел (число экзаменов) режет getExamsPassed()
  if (s.ui.upgTab !== 'click' && s.ui.upgTab !== 'passive') s.ui.upgTab = 'click';
  if (['1','10','max'].indexOf(s.ui.buyMode) < 0) s.ui.buyMode = '1';
  s.settings.volume = Math.min(1, Math.max(0, s.settings.volume));
  s.settings.musicVolume = Math.min(1, Math.max(0, s.settings.musicVolume));
  return s;
}

function freshState(){
  const s = clone(DEFAULT_STATE);
  s.meta.created = Date.now();
  return s;
}

function loadState(){
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch(e){}
  if (!raw) return freshState();
  try {
    const parsed = JSON.parse(raw);
    if (!isObj(parsed)) throw new Error('bad save');
    return sanitize(deepMerge(DEFAULT_STATE, migrate(parsed)));
  } catch(e) {
    try { localStorage.setItem(CORRUPT_KEY, raw); } catch(_){}
    return freshState();
  }
}

/* =====================================================================
   6. СОХРАНЕНИЕ / ЭКСПОРТ / ИМПОРТ (часть без UI; кнопки и toast — в ui.js)
   ===================================================================== */
function save(){
  try {
    SC.state.meta.lastSave = Date.now();
    SC.state.meta.lastSeen = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(SC.state));
  } catch(e){}
}
function backup(){
  try { localStorage.setItem(BACKUP_KEY, JSON.stringify(SC.state)); } catch(e){}
}
function toB64(str){
  const bytes = new TextEncoder().encode(str);
  let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b));
  return btoa(bin);
}
function fromB64(b64){
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function exportCode(){
  SC.state.meta.lastSave = Date.now();
  return SAVE_PREFIX + toB64(JSON.stringify(SC.state));
}
/* Разбор кода сохранения → готовый state. Бросает исключение, если код неверный. */
function parseSaveCode(text){
  text = text.replace(/\s+/g, '');
  if (text.indexOf(SAVE_PREFIX) !== 0) throw new Error('prefix');
  const parsed = JSON.parse(fromB64(text.slice(SAVE_PREFIX.length)));
  if (!isObj(parsed)) throw new Error('shape');
  return sanitize(deepMerge(DEFAULT_STATE, migrate(parsed)));
}

/* =====================================================================
   ЭКСПОРТ В ОБЩИЙ ОБЪЕКТ SC
   ===================================================================== */
Object.assign(SC, {
  // константы
  GAME_VERSION, SAVE_VERSION, SAVE_KEY, BACKUP_KEY, CORRUPT_KEY, SAVE_PREFIX, AUTOSAVE_MS, OFFLINE_CAP,
  // утилиты
  $, isObj, clone,
  // данные
  ICONS, CLICK_UPGRADES, CLICK_MECHANICS, MECH_DEFS, ONE_TIME, GENERATORS, PCFG, PRESTIGE_SKILLS, ALL_DEFS, SKILL_DEFS,
  MCFG, ACH_CFG, ACHIEVEMENTS, ACH_DEFS, PULSE_CFG, EXAM_CFG, EXAMS,
  // временные эффекты (не в сейве)
  temp,
  // state и работа с ним
  DEFAULT_STATE, deepMerge, migrate, sanitize, freshState, loadState,
  state: loadState(),
  save, backup, toB64, fromB64, exportCode, parseSaveCode
});

SC.ready = true;

})();