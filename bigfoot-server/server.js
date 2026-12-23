'use strict';
/* Bigfoot-Jagd – der Spielserver. Er liefert das Spiel aus und verwaltet die Lobbys.
   Start: node server.js     Einstellungen über Umgebungsvariablen: PORT, HOST, MAX_LOBBYS, MAX_LEUTE */
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { createHash, randomInt } = require('node:crypto');
const { WebSocketServer } = require('ws');
const G = require('./spielteile'), { Lobby, SCHRITT, RAUS_NACH, eintrag } = require('./lobby');

const PORT = +(process.env.PORT || 8080), HOST = process.env.HOST || '127.0.0.1', MAX_LOBBYS = +(process.env.MAX_LOBBYS || 250), MAX_LEUTE = +(process.env.MAX_LEUTE || 900), PRO_ADRESSE = +(process.env.PRO_ADRESSE || 24), NEU_PRO_MINUTE = +(process.env.NEU_PRO_MINUTE || 12);
const LEER_NACH = 90000;

/* ---------- Dateien des Spiels: einmal laden, dann aus dem Speicher ---------- */
const ARTEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const dateien = new Map();
/* Fingerabdruck des Spiels: Wer noch eine ältere Fassung offen hat, hätte andere Karten und muss erst neu laden */
const FASSUNG = (() => { const h = createHash('sha256'); for (const f of fs.readdirSync(G.ORDNER).sort()) if (ARTEN[path.extname(f)]) h.update(f).update(fs.readFileSync(path.join(G.ORDNER, f))); return h.digest('hex').slice(0, 12); })();
for (const f of fs.readdirSync(G.ORDNER)) {
  const art = ARTEN[path.extname(f)]; if (!art) continue; let inhalt = fs.readFileSync(path.join(G.ORDNER, f));
  /* Daran erkennt das Spiel, dass es hier Lobbys gibt */
  if (f === 'index.html') { const s = inhalt.toString('utf8'), neu = s.replace(/<html\b/i, `<html data-server="an" data-fassung="${FASSUNG}"`); if (s === neu) throw new Error('index.html hat kein <html>'); inhalt = Buffer.from(neu); }
  /* Wer hinter dem Spiel steht, wird auf dem Server eingestellt (KONTAKT), damit es nicht im öffentlichen Projekt steht */
  if (f === 'datenschutz.html' && process.env.KONTAKT) inhalt = Buffer.from(inhalt.toString('utf8').replace(/<!--KONTAKT-->[\s\S]*?<!--\/KONTAKT-->/, process.env.KONTAKT.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])));
  dateien.set('/' + f, { inhalt, art, marke: '"' + createHash('sha256').update(inhalt).digest('base64url').slice(0, 20) + '"' });
}
/* Die Android-App zum Herunterladen und der Nachweis, dass Einladungslinks zu ihr gehören */
const APP = path.join(__dirname, 'app');
for (const [weg, f, art] of [['/bigfoot-jagd.apk', 'bigfoot-jagd.apk', 'application/vnd.android.package-archive'], ['/.well-known/assetlinks.json', 'assetlinks.json', 'application/json']]) {
  if (!fs.existsSync(path.join(APP, f))) continue; const inhalt = fs.readFileSync(path.join(APP, f)); dateien.set(weg, { inhalt, art, marke: '"' + createHash('sha256').update(inhalt).digest('base64url').slice(0, 20) + '"' });
}
if (!dateien.has('/index.html')) throw new Error('Das Spiel fehlt: ' + G.ORDNER);

