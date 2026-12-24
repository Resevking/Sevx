'use strict';
/* Bigfoot-Jagd – Figurenwahl am Lagerfeuer und alles, was zum Zusammenspielen gehört: Lobby, Verbindung, Mitspieler.
   Den Bigfoot steuert dann der Server (Ordner bigfoot-server). Hier kommen seine Bewegungen und Ereignisse an. */

/* Nur der eigene Spielserver setzt data-server auf „an“; überall sonst gibt es nur das Einzelspiel. Die App setzt ohne Internet „offline“. */
const SERVER = document.documentElement.dataset.server === 'an';
/* Auf dem eigenen Server lässt sich das Spiel als Programm installieren und läuft allein auch ohne Internet (sw.js).
   In der Android-App kümmert sich die App selbst darum. */
if (SERVER && !window.BigfootApp && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
const ohneNetz = () => document.documentElement.dataset.server === 'offline' || navigator.onLine === false;
let mit = null, lagerListe = [], menuBild = 'revier', figurWahl = 0, figurZurueck = 'revier', lagerBlick = null, lobbyForm = null, lobbyNotiz = null;

/* ---------- Am Lagerfeuer: Figuren wählen und auf die anderen warten ---------- */
const LAGERMITTE = { x: 79.2, z: -2.2 }, figurWinkel = i => -Math.PI / 2 + 0.25 + (i - 3.5) * 0.47;
function wegwerfen(m) { m.traverse(o => { o.geometry?.dispose(); for (const s of [o.material].flat()) if (s && s !== waermeStoff && s !== schattenStoff) { s.map?.dispose(); s.dispose(); } }); }
function lagerRaeumen() { for (const f of lagerListe) { welt.szene.remove(f.k.wurzel, f.schatten); wegwerfen(f.k.wurzel); if (f.schild) { welt.szene.remove(f.schild); wegwerfen(f.schild); } } lagerListe = []; }
function lagerStellen(figur, x, z, w, name, farbe) {
  const k = baueFigur(figur), f = { k, x, z, wink: 0 }; k.stand.halt = 0; k.wurzel.position.set(x, welt.hoehe(x, z), z); k.wurzel.rotation.y = w; k.kegel.visible = false; welt.szene.add(k.wurzel); schattenAn(f, 0.55); schattenSetzen(f);
  if (name) { f.schild = baueNamensschild(name, farbe); f.schild.position.set(x, k.wurzel.position.y + 2.18, z); f.schild.scale.multiplyScalar(0.92); welt.szene.add(f.schild); } lagerListe.push(f); return f;
}
function lagerSchritt(dt) { lagerListe.forEach(f => { f.wink -= dt; bewegeFigur(f.k, zeit, dt, { v: 0, lager: true, winkt: f.wink > 0, kopf: Math.sin(zeit * 0.5 + f.x * 3) * 0.12 }); }); }
function lagerKamera(dt) {
  const hoch = W < H, h = welt.hoehe(LAGERMITTE.x, LAGERMITTE.z); let px, py, pz, zx, zy, zz;
  if (menuBild === 'figur') {
    const soll = figurWinkel(figurWahl); lagerBlick = lagerBlick === null || !dt ? soll : misch(lagerBlick, soll, klemm(dt * 7, 0, 1)); const s = Math.sin(lagerBlick), c = Math.cos(lagerBlick);
    px = LAGERMITTE.x - s * 0.3; pz = LAGERMITTE.z - c * 0.3; py = h + 1.32; zx = LAGERMITTE.x + s * 4; zz = LAGERMITTE.z + c * 4; zy = h + 1.02;
  } else { px = 84.6 + (hoch ? 0.3 : -0.8); pz = -3.1 + Math.sin(zeit * 0.2) * 0.12; py = h + 2.75; zx = 77.2; zz = -3.3; zy = h + 0.98; }
  welt.feuerSoll = 0.62;
  kamera.position.set(px, py, pz); auge.copy(kamera.position); kamera.lookAt(zx, zy, zz); const fov = menuBild === 'lobby' && hoch ? 50 + Math.max(0, lagerListe.length - 2) * 8 : 50; if (Math.abs(kamera.fov - fov) > 0.01) { kamera.fov = fov; kamera.updateProjectionMatrix(); } lagerSchritt(dt);
}

/* Welche der drei Flächen unten im Menü zu sehen ist: revier, figur oder lobby */
function bildWechseln(b) {
  menuBild = b; for (const [id, n] of [['#pRevier', 'revier'], ['#pFigur', 'figur'], ['#pLobby', 'lobby']]) $(id).hidden = n !== b;
  $('.brett').style.visibility = b === 'revier' ? '' : 'hidden'; karteKnopf(); lagerRaeumen(); lagerBlick = null;
  if (b === 'figur') { figurWahl = S.figur; FIGUREN.forEach((f, i) => { const a = figurWinkel(i); lagerStellen(i, LAGERMITTE.x + Math.sin(a) * 4, LAGERMITTE.z + Math.cos(a) * 4, a + Math.PI); }); lagerListe[figurWahl].wink = 1.6; figurFuellen(); }
  if (b === 'lobby') { lobbyFuellen(); lobbyLager(); }
  menuKamera(0); groesse();
}
function figurFuellen() {
  const f = FIGUREN[figurWahl]; $('#fName').textContent = f.name; $('#fBeruf').textContent = f.beruf; $('#fKann').textContent = f.kann; $('#fText').textContent = f.text; $('#fBild use').setAttribute('href', '#i-' + f.bild);
  $('#fPunkte').innerHTML = FIGUREN.map((_, i) => `<i class="${i === figurWahl ? 'an' : ''}"></i>`).join(''); $('#fNehmen').textContent = figurWahl === S.figur ? `Weiter mit ${f.name}` : `${f.name} nehmen`;
}
function figurBlaettern(d) { figurWahl = (figurWahl + d + FIGUREN.length) % FIGUREN.length; lagerListe[figurWahl].wink = 1.6; if (Math.abs(d) === 1 && Math.abs(figurWinkel(figurWahl) - lagerBlick) > 2) lagerBlick = null; Ton.klick(); figurFuellen(); }
function figurOeffnen() { Ton.start(); Ton.klick(); figurZurueck = menuBild; bildWechseln('figur'); }
function figurNehmen() { S.figur = figurWahl; sichern(); gewehrBauen(); Ton.kauf(); if (mit) ichMelden(); menuFuellen(); bildWechseln(figurZurueck); }
$('#fZurueck').onclick = () => figurBlaettern(-1); $('#fVor').onclick = () => figurBlaettern(1); $('#fNehmen').onclick = figurNehmen; $('#bFigur').onclick = figurOeffnen;
$('#bMit').onclick = () => { Ton.start(); Ton.klick(); lobbyOeffnen(); };

/* ---------- Namen ---------- */
const SCHWACH = { Bär: 'Bären', Rabe: 'Raben', Hase: 'Hasen', Falke: 'Falken' };
/* Wer sich selbst einen Namen gegeben hat, heißt so. Sonst gilt der gewürfelte. */
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), nameVon = m => m.eigen || rufname(m.name), meinName = () => S.eigen || rufname(S.name);
const spielerVon = id => mit?.spieler.get(id), wer = id => (spielerVon(id) ? nameVon(spielerVon(id)) : 'Jemand');
const gebeugt = id => { const s = spielerVon(id); if (!s) return ''; const a = NAME_A[s.name[0]].replace(/er$/, 'en'), b = NAME_B[s.name[1]]; return `${a} ${SCHWACH[b] || b}`; };
const wen = id => { const s = spielerVon(id); return s ? s.eigen || 'den ' + gebeugt(id) : 'jemanden'; }, dem = id => { const s = spielerVon(id); return s ? s.eigen || 'dem ' + gebeugt(id) : 'jemandem'; };
const kameraden = () => (mit && jagd ? [...mit.spieler.values()].filter(m => m.k) : []);

/* ---------- Verbindung ---------- */
const FEHLER = { unbekannt: 'Diese Lobby gibt es nicht. Stimmt der Code?', voll: 'Die Lobby ist schon voll.', zuviel: 'Zu viele Versuche. Warte eine Minute.', server: 'Der Server ist gerade voll. Versuch es später nochmal.', alt: 'Die Lobby gibt es nicht mehr.', neu: 'Es gibt eine neue Fassung des Spiels. Lade die Seite bitte neu.',
  raus: 'Der Leiter hat dich aus der Lobby genommen.', gemeldet: 'Jemand hat deinen Namen gemeldet. Hier trägst du jetzt wieder den gewürfelten.', lgemeldet: 'Der Name der Lobby wurde gemeldet und ist weg.' };
