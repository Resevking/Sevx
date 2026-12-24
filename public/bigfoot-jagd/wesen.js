'use strict';
/* Bigfoot-Jagd – Verhalten der Wesen und der Tiere im Wald. Kennt weder Bild noch Ton: Es läuft im Einzelspiel im Browser
   und beim Zusammenspielen auf dem Server. Alles, was man sehen oder hören soll, geht als Ereignis hinaus:
   aus(was, an, ...werte), an = Nummer eines Jägers oder null für alle.

   Ein Jäger ist { id, x, z, hoch, blick, halb, v, laerm, schleicht, herzen, schonung, da }.
   blick = Blickrichtung, halb = halber Bildwinkel, da = steht auf den Beinen und ist verbunden. */

const AUGE_H = 2.3, VERBORGEN = ['verstecken', 'tauchen', 'lauern'], RUHIG = ['wandern', 'rast', 'koeder', 'lauschen'];

/* Reihenfolge nicht ändern: Der Server schickt nur die Nummer */
const ZUSTAENDE = ['wandern', 'rast', 'lauschen', 'koeder', 'flucht', 'drohen', 'angriff', 'packen', 'werfen', 'taumeln', 'falle', 'betaeubt', 'pirschen', 'verstecken', 'starren', 'tauchen', 'lauern', 'jagen', 'kreisen', 'sprung', 'verfehlt', 'belagern', 'suchen'];

