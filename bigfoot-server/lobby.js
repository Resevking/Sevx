'use strict';
/* Eine Lobby: bis zu vier Jäger, ein Wald, ein Bigfoot. Der Server rechnet, die Handys zeigen nur an.
   Jede Nachricht ist eine Liste: [Art, Wert, Wert, …]. Was die Handys schicken, wird hier geprüft. */
const { randomBytes } = require('node:crypto');
const G = require('./spielteile');

const SCHRITT = 1 / 30, SENDE_JEDEN = 2, TIERE_JEDEN = 3; // rechnen 30-mal, senden 15-mal pro Sekunde
const LIEGT = 45, HILFE = 3, WEG_NACH = 3000, RAUS_NACH = 60000, LADE_WARTEN = 15, SPUREN_MAX = 600;
/* Gibt es Eintrag i in der Liste? Nur echte Nummern zählen, keine Eigenschaften wie „length“ */
const eintrag = (l, i) => (Number.isInteger(i) && i >= 0 && i < l.length ? l[i] : undefined);
const zahl = x => typeof x === 'number' && Number.isFinite(x);
const rund = x => (typeof x !== 'number' ? x : Number.isInteger(x) ? x : Math.round(x * (Math.abs(x) < 7 ? 1000 : 100)) / (Math.abs(x) < 7 ? 1000 : 100));
const tiefRund = x => (Array.isArray(x) ? x.map(tiefRund) : rund(x));

class Lobby {
  constructor(code, revier) {
    Object.assign(this, { code, revier, stufe: 1, offen: false, name: '', nameZu: false, fremdGemeldet: new Set(), verbannt: new Map(), leiter: 0, bestie: -1, lenker: null, zustand: 'lager', spieler: new Map(), naechste: 0, leerSeit: 0, geaendert: true, seit: Date.now() });
  }

  /* ---------- Kommen und Gehen ---------- */
  get verbunden() { let n = 0; for (const p of this.spieler.values()) if (p.ws) n++; return n; }
  freieNummer() { for (let i = 0; i < G.TEAM_MAX; i++) if (![...this.spieler.keys()].includes(i)) return i; return -1; }
  rein(ws, brief) {
    const id = this.freieNummer(); if (id < 0) return null;
    const p = { id, marke: randomBytes(12).toString('hex'), ws, ip: ws.ip, wegSeit: 0, da: false, bereit: false, gemeldet: false, meldungen: 0, aus: [], ...this.pruefeBrief(brief) };
    this.spieler.set(id, p); if (this.verbunden === 1 || !this.spieler.has(this.leiter)) this.leiter = id;
    this.an(p, 'du', id, p.marke, this.code); if (this.zustand === 'jagd') { this.anfangen(p); this.wesen.menge(this.jaeger.length); this.allen(['rein', id], id); } this.rundruf(); if (this.zustand === 'jagd') this.schickeWelt(p); return p;
  }
  wieder(ws, marke) {
    const p = [...this.spieler.values()].find(q => q.marke === marke); if (!p) return null;
    if (p.ws && p.ws !== ws) { p.ws.spieler = null; p.ws.close(4000); } p.ws = ws; p.wegSeit = 0; p.bereit = false; p.aus = [];
    this.an(p, 'du', p.id, p.marke, this.code); this.leiterPruefen(); this.rundruf(); if (this.zustand === 'jagd') this.schickeWelt(p); return p;
  }
  abgerissen(p) { this.wesen?.ausSchrank(p); p.ws = null; p.wegSeit = Date.now(); p.da = false; p.bereit = false; this.rundruf(); }
  /* Ist der Leiter länger weg, übernimmt jemand anderes. Wer nur kurz neu lädt, bleibt Leiter. */
  leiterPruefen() { const p = this.spieler.get(this.leiter); if (p && (p.ws || Date.now() - p.wegSeit < 6000)) return; const alt = this.leiter; this.leiterSuchen(); if (alt !== this.leiter) this.rundruf(); }
  raus(p) {
    this.wesen?.ausSchrank(p); this.spieler.delete(p.id); p.ws = null; p.da = false; if (this.bestie === p.id) this.bestie = -1;
    /* Geht der Spieler, der den Bigfoot lenkt, übernimmt der Rechner */
    if (this.lenker === p) { this.lenker = null; this.wesen?.lenken(null); this.allen(['melden', 'Der Bigfoot denkt jetzt wieder selbst.']); } for (const q of this.spieler.values()) if (q.hilft === p.id) q.hilft = -1; if (this.leiter === p.id) this.leiterSuchen();
    if (this.zustand === 'jagd') { this.jaeger = this.jaeger.filter(q => q !== p); this.jaegerListe.splice(0, this.jaegerListe.length, ...this.jaeger); if (this.jaeger.length) this.wesen.menge(this.jaeger.length); this.allen(['raus', p.id, ...p.name, this.zeigName(p)]); this.alleAmBoden(); } this.rundruf();
  }
  leiterSuchen() { const p = [...this.spieler.values()].find(q => q.ws) || [...this.spieler.values()][0]; this.leiter = p ? p.id : 0; }
  pruefeBrief(b) {
    const s = {}, n = Array.isArray(b?.name) ? b.name : []; s.name = [eintrag(G.NAME_A, n[0]) ? n[0] : 0, eintrag(G.NAME_B, n[1]) ? n[1] : 0]; s.eigen = G.eigenName(b?.eigen, G.NAME_LANG); s.figur = eintrag(G.FIGUREN, b?.figur) ? b.figur : 0;
    s.stufen = {}; G.AUSRUESTUNG.forEach((a, i) => { const q = b?.stufen?.[i]; s.stufen[a.id] = Number.isInteger(q) ? G.klemm(q, 0, a.preis.length) : 0; }); s.werte = G.werteVon(s.stufen, s.figur); return s;
  }

