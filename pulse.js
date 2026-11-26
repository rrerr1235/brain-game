/* =====================================================================
   pulse.js — НЕЙРОИМПУЛЬСЫ: активные бонусы на вкладке «Добыча».
   Раз в 90–150 с (отсчёт идёт, только пока открыта «Добыча») поверх нейроядра появляется
   светящийся узел; если не нажать, он исчезает через 12 с. Тап даёт случайный эффект:
     • «Всплеск данных» — мгновенные Знания (30 с дохода, но не меньше 50 × сила клика);
     • «Гиперфокус» — ×3 к РУЧНЫМ кликам на 15 с (таймер под нейроядром).
   Параметры — PULSE_CFG (data.js). Состояние Гиперфокуса — SC.temp.hyperUntil (не сохраняется);
   множитель считает formulas.js (getHyperMult / getManualClickPower).
   Подключается ПОСЛЕ achievements.js, ПЕРЕД game.js. Без этого модуля игра работает, но без импульсов.
   ===================================================================== */
(function(){
'use strict';
if (!window.SC || !SC.ready || !SC.renderAll) return;   // core.js / ui.js не загрузились

const {
  $, PULSE_CFG, temp,
  addKnowledge, getPerSecond, getClickPower, fmt,
  setText, toast, updateHUD, playPulseSpawn, playPulseGet
} = SC;

const layer = $('pulseLayer'), bar = $('hyperBar'), brain = $('brainBtn');
if (!layer || !bar || !brain) return;                    // старый index.html без разметки импульсов

const barFill = bar.querySelector('i'), barTxt = bar.querySelector('span');

let elapsed = 0, delay = nextDelay(), last = Date.now();
let node = null, lifeTimer = null, warnTimer = null, hyperOn = false;

function nextDelay(){
  return PULSE_CFG.minDelay + Math.random() * (PULSE_CFG.maxDelay - PULSE_CFG.minDelay);
}

/* ---------- Узел ---------- */
function spawn(){
  if (node) return;
  node = document.createElement('button');
  node.type = 'button';
  node.className = 'pulseNode';
  node.setAttribute('aria-label', 'Нейроимпульс: нажми, чтобы получить бонус');
  node.style.left = (16 + Math.random() * 68).toFixed(1) + '%';
  node.style.top  = (16 + Math.random() * 68).toFixed(1) + '%';
  node.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); collect(); });
  layer.appendChild(node);
  playPulseSpawn();
  lifeTimer = setTimeout(() => removeNode('out'), PULSE_CFG.lifetime * 1000);
  warnTimer = setTimeout(() => { if (node) node.classList.add('warn'); }, Math.max(0, PULSE_CFG.lifetime - 3.5) * 1000);
}

function removeNode(cls){
  clearTimeout(lifeTimer); clearTimeout(warnTimer);
  const n = node;
  if (!n) return;
  node = null;
  elapsed = 0;
  delay = nextDelay();
  n.classList.remove('warn');
  n.classList.add(cls);
  setTimeout(() => n.remove(), 360);
}

/* ---------- Эффекты ---------- */
function showMsg(title, value){
  const el = document.createElement('div');
  el.className = 'pulseMsg';
  el.innerHTML = '<b></b><span></span>';
  el.firstChild.textContent = title;
  el.lastChild.textContent = value;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 2400);
}

function surge(){
  const gain = Math.max(getPerSecond() * PULSE_CFG.surgeSeconds, getClickPower() * PULSE_CFG.surgeMinClicks);
  addKnowledge(gain);
  updateHUD();
  showMsg('Всплеск данных', '+' + fmt(gain) + ' Знаний');
  toast('⚡ Нейроимпульс: всплеск данных +' + fmt(gain) + ' Знаний');
}

function hyper(){
  temp.hyperUntil = Date.now() + PULSE_CFG.hyperDuration * 1000;
  updateHUD();
  updateHyper();
  showMsg('Гиперфокус', '×' + PULSE_CFG.hyperMult + ' к кликам · ' + PULSE_CFG.hyperDuration + ' с');
  toast('🎯 Нейроимпульс: гиперфокус ×' + PULSE_CFG.hyperMult + ' на ' + PULSE_CFG.hyperDuration + ' с');
}

function collect(){
  if (!node) return;
  removeNode('got');
  playPulseGet();
  if (Math.random() < 0.5) surge(); else hyper();
}

/* ---------- Таймер Гиперфокуса ---------- */
function updateHyper(){
  const left = (temp.hyperUntil - Date.now()) / 1000;
  if (left > 0) {
    if (!hyperOn) { hyperOn = true; bar.classList.add('show'); brain.classList.add('hyper'); }
    setText(barTxt, 'ГИПЕРФОКУС ×' + PULSE_CFG.hyperMult + ' · ' + left.toFixed(1) + ' с');
    barFill.style.width = Math.min(100, left / PULSE_CFG.hyperDuration * 100).toFixed(1) + '%';
  } else if (hyperOn) {
    hyperOn = false;
    bar.classList.remove('show');
    brain.classList.remove('hyper');
    updateHUD();     // «за клик» в верхней панели возвращается к обычному значению
  }
}

/* ---------- Цикл: отсчёт до появления (только на «Добыче», пока приложение на экране) ---------- */
function loop(){
  const now = Date.now();
  const dt = Math.min((now - last) / 1000, 1);
  last = now;
  if (!node && !temp.exam && !document.hidden && SC.getActiveTab() === 'mine') {   // во время экзамена импульсы не появляются
    elapsed += dt;
    if (elapsed >= delay) spawn();
  }
  updateHyper();
}
setInterval(loop, 100);

/* =====================================================================
   ЭКСПОРТ В ОБЩИЙ ОБЪЕКТ SC (spawnPulse — для отладки: SC.spawnPulse() в консоли)
   ===================================================================== */
Object.assign(SC, { spawnPulse: spawn });

})();
