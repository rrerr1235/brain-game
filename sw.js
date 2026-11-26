/* =====================================================================
   sw.js — Service Worker: офлайн-работа игры «Школа: Мозговой штурм».
   При установке кэширует все локальные файлы игры; дальше отдаёт их из кэша
   (если файла нет в кэше — берёт из сети и докладывает в кэш), а в фоне обновляет кэш.
   Данные игрока лежат в localStorage и этим файлом не затрагиваются.
   ВАЖНО: при выкладке новой версии игры меняй CACHE_NAME (например, на номер версии),
   тогда старый кэш будет удалён, а новые файлы подхватятся сразу.
   Файл лежит в корне проекта рядом с index.html (иначе область действия сузится).
   ===================================================================== */
'use strict';

const CACHE_NAME = 'school-clicker-v0.8.4';

const FILES = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './icon.png',
  './data.js',
  './core.js',
  './formulas.js',
  './audio.js',
  './ui.js',
  './ui_tabs.js',
  './achievements.js',
  './pulse.js',
  './exams.js',
  './game.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;     // чужие адреса не трогаем

  e.respondWith(
    caches.open(CACHE_NAME).then(cache =>
      cache.match(req, { ignoreSearch: true }).then(hit => {
        const net = fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());   // фоновое обновление кэша
          return res;
        }).catch(() => null);
        if (hit) { e.waitUntil(net); return hit; }          // из кэша мгновенно (и офлайн)
        return net.then(res => res || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error()));
      })
    )
  );
});