  /* ---------- Senden ---------- */
  an(p, ...n) { if (p.ws?.readyState === 1) p.ws.send(JSON.stringify(n)); }
  /* Eigene Namen: Ein gemeldeter Name ist für alle weg, der Jäger trägt dann wieder seinen gewürfelten */
  zeigName(p) { return p.gemeldet ? '' : p.eigen; }
  nameWeg() { if (!this.name) return; this.name = ''; this.nameZu = true; this.rundruf(); this.an(this.spieler.get(this.leiter), 'fehler', 'lgemeldet'); }
  /* Meldet jemand von außen den Namen einer offenen Lobby, braucht es zwei verschiedene Melder */
  fremdMelden(ip) { if (!this.name || !this.offen) return; this.fremdGemeldet.add(ip); if (this.fremdGemeldet.size >= 2) this.nameWeg(); }
  rundruf() { this.geaendert = true; const d = { code: this.code, name: this.name, offen: this.offen, leiter: this.leiter, bestie: this.bestie, revier: this.revier, stufe: this.stufe, laeuft: this.zustand === 'jagd', spieler: [...this.spieler.values()].map(p => [p.id, ...p.name, p.figur, p.ws ? 0 : 1, this.zeigName(p)]) }; for (const p of this.spieler.values()) this.an(p, 'lobby', d); }
  /* Ereignisse sammeln sich und gehen mit dem nächsten Bild hinaus */
  allen(e, ausser = -1) { for (const p of this.spieler.values()) if (p.bereit && p.id !== ausser && p.aus.length < 200) p.aus.push(e); }
  ereignis(was, an, ...w) {
    if (was === 'tritt') this.merken([w[0], w[1], w[2], w[3], 0]); else if (was === 'spuren') for (const q of w[0]) this.merken(q);
    const e = tiefRund([was, ...w]); if (an === null) this.allen(e); else { const p = this.spieler.get(an); if (p?.bereit && p.aus.length < 200) p.aus.push(e); if (was === 'ko' && p) this.umgefallen(p); }
  }
  merken([x, z, w, s, alter]) { this.spuren.push([x, z, w, s, this.dauer - alter]); if (this.spuren.length > SPUREN_MAX) this.spuren.shift(); }

