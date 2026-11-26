/* =====================================================================
   exams.js — ЭКЗАМЕНЫ И ГЕРОИ: окно экзаменов, испытание на кнопке мозга, герои вокруг нейроядра.
   Данные — EXAMS / EXAM_CFG (data.js); допуск и бонус к пассиву — formulas.js
   (getCurrentExam, examReqMet, getExamBonus); прогресс — SC.state.exams.passed (не сбрасывается Перерождением).
   Идущее испытание живёт в SC.temp.exam (не сохраняется): { idx, def, clicks, left, idle }.
     • клики приходят из ui.js (doClick → SC.examClick), время и откат — из game.js (tick → SC.examTick);
     • пауза между кликами дольше EXAM_CFG.idleGrace с запускает плавный откат (EXAM_CFG.rollback кликов/с);
     • на время экзамена Авто-синапс (game.js) и нейроимпульсы (pulse.js) на паузе.
   Взнос списывается при старте и сохраняется сразу: перезагрузка страницы посреди экзамена = провал.
   Подключается ПОСЛЕ pulse.js, ПЕРЕД game.js. Без этого модуля или разметки игра работает без экзаменов.
   ===================================================================== */
(function(){
'use strict';
if (!window.SC || !SC.ready || !SC.renderAll) return;   // core.js / ui.js не загрузились

const {
  $, ICONS, EXAMS, EXAM_CFG, temp,
  save, fmt, pct, setText, toast, updateHUD,
  getExamsPassed, getCurrentExam, getExamBonus, examReqValue, examReqMet,
  playUi, playDeny, playExamStart, playExamWin, playExamFail
} = SC;

const btn = $('examBtn'), dot = $('examDot'), overlay = $('examOverlay'), body = $('examBody'),
      ring = $('heroRing'), hud = $('examHud'), tabMine = $('tab-mine');
if (!btn || !dot || !overlay || !body || !ring || !hud || !tabMine) return;   // старый index.html без разметки экзаменов
if (!EXAMS.length) { btn.hidden = true; return; }                             // старый data.js без экзаменов

const hudCount = $('exCount'), hudTime = $('exTime'), hudFill = $('exFill'), hudHint = $('exHint');
const HERO_ANGLES = [-55, 55, -110, 110, 0, -150, 150];   // угол героя (градусы от верха, по часовой); порядок = порядок экзаменов
let refs = {};                                            // ссылки на DOM карточки текущего экзамена

/* ---------- Герои вокруг нейроядра ---------- */
function renderHeroes(){
  ring.querySelectorAll('.heroSlot,.heroPing').forEach(n => n.remove());
  const passed = getExamsPassed();
  for (let i = 0; i < passed; i++) {
    const hero = EXAMS[i].hero;
    const a = HERO_ANGLES[i % HERO_ANGLES.length] * Math.PI / 180;
    const sx = Math.sin(a).toFixed(3), sy = (-Math.cos(a)).toFixed(3), dl = (i * 0.37).toFixed(2) + 's';

    const ping = document.createElement('div');          // циановая вспышка на контуре мозга (в момент «нажатия» героя)
    ping.className = 'heroPing';
    ping.style.setProperty('--sx', sx); ping.style.setProperty('--sy', sy); ping.style.setProperty('--dl', dl);

    const slot = document.createElement('div');
    slot.className = 'heroSlot' + (i % 2 ? ' alt' : '');
    slot.style.setProperty('--sx', sx); slot.style.setProperty('--sy', sy); slot.style.setProperty('--dl', dl);
    slot.innerHTML = '<div class="hero"><svg viewBox="0 0 24 24">' + (ICONS[hero.icon] || ICONS.tutor) + '</svg></div><div class="heroRole"></div>';
    slot.querySelector('.heroRole').textContent = hero.role;

    ring.appendChild(ping);
    ring.appendChild(slot);
  }
}

/* ---------- Окно экзаменов ---------- */
function buildSheet(){
  body.innerHTML = '';
  refs = {};
  const passed = getExamsPassed(), cur = getCurrentExam();

  const bonus = document.createElement('div');
  bonus.className = 'exBonus';
  bonus.id = 'examBonus';
  body.appendChild(bonus);

  if (cur) {
    const card = document.createElement('div');
    card.className = 'card examCard';
    card.innerHTML =
      '<h3></h3>' +
      '<div class="exName"></div>' +
      '<p class="exDesc"></p>' +
      '<div class="row ex"><span>Допуск</span><span class="exReq"></span></div>' +
      '<div class="exSub"></div>' +
      '<div class="row ex"><span>Взнос</span><span class="exFee"></span></div>' +
      '<div class="row ex"><span>Цель</span><span class="exGoal"></span></div>' +
      '<div class="row ex"><span>Награда</span><span class="exRew"></span></div>' +
      '<div class="row ex"><span>Герой</span><span class="exHero"></span></div>' +
      '<p class="exNote">Взнос списывается при старте и не возвращается при провале. Пауза между кликами дольше ' + EXAM_CFG.idleGrace + ' с откатывает набранные клики. Авто-синапс на время экзамена отключается.</p>' +
      '<button class="btn" id="examStart" type="button">Сдать экзамен</button>';
    card.querySelector('h3').textContent = 'Экзамен ' + (passed + 1) + ' из ' + EXAMS.length;
    card.querySelector('.exName').textContent = cur.name;
    card.querySelector('.exDesc').textContent = cur.desc;
    card.querySelector('.exSub').textContent = cur.reqText;
    setText(card.querySelector('.exFee'), fmt(cur.fee) + ' Знаний');
    setText(card.querySelector('.exGoal'), cur.clicks + ' кликов за ' + cur.seconds + ' с');
    setText(card.querySelector('.exRew'), '+' + pct(cur.reward) + '% к пассиву');
    setText(card.querySelector('.exHero'), cur.hero.role);
    refs.req = card.querySelector('.exReq');
    refs.fee = card.querySelector('.exFee');
    refs.btn = card.querySelector('#examStart');
    refs.btn.addEventListener('click', startExam);
    body.appendChild(card);
  } else {
    const done = document.createElement('div');
    done.className = 'card';
    done.innerHTML = '<h3>Все экзамены сданы</h3><p>Ты прошёл путь от школьника до директора. Бонус к пассивному доходу и герои остаются навсегда.</p>';
    body.appendChild(done);
  }

  const lbl = document.createElement('div');
  lbl.className = 'secLabel';
  lbl.textContent = 'Путь экзаменов';
  body.appendChild(lbl);
  EXAMS.forEach((d, i) => {
    const el = document.createElement('div');
    el.className = 'exItem ' + (i < passed ? 'passed' : i === passed ? 'cur' : 'locked');
    el.innerHTML = '<span class="exN"></span><span class="exT"></span><span class="exS"></span>';
    el.children[0].textContent = i < passed ? '✓' : String(i + 1);
    el.children[1].textContent = d.name;
    el.children[2].textContent = '+' + pct(d.reward) + '%';
    body.appendChild(el);
  });
}

/* Обновляет тексты, состояние кнопки и индикатор «готов к сдаче» (DOM карточки не пересоздаётся) */
function updateExamUI(){
  const cur = getCurrentExam(), active = !!temp.exam;
  const k = SC.state.res.knowledge;
  const reqOk = cur ? examReqMet(cur) : false;
  const feeOk = cur ? k >= cur.fee : false;
  const ready = !!cur && reqOk && feeOk && !active;
  dot.classList.toggle('on', ready);
  setText($('examBonus'), 'Бонус к пассиву от экзаменов: +' + pct(getExamBonus()) + '%');
  if (!cur || !refs.req) return;
  const need = cur.req.value, have = Math.min(need, Math.floor(examReqValue(cur)));
  setText(refs.req, (reqOk ? '✓ ' : '') + fmt(have) + ' / ' + fmt(need));
  refs.req.classList.toggle('ok', reqOk); refs.req.classList.toggle('bad', !reqOk);
  refs.fee.classList.toggle('ok', feeOk); refs.fee.classList.toggle('bad', !feeOk);
  refs.btn.disabled = !(reqOk && feeOk) || active;
  setText(refs.btn, !reqOk ? 'Нет допуска' : !feeOk ? 'Не хватает Знаний на взнос' : 'Сдать экзамен');
}

function openSheet(){
  if (temp.exam) return;
  updateExamUI();
  overlay.hidden = false;
  playUi();
}
function closeSheet(){ overlay.hidden = true; }

btn.addEventListener('click', openSheet);
$('examClose').addEventListener('click', () => { closeSheet(); playUi(); });
overlay.addEventListener('click', e => { if (e.target === overlay) closeSheet(); });

/* ---------- Сообщение над мозгом (в стиле карточек нейроимпульсов) ---------- */
function showMsg(title, value, bad){
  const el = document.createElement('div');
  el.className = 'pulseMsg' + (bad ? ' bad' : '');
  el.innerHTML = '<b></b><span></span>';
  el.firstChild.textContent = title;
  el.lastChild.textContent = value;
  ring.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

/* ---------- Испытание ---------- */
function updateExamHud(){
  const ex = temp.exam;
  if (!ex) return;
  const t = Math.max(0, ex.left);
  setText(hudCount, Math.floor(ex.clicks) + ' / ' + ex.def.clicks);
  setText(hudTime, (t < 10 ? '0' : '') + t.toFixed(1) + ' сек');
  hudFill.style.width = Math.min(100, ex.clicks / ex.def.clicks * 100).toFixed(1) + '%';
  hud.classList.toggle('slip', ex.idle > EXAM_CFG.idleGrace && ex.clicks > 0);   // идёт откат
}

function startExam(){
  const cur = getCurrentExam();
  if (!cur || temp.exam) return;
  if (!examReqMet(cur)) { playDeny(); toast('Нет допуска к экзамену'); return; }
  if (SC.state.res.knowledge < cur.fee) { playDeny(); toast('Не хватает Знаний на взнос'); return; }
  SC.state.res.knowledge -= cur.fee;
  save();                                                  // взнос списан окончательно (перезагрузка = провал)
  temp.exam = { idx: getExamsPassed(), def: cur, clicks: 0, left: cur.seconds, idle: 0 };
  tabMine.classList.add('examOn');
  closeSheet();
  playExamStart();
  updateExamHud();
  updateHUD();
  updateExamUI();
}

function endExam(){
  temp.exam = null;
  tabMine.classList.remove('examOn');
  hud.classList.remove('slip');
}

function winExam(){
  const ex = temp.exam;
  if (!ex) return;
  endExam();
  SC.state.exams.passed = Math.max(getExamsPassed(), ex.idx + 1);   // бонус к пассиву считает formulas.js (getExamBonus)
  save();
  renderExams();                                           // новый герой появляется вокруг мозга
  updateHUD();                                             // «в секунду» с новым бонусом
  playExamWin();
  showMsg('Экзамен сдан', ex.def.name);
  toast('🎓 ' + ex.def.name + ' сдан! Пассив +' + pct(ex.def.reward) + '% · герой: ' + ex.def.hero.role);
}

function failExam(){
  if (!temp.exam) return;
  endExam();
  playExamFail();
  showMsg('Экзамен провален', 'Взнос сгорел', true);
  toast('Экзамен провален! Взнос сгорел');
  updateExamUI();
}

/* Клик по нейроядру (вызывает ui.js → doClick) */
function examClick(){
  const ex = temp.exam;
  if (!ex) return;
  ex.clicks += 1;
  ex.idle = 0;
  if (ex.clicks >= ex.def.clicks) winExam(); else updateExamHud();
}

/* Время и откат (вызывает game.js → tick каждые 100 мс) */
function examTick(dt){
  const ex = temp.exam;
  if (!ex) return;
  ex.left -= dt;
  ex.idle += dt;
  if (ex.idle > EXAM_CFG.idleGrace && ex.clicks > 0) ex.clicks = Math.max(0, ex.clicks - EXAM_CFG.rollback * dt);
  if (ex.left <= 0) { ex.left = 0; failExam(); return; }
  updateExamHud();
}

function renderExams(){
  if (temp.exam) endExam();     // состояние заменили (импорт / сброс): незавершённый экзамен отменяется
  closeSheet();
  renderHeroes();
  buildSheet();
  updateExamUI();
}

/* =====================================================================
   ЭКСПОРТ В ОБЩИЙ ОБЪЕКТ SC
   ===================================================================== */
Object.assign(SC, { renderExams, updateExamUI, examClick, examTick, startExam });

})();