const funk = { ws: null, warte: [], versuche: 0, uhr: 0, status: '', gewollt: false };
function senden(...n) { if (funk.ws?.readyState === 1) funk.ws.send(JSON.stringify(n)); }
function verbinden(...zuerst) {
  funk.gewollt = true; if (funk.ws?.readyState === 1) { senden(...zuerst); return; } if (funk.ws?.readyState === 0) { funk.warte.push(zuerst); return; }
  if (funk.ws) { funk.ws.onclose = null; funk.ws.close(); } let ws; try { ws = new WebSocket(location.origin.replace(/^http/, 'ws') + '/funk?f=' + (document.documentElement.dataset.fassung || '')); } catch { return abgerissen(); }
  funk.ws = ws; funk.warte = [zuerst]; ws.onopen = () => { funk.versuche = 0; for (const n of funk.warte) senden(...n); funk.warte = []; }; ws.onclose = e => (e.code === 4000 ? abschied('Du spielst schon in einem anderen Fenster weiter.') : abgerissen());
  ws.onmessage = e => { let n; try { n = JSON.parse(e.data); } catch { return; } NACHRICHT[n[0]]?.(...n.slice(1)); };
}
function abgerissen() {
  funk.ws = null; if (!funk.gewollt) return; clearTimeout(funk.uhr);
  if (++funk.versuche > 14) { abschied('Keine Verbindung zum Server. Prüf dein Internet und versuch es nochmal.'); return; }
  if (mit) { mit.weg = true; if (zustand === 'jagd') melden('Verbindung weg. Ich versuche es wieder …', 4); else lobbyHinweis('Verbindung weg. Ich versuche es wieder …'); }
  funk.uhr = setTimeout(() => { if (funk.gewollt) mit ? verbinden('wieder', mit.code, mit.marke) : verbinden('liste'); }, Math.min(5000, 600 * funk.versuche));
}
function trennen() { lobbyForm = lobbyForm === 'ich' ? 'ich' : null; funk.gewollt = false; clearTimeout(funk.uhr); if (funk.ws) { funk.ws.onclose = null; senden('raus'); funk.ws.close(); funk.ws = null; } funk.versuche = 0; mit = null; try { sessionStorage.removeItem('bigfoot-lobby'); } catch { /* egal */ } }
/* Die Lobby ist weg: zurück ins Menü und sagen, warum */
function abschied(text) {
  const war = zustand; trennen(); if (war === 'menu') { if (menuBild === 'lobby') { lobbyFuellen(text); lobbyLager(); } return; } if (war === 'ende') return;
  insMenu(); setTimeout(() => zustand === 'menu' && blatt('Lobby verloren', `<p style="margin-bottom:18px">${text}</p><button class="haupt" data-tu="zu">Alles klar</button>`), 1100);
}
const steckbrief = () => ({ name: S.name, eigen: S.eigen || '', figur: S.figur, stufen: AUSRUESTUNG.map(a => stufe(a.id)) });
const ichMelden = () => senden('ich', steckbrief());

const NACHRICHT = {
  liste(l) { funk.liste = l; if (menuBild === 'lobby' && !mit) lobbyListe(); },
  fehler(was) {
    const t = FEHLER[was] || 'Das hat nicht geklappt.';
    /* Der Server hat eine neuere Fassung: Seite neu laden, aber höchstens einmal pro Minute */
    if (was === 'neu') { let zuletzt = 0; try { zuletzt = +sessionStorage.getItem('bigfoot-neu') || 0; if (Date.now() - zuletzt > 60000) { sessionStorage.setItem('bigfoot-neu', Date.now()); funk.gewollt = false; location.reload(); return; } } catch { /* dann von Hand */ } }
    if (was === 'alt' || was === 'neu' || was === 'raus') { lobbyForm = null; abschied(t); } else if (menuBild === 'lobby') lobbyFuellen(t); },
  du(id, marke, code) { lobbyNotiz = null; mit ||= { spieler: new Map(), snaps: [] }; Object.assign(mit, { id, marke, code, weg: false }); try { sessionStorage.setItem('bigfoot-lobby', JSON.stringify([code, marke, Date.now()])); } catch { /* egal */ } },
  lobby(d) {
    if (!mit) return; const alt = mit.spieler; Object.assign(mit, { code: d.code, name: d.name || '', offen: d.offen, leiter: d.leiter, bestie: d.bestie ?? -1, revier: d.revier, stufe: d.stufe || 1, laeuft: d.laeuft }); mit.spieler = new Map();
    d.spieler.forEach(([id, a, b, figur, weg, eigen]) => {
      const m = alt.get(id) || { id, herzen: 0, x: LAGER.start[0], z: LAGER.start[1], blick: 0, nick: 0, v: 0 }, hiess = m.name && nameVon(m); if (m.k && m.figur !== figur) kameradWeg(m);
      Object.assign(m, { name: [a, b], eigen: typeof eigen === 'string' ? eigen : '', figur, weg, farbe: TEAMFARBEN[id % TEAMFARBEN.length] }); mit.spieler.set(id, m); alt.delete(id);
      /* Neuer Name mitten in der Jagd: das Schild über dem Kopf neu schreiben */
      if (m.k && m.schild && hiess !== nameVon(m)) { welt.szene.remove(m.schild); wegwerfen(m.schild); m.schild = baueNamensschild(nameVon(m), m.farbe); welt.szene.add(m.schild); }
    });
    for (const m of alt.values()) kameradWeg(m); if (jagd && zustand === 'jagd') { for (const m of mit.spieler.values()) if (m.id !== mit.id && m.id !== jagd.gegner && !m.k) kameradDazu(m); teamZeigen(); }
    if (typeof lobbyForm === 'number' && !mit.spieler.has(lobbyForm)) lobbyForm = null;
    if (zustand === 'menu') { if (menuBild === 'lobby') { if (d.revier !== wahl) { wahl = d.revier; blenden(() => { weltLaden(wahl); bildWechseln('lobby'); }, REVIERE[wahl].name); } else { lobbyFuellen(); lobbyLager(); } } }
  },
  los(d) { if (!mit) return; blenden(() => { wahl = d.revier; jagd = null; zustand = 'menu'; menuBild = 'revier'; weltLaden(d.revier, d.seed); $('#blatt').hidden = true; menuKamera(0); mit.snaps = []; mit.versatz = undefined; mit.sperre = 0; jagdStart(null, d); senden('bereit'); }, REVIERE[d.revier].name); },
  b(t, w, sl, uhr, tiere, ereignisse) { if (!mit || !jagd || regie !== MIT) return; schnappen(t, w, sl, uhr, tiere); mit.t = t; if (ereignisse) for (const [n, ...x] of ereignisse) ((jagd.bestie && BESTIE_EREIGNIS[n]) || MIT_EREIGNIS[n] || EREIGNIS[n])?.(...x); },
  ende(grund, d) { if (mit && jagd && zustand === 'jagd') { jagd.fangZeit = d.fang; jagd.gefunden = d.gefunden; jagd.liste = d.spieler; const ich = d.spieler.find(q => q[0] === mit.id); if (ich) { jagd.verletzt = !!ich[2]; jagd.strafe = ich[4]; } if (grund === 'sieg') { tier.zustand = 'betaeubt'; tier.x = d.x; tier.z = d.z; } jagdEnde(grund); } },
};

