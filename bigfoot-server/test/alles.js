'use strict';
/* Prüft die Spielregeln des Servers mit künstlichen Jägern: node test/alles.js */
process.env.PORT = '0'; process.env.PRO_ADRESSE = '200'; process.env.NEU_PRO_MINUTE = '500';
const assert = require('node:assert'), WebSocket = require('ws');
const { server, lobbys, status } = require('../server'), { Spieler, G } = require('./spieler');
/* Die Prüfungen laufen ohne zufällige Umstände, damit jede Jagd gleich anfängt */
G.umstandWuerfeln = () => '';
const brief = (i = 0, stufen = []) => ({ name: [i, i], figur: i, stufen }), warte = ms => new Promise(r => setTimeout(r, ms));
let u; const neuer = opt => new Spieler(u, opt), faelle = [];
const fall = (name, f) => faelle.push([name, f]);
async function gruppe(n, revier = 0, opt = {}) { const l = [neuer(opt)]; await l[0].rein('neu', revier, brief(0)); for (let i = 1; i < n; i++) { const s = neuer(opt); await s.rein('rein', l[0].code, brief(i)); l.push(s); } return l; }
async function jagd(n, revier = 0, opt = {}) { const l = await gruppe(n, revier, opt); l[0].senden('los'); await Promise.all(l.map(s => s.bis(() => s.ich, 6000, 'erstes Bild'))); return Object.assign(l, { lobby: lobbys.get(l[0].code) }); }
const zu = l => l.forEach(s => s.schluss());