function neuesWesen(t, welt, jaeger, aus) {
  const o = t.o, zufall = Math.random, streu = a => (zufall() - 0.5) * a;
  const p1 = { x: 0, y: 0, z: 0 }, p2 = { x: 0, y: 0, z: 0 }, p3 = { x: 0, y: 0, z: 0 };
  /* Wie schlau er ist (1 bis 5): Ab Stufe 2 weicht er aus, wenn man lange auf ihn zielt, und nutzt aus, wenn man nachlädt.
     Die Schlauesten lassen sich im Angriff von einem einzelnen Treffer nicht aufhalten und erholen sich, wenn man sie in Ruhe lässt. */
  const LV = o.schlau || 1, reaktion = [9, 0.95, 0.72, 0.55, 0.42][LV - 1], ausPause = [9, 4.2, 3.1, 2.3, 1.7][LV - 1], sturm = LV >= 4 ? 2 : 1, zick = [0, 0.7, 1.5, 2.3, 3][LV - 1], erholt = [0, 0, 38, 30, 22][LV - 1], ahnung = [0, 0.45, 0.6, 0.78, 0.92][LV - 1], panzer = [1, 1, 1, 0.6, 0.4][LV - 1], haerte = [1.6, 2.4, 3.4, 4.6, 6.5][LV - 1];
  const j = { zeit: 0, wetterUhr: 0, hoert: 1, trueb: 1, koeder: [], fallen: [], fotos: [], fackeln: [], sackgassen: [], steine: [], funde: [], nr: 1, eigen: 0, falschUhr: 0, treffer: 0, gefunden: 0, ruf: null, faktor: 1 };

  /* ---------- Orte und Blicke ---------- */
  const boden = (x, z) => Math.max(welt.hoehe(x, z), WASSER - 0.9);
  /* Taucht er, schwimmt er unter den Stegen durch */
  const unterIhm = () => (t.zustand === 'tauchen' ? Math.max(welt.grund(t.x, t.z), WASSER - 0.9) : boden(t.x, t.z));
  const fuss = () => unterIhm() - t.sink;
  const koerper = h => { p2.x = t.x; p2.y = fuss() + h * o.groesse; p2.z = t.z; return p2; };
  const augeVon = p => { p1.x = p.x; p1.y = boden(p.x, p.z) + p.hoch; p1.z = p.z; return p1; };
  const dabei = () => jaeger.filter(p => p.da);
  const weit = p => Math.hypot(p.x - t.x, p.z - t.z);
  const naechster = () => { let b = null, w = 1e9; for (const p of jaeger) if (p.da && weit(p) < w) { w = weit(p); b = p; } return b; };
  const zu = p => Math.atan2(p.x - t.x, p.z - t.z);
  const winkelZu = (p, x, z) => Math.abs(winkelDiff(Math.atan2(-(x - p.x), -(z - p.z)), p.blick));
  const siehtJaeger = p => welt.freieSicht(koerper(2.1), augeVon(p));
  /* Hat dieser Jäger die Stelle (x, z) in Höhe h gerade im Bild, ohne dass etwas davor steht? */
  const sieht = (p, x, z, h, rand = 0) => {
    if (Math.hypot(x - p.x, z - p.z) >= 60 || winkelZu(p, x, z) >= p.halb + rand) return false;
    p3.x = x; p3.y = Math.max(welt.hoehe(x, z), WASSER) + h; p3.z = z; return welt.freieSicht(augeVon(p), p3);
  };
  const seher = (x, z, h, rand) => jaeger.filter(p => p.da && sieht(p, x, z, h, rand));
  const sichtbar = (x, z, h, rand) => jaeger.some(p => p.da && sieht(p, x, z, h, rand));
  const hinten = (p, w, seite = 0) => ({ x: p.x + Math.sin(p.blick) * w + Math.cos(p.blick) * seite, z: p.z + Math.cos(p.blick) * w - Math.sin(p.blick) * seite });

  /* ---------- Ereignisse ---------- */
  const ton = (name, x, z, v = 1) => aus('ton', null, name, x, z, v);
  const marke = (x, z, dauer) => aus('marke', null, x, z, dauer);
  const hinweis = (p, text) => aus('hinweis', p.id, text);

  function wechsel(z, dauer = 0) { t.zustand = z; t.zt = dauer; t.fest = 0; t.sinkSoll = 0; t.durch = null; t.amFenster = false; if (z !== 'koeder') t.frisst = false; }
  function genug() { t.ziel = null; t.aufmerk = 0.2; wechsel('wandern'); }

  /* Wen nimmt er sich vor? Nähe und Lärm zählen, dazu kommt etwas Zufall. treue = wie sehr er beim Alten bleibt */
  function waehlen(treue = 0) {
    let b = null, bw = -1e9;
    for (const p of jaeger) if (p.da && !p.schrank) { const q = -weit(p) / 20 + p.laerm / 24 + zufall() * 1.3 + (p === t.opfer ? treue : 0); if (q > bw) { bw = q; b = p; } }
    t.opfer = b || t.opfer || jaeger.find(p => p.da); t.opferUhr = 7 + zufall() * 6; return b;
  }

  /* ---------- Bewegung ---------- */
  function neuesZiel() {
    /* Er zieht in seinem Gebiet umher, bleibt aber in erreichbarer Entfernung */
    const p = t.opfer; if (weit(p) > 190) { t.ziel = welt.freierPunkt(zufall, p.x, p.z, 55, 95); return; }
    /* Oft zieht er zu einem der Orte auf der Karte. So legt er lange Fährten, und man muss ihm wirklich nachgehen. */
    if (zufall() < 0.5) { const l = welt.orte.filter(q => q.name), q = l[Math.floor(zufall() * l.length)], z = welt.freierPunkt(zufall, q.x, q.z, q.r + 3, q.r + 16); if (Math.hypot(z.x - p.x, z.z - p.z) > 45) { t.ziel = z; return; } }
    let q; for (let i = 0; i < 8; i++) { q = welt.freierPunkt(zufall, t.x, t.z, 18, 42); const e = Math.hypot(q.x - p.x, q.z - p.z); if (e > 32 && e < 95) break; }
    t.ziel = q;
  }
  function laufen(zx, zz, tempo, wende, dt) {
    /* Steht er in einem Haus und will hinaus, geht er durch die Tür. Ist sie zu, schlägt er sie ein. */
    const hi = welt.imHaus(t.x, t.z); if (hi && !hi.innen(zx, zz)) { const tr = hi.tuer; if (tr.zu) tuerEin(hi); if (t.raus || Math.hypot(tr.ix - t.x, tr.iz - t.z) < 0.7) { t.raus = true; zx = tr.ax; zz = tr.az; } else { zx = tr.ix; zz = tr.iz; } } else t.raus = false;
    /* Liegt der Fels dazwischen, geht er außen herum */
    t.umUhr = (t.umUhr || 0) - dt; if (t.umUhr < 0 || !t.um) { t.umUhr = 0.35; const u = welt.umweg(t.x, t.z, zx, zz); t.um = u[0] === zx && u[1] === zz ? 0 : u; } if (t.um) [zx, zz] = t.um;
    let soll = Math.atan2(zx - t.x, zz - t.z);
    /* Bäume voraus umgehen */
    for (const a of [0, 0.5, -0.5, 1, -1]) {
      const b = soll + a, x = t.x + Math.sin(b) * 1.9, z = t.z + Math.cos(b) * 1.9; p3.x = x; p3.z = z; welt.stossen(p3, 0.55);
      if (Math.hypot(p3.x - x, p3.z - z) < 0.25) { soll = b; break; }
    }
    t.w += klemm(winkelDiff(soll, t.w), -wende * dt, wende * dt);
    const nass = welt.tief(t.x, t.z) > 0.2 ? 0.7 : 1, ist = tempo * nass * klemm(1.15 - Math.abs(winkelDiff(soll, t.w)) * 0.5, 0.25, 1);
    t.v = misch(t.v, ist, klemm(dt * 4, 0, 1));
    const ax = t.x, az = t.z; p3.x = t.x + Math.sin(t.w) * t.v * dt; p3.z = t.z + Math.cos(t.w) * t.v * dt;
    welt.stossen(p3, 0.5); t.x = p3.x; t.z = p3.z;
    t.fest = Math.hypot(t.x - ax, t.z - az) < t.v * dt * 0.35 ? t.fest + dt : Math.max(0, t.fest - dt);
    schreiten(dt);
  }
  function schreiten(dt) {
    const vorher = Math.floor(t.phase / Math.PI);
    t.phase += (t.v * dt * Math.PI) / (misch(0.95, 1.9, glatt(3, 7, t.v)) * o.groesse);
    if (Math.floor(t.phase / Math.PI) !== vorher) { t.seite = -t.seite; aus('tritt', null, t.x, t.z, t.w, t.seite, t.v); if (t.v > 4 && zufall() < 0.12) ton('ast', t.x, t.z, 0.5); }
  }
  const drehen = (soll, dt, tempo) => { t.w += klemm(winkelDiff(soll, t.w), -dt * tempo, dt * tempo); };
  const zuwenden = (dt, tempo) => drehen(zu(t.opfer), dt, tempo);
  const stehen = (dt, k = 8) => { t.v = misch(t.v, 0, klemm(dt * k, 0, 1)); };
  /* Bewegt sich, ohne das Gesicht vom Jäger abzuwenden */
  function gleiten(x, z, tempo, dt) {
    const dx = x - t.x, dz = z - t.z, l = Math.hypot(dx, dz), s = Math.min(l, tempo * dt);
    if (l > 0.02) { p3.x = t.x + (dx / l) * s; p3.z = t.z + (dz / l) * s; welt.stossen(p3, 0.45); t.x = p3.x; t.z = p3.z; }
    t.v = misch(t.v, l > 0.15 ? Math.min(tempo, 1.6) : 0, klemm(dt * 8, 0, 1)); if (t.sink < 0.4) schreiten(dt); return l;
  }

  /* ---------- Was alle können: fliehen, drohen, packen ---------- */
  function fliehen(dauer = 9, echt = false) {
    if (t.zustand === 'betaeubt') return;
    if (o.eigen === 'jaeger' && !echt) return kreisenAn(2.2 + dauer * 0.35 + zufall() * 1.5, dauer > 7 ? 24 : 17);
    if (!echt && o.eigen === 'taucher' && t.zustand !== 'flucht' && zufall() < 0.5 && tauchenAn()) return;
    wechsel('flucht', dauer + zufall() * 2);
    const alle = dabei(), a = zu(t.opfer) + Math.PI; let bester = null, wertB = -1e9;
    for (let i = 0; i < 20; i++) {
      const b = a + streu(i < 12 ? 2.4 : 5), l = (i < 12 ? 62 : 38) + zufall() * 26, x = t.x + Math.sin(b) * l, z = t.z + Math.cos(b) * l;
      const q = Math.min(...alle.map(p => Math.hypot(x - p.x, z - p.z))) - Math.max(0, welt.aussen(x, z) + 10) * 6 - welt.tief(x, z) * 30 - (Math.hypot(x - 80, z) < 26 ? 40 : 0);
      if (q > wertB) { wertB = q; bester = { x, z }; }
    }
    t.ziel = bester; t.aufmerk = 0.6; t.schub = 2.6;
  }
  /* Ein Ort möglichst weit weg von allen Jägern: Dorthin verzieht er sich, wenn es ihm zu heiß wird */
  function weitWeg() {
    let best = null, bw = -1; for (const q of welt.orte) if (q.name) { const e = Math.min(...dabei().map(k => Math.hypot(q.x - k.x, q.z - k.z))) * (0.7 + zufall() * 0.6); if (e > bw) { bw = e; best = q; } }
    return best ? welt.freierPunkt(zufall, best.x, best.z, best.r + 3, best.r + 16) : null;
  }
  function drohen() {
    if (belagernOderLassen(t.opfer)) return;
    /* Der Alpha bleibt zum Brüllen nicht stehen: Er brüllt im Rennen */
    if (LV >= 5) { ton('bruellen', t.x, t.z, 1.1); aus('beben', null, 0.35, t.x, t.z); marke(t.x, t.z, 3); t.wut = 0; return angreifen(); }
    wechsel('drohen', LV >= 4 ? 0.85 : 1.15); t.gestoppt = 0; t.wut = 0; ton('bruellen', t.x, t.z, 1.1); aus('beben', null, 0.35, t.x, t.z); marke(t.x, t.z, 3); }
  function reagieren() {
    const p = t.opfer, d = weit(p), r = zufall();
    t.aufmerk = 1; if (o.eigen === 'jaeger' && d >= 42) return jagenAn();
    if (o.wirft && d > 11 && d < 34 && r < 0.42 && siehtJaeger(p)) return wechsel('werfen', 1.0);
    if (d < 42 && zufall() < o.mut + t.wut * 0.2) return drohen();
    ton('ast', t.x, t.z, 0.9); if (d < 9 || zufall() < 0.4 || !EIGEN[o.eigen]()) fliehen();
  }
  /* Er hat einen: Für den ist einen Moment lang nur noch sein Gesicht da. Die anderen können ihn wegschießen. */
  function packen(p = t.opfer) {
    t.opfer = p; if (p.schonung > 0) return fliehen(8);
    wechsel('packen', 1.15); t.gestoppt = 0; const a = Math.atan2(t.x - p.x, t.z - p.z), r = 1.3 * o.groesse;
    t.x = p.x + Math.sin(a) * r; t.z = p.z + Math.cos(a) * r; t.w = a + Math.PI; t.v = 0; aus('packen', null, p.id, a);
  }
  function autsch(p, x, z, text) {
    if (p.schonung > 0 || !p.da) return;
    p.herzen--; p.schonung = 2.2; p.verletzt = true; aus('autsch', p.id, x, z, text, p.herzen); if (p.herzen <= 0) aus('ko', p.id);
  }

  /* ---------- Sinne ---------- */
  function wahrnehmen(dt) {
    t.sichtUhr -= dt; const neu = t.sichtUhr < 0; if (neu) t.sichtUhr = 0.2; let reiz = 0, wer = null;
    for (const p of jaeger) if (p.da && !p.schrank) {
      const d = weit(p), hh = welt.imHaus(p.x, p.z);
      if (neu) {
        const w = Math.abs(winkelDiff(zu(p), t.w)), e = 30 * o.sinne * j.trueb * (p.schleicht ? 0.5 : 1) * (p.v < 0.3 ? 0.75 : 1);
        p.gesehen = d < 4 ? 3 : d < e && w < 1.15 && siehtJaeger(p) ? 0.25 + 1.4 * (1 - d / e) : 0;
      }
      /* Licht im Haus lockt ihn an. In einem dunklen Haus mit geschlossener Tür hört er einen nur halb so weit. */
      const r = (p.gesehen || 0) + (p.laerm > 1 ? klemm(1 - d / (p.laerm * o.sinne * j.hoert * (hh && !hh.licht && hh.tuer.zu ? 0.5 : 1)), 0, 1) * 1.7 : 0) + (hh && hh.licht && d < 45 ? 0.05 + 0.14 * (1 - d / 45) : 0); if (r > reiz) { reiz = r; wer = p; }
    }
    if (t.frisst) reiz *= 0.4; if (wer && reiz > 0.1) t.opfer = wer;
    t.aufmerk = klemm(t.aufmerk + (reiz > 0.02 ? reiz * 0.75 : -0.09) * dt, 0, 1.2);
  }

  /* ---------- Ein Zeitschritt ---------- */
  function schritt(dt) {
    j.zeit += dt; for (const p of jaeger) p.schonung = (p.schonung || 0) - dt;
    /* Bei Regen und Sturm hört er schlechter, im Schneetreiben sieht er weniger weit */
    j.wetterUhr -= dt; if (j.wetterUhr < 0) {
      j.wetterUhr = 1; const W = wetterBei(welt.seed, j.zeit, o.id); j.hoert = 1 - W.taub; j.trueb = 0.4 + 0.6 * W.sicht;
      if (scheu && WETTER[W.art].blitz && blitzZeiten(welt.seed, W.phase).some(b => b > j.zeit - 1 && b <= j.zeit) && ['angriff', 'sprung', 'kreisen', 'jagen', 'pirschen', 'drohen', 'belagern'].includes(t.zustand)) blenden(1.8, 'Der Blitz blendet ihn! Jetzt schießen!');
    }
    if (j.lenker) return gelenkt(dt);
    steineFliegen(dt); if (!jaeger.some(p => p.da)) return;
    if (!t.opfer?.da) { waehlen(); if (['angriff', 'packen', 'drohen', 'werfen'].includes(t.zustand)) fliehen(7); }
    rufAntwort(dt); sackgassen();
    /* Lässt man ihn zu lange in Ruhe, wird er wieder wach */
    if (erholt && t.leben < t.max && t.zustand !== 'betaeubt' && t.zustand !== 'falle') {
      t.ruheUhr = jaeger.some(q => q.da && weit(q) < 60) || j.zeit - (t.trefferZeit || 0) < 22 ? 0 : (t.ruheUhr || 0) + dt;
      if (t.ruheUhr > erholt) { t.ruheUhr = 0; t.leben = Math.min(t.max, t.leben + 1); aus('erholt', null, t.leben, t.max); }
    }
    werkzeuge(); tierSchritt(dt);
  }
  function tierSchritt(dt) {
    const p0 = naechster(), dn = weit(p0), muede = 1 - 0.15 * (1 - t.leben / t.max), renn = 7.9 * o.tempo * muede;
    t.zt -= dt; t.sink += klemm(t.sinkSoll - t.sink, -5 * dt, 2.4 * dt);
    /* Zielt jemand mit geladenem Gewehr zu lange auf ihn, springt er zur Seite */
    t.ausUhr = (t.ausUhr || 0) - dt;
    if (t.ausZt > 0) { t.ausZt -= dt; const hin = t.ausZt > t.ausHalb ? 1 : -1; p3.x = t.x + t.ausX * hin * dt; p3.z = t.z + t.ausZ * hin * dt; welt.stossen(p3, 0.5); if (welt.tief(p3.x, p3.z) < 0.3) { t.x = p3.x; t.z = p3.z; } }
    else if (LV > 1 && t.ausUhr < 0 && ['angriff', 'kreisen', 'jagen', 'drohen', 'werfen', 'belagern'].includes(t.zustand)) {
      let wer = null, jetzt = false; for (const q of LV >= 4 ? jaeger : [t.opfer]) if (q && q.da) { const e = weit(q); if (e > 4 && e < 48 && winkelZu(q, t.x, t.z) < 0.03 + (0.42 * o.groesse) / e && siehtJaeger(q)) {
        /* Er kennt den Takt: Kurz bevor das Gewehr wieder bereit ist, entscheidet er, ob er springt. Wer seinen Sprung abwartet, trifft. */
        const rest = (q.ladeBis || 0) - j.zeit; if (rest > 0) { if (rest < 0.16 && q.gewuerfelt !== q.ladeBis) { q.gewuerfelt = q.ladeBis; if (zufall() < ahnung) { wer = q; jetzt = true; break; } } } else { wer = q; break; }
      } }
      t.gezielt = wer && !jetzt ? (t.gezielt || 0) + dt : Math.max(0, (t.gezielt || 0) - dt * 2);
      if (wer && (jetzt || t.gezielt > reaktion)) {
        const a = zu(wer) + Math.PI, seite = [1, -1].sort(() => zufall() - 0.5).find(s => { p3.x = t.x + Math.cos(a) * s * 2.6; p3.z = t.z - Math.sin(a) * s * 2.6; const x = p3.x, z = p3.z; welt.stossen(p3, 0.5); return Math.hypot(p3.x - x, p3.z - z) < 0.5 && welt.tief(x, z) < 0.3; });
        t.gezielt = 0; t.ausUhr = ausPause * (0.8 + zufall() * 0.4);
        /* Ahnt er den Schuss, schlägt er einen Haken hin und zurück. Sonst reicht ein Satz zur Seite. */
        if (seite) { t.ausX = Math.cos(a) * seite * 10.5; t.ausZ = -Math.sin(a) * seite * 10.5; t.ausZt = jetzt ? 0.8 : 0.26; t.ausHalb = jetzt ? 0.42 : 0; aus('husch', wer.id, t.x, t.z, 0.7); hinweis(wer, 'Er weicht aus! Warte seinen Sprung ab und schieß dann.'); }
      }
    }
    /* Unterwegs überlegt er sich immer wieder, wer sein nächstes Ziel ist */
    t.opferUhr -= dt; if (t.opferUhr < 0 && ['wandern', 'rast', 'jagen', 'kreisen'].includes(t.zustand)) waehlen(0.5);
    /* Er ahmt Stimmen nach: Aus dem Wald ruft es „Hilfe!“ mit dem Namen eines Mitspielers. Wer hinläuft, findet ihn. */
    if (LV >= 2) {
      t.nachUhr = (t.nachUhr ?? 45 + zufall() * 45) - dt;
      if (t.nachUhr < 0 && ['wandern', 'rast', 'pirschen', 'verstecken', 'lauern'].includes(t.zustand) && dn > 26 && dn < 110 && t.aufmerk < 1) {
        t.nachUhr = 70 + zufall() * 70; const andere = dabei().filter(q => q !== p0), wen = andere.length ? andere[Math.floor(zufall() * andere.length)].id : -1;
        aus('nachruf', null, wen, zufall() < 0.65 ? 2 : 1, t.x, t.z); if (t.zustand === 'wandern') { t.ziel = null; wechsel('rast', 12 + zufall() * 6); }
      }
    }
    if (['angriff', 'jagen'].includes(t.zustand) && p0 !== t.opfer && dn + 4 < weit(t.opfer)) t.opfer = p0;
    if (['wandern', 'lauschen', 'koeder'].includes(t.zustand)) {
      wahrnehmen(dt); const d = weit(t.opfer);
      if (t.aufmerk >= 1) return reagieren();
      if (t.aufmerk > 0.5 && t.zustand === 'wandern') { wechsel('lauschen', 2.4); if (d < 45) ton('ast', t.x, t.z, 0.5); }
      /* Ab und zu dreht er den Spieß um: meistens auf seine eigene Art, sonst schleicht er einem Jäger nach */
      t.pirschUhr -= dt;
      if (t.pirschUhr < 0 && (d < 90 || o.eigen === 'jaeger') && t.zustand === 'wandern' && !j.koeder.some(q => q.rest > 0)) {
        t.pirschUhr = 36 + zufall() * 26; waehlen(); if ((o.eigen === 'jaeger' || !j.eigen || zufall() < 0.7) && EIGEN[o.eigen]()) { j.eigen++; return; }
        t.starr = 0; t.atem = 1; t.gewarnt = false; wechsel('pirschen', 34); return;
      }
      const k = j.koeder.find(q => q.rest > 0 && Math.hypot(q.x - t.x, q.z - t.z) < 75);
      if (k && t.zustand === 'wandern') { wechsel('koeder', 60); t.ziel = k; }
      t.naechsterRuf -= dt;
      if (t.naechsterRuf < 0) { t.naechsterRuf = 24 + zufall() * 18; ton(zufall() < 0.5 ? 'klopfen' : 'heulen', t.x, t.z, 0.8); marke(t.x + streu(14), t.z + streu(14), 6); }
    }
    /* Die Schlauen bemerken ein Netz, wenn sie in Ruhe daran vorbeikommen, und zerreißen es. Im Angriff und auf der Flucht sehen sie es nicht. */
    const gemach = ['wandern', 'rast', 'lauschen', 'koeder', 'pirschen', 'kreisen', 'jagen'].includes(t.zustand);
    if (LV >= 3 && gemach) for (const f of j.fallen) if (f.offen) {
      const e = Math.hypot(f.x - t.x, f.z - t.z); if (e > 7) continue; f.bemerkt ??= zufall() < [0, 0, 0.4, 0.6, 0.8][LV - 1]; if (!f.bemerkt) continue;
      if (e < 2.3) { f.offen = false; aus('fallKaputt', null, f.id); ton('holzbruch', f.x, f.z, 0.9); aus('melden', null, 'Er hat dein Netz zerrissen!'); if (t.zustand === 'wandern') { t.ziel = null; wechsel('rast', 1.2); } }
      else if (t.zustand === 'wandern') t.ziel = f;
    }
    for (const f of j.fallen) if (f.offen && t.zustand !== 'betaeubt' && t.zustand !== 'packen' && Math.hypot(f.x - t.x, f.z - t.z) < 1.5) {
      f.offen = false; aus('fallZu', null, f.id); wechsel('falle', Math.max(1.3, 9 - o.leben * 0.35)); t.v = 0;
      ton('netz', f.x, f.z, 1); ton('bruellen', t.x, t.z, 0.9); marke(t.x, t.z, 9); aus('melden', null, 'Er hängt im Netz! Schnell hin!'); return;
    }
    if (zumVersteck(dt)) return;
    /* Kommt der Schattenläufer nah heran, geht die Lampe aus */
    if (scheu && dn < 15 && j.zeit > (t.lampeUhr || 0) && !['betaeubt', 'falle', 'taumeln', 'flucht', 'wandern', 'rast'].includes(t.zustand)) { t.lampeUhr = j.zeit + 9; aus('lampeAus', p0.id, 3.5, 1); }
    const p = t.opfer, d = weit(p);
    switch (t.zustand) {
      case 'wandern':
        if (!t.ziel || t.fest > 0.8) neuesZiel();
        laufen(t.ziel.x, t.ziel.z, (dn > 85 ? 3 : 1.45) * o.tempo, 2, dt);
        if (Math.hypot(t.ziel.x - t.x, t.ziel.z - t.z) < 2) { wechsel('rast', 2 + zufall() * 3.5); t.ziel = null; }
        break;
      case 'rast': stehen(dt, 5); wahrnehmen(dt); if (t.aufmerk >= 1) return reagieren(); if (t.zt < 0) wechsel('wandern'); break;
      case 'lauschen': stehen(dt, 6); zuwenden(dt, 0.8); if (t.zt < 0 && t.aufmerk < 0.5) wechsel('wandern'); break;
      case 'koeder': {
        const k = t.ziel, q = Math.hypot(k.x - t.x, k.z - t.z);
        if (q > 1.3) { laufen(k.x, k.z, 2.3 * o.tempo, 2.5, dt); if (t.fest > 1.5) wechsel('wandern'); }
        else if (LV >= 3 && !t.frisst && (k.klaut ??= zufall() < [0, 0, 0.5, 0.7, 0.85][LV - 1])) {
          /* Die Schlauen fressen nicht vor deiner Nase: Sie schnappen sich den Korb und verschwinden damit */
          stehen(dt, 6); drehen(Math.atan2(k.x - t.x, k.z - t.z), dt, 3); k.griff = (k.griff || 0) + dt;
          if (k.griff > 1.5) { k.rest = 0; aus('koederWeg', null, k.id); aus('melden', null, 'Er hat deinen Köder geklaut!'); t.ziel = null; fliehen(6); }
        }
        else { stehen(dt, 6); t.frisst = true; drehen(Math.atan2(k.x - t.x, k.z - t.z), dt, 2); k.rest -= dt; if (k.rest <= 0) { aus('koederLeer', null, k.id); t.ziel = null; wechsel('wandern'); } }
        break;
      }
      case 'pirschen': pirschen(dt, p, d); break;
      case 'verstecken': verstecken(dt, p, d); break;
      case 'starren': starren(dt, p, d); break;
      case 'tauchen': tauchen(dt, p, d); break;
      case 'lauern': lauern(dt, p0, dn); break;
      case 'suchen': suchen(dt); break;
      case 'jagen': jagen(dt, p, d); break;
      case 'kreisen': kreisen(dt, p, d, renn); break;
      case 'packen':
        t.v = 0;
        if (t.zt < 0) { autsch(p, t.x, t.z, o.eigen === 'jaeger' ? 'Er lässt dich los. Er ist noch nicht fertig.' : 'Weg ist er. Lauf!'); if (jaeger.some(q => q.da)) { if (!p.da) waehlen(); fliehen(8); t.kreisSeit = j.zeit + 2.5; t.hartBis = Math.max(t.hartBis || 0, j.zeit + haerte * 0.6); } }
        break;
      case 'flucht':
        t.schub = Math.max(0, (t.schub || 0) - dt);
        if (o.eigen === 'faehrte' && j.zeit > j.falschUhr && t.zt < 6 && !sichtbar(t.x, t.z, 1)) { j.falschUhr = j.zeit + 16; aus('spuren', null, falscheFaehrte(t.x, t.z, t.w + (zufall() < 0.5 ? -0.9 : 0.9), 14, 3)); }
        laufen(t.ziel.x + Math.sin(j.zeit * 1.9) * 6, t.ziel.z + Math.cos(j.zeit * 1.9) * 6, renn * (t.schub > 0 ? 1.42 : 1), 3.4, dt);
        if (t.fest > 0.5 || (Math.hypot(t.ziel.x - t.x, t.ziel.z - t.z) < 3 && t.zt > 1)) { t.opfer = p0; fliehen(Math.max(1, t.zt)); }
        else if (t.zt < 0 && dn > 42) { t.aufmerk = 0.3; t.ziel = weitWeg(); wechsel('wandern'); }
        break;
      case 'drohen': stehen(dt); zuwenden(dt, 4); if (t.zt < 0) angreifen(); break;
      case 'angriff': {
        if (belagernOderLassen(p)) break;
        /* Er rennt im Zickzack an. Auf den letzten Metern springt er: Dann kann er kaum noch lenken, und wer zur Seite rennt, lässt ihn ins Leere laufen. */
        const ziel = zuIhm(p), a = zu(p), quer = ziel === p && d > 9 ? Math.sin(j.zeit * 4.4 + t.dir) * zick : 0;
        laufen(ziel.x + Math.cos(a) * quer, ziel.z - Math.sin(a) * quer, renn, 2.6, dt);
        if (ziel === p && d < 6.3 && siehtJaeger(p)) { wechsel('sprung', 1); t.w = a; aus('sprung', p.id); }
        else if (t.zt < 0 || t.fest > 1.2) fliehen(6);
        break;
      }
      case 'sprung': {
        const a = zu(p), ab = winkelDiff(a, t.w), lenk = 0.75 - LV * 0.07; t.w += klemm(ab, -lenk * dt, lenk * dt); t.v = misch(t.v, renn * 1.22, klemm(dt * 6, 0, 1));
        p3.x = t.x + Math.sin(t.w) * t.v * dt; p3.z = t.z + Math.cos(t.w) * t.v * dt; welt.stossen(p3, 0.5); t.x = p3.x; t.z = p3.z; schreiten(dt);
        if (d < 1.75 * o.groesse && Math.abs(ab) < 1.25 && siehtJaeger(p)) packen(p);
        else if (t.zt < 0 || Math.abs(ab) > 1.45) { wechsel('verfehlt', 1.35); aus('verfehlt', p.id); ton('ast', t.x, t.z, 0.9); }
        break;
      }
      /* Ins Leere gerannt: Er schlittert und zeigt den Rücken. Ein Treffer jetzt zählt doppelt. */
      case 'verfehlt': stehen(dt, 3.2); p3.x = t.x + Math.sin(t.w) * t.v * dt; p3.z = t.z + Math.cos(t.w) * t.v * dt; welt.stossen(p3, 0.5); t.x = p3.x; t.z = p3.z; if (t.zt < 0) { if (LV >= 3 && d < 30 && zufall() < 0.3 + LV * 0.08) drohen(); else fliehen(7); } break;
      case 'belagern': belagern(dt, p, d); break;
      case 'werfen':
        stehen(dt); zuwenden(dt, 4);
        if (t.zt < 0.35 && !t.geworfen) { t.geworfen = true; steinWurf(p); }
        if (t.zt < 0) { t.geworfen = false; if (zufall() < o.mut * 0.7) drohen(); else if (zufall() < 0.4 && d > 10 && d < 34 && !verschanzt(p)) wechsel('werfen', 1.2); else fliehen(6); }
        break;
      case 'taumeln': stehen(dt, 5); t.w += Math.sin(j.zeit * 12) * dt * 1.5; if (t.zt < 0) fliehen(8); break;
      case 'falle': t.v = 0; if (t.zt < 0) { aus('melden', null, 'Er hat sich losgerissen!'); if (dn < 40 && zufall() < o.mut) { t.opfer = p0; drohen(); } else fliehen(); } break;
      case 'betaeubt':
        if (t.ufer) { laufen(t.ufer.x, t.ufer.z, 2.6, 4, dt); if (Math.hypot(t.ufer.x - t.x, t.ufer.z - t.z) < 1 || t.zt < -9) { t.x = t.ufer.x; t.z = t.ufer.z; t.ufer = null; } break; }
        stehen(dt, 3); t.schnarch = (t.schnarch || 0) - dt; if (t.schnarch < 0) { t.schnarch = 2.6; aus('schnarchen', null, t.x, t.z); } break;
    }
  }

  /* ---------- Nachschleichen: Er geht nur, wenn du gehst, und erstarrt, wenn ihn jemand ansieht ---------- */
  function pirschen(dt, p, d) {
    const gesehen = jaeger.filter(q => q.da && weit(q) < 38 && winkelZu(q, t.x, t.z) < Math.min(q.halb, 0.6) && welt.freieSicht(augeVon(q), koerper(1.9)));
    if (gesehen.length || t.starr > 0) {
      if (!t.starr) for (const q of gesehen) { aus('schreck', q.id, klemm(1.25 - weit(q) / 34, 0.25, 1)); aus('beben', q.id, 0.3); }
      t.starr += dt; stehen(dt, 12); zuwenden(dt, 5);
      if (t.starr > 1 + o.mut * 0.5) { t.starr = 0; if (zufall() < o.mut + 0.15) drohen(); else { aus('husch', p.id, t.x, t.z, 1); fliehen(6); } }
      return;
    }
    const s = winkelDiff(Math.atan2(-(t.x - p.x), -(t.z - p.z)), p.blick), vorn = Math.abs(s) < 1.3, seite = s > 0 ? -1 : 1, z = vorn && d < 45 ? hinten(p, 8, seite * 22) : hinten(p, 9);
    const tempo = d > 24 ? 4.6 : d < 9 ? 0 : p.v > 0.6 ? Math.min(p.v * 1.08, 4.4) : vorn ? 2.4 : 0;
    if (tempo) laufen(z.x, z.z, tempo, 3, dt); else { stehen(dt); zuwenden(dt, 3); }
    t.atem -= dt; if (d < 17 && t.atem < 0) { t.atem = 3; aus('atmen', p.id, t.x, t.z, 0.75 * klemm(1.5 - d / 15, 0.2, 1)); if (!t.gewarnt) { t.gewarnt = true; aus('flackern', p.id, 0.8); } }
    if (t.zt < 0) { if (d < 20 && zufall() < o.mut + 0.1) drohen(); else genug(); }
  }

  /* ---------- Jeder auf seine Art ---------- */
  /* ---------- Der Schattenläufer hasst Licht: Er macht Lampen aus, und helles Licht blendet ihn ---------- */
  const scheu = o.eigen === 'licht';
  function blenden(dauer, text) { if (!scheu || ['betaeubt', 'falle', 'packen', 'taumeln'].includes(t.zustand)) return false; wechsel('taumeln', dauer); t.geblendet = j.zeit + dauer + 0.4; t.v = 0; ton('schrei', t.x, t.z, 0.6); aus('melden', null, text); return true; }
  /* Seine Art anzugreifen: Erst geht die Lampe aus, dann kommt er aus dem Dunkeln */
  function lichtAus() { const p = t.opfer; if (weit(p) > 70) return false; aus('lampeAus', p.id, 7, 1); hinweis(p, 'Deine Lampe! Er ist ganz nah …'); t.starr = 0; t.atem = 1; t.gewarnt = false; wechsel('pirschen', 22); return true; }
  const EIGEN = { versteck: versteckenAn, nebel: starrenAn, taucher: tauchenAn, faehrte: lauernAn, jaeger: jagenAn, licht: lichtAus };
  /* Setzt ihn dorthin, wo gerade niemand hinsieht. Nur erlaubt, wenn ihn auch jetzt niemand sehen kann. */
  function umsetzen(p, w, breite, frei, richtung, faecher, hoch = 1.8) {
    if (sichtbar(t.x, t.z, hoch, 0.1)) return false;
    for (let i = 0; i < 48; i++) {
      const a = richtung + streu(i < 30 ? faecher : TAU), e = w + streu(breite), x = p.x + Math.sin(a) * e, z = p.z + Math.cos(a) * e, q = welt.stossen({ x, z }, 0.8);
      if (Math.hypot(q.x - x, q.z - z) > 1.2 || welt.aussen(q.x, q.z) > -3 || Math.hypot(q.x - 80, q.z) < 11 || welt.tief(q.x, q.z) > 0 || welt.imHaus(q.x, q.z)) continue;
      if (jaeger.some(k => k.da && k !== p && Math.hypot(k.x - q.x, k.z - q.z) < Math.min(6, w * 0.8)) || sichtbar(q.x, q.z, hoch, 0.15)) continue;
      if (frei && i < 34) { p3.x = q.x; p3.y = welt.hoehe(q.x, q.z) + 1.9; p3.z = q.z; if (!welt.freieSicht(augeVon(p), p3)) continue; }
      t.x = q.x; t.z = q.z; t.w = zu(p); t.v = 0; return true;
    }
    return false;
  }

  /* Der Lauerer: hinter einer Tanne stehen, hervorschauen, sich ertappt wieder verstecken */
  const versteckOrt = (b, p, seite) => { const a = Math.atan2(b.x - p.x, b.z - p.z), h = 1.15 * b.s + 0.2, q = seite * (1.8 * b.s + 0.5); return { x: b.x + Math.sin(a) * h + Math.cos(a) * q, z: b.z + Math.cos(a) * h - Math.sin(a) * q }; };
  const guckSeite = (b, p) => { const s = zufall() < 0.5 ? -1 : 1; for (const q of [s, -s]) { const v = versteckOrt(b, p, q); p3.x = v.x; p3.y = welt.hoehe(v.x, v.z) + 2.1; p3.z = v.z; if (welt.freieSicht(augeVon(p), p3)) return q; } return 0; };
  function versteckenAn() {
    const p = t.opfer, l = [];
    for (const b of welt.tannen) { const e = Math.hypot(b.x - p.x, b.z - p.z); if (e > 11 && e < 27 && b.s < 1.32 && b !== t.baum && welt.aussen(b.x, b.z) < -3) l.push([b, Math.hypot(b.x - t.x, b.z - t.z) * 0.6 + Math.abs(e - 17) + winkelZu(p, b.x, b.z) * 3 + zufall() * 7]); }
    const b = l.sort((q, r) => q[1] - r[1]).slice(0, 14).find(q => guckSeite(q[0], p))?.[0]; if (!b) return false;
    const neu = t.zustand !== 'verstecken', rest = t.zt; wechsel('verstecken', neu ? 42 : rest); if (neu) t.mal = 0;
    Object.assign(t, { baum: b, da: false, guckt: 0, guckUhr: 0, ertappt: 0, unterwegs: 0, aufmerk: 0.6 }); return true;
  }
  function verstecken(dt, p, d) {
    const ort = versteckOrt(t.baum, p, t.guckt), weg = Math.hypot(ort.x - t.x, ort.z - t.z);
    if (!t.da) { t.unterwegs += dt; laufen(ort.x, ort.z, d > 34 ? 6.4 : 4.8, 4, dt); if (weg < 2.4) { t.da = true; t.guckUhr = 0.8 + zufall(); } else if (t.fest > 1 || t.unterwegs > 17) return genug(); }
    else {
      gleiten(ort.x, ort.z, t.guckt ? 2.6 : 4.6, dt); zuwenden(dt, 5); if (!t.guckt || weg < 0.5 || (t.hin += dt) > 2.2) t.guckUhr -= dt;
      if (t.guckt) {
        if (weg < 0.8) { const s = seher(t.x, t.z, 2); if (s.length) { if (!t.erkannt) { t.erkannt = true; for (const q of s) { aus('schreck', q.id, klemm(0.95 - weit(q) / 40, 0.3, 0.8)); hinweis(q, 'Da! Hinter der Tanne!'); } } if (s.some(q => winkelZu(q, t.x, t.z) < 0.15)) t.ertappt += dt; } }
        if (t.ertappt > 0.75 || t.guckUhr < 0) { if (t.ertappt > 0.75) aus('husch', p.id, t.x, t.z, 0.8); t.guckt = 0; t.guckUhr = 1.3 + zufall() * 2.2; t.mal++; }
      } else if (t.guckUhr < 0 && weg < 0.8) {
        if (t.mal > 6) return genug(); if ((t.ertappt > 0.75 && zufall() < 0.6) || t.mal === 3) { t.mal++; waehlen(1); if (versteckenAn()) return; }
        t.guckt = guckSeite(t.baum, p); if (!t.guckt) { if (!versteckenAn()) genug(); return; } t.guckUhr = 1.4 + zufall() * 1.6; t.hin = 0; t.ertappt = 0; t.erkannt = false; ton('ast', t.x, t.z, 0.4);
      }
    }
    const n = naechster(), dn = weit(n);
    if (dn < 7.5) { t.opfer = n; t.baum = null; if (zufall() < 0.6) { aus('schreck', n.id, 1.1); drohen(); } else { aus('husch', n.id, t.x, t.z, 1); fliehen(6); } } else if (t.zt < 0) genug();
  }

  /* Der Nebelschrat: steht still, solange ihn auch nur einer ansieht. Schauen alle weg, steht er näher. */
  function starrenAn() { const d = weit(t.opfer); if (d > 75) return false; wechsel('starren', 48); Object.assign(t, { weit: klemm(d, 18, 25), an: 0, unbemerkt: 0, frisch: true, sprung: 0, aufmerk: 0.6 }); return true; }
  function starren(dt, p, d) {
    const s = seher(t.x, t.z, 1.9 * o.groesse).filter(q => weit(q) < 46), da = s.length > 0; stehen(dt); zuwenden(dt, da ? 1.2 : 4); t.sprung -= dt;
    if (da) {
      if (t.frisch) { t.frisch = false; for (const q of s) { aus('schreck', q.id, klemm(1.3 - weit(q) / 24, 0.35, 1.2)); aus('beben', q.id, 0.25); hinweis(q, 'Schau nicht weg!'); } }
      t.unbemerkt = 0; t.an += dt; const n = naechster(); if (weit(n) < 6) { t.opfer = n; return drohen(); }
      if (t.an > 6 && d > 11) { t.an = 0; t.opfer = s[Math.floor(zufall() * s.length)]; return wechsel('werfen', 1); }
    } else {
      t.unbemerkt += dt; const nah = t.weit < 7.6 && d < 10;
      if (nah) { if (t.atem > 0) { t.atem = 0; aus('atmen', p.id, t.x, t.z, 0.95); aus('flackern', p.id, 0.9); } if (t.unbemerkt > 3) { aus('schreck', p.id, 0.8); return drohen(); } }
      else if (t.unbemerkt > (t.frisch ? 3.4 : 0.5) && t.sprung < 0) {
        const neu = Math.max(6.6, Math.min(t.weit, d) * (t.frisch && t.weit > 17 ? 1 : 0.72));
        if (umsetzen(p, neu, neu * 0.15, true, zufall() * TAU, TAU)) { t.weit = neu * 0.999; if (t.weit > 17) t.weit = 16.9; Object.assign(t, { frisch: true, unbemerkt: 0, atem: 1, an: 0, sprung: 1.5 }); aus('spuren', null, [[t.x, t.z, t.w, 1, 0], [t.x, t.z, t.w, -1, 0]]); ton('ast', t.x, t.z, 0.35); } else t.sprung = 0.4;
      }
    }
    if (t.zt < 0) genug();
  }

  /* Der Moorschlinger: nur die Augen über Wasser, und er kommt dorthin, wo jemand am Ufer steht */
  function tauchenAn() {
    const p = t.opfer; let see = null, bester = 24; for (const s of welt.wasser) { const e = Math.hypot(p.x - s[0], p.z - s[1]) - s[2]; if (e < bester && Math.hypot(t.x - s[0], t.z - s[1]) < 70) { bester = e; see = s; } } if (!see) return false;
    wechsel('tauchen', 46); Object.assign(t, { see, nass: false, unten: 0, versatz: 0, ertappt: 0, erkannt: false, blubb: 1, aufmerk: 0.6 }); return true;
  }
  function tauchen(dt, p, d) {
    const [sx, sz, sr] = t.see, g = o.groesse, vomSee = Math.hypot(p.x - sx, p.z - sz), a = Math.atan2(p.x - sx, p.z - sz) + t.versatz, r = klemm(vomSee - 3, 0, sr * 0.72), zx = sx + Math.sin(a) * r, zz = sz + Math.cos(a) * r;
    if (!t.nass) { laufen(sx, sz, 5.4, 3.6, dt); if (welt.tief(t.x, t.z) > 0.9) { t.nass = true; ton('platsch', t.x, t.z, 1); aus('spritzt', null, t.x, t.z, 18); } else if (t.fest > 1.4 || t.zt < 22) genug(); return; }
    t.unten -= dt; t.blubb -= dt; t.sinkSoll = unterIhm() - WASSER - 0.16 + AUGE_H * g + (t.unten > 0 ? 0.7 : 0);
    const s = t.unten < -0.4 ? seher(t.x, t.z, 0.2) : [], direkt = s.some(q => winkelZu(q, t.x, t.z) < 0.14); gleiten(zx, zz, t.unten > 0 ? 4.4 : direkt ? 0 : 1.5, dt); zuwenden(dt, 4);
    if (t.blubb < 0) { t.blubb = 2 + zufall() * 2; ton('blubbern', t.x, t.z, 0.6); }
    if (s.length && !t.erkannt) { t.erkannt = true; for (const q of s) { aus('schreck', q.id, klemm(1 - weit(q) / 36, 0.3, 0.8)); hinweis(q, 'Augen im Wasser! Weg vom Ufer!'); } }
    if (direkt) { t.ertappt += dt; if (t.ertappt > 1.2) { t.ertappt = 0; t.unten = 1.6 + zufall() * 1.4; t.versatz = klemm(t.versatz + (zufall() < 0.5 ? -1 : 1) * (0.5 + zufall() * 0.6), -1.2, 1.2); ton('blubbern', t.x, t.z, 0.9); } } else t.versatz *= 1 - dt * 0.12;
    const n = naechster(), dn = weit(n);
    if (t.unten <= 0 && t.sink > 0.8 && (dn < 8.5 || (dn < 12 && welt.tief(n.x, n.z) > 0.1))) { t.opfer = n; ton('platsch', t.x, t.z, 1.4); aus('spritzt', null, t.x, t.z, 30); aus('schreck', n.id, 1.1); drohen(); t.zt = 0.7; }
    else if (vomSee - sr > 32 || t.zt < 0) { if (t.zt > 0 && waehlen() !== p && tauchenAn()) return; genug(); }
  }

  /* Der Bleiche: Spuren, die ins Nichts führen, und eingegraben im Schnee warten */
  function falscheFaehrte(x, z, w, n, alter) {
    const l = []; let s = 1; const kurve = streu(0.07);
    for (let i = 0; i < n; i++) { w += kurve + Math.sin(i * 0.4) * 0.05; const q = welt.stossen({ x: x + Math.sin(w) * 0.95, z: z + Math.cos(w) * 0.95 }, 0.6); x = q.x; z = q.z; s = -s; l.push([x, z, w, s, alter + (n - i) * 0.9]); }
    j.sackgassen.push({ x, z, da: true }); return l;
  }
  function lauernAn() {
    const p = t.opfer, tief = (AUGE_H - 0.3) * o.groesse; if (weit(p) > 90 || !umsetzen(p, 21, 12, false, Math.atan2(-Math.sin(p.blick), -Math.cos(p.blick)), 2.2, 0.9)) return false;
    wechsel('lauern', 44); t.sink = t.sinkSoll = tief; t.ertappt = 0; t.aufmerk = 0.6; return true;
  }
  function lauern(dt, p, d) {
    t.opfer = p; t.sinkSoll = (AUGE_H - 0.3) * o.groesse; stehen(dt); zuwenden(dt, 1.5); if (jaeger.some(q => q.da && weit(q) < 12 && winkelZu(q, t.x, t.z) < 0.1 && sieht(q, t.x, t.z, 0.4))) t.ertappt += dt;
    if (d < 6.8 || t.ertappt > 1.3) { ton('schnee', t.x, t.z, 1.5); aus('schreck', p.id, 1.2); aus('schneit', null, t.x, t.z); hinweis(p, 'Er war im Schnee!'); drohen(); t.zt = 0.75; }
    else if (d > 44 || t.zt < 0) { if (t.zt < 0 || !lauernAn()) genug(); }
  }
  function sackgassen() {
    for (const s of j.sackgassen) if (s.da) for (const p of jaeger) if (p.da && Math.hypot(s.x - p.x, s.z - p.z) < 3.4) { s.da = false; aus('sackgasse', p.id); if (['wandern', 'rast', 'lauschen'].includes(t.zustand)) { t.opfer = p; lauernAn(); } break; }
  }

  /* Der Alpha: kommt von allein, kreist einen ein und flieht nie */
  function jagenAn() { wechsel('jagen', 1e9); t.aufmerk = 1; t.naechsterRuf = Math.min(t.naechsterRuf, 1.5); return true; }
  function jagen(dt, p, d) {
    if (t.fest > 0.7) { t.fest = 0; t.bogen = j.zeit + 1.6; t.dir = -(t.dir || 1); } const b = j.zeit < t.bogen ? t.dir * 14 : Math.sin(j.zeit * 0.7) * 4, a = zu(p);
    laufen(p.x + Math.cos(a) * b, p.z - Math.sin(a) * b, (d > 46 ? 4.6 : 2.7) * o.tempo, 2.6, dt);
    t.naechsterRuf -= dt; if (t.naechsterRuf < 0) { t.naechsterRuf = 11 + zufall() * 6; ton(d > 45 ? 'heulen' : 'bruellen', t.x, t.z, 0.9); marke(t.x, t.z, 6); hinweis(p, 'Er hat dich gerochen. Er kommt!'); }
    const k = j.koeder.find(q => q.rest > 0 && Math.hypot(q.x - t.x, q.z - t.z) < 40); if (k && d > 16) { wechsel('koeder', 60); t.ziel = k; t.aufmerk = 0.2; return; }
    if (d < 25 && (d < 15 || siehtJaeger(p))) kreisenAn(2.4 + zufall() * 2, 17);
  }
  function kreisenAn(dauer, w) { t.kreisSeit = j.zeit; wechsel('kreisen', dauer); Object.assign(t, { dir: zufall() < 0.5 ? -1 : 1, kreis: w, aufmerk: 1 }); aus('lampeAus', t.opfer.id, 2.6); }
  function kreisen(dt, p, d, renn) {
    if (belagernOderLassen(p)) return;
    /* Er zieht den Kreis enger und sucht deinen Rücken. Schaust du weg, kommt er ohne Vorwarnung. */
    t.kreis = Math.max(11, t.kreis - dt * 1.2); const a = zu(p) + Math.PI + t.dir * 0.6; laufen(p.x + Math.sin(a) * t.kreis, p.z + Math.cos(a) * t.kreis, renn * 0.8, 5, dt); if (t.fest > 0.5) { t.fest = 0; t.dir = -t.dir; }
    t.ruecken = d < 30 && winkelZu(p, t.x, t.z) > 1.9 ? (t.ruecken || 0) + dt : 0;
    if (d > 50) jagenAn(); else if (t.ruecken > 0.5 && j.zeit - (t.kreisSeit || 0) > 2.6) { t.ruecken = 0; aus('atmen', p.id, t.x, t.z, 0.9); angreifen(); } else if (t.zt < 0) { if (d > 32) jagenAn(); else if (d > 12 && zufall() < 0.22 && siehtJaeger(p)) wechsel('werfen', 1); else { waehlen(0.4); if (weit(t.opfer) > 34) jagenAn(); else drohen(); } }
  }

  /* ---------- Steine ---------- */
  function steinWurf(p) {
    const h = welt.hoehe(t.x, t.z) + 2.6 * o.groesse, d = weit(p), f = klemm(d / 17, 0.55, 1.7), zy = augeVon(p).y - 0.4;
    const s = { id: j.nr++, x: t.x, y: h, z: t.z, vx: (p.x - t.x) / f, vy: (zy - h) / f + 4.9 * f, vz: (p.z - t.z) / f, t: 4 };
    j.steine.push(s); aus('stein', null, s.id, s.x, s.y, s.z, s.vx, s.vy, s.vz); ton('wurf', t.x, t.z, 1);
  }
  function steineFliegen(dt) {
    if (!j.steine.length) return;
    j.steine = j.steine.filter(s => {
      s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.t -= dt;
      for (const p of jaeger) if (p.da && Math.hypot(s.x - p.x, s.z - p.z) < 0.85 && Math.abs(s.y - augeVon(p).y + 0.5) < 1.1) { aus('steinWeg', null, s.id, 0); autsch(p, s.x - s.vx, s.z - s.vz, 'Ein Stein! Weich zur Seite aus.'); return false; }
      if (s.y < welt.hoehe(s.x, s.z) || (s.t < 3.75 && welt.trifftBaum(s.x, s.y, s.z))) { aus('steinWeg', null, s.id, 1); return false; }
      if (s.t < 0) { aus('steinWeg', null, s.id, 0); return false; } return true;
    });
  }

  /* ---------- Was die Jäger tun ---------- */
  /* Im Wasser schläft er nicht ein, sondern torkelt erst ans nächste Ufer */
  function ufer() {
    t.ufer = null; if (welt.tief(t.x, t.z) < 0.05) return;
    for (let r = 1.5; r < 45; r += 1.5) for (let i = 0; i < 20; i++) { const x = t.x + Math.cos(i * 0.314) * r, z = t.z + Math.sin(i * 0.314) * r; if (welt.hoehe(x, z) > WASSER + 0.25 && welt.aussen(x, z) < -2) { t.ufer = welt.stossen({ x, z }, 1); return; } }
  }
  function getroffen(p, kraft, ueberrascht) {
    if (t.zustand === 'betaeubt') return false; const vor = t.zustand, opfer = t.opfer;
    const doppelt = (ueberrascht && j.zeit > (t.wachBis || 0)) || vor === 'verfehlt' || j.zeit < (t.geblendet || 0), vorn = !doppelt && panzer < 1 && Math.abs(winkelDiff(zu(p), t.w)) < 1 && ['angriff', 'drohen', 'jagen', 'sprung', 'belagern', 'werfen', 'kreisen'].includes(vor);
    /* Nach jedem Treffer ist er ein paar Sekunden abgehärtet: Dauerfeuer bringt dann fast nichts. Im Netz gilt das nicht. */
    const hart = !doppelt && vor !== 'falle' && j.zeit < (t.hartBis || 0), schwach = hart || vorn;
    t.trefferZeit = j.zeit; t.ruheUhr = 0; t.wachBis = j.zeit + 30 + LV * 4; if (!schwach) t.hartBis = j.zeit + haerte;
    t.leben -= kraft * (doppelt ? 2 : hart ? (LV > 2 ? 0.2 : 0.5) : vorn ? panzer : 1); j.treffer++; p.treffer = (p.treffer || 0) + 1; ton('treffer', t.x, t.z, 1);
    if (t.leben <= 0) { t.leben = 0; wechsel('betaeubt'); ufer(); aus('schlaeft', null, p.id); marke(t.x, t.z, 1e9); return true; }
    aus('getroffen', null, p.id, doppelt ? 1 : schwach ? 2 : 0, j.treffer);
    /* Lenkt ihn ein Spieler, taumelt er nur kurz. Wohin er dann läuft, entscheidet der Spieler. */
    if (j.lenker) { if (vor === 'packen') { aus('befreit', null, opfer.id, p.id); opfer.schonung = Math.max(opfer.schonung, 1.5); } if (vor !== 'falle') wechsel('taumeln', vor === 'packen' || vor === 'drohen' ? 1.1 : 0.45); t.hiebBis = Math.max(t.hiebBis || 0, j.zeit + 0.9); return true; }
    /* Die Stärksten ziehen sich zurück, wenn es eng wird, und kommen von woanders wieder */
    const stufe = Math.floor((3 * t.leben) / t.max); if (LV >= 4 && vor !== 'falle' && stufe < (t.stufe ?? 2)) { t.stufe = stufe; if (vor === 'packen') aus('befreit', null, opfer.id, p.id); t.opfer = p; fliehen(13, true); t.pirschUhr = 16 + zufall() * 12; t.belPause = j.zeit + 20; aus('lampeAus', p.id, 2.2); aus('melden', null, 'Er zieht sich zurück. Aber er kommt wieder …'); return true; }
    if (vor === 'falle') return true;
    if (vor === 'packen') { aus('befreit', null, opfer.id, p.id); opfer.schonung = Math.max(opfer.schonung, 1.5); }
    /* Im Angriff halten die Zähen einen Treffer aus und rennen weiter */
    if (['angriff', 'drohen', 'packen', 'sprung', 'verfehlt'].includes(vor)) { t.gestoppt = (t.gestoppt || 0) + 1; if ((vor === 'angriff' || (vor === 'drohen' && LV >= 4)) && t.gestoppt < sturm) { t.v *= 0.4; ton('bruellen', t.x, t.z, 0.7); hinweis(p, 'Ein Treffer hält ihn nicht auf! Renn zur Seite!'); return true; } wechsel('taumeln', 1.1); return true; }
    /* Treffer durchs Fenster verleiden ihm die Belagerung */
    if (vor === 'belagern') { t.wut++; t.zt -= 6; if (t.bel === 'fenster') { t.bel = 'tuer'; t.schlagUhr = 1.5; } ton('bruellen', t.x, t.z, 0.8); return true; }
    t.wut++; if (zufall() < 0.6) t.opfer = p; ton('bruellen', t.x, t.z, 0.8);
    if (weit(t.opfer) < 45 && zufall() < o.mut + 0.12 * t.wut) drohen(); else fliehen(); return true;
  }
  /* Ein Pfeil schlägt daneben ein. Ist es nah genug, bekommt er das mit. */
  function einschlag(p, x, z) { if (j.lenker) return; if (Math.hypot(x - t.x, z - t.z) < 16 && t.opfer && [...RUHIG, 'pirschen', 'starren', 'jagen', ...VERBORGEN].includes(t.zustand)) { t.opfer = p; reagieren(); } }
  /* Jemand hat geschossen: Er merkt sich, wie lange der nachladen muss. Die Mutigen greifen genau dann an. */
  function schuss(p, lader) {
    p.ladeBis = j.zeit + lader; if (j.lenker || LV < 2 || p !== t.opfer || lader < 1.2 || !p.da || verschanzt(p)) return; const d = weit(p);
    if (d < 26 && d > 7 && ['kreisen', 'drohen'].includes(t.zustand) && zufall() < 0.2 + LV * 0.13) { angreifen(); hinweis(p, 'Er greift an, während du nachlädst!'); }
  }

  /* ---------- Häuser: hineingehen, Tür zu, verrammeln ---------- */
  const verschanzt = p => { const h = welt.imHaus(p.x, p.z); return h && h.tuer.zu ? h : null; };
  const tuerMelden = h => aus('tuer', null, h.id, h.tuer.zu ? 1 : 0, h.tuer.hp, h.tuer.kaputt ? 1 : 0, h.bretter);
  function tuerEin(h) { const tr = h.tuer; tr.zu = false; tr.kaputt = true; tr.hp = 0; tr.block.aus = true; ton('holzbruch', tr.x, tr.z, 1.3); tuerMelden(h); }
  /* was: 0 = auf oder zu, 1 = verrammeln oder flicken. Dafür liegen in jedem Haus zwei Stapel Bretter. */
  function tuer(p, id, was) {
    const h = welt.haeuser[id]; if (!h || !p.da) return; const tr = h.tuer; if (Math.hypot(tr.x - p.x, tr.z - p.z) > 3.4) return;
    const imWeg = q => Math.hypot(q.x - tr.x, q.z - tr.z) < 0.85, besetzt = () => imWeg(t) || jaeger.some(q => q.da && imWeg(q));
    /* Verrammeln geht nur von drinnen. Steht die Tür noch offen, fällt sie dabei gleich ins Schloss. */
    if (was === 1) { if (h.bretter <= 0 || !h.innen(p.x, p.z) || (!tr.kaputt && tr.zu && tr.hp >= 5) || (!tr.zu && besetzt())) return; h.bretter--; tr.kaputt = false; tr.zu = true; tr.hp = 6; ton('haemmern', tr.x, tr.z, 1); }
    else {
      if (tr.kaputt || (!tr.zu && besetzt())) return;
      tr.zu = !tr.zu; tr.hp = tr.zu ? 2 : 0; ton('tuer', tr.x, tr.z, 1);
    }
    tr.block.aus = !tr.zu; tuerMelden(h);
  }
  /* Im Haus: art 0 = Licht an oder aus, 1 = Fenster nr vernageln, 2 = Bretter wieder abnehmen, 3 = in den Schrank, 4 = wieder heraus */
  const hausMelden = h => aus('haus', null, h.id, h.licht ? 1 : 0, h.bretter, h.fenster.map(f => (f.zu ? f.hp : 0)), h.schrank.wer);
  function ausSchrank(p) { const h = p.schrank; if (!h) return; p.schrank = null; if (h.schrank.wer === p.id) { h.schrank.wer = -1; hausMelden(h); } }
  function haus(p, id, art, nr) {
    const h = welt.haeuser[id]; if (!h) return; if (art === 4) { if (p.schrank === h) { ton('tuer', h.schrank.x, h.schrank.z, 0.6); ausSchrank(p); } return; }
    if (!p.da || p.schrank || !h.innen(p.x, p.z)) return;
    if (art === 0) { h.licht = !h.licht; ton('holz', h.x, h.z, 0.3); }
    else if (art === 1 || art === 2) {
      const f = h.fenster[nr]; if (!f || Math.hypot(f.ix - p.x, f.iz - p.z) > 2.3) return;
      if (art === 1) { if (f.zu || h.bretter <= 0) return; h.bretter--; f.zu = true; f.hp = 3; f.block.hoch = h.hoch; ton('haemmern', f.x, f.z, 1); if (t.amFenster && t.fen === f) { t.amFenster = false; t.guckUhr = 2; } }
      else { if (!f.zu) return; f.zu = false; f.hp = 0; f.block.hoch = 1.02; ton('holz', f.x, f.z, 0.8); }
    } else if (art === 3) {
      const s = h.schrank; if (s.wer >= 0 || Math.hypot(s.vor[0] - p.x, s.vor[1] - p.z) > 2.2) return;
      /* Sieht er zu, wie jemand in den Schrank steigt, nützt das Versteck nichts */
      s.wer = p.id; p.schrank = h; p.x = s.vor[0]; p.z = s.vor[1]; p.laerm = 0; s.gesehen = h.innen(t.x, t.z) || (t.amFenster && t.haus === h) || (weit(p) < 9 && siehtJaeger(p)); ton('tuer', s.x, s.z, 0.5);
    } else return;
    hausMelden(h);
  }
  /* Sein Opfer steckt im Schrank. Draußen geht er zur Tür, drinnen sucht er das Haus ab. true = damit ist dieser Schritt erledigt */
  function zumVersteck(dt) {
    const p = t.opfer, h = p && p.schrank; if (!h || !['angriff', 'sprung', 'jagen', 'kreisen', 'drohen', 'pirschen'].includes(t.zustand)) return false;
    if (h.innen(t.x, t.z)) { wechsel('suchen', 5 + LV + zufall() * 3); Object.assign(t, { haus: h, runde: 0, findet: h.schrank.gesehen || zufall() < [0.05, 0.15, 0.3, 0.45, 0.6][LV - 1] + (h.licht ? 0.15 : 0) }); return true; }
    if (h.tuer.zu) return belagernOderLassen(p); const q = zuIhm(p); laufen(q.x, q.z, 4.6 * o.tempo, 4, dt); return true;
  }
  function suchen(dt) {
    const h = t.haus, s = h.schrank, v = jaeger.find(q => q.id === s.wer && q.schrank === h), offen = jaeger.find(q => q.da && !q.schrank && welt.imHaus(q.x, q.z) === h);
    if (offen) { t.opfer = offen; return angreifen(); } if (!v) return genug();
    /* Er geht langsam durchs Zimmer, bleibt stehen und schnuppert */
    const orte = [[h.x, h.z], [h.tuer.ix, h.tuer.iz], [(h.x + s.vor[0]) / 2, (h.z + s.vor[1]) / 2]], ziel = t.zt < 0 && t.findet ? s.vor : orte[t.runde % orte.length], e = Math.hypot(ziel[0] - t.x, ziel[1] - t.z);
    if (e > 0.7) laufen(ziel[0], ziel[1], 1.5, 3, dt); else { stehen(dt, 6); t.pause = (t.pause || 0) + dt; if (t.pause > 1.3) { t.pause = 0; t.runde++; ton('atmen', t.x, t.z, 0.8); } }
    if (t.zt > 0) return;
    if (t.findet) { if (e < 1.5) { ausSchrank(v); ton('holzbruch', s.x, s.z, 1); hinweis(v, 'Er hat dich im Schrank gefunden!'); packen(v); } return; }
    hinweis(v, 'Er hat dich nicht gefunden. Warte, bis er weg ist.'); aus('gehalten', v.id); t.belPause = j.zeit + 30; t.ziel = welt.freierPunkt(zufall, h.x, h.z, 26, 44); t.aufmerk = 0; t.pirschUhr = 25 + zufall() * 15; wechsel('wandern');
  }
  /* Der Weg zu einem Jäger, der in einem Haus mit offener Tür steht, führt durch die Tür */
  function zuIhm(p) {
    const h = welt.imHaus(p.x, p.z); if (!h || h.innen(t.x, t.z)) return p; const tr = h.tuer;
    if (t.durch === h || Math.hypot(tr.ax - t.x, tr.az - t.z) < 1.1) { t.durch = h; return { x: tr.ix, z: tr.iz }; } const q = h.weg(t.x, t.z, tr.ax, tr.az); return { x: q[0], z: q[1] };
  }
  function angreifen() { wechsel('angriff', 6.5); t.gestoppt = 0; t.dir = zufall() * 6; }
  /* Hat sich sein Opfer verschanzt, belagert er das Haus. Hat er das gerade erst aufgegeben, lässt er es bleiben. true = erledigt */
  function belagernOderLassen(p) {
    const h = p && verschanzt(p); if (!h) return false; if (h.innen(t.x, t.z)) { tuerEin(h); return false; }
    if (j.zeit < (t.belPause || 0)) { if (t.zustand !== 'wandern') { t.ziel = welt.freierPunkt(zufall, h.x, h.z, 22, 38); t.aufmerk = 0.3; wechsel('wandern'); } return true; }
    wechsel('belagern', (20 + LV * 5 + zufall() * 6) * (h.licht ? 1 : 0.7)); Object.assign(t, { haus: h, bel: 'tuer', schlagUhr: 1.4, schlaege: 0, opfer: p }); return true;
  }
  function belagern(dt, p, d) {
    const h = t.haus, tr = h.tuer, drin = jaeger.filter(q => q.da && welt.imHaus(q.x, q.z) === h), hin = (x, z, tempo) => { const q = h.weg(t.x, t.z, x, z); laufen(q[0], q[1], tempo, 4, dt); return Math.hypot(x - t.x, z - t.z); };
    if (!drin.length) { const n = naechster(); t.opfer = n; return weit(n) < 30 ? drohen() : genug(); } if (!drin.includes(p)) p = t.opfer = drin[0];
    if (!tr.zu) return angreifen();
    /* Irgendwann gibt er auf. Kommt er nicht ans Fenster heran, nimmt er wieder die Tür. */
    if (t.zt < 0 || (t.fest > 1.6 && t.bel === 'tuer')) { t.belPause = j.zeit + 26; for (const q of drin) { aus('melden', q.id, 'Er gibt auf. Aber er wartet irgendwo da draußen …'); aus('gehalten', q.id); } t.ziel = welt.freierPunkt(zufall, h.x, h.z, 24, 40); t.aufmerk = 0.3; t.pirschUhr = Math.min(t.pirschUhr, 12); return wechsel('wandern'); }
    if (t.fest > 1.2) { t.fest = 0; t.bel = 'tuer'; t.amFenster = false; t.schlagUhr = 1; }
    if (t.bel === 'tuer') {
      if (hin(tr.ax, tr.az, 4.8) > 1.1) return; stehen(dt, 8); drehen(Math.atan2(tr.x - t.x, tr.z - t.z), dt, 6);
      if (scheu && h.licht) { h.licht = false; hausMelden(h); for (const q of drin) hinweis(q, 'Das Licht im Haus geht aus …'); t.schlagUhr = Math.max(t.schlagUhr, 2.5); }
      t.schlagUhr -= dt; if (t.schlagUhr > 0) return;
      t.schlagUhr = 3.8 - LV * 0.35 + zufall() * 0.7; tr.hp--; t.schlaege++; ton('rumms', tr.x, tr.z, 1.3); for (const q of drin) aus('beben', q.id, 0.55);
      if (tr.hp <= 0) { tuerEin(h); for (const q of drin) hinweis(q, 'Die Tür ist kaputt! Er kommt rein!'); return angreifen(); }
      tuerMelden(h); for (const q of drin) aus('tuerHaelt', q.id, tr.hp);
      /* Zwischendurch schleicht er ums Haus und schaut durch ein Fenster. Die Schlauen nehmen das, auf das gerade keiner achtet. */
      if (t.schlaege % 2 === 0 && h.fenster.length) { const offen = h.fenster.filter(f => !f.zu), l = [...(offen.length ? offen : h.fenster)].sort((a, b) => winkelZu(p, b.ax, b.az) - winkelZu(p, a.ax, a.az)); t.fen = LV >= 3 ? l[0] : l[Math.floor(zufall() * l.length)]; t.bel = 'fenster'; t.guckUhr = 2.2 + zufall() * 1.6; }
    } else {
      const f = t.fen; if (hin(f.ax, f.az, 4.2) > 0.9) return; stehen(dt, 8); drehen(Math.atan2(f.x - t.x, f.z - t.z), dt, 6);
      /* Ein vernageltes Fenster: Er kann nicht hineinsehen und nicht hineingreifen. Er rüttelt an den Brettern, bis sie nachgeben. */
      if (f.zu) {
        t.guckUhr -= dt; t.schlagUhr -= dt;
        if (t.schlagUhr < 0) { t.schlagUhr = 1.5; f.hp--; ton('rumms', f.x, f.z, 1.1); for (const q of drin) aus('beben', q.id, 0.4); if (f.hp <= 0) { f.zu = false; f.block.hoch = 1.02; ton('holzbruch', f.x, f.z, 1.1); for (const q of drin) hinweis(q, 'Er hat die Bretter vom Fenster gerissen!'); } hausMelden(h); }
        if (t.guckUhr < 0 || !f.zu) { t.bel = 'tuer'; t.schlagUhr = 0.9; } return;
      }
      if (!t.amFenster) { t.amFenster = true; for (const q of drin) if (sieht(q, t.x, t.z, 1.9 * o.groesse)) { aus('schreck', q.id, 0.9); hinweis(q, 'Er schaut durchs Fenster! Jetzt schießen!'); } }
      t.guckUhr -= dt;
      /* Wer zu nah am Fenster steht, den erwischt er */
      if (LV >= 2) for (const q of drin) if (Math.hypot(q.x - f.x, q.z - f.z) < 1.55 && q.schonung <= 0) { autsch(q, t.x, t.z, 'Er greift durchs Fenster! Bleib weg von den Fenstern.'); t.guckUhr = -1; }
      if (t.guckUhr < 0) { t.bel = 'tuer'; t.amFenster = false; t.schlagUhr = 0.9; }
    }
  }

  function koederLegen(x, z) { const k = { id: j.nr++, x, z, rest: 10 }; j.koeder.push(k); aus('koeder', null, k.id, x, z); return k; }
  function netzLegen(x, z) { const f = { id: j.nr++, x, z, offen: true }; j.fallen.push(f); aus('falle', null, f.id, x, z); return f; }
  /* Fotofalle: meldet allen, wo er gerade vorbeigekommen ist. Leuchtfackel: Solange sie brennt, hält er Abstand. */
  function fotoLegen(x, z) { const f = { id: j.nr++, x, z, bereit: 0 }; j.fotos.push(f); aus('fotofalle', null, f.id, x, z); return f; }
  function fackelAn(x, z) { const f = { id: j.nr++, x, z, bis: j.zeit + FACKEL_DAUER }; j.fackeln.push(f); aus('fackel', null, f.id, x, z, FACKEL_DAUER); return f; }
  function werkzeuge() {
    for (const f of j.fotos) if (j.zeit > f.bereit && t.sink < 0.8 && Math.hypot(f.x - t.x, f.z - t.z) < FOTO_WEIT) { f.bereit = j.zeit + FOTO_PAUSE; aus('ausgeloest', null, f.id, t.x, t.z); if (Math.hypot(f.x - t.x, f.z - t.z) < 10) blenden(2.4, 'Der Blitz der Fotofalle blendet ihn! Jetzt schießen!'); }
    /* Die Schlauesten zertrümmern eine Fotofalle, wenn sie in Ruhe direkt daran vorbeikommen */
    if (LV >= 4 && ['wandern', 'rast', 'pirschen'].includes(t.zustand)) { const f = j.fotos.find(q => Math.hypot(q.x - t.x, q.z - t.z) < 3 && (q.kaputt ??= zufall() < 0.55)); if (f) { j.fotos.splice(j.fotos.indexOf(f), 1); aus('fotoKaputt', null, f.id); ton('holzbruch', f.x, f.z, 0.8); aus('melden', null, 'Er hat deine Fotofalle zertrümmert!'); } }
    if (j.fackeln.length && j.fackeln[0].bis < j.zeit) j.fackeln.shift();
    const f = j.fackeln.find(q => q.bis > j.zeit && Math.hypot(q.x - t.x, q.z - t.z) < FACKEL_WEIT * (scheu ? 1.5 : 1)); if (f && t.blendet !== f.id) { t.blendet = f.id; if (blenden(1.6, 'Das Licht der Fackel blendet ihn!')) return; } if (!f || ['betaeubt', 'falle', 'packen', 'taumeln', 'tauchen'].includes(t.zustand) || (t.zustand === 'flucht' && t.scheut === f.id)) return;
    /* Weg vom Licht: geradewegs in die andere Richtung, so weit es geht */
    wechsel('flucht', (scheu ? 9 : 5) + zufall() * 2); const a = Math.atan2(t.x - f.x, t.z - f.z); let ziel = null;
    for (const [b, l] of [[0, 36], [0.5, 34], [-0.5, 34], [1, 30], [-1, 30], [1.6, 26], [-1.6, 26]]) { const x = t.x + Math.sin(a + b) * l, z = t.z + Math.cos(a + b) * l; if (welt.aussen(x, z) < -6 && welt.tief(x, z) < 0.3) { ziel = { x, z }; break; } }
    t.ziel = ziel || weitWeg(); t.scheut = f.id; t.schub = 2.6; t.aufmerk = 0.8; aus('scheu', null, f.id);
  }
  function rufen(p) { j.ruf = { t: 1.9, p }; }
  function rufAntwort(dt) {
    const r = j.ruf; if (!r || (r.t -= dt) > 0) return; j.ruf = null; if (t.zustand === 'betaeubt') return; const p = r.p;
    ton('heulen', t.x, t.z, 1); marke(t.x, t.z, 7); aus('melden', null, 'Er antwortet. Und er kommt näher …');
    if (['wandern', 'rast'].includes(t.zustand) && p.da) { t.opfer = p; wechsel('wandern'); t.ziel = welt.freierPunkt(zufall, p.x, p.z, 8, 16); t.aufmerk = Math.min(0.45, t.aufmerk + 0.2); if (zufall() < 0.6) t.pirschUhr = Math.min(t.pirschUhr, 4); }
  }
  /* ---------- Ein Spieler lenkt das Wesen ---------- */
  /* Wer lenkt? null = der Rechner. Beim Wechsel fängt das Wesen ruhig an. */
  function lenken(p) {
    if (j.lenker === p) return; const war = j.lenker, fest = ['betaeubt', 'falle'].includes(t.zustand); j.lenker = p; t.sinkSoll = t.sink = 0; t.frisst = false; t.blind = false;
    if (p) { if (!fest) wechsel('wandern'); t.aufmerk = 1; t.spiel = 3; } else if (war && !fest) { waehlen(); genug(); }
  }
  /* Der Lenker meldet, wo er steht. Passt das nicht, bleibt das Wesen, wo es war. */
  function lenkOrt(x, z, w, v, dt) {
    if (!j.lenker || ['betaeubt', 'falle', 'taumeln', 'drohen', 'packen'].includes(t.zustand)) return false;
    t.spiel = Math.min(7, (t.spiel ?? 3) + dt * BESTIE.rennen * o.tempo * 1.2 * (t.blind ? 0.6 : 1)); const d = Math.hypot(x - t.x, z - t.z); if (d > t.spiel || welt.aussen(x, z) > 2) return false;
    /* Durch eine Wand oder eine geschlossene Tür kommt er nicht */
    const h0 = welt.imHaus(t.x, t.z), h1 = welt.imHaus(x, z); if (h0 !== h1 && (h0 || h1).tuer.zu) return false;
    t.spiel -= d; t.x = x; t.z = z; t.w = w; t.v = klemm(v, 0, 12); return true;
  }
  function gelenkt(dt) {
    t.zt -= dt; t.sink = 0; t.aufmerk = 1; if (!t.opfer?.da) t.opfer = naechster();
    for (const f of j.fallen) if (f.offen && !['betaeubt', 'falle'].includes(t.zustand) && Math.hypot(f.x - t.x, f.z - t.z) < 1.5) { f.offen = false; aus('fallZu', null, f.id); wechsel('falle', 6); t.v = 0; ton('netz', f.x, f.z, 1); ton('bruellen', t.x, t.z, 0.9); marke(t.x, t.z, 9); aus('melden', null, 'Er hängt im Netz! Schnell hin!'); }
    for (const f of j.fotos) if (j.zeit > f.bereit && Math.hypot(f.x - t.x, f.z - t.z) < FOTO_WEIT) { f.bereit = j.zeit + FOTO_PAUSE; aus('ausgeloest', null, f.id, t.x, t.z); }
    if (j.fackeln.length && j.fackeln[0].bis < j.zeit) j.fackeln.shift();
    /* Im Licht einer Fackel ist er langsam und kann nicht zuschlagen */
    const blind = j.fackeln.some(q => q.bis > j.zeit && Math.hypot(q.x - t.x, q.z - t.z) < FACKEL_WEIT); if (blind !== !!t.blind) { t.blind = blind; aus('blind', j.lenker.id, blind ? 1 : 0); }
    if (t.zustand === 'betaeubt') {
      if (t.ufer) { laufen(t.ufer.x, t.ufer.z, 2.6, 4, dt); if (Math.hypot(t.ufer.x - t.x, t.ufer.z - t.z) < 1 || t.zt < -9) { t.x = t.ufer.x; t.z = t.ufer.z; t.ufer = null; } return; }
      stehen(dt, 3); t.schnarch = (t.schnarch || 0) - dt; if (t.schnarch < 0) { t.schnarch = 2.6; aus('schnarchen', null, t.x, t.z); } return;
    }
    if (t.zustand === 'packen') { t.v = 0; if (t.zt < 0) { const p = t.opfer; wechsel('wandern'); t.hiebBis = j.zeit + BESTIE.hieb; if (p) autsch(p, t.x, t.z, 'Er lässt dich los. Lauf!'); } return; }
    if (['falle', 'taumeln', 'drohen'].includes(t.zustand)) { if (t.zt < 0) { if (t.zustand === 'falle') aus('melden', null, 'Er hat sich losgerissen!'); wechsel('wandern'); } else { stehen(dt, 8); return; } }
    /* Lässt man ihn in Ruhe, erholt er sich */
    if (t.leben < t.max) { t.ruheUhr = jaeger.some(q => q.da && weit(q) < 40) || j.zeit - (t.trefferZeit || 0) < 20 ? 0 : (t.ruheUhr || 0) + dt; if (t.ruheUhr > 8) { t.ruheUhr = 0; t.leben = Math.min(t.max, t.leben + 1); aus('erholt', null, t.leben, t.max); } }
    /* Die Jäger sehen, ob er rennt oder geht */
    t.zustand = t.v > 5.6 ? 'angriff' : 'wandern'; schreiten(dt);
  }
  /* Was der Lenker tun kann: 1 zuschlagen, 2 brüllen, 3 wittern */
  function tat(nr) {
    if (!j.lenker || ['betaeubt', 'falle', 'taumeln', 'packen', 'drohen'].includes(t.zustand)) return;
    if (nr === 2) {
      if (j.zeit < (t.bruellBis || 0)) return; t.bruellBis = j.zeit + BESTIE.bruell; wechsel('drohen', 1.2); t.v = 0; ton('bruellen', t.x, t.z, 1.2); marke(t.x, t.z, 4);
      for (const q of jaeger) if (q.da) { const d = weit(q); if (d < 34) { aus('schreck', q.id, klemm(1.3 - d / 26, 0.3, 1.2)); aus('beben', q.id, 0.4); } if (d < 20) aus('lampeAus', q.id, 2.6, 1); } return;
    }
    if (nr === 3) { if (j.zeit < (t.witterBis || 0)) return; t.witterBis = j.zeit + BESTIE.witter; aus('witterung', j.lenker.id, jaeger.filter(q => q.da || q.liegt).map(q => [q.id, q.x, q.z, q.liegt ? 2 : q.schrank ? 1 : 0])); return; }
    if (nr !== 1 || j.zeit < (t.hiebBis || 0)) return; t.hiebBis = j.zeit + BESTIE.hieb; if (t.blind) return hinweis(j.lenker, 'Das Licht blendet dich. Weg von der Fackel!');
    const vorn = (x, z, r, w = 1.15) => Math.hypot(x - t.x, z - t.z) < r && (Math.hypot(x - t.x, z - t.z) < 0.9 || Math.abs(winkelDiff(Math.atan2(x - t.x, z - t.z), t.w)) < w), reich = 2.2 * o.groesse + 0.7, hier = welt.imHaus(t.x, t.z);
    aus('hieb', null);
    /* Ein Jäger in Reichweite wird gepackt. Durch ein offenes Fenster reicht nur die Pranke. */
    const ziele = jaeger.filter(q => q.da && !q.schrank && vorn(q.x, q.z, reich)).sort((a, b) => weit(a) - weit(b)), p = ziele.find(q => welt.imHaus(q.x, q.z) === hier), f = p ? null : ziele.find(q => siehtJaeger(q));
    if (p) { if (p.schonung <= 0) packen(p); return; }
    if (f) { ton('rumms', t.x, t.z, 0.8); return autsch(f, t.x, t.z, 'Er hat dich durchs Fenster erwischt! Weg vom Fenster!'); }
    /* Versteckt sich jemand im Schrank, zerrt er ihn heraus */
    if (hier && hier.schrank.wer >= 0 && vorn(hier.schrank.x, hier.schrank.z, 2.8, 1.5)) { const q = jaeger.find(k => k.id === hier.schrank.wer); if (q) { ausSchrank(q); ton('holzbruch', hier.schrank.x, hier.schrank.z, 0.9); hinweis(q, 'Er hat dich im Schrank gefunden!'); if (q.schonung <= 0) packen(q); return; } }
    /* Eine geschlossene Tür: Jeder Schlag nimmt ihr einen Punkt */
    const h = welt.haeuser.find(q => q.tuer.zu && vorn(q.tuer.x, q.tuer.z, 3, 1.3));
    if (h) {
      const tr = h.tuer, drin = jaeger.filter(q => q.da && welt.imHaus(q.x, q.z) === h); t.hiebBis = j.zeit + BESTIE.tuer; tr.hp--; ton('rumms', tr.x, tr.z, 1.3); for (const q of drin) aus('beben', q.id, 0.55);
      if (tr.hp <= 0) { tuerEin(h); for (const q of drin) hinweis(q, 'Die Tür ist kaputt! Er kommt rein!'); } else { tuerMelden(h); for (const q of drin) aus('tuerHaelt', q.id, tr.hp); } return;
    }
    /* Was die Jäger ausgelegt haben, macht er kaputt. Den Köder frisst er und wird davon kräftiger. */
    const c = j.fotos.find(q => vorn(q.x, q.z, 3.2, 1.5)); if (c) { j.fotos.splice(j.fotos.indexOf(c), 1); aus('fotoKaputt', null, c.id); ton('holzbruch', c.x, c.z, 0.8); aus('melden', null, 'Er hat eine Fotofalle zertrümmert!'); return; }
    const n = j.fallen.find(q => q.offen && vorn(q.x, q.z, 3.4, 1.5)); if (n) { n.offen = false; aus('fallKaputt', null, n.id); ton('holzbruch', n.x, n.z, 0.9); aus('melden', null, 'Er hat ein Netz zerrissen!'); return; }
    const k = j.koeder.find(q => q.rest > 0 && vorn(q.x, q.z, 3.2, 1.5)); if (k) { k.rest = 0; aus('koederWeg', null, k.id); aus('melden', null, 'Er hat den Köder gefressen!'); t.leben = Math.min(t.max, t.leben + 2); aus('erholt', null, t.leben, t.max); }
  }
  function finden(p, id) { const f = j.funde.find(q => q.id === id && q.da); if (!f) return false; f.da = false; j.gefunden++; aus('gefunden', null, f.id, p.id, j.gefunden); marke(t.x, t.z, 8); return true; }

  /* ---------- Anfang: Er war schon hier. Fährte, Fundstücke und Sackgassen ---------- */
  function anfang(neuling) {
    Object.assign(t, { zustand: 'wandern', zt: 0, v: 0, fest: 0, aufmerk: 0, sichtUhr: 0, ziel: null, ufer: null, max: o.leben * j.faktor, leben: o.leben * j.faktor, wut: 0, naechsterRuf: 16, seite: 1, phase: 0, starr: 0, sink: 0, sinkSoll: 0, baum: null, see: null, nass: false,
      frisst: false, geworfen: false, guckt: 0, erkannt: false, frisch: false, schub: 0, bogen: 0, dir: 1, opfer: null, opferUhr: 0, pirschUhr: o.eigen === 'jaeger' ? 4 : neuling ? 55 : 28 });
    const [bx, bz, br] = welt.karte.beginn, ziel = welt.freierPunkt(zufall, bx, bz, 0, br), p = { x: 65, z: streu(4) }, punkte = []; let w = -Math.PI / 2, seite = 1, um = [ziel.x, ziel.z];
    for (let i = 0; i < 440; i++) {
      if (i % 5 === 0) um = welt.umweg(p.x, p.z, ziel.x, ziel.z);
      const soll = Math.atan2(um[0] - p.x, um[1] - p.z) + Math.sin(i * 0.22) * 0.55; w += klemm(winkelDiff(soll, w), -0.35, 0.35); p.x += Math.sin(w) * 0.95; p.z += Math.cos(w) * 0.95; welt.stossen(p, 0.6);
      punkte.push([p.x, p.z, w]); if (Math.hypot(ziel.x - p.x, ziel.z - p.z) < 2) break;
    }
    /* Die Fährte hat Lücken: Dort muss man suchen, wo es weitergeht */
    const n = punkte.length, takt = Math.min(1.1, 210 / n), spuren = punkte.map(([x, z, q], i) => { seite = -seite; return [x, z, q, seite, (n - i) * takt]; }).filter((q, i) => i < 24 || i > n - 18 || i % 52 < 34); t.x = p.x; t.z = p.z; t.w = w;
    if (o.eigen === 'faehrte') for (const a of [0.24, 0.52, 0.8]) { const i = Math.floor(n * a), [x, z, q] = punkte[i]; spuren.push(...falscheFaehrte(x, z, q + (zufall() < 0.5 ? -1 : 1) * (0.8 + zufall() * 0.4), 24 + Math.floor(zufall() * 8), (n - i) * takt)); }
    const arten = ['haar', 'fisch', 'nest', 'haar', 'fisch'], fund = (art, q) => j.funde.push({ id: j.nr++, art, x: q.x, z: q.z, w: zufall() * TAU, da: true });
    const viele = o.funde > 1; (viele ? [0.3, 0.68, 0.16, 0.5, 0.86] : [0.3, 0.68]).forEach((a, i) => { const [x, z] = punkte[Math.floor(n * a)]; fund(arten[i % 5], welt.stossen({ x: x + 1.2, z: z + 0.8 }, 0.4)); });
    /* Die übrigen Fundstücke liegen bei verschiedenen Orten: Umsehen lohnt sich */
    const orte = welt.orte.filter(q => q.name).sort(() => zufall() - 0.5);
    for (let i = 2; i < (viele ? 8 : 5); i++) { const q = orte[i % orte.length]; fund(arten[i % 5], welt.freierPunkt(zufall, q.x, q.z, Math.max(2, q.r * 0.4), q.r + 7, 2)); }
    aus('spuren', null, spuren); aus('funde', null, j.funde.map(f => [f.id, f.art, f.x, f.z, f.w])); waehlen();
  }
  /* Kommt jemand dazu oder geht jemand, wird er im gleichen Verhältnis zäher oder schwächer */
  function menge(n) { const k = zaeher(n) / j.faktor; j.faktor = zaeher(n); if (t.max) { t.max *= k; t.leben *= k; } }

  return Object.assign(j, { t, schritt, anfang, menge, schuss, tuer, belagernOderLassen, getroffen, einschlag, koederLegen, netzLegen, fotoLegen, fackelAn, haus, ausSchrank, lenken, lenkOrt, tat, rufen, finden, wechsel, drohen, fliehen, packen, reagieren, waehlen, autsch, sichtbar, sieht, winkelZu, falscheFaehrte, EIGEN });
}