  /* ---------- Jagd ---------- */
  start() {
    if (this.zustand === 'jagd') return; const r = G.REVIERE[this.revier]; this.zustand = 'jagd'; this.seed = Math.floor(Math.random() * 1e9); this.welt = G.baueGelaende(r, this.seed);
    /* Gefahrenstufe und Umstand gelten für alle in der Lobby */
    this.umstand = this.umstandFest ?? G.umstandWuerfeln(this.stufe); const o = G.jagdWesen(r, this.stufe, this.umstand);
    /* Spielt einer den Bigfoot? Dann jagen die anderen ihn, und die Jagd ist kürzer. Allein geht das nicht. */
    const b = this.spieler.get(this.bestie), lenker = b?.ws && this.spieler.size > 1 ? b : null; this.lenker = lenker; if (lenker) o.zeit = Math.min(o.zeit, G.BESTIE.zeit);
    Object.assign(this, { zeit: o.zeit, dauer: 0, fang: 0, spuren: [], takt: 0, laeuft: false, warteUhr: 0, bilder: [], t: { o, x: 0, z: 0, w: 0, sink: 0 }, jaegerListe: [] });
    this.jaeger = [...this.spieler.values()].filter(p => p !== lenker); for (const p of this.jaeger) this.anfangen(p, true);
    if (lenker) Object.assign(lenker, { schrank: null, da: false, bereit: false, liegt: false, liegtUhr: 0, hilft: -1, aus: [], letztes: Date.now(), letzterZuruf: 0 });
    this.wesen = G.neuesWesen(this.t, this.welt, this.jaegerListe, (...e) => this.ereignis(...e)); this.wesen.menge(this.jaeger.length); this.tiere = G.neueTiere(this.welt, this.jaegerListe); this.wesen.anfang(false); this.rundruf(); for (const p of this.dabei) this.schickeWelt(p);
  }
  anfangen(p, amStart) {
    const i = p.id, w = p.werte; p.schrank = null; Object.assign(p, { x: G.LAGER.start[0] + (i % 2) * 1.6, z: G.LAGER.start[1] + (i - 1.5) * 1.5, blick: Math.PI / 2, nick: 0, hoch: 1.68, v: 0, laerm: 0, halb: 0.6, schleicht: false, dunkel: false, herzen: w.weste, schonung: 0, liegt: false, liegtUhr: 0, hilfe: 0, hilft: -1,
      pfeile: this.t.o.pfeile || (p.stufen.pfeil + p.stufen.lader >= 4 ? 10 : G.PFEILE), koeder: w.koeder, netz: w.netz, foto: w.foto, fackel: w.fackel, nr: 0, schuesse: new Map(), letzterSchuss: 0, letzterRuf: 0, letzterZuruf: 0, strafe: 0, treffer: 0, geholfen: 0, verletzt: false, heilUhr: 0, letztes: Date.now(), da: false, bereit: false, aus: [] });
    if (!this.jaeger.includes(p)) this.jaeger.push(p); this.jaegerListe.push(p); if (!amStart) p.schonung = 3;
  }
  /* Alle, die in dieser Jagd mitspielen: die Jäger und, wenn es einen gibt, der Spieler als Bigfoot */
  get dabei() { return this.lenker ? [...this.jaeger, this.lenker] : this.jaeger; }
  tierBild() { const t = this.t; return tiefRund([t.x, t.z, t.w, t.v, G.ZUSTAENDE.indexOf(t.zustand), Math.min(99, t.zt), t.sink, t.leben, t.max, t.aufmerk, (t.starr > 0 ? 1 : 0) | (t.guckt ? 2 : 0) | (t.erkannt ? 4 : 0) | (t.frisch ? 8 : 0) | (t.nass ? 16 : 0) | (t.ufer ? 32 : 0) | (t.frisst ? 64 : 0), t.opfer?.id ?? -1]); }
  schickeWelt(p) {
    const t = this.t, ich = p === this.lenker;
    this.an(p, 'los', { revier: this.revier, stufe: this.stufe, umstand: this.umstand, bestie: this.lenker ? this.lenker.id : -1, seed: this.seed, zeit: rund(this.zeit), dauer: rund(this.dauer), w: this.tierBild(), gefunden: this.wesen.gefunden, spuren: this.spuren.map(([x, z, w, s, t]) => tiefRund([x, z, w, s, this.dauer - t])), funde: this.wesen.funde.filter(f => f.da).map(f => tiefRund([f.id, f.art, f.x, f.z, f.w])),
      haeuser: this.welt.haeuser.map(h => [h.tuer.zu ? 1 : 0, h.tuer.hp, h.tuer.kaputt ? 1 : 0, h.bretter, h.licht ? 1 : 0, h.fenster.map(f => (f.zu ? f.hp : 0)), h.schrank.wer]), koeder: this.wesen.koeder.filter(k => k.rest > 0).map(k => tiefRund([k.id, k.x, k.z])), fallen: this.wesen.fallen.filter(f => f.offen).map(f => tiefRund([f.id, f.x, f.z])), tiere: this.tiere.liste.map(q => tiefRund([q.art === 'hase' ? 1 : 0, q.x, q.z, q.w])), fotos: this.wesen.fotos.map(f => tiefRund([f.id, f.x, f.z])), fackeln: this.wesen.fackeln.filter(f => f.bis > this.wesen.zeit).map(f => tiefRund([f.id, f.x, f.z, f.bis - this.wesen.zeit])),
      du: ich ? { x: rund(t.x), z: rund(t.z), blick: rund(t.w + Math.PI), herzen: 0, pfeile: 0, koeder: 0, netz: 0, foto: 0, fackel: 0, nr: 0 } : { x: rund(p.x), z: rund(p.z), blick: rund(p.blick), herzen: p.herzen, pfeile: p.pfeile, koeder: p.koeder, netz: p.netz, foto: p.foto, fackel: p.fackel, nr: p.nr } });
  }
  umgefallen(p) { this.wesen?.ausSchrank(p); p.liegt = true; p.da = false; p.liegtUhr = LIEGT; p.hilfe = 0; p.hilft = -1; this.allen(['liegt', p.id]); this.alleAmBoden(); }
  alleAmBoden() { if (this.zustand !== 'jagd') return; const l = this.jaeger.filter(p => p.ws); if (l.length && l.every(p => p.liegt)) this.koUhr = 1.6; }
  aufstehen(p, herzen) { Object.assign(p, { liegt: false, da: !!p.ws && p.bereit, herzen: Math.min(herzen, p.werte.weste), schonung: 4, hilfe: 0 }); for (const q of this.jaeger) if (q.hilft === p.id) q.hilft = -1; }

