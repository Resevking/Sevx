/* KI-Garage · Service Worker
   Macht das Spiel offline spielbar, wenn es als App installiert ist.
   Strategie: Spieldateien aus dem Cache, im Hintergrund aktualisieren. */
'use strict';
const CACHE = 'ki-garage-v1';
const FILES = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './js/util.js',
  './js/platform.js',
  './js/data.js',
  './js/engine.js',
  './js/bot.js',
  './js/ui.js',
  './js/main.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(FILES.map((f) => cache.add(f).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Fremde Hosts (Schriften) normal laden, aber zur Offline-Nutzung mitcachen
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return url.origin === self.location.origin ? cached || network : network.then((r) => r || cached);
    })
  );
});
