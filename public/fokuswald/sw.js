// Fokuswald – Service Worker: macht die Seite installierbar und offline startbar.
// Jede Änderung an dieser Datei lädt Seite, Manifest und Icons beim nächsten Besuch neu.
const CACHE = 'fokuswald-v4';
const SHELL = ['./index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('fokuswald-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const isHtml = res => res.ok && (res.headers.get('content-type') || '').includes('text/html');

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !font) return;
  if (url.origin === location.origin && !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  // Seite: Netz zuerst (für Updates), aber nach 3 s die gespeicherte Kopie – der Timer braucht kein Internet.
  if (req.mode === 'navigate') {
    const net = fetch(req);
    e.waitUntil(net.then(res => {
      if (isHtml(res)) { const copy = res.clone(); return caches.open(CACHE).then(c => c.put('./index.html', copy)); }
    }).catch(() => {}));
    e.respondWith(Promise.race([net.catch(() => null), new Promise(r => setTimeout(r, 3000, null))])
      .then(res => res || caches.match('./index.html').then(hit => hit || net)));
    return;
  }

  // Rest: sofort aus dem Cache, im Hintergrund auffrischen.
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => {
      if (res.ok || (font && res.type === 'opaque')) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, copy))); }
      return res;
    });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