const server = http.createServer((an, ab) => {
  let weg; try { weg = decodeURIComponent(an.url.split('?')[0]); } catch { weg = '?'; }
  ab.setHeader('X-Content-Type-Options', 'nosniff'); ab.setHeader('Referrer-Policy', 'no-referrer');
  if (an.method !== 'GET' && an.method !== 'HEAD') { ab.writeHead(405).end(); return; }
  if (weg === '/status') { ab.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(status())); return; }
  const d = dateien.get(weg === '/' ? '/index.html' : weg); if (!d) { ab.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Hier ist nichts.'); return; }
  const kopf = { 'Content-Type': d.art, 'Cache-Control': 'no-cache', ETag: d.marke }; if ((an.headers['if-none-match'] || '').replace(/W\//g, '').replace(/-gzip/g, '').includes(d.marke)) { ab.writeHead(304, kopf).end(); return; }
  if (weg === '/' || weg === '/index.html') kopf['X-Frame-Options'] = 'DENY';
  ab.writeHead(200, { ...kopf, 'Content-Length': d.inhalt.length }).end(an.method === 'HEAD' ? undefined : d.inhalt);
});
server.requestTimeout = 15000; server.headersTimeout = 10000; server.maxHeadersCount = 60;

/* ---------- Lobbys ---------- */
const lobbys = new Map();
const status = () => { let leute = 0, jagden = 0; for (const l of lobbys.values()) { leute += l.verbunden; if (l.zustand === 'jagd') jagden++; } return { fassung: FASSUNG, lobbys: lobbys.size, jagden, leute, laeuftSeit: Math.round(process.uptime()), rechenzeit: Math.round(last.mittel * 100) / 100, hinterher: last.verpasst }; };
/* Drei Ziffern, damit man offene Codes nicht so leicht errät */
function neuerCode() { for (let i = 0; i < 200; i++) { const c = G.LOBBY_WORTE[randomInt(G.LOBBY_WORTE.length)] + '-' + randomInt(100, 1000); if (!lobbys.has(c)) return c; } return null; }
/* „wald 472“, „Wald472“ und „WALD-472“ sind derselbe Code */
const codeLesen = c => { const m = typeof c === 'string' && c.length < 24 && /^\s*([A-Za-zÄÖÜäöü]+)[\s\-–_]*(\d{3})\s*$/.exec(c); return m ? m[1].toUpperCase() + '-' + m[2] : null; };
const offene = () => [...lobbys.values()].filter(l => l.offen && l.verbunden && l.spieler.size < G.TEAM_MAX).slice(0, 12).map(l => [l.code, l.revier, l.spieler.size, l.zustand === 'jagd' ? 1 : 0, l.name]);

/* Wer zu oft falsche Codes probiert oder zu viele Lobbys aufmacht, muss warten. Adressen stehen nur kurz im Speicher, nie in einer Datei. */
const zaehler = new Map(), proAdresse = new Map();
function zuviel(ip, was, max, zeit = 60000) { const k = was + ip, jetzt = Date.now(), z = zaehler.get(k); if (!z || jetzt > z.bis) { zaehler.set(k, { n: 1, bis: jetzt + zeit }); return false; } return ++z.n > max; }
const gesperrt = (ip, was, max) => { const z = zaehler.get(was + ip); return !!z && Date.now() < z.bis && z.n >= max; };
const vonHier = a => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
function adresse(an) { const a = an.socket.remoteAddress || '?', x = an.headers['x-forwarded-for']; const ip = vonHier(a) && typeof x === 'string' ? x.split(',').pop().trim() : a; return ip.includes(':') && !ip.startsWith('::ffff:') ? ip.split(':').slice(0, 4).join(':') : ip; }

const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false, clientTracking: true });
server.on('upgrade', (an, sock, kopf) => {
  sock.on('error', () => {}); const nein = c => { sock.write(`HTTP/1.1 ${c}\r\nConnection: close\r\n\r\n`); sock.destroy(); };
  if (an.url.split('?')[0] !== '/funk') return nein('404 Not Found');
  /* Nur Seiten von diesem Server dürfen sich verbinden */
  let her = ''; try { her = new URL(an.headers.origin).host; } catch { /* leer */ } if (her !== an.headers.host) return nein('403 Forbidden');
  const ip = adresse(an); if (wss.clients.size >= MAX_LEUTE || (proAdresse.get(ip) || 0) >= PRO_ADRESSE) return nein('503 Service Unavailable');
  wss.handleUpgrade(an, sock, kopf, ws => { if (new URLSearchParams(an.url.split('?')[1] || '').get('f') !== FASSUNG) { ws.on('error', () => {}); sag(ws, 'fehler', 'neu'); ws.close(4009); return; } ws.ip = ip; verbunden(ws); });
});