fall('Dateien: Spiel mit Kennzeichen, 304, nichts Fremdes', async () => {
  const r = await fetch(u + '/'), t = await r.text(); assert(t.includes('data-server="an"') && t.includes('Bigfoot')); assert.equal((await fetch(u + '/spiel.js', { headers: { 'If-None-Match': (await fetch(u + '/spiel.js')).headers.get('etag') } })).status, 304);
  for (const p of ['/../server.js', '/%2e%2e/server.js', '/..%2fserver.js', '/package.json', '/%', '/funk']) assert.equal((await fetch(u + p)).status, 404, p); assert.equal((await fetch(u + '/', { method: 'POST' })).status, 405);
});
fall('Die App lässt sich herunterladen, Links gehören zu ihr', async () => { const r = await fetch(u + '/bigfoot-jagd.apk'), b = Buffer.from(await r.arrayBuffer()); assert.equal(r.headers.get('content-type'), 'application/vnd.android.package-archive'); assert.equal(b.subarray(0, 2).toString(), 'PK'); const l = await (await fetch(u + '/.well-known/assetlinks.json')).json(); assert.equal(l[0].target.package_name, 'tech.r2games.bigfoot'); assert.match(l[0].target.sha256_cert_fingerprints[0], /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/); });
fall('Fremde Seiten und kaputte Nachrichten werden abgewiesen', async () => {
  for (const o of ['https://boese.example', undefined]) { const c = await new Promise(j => { const w = new WebSocket(u.replace('http', 'ws') + '/funk', o ? { origin: o } : {}); w.on('open', () => j('offen')); w.on('error', e => j(e.message)); }); assert(/403/.test(c), c); }
  for (const m of ['kaputt', '{"a":1}', '[1]', 'null']) { const s = neuer(); await s.auf(); s.ws.send(m); await s.bis(() => s.zuCode, 2000, m); assert.equal(s.zuCode, 4001); }
  const s = neuer(); await s.auf(); s.ws.send('["neu",0,"' + 'x'.repeat(4000) + '"]'); await s.bis(() => s.zuCode); assert.equal(s.zuCode, 1009);
});
fall('Eine alte Fassung des Spiels muss erst neu laden', async () => { const s = neuer({ fassung: 'alt' }); const p = s.warteAuf('fehler'); await s.auf(); assert.deepEqual(await p, ['fehler', 'neu']); await s.bis(() => s.zuCode); assert.equal(s.zuCode, 4009); assert.equal(status().leute, 0); });
fall('Pfeile gibt es an jeder Kiste, gemogelt wird nicht', async () => { const l = await jagd(1, 4), [a] = l, p = l.lobby.spieler.get(a.id), k = l.lobby.welt.kisten; assert(k.length >= 3); p.pfeile = 1; a.senden('a'); await warte(60); assert.equal(p.pfeile, 1); p.x = a.x = k[1][0] + 1; p.z = a.z = k[1][1]; a.senden('a'); await warte(60); assert.equal(p.pfeile, 8); zu(l); });
fall('Haustür: schließen, verrammeln, nur aus der Nähe, und alle erfahren es', async () => {
  const l = await jagd(2, 0), [a, b] = l, h = l.lobby.welt.haeuser[0], tr = h.tuer, pa = l.lobby.spieler.get(a.id); assert(l.lobby.welt.haeuser.length >= 2); assert.deepEqual(a.anfang.haeuser[0], [0, 0, 0, 4, 1, [0, 0, 0], -1]);
  a.senden('d', 0, 0); a.senden('d', 99, 0); a.senden('d', 'x', 1); await warte(80); assert.equal(tr.zu, false, 'zu weit weg');
  pa.x = a.x = tr.ix; pa.z = a.z = tr.iz; a.senden('d', 0, 0); await b.bis(() => b.hat('tuer')); assert(tr.zu && tr.hp === 2 && !tr.block.aus); a.senden('d', 0, 1); await warte(80); assert.equal(tr.hp, 6); assert.equal(h.bretter, 3);
  const c = neuer(); await c.rein('rein', a.code, brief(3)); await c.bis(() => c.zustand === 'jagd'); assert.deepEqual(c.anfang.haeuser[0], [1, 6, 0, 3, 1, [0, 0, 0], -1]); zu([...l, c]);
});
fall('Im Haus: Licht aus, Fenster vernageln, im Schrank verstecken, er sucht das Haus ab', async () => {
  const l = await jagd(2, 0), [a, b] = l, L = l.lobby, W = L.wesen, t = L.t, h = L.welt.haeuser[0], pa = L.spieler.get(a.id), f = h.fenster[0], s = h.schrank, weg = () => { t.x = h.x - 150; t.z = h.z; t.aufmerk = 0; W.wechsel('rast', 99); };
  weg(); a.senden('i', 0, 0); a.senden('i', 0, 3); await warte(60); assert(h.licht && s.wer === -1, 'nur von drinnen');
  pa.x = a.x = h.x; pa.z = a.z = h.z; a.senden('i', 0, 0); await b.bis(() => b.hat('haus')); assert.equal(h.licht, false); a.senden('i', 99, 0); a.senden('i', 0, 'x'); a.senden('i', 0, 1, 9); a.senden('i', 0, 7); await warte(60);
  /* Fenster: Bretter davor, kein Durchblick mehr */
  const frei = () => L.welt.freieSicht({ x: h.x, y: h.y + 1.6, z: h.z }, { x: f.ax, y: h.y + 1.6, z: f.az }); assert(frei(), 'durchs offene Fenster sieht man hinaus');
  a.senden('i', 0, 1, 0); await a.bis(() => f.zu); assert(f.hp === 3 && h.bretter === 3 && !frei()); a.senden('i', 0, 1, 0); await warte(60); assert.equal(h.bretter, 3, 'nicht doppelt');
  /* Er rüttelt an den Brettern, bis sie ab sind */
  a.senden('d', 0, 0); await a.bis(() => h.tuer.zu); t.x = f.ax; t.z = f.az; t.opferUhr = 99; assert(W.belagernOderLassen(pa)); Object.assign(t, { bel: 'fenster', fen: f, guckUhr: 30, schlagUhr: 0 });
  await a.bis(() => f.hp < 3, 4000, 'er rüttelt'); assert(f.zu); f.hp = 1; t.schlagUhr = 0; await a.bis(() => !f.zu, 4000, 'Bretter ab'); assert(frei()); await a.bis(() => a.ereignisse.some(q => q[0] === 'hinweis' && /Bretter/.test(q[1])), 2000, 'Hinweis Bretter');
  a.senden('i', 0, 1, 0); await a.bis(() => f.zu); a.senden('i', 0, 2, 0); await a.bis(() => !f.zu); assert.equal(h.bretter, 2);
  /* Schrank: hinein, niemand sonst passt hinein, man bleibt stehen. Er sucht und findet nichts. */
  weg(); a.senden('i', 0, 3); await a.bis(() => s.wer === a.id); assert(pa.schrank === h && Math.hypot(pa.x - s.vor[0], pa.z - s.vor[1]) < 0.01 && !s.gesehen); a.steh(h.x + 1, h.z + 1); a.senden('s', 99, 1, 0, 0); await warte(80); assert(Math.hypot(pa.x - s.vor[0], pa.z - s.vor[1]) < 0.01 && pa.pfeile === 8);
  W.tuer(pa, 0, 0); h.tuer.zu = false; h.tuer.block.aus = true; t.x = h.x; t.z = h.z; t.opfer = pa; t.opferUhr = 99; W.wechsel('jagen', 9); await a.bis(() => t.zustand === 'suchen', 3000, 'er sucht'); t.findet = false; t.zt = 0.05;
  await a.bis(() => a.hat('gehalten') && t.zustand === 'wandern', 3000, 'nicht gefunden'); assert(pa.schrank === h); await a.bis(() => a.ereignisse.some(q => q[0] === 'hinweis' && /nicht gefunden/.test(q[1])), 2000, 'Hinweis nicht gefunden');
  /* Hat er gesehen, wie man hineinsteigt, holt er einen heraus */
  t.x = h.x; t.z = h.z; t.opfer = pa; t.opferUhr = 99; t.belPause = 0; W.wechsel('jagen', 9); await a.bis(() => t.zustand === 'suchen', 3000, 'er sucht wieder'); t.findet = true; t.zt = 0.05;
  await b.bis(() => b.hat('packen'), 5000, 'gefunden'); assert(pa.schrank === null && s.wer === -1);
  /* wieder heraus, und wer dazukommt, sieht den Stand */
  weg(); pa.schonung = 0; pa.x = s.vor[0]; pa.z = s.vor[1]; pa.da = true; pa.liegt = false; a.senden('i', 0, 3); await a.bis(() => s.wer === a.id); const c = neuer(); await c.rein('rein', a.code, brief(3)); await c.bis(() => c.zustand === 'jagd'); assert.deepEqual(c.anfang.haeuser[0].slice(3), [2, 0, [0, 0, 0], a.id]);
  a.senden('i', 0, 4); await a.bis(() => s.wer === -1); assert.equal(pa.schrank, null); zu([...l, c]);
});
fall('Lobby: Code in jeder Schreibweise, vier Plätze, Leiter, Revier, offene Liste', async () => {
  const [a] = await gruppe(1); assert(/^[A-ZÄÖÜ]+-\d{3}$/.test(a.code)); const [w, z] = a.code.split('-'), rest = []; for (const c of [`${w.toLowerCase()} ${z}`, w + z, ` ${a.code} `]) { const s = neuer(); assert.equal((await s.rein('rein', c, brief(2)))[0], 'du', c); rest.push(s); }
  const f = neuer(); assert.deepEqual(await f.rein('rein', a.code, brief(3)), ['fehler', 'voll']); assert.deepEqual((await (f.senden('rein', 'WALD-000', brief()), f.warteAuf('fehler'))), ['fehler', 'unbekannt']);
  rest[0].senden('revier', 3); await warte(80); assert.equal(a.stand.revier, 0); a.senden('revier', 3); await a.bis(() => a.stand.revier === 3); a.senden('revier', 99); a.senden('revier', 'x'); await warte(60); assert.equal(a.stand.revier, 3);
  rest[2].schluss(); a.senden('offen', true); rest[2] = null; await a.bis(() => a.stand.offen); rest[1].senden('raus'); await a.bis(() => a.stand.spieler.length === 3); f.senden('liste'); const l = await f.warteAuf('liste'); assert(l[1].some(q => q[0] === a.code && q[2] === 3));
  a.senden('raus'); await rest[0].bis(() => rest[0].stand.leiter !== a.id && rest[0].stand.spieler.length === 2); a.schluss(); f.schluss(); rest[0].schluss(); rest[1].schluss();
});
fall('Eigene Namen: für Jäger und Lobby, Schimpfwörter fallen durch, nur der Leiter benennt', async () => {
  const a = neuer(), b = neuer(), c = neuer(); await a.rein('neu', 0, { ...brief(0), eigen: '  Max   der <b>Große</b> ' }); await b.rein('rein', a.code, { ...brief(1), eigen: 'Arschloch' }); await c.rein('rein', a.code, { ...brief(2), eigen: 'x'.repeat(500) });
  await a.bis(() => a.stand?.spieler.length === 3); const namen = () => Object.fromEntries(a.stand.spieler.map(q => [q[0], q[5]])); assert.deepEqual(namen(), { [a.id]: 'Max der bGroße', [b.id]: '', [c.id]: '' }); assert.equal(a.stand.name, '');
  b.senden('ich', { ...brief(1), eigen: 'Lena_09' }); await a.bis(() => namen()[b.id] === 'Lena_09'); b.senden('ich', { ...brief(1), eigen: 'f u c k' }); await a.bis(() => namen()[b.id] === '');
  b.senden('name', 'Geklaut'); await warte(60); assert.equal(a.stand.name, ''); a.senden('name', 'Die Nachteulen 7'); await b.bis(() => b.stand.name === 'Die Nachteulen 7'); a.senden('name', 'Hurensohn-Bande'); await b.bis(() => b.stand.name === '');
  a.senden('name', 'Ein viel zu langer Name für eine Lobby'); await b.bis(() => b.stand.name === 'Ein viel zu langer N'); a.senden('offen', true); await a.bis(() => a.stand.offen);
  const f = neuer(); await f.auf(); f.senden('liste'); const l = await f.warteAuf('liste'); assert.equal(l[1].find(q => q[0] === a.code)[4], 'Ein viel zu langer N'); a.senden('name', ''); await b.bis(() => b.stand.name === ''); zu([a, b, c, f]);
});
fall('Namen melden: der Name ist für alle weg, bei der Lobby auch; von außen braucht es zwei Melder', async () => {
  const a = neuer(), b = neuer(); await a.rein('neu', 0, { ...brief(0), eigen: 'Leiter' }); await b.rein('rein', a.code, { ...brief(1), eigen: 'Frechdachs' }); await a.bis(() => a.stand?.spieler.length === 2);
  const name = (s, id) => s.stand.spieler.find(q => q[0] === id)[5]; b.senden('melden', b.id); a.senden('melden', 99); a.senden('melden', 'x'); await warte(60); assert.equal(name(a, b.id), 'Frechdachs', 'sich selbst melden geht nicht');
  const sagt = b.warteAuf('fehler'); a.senden('melden', b.id); assert.deepEqual(await sagt, ['fehler', 'gemeldet']); await a.bis(() => name(a, b.id) === ''); b.senden('ich', { ...brief(1), eigen: 'Nochmal' }); await warte(60); assert.equal(name(a, b.id), '', 'gemeldet bleibt gemeldet');
  a.senden('name', 'Wolfsrudel'); a.senden('offen', true); await b.bis(() => b.stand.name === 'Wolfsrudel' && b.stand.offen); a.senden('melden', 'lobby'); await warte(60); assert.equal(b.stand.name, 'Wolfsrudel', 'der Leiter meldet nicht sich selbst');
  /* von außen: einer allein reicht nicht (im Test kommen alle von derselben Adresse) */
  const f = neuer(); await f.auf(); f.senden('melden', a.code); await f.warteAuf('liste'); f.senden('melden', a.code); await f.warteAuf('liste'); assert.equal(a.stand.name, 'Wolfsrudel'); lobbys.get(a.code).fremdMelden('198.51.100.7'); await a.bis(() => a.stand.name === '');
  a.senden('name', 'Wolfsrudel'); assert.deepEqual(await a.warteAuf('fehler'), ['fehler', 'lgemeldet']); assert.equal(a.stand.name, '');
  const l = lobbys.get(a.code); l.nameZu = false; a.senden('name', 'Zweiter Name'); await b.bis(() => b.stand.name === 'Zweiter Name'); const sagt2 = a.warteAuf('fehler'); b.senden('melden', 'lobby'); assert.deepEqual(await sagt2, ['fehler', 'lgemeldet']); await b.bis(() => b.stand.name === ''); zu([a, b, f]);
});
fall('Rauswerfen: nur der Leiter, der Platz wird frei, zehn Minuten kein Zurück', async () => {
  const [a, b, c] = await gruppe(3), l = lobbys.get(a.code); b.senden('weg', c.id); a.senden('weg', a.id); a.senden('weg', 'x'); await warte(60); assert.equal(a.stand.spieler.length, 3);
  const sagt = c.warteAuf('fehler'); a.senden('weg', c.id); assert.deepEqual(await sagt, ['fehler', 'raus']); await a.bis(() => a.stand.spieler.length === 2); assert(!l.spieler.has(c.id)); c.senden('revier', 2); c.senden('los'); await warte(60); assert.equal(l.zustand, 'lager');
  assert.deepEqual((await (c.senden('rein', a.code, brief(2)), c.warteAuf('fehler', 'du'))), ['fehler', 'raus']); l.verbannt.clear(); assert.equal((await (c.senden('rein', a.code, brief(2)), c.warteAuf('fehler', 'du')))[0], 'du');
  /* auch mitten in der Jagd */
  a.senden('los'); await Promise.all([a, b, c].map(s => s.bis(() => s.ich, 6000, 'erstes Bild'))); const sagt3 = c.warteAuf('fehler'); a.senden('weg', c.id); assert.deepEqual(await sagt3, ['fehler', 'raus']); await a.bis(() => a.hat('raus')); assert.equal(l.jaeger.length, 2); zu([a, b, c]);
});
fall('Gefahrenstufe und Umstand: der Leiter stellt ein, das Wesen wird stärker, alle erfahren es', async () => {
  const [a, b] = await gruppe(2), l = lobbys.get(a.code); b.senden('stufe', 4); a.senden('stufe', 99); a.senden('stufe', 2.5); a.senden('stufe', 'x'); a.senden('stufe', 0); await warte(60); assert.equal(a.stand.stufe, 1);
  a.senden('stufe', 4); await b.bis(() => b.stand.stufe === 4); a.senden('revier', 2); await b.bis(() => b.stand.revier === 2 && b.stand.stufe === 1, 6000, 'neues Revier fängt bei Stufe 1 an'); a.senden('stufe', 3); await b.bis(() => b.stand.stufe === 3);
  l.umstandFest = 'riese'; a.senden('los'); await Promise.all([a, b].map(s => s.bis(() => s.ich, 6000, 'erstes Bild'))); const r = G.REVIERE[2], o = l.t.o;
  assert.equal(b.anfang.stufe, 3); assert.equal(b.anfang.umstand, 'riese'); assert.equal(o.schlau, Math.min(5, r.schlau + 2)); assert(Math.abs(o.groesse - r.groesse * 1.3) < 1e-9); assert(Math.abs(o.leben - r.leben * 1.9 * 1.4) < 1e-9); assert(l.t.max >= o.leben && o.lohn > r.lohn * 2);
  l.ende('sieg'); await a.bis(() => a.zustand === 'ende'); assert.equal(a.ergebnis.stufe, 3); zu([a, b]);
  const [c] = await gruppe(1), m = lobbys.get(c.code); m.umstandFest = 'knapp'; c.senden('los'); await c.bis(() => c.ich); assert.equal(c.anfang.du.pfeile, 5); assert.equal(c.anfang.umstand, 'knapp'); const p = m.spieler.get(c.id), k = m.welt.kisten[0]; p.pfeile = 1; p.x = k[0]; p.z = k[1]; c.senden('a'); await warte(60); assert.equal(p.pfeile, 5, 'auch an der Kiste nur fünf');
  m.ende('zeit'); await c.bis(() => c.zustand === 'ende'); m.umstandFest = 'eile'; c.senden('los'); await c.bis(() => c.anfang.umstand === 'eile'); assert(c.anfang.zeit <= 600 && c.anfang.zeit > 590); m.ende('zeit'); await warte(40);
  m.umstandFest = 'spuren'; c.zustand = 'lager'; c.senden('los'); await c.bis(() => c.anfang.umstand === 'spuren'); assert.equal(c.anfang.funde.length, 11); m.umstandFest = undefined; zu([c]);
  /* gewürfelt wird nur aus der Liste; ab Stufe 2 immer */
  const echt = require('../spielteile'), wuerfeln = (st, z) => { let i = 0; return echt.jagdWesen(G.REVIERE[0], st, G.UMSTAENDE[Math.floor(z * G.UMSTAENDE.length)].id); }; for (const u of G.UMSTAENDE) { const o2 = G.jagdWesen(G.REVIERE[4], 10, u.id); for (const w of ['leben', 'tempo', 'mut', 'sinne', 'groesse', 'lohn', 'zeit']) assert(Number.isFinite(o2[w]) && o2[w] > 0, u.id + ' ' + w); assert(o2.mut <= 1); } assert.equal(wuerfeln(1, 0.99).umstand, 'glueck'); assert.equal(G.jagdWesen(G.REVIERE[0], 'x', 'gibtsnicht').stufe, 1);
});
fall('Fotofalle und Leuchtfackel: alle erfahren es, die Fackel vertreibt ihn, der Vorrat ist begrenzt', async () => {
  const l = await jagd(2), [a, b] = l, L = l.lobby, t = L.t, p = L.spieler.get(a.id); assert.equal(a.anfang.du.foto, 2); assert.equal(a.anfang.du.fackel, 2);
  a.senden('o', a.x + 60, a.z); a.senden('o', 'x', 1); await warte(60); assert.equal(L.wesen.fotos.length, 0, 'zu weit weg gilt nicht');
  a.senden('o', a.x - 2, a.z); await b.bis(() => b.hat('fotofalle')); assert.equal(p.foto, 1); const f = L.wesen.fotos[0];
  t.x = f.x - 60; t.z = f.z; await warte(120); assert(!b.hat('ausgeloest')); t.x = f.x - 6; t.z = f.z; t.sink = 0; await b.bis(() => b.hat('ausgeloest'), 3000, 'Fotofalle löst aus'); const n = b.ereignisse.filter(q => q[0] === 'ausgeloest').length; await warte(300); assert.equal(b.ereignisse.filter(q => q[0] === 'ausgeloest').length, n, 'nicht sofort nochmal');
  L.wesen.wechsel('wandern', 9); t.x = a.x - 9; t.z = a.z; a.senden('l', a.x - 2, a.z); await b.bis(() => b.hat('fackel')); await a.bis(() => t.zustand === 'flucht' && b.hat('scheu'), 3000, 'er flieht vor dem Licht'); const d0 = Math.hypot(t.x - a.x, t.z - a.z); await warte(1500); assert(Math.hypot(t.x - a.x, t.z - a.z) > d0 + 3, 'er entfernt sich');
  a.senden('l', a.x - 2, a.z); a.senden('l', a.x - 2, a.z); a.senden('l', a.x - 2, a.z); await warte(80); assert.equal(p.fackel, 0); assert.equal(L.wesen.fackeln.length, 2);
  const c = neuer(); await c.rein('rein', a.code, brief(3)); await c.bis(() => c.zustand === 'jagd'); assert.equal(c.anfang.fotos.length, 1); assert.equal(c.anfang.fackeln.length, 2); assert(c.anfang.fackeln[0][3] > 10); zu([...l, c]);
});
fall('Hinterhältig: Köder klauen, Netz zerreißen, Fotofalle zertrümmern, Stimmen nachahmen', async () => {
  const l = await jagd(2, 3), [a, b] = l, L = l.lobby, t = L.t, W = L.wesen, pa = L.spieler.get(a.id), pb = L.spieler.get(b.id); assert(t.o.schlau >= 4);
  /* Köder: Die Jäger verstecken sich weit weg. Er schnappt ihn sich und läuft damit davon. */
  a.senden('k', a.x - 2, a.z); await b.bis(() => b.hat('koeder')); const k = W.koeder[0]; k.klaut = true; pa.x += 70; pb.x += 70; t.x = k.x - 1; t.z = k.z; t.sink = 0; W.wechsel('koeder', 60); t.ziel = k; t.aufmerk = 0;
  await b.bis(() => b.hat('koederWeg'), 5000, 'Köder geklaut'); assert.equal(k.rest, 0); assert(!b.hat('koederLeer'));
  /* Netz: in Ruhe bemerkt und zerrissen, im Angriff läuft er hinein */
  a.senden('n', pa.x - 2, pa.z); await b.bis(() => b.hat('falle')); const f = W.fallen[0]; f.bemerkt = true; t.x = f.x - 1.5; t.z = f.z; W.wechsel('rast', 9); await b.bis(() => b.hat('fallKaputt'), 3000, 'Netz zerrissen'); assert.equal(f.offen, false); assert(!b.hat('fallZu'));
  /* Fotofalle */
  t.x = pa.x - 90; a.senden('o', pa.x - 2, pa.z + 1); await b.bis(() => b.hat('fotofalle')); const c = W.fotos[0]; c.kaputt = true; c.bereit = 1e9; t.x = c.x - 1; t.z = c.z; W.wechsel('rast', 9); await b.bis(() => b.hat('fotoKaputt'), 3000, 'Fotofalle zertrümmert'); assert.equal(W.fotos.length, 0);
  /* Stimme: aus der Ferne, mit dem Namen des anderen Jägers */
  t.x = pa.x - 60; t.z = pa.z; t.aufmerk = 0; W.wechsel('rast', 30); t.nachUhr = 0; await b.bis(() => b.hat('nachruf'), 3000, 'Nachruf'); const n = b.ereignisse.find(q => q[0] === 'nachruf'); assert([a.id, b.id].includes(n[1])); assert([1, 2].includes(n[2])); assert(t.nachUhr > 60); zu(l);
});
fall('Der Schattenläufer im Geisterdorf: Lampen gehen aus, Licht blendet ihn, dann zählt der Treffer doppelt', async () => {
  const l = await jagd(2, 5), [a, b] = l, L = l.lobby, t = L.t, W = L.wesen, pa = L.spieler.get(a.id), pb = L.spieler.get(b.id); assert.equal(t.o.eigen, 'licht'); assert.equal(L.welt.haeuser.length, 6); assert.equal(L.welt.orte.filter(o => o.art === 'laterne').length, 7);
  /* Kommt er nah, geht die Lampe aus – aber nicht dauernd */
  pb.x += 80; t.x = pa.x - 10; t.z = pa.z; t.opfer = pa; W.wechsel('drohen', 9); await a.bis(() => a.hat('lampeAus'), 3000, 'Lampe aus'); await warte(400); assert.equal(a.ereignisse.filter(q => q[0] === 'lampeAus').length, 1); assert(!b.hat('lampeAus'), 'nur der Jäger in der Nähe');
  /* Die Fackel blendet ihn erst, dann flieht er weiter als die anderen Wesen */
  const leben = t.leben; a.senden('l', pa.x - 2, pa.z); await a.bis(() => t.zustand === 'taumeln', 3000, 'geblendet'); 
  assert(W.getroffen(pa, 1, false)); assert.equal(t.leben, leben - 2, 'geblendet zählt doppelt'); await a.bis(() => a.ereignisse.some(q => q[0] === 'melden' && /blendet/.test(q[1])), 2000, 'Meldung'); await a.bis(() => t.zustand === 'flucht', 4000, 'flieht danach');
  /* Auch der Blitz der Fotofalle blendet */
  t.geblendet = 0; t.x = pa.x - 80; a.senden('o', pa.x - 2, pa.z + 1); await b.bis(() => b.hat('fotofalle')); const f = W.fotos[0]; f.kaputt = false; W.wechsel('pirschen', 20); t.x = f.x - 5; t.z = f.z; t.sink = 0; await a.bis(() => b.hat('ausgeloest') && t.zustand === 'taumeln', 3000, 'Fotofalle blendet');
  /* Belagert er ein Haus, geht drinnen das Licht aus */
  const h = L.welt.haeuser[1], tr = h.tuer; assert(h.licht); pa.x = h.x; pa.z = h.z; pa.liegt = false; tr.zu = true; tr.hp = 6; tr.block.aus = false; t.geblendet = 0; t.x = tr.ax; t.z = tr.az + 0.5; t.opfer = pa; t.opferUhr = 99; assert(W.belagernOderLassen(pa)); t.schlagUhr = 0.2;
  await a.bis(() => a.ereignisse.some(q => q[0] === 'haus' && q[1] === 1 && q[2] === 0), 4000, 'Licht im Haus aus'); assert.equal(h.licht, false); zu(l);
});
fall('Einer spielt den Bigfoot: laufen, packen, brüllen, wittern, Tür einschlagen, Netz, Fackel, und die Jäger gewinnen', async () => {
  const l = await gruppe(3), [a, b, c] = l, L = lobbys.get(a.code);
  b.senden('bestie', b.id); a.senden('bestie', 7); a.senden('bestie', 'x'); await warte(50); assert.equal(L.bestie, -1, 'nur der Leiter, nur echte Spieler');
  a.senden('bestie', b.id); await a.bis(() => a.stand.bestie === b.id); a.senden('los'); await Promise.all([a, c].map(s => s.bis(() => s.ich, 6000, 'erstes Bild'))); await b.bis(() => b.zustand === 'jagd' && b.letztesBild);
  const t = L.t, W = L.wesen, pa = L.spieler.get(a.id), pb = L.spieler.get(b.id), pc = L.spieler.get(c.id), h = L.welt.haeuser[0], tr = h.tuer;
  assert.equal(a.anfang.bestie, b.id); assert.equal(L.jaeger.length, 2); assert(!b.ich, 'der Bigfoot steht nicht bei den Jägern'); assert(L.zeit <= G.BESTIE.zeit); assert(Math.hypot(b.anfang.du.x - t.x, b.anfang.du.z - t.z) < 1);
  /* Der Spieler meldet, wo der Bigfoot steht. Der Rechner denkt nicht mehr mit. */
  const B = { x: t.x, z: t.z, blick: 0, v: 0 }, takt = setInterval(() => { b.senden('p', B.x, B.z, B.blick, 0, 2, B.v, 0, 0, 0.4); a.melde(0); c.melde(0); }, 50), setz = (x, z, blick = 0) => { t.x = B.x = x; t.z = B.z = z; B.blick = blick; t.w = blick + Math.PI; t.spiel = 3; };
  try {
    await b.bis(() => W.lenker === pb, 3000, 'er lenkt'); const o = L.welt.freierPunkt(Math.random, 40, 0, 4, 20); setz(o.x, o.z); pa.x = a.x = o.x + 60; pc.x = c.x = o.x + 60; await warte(150);
    B.x += 0.8; B.v = 4; await b.bis(() => Math.abs(t.x - B.x) < 0.01 && t.v === 4, 2000, 'er läuft'); B.x += 60; await b.bis(() => b.hat('zurueck'), 2000, 'kein Sprung'); assert(Math.abs(t.x - o.x - 0.8) < 0.01); B.x = t.x;
    await a.bis(() => a.hat('tritt'), 3000, 'er hinterlässt Spuren'); assert.equal(t.zustand, 'wandern'); B.v = 0;
    /* Zuschlagen: Der Jäger vor ihm wird gepackt und verliert ein Herz. Schießt ein anderer, kommt er frei. */
    pa.x = a.x = t.x; pa.z = a.z = t.z - 2; pa.schonung = 0; b.senden('q', 1); b.senden('q', 1); await a.bis(() => a.hat('packen') && t.zustand === 'packen', 2000, 'gepackt'); assert.equal(a.ereignisse.filter(q => q[0] === 'hieb').length, 1, 'nicht doppelt');
    await a.bis(() => a.hat('autsch') && t.zustand === 'wandern', 3000, 'losgelassen'); assert.equal(pa.herzen, 2);
    pa.schonung = 0; t.hiebBis = 0; b.senden('q', 1); await a.bis(() => t.zustand === 'packen', 2000, 'noch einmal'); const leben = t.leben; assert(W.getroffen(pc, 1, false)); assert(t.leben < leben); await a.bis(() => a.hat('befreit') && t.zustand === 'taumeln', 2000, 'befreit');
    B.x += 1; await warte(200); assert(Math.abs(t.x - B.x) > 0.5, 'taumelnd läuft er nicht'); B.x = t.x; await a.bis(() => t.zustand === 'wandern', 3000, 'weiter'); assert.equal(pa.herzen, 2);
    /* Brüllen und Wittern */
    b.senden('q', 2); b.senden('q', 2); await a.bis(() => a.hat('schreck') && a.hat('lampeAus') && t.zustand === 'drohen', 2000, 'Brüllen'); await a.bis(() => t.zustand === 'wandern', 3000); assert.equal(a.ereignisse.filter(q => q[0] === 'schreck').length, 1); assert(!c.hat('schreck'), 'weit weg hört man nur');
    b.senden('q', 3); await b.bis(() => b.hat('witterung'), 2000, 'Wittern'); const wi = b.ereignisse.find(q => q[0] === 'witterung'); assert.equal(wi[1].length, 2); assert(!a.hat('witterung'));
    /* Durch die geschlossene Tür kommt er nicht. Zwei Schläge, dann ist sie offen. */
    pa.x = a.x = h.x; pa.z = a.z = h.z; tr.zu = true; tr.hp = 2; tr.block.aus = false; setz(tr.ax, tr.az, Math.atan2(tr.x - tr.ax, tr.z - tr.az) - Math.PI); await warte(150); const n0 = b.ereignisse.filter(q => q[0] === 'zurueck').length;
    B.x = tr.ix; B.z = tr.iz; await b.bis(() => b.ereignisse.filter(q => q[0] === 'zurueck').length > n0, 2000, 'Tür hält ihn auf'); assert(!h.innen(t.x, t.z)); B.x = t.x; B.z = t.z;
    t.hiebBis = 0; b.senden('q', 1); await a.bis(() => a.hat('tuerHaelt') && tr.hp === 1, 2000, 'erster Schlag'); b.senden('q', 1); await warte(150); assert.equal(tr.hp, 1, 'Pause zwischen den Schlägen'); t.hiebBis = 0; b.senden('q', 1); await a.bis(() => tr.kaputt && !tr.zu, 2000, 'Tür kaputt');
    B.x = tr.ix; B.z = tr.iz; await b.bis(() => h.innen(t.x, t.z), 2000, 'jetzt kommt er rein');
    /* Im Schrank findet er den Jäger nur, wenn er davor steht und zuschlägt */
    a.senden('i', 0, 3); await a.bis(() => h.schrank.wer === a.id, 2000, 'im Schrank'); pa.schonung = 0; setz(h.schrank.vor[0], h.schrank.vor[1], Math.atan2(h.schrank.x - h.schrank.vor[0], h.schrank.z - h.schrank.vor[1]) - Math.PI); t.hiebBis = 0; b.senden('q', 1);
    await a.bis(() => h.schrank.wer === -1 && t.zustand === 'packen', 2000, 'aus dem Schrank gezerrt'); await a.bis(() => t.zustand === 'wandern' && pa.herzen === 1, 3000);
    /* Netz und Fackel */
    setz(o.x, o.z); pa.x = a.x = o.x + 60; await warte(120); W.netzLegen(t.x + 0.5, t.z); await a.bis(() => t.zustand === 'falle' && a.hat('fallZu'), 2000, 'im Netz'); B.x += 1; await warte(200); assert(Math.abs(t.x - o.x) < 0.01); B.x = t.x; t.zt = 0.1; await a.bis(() => t.zustand === 'wandern', 2000);
    W.fackelAn(t.x + 3, t.z); await b.bis(() => b.ereignisse.some(q => q[0] === 'blind' && q[1] === 1), 2000, 'geblendet'); pc.x = c.x = t.x; pc.z = c.z = t.z - 2; pc.schonung = 0; t.hiebBis = 0; b.senden('q', 1); await b.bis(() => b.ereignisse.some(q => q[0] === 'hinweis' && /blendet/.test(q[1])), 2000); assert.equal(t.zustand, 'wandern'); assert(!c.ereignisse.some(q => q[0] === 'packen' && q[1] === c.id));
    /* Betäubt und markiert: Die Jäger gewinnen */
    W.fackeln.length = 0; t.hartBis = 0; W.getroffen(pc, 999, false); await a.bis(() => t.zustand === 'betaeubt', 2000); B.x += 1; await warte(150); assert(Math.abs(t.x - B.x) > 0.5); c.senden('x'); await b.bis(() => b.zustand === 'ende', 3000, 'Ende'); assert.equal(b.grund, 'sieg'); assert.equal(b.ergebnis.bestie, b.id); assert.equal(L.lenker, null);
  } finally { clearInterval(takt); } zu(l);
});
fall('Bigfoot-Spieler: allein geht es nicht, geht er weg, denkt das Wesen wieder selbst, und liegen alle Jäger, gewinnt er', async () => {
  const e = neuer(); await e.rein('neu', 0, brief(0)); e.senden('bestie', e.id); await e.bis(() => e.stand?.bestie === e.id); e.senden('los'); await e.bis(() => e.ich, 6000, 'allein jagt man selbst'); assert.equal(lobbys.get(e.code).lenker, null); assert.equal(e.anfang.bestie, -1); e.schluss();
  const l = await gruppe(3), [a, b, c] = l, L = lobbys.get(a.code); a.senden('bestie', c.id); await a.bis(() => a.stand.bestie === c.id); a.senden('los'); await Promise.all([a, b].map(s => s.bis(() => s.ich, 6000))); await c.bis(() => c.zustand === 'jagd' && c.letztesBild);
  const t = L.t, W = L.wesen, pc = L.spieler.get(c.id), takt = setInterval(() => { c.senden('p', t.x, t.z, 0, 0, 2, 0, 0, 0, 0.4); a.melde(0); b.melde(0); }, 50);
  try {
    await c.bis(() => W.lenker === pc, 3000); assert.equal(L.jaeger.length, 2); const max = t.max;
    /* Ein vierter kommt mitten in der Jagd dazu: Er ist Jäger */
    const d = neuer(); await d.rein('rein', a.code, brief(3)); await d.bis(() => d.ich, 6000); assert.equal(L.jaeger.length, 3); assert.equal(d.anfang.bestie, c.id); assert(t.max > max, 'mehr Jäger, zäherer Bigfoot'); d.senden('raus'); await warte(80); assert.equal(L.jaeger.length, 2);
    /* Alle Jäger am Boden: Der Bigfoot hat gewonnen */
    for (const p of L.jaeger) { p.herzen = 0; L.ereignis('ko', p.id); } await c.bis(() => c.zustand === 'ende', 5000, 'gewonnen'); assert.equal(c.grund, 'ko'); assert.equal(c.ergebnis.bestie, c.id);
    /* Nächste Runde: Der Bigfoot-Spieler geht mittendrin, der Rechner übernimmt, die Lobby merkt es sich */
    await a.bis(() => a.stand && !a.stand.laeuft); assert.equal(L.bestie, c.id); a.zustand = b.zustand = c.zustand = 'lager'; a.ich = b.ich = null; c.letztesBild = 0; a.senden('los'); await Promise.all([a, b].map(s => s.bis(() => s.ich, 6000))); await c.bis(() => c.zustand === 'jagd' && c.letztesBild); await c.bis(() => L.wesen.lenker === pc, 3000);
    c.senden('raus'); await a.bis(() => a.ereignisse.some(q => q[0] === 'melden' && /selbst/.test(q[1])), 3000, 'Rechner übernimmt'); assert.equal(L.wesen.lenker, null); assert.equal(L.lenker, null); assert.equal(L.bestie, -1); await warte(400); assert.equal(L.zustand, 'jagd');
  } finally { clearInterval(takt); } zu(l);
});
fall('Unsinn im Steckbrief schadet nicht', async () => { const a = neuer(); await a.rein('neu', -5, { name: ['<b>', 1e9], eigen: { toString: 1 }, figur: 'x', stufen: [99, -1, null, 'a', {}, [], 2.5] }); await a.bis(() => a.stand); assert.deepEqual(a.stand.spieler, [[a.id, 0, 0, 0, 0, '']]); const p = lobbys.get(a.code).spieler.get(a.id); for (const k in p.werte) assert(p.werte[k] === undefined || Number.isFinite(p.werte[k]), k); a.senden('ich', null); a.senden('ich', brief(7)); await a.bis(() => a.stand.spieler[0][3] === 7); a.schluss(); });
fall('Eigenschaften statt Nummern bringen nichts durcheinander, zwei Fenster streiten nicht', async () => {
  const a = neuer(); await a.rein('neu', 'length', { name: ['length', 'map'], figur: 'constructor', stufen: 'ab' }); await a.bis(() => a.stand); assert.deepEqual([a.stand.revier, ...a.stand.spieler[0]], [0, a.id, 0, 0, 0, 0, '']); a.senden('revier', 'map'); a.senden('los'); await a.bis(() => a.ich); for (const m of [['z', 'map'], ['w', 'length'], ['constructor', 1], ['hasOwnProperty', 'x'], ['f', {}], ['h', 'x']]) a.senden(...m); await warte(80); assert.equal(a.zustand, 'jagd'); assert(!a.hat('zuruf'));
  const b = neuer(); await b.rein('wieder', a.code, a.marke); await a.bis(() => a.zuCode); assert.equal(a.zuCode, 4000); b.schluss();
});
fall('Alle sehen denselben Bigfoot, und jeder sieht die anderen laufen', async () => {
  const l = await jagd(3), [a, b, c] = l; assert(a.anfang.seed === b.anfang.seed && a.anfang.revier === c.anfang.revier); a.steh(a.x - 1.5, a.z); await b.bis(() => Math.abs(b.andere.get(a.id)?.[1] - a.x) < 0.02); await c.bis(() => Math.abs(c.andere.get(a.id)?.[1] - a.x) < 0.02); assert.deepEqual(a.tier.length, 12); assert(Math.hypot(a.tier[0] - b.tier[0], a.tier[1] - b.tier[1]) < 1); assert(l.lobby.t.max > G.REVIERE[0].leben, 'zäher bei mehreren'); zu(l);
});
fall('Schummeln: Sprung quer durch den Wald, Schnellfeuer, Treffer ohne Schuss', async () => {
  const l = await jagd(1), [a] = l, x = a.x; a.steh(-60, 0); await a.bis(() => a.zurueck); assert(Math.abs(a.x - x) < 0.1); const t = l.lobby.t, leben = t.leben; a.senden('t', 5); a.senden('t', null); for (let i = 0; i < 6; i++) a.senden('s', i + 1, 1, 0, 0); await warte(120); const p = l.lobby.spieler.get(a.id); assert.equal(p.pfeile, 7); a.senden('t', 1); await warte(60); assert.equal(t.leben, leben);
  a.senden('x'); a.senden('k', 0, 0); a.senden('n', NaN, 1); a.senden('p', 'a', null); a.senden('h', 0); a.senden('f', 1); a.senden('w', 0); a.senden('constructor'); a.senden('toString', 1); await warte(80); assert.equal(a.zustand, 'jagd'); assert.equal(p.koeder, p.werte.koeder); zu(l);
});
fall('Köder, Netz und Zuruf kommen bei allen an', async () => { const l = await jagd(2), [a, b] = l; a.senden('k', a.x - 1.5, a.z); a.senden('n', a.x - 2, a.z + 1); a.senden('z', 2); a.senden('z', 3); await b.bis(() => b.hat('koeder') && b.hat('falle') && b.hat('zuruf')); await warte(80); assert.equal(b.ereignisse.filter(q => q[0] === 'zuruf').length, 1); assert(!a.hat('zuruf')); assert.equal(l.lobby.wesen.koeder.length, 1); zu(l); });
/* Stellt das Wesen direkt vor den Jäger */
const vor = (l, s, w = 7) => { const t = l.lobby.t, q = l.lobby.welt; for (let a = 0; a < 40; a++) { const r = a * 0.7, x = s.x + Math.sin(r) * w, z = s.z + Math.cos(r) * w; if (q.tief(x, z) <= 0 && q.freieSicht({ x: s.x, y: q.hoehe(s.x, s.z) + 1.68, z: s.z }, { x, y: q.hoehe(x, z) + 1.4, z })) { t.x = x; t.z = z; t.w = r + Math.PI; return; } } throw new Error('Kein Platz'); };
fall('Treffer: der Server prüft die Flugbahn, der Letzte legt den Peilsender an, alle gewinnen', async () => {
  const l = await jagd(2), [a, b] = l, t = l.lobby.t; const halten = setInterval(() => { for (const s of l) s.melde(0); if (t.zustand !== 'betaeubt') l.lobby.wesen.wechsel('taumeln', 5); }, 60); vor(l, a); await warte(200); const vorher = t.leben; a.schuss(Math.hypot(t.x - a.x, t.z - a.z), 0.6); await warte(500); assert.equal(t.leben, vorher, 'daneben');
  await warte(2500); a.schuss(Math.hypot(t.x - a.x, t.z - a.z)); await b.bis(() => b.hat('getroffen'), 2000, 'Treffer'); assert(t.leben < vorher); assert.equal(b.ereignisse.find(q => q[0] === 'getroffen')[1], a.id); assert(b.hat('schuss')); l.lobby.wesen.getroffen(l.lobby.spieler.get(b.id), 1e4, false); await a.bis(() => a.hat('schlaeft')); clearInterval(halten);
  const z = l.lobby.t; for (let i = 0; i < 40 && Math.hypot(z.x - a.x, z.z - a.z) > 2; i++) { const d = Math.hypot(z.x - a.x, z.z - a.z), s = Math.min(0.4, d); a.steh(a.x + (z.x - a.x) / d * s, a.z + (z.z - a.z) / d * s); await warte(50); } a.senden('x'); await Promise.all(l.map(s => s.bis(() => s.zustand === 'ende', 3000, 'Ende'))); assert(l.every(s => s.grund === 'sieg')); assert.equal(a.ergebnis.spieler.length, 2); await a.bis(() => a.stand.laeuft === false); a.senden('los'); await b.bis(() => b.zustand === 'jagd', 4000, 'zweite Runde'); zu(l);
});
fall('Umfallen und aufhelfen, alle am Boden heißt verloren', async () => {
  const l = await jagd(2), [a, b] = l, w = l.lobby.wesen, pa = l.lobby.spieler.get(a.id), pb = l.lobby.spieler.get(b.id); const ab = p => { for (let i = 0; i < 9 && p.herzen > 0; i++) { p.schonung = 0; p.herzen = 1; w.packen(p); p.herzen = 0; l.lobby.ereignis('ko', p.id); } };
  ab(pa); await b.bis(() => b.hat('liegt') && b.andere.get(a.id)?.[7] & 2); assert(!pa.da && pa.liegt); b.steh(pa.x + 1, pa.z + 0.5); const halt = setInterval(() => b.steh(b.x, b.z), 100); await warte(80); b.senden('h', a.id); await b.bis(() => b.hat('auf'), 5000, 'aufhelfen'); clearInterval(halt); assert.equal(pa.herzen, 2); assert(!pa.liegt); assert.equal(pb.geholfen, 1);
  ab(pa); ab(pb); await a.bis(() => a.zustand === 'ende', 5000, 'verloren'); assert.equal(a.grund, 'ko'); zu(l);
});
fall('Von selbst aufwachen: im Lager, mit zwei Herzen', async () => { const l = await jagd(2), [a, b] = l, p = l.lobby.spieler.get(a.id); p.herzen = 0; l.lobby.ereignis('ko', p.id); p.liegtUhr = 0.3; await b.bis(() => b.hat('lager')); assert(!p.liegt && p.herzen === 2 && Math.hypot(p.x - G.LAGER.start[0], p.z - G.LAGER.start[1]) < 0.1); zu(l); });
fall('Verbindung weg: zurück in dieselbe Jagd, und mittendrin dazustoßen', async () => {
  const l = await jagd(2), [a, b] = l, p = l.lobby.spieler.get(a.id); a.steh(a.x - 2, a.z); await warte(80); p.pfeile = 3; const x = p.x; a.weg(); await b.bis(() => b.stand.spieler.find(q => q[0] === a.id)?.[4] === 1); assert(!p.da); assert.equal(b.stand.leiter, a.id, 'bleibt kurz Leiter');
  const c = neuer(); assert.equal((await c.rein('wieder', a.code, a.marke))[0], 'du'); await c.bis(() => c.zustand === 'jagd'); assert.equal(c.id, a.id); assert.equal(c.anfang.du.pfeile, 3); assert(Math.abs(c.anfang.du.x - x) < 0.1); const f = neuer(); assert.deepEqual(await f.rein('wieder', a.code, 'falsch'), ['fehler', 'alt']);
  const max = l.lobby.t.max, d = neuer(); await d.rein('rein', a.code, brief(4)); await d.bis(() => d.ich, 6000, 'dazugestoßen'); assert(l.lobby.t.max > max); await b.bis(() => b.hat('rein')); d.senden('raus'); await b.bis(() => b.hat('raus')); assert(Math.abs(l.lobby.t.max - max) < 0.01); zu([b, c, d, f]);
});
fall('Wer zu viel schickt, wird gebremst; der Server läuft weiter', async () => { const l = await jagd(1), [a] = l; for (let i = 0; i < 2000; i++) a.senden('z', 1); await a.bis(() => a.zuCode, 4000, 'getrennt'); assert.equal(a.zuCode, 4008); assert.equal((await fetch(u + '/status')).status, 200); });
fall('Alle sechs Reviere: künstliche Jäger spielen 12 Sekunden ohne Fehler', async () => { await Promise.all([0, 1, 2, 3, 4, 5].map(async r => { const l = await jagd(4, r, { jagt: true }); await warte(12000); for (const s of l) { assert(s.empfangen > 120, 'zu wenig Bilder ' + s.empfangen); assert((s.zurueck || 0) < 3, 'zurückgesetzt ' + s.zurueck); assert(s.tier.every(Number.isFinite)); } zu(l); })); });

/* Muss zuletzt laufen: Danach ist diese Adresse eine Minute gesperrt */
fall('Falsche Codes raten geht nicht lange', async () => { const s = neuer(); await s.auf(); let r; for (let i = 0; i < 20; i++) { s.senden('rein', 'WALD-' + (100 + i), brief()); r = await s.warteAuf('fehler', 'du'); if (r[1] === 'zuviel') break; await warte(20); } assert.equal(r[1], 'zuviel'); s.schluss(); });

(async () => {
  await new Promise(j => (server.listening ? j() : server.on('listening', j))); u = 'http://127.0.0.1:' + server.address().port; const fehler = console.error; let kaputt = 0; console.error = (...x) => { kaputt++; fehler(...x); };
  const nur = process.argv[2]; for (const [n, f] of faelle) if (!nur || n.includes(nur)) { try { const t = Date.now(); await f(); console.log('ok  ', n, `(${Date.now() - t} ms)`); } catch (e) { kaputt++; console.log('NEIN', n, '\n    ', e.stack.split('\n').slice(0, 5).join('\n     ')); } }
  console.log(JSON.stringify(status())); console.log(kaputt ? `${kaputt} Fehler` : 'Alles in Ordnung'); process.exit(kaputt ? 1 : 0);
})();