/* ---------- Lobby-Fläche ---------- */
function lobbyOeffnen() { lobbyNotiz = null; bildWechseln('lobby'); if (SERVER && !mit) { verbinden('liste'); clearInterval(funk.takt); funk.takt = setInterval(() => { if (menuBild !== 'lobby' || mit) clearInterval(funk.takt); else senden('liste'); }, 4000); } }
function lobbyLager() {
  if (menuBild !== 'lobby') return; lagerRaeumen(); const l = mit?.spieler.size ? [...mit.spieler.values()] : [{ id: 0, name: S.name, eigen: S.eigen, figur: S.figur, farbe: TEAMFARBEN[0] }];
  l.forEach((m, i) => { const f = lagerStellen(m.figur, 77.3 + Math.abs(i - (l.length - 1) / 2) * 0.25, -3.3 - (i - (l.length - 1) / 2) * (l.length > 3 ? 0.88 : 1.02), Math.PI / 2, nameVon(m), m.farbe); if (l.length > 2) { f.schild.scale.multiplyScalar(0.8); f.schild.position.y += (i % 2) * 0.24; } if (mit && !(mit.begruesst ||= new Set()).has(m.id)) { mit.begruesst.add(m.id); f.wink = 1.8; } });
}
function lobbyHinweis(t) { lobbyNotiz = t ? [t, performance.now() + 5000] : null; const e = $('#lHinweis'); if (e) { e.textContent = t; e.hidden = !t; } }
const wahlZeile = (id, titel, unter, zu, auf) => `<div class="wahl"><button data-l="${id}-" aria-label="Voriges Revier" ${zu ? 'disabled' : ''}>${ikone('links')}</button><div><h2>${titel}</h2><p>${unter}</p></div><button data-l="${id}+" aria-label="Nächstes Revier" ${auf ? 'disabled' : ''}>${ikone('rechts')}</button></div>`;
/* Das Feld für einen eigenen Namen. Die Regeln stehen gleich darunter: wer speichert, hält sich daran. */
const namensFeld = (id, lang, wert, platz, regel, knopf = '') => `<form class="lrein lnamen" id="${id}"><input maxlength="${lang}" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="${platz}" aria-label="${platz}" value="${esc(wert)}"><button class="zweit">Speichern</button></form><p class="lregel">${regel}${knopf}</p>`;
const NAMENSREGEL = 'Bitte nicht deinen echten Namen und nichts Gemeines. Andere können Namen melden.';
function lobbyAktion() {
  if (lobbyForm === 'ich') return namensFeld('nForm', NAME_LANG, S.eigen || '', 'Dein Name', `2 bis ${NAME_LANG} Zeichen. ${NAMENSREGEL}`, ' <button data-l="wuerfeln">Lieber würfeln</button>');
  if (!mit || lobbyForm === null) return ''; const leite = mit.leiter === mit.id;
  if (lobbyForm === 'lobby') return leite ? namensFeld('lnForm', LOBBY_LANG, mit.name, 'Name der Lobby', `Der Name steht in der Liste der offenen Lobbys. ${NAMENSREGEL} Leer lassen: kein Name.`) : `<div class="lzwei"><button class="zweit" data-l="lmelden">Lobby-Namen melden</button><button class="zweit" data-l="formzu">Abbrechen</button></div>`;
  const m = mit.spieler.get(lobbyForm); if (!m) return '';
  return `<div class="lzwei">${m.eigen ? `<button class="zweit" data-l="melden" data-id="${m.id}">Namen melden</button>` : ''}${leite ? `<button class="zweit" data-l="weg" data-id="${m.id}">Rauswerfen</button>` : ''}${m.eigen && leite ? '' : '<button class="zweit" data-l="formzu">Abbrechen</button>'}</div>`;
}
function lobbyFuellen(hinweis = '') {
  /* Ein Hinweis bleibt ein paar Sekunden stehen, auch wenn die Lobby sich gleich wieder neu zeichnet */
  if (hinweis) lobbyNotiz = [hinweis, performance.now() + 5000]; else if (lobbyNotiz && performance.now() < lobbyNotiz[1]) hinweis = lobbyNotiz[0];
  const e = $('#pLobby'), code = $('#lCode')?.value || '', kopf = (t, u) => `<div class="lkopf"><div><h2>${t}</h2>${u ? `<p>${u}</p>` : ''}</div><button data-l="zu" aria-label="Schließen">${ikone('zu')}</button></div><p id="lHinweis" class="lhinweis" role="status" ${hinweis ? '' : 'hidden'}>${hinweis}</p>`;
  /* Was gerade getippt wird, bleibt stehen, auch wenn die Lobby sich in dem Moment ändert */
  const feld = e.querySelector('.lnamen input'), getippt = feld ? [feld.closest('form').id, feld.value, document.activeElement === feld] : null;
  const zurueck = () => { const f = getippt && e.querySelector(`#${getippt[0]} input`); if (f) { f.value = getippt[1]; if (getippt[2]) f.focus(); } };
  if (ohneNetz()) { e.innerHTML = kopf('Zusammen jagen') + '<p>Dafür brauchst du Internet. Schalt WLAN oder mobile Daten ein und versuch es nochmal.</p><button class="haupt" data-l="netz">Nochmal versuchen</button>'; return; }
  if (!SERVER) { e.innerHTML = kopf('Zusammen jagen') + '<p>Hier geht das noch nicht. Zusammen jagen klappt, sobald das Spiel auf seinem eigenen Server läuft.</p><p style="color:var(--matt)">Dann jagt ihr zu viert im selben Wald denselben Bigfoot.</p>'; return; }
  if (!mit) {
    if (lobbyForm !== 'ich') lobbyForm = null;
    e.innerHTML = `${kopf('Zusammen jagen', 'Bis zu vier Jäger, ein Bigfoot')}<div class="lname"><span>Du heißt <b>${esc(meinName())}</b></span><span><button data-l="eigen" aria-expanded="${lobbyForm === 'ich'}">Ändern</button><button data-l="wuerfeln">Würfeln</button></span></div>${lobbyAktion()}
      <button class="haupt" data-l="neu">Lobby aufmachen</button><form class="lrein" id="lForm"><input id="lCode" maxlength="12" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="WALD-123" aria-label="Code der Lobby" value="${code.replace(/[^A-Za-zÄÖÜäöü0-9 -]/g, '')}"><button class="zweit">Mit Code rein</button></form><div id="lListe"></div>`;
    $('#lForm').onsubmit = v => { v.preventDefault(); const c = $('#lCode').value.trim(); $('#lCode').blur(); if (c) { Ton.klick(); verbinden('rein', c, steckbrief()); } }; delete $('#lListe').dataset.h; lobbyListe(); zurueck(); return;
  }
  const r = REVIERE[mit.revier], leite = mit.leiter === mit.id, n = mit.spieler.size;
  const titel = leite ? `<button class="lbenennen" data-l="lobbyname" aria-expanded="${lobbyForm === 'lobby'}">${mit.name ? esc(mit.name) : 'Lobby benennen'}${ikone('stift')}</button>` : mit.name ? `<button class="lbenennen" data-l="lobbyname" aria-label="${esc(mit.name)}, Namen melden">${esc(mit.name)}${ikone('fahne')}</button>` : '<p>Euer Code</p>';
  /* Die Gefahrenstufe stellt der Leiter ein, so hoch, wie er selbst schon gekommen ist */
  const hoch = Math.max(frei(mit.revier), mit.stufe), stufeZeile = leite && hoch > 1 ? `<div class="gefahr"><button data-l="st-" aria-label="Eine Stufe leichter" ${mit.stufe <= 1 ? 'disabled' : ''}>−</button><p>Gefahrenstufe <b>${mit.stufe}</b> von ${hoch}</p><button data-l="st+" aria-label="Eine Stufe schwerer" ${mit.stufe >= hoch ? 'disabled' : ''}>+</button></div>` : mit.stufe > 1 ? `<p class="lstufe">Gefahrenstufe <b>${mit.stufe}</b>, Prämie ${dollar(jagdWesen(r, mit.stufe).lohn)}</p>` : '';
  /* Wer spielt den Bigfoot? Der Leiter wählt: der Computer oder einer aus der Lobby */
  const bn = mit.bestie >= 0 && spielerVon(mit.bestie) ? esc(nameVon(spielerVon(mit.bestie))) : '';
  const bestieZeile = leite && n > 1 ? `<div class="gefahr"><button data-l="be-" aria-label="Vorige Wahl">‹</button><p>Den Bigfoot spielt <b>${bn || 'der Computer'}</b></p><button data-l="be+" aria-label="Nächste Wahl">›</button></div>` : bn && n > 1 ? `<p class="lstufe"><b>${bn}</b> spielt den Bigfoot</p>` : '';
  const zeile = m => { const ich = m.id === mit.id, kann = ich || leite || m.eigen; return `<li class="${m.weg ? 'weg' : ''}${kann ? ' tipp' : ''}${lobbyForm === (ich ? 'ich' : m.id) ? ' an' : ''}" ${kann ? `data-l="${ich ? 'eigen' : 'wer'}" data-id="${m.id}" role="button" tabindex="0"` : ''}><i style="background:${m.farbe}"></i><span><b>${esc(nameVon(m))}${ich ? ' (du)' : ''}${kann ? ikone(ich ? 'stift' : 'mehr') : ''}</b>${m.weg ? 'Verbindung weg' : m.id === mit.bestie && n > 1 ? 'spielt den Bigfoot' : `${FIGUREN[m.figur].name}, ${FIGUREN[m.figur].kann}`}</span></li>`; };
  e.innerHTML = `<div class="lkopf"><div>${titel}<h2 class="lcode">${mit.code}</h2></div><button class="lladen" data-l="einladen">${ikone('teilen')}<span>Einladen</span></button><button data-l="raus" aria-label="Lobby verlassen">${ikone('zu')}</button></div><p id="lHinweis" class="lhinweis" role="status" ${hinweis ? '' : 'hidden'}>${hinweis}</p>
    ${leite ? wahlZeile('r', r.name, r.wesen, mit.revier === 0, mit.revier === REVIERE.length - 1 || !offen(mit.revier + 1)) : `<div class="wahl einzeln"><div><h2>${r.name}</h2><p>${r.wesen}</p></div></div>`}${stufeZeile}${bestieZeile}
    <ul class="lteam">${[...mit.spieler.values()].map(zeile).join('')}${n < TEAM_MAX ? `<li class="frei"><i></i><span>${TEAM_MAX - n === 1 ? 'Ein Platz' : TEAM_MAX - n + ' Plätze'} frei</span></li>` : ''}</ul>${lobbyAktion()}
    <div class="lzwei"><button class="zweit" data-l="figur">Figur wechseln</button><button class="zweit" data-l="offen" aria-pressed="${mit.offen}" ${leite ? '' : 'disabled'}>Offen für alle: ${mit.offen ? 'Ja' : 'Nein'}</button></div>
    <button class="haupt" data-l="los" ${leite || mit.laeuft ? '' : 'disabled'}>${mit.laeuft ? 'Zur Jagd dazustoßen' : leite ? (n > 1 ? `Zu ${['', '', 'zweit', 'dritt', 'viert'][n]} losjagen` : 'Allein losjagen') : 'Gleich geht es los …'}</button>`;
  zurueck();
}
function lobbyListe() {
  const e = $('#lListe'), l = funk.liste || []; if (!e) return; const h = l.length ? '<h3>Offene Lobbys</h3>' + l.map(([code, rv, n, laeuft, name]) => `<div class="loffen"><span><b>${name ? esc(name) : REVIERE[rv].name}</b>${name ? REVIERE[rv].name + ', ' : ''}${n} von ${TEAM_MAX}${laeuft ? ', schon auf der Jagd' : ''}</span>${name ? `<button class="lfahne" data-l="listmelden" data-code="${code}" aria-label="Namen ${esc(name)} melden">${ikone('fahne')}</button>` : ''}<button data-l="dazu" data-code="${code}">Dazu</button></div>`).join('') : '<p class="lleer">Gerade ist keine Lobby offen. Mach selbst eine auf!</p>';
  if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; }
}
$('#pLobby').addEventListener('keydown', v => { if ((v.key === 'Enter' || v.key === ' ') && v.target.matches('li[data-l]')) { v.preventDefault(); v.target.click(); } });
/* Eigener Name für sich oder die Lobby: prüfen, merken, dem Server sagen */
$('#pLobby').addEventListener('submit', v => {
  const f = v.target.closest('.lnamen'); if (!f) return; v.preventDefault(); const roh = f.querySelector('input').value.trim(); f.querySelector('input').blur(); Ton.klick();
  if (f.id === 'nForm') { const n = eigenName(roh, NAME_LANG); if (!n) return lobbyHinweis(`Dieser Name geht nicht. Nimm 2 bis ${NAME_LANG} Buchstaben oder Ziffern, ohne Schimpfwörter.`); S.eigen = n; sichern(); lobbyForm = null; if (mit) ichMelden(); lobbyFuellen(); lobbyLager(); }
  else if (mit) { const n = eigenName(roh, LOBBY_LANG); if (roh && !n) return lobbyHinweis(`Dieser Name geht nicht. Nimm 2 bis ${LOBBY_LANG} Buchstaben oder Ziffern, ohne Schimpfwörter.`); lobbyForm = null; senden('name', n); lobbyFuellen(); }
});
$('#pLobby').addEventListener('click', async e => {
  const b = e.target.closest('[data-l]'); if (!b) return; const t = b.dataset.l; Ton.start(); Ton.klick();
  if (t === 'zu') { funk.gewollt = !!mit; if (!mit) trennen(); bildWechseln('revier'); } else if (t === 'raus') { trennen(); lobbyOeffnen(); }
  else if (t === 'netz') { if (window.BigfootApp) window.BigfootApp.verbinden(); else if (!ohneNetz()) return lobbyOeffnen(); setTimeout(() => lobbyHinweis('Immer noch kein Internet.'), 900); }
  else if (t === 'wuerfeln') { S.name = nameWuerfeln(); S.eigen = ''; lobbyForm = null; sichern(); if (mit) ichMelden(); lobbyFuellen(); lobbyLager(); }
  else if (t === 'eigen' || t === 'lobbyname' || t === 'wer') { const f = t === 'eigen' ? 'ich' : t === 'lobbyname' ? 'lobby' : +b.dataset.id; lobbyForm = lobbyForm === f ? null : f; lobbyFuellen(); $('#pLobby .lnamen input')?.focus(); }
  else if (t === 'formzu') { lobbyForm = null; lobbyFuellen(); }
  else if (t === 'melden' || t === 'lmelden') { senden('melden', t === 'lmelden' ? 'lobby' : +b.dataset.id); lobbyForm = null; lobbyFuellen('Danke fürs Melden. Der Name ist jetzt für alle weg.'); }
  else if (t === 'listmelden') { senden('melden', b.dataset.code); b.disabled = true; lobbyHinweis('Danke fürs Melden. Melden ihn zwei Leute, verschwindet der Name.'); }
  else if (t === 'weg') { senden('weg', +b.dataset.id); lobbyForm = null; lobbyFuellen(); }
  else if (t === 'neu') { const i = offen(wahl) ? wahl : 0; verbinden('neu', i, steckbrief()); } else if (t === 'dazu') verbinden('rein', b.dataset.code, steckbrief());
  else if (t === 'be-' || t === 'be+') { const l = [-1, ...mit.spieler.keys()], i = Math.max(0, l.indexOf(mit.bestie)); senden('bestie', l[(i + (t === 'be+' ? 1 : l.length - 1)) % l.length]); }
  else if (t === 'st-' || t === 'st+') senden('stufe', klemm(mit.stufe + (t === 'st+' ? 1 : -1), 1, Math.max(frei(mit.revier), mit.stufe)));
  else if (t === 'r-' || t === 'r+') { const i = mit.revier + (t === 'r+' ? 1 : -1); if (REVIERE[i] && offen(i)) senden('revier', i); } else if (t === 'offen') senden('offen', !mit.offen);
  else if (t === 'figur') { figurZurueck = 'lobby'; bildWechseln('figur'); } else if (t === 'los') { b.disabled = true; senden('los'); }
  else if (t === 'einladen') { const u = `${location.origin}${location.pathname}?lobby=${mit.code}`, d = { title: 'Bigfoot-Jagd', text: `Jag mit mir Bigfoot! Code: ${mit.code}`, url: u }; try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(u); lobbyHinweis('Link kopiert. Schick ihn deinen Freunden.'); } } catch (f) { if (f?.name !== 'AbortError') lobbyHinweis(`Sag deinen Freunden den Code ${mit.code}.`); } }
});
/* Beim Laden: Kam man über einen Einladungslink, oder war man eben noch in einer Lobby? */
function lobbyVomLink() {
  if (!SERVER) return; const code = new URLSearchParams(location.search).get('lobby'); let alt = null; try { alt = JSON.parse(sessionStorage.getItem('bigfoot-lobby')); } catch { /* egal */ }
  if (alt && !ohneNetz() && Date.now() - alt[2] < 3600e3 && (!code || code === alt[0])) { mit = { code: alt[0], marke: alt[1], id: -1, spieler: new Map(), snaps: [], offen: false, revier: wahl, leiter: -1 }; bildWechseln('lobby'); lobbyHinweis('Ich bringe dich zurück in die Lobby …'); verbinden('wieder', alt[0], alt[1]); }
  else if (code) { bildWechseln('lobby'); if (!ohneNetz()) { const f = $('#lCode'); if (f) f.value = code.toUpperCase().slice(0, 12); verbinden('rein', code, steckbrief()); } }
  if (code) history.replaceState(null, '', location.pathname);
}