  schritt(dt) {
    if (this.zustand !== 'jagd') return; const jetzt = Date.now();
    if (!this.laeuft) { this.warteUhr += dt; const l = this.dabei.filter(p => p.ws); if (!this.jaeger.some(p => p.ws)) return; if (l.every(p => p.bereit) || this.warteUhr > LADE_WARTEN) { this.laeuft = true; this.allen(['geht']); } else { if (++this.takt % 30 === 0) this.schickeBilder(); return; } }
    if (!this.jaeger.some(p => p.ws && p.bereit)) return; // niemand da: Der Wald hält an
    for (const p of this.jaeger) { p.da = !!p.ws && p.bereit && !p.liegt && jetzt - p.letztes < WEG_NACH; this.pflegen(p, dt); }
    this.dauer += dt; if (this.koUhr > 0 && (this.koUhr -= dt) <= 0) { this.koUhr = 0; if (this.jaeger.filter(p => p.ws).every(p => p.liegt)) return this.ende('ko'); }
    if (this.t.zustand !== 'betaeubt') { this.zeit -= dt; if (this.zeit <= 0) return this.ende('zeit'); } else if (!this.fang) this.fang = this.dauer;
    /* Ist der Spieler-Bigfoot gerade nicht da, denkt das Wesen so lange selbst */
    const b = this.lenker; this.wesen.lenken(b && b.ws && b.bereit && jetzt - b.letztes < WEG_NACH ? b : null);
    this.wesen.schritt(dt); this.tiere.schritt(dt); if (this.zustand !== 'jagd') return;
    this.takt++; const t = this.t; this.bilder.push({ zeit: jetzt, x: t.x, z: t.z, sink: t.sink, y: Math.max((t.zustand === 'tauchen' ? this.welt.grund : this.welt.hoehe)(t.x, t.z), G.WASSER - 0.9) }); if (this.bilder.length > 36) this.bilder.shift(); if (this.takt % SENDE_JEDEN === 0) this.schickeBilder();
  }
  /* Aufhelfen, von selbst aufwachen, Nuri erholt sich */
  pflegen(p, dt) {
    if (p.liegt) {
      let hilft = null; for (const q of this.jaeger) if (q.hilft === p.id) { if (q.da && Math.hypot(q.x - p.x, q.z - p.z) < 3.4) hilft = q; else q.hilft = -1; }
      if (hilft) { p.hilfe += dt / (HILFE * hilft.werte.helfen); if (p.hilfe >= 1) { this.aufstehen(p, 2); hilft.geholfen++; this.allen(['auf', p.id, hilft.id]); } return; }
      p.hilfe = 0; if (p.ws) p.liegtUhr -= dt; if (p.liegtUhr <= 0) { p.x = G.LAGER.start[0]; p.z = G.LAGER.start[1]; p.blick = Math.PI / 2; this.aufstehen(p, 2); this.allen(tiefRund(['lager', p.id, p.x, p.z])); }
    } else if (p.werte.heilen && p.herzen < p.werte.weste) { p.heilUhr = p.schonung > 0 ? 0 : p.heilUhr + dt; if (p.heilUhr > p.werte.heilen) { p.heilUhr = 0; p.herzen++; } }
  }
  schickeBilder() {
    const jetzt = Date.now() - this.seit, w = this.tierBild(), sl = this.jaeger.map(p => tiefRund([p.id, p.x, p.z, p.blick, p.nick, p.hoch, p.v, (p.schleicht ? 1 : 0) | (p.liegt ? 2 : 0) | (p.da || p.liegt ? 0 : 8) | (p.dunkel ? 16 : 0) | (p.schrank ? 32 : 0), p.herzen, p.hilfe, Math.ceil(p.liegtUhr)]));
    const tiere = this.takt % (SENDE_JEDEN * TIERE_JEDEN) === 0 ? this.tiere.liste.map(q => tiefRund([q.x, q.z, q.w, q.v, q.schlaf > 0 ? 9 : 0])) : 0, kopf = `["b",${jetzt},${JSON.stringify(w)},${JSON.stringify(sl)},[${rund(this.zeit)},${rund(this.dauer)}],${JSON.stringify(tiere)},`;
    /* Kommt ein Handy nicht mehr nach, fällt für es ein Bild aus, die Ereignisse bleiben liegen */
    for (const p of this.dabei) if (p.bereit && p.ws?.readyState === 1 && p.ws.bufferedAmount < 65536) { p.ws.send(kopf + (p.aus.length ? JSON.stringify(p.aus) : '0') + ']'); p.aus = []; }
  }
  ende(grund) {
    if (this.zustand !== 'jagd') return; this.schickeBilder(); const d = { stufe: this.t.o.stufe, bestie: this.lenker ? this.lenker.id : -1, fang: rund(this.fang || this.dauer), gefunden: this.wesen.gefunden, x: rund(this.t.x), z: rund(this.t.z), spieler: this.jaeger.map(p => [p.id, p.treffer, p.verletzt ? 1 : 0, p.geholfen, p.strafe]) };
    this.zustand = 'lager'; for (const p of this.spieler.values()) { this.an(p, 'ende', grund, d); p.bereit = p.da = false; } this.welt = this.wesen = this.tiere = null; this.lenker = null; this.jaeger = []; this.jaegerListe = []; this.bilder = []; this.spuren = []; this.koUhr = 0; for (const p of this.spieler.values()) if (p.spaeter) { Object.assign(p, p.spaeter); p.spaeter = null; } this.rundruf();
  }