/* ---------- Hirsche und Hasen ---------- */
const TIERARTEN = { hirsch: { radius: 0.6, hoehe: 1.9 }, hase: { radius: 0.3, hoehe: 0.5 } };
function neueTiere(welt, jaeger) {
  const zufall = Math.random, liste = [], p = { x: 0, z: 0 };
  for (const [art, n] of [['hirsch', 3], ['hase', 4]]) for (let i = 0; i < n; i++) liste.push({ art, ...TIERARTEN[art], ...welt.irgendwo(zufall, 40), w: zufall() * TAU, v: 0, zt: zufall() * 4, geht: false, flieht: false, schlaf: 0 });
  function schritt(dt) {
    for (const t of liste) {
      if (t.schlaf > 0) { t.schlaf -= dt; t.v = 0; continue; } t.zt -= dt;
      if (!t.flieht) for (const q of jaeger) if (q.da && Math.hypot(q.x - t.x, q.z - t.z) < Math.max(7, q.laerm * 0.7)) { t.flieht = true; t.zt = 3 + zufall() * 2; t.w = Math.atan2(t.x - q.x, t.z - q.z) + zufall() - 0.5; break; }
      if (t.zt < 0) { t.flieht = false; t.geht = !t.geht; t.zt = 2 + zufall() * 5; if (t.geht) t.w += (zufall() - 0.5) * 2.5; }
      t.v = misch(t.v, t.flieht ? (t.art === 'hase' ? 6.5 : 8) : t.geht ? 1.1 : 0, klemm(dt * 4, 0, 1));
      p.x = t.x + Math.sin(t.w) * t.v * dt; p.z = t.z + Math.cos(t.w) * t.v * dt;
      if (welt.hoehe(p.x, p.z) < WASSER + 0.2 || welt.aussen(p.x, p.z) > -5) t.w += Math.PI * 0.8; else { welt.stossen(p, t.radius * 0.8); t.x = p.x; t.z = p.z; }
    }
  }
  return { liste, schritt };
}