const sag = (ws, ...n) => { if (ws.readyState === 1) ws.send(JSON.stringify(n)); };
function verbunden(ws) {
  Object.assign(ws, { spieler: null, lobby: null, lebt: true, marken: 60, seit: Date.now(), kam: Date.now() }); proAdresse.set(ws.ip, (proAdresse.get(ws.ip) || 0) + 1);
  ws.on('pong', () => { ws.lebt = true; }); ws.on('error', () => {});
  ws.on('close', () => { const n = proAdresse.get(ws.ip) - 1; if (n > 0) proAdresse.set(ws.ip, n); else proAdresse.delete(ws.ip); const p = ws.spieler; if (p?.ws === ws) ws.lobby.abgerissen(p); ws.spieler = ws.lobby = null; });
  ws.on('message', (d, binaer) => {
    /* Höchstens 45 Nachrichten pro Sekunde, kurz auch mehr */
    const jetzt = Date.now(); ws.marken = Math.min(90, ws.marken + (jetzt - ws.seit) * 0.045); ws.seit = jetzt; if (--ws.marken < 0) { if (ws.marken < -300) ws.close(4008); return; }
    if (binaer) return ws.close(4001); let n; try { n = JSON.parse(d); } catch { return ws.close(4001); } if (!Array.isArray(n) || typeof n[0] !== 'string') return ws.close(4001);
    ws.lebt = true; try { verteilen(ws, n); } catch (e) { console.error('Fehler bei Nachricht', n[0], e); }
  });
}
function verteilen(ws, n) {
  if (ws.spieler) { const l = ws.lobby; l.nachricht(ws.spieler, n); if (!ws.spieler) { ws.lobby = null; aufraeumen(l); } return; }
  if (n[0] === 'liste') return sag(ws, 'liste', offene());
  /* Den Namen einer offenen Lobby melden, ohne drin zu sein */
  if (n[0] === 'melden') { if (!zuviel(ws.ip, 'melden', 6)) lobbys.get(codeLesen(n[1]))?.fremdMelden(ws.ip); return sag(ws, 'liste', offene()); }
  if (n[0] === 'neu') {
    if (lobbys.size >= MAX_LOBBYS) return sag(ws, 'fehler', 'server'); if (zuviel(ws.ip, 'neu', NEU_PRO_MINUTE)) return sag(ws, 'fehler', 'zuviel');
    const code = neuerCode(); if (!code) return sag(ws, 'fehler', 'server'); const l = new Lobby(code, eintrag(G.REVIERE, n[1]) ? n[1] : 0); lobbys.set(code, l); return setzen(ws, l, l.rein(ws, n[2]));
  }
  if (n[0] === 'rein') {
    if (gesperrt(ws.ip, 'code', 15)) return sag(ws, 'fehler', 'zuviel'); const l = lobbys.get(codeLesen(n[1])); if (!l) { zuviel(ws.ip, 'code', 15); return sag(ws, 'fehler', 'unbekannt'); }
    if (l.verbannt.get(ws.ip) > Date.now()) return sag(ws, 'fehler', 'raus');
    const p = l.rein(ws, n[2]); if (!p) return sag(ws, 'fehler', 'voll'); return setzen(ws, l, p);
  }
  if (n[0] === 'wieder') { const l = lobbys.get(codeLesen(n[1])), p = typeof n[2] === 'string' && l?.wieder(ws, n[2]); if (!p) return sag(ws, 'fehler', 'alt'); setzen(ws, l, p); }
}
function setzen(ws, l, p) { ws.lobby = l; ws.spieler = p; l.leerSeit = 0; }
function aufraeumen(l) { if (!l.spieler.size && lobbys.get(l.code) === l) lobbys.delete(l.code); }

/* Alle Karten einmal vorbereiten, damit später keine Jagd deswegen stockt */
for (const r of G.REVIERE) G.baueGelaende(r, 1);

/* ---------- Der Takt ---------- */
const last = { mittel: 0, verpasst: 0 }; let soll = performance.now();
function takt() {
  const t0 = performance.now(); let n = 0;
  while (soll <= t0 && n < 4) { soll += SCHRITT * 1000; n++; for (const l of lobbys.values()) if (l.zustand === 'jagd') { try { l.schritt(SCHRITT); } catch (e) { console.error('Fehler in Lobby', l.code, e); l.ende('zeit'); } } }
  if (soll < t0) { last.verpasst++; soll = t0; } if (n) last.mittel += ((performance.now() - t0) / n - last.mittel) * 0.02; setTimeout(takt, Math.max(1, soll - performance.now()));
}
takt();
setInterval(() => {
  const jetzt = Date.now(); for (const [k, z] of zaehler) if (jetzt > z.bis) zaehler.delete(k);
  for (const l of lobbys.values()) { for (const p of [...l.spieler.values()]) if (!p.ws && jetzt - p.wegSeit > RAUS_NACH) l.raus(p); l.leiterPruefen(); if (!l.verbunden) { l.leerSeit ||= jetzt; if (jetzt - l.leerSeit > LEER_NACH || !l.spieler.size) lobbys.delete(l.code); } else l.leerSeit = 0; }
}, 3000).unref();
/* Tote Verbindungen finden, und wer nie in eine Lobby geht, fliegt nach 10 Minuten raus */
setInterval(() => { for (const ws of wss.clients) { if (!ws.lebt || (!ws.spieler && Date.now() - ws.kam > 600000)) { ws.terminate(); continue; } ws.lebt = false; ws.ping(); } }, 20000).unref();

server.listen(PORT, HOST, () => console.log(`Bigfoot-Jagd läuft auf http://${HOST}:${server.address().port}`));
function schluss() { console.log('Server hört auf.'); for (const ws of wss.clients) ws.close(1012); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 1500).unref(); }
process.on('SIGTERM', schluss); process.on('SIGINT', schluss);
module.exports = { server, lobbys, status };