  /* ---------- Was die Handys schicken ---------- */
  nachricht(p, n) {
    const art = n[0];
    /* Neue Figur oder Ausrüstung: mitten in der Jagd gilt sie erst ab der nächsten */
    if (art === 'ich') { const b = this.pruefeBrief(n[1]); if (this.zustand === 'lager') { Object.assign(p, b); this.rundruf(); } else p.spaeter = b; return; }
    if (art === 'raus') { const ws = p.ws; this.raus(p); if (ws) ws.spieler = null; return; }
    if (art === 'melden') {
      if (++p.meldungen > 8) return;
      if (n[1] === 'lobby') { if (p.id !== this.leiter) this.nameWeg(); return; }
      const q = this.spieler.get(n[1]); if (q && q !== p && q.eigen && !q.gemeldet) { q.gemeldet = true; this.rundruf(); this.an(q, 'fehler', 'gemeldet'); } return;
    }
    /* Der Leiter kann jemanden hinausbitten. Zehn Minuten lang kommt von dort niemand neu herein. */
    if (art === 'weg' && p.id === this.leiter) { const q = this.spieler.get(n[1]); if (!q || q === p) return; if (q.ip) this.verbannt.set(q.ip, Date.now() + 600000); const ws = q.ws; this.an(q, 'fehler', 'raus'); this.raus(q); if (ws) ws.spieler = ws.lobby = null; return; }
    if (p.id === this.leiter && this.zustand === 'lager') {
      if (art === 'revier' && eintrag(G.REVIERE, n[1])) { if (this.revier !== n[1]) this.stufe = 1; this.revier = n[1]; return this.rundruf(); }
      if (art === 'stufe' && Number.isInteger(n[1]) && n[1] >= 1 && n[1] <= G.STUFE_MAX) { this.stufe = n[1]; return this.rundruf(); }
      if (art === 'bestie' && (n[1] === -1 || this.spieler.has(n[1]))) { this.bestie = n[1]; return this.rundruf(); }
      if (art === 'offen') { this.offen = n[1] === true; return this.rundruf(); } if (art === 'los') return this.start();
      if (art === 'name') { if (this.nameZu) return this.an(p, 'fehler', 'lgemeldet'); this.name = G.eigenName(n[1], G.LOBBY_LANG); this.fremdGemeldet.clear(); return this.rundruf(); }
    }
    if (this.zustand !== 'jagd') return; if (art === 'los') { if (!p.bereit) this.schickeWelt(p); return; }
    if (art === 'bereit') { p.bereit = true; p.aus = []; p.letztes = Date.now(); if (!this.laeuft && this.dabei.some(q => q.ws && !q.bereit)) p.aus.push(['warte']); return; }
    if (!p.bereit) return;
    /* Der Spieler als Bigfoot: laufen (p) und zuschlagen, brüllen, wittern (q) */
    if (p === this.lenker) { if (art === 'p') this.lenkerBewegt(p, n); else if (art === 'q' && this.laeuft && this.wesen.lenker === p && Number.isInteger(n[1])) this.wesen.tat(n[1]); return; }
    if (art === 'p') return this.bewegt(p, n); if (art === 'z') return this.zuruf(p, n[1]);
    if (!p.da || !this.laeuft) return; if (Object.hasOwn(this.befehle, art)) this.befehle[art].call(this, p, n);
  }
  bewegt(p, [, x, z, blick, nick, hoch, v, laerm, marken, halb]) {
    /* Wer im Schrank steckt, bleibt dort stehen und ist still. Nur umschauen geht. */
    if (p.schrank) { p.letztes = Date.now(); if (zahl(blick)) p.blick = blick; p.v = 0; p.laerm = 0; return; }
    if (![x, z, blick, nick, hoch, v, laerm, marken, halb].every(zahl)) return; const jetzt = Date.now(), dt = Math.min(2, (jetzt - p.letztes) / 1000); p.letztes = jetzt;
    p.blick = blick % 7; p.nick = G.klemm(nick, -1.4, 1.4); p.halb = G.klemm(halb, 0.05, 1.3); if (p.liegt) return;
    /* Niemand ist schneller als seine Beine (und ein Stoß vom Bigfoot) */
    p.spiel = Math.min(6, (p.spiel ?? 3) + dt * 9.5 * p.werte.tempo); const d = Math.hypot(x - p.x, z - p.z); if (d > p.spiel || this.welt.aussen(x, z) > 2) { if (jetzt - (p.gerufen || 0) > 250) { p.gerufen = jetzt; p.aus.push(['zurueck', rund(p.x), rund(p.z)]); } return; }
    p.spiel -= d; p.x = x; p.z = z; p.hoch = G.klemm(hoch, 0.9, 1.75); p.v = G.klemm(v, 0, 12); p.laerm = G.klemm(laerm, 0, 60); p.schleicht = !!(marken & 1); p.dunkel = !!(marken & 16);
  }
  lenkerBewegt(p, [, x, z, blick, , , v]) {
    if (![x, z, blick, v].every(zahl)) return; const jetzt = Date.now(), dt = Math.min(2, (jetzt - p.letztes) / 1000); p.letztes = jetzt; if (this.wesen.lenker !== p || !this.laeuft) return;
    if (!this.wesen.lenkOrt(x, z, (blick + Math.PI) % (2 * Math.PI), v, dt) && Math.hypot(x - this.t.x, z - this.t.z) > 0.6 && jetzt - (p.gerufen || 0) > 250) { p.gerufen = jetzt; p.aus.push(['zurueck', rund(this.t.x), rund(this.t.z)]); }
  }
  zuruf(p, i) { const jetzt = Date.now(); if (!eintrag(G.ZURUFE, i) || jetzt - p.letzterZuruf < 1200) return; p.letzterZuruf = jetzt; this.allen(['zuruf', p.id, i], p.id); }
  vorne(p, x, z) { return zahl(x) && zahl(z) && Math.hypot(x - p.x, z - p.z) < 4.5 && this.welt.tief(x, z) <= 0.05; }
}