/* ---------- Mitspieler zeigen ---------- */
const lichtScheibe = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
function kameradDazu(m) {
  m.k = baueFigur(m.figur); m.teile = m.k.teile; m.k.wurzel.traverse(q => { if (q.isMesh && !q.material.transparent) q.castShadow = true; }); welt.szene.add(m.k.wurzel); schattenAn(m, 0.55); m.schild = baueNamensschild(nameVon(m), m.farbe); welt.szene.add(m.schild);
  m.fleck = new T.Mesh(lichtScheibe, new T.MeshBasicMaterial({ map: punktBild, color: '#ffe0a0', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.fleck.renderOrder = 2; welt.szene.add(m.fleck);
  if (thermo) for (const t of m.teile) t.material = waermeStoff;
}
function kameradWeg(m) { if (!m.k) return; welt.szene.remove(m.k.wurzel, m.schatten, m.schild, m.fleck); wegwerfen(m.k.wurzel); wegwerfen(m.schild); m.fleck.material.dispose(); m.k = m.teile = m.schild = m.schatten = m.fleck = null; }
function kameradenZeigen(dt) {
  const nacht = glatt(0.35, 0.7, welt.istDunkel());
  for (const m of kameraden()) {
    const y = Math.max(welt.hoehe(m.x, m.z), WASSER - 0.9), w = m.blick + Math.PI, d = Math.hypot(m.x - sp.x, m.z - sp.z); m.k.wurzel.position.set(m.x, y, m.z); m.k.wurzel.rotation.y = w; m.k.wurzel.visible = m.schild.visible = !m.versteckt;
    const alt = Math.floor(m.k.stand.phase / Math.PI); bewegeFigur(m.k, zeit, dt, { v: m.v, schleicht: m.schleicht, liegt: m.liegt, nick: m.nick }); if (Math.floor(m.k.stand.phase / Math.PI) !== alt && d < 22) ortTon('stampf', m.x, m.z, m.v > 5 ? 0.16 : 0.07);
    schattenSetzen(m); m.schatten.visible = !thermo; m.schild.position.set(m.x, y + (m.liegt ? 1.35 : 2.2), m.z); const g = klemm(d / 6.5, 0.55, 3.4); m.schild.scale.set(1.28 * g, 0.24 * g, 1); m.schild.visible = !m.versteckt && !thermo && !inKlauen() && !jagd.bestie; m.schild.material.opacity = m.weg ? 0.35 : klemm(1.6 - d / 70, 0.35, 1);
    /* Der Lichtkegel ist gemalt: Echte Lampen für alle wären für Handys zu teuer */
    const an = nacht * (m.liegt || m.dunkel || thermo ? 0 : 1), seite = Math.abs(Math.sin(winkelDiff(Math.atan2(sp.x - m.x, sp.z - m.z), w))); m.k.kegel.material.opacity = an * (0.1 + 0.16 * seite); m.k.kegel.visible = an > 0.02;
    const l = 7.5, fx = m.x + Math.sin(w) * l, fz = m.z + Math.cos(w) * l; m.fleck.visible = an > 0.02 && m.nick < 0.25; m.fleck.position.set(fx, Math.max(welt.hoehe(fx, fz), WASSER) + 0.06, fz); m.fleck.quaternion.setFromUnitVectors(HOCH, welt.neigung(fx, fz, v3)).multiply(drehQ.setFromAxisAngle(HOCH, w)); m.fleck.scale.set(2.1, 1, 3.9); m.fleck.material.opacity = an * 0.5;
  }
}
function teamZeigen() {
  const h = kameraden().map(m => `<li class="${m.liegt ? 'liegt' : ''}${m.weg ? ' weg' : ''}"><i style="background:${m.farbe}"></i>${esc(nameVon(m))}<span>${m.liegt ? 'braucht Hilfe!' : m.weg ? 'ist kurz weg' : '♥'.repeat(Math.max(0, m.herzen))}</span></li>`).join(''), e = $('#team'); if (e.dataset.h !== h) { e.dataset.h = h; e.innerHTML = h; }
}

/* ---------- Bewegungen vom Server ---------- */
const PUFFER = 115;
function schnappen(t, w, sl, uhr, tiere) {
  const jetzt = performance.now(), o = jetzt - t; mit.versatz = mit.versatz === undefined || o < mit.versatz ? o : mit.versatz + (o - mit.versatz) * 0.02; mit.snaps.push({ t, w, sl: new Map(sl.map(q => [q[0], q])) }); if (mit.snaps.length > 40) mit.snaps.splice(0, 20);
  jagd.zeit = uhr[0]; if (Math.abs(jagd.dauer - uhr[1]) > 0.5) jagd.dauer = uhr[1]; const ich = mit.snaps[mit.snaps.length - 1].sl.get(mit.id);
  if (ich) { sp.herzen !== ich[8] && ((sp.herzen = ich[8]), herzen()); mit.hilfe = ich[9]; mit.liegtUhr = ich[10]; const liegt = !!(ich[7] & 2); if (liegt !== sp.liegt) hinfallen(liegt); }
  for (const m of kameraden()) { const q = mit.snaps[mit.snaps.length - 1].sl.get(m.id); if (q) { m.herzen = q[8]; m.liegt = !!(q[7] & 2); m.weg = !!(q[7] & 8); m.versteckt = !!(q[7] & 32); m.hilfe = q[9]; } }
  if (w[7] !== tier.leben || w[8] !== tier.max) { tier.leben = w[7]; tier.max = w[8]; wachBalken(); } if (tiere) jagd.tiere.forEach((q, i) => { q.soll = tiere[i]; });
}
const zahlen = (a, b, f) => a + (b - a) * f, drehung = (a, b, f) => a + winkelDiff(b, a) * f;
function netzSchritt(dt) {
  if (!mit) return; // Lobby gerade verlassen, das Menü kommt gleich
  const l = mit.snaps; mit.seit = (mit.seit || 0) + dt; ichSenden();
  for (const t of jagd.tiere) if (t.soll) { const [x, z, w, v, schlaf] = t.soll, k = klemm(dt * 5, 0, 1); if (Math.hypot(t.x - x, t.z - z) > 12) { t.x = x; t.z = z; } t.x = misch(t.x, x, k); t.z = misch(t.z, z, k); t.w = drehung(t.w, w, k); t.v = v; if (schlaf || !(t.schlaf > 1)) t.schlaf = schlaf; else t.schlaf -= dt * 20; }
  if (tier.zustand === 'packen' || tier.zustand === 'werfen') tier.zt -= dt;
  if (l.length) {
    const t = performance.now() - mit.versatz - PUFFER; while (l.length > 2 && l[1].t <= t) l.shift();
    const a = l[0], b = l[1] || a, f = b === a ? 1 : klemm((t - a.t) / (b.t - a.t), 0, 1), A = a.w, B = b.w, q = f < 0.5 ? a : b;
    if (q.t >= mit.sperre) {
      const z = ZUSTAENDE[q.w[4]]; if (z !== tier.zustand) { if (inKlauen()) $('#hud').classList.remove('pack'); tier.zustand = z; tier.zt = q.w[5]; }
      const fl = q.w[10]; tier.aufmerk = q.w[9]; tier.starr = fl & 1; tier.guckt = fl & 2; tier.erkannt = fl & 4; tier.frisch = fl & 8; tier.nass = fl & 16; tier.ufer = fl & 32; tier.frisst = fl & 64; tier.opfer = q.w[11] === mit.id ? sp : spielerVon(q.w[11]) || null;
      if (!inKlauen() && !jagd.bestie) { if (Math.hypot(A[0] - B[0], A[1] - B[1]) > 3) { tier.x = q.w[0]; tier.z = q.w[1]; tier.w = q.w[2]; } else { tier.x = zahlen(A[0], B[0], f); tier.z = zahlen(A[1], B[1], f); tier.w = drehung(A[2], B[2], f); } tier.v = zahlen(A[3], B[3], f); tier.sink = zahlen(A[6], B[6], f); }
    }
    for (const m of kameraden()) {
      const p = a.sl.get(m.id), n = b.sl.get(m.id) || p; if (!p) continue; const weit = Math.hypot(p[1] - n[1], p[2] - n[2]) > 4, g = weit ? 1 : f;
      m.x = zahlen(p[1], n[1], g); m.z = zahlen(p[2], n[2], g); m.blick = drehung(p[3], n[3], g); m.nick = zahlen(p[4], n[4], g); m.v = zahlen(p[6], n[6], g); m.schleicht = !!(n[7] & 1); m.dunkel = !!(n[7] & 16);
    }
  }
  phaseWeiter(dt); kameradenZeigen(dt);
}
const kurz = (x, n = 100) => Math.round(x * n) / n;
function ichSenden() {
  /* Nach der echten Uhr, nicht nach der Spielzeit: Auch wenn das Bild stockt, hört der Server alle 0,4 Sekunden von uns */
  const jetzt = performance.now(); if (jetzt - (mit.gesendet || 0) < 66) return; const n = ['p', kurz(sp.x), kurz(sp.z), kurz(winkelDiff(sp.blick, 0), 1000), kurz(sp.nick), kurz(sp.hoch), kurz(sp.v), kurz(sp.laerm, 10), (sp.schleicht ? 1 : 0) | (thermo ? 16 : 0), kurz(halbBild())], s = n.join(); if (s === mit.zuletzt && jetzt - (mit.gesendet || 0) < 400) return; mit.gesendet = jetzt; mit.zuletzt = s; senden(...n);
}
/* Spielregie für mehrere: Alles geht an den Server, der entscheidet */
const MIT = {
  anfang(neuling, d) {
    wesen = wild = null; jagd.gegner = d.bestie ?? -1; jagd.mensch = jagd.gegner >= 0; jagd.bestie = jagd.mensch && jagd.gegner === mit.id; const u = d.du; Object.assign(sp, { id: mit.id, x: u.x, z: u.z, blick: u.blick, herzen: u.herzen, liegt: false }); Object.assign(jagd, { zeit: d.zeit, dauer: d.dauer, pfeile: u.pfeile, koederN: u.koeder, netzN: u.netz, fotoN: u.foto ?? 0, fackelN: u.fackel ?? 0, schuesse: u.nr, gefunden: d.gefunden });
    Object.assign(tier, { x: d.w[0], z: d.w[1], w: d.w[2], v: 0, zustand: 'wandern', leben: d.w[7], max: d.w[8], aufmerk: 0, opfer: null }); (d.haeuser || []).forEach((q, i) => { EREIGNIS.tuer(i, ...q.slice(0, 4)); EREIGNIS.haus(i, q[4] ?? 1, q[3], q[5] || [], q[6] ?? -1); }); EREIGNIS.spuren(d.spuren); EREIGNIS.funde(d.funde); for (const q of d.koeder) EREIGNIS.koeder(...q); for (const q of d.fotos || []) EREIGNIS.fotofalle(...q); for (const q of d.fackeln || []) EREIGNIS.fackel(...q); for (const q of d.fallen) EREIGNIS.falle(...q);
    tiereSetzen(d.tiere.map(([art, x, z, w]) => ({ art: art ? 'hase' : 'hirsch', x, z, w }))); for (const m of mit.spieler.values()) { m.k = null; if (m.id !== mit.id && m.id !== jagd.gegner) kameradDazu(m); } teamZeigen(); $('#zurufe').hidden = true; if (jagd.bestie) bestieAnfang();
  },
  schritt(dt) { netzSchritt(dt); }, schuss(nr, r) { senden('s', nr, kurz(r.x, 1e4), kurz(r.y, 1e4), kurz(r.z, 1e4)); }, treffer(p) { senden('t', p.nr); }, einschlag(x, z) { senden('e', kurz(x), kurz(z)); }, wild(i) { senden('w', i); },
  tuer(id, was) { senden('d', id, was); }, haus(id, art, nr) { if (nr === undefined) senden('i', id, art); else senden('i', id, art, nr); }, koeder(x, z) { senden('k', kurz(x), kurz(z)); }, netz(x, z) { senden('n', kurz(x), kurz(z)); }, foto(x, z) { senden('o', kurz(x), kurz(z)); }, fackel(x, z) { senden('l', kurz(x), kurz(z)); }, rufen() { senden('r'); }, finden(id) { senden('f', id); }, auffuellen() { senden('a'); }, anlegen() { senden('x'); },
};
const MIT_EREIGNIS = {
  /* Der Spieler-Bigfoot holt aus: Alle sehen die Pranke und hören es zischen */
  hieb() { tier.hiebBis = zeit + 0.4; if (Math.hypot(tier.x - sp.x, tier.z - sp.z) < 30 || jagd.bestie) Ton.husch(jagd.bestie ? 0 : vonOrt(tier.x, tier.z).pan); },
  packen(id, a) { if (id === sp.id) mit.sperre = mit.t; EREIGNIS.packen(id, a); },
  ko() { hinfallen(true); },
  schuss(id, x, y, z) {
    const m = spielerVon(id); if (!m?.k) return; ortTon('pfeilschuss', m.x, m.z, 0.9); const p = bauePfeil(), r = new T.Vector3(x, y, z); p.position.set(m.x, m.k.wurzel.position.y + 1.45, m.z).addScaledVector(r, 0.9); p.lookAt(v3.copy(p.position).add(r)); welt.szene.add(p); jagd.fliegend.push({ m: p, r: r.multiplyScalar(PFEIL_TEMPO), weg: 0, fremd: true });
  },
  liegt(id) { if (id !== sp.id) { melden(`${wer(id)} liegt am Boden! Lauf hin und hilf!`, 3.5); Ton.au(); } },
  auf(id, von) { if (id === sp.id) { hinfallen(false); melden(`${wer(von)} hat dir aufgeholfen!`, 3); } else melden(von === sp.id ? `Du hast ${dem(id)} aufgeholfen!` : `${wer(id)} ist wieder auf den Beinen.`, 3); Ton.fund(); },
  lager(id, x, z) { if (id === sp.id) { sp.x = x; sp.z = z; sp.vx = sp.vz = 0; hinfallen(false); const s = $('#schwarz'); s.classList.add('an'); setTimeout(() => s.classList.remove('an'), 900); melden('Du wachst im Lager auf. Zurück zu den anderen!', 3.5); } else melden(`${wer(id)} ist im Lager aufgewacht.`, 3); },
  zurueck(x, z) { sp.x = x; sp.z = z; sp.vx = sp.vz = 0; },
  zuruf(id, n) { const m = spielerVon(id); if (!m) return; melden(`${wer(id)}: ${ZURUFE[n]}`, 3); m.k && ortTon('ruf2', m.x, m.z, 1); marke('laut', m.x, m.z, 5); },
  rein(id) { melden(`${wer(id)} ist dazugekommen.`); }, raus(id, a, b, eigen) { melden(`${eigen || rufname([a, b])} ist gegangen.`); }, warte() { melden('Wir warten auf die anderen …', 6); }, geht() { startSpruch(); },
};
function hinfallen(an) { if (sp.liegt === an) return; sp.liegt = an; sp.da = !an; $('#hud').classList.toggle('liegt', an); if (an) { if (zoom) zielen(false); if (thermo) waermebild(false); $('#hud').classList.remove('pack'); Ton.atmen(0, 0.7); melden('Du liegst am Boden. Ruf um Hilfe!', 3.5); } else { sp.schleicht = false; schleichen(false); } }
const liegeText = () => (mit?.hilfe > 0 ? `Gleich stehst du wieder! ${Math.round(mit.hilfe * 100)} %` : `Halte durch! Noch ${Math.max(0, Math.ceil(mit?.liegtUhr || 0))} Sekunden`);
function hilfeSuchen() {
  let b = null, w = 2.7; for (const m of kameraden()) if (m.liegt) { const d = Math.hypot(m.x - sp.x, m.z - sp.z); if (d < w) { w = d; b = m; } } if (!b) return null;
  return [b.hilfe > 0 ? `Bleib hier! ${Math.round(b.hilfe * 100)} %` : `Hilf ${dem(b.id)} auf`, () => { senden('h', b.id); }];
}
const menuAuf = () => !!mit && zustand === 'jagd' && !$('#blatt').hidden;
function zurufen(n) { $('#zurufe').hidden = true; if (!mit) return; senden('z', n); Ton.ruf2(0, 0.7); melden(`Du rufst: ${ZURUFE[n]}`, 1.6); }
$('#zurufe').innerHTML = ZURUFE.map((t, i) => `<button data-z="${i}">${t}</button>`).join('');
$('#zurufe').addEventListener('pointerdown', e => { e.preventDefault(); const b = e.target.closest('[data-z]'); if (b) zurufen(+b.dataset.z); });
function insLobby() { blenden(() => { jagd = null; zustand = 'menu'; $('#hud').hidden = true; $('#blatt').hidden = true; $('#menu').hidden = false; wahl = mit ? mit.revier : wahl; for (const m of mit?.spieler.values() || []) m.k = null; weltLaden(wahl); menuFuellen(); bildWechseln('lobby'); }, REVIERE[mit ? mit.revier : wahl].name); }

/* ---------- Spielstand mitnehmen: als Text kopieren und woanders einsetzen ---------- */
const packe = () => { const d = JSON.parse(JSON.stringify(S)); for (const k in d.reviere) delete d.reviere[k].foto; return 'BIGFOOT1.' + btoa(unescape(encodeURIComponent(JSON.stringify(d)))); };
function entpacke(t) { const m = /BIGFOOT1\.([A-Za-z0-9+/=]+)/.exec(t.replace(/\s+/g, '')); if (!m) return null; try { const d = JSON.parse(decodeURIComponent(escape(atob(m[1])))); return d && typeof d === 'object' && d.v === 1 ? sauber(d) : null; } catch { return null; } }
function mitnehmenZeigen() { blatt('Spielstand mitnehmen', `<p style="color:var(--matt)">Kopier diesen Text. Auf dem anderen Gerät oder der anderen Seite setzt du ihn hier wieder ein. Die Fotos bleiben auf diesem Gerät.</p><textarea class="feld" id="mText" readonly rows="3" aria-label="Dein Spielstand als Text">${packe()}</textarea><button class="haupt" data-tu="kopieren">Kopieren</button><h3 style="margin:22px 0 8px">Woanders weitergespielt?</h3><textarea class="feld" id="mNeu" rows="3" placeholder="Text hier einsetzen" aria-label="Spielstand einsetzen"></textarea><button class="zweit" data-tu="einsetzen">Diesen Spielstand laden</button><p id="mSagt" role="status" style="min-height:1.5em;margin-top:10px;font-weight:700"></p>`); }
async function kopieren() { const f = $('#mText'); f.focus(); f.select(); let ok = false; try { await navigator.clipboard.writeText(f.value); ok = true; } catch { try { ok = document.execCommand('copy'); } catch { /* dann von Hand */ } } $('#mSagt').textContent = ok ? 'Kopiert.' : 'Halte den Text gedrückt und wähl „Kopieren“.'; }
function einsetzen() { const d = entpacke($('#mNeu').value); if (!d) { $('#mSagt').textContent = 'Das ist kein Spielstand. Hast du den ganzen Text kopiert?'; return; } for (const k in S.reviere) if (d.reviere[k] && S.reviere[k].foto) d.reviere[k].foto = S.reviere[k].foto; d.set = S.set; d.seit = Date.now(); S = d; sichern(); gewehrBauen(); Ton.kauf(); let i = 0; while (i < REVIERE.length - 1 && gefangen(i)) i++; insMenu(i); }

/* ---------- Als Bigfoot spielen ----------
   Einer aus der Lobby lenkt das Wesen. Er sieht es von hinten, läuft mit dem Stick und hat drei Knöpfe:
   zuschlagen, brüllen und wittern. Der Server prüft alles und zeigt den Jägern, was er tut. */
const BEST = { puste: 1, erschoepft: false, blind: false, nah: 1, hieb: 0, bruell: 0, witter: 0, baeume: [], baumUhr: 0 };
const BESTIE_KNOEPFE = [['#schuss', 'schuss', 'kralle', 'Betäubungspfeil schießen', 'Zuschlagen', 'hieb'], ['#ziel', 'ziel', 'ruf', 'Zielfernrohr', 'Brüllen', 'bruell'], ['#schleich', 'schleich', 'ohr', 'Schleichen', 'Wittern', 'witter']];
const FEST = ['betaeubt', 'falle', 'taumeln', 'drohen', 'packen'];
function bestieKnoepfe(an) {
  $('#hud').classList.toggle('bestie', an); $('#hud').classList.remove('blind');
  for (const [id, a, b, ta, tb] of BESTIE_KNOEPFE) { const k = $(id); k.querySelector('use').setAttribute('href', '#i-' + (an ? b : a)); k.setAttribute('aria-label', an ? tb : ta); delete k.dataset.z; k.classList.remove('wartet'); }
  $('#tasten').textContent = an ? 'W A S D laufen · Umschalt rennen · Klick zuschlagen · Q brüllen · C wittern' : 'W A S D laufen · Umschalt rennen · Klick schießen · M Karte';
  if (tier?.k) { tier.k.wurzel.visible = true; tier.glanz.visible = true; }
}
function bestieAnfang() {
  Object.assign(BEST, { puste: 1, erschoepft: false, blind: false, nah: 1, hieb: 0, bruell: 0, witter: 0, baeume: [], baumUhr: 0 }); bestieKnoepfe(true); fahrt = 0; jagd.umSagen = false; jagd.tipp = 99; sp.hoch = 2;
  aktion = aktion2 = null; $('#aktion').hidden = $('#aktion2').hidden = true; $('#hilfe').hidden = true; $('#wach').hidden = false; wachBalken();
}
/* Laufen: wie ein Jäger, nur schwerer und schneller. Rennen kostet Puste. */
function bestieLaufen(dt) {
  const z = tier.zustand, fest = FEST.includes(z), T_ = eingabe.tasten;
  let ix = eingabe.x + ((T_.d || T_.arrowright ? 1 : 0) - (T_.a || T_.arrowleft ? 1 : 0)), iy = eingabe.y + ((T_.w || T_.arrowup ? 1 : 0) - (T_.s || T_.arrowdown ? 1 : 0)); const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  const rennt = (T_.shift || stick.rennt) && iy > 0.25 && BEST.puste > 0.02 && !BEST.erschoepft && !fest;
  BEST.puste = klemm(BEST.puste + (rennt ? -dt / BESTIE.puste : dt / 9), 0, 1); if (BEST.puste <= 0.02) BEST.erschoepft = true; if (BEST.puste > 0.3) BEST.erschoepft = false;
  const tief = welt.tief(sp.x, sp.z), tempo = fest ? 0 : (rennt ? BESTIE.rennen : BESTIE.gehen) * tier.o.tempo * (BEST.blind ? 0.6 : 1) * (tief > 0.2 ? 0.7 : 1);
  const s = Math.sin(sp.blick), c = Math.cos(sp.blick); sp.vx = misch(sp.vx || 0, (-s * iy + c * ix) * tempo, klemm(dt * 8, 0, 1)); sp.vz = misch(sp.vz || 0, (-c * iy - s * ix) * tempo, klemm(dt * 8, 0, 1));
  const ax = sp.x, az = sp.z; v1.set(sp.x + sp.vx * dt, 0, sp.z + sp.vz * dt); if (welt.tief(v1.x, v1.z) > 1.4) v1.set(ax, 0, az); welt.stossen(v1, 0.5);
  /* Durch eine geschlossene Tür kommt er nicht. Das sagt auch der Server. */
  const h0 = welt.imHaus(ax, az), h1 = welt.imHaus(v1.x, v1.z); if (h0 !== h1 && (h0 || h1).tuer.zu) v1.set(ax, 0, az);
  sp.x = v1.x; sp.z = v1.z; sp.v = Math.hypot(sp.x - ax, sp.z - az) / Math.max(dt, 0.001); sp.rennt = rennt; sp.laerm = 0; sp.nick = klemm(sp.nick, -0.55, 0.5); $('#stick').classList.toggle('renn', rennt);
  /* Packt er jemanden oder liegt er betäubt, bestimmt der Server, wo er steht */
  const q = mit.snaps[mit.snaps.length - 1]; if (q && (z === 'packen' || z === 'betaeubt') && Math.hypot(q.w[0] - sp.x, q.w[1] - sp.z) > 0.3) { sp.x = q.w[0]; sp.z = q.w[1]; sp.vx = sp.vz = 0; if (z === 'packen') sp.blick = q.w[2] - Math.PI; }
  Object.assign(tier, { x: sp.x, z: sp.z, w: sp.blick + Math.PI, v: sp.v, sink: 0 });
}
/* Hängt die Kamera in einer Baumkrone, sieht man nur Grün. Darum merkt sie sich die Bäume ringsum und rückt näher heran. */
function inKrone(x, y, z) {
  for (const [bx, bz, s, by, laub] of BEST.baeume) { const h = (y - by) / s, d = Math.hypot(x - bx, z - bz) / s; if (laub ? h > 3.4 && h < 7.9 && d < 2.7 : h > 1.6 && h < 10.8 && d < 2.9 * (1 - (h - 1.6) / 9.2) + 0.3) return true; }
  return false;
}
/* Die Kamera schwebt hinter ihm. Im Haus und im dichten Wald ist dafür kein Platz: Dort schaut man durch seine Augen. */
function bestieKamera(dt) {
  const g = tier.o.groesse, drin = welt.imHaus(sp.x, sp.z), boden = Math.max(welt.hoehe(sp.x, sp.z), WASSER - 0.9), s = Math.sin(sp.blick), c = Math.cos(sp.blick);
  BEST.baumUhr = (BEST.baumUhr || 0) - dt; if (BEST.baumUhr < 0) { BEST.baumUhr = 0.3; const l = welt.liste, nah = b => Math.hypot(b.x - sp.x, b.z - sp.z) < 17, zu = laub => b => [b.x, b.z, b.s, welt.hoehe(b.x, b.z), laub]; BEST.baeume = [...l.tanneA, ...l.tanneB].filter(nah).map(zu(0)).concat(l.laub.filter(nah).map(zu(1))); }
  const kopf = drin ? Math.min(boden + 2.2 * g, drin.y + drin.hoch - 0.45) : boden + 2.25 * g, ort = f => { const w = 5.4 * g * f, x = sp.x + s * w, z = sp.z + c * w; return [x, Math.max(kopf + 0.85 * g * f, Math.max(welt.hoehe(x, z), WASSER) + 0.8), z]; };
  /* Frei muss die Stelle der Kamera sein und der halbe Weg bis zu ihm: sonst steht ein Baum im Bild */
  let soll = 0; if (!drin) for (const f of [1, 0.72, 0.48]) if (!inKrone(...ort(f)) && !inKrone(...ort(f * 0.5))) { soll = f; break; }
  BEST.nah = misch(BEST.nah, soll, klemm(dt * 6, 0, 1)); const [x, y, z] = ort(BEST.nah); auge.set(sp.x, kopf, sp.z); ruettel = Math.max(0, ruettel - dt * 1.6); const q = ruettel * ruettel * (ruhig ? 0 : 1);
  kamera.position.set(x, y, z); kamera.rotation.set(sp.nick - 0.1 * BEST.nah + (Math.random() - 0.5) * q * 0.1, sp.blick + (Math.random() - 0.5) * q * 0.1, 0);
  const fov = (W < H ? 80 : 66) + (sp.rennt ? 5 : 0); if (Math.abs(kamera.fov - fov) > 0.1) { kamera.fov = misch(kamera.fov, fov, klemm(dt * 8, 0, 1)); kamera.updateProjectionMatrix(); }
  tier.k.wurzel.visible = BEST.nah > 0.3; tier.glanz.visible = false;
  /* Er braucht keine Lampe: Bei Nacht sieht er gut */
  welt.flacker = 0; welt.dunkelheit(welt.revier.dunkel[0] * 0.45);
}
/* 1 zuschlagen, 2 brüllen, 3 wittern. Jeder Knopf braucht danach eine Pause. */
function bestieTat(nr) {
  const k = ['', 'hieb', 'bruell', 'witter'][nr]; if (zustand !== 'jagd' || menuAuf() || FEST.includes(tier.zustand) || zeit < BEST[k]) return; Ton.start();
  const tuer = nr === 1 && welt.haeuser.some(h => h.tuer.zu && Math.hypot(h.tuer.x - sp.x, h.tuer.z - sp.z) < 3); BEST[k] = zeit + (tuer ? BESTIE.tuer : BESTIE[k]); senden('q', nr); ruettel = Math.max(ruettel, nr === 2 ? 0.5 : nr === 1 ? 0.18 : 0);
}
function bestieAnzeigen(dt) {
  $('#puste b').style.width = BEST.puste * 100 + '%'; $('#puste').style.opacity = BEST.puste < 0.99 ? 1 : 0; $('#uhr').textContent = uhrzeit(jagd.zeit); kompassMalen();
  for (const [id, , , , , k] of BESTIE_KNOEPFE) { const r = BEST[k] - zeit, e = $(id); e.classList.toggle('wartet', r > 0); if (r > 1.5) e.dataset.z = Math.ceil(r); else delete e.dataset.z; }
  lageUhr -= dt; if (lageUhr > 0) return; lageUhr = 0.25; teamZeigen();
  const z = tier.zustand, n = kameraden().filter(m => !m.liegt && !m.weg).length, e = $('#lage'); let t, alarm = true;
  if (z === 'betaeubt') t = 'Du bist betäubt …'; else if (z === 'falle') t = 'Du hängst im Netz!'; else if (BEST.blind) t = 'Das Licht blendet dich!'; else if (z === 'taumeln') t = 'Getroffen!'; else { alarm = false; t = n ? `Noch ${n} Jäger auf den Beinen` : 'Kein Jäger steht mehr'; }
  if (e.textContent !== t) e.textContent = t; e.classList.toggle('alarm', alarm);
}
/* Was der Server meldet, klingt für den Bigfoot anders als für die Jäger */
const BESTIE_EREIGNIS = {
  melden(t) { const u = /Netz! Schnell/.test(t) ? 'Ein Netz! Gleich reißt du dich los.' : /losgerissen/.test(t) ? 'Du bist wieder frei!' : /Fotofalle zertrümmert/.test(t) ? 'Fotofalle kaputt.' : /Netz zerrissen/.test(t) ? 'Netz zerrissen.' : /Köder gefressen/.test(t) ? 'Lecker! Du bist wieder kräftiger.' : ''; if (u) melden(u, 3); },
  hinweis(t) { melden(t, 3); },
  getroffen(id) { ruettel = Math.max(ruettel, 0.6); Ton.au(); wachBalken(); melden(`${wer(id)} hat dich getroffen!`, 2.2); const e = $('#treffer'); e.classList.add('an'); setTimeout(() => e.classList.remove('an'), 80); },
  schlaeft() { tier.leben = 0; wachBalken(); Ton.verloren(); melden('Du bist betäubt. Gleich legen sie dir den Peilsender an.', 6); },
  erholt() { wachBalken(); if (!jagd.erholtGesagt) { jagd.erholtGesagt = true; melden('Du erholst dich. In Ruhe kommt deine Kraft zurück.', 3.2); } },
  ausgeloest(id, x, z) { EREIGNIS.ausgeloest(id, x, z); melden('Klick! Eine Fotofalle. Jetzt wissen sie, wo du bist.', 3.5); },
  packen(id) { Ton.bruellen(0, 0.7, tiefe()); melden(`Du hast ${wen(id)} gepackt!`, 2.5); },
  befreit(id, von) { melden(`${wer(von)} hat ${wen(id)} befreit!`, 3); },
  liegt(id) { melden(`${wer(id)} liegt am Boden!`, 3); Ton.fund(); },
  auf(id) { melden(`${wer(id)} steht wieder.`, 3); },
  blind(an) { BEST.blind = !!an; $('#hud').classList.toggle('blind', !!an); if (an) melden('Eine Fackel! Im Licht bist du langsam und kannst nicht zuschlagen.', 3.5); },
  /* Wittern: Der Kompass zeigt kurz alle Jäger, dazu steht da, wo der nächste ist */
  witterung(l) {
    for (const q of l) marke('laut', q[1], q[2], 7); const n = l.filter(q => q[3] !== 2).sort((a, b) => Math.hypot(a[1] - sp.x, a[2] - sp.z) - Math.hypot(b[1] - sp.x, b[2] - sp.z)); Ton.atmen(0, 0.6); if (!n.length) return melden('Du witterst niemanden, der noch steht.', 3);
    const q = n[0], r = RICHTUNG[((Math.round(Math.atan2(q[1] - sp.x, -(q[2] - sp.z)) / (Math.PI / 4)) % 8) + 8) % 8]; melden(`Du witterst ${n.length} Jäger. Der nächste: ${Math.round(Math.hypot(q[1] - sp.x, q[2] - sp.z))} m im ${r}${q[3] === 1 ? ', gut versteckt' : ''}.`, 5);
  },
};
function bestieEnde(grund) {
  const r = tier.o, sieg = grund !== 'sieg', geld = sieg ? Math.round(r.lohn * 0.5) : 0; loslassen(); bestieKnoepfe(false); $('#hud').classList.remove('mit'); $('#zurufe').hidden = true; document.exitPointerLock?.(); Ton.angst(0); Ton.wetter(0, 0, false); welt.wetter('klar', 0); welt.blitz(0);
  S.geld += geld; sichern(); zustand = 'ende'; $('#hud').hidden = true; if (sieg) Ton.sieg(); else Ton.verloren();
  const titel = sieg ? (grund === 'zeit' ? 'Sie haben dich nicht erwischt' : 'Der Wald gehört dir') : 'Sie haben dich erwischt';
  const text = sieg ? (grund === 'zeit' ? 'Die Zeit ist um, und du bist noch wach. Die Jäger ziehen ab.' : 'Kein Jäger steht mehr. Sie wachen in der Hütte auf und kommen so schnell nicht wieder.') : 'Du schläfst dich aus und wachst mit einem Peilsender am Arm auf. Nächstes Mal: Bleib in Bewegung und pack sie einzeln.';
  setTimeout(() => { if (zustand !== 'ende') return; blatt(titel, `<div class="schluss" style="grid-template-columns:1fr"><dl>${geld ? `<dt>Als Bigfoot gewonnen</dt><dd>${dollar(geld)}</dd>` : ''}<dt class="summe">Verdient</dt><dd class="summe">${dollar(geld)}</dd></dl></div>${teamTafel()}<p style="margin-bottom:14px;color:var(--matt)">${text}</p><div class="knoepfe"><button class="haupt" data-tu="lobby">Zurück zur Lobby</button><button class="zweit" data-tu="laden">Ausrüstung kaufen</button></div>`, false); }, 1200);
}
