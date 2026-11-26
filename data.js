/* =====================================================================
   data.js — ВСЕ СПИСКИ И ПАРАМЕТРЫ ИГРЫ (только данные, без логики)
   Подключается в index.html ПЕРВЫМ (перед core.js).
   Формулы, которые используют эти параметры, находятся в formulas.js.
   v0.8.0: добавлены CLICK_MECHANICS и иконка wave.
   v0.8.3: у механик клика поле reqResets (нужное число Перерождений для покупки); достижение «Красный аттестат» (type:'all').
   v0.8.1: механика «Шанс «Эврики»» удалена; «Серия кликов» и «Резонанс знаний» ослаблены и подорожали ×2.5.
   v0.8.4: по достижению за каждый навык Озарения (type:'skill', группа «Навыки Озарения»); всего 28 достижений.
   ===================================================================== */
(function(){
'use strict';

/* SVG-иконки (внутренности <svg viewBox="0 0 24 24">, stroke рисует CSS) */
const ICONS = {
  bulb:    '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  pencil:  '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  star:    '<polygon points="12 2 15 9 22 9.5 17 14.5 18.5 22 12 18 5.5 22 7 14.5 2 9.5 9 9"/>',
  book:    '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  notes:   '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
  tutor:   '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  library: '<rect x="3" y="4" width="4" height="17" rx="1"/><rect x="9" y="3" width="4" height="18" rx="1"/><path d="M15 6l4-1 3 15-4 1z"/>',
  flask:   '<path d="M9 3h6M10 3v6L4 20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1l-6-11V3"/><path d="M7.5 15h9"/>',
  atom:    '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>',
  coins:   '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  moon:    '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  bolt:    '<polygon points="13 2 4 14 12 14 11 22 20 10 12 10"/>',
  tag:     '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
  cursor:  '<path d="M5 3l14 7-6 2-2 6z"/>',
  trophy:  '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7"/><polyline points="21 3 21 9 15 9"/>',
  lock:    '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  gear:    '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  wave:    '<path d="M2 12h3l2-6 4 12 3-9 2 3h6"/>',
  exam:    '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16l1.5 1.5L14 14"/>',
  /* Герои экзаменов (по одному на экзамен) */
  hero_pupil:    '<circle cx="12" cy="8" r="3.5"/><path d="M5 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/><path d="M9 14.8L8 19M15 14.8L16 19"/>',
  hero_pupilf:   '<circle cx="12" cy="8.5" r="3.5"/><path d="M8.5 7.5C6 8 5.5 11 6.5 13M15.5 7.5C18 8 18.5 11 17.5 13"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6"/>',
  hero_prefect:  '<circle cx="12" cy="7" r="3.3"/><path d="M5 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/><polygon points="12 15.8 12.9 17.5 14.7 17.7 13.4 19 13.7 20.8 12 19.9 10.3 20.8 10.6 19 9.3 17.7 11.1 17.5"/>',
  hero_tutor:    '<circle cx="12" cy="8" r="3.8"/><circle cx="10.4" cy="8" r="1.2"/><circle cx="13.6" cy="8" r="1.2"/><path d="M11.6 8h.8"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6"/>',
  hero_teacher:  '<circle cx="12" cy="9.5" r="3.4"/><circle cx="12" cy="4.2" r="1.6"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6"/><path d="M20.5 11.5l-4.5 4.5"/>',
  hero_prof:     '<path d="M3 8l9-4 9 4-9 4z"/><path d="M7 10.5V14c0 1.5 2.2 3 5 3s5-1.5 5-3v-3.5"/><path d="M21 8v5"/><path d="M6 21c0-2 2.5-3.5 6-3.5s6 1.5 6 3.5"/>',
  hero_director: '<circle cx="12" cy="7.5" r="3.5"/><path d="M5 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/><path d="M12 14.8l-1.4 1.9 1.4 4.3 1.4-4.3z"/>'
};

/* Прокачка клика: уровневое улучшение (+perLevel знаний за клик за уровень) */
const CLICK_UPGRADES = [
  { id:'power', icon:'bulb', name:'Сила мысли', desc:'Каждый уровень добавляет +1 знание за клик.',
    baseCost:15, growth:1.15, perLevel:1 }
];

/* Механики клика: уровневые улучшения с лимитом уровней (max), меняют сам процесс клика.
   Лежат в state.upgrades (сбрасываются Перерождением), в допуск к экзаменам НЕ входят.
   Значения считает formulas.js (mechValue):
     combo     — максимум множителя серии = 1 + ур × perLevel (ур 10 → ×1.5); серия растёт на step за каждый клик с паузой не больше window секунд;
     resonance — доля текущего дохода в секунду, добавляемая к каждому ручному клику = ур × perLevel (ур 20 → 6%).
   reqResets — сколько Перерождений нужно, чтобы улучшение стало доступно для покупки (0/нет поля = без ограничения).
   Уровни, купленные до введения порога (старые сейвы), сохраняются и продолжают работать; докупать их нельзя до порога.
   v0.8.1: бонусы урезаны, цены выросли в 2.5 раза (механика «Шанс «Эврики»» удалена). */
const CLICK_MECHANICS = [
  { id:'combo', icon:'cursor', name:'Серия кликов',
    desc:'Кликай без пауз (меньше 0,8 с между нажатиями): серия растёт, а вместе с ней небольшой множитель ручного клика. Каждый уровень повышает максимум серии на ×0,05 (до ×1,5).',
    baseCost:2000, growth:1.8, max:10, mech:true, perLevel:0.05, step:0.05, window:0.8, reqResets:5 },
  { id:'resonance', icon:'wave', name:'Резонанс знаний',
    desc:'Каждый ручной клик дополнительно приносит малую часть твоего дохода в секунду. Каждый уровень — +0,3% дохода за клик (максимум 6%).',
    baseCost:12500, growth:1.5, max:20, mech:true, perLevel:0.003, reqResets:1 }
];

/* Одноразовые множители клика */
const ONE_TIME = [
  { id:'pencil', icon:'pencil', name:'Острый карандаш',     desc:'Знания за клик ×2.', cost:1000,  mult:2, once:true },
  { id:'cheat',  icon:'star',   name:'Шпаргалка отличника', desc:'Знания за клик ×2.', cost:25000, mult:2, once:true }
];

/* Пассивные источники: cps — знаний в секунду за 1 уровень; цена растёт ×1.15 за уровень */
const GENERATORS = [
  { id:'books',   icon:'book',    name:'Чтение книг',         desc:'Абонемент в библиотеку и тихие вечера.',        baseCost:15,      growth:1.15, cps:0.1  },
  { id:'notes',   icon:'notes',   name:'Конспекты',           desc:'Аккуратные записи на каждом уроке.',            baseCost:100,     growth:1.15, cps:1    },
  { id:'tutor',   icon:'tutor',   name:'Репетитор',           desc:'Личный наставник объясняет сложное просто.',    baseCost:1100,    growth:1.15, cps:8    },
  { id:'library', icon:'library', name:'Школьная библиотека', desc:'Целый зал знаний в твоём распоряжении.',        baseCost:12000,   growth:1.15, cps:47   },
  { id:'lab',     icon:'flask',   name:'Лаборатория',         desc:'Опыты, формулы и открытия каждый день.',        baseCost:130000,  growth:1.15, cps:260  },
  { id:'quantum', icon:'atom',    name:'Квантовый супермозг', desc:'Знает всё сразу — во всех вселенных.',          baseCost:1400000, growth:1.15, cps:1400 }
];

/* Параметры Перерождения.
   Озарения = floor( (Знания за ран / divisor) ^ exponent ), но не меньше 0 при Знаниях < minKnowledge.
   Бонус ко всем Знаниям = bonusPerPoint * (всего полученных Озарений). */
const PRESTIGE_CFG = {
  minKnowledge:  100000,
  divisor:       100000,
  exponent:      0.5,
  bonusPerPoint: 0.1
};

/* Навыки Озарения (постоянные). Стоимость уровня = ceil(baseCost * growth^уровень) Озарений.
   Дополнительные параметры (base, mult, perLevel, critMult) читает formulas.js в skillValue(). */
const PRESTIGE_SKILLS = [
  { id:'capital',  icon:'coins', name:'Стартовые Знания',
    desc:'После Перерождения ты сразу получаешь запас Знаний, а не начинаешь с нуля. 1 уровень — 200 Знаний, каждый следующий — в 4 раза больше.',
    baseCost:1, growth:2,   max:5,  base:200, mult:4 },
  { id:'offline',  icon:'moon',  name:'Учёба во сне',
    desc:'Пока игра закрыта, пассивный доход продолжает копиться (до 8 часов). Без навыка ты получаешь 100% этого дохода, каждый уровень добавляет ещё +20%.',
    baseCost:2, growth:2,   max:5,  perLevel:0.2 },
  { id:'crit',     icon:'bolt',  name:'Удачный клик',
    desc:'Каждый ручной клик может принести в 5 раз больше Знаний. Каждый уровень добавляет +3% к шансу (максимум 30%).',
    baseCost:2, growth:1.6, max:10, perLevel:0.03, critMult:5 },
  { id:'discount', icon:'tag',   name:'Скидка на улучшения',
    desc:'Делает уровневые улучшения («Сила мысли», механики клика и все источники) дешевле на 3% за уровень, максимум −30%. На одноразовые улучшения не действует.',
    baseCost:3, growth:1.6, max:10, perLevel:0.03 },
  /* Автоматизация (v0.6.0) */
  { id:'autoclick', icon:'cursor', name:'Авто-синапс',
    desc:'Нейроядро кликает само: 1 авто-клик в секунду за каждый уровень. Сила авто-клика равна обычному клику (без Гиперфокуса, серии, крита и резонанса). Во время экзамена не работает.',
    baseCost:2, growth:1.5, max:10, perLevel:1 }
];

/* Множители-вехи пассивных источников: каждые step уровней доход источника умножается на mult
   (на 25, 50, 75... уровне; эффекты перемножаются: на 50-м уровне ×4, на 100-м ×16). */
const MILESTONE_CFG = {
  step: 25,
  mult: 2
};

/* Достижения: каждое открытое даёт постоянный бонус bonusPer ко всем Знаниям (складывается с бонусом Озарений). */
const ACH_CFG = {
  bonusPer: 0.02
};

/* Список достижений (28, включая финальное «Красный аттестат»). type: 'clicks' — кликов всего, 'total' — Знаний за всё время,
   'level' — текущий уровень источника gen, 'resets' — число Перерождений, 'skill' — уровень навыка Озарения skill (id из PRESTIGE_SKILLS), 'exam' — сколько экзаменов сдано (target = номер экзамена), 'all' — «Красный аттестат»: открыты ВСЕ остальные достижения (target не задаётся — считается динамически в formulas.js: число достижений без type:'all'). target — порог.
   Порядок = порядок на вкладке; group — заголовок раздела (одинаковые группы идут подряд). Достижение type:'all' всегда показывается и проверяется последним (achievements.js). */
const ACHIEVEMENTS = [
  { id:'clicks_100',   group:'Клики', icon:'cursor',  name:'Первый стук',        desc:'Сделай 100 кликов по нейроядру.',      type:'clicks', target:100 },
  { id:'clicks_1k',    group:'Клики', icon:'cursor',  name:'Разминка',           desc:'Сделай 1 000 кликов.',                  type:'clicks', target:1000 },
  { id:'clicks_10k',   group:'Клики', icon:'cursor',  name:'Железные пальцы',    desc:'Сделай 10 000 кликов.',                 type:'clicks', target:10000 },
  { id:'clicks_50k',   group:'Клики', icon:'cursor',  name:'Неутомимый',         desc:'Сделай 50 000 кликов.',                 type:'clicks', target:50000 },

  { id:'know_1k',      group:'Знания', icon:'bulb',    name:'Первая тысяча',      desc:'Накопи 1 000 Знаний за всё время.',     type:'total', target:1e3 },
  { id:'know_100k',    group:'Знания', icon:'star',    name:'Отличник',           desc:'Накопи 100 000 Знаний за всё время.',   type:'total', target:1e5 },
  { id:'know_10m',     group:'Знания', icon:'book',    name:'Эрудит',             desc:'Накопи 10 млн Знаний за всё время.',    type:'total', target:1e7 },
  { id:'know_1b',      group:'Знания', icon:'library', name:'Энциклопедия',       desc:'Накопи 1 млрд Знаний за всё время.',    type:'total', target:1e9 },
  { id:'know_1t',      group:'Знания', icon:'atom',    name:'Всезнайка',          desc:'Накопи 1 трлн Знаний за всё время.',    type:'total', target:1e12 },

  { id:'gen_books_50',   group:'Источники', icon:'book',   name:'Книголюб',          desc:'Подними «Чтение книг» до 50 уровня.',        type:'level', gen:'books',   target:50 },
  { id:'gen_notes_25',   group:'Источники', icon:'notes',  name:'Конспектор',        desc:'Подними «Конспекты» до 25 уровня.',          type:'level', gen:'notes',   target:25 },
  { id:'gen_tutor_25',   group:'Источники', icon:'tutor',  name:'Любимый ученик',    desc:'Подними «Репетитора» до 25 уровня.',         type:'level', gen:'tutor',   target:25 },
  { id:'gen_lab_25',     group:'Источники', icon:'flask',  name:'Юный учёный',       desc:'Подними «Лабораторию» до 25 уровня.',        type:'level', gen:'lab',     target:25 },
  { id:'gen_quantum_10', group:'Источники', icon:'atom',   name:'Квантовый скачок',  desc:'Подними «Квантовый супермозг» до 10 уровня.', type:'level', gen:'quantum', target:10 },

  { id:'rebirth_1',    group:'Перерождение', icon:'refresh', name:'Новая жизнь',   desc:'Соверши первое Перерождение.',          type:'resets', target:1 },

  /* За каждый навык Озарения — достижение за 1-й купленный уровень (skill = id навыка из PRESTIGE_SKILLS). Новый навык → добавить сюда своё достижение type:'skill'. */
  { id:'skill_capital',  group:'Навыки Озарения', icon:'coins',  name:'Запас на старте',   desc:'Купи 1-й уровень навыка «Стартовые Знания».',   type:'skill', skill:'capital',   target:1 },
  { id:'skill_offline',  group:'Навыки Озарения', icon:'moon',   name:'Сонное царство',    desc:'Купи 1-й уровень навыка «Учёба во сне».',        type:'skill', skill:'offline',   target:1 },
  { id:'skill_crit',     group:'Навыки Озарения', icon:'bolt',   name:'Везунчик',          desc:'Купи 1-й уровень навыка «Удачный клик».',        type:'skill', skill:'crit',      target:1 },
  { id:'skill_discount', group:'Навыки Озарения', icon:'tag',    name:'Умный покупатель',  desc:'Купи 1-й уровень навыка «Скидка на улучшения».', type:'skill', skill:'discount',  target:1 },
  { id:'skill_autoclick',group:'Навыки Озарения', icon:'cursor', name:'Само пошло',        desc:'Купи 1-й уровень навыка «Авто-синапс».',         type:'skill', skill:'autoclick', target:1 },

  /* За каждый сданный экзамен (id = 'exam_' + id экзамена из EXAMS; открываются сразу после сдачи) */
  { id:'exam_self',    group:'Экзамены', icon:'exam',   name:'Сам справился',   desc:'Сдай экзамен «Самостоятельная работа».', type:'exam', target:1 },
  { id:'exam_test',    group:'Экзамены', icon:'exam',   name:'Без двоек',       desc:'Сдай экзамен «Контрольная работа».',     type:'exam', target:2 },
  { id:'exam_vpr',     group:'Экзамены', icon:'exam',   name:'Выше среднего',   desc:'Сдай экзамен «ВПР».',                    type:'exam', target:3 },
  { id:'exam_oge',     group:'Экзамены', icon:'exam',   name:'Девятиклассник',  desc:'Сдай экзамен «ОГЭ (9 класс)».',          type:'exam', target:4 },
  { id:'exam_ege',     group:'Экзамены', icon:'star',   name:'Выпускник',       desc:'Сдай экзамен «ЕГЭ (11 класс)».',         type:'exam', target:5 },
  { id:'exam_session', group:'Экзамены', icon:'book',   name:'Сессия закрыта',  desc:'Сдай экзамен «Университетская сессия».', type:'exam', target:6 },
  { id:'exam_thesis',  group:'Экзамены', icon:'trophy', name:'Защитился',       desc:'Сдай экзамен «Защита диссертации».',     type:'exam', target:7 },

  /* Финал: открывается, когда открыты все остальные достижения (число не вшито — берётся из этого списка) */
  { id:'red_certificate', group:'Финал', icon:'trophy', name:'Красный аттестат', desc:'Открой все остальные достижения.', type:'all' }
];

/* Нейроимпульсы (активные бонусы на вкладке «Добыча»): задержки и длительности — в секундах.
   Всплеск данных: Знания = max(surgeSeconds × доход/с, surgeMinClicks × сила клика).
   Гиперфокус: ×hyperMult к РУЧНЫМ кликам на hyperDuration секунд. */
const PULSE_CFG = {
  minDelay: 90, maxDelay: 150,
  lifetime: 12,
  surgeSeconds: 30, surgeMinClicks: 50,
  hyperMult: 3, hyperDuration: 15
};

/* Параметры испытания экзамена: пауза между кликами дольше idleGrace секунд запускает откат кликов со скоростью rollback кликов/сек */
const EXAM_CFG = { idleGrace: 0.6, rollback: 3 };

/* Экзамены: проходят строго по порядку, прогресс (state.exams.passed) не сбрасывается Перерождением.
   req: { type:'levels' (сумма уровней улучшений клика и источников) | 'resets' (совершённые Перерождения), value }.
   fee — взнос в Знаниях (списывается при старте, при провале не возвращается). Испытание: clicks кликов за seconds секунд.
   reward — постоянная прибавка к пассивному доходу (складывается: сданные экзамены дают Σ reward, множитель пассива ×(1 + Σ)).
   hero — персонаж вокруг нейроядра (icon из ICONS, role — подпись). */
const EXAMS = [
  { id:'self',    name:'Самостоятельная работа', desc:'Первая проверка: докажи, что знания держатся.',
    req:{ type:'levels', value:15 }, reqText:'15 уровней любых улучшений',
    fee:250, clicks:35, seconds:10, reward:0.15, hero:{ icon:'hero_pupil', role:'Школьник' } },
  { id:'test',    name:'Контрольная работа', desc:'Темп выше, ошибок меньше.',
    req:{ type:'levels', value:50 }, reqText:'50 уровней любых улучшений',
    fee:5000, clicks:48, seconds:12, reward:0.25, hero:{ icon:'hero_pupilf', role:'Школьница' } },
  { id:'vpr',     name:'ВПР', desc:'Всероссийская проверка: класс смотрит на твой результат.',
    req:{ type:'levels', value:120 }, reqText:'120 уровней любых улучшений',
    fee:75000, clicks:65, seconds:15, reward:0.35, hero:{ icon:'hero_prefect', role:'Староста' } },
  { id:'oge',     name:'ОГЭ (9 класс)', desc:'Первый серьёзный экзамен. Нужен опыт Перерождения.',
    req:{ type:'resets', value:1 }, reqText:'минимум 1 Перерождение',
    fee:1000000, clicks:80, seconds:18, reward:0.50, hero:{ icon:'hero_tutor', role:'Репетитор' } },
  { id:'ege',     name:'ЕГЭ (11 класс)', desc:'Главный школьный экзамен. Выносливость решает.',
    req:{ type:'resets', value:3 }, reqText:'3 Перерождения',
    fee:15000000, clicks:95, seconds:20, reward:0.75, hero:{ icon:'hero_teacher', role:'Учительница' } },
  { id:'session', name:'Университетская сессия', desc:'Недели подготовки сжаты в секунды.',
    req:{ type:'resets', value:7 }, reqText:'7 Перерождений',
    fee:25000000, clicks:115, seconds:22, reward:1.00, hero:{ icon:'hero_prof', role:'Профессор' } },
  { id:'thesis',  name:'Защита диссертации', desc:'Финал: комиссия ждёт безупречного ритма.',
    req:{ type:'resets', value:15 }, reqText:'15 Перерождений',
    fee:100000000, clicks:135, seconds:25, reward:1.50, hero:{ icon:'hero_director', role:'Директор' } }
];

window.GAME_DATA = {
  ICONS: ICONS,
  CLICK_UPGRADES: CLICK_UPGRADES,
  CLICK_MECHANICS: CLICK_MECHANICS,
  ONE_TIME: ONE_TIME,
  GENERATORS: GENERATORS,
  PRESTIGE_CFG: PRESTIGE_CFG,
  PRESTIGE_SKILLS: PRESTIGE_SKILLS,
  MILESTONE_CFG: MILESTONE_CFG,
  ACH_CFG: ACH_CFG,
  ACHIEVEMENTS: ACHIEVEMENTS,
  PULSE_CFG: PULSE_CFG,
  EXAM_CFG: EXAM_CFG,
  EXAMS: EXAMS
};

})();