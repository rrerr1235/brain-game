/* =====================================================================
   audio.js — ЗВУК (Web Audio API). Без внешних файлов.
   Подключается ПОСЛЕ formulas.js. Читает SC.state.settings (sound — эффекты, music — фоновая музыка,
   volume — громкость ЭФФЕКТОВ, musicVolume — громкость МУЗЫКИ; обе регулируются независимо).
   Фоновая музыка (v0.7.1): мягкий эмбиент из sine/triangle через lowpass ~480 Гц.
   v0.8.0: отдельная шина музыки (musicBus), свисток экзамена.
   v0.8.1: школьный звонок и звук «Эврики» удалены; автозапуск музыки после первого жеста исправлен
           (беззвучный буфер для разблокировки iOS, повторные попытки resume() на каждом жесте, опрос состояния после первого жеста).
   ===================================================================== */
(function(){
'use strict';
if (!window.SC || !SC.ready) return;

/* =====================================================================
   5. ЗВУК
   ===================================================================== */
let actx = null, master = null, musicBus = null;   // master — шина эффектов (громкость volume), musicBus — шина музыки (musicVolume)
const MUSIC_BUS_MAX = 2;      // усиление шины музыки при musicVolume = 1 (при 0.3 ≈ прежняя громкость музыки при volume 0.6)

function initAudio(){
  if (actx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  actx = new AC();
  master = actx.createGain();
  master.connect(actx.destination);
  musicBus = actx.createGain();
  musicBus.connect(actx.destination);
  applyVolume();
  applyMusicVolume(true);
  try { actx.addEventListener('statechange', syncMusic); } catch(e){}
}

/* iOS: беззвучный буфер, проигранный внутри жеста, окончательно разблокирует звук */
function silentUnlock(){
  try {
    const buf = actx.createBuffer(1, 1, 22050);
    const src = actx.createBufferSource();
    src.buffer = buf;
    src.connect(actx.destination);
    src.start(0);
  } catch(e){}
}
function tryResume(){
  if (!actx || actx.state === 'running') return;
  try {
    const p = actx.resume();
    if (p && p.then) p.then(syncMusic, () => {});
  } catch(e){}
}
/* После жеста несколько секунд проверяем, не стал ли контекст «running» без события statechange (iOS бывает капризен) */
let unlockTimer = 0;
function startUnlockPoll(){
  if (unlockTimer) return;
  let n = 0;
  unlockTimer = setInterval(() => {
    n++;
    tryResume();
    syncMusic();
    const done = actx && actx.state === 'running' && (music || !SC.state.settings.music);
    if (done || n > 40) { clearInterval(unlockTimer); unlockTimer = 0; }
  }, 500);
}
function unlockAudio(){
  try {
    initAudio();
    if (!actx) return;
    if (actx.state !== 'running') { silentUnlock(); tryResume(); }
    syncMusic();          // музыка стартует после первого жеста (если включена в настройках и звук разблокирован)
    startUnlockPoll();
  } catch(e){}
}
function applyVolume(){ if (master) master.gain.value = SC.state.settings.volume; }
/* Громкость музыки применяется на лету, без перезапуска мелодии (плавно, ~0.04 с) */
function applyMusicVolume(instant){
  if (!musicBus || !actx) return;
  const v = SC.state.settings.musicVolume * MUSIC_BUS_MAX;
  if (instant === true) { musicBus.gain.value = v; return; }
  try { musicBus.gain.setTargetAtTime(v, actx.currentTime, 0.04); }
  catch(e){ musicBus.gain.value = v; }
}

function tone(type, f0, f1, dur, vol, delay){
  const t = actx.currentTime + (delay || 0);
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}
function canPlay(){ return SC.state.settings.sound && actx && actx.state === 'running'; }

function playTap(){
  if (!canPlay()) return;
  const base = 380 + Math.random() * 120;
  tone('triangle', base * 1.6, base * 0.7, 0.09, 0.5);
  tone('sine', base * 3, base * 2, 0.05, 0.18);
}
function playCrit(){
  if (!canPlay()) return;
  tone('sine', 900, 1500, 0.14, 0.2);
  tone('triangle', 1350, 2000, 0.1, 0.12, 0.05);
}
function playUi(){
  if (!canPlay() || isQuiet()) return;
  tone('sine', 620, 480, 0.05, 0.12);
}
function playBuy(){
  if (!canPlay() || isQuiet()) return;
  tone('sine', 520, 520, 0.09, 0.22);
  tone('sine', 780, 780, 0.14, 0.22, 0.07);
}
/* Мягкая нота для «торжественных» звуков: sine, плавное экспоненциальное нарастание и затухание (без щелчков) */
function softNote(freq, delay, dur, vol, attack){
  const t = actx.currentTime + delay;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}
/* Перерождение: ноты до–ми–соль–до (C4 E4 G4 C5), по одной каждые 0.2 с, gain 0.1 — без перегруза.
   На время звука (quietUntil) другие интерфейсные звуки (покупка, UI, отказ, достижение) приглушаются — наложения нет. */
let quietUntil = 0;
function isQuiet(){ return !!actx && actx.currentTime < quietUntil; }
function playRebirth(){
  if (!SC.state.settings.sound || !actx) return;
  const go = () => {
    quietUntil = actx.currentTime + 1.8;
    [261.63, 329.63, 392.00, 523.25].forEach((f, i) => softNote(f, 0.05 + i * 0.2, 1.3 + i * 0.3, 0.1, 0.08));
  };
  if (actx.state === 'running') go();
  else if (actx.resume) actx.resume().then(() => { if (actx.state === 'running') go(); }, () => {});   // после confirm() iOS мог приостановить звук
}
/* Нейроимпульс: мягкий «пинг» при появлении узла и светлое арпеджио при сборе */
function playPulseSpawn(){
  if (!canPlay()) return;
  tone('sine', 880, 1320, 0.18, 0.12);
  tone('sine', 1320, 1760, 0.22, 0.08, 0.09);
}
function playPulseGet(){
  if (!canPlay()) return;
  tone('sine', 523, 523, 0.14, 0.2);
  tone('sine', 659, 659, 0.14, 0.2, 0.07);
  tone('sine', 784, 784, 0.16, 0.2, 0.14);
  tone('sine', 1047, 1047, 0.4, 0.22, 0.21);
  tone('triangle', 2093, 2093, 0.3, 0.05, 0.21);
}

/* Свисток (v0.8.0): высокий звонкий тон ≈ 0.55 с с «горошиной» — быстрая дрожь частоты и громкости (≈ 34 Гц)
   плюс тихий шум дыхания через полосовой фильтр. Играет при старте любого экзамена (playExamStart). */
let noiseBuf = null;
function getNoise(){
  if (!noiseBuf) {
    const len = Math.floor(actx.sampleRate * 0.7);
    noiseBuf = actx.createBuffer(1, len, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
function playWhistle(){
  if (!canPlay()) return;
  const t = actx.currentTime + 0.01, dur = 0.55;
  const o = actx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(2550, t);
  o.frequency.linearRampToValueAtTime(3000, t + 0.07);
  o.frequency.linearRampToValueAtTime(2900, t + dur);
  const pea = actx.createOscillator(), peaG = actx.createGain();      // «горошина»: дрожь частоты
  pea.type = 'sine'; pea.frequency.value = 34; peaG.gain.value = 120;
  pea.connect(peaG); peaG.connect(o.frequency);
  const env = actx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.2, t + 0.03);
  env.gain.setValueAtTime(0.2, t + dur - 0.1);
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  const am = actx.createGain(); am.gain.value = 0.72;                 // «горошина»: дрожь громкости
  const amL = actx.createOscillator(), amG = actx.createGain();
  amL.type = 'sine'; amL.frequency.value = 34; amG.gain.value = 0.28;
  amL.connect(amG); amG.connect(am.gain);
  o.connect(env); env.connect(am); am.connect(master);
  const n = actx.createBufferSource();                                // шум дыхания
  n.buffer = getNoise();
  const nf = actx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 3100; nf.Q.value = 1.5;
  const ng = actx.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
  ng.gain.setValueAtTime(0.05, t + dur - 0.1);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(nf); nf.connect(ng); ng.connect(master);
  [o, pea, amL].forEach(x => { x.start(t); x.stop(t + dur + 0.05); });
  n.start(t); n.stop(t + dur + 0.05);
}
/* Экзамен: старт (свисток), триумф при победе, ошибка при провале */
function playExamStart(){ playWhistle(); }
function playExamWin(){
  if (!canPlay()) return;
  tone('triangle', 523, 523, 0.16, 0.22);
  tone('triangle', 659, 659, 0.16, 0.22, 0.12);
  tone('triangle', 784, 784, 0.16, 0.22, 0.24);
  tone('triangle', 1047, 1047, 0.55, 0.24, 0.36);
  tone('sine', 784, 784, 0.6, 0.12, 0.36);
  tone('sine', 1319, 1319, 0.6, 0.1, 0.36);
}
function playExamFail(){
  if (!canPlay()) return;
  tone('sawtooth', 300, 120, 0.4, 0.14);
  tone('square', 200, 80, 0.5, 0.1, 0.15);
}
function playDeny(){
  if (!canPlay() || isQuiet()) return;
  tone('square', 180, 120, 0.1, 0.12);
}

/* =====================================================================
   ФОНОВАЯ МУЗЫКА: спокойный эмбиент / lo-fi для учёбы.
   Только sine и triangle → мягкий lowpass (~480 Гц, лёгкое «дыхание» ±50 Гц) → тихий эхо-хвост.
   Аккорды сменяются каждые CHORD_SEC секунд, у каждой ноты плавное нарастание и затухание
   (без щелчков). Громкость шины музыки MUSIC_VOL (0.05) — тише звуков кликов; пользовательская
   громкость (settings.musicVolume) применяется отдельной шиной musicBus после неё.
   Состояние: SC.state.settings.music; запуск/остановка — syncMusic().
   ===================================================================== */
const MUSIC_VOL = 0.05;       // итоговая громкость шины музыки (до musicBus)
const CHORD_SEC = 8;          // длительность одного аккорда, с
const NOTE_ATTACK = 2.2;      // плавное нарастание ноты, с
const NOTE_RELEASE = 3;       // плавное затухание ноты, с
const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);
/* Прогрессия: [бас, голос, голос, голос, голос] в MIDI-нотах (цикл из 8 аккордов) */
const PROGRESSION = [
  [36, 52, 55, 59, 64],   // Cmaj7
  [33, 48, 52, 55, 60],   // Am7
  [41, 48, 52, 57, 60],   // Fmaj7
  [43, 50, 55, 59, 64],   // G6
  [36, 52, 55, 59, 64],   // Cmaj7
  [40, 55, 59, 62, 67],   // Em7
  [38, 53, 57, 60, 64],   // Dm9
  [43, 50, 55, 59, 64]    // G6
];
let music = null;             // текущая «цепочка» музыки (или null)

function musicNote(m, hz, t, dur, peak, type, detune, attack, release){
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type;
  o.frequency.value = hz;
  if (detune) o.detune.value = detune;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + dur - release);
  g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(g); g.connect(m.inp);
  o.start(t); o.stop(t + dur + 0.1);
  m.nodes.add(o);
  o.onended = () => { m.nodes.delete(o); try { g.disconnect(); } catch(e){} };
}

function scheduleChord(m, t, idx){
  const ch = PROGRESSION[idx % PROGRESSION.length];
  const dur = CHORD_SEC + 2.5;
  ch.forEach((n, i) => {
    const hz = midiHz(n), lag = i === 0 ? 0 : i * 0.18 + Math.random() * 0.12;   // ноты входят чуть вразнобой
    if (i === 0) { musicNote(m, hz, t, dur, 0.30, 'sine', 0, NOTE_ATTACK, NOTE_RELEASE); return; }   // бас
    musicNote(m, hz, t + lag, dur, 0.20, i % 2 ? 'triangle' : 'sine', 0, NOTE_ATTACK, NOTE_RELEASE);
    musicNote(m, hz, t + lag, dur, 0.10, 'triangle', 6, NOTE_ATTACK, NOTE_RELEASE);                    // тёплая расстройка
  });
  const mel = ch[2 + Math.floor(Math.random() * 3)];                        // одна тихая «капля» мелодии поверх аккорда
  musicNote(m, midiHz(mel), t + 2.5 + Math.random() * 2, 5.5, 0.16, 'sine', 0, 1.2, 2.5);
}

function pumpMusic(m){
  if (!actx || m !== music) return;
  while (m.next < actx.currentTime + 2) { scheduleChord(m, m.next, m.idx++); m.next += CHORD_SEC; }
}

function startMusic(){
  if (music || !actx) return;
  const now = actx.currentTime;
  const m = { inp: actx.createGain(), out: actx.createGain(), nodes: new Set(), timer: 0, next: now + 0.3, idx: 0 };

  const lp = actx.createBiquadFilter();              // основной мягкий фильтр: срезает всё резкое
  lp.type = 'lowpass'; lp.frequency.value = 480; lp.Q.value = 0.6;
  const lfo = actx.createOscillator(), lfoG = actx.createGain();   // медленное «дыхание» фильтра 430–530 Гц
  lfo.type = 'sine'; lfo.frequency.value = 0.07; lfoG.gain.value = 50;
  lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();
  m.nodes.add(lfo);

  const dl = actx.createDelay(1.5), fb = actx.createGain(), dlp = actx.createBiquadFilter(), wet = actx.createGain();
  dl.delayTime.value = 0.62; fb.gain.value = 0.3; wet.gain.value = 0.35;   // мягкое эхо для объёма
  dlp.type = 'lowpass'; dlp.frequency.value = 380;

  m.inp.connect(lp);
  lp.connect(m.out);
  lp.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(wet); wet.connect(m.out);

  m.out.gain.setValueAtTime(0, now);
  m.out.gain.linearRampToValueAtTime(MUSIC_VOL, now + 3.5);   // мягкий вход
  m.out.connect(musicBus);                                    // отдельная шина громкости музыки

  music = m;
  pumpMusic(m);
  m.timer = setInterval(() => pumpMusic(m), 500);
}

function stopMusic(fade){
  const m = music;
  if (!m) return;
  music = null;
  clearInterval(m.timer);
  const f = fade || 1.5;
  try {
    const t = actx.currentTime, g = m.out.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t, f / 4);                           // плавное затухание
  } catch(e){}
  setTimeout(() => {
    m.nodes.forEach(o => { try { o.stop(); } catch(e){} });
    m.nodes.clear();
    try { m.out.disconnect(); m.inp.disconnect(); } catch(e){}
  }, f * 1000 + 300);
}

function wantMusic(){ return !!(SC.state.settings.music && actx && actx.state === 'running' && !document.hidden); }
/* Приводит музыку в соответствие с настройкой и состоянием звука (дёшево — можно звать часто) */
function syncMusic(){
  try {
    const w = wantMusic();
    if (w && !music) startMusic();
    else if (!w && music) stopMusic(document.hidden ? 0.6 : 1.5);
  } catch(e){}
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { syncMusic(); return; }
  tryResume();
  syncMusic();
  if (actx) startUnlockPoll();
});

/* iOS разрешает звук только после жеста пользователя: слушаем все жесты постоянно (дёшево), пока звук не заработает */
['pointerdown','pointerup','touchstart','touchend','click','keydown'].forEach(ev =>
  document.addEventListener(ev, unlockAudio, { passive: true }));

/* =====================================================================
   ЭКСПОРТ В ОБЩИЙ ОБЪЕКТ SC
   ===================================================================== */
Object.assign(SC, {
  initAudio, unlockAudio, applyVolume, applyMusicVolume, tone, canPlay, syncMusic,
  playTap, playCrit, playUi, playBuy, playRebirth, playDeny, playPulseSpawn, playPulseGet,
  playWhistle, playExamStart, playExamWin, playExamFail
});

})();