/* Bigfoot-Jagd – damit das Spiel als Programm installiert werden kann und allein auch ohne Internet läuft.
   Mit Internet kommt immer die neueste Fassung vom Server. Nur wenn der nicht erreichbar ist, hilft die gemerkte Kopie. */
const LAGER = 'bigfoot-jagd-1';
/* Beim Einrichten alles holen, was die Startseite braucht. Die Liste steht in der Seite selbst. */
self.addEventListener('install', e => e.waitUntil((async () => {
  const lager = await caches.open(LAGER), seite = await fetch('./', { cache: 'no-cache' }); if (!seite.ok) return; const text = await seite.clone().text(); await lager.put('./', seite);
  const dateien = [...text.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).concat(['schrift.woff2', 'datenschutz.html', 'app.webmanifest', 'symbol-192.png']);
  await Promise.all(dateien.map(async f => { try { const r = await fetch(f, { cache: 'no-cache' }); if (r.ok) await lager.put(f, r); } catch { /* fehlt eben */ } }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== LAGER) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || /\/(status|funk)$|\.(apk|aab)$/.test(u.pathname)) return;
  const seite = e.request.mode === 'navigate';
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(LAGER).then(l => l.put(seite ? './' : e.request, k)); } return r; })
    .catch(async () => (await caches.match(seite ? './' : e.request, { ignoreSearch: true })) || Response.error()));
});