Lobby.prototype.befehle = {
  /* Schuss: Richtung und Zeitpunkt merken, damit der Treffer später geprüft werden kann */
  s(p, [, nr, x, y, z]) {
    const jetzt = Date.now(); if (![nr, x, y, z].every(zahl) || p.schrank || nr <= p.nr || p.pfeile <= 0 || jetzt - p.letzterSchuss < p.werte.lader * 1000 * 0.8 - 60) return; const l = Math.hypot(x, y, z); if (l < 0.5 || l > 1.5) return;
    p.nr = nr; p.pfeile--; p.letzterSchuss = jetzt; p.laerm = 26; const t = this.t; p.schuesse.clear(); p.schuesse.set(nr, { zeit: jetzt, x: p.x, z: p.z, y: Math.max(this.welt.hoehe(p.x, p.z), G.WASSER - 0.9) + p.hoch, rx: x / l, ry: y / l, rz: z / l, frei: G.VERBORGEN.includes(t.zustand) || (t.aufmerk < 0.5 && G.RUHIG.includes(t.zustand)) });
    this.allen(['schuss', p.id, x, y, z], p.id); this.wesen.schuss(p, p.werte.lader);
  },
  /* Treffer: Das Handy meldet, was es gesehen hat. Der Server prüft, ob der Pfeil dort wirklich vorbeikam. */
  t(p, [, nr]) {
    const s = p.schuesse.get(nr); if (!s) return; p.schuesse.delete(nr); const jetzt = Date.now(), o = this.t.o; if (jetzt - s.zeit > 2200) return;
    for (const b of this.bilder) {
      const dx = b.x - s.x, dz = b.z - s.z, fl = Math.hypot(s.rx, s.rz) || 1, l = (dx * s.rx + dz * s.rz) / (fl * fl); if (l < 0 || l > 112) continue; const quer = Math.abs(dx * s.rz - dz * s.rx) / fl; if (quer > 1.3 * o.groesse + 0.6) continue;
      const fuss = b.y - b.sink, h = s.y + s.ry * l - fuss; if (h < -0.8 || h > 2.6 * o.groesse + 1) continue;
      if ((b.sink > 0.8 ? [G.AUGE_H + 0.06] : [1.45, 2.1, 0.75]).some(k => this.welt.freieSicht({ x: s.x, y: s.y, z: s.z }, { x: b.x, y: fuss + k * o.groesse, z: b.z }))) { this.wesen.getroffen(p, p.werte.pfeil, s.frei); return; }
    }
  },
  e(p, [, x, z]) { if (zahl(x) && zahl(z) && Date.now() - p.letzterSchuss < 2500 && Math.hypot(x - p.x, z - p.z) < 130) { p.letzterSchuss -= 2500; this.wesen.einschlag(p, x, z); p.letzterSchuss += 2500; } },
  w(p, [, i]) { const q = eintrag(this.tiere.liste, i); if (!q || q.schlaf > 0 || Date.now() - p.letzterSchuss > 2500) return; q.schlaf = 25; p.strafe += 50; },
  k(p, [, x, z]) { if (p.koeder > 0 && this.vorne(p, x, z)) { p.koeder--; this.wesen.koederLegen(x, z); } },
  n(p, [, x, z]) { if (p.netz > 0 && this.vorne(p, x, z)) { p.netz--; this.wesen.netzLegen(x, z); } },
  /* o = Fotofalle aufstellen, l = Leuchtfackel zünden */
  /* i = im Haus: Licht, Fenster vernageln, Schrank */
  i(p, [, id, art, nr]) { if ([id, art].every(Number.isInteger) && (nr === undefined || Number.isInteger(nr))) this.wesen.haus(p, id, art, nr); },
  o(p, [, x, z]) { if (p.foto > 0 && this.vorne(p, x, z)) { p.foto--; this.wesen.fotoLegen(x, z); } },
  l(p, [, x, z]) { if (p.fackel > 0 && this.vorne(p, x, z)) { p.fackel--; this.wesen.fackelAn(x, z); } },
  r(p) { const jetzt = Date.now(); if (jetzt - p.letzterRuf < 20000) return; p.letzterRuf = jetzt; this.wesen.rufen(p); },
  f(p, [, id]) { const f = this.wesen.funde.find(q => q.id === id); if (f && Math.hypot(f.x - p.x, f.z - p.z) < 4) this.wesen.finden(p, id); },
  a(p) { if (this.welt.kisten.some(k => Math.hypot(p.x - k[0], p.z - k[1]) < 4.5)) p.pfeile = Math.max(p.pfeile, this.t.o.pfeile || G.PFEILE); },
  d(p, [, id, was]) { if (eintrag(this.welt.haeuser, id) && (was === 0 || was === 1)) this.wesen.tuer(p, id, was); },
  h(p, [, id]) { const q = this.spieler.get(id); if (q?.liegt && q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 3.4) p.hilft = id; },
  x(p) { const t = this.t; if (t.zustand === 'betaeubt' && !t.ufer && Math.hypot(t.x - p.x, t.z - p.z) < 3.1 * t.o.groesse + 1.5) this.ende('sieg'); },
};

module.exports = { Lobby, SCHRITT, RAUS_NACH, eintrag };
