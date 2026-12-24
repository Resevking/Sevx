'use strict';
/* Bigfoot-Jagd – Spielregeln, die Spiel und Spielserver gemeinsam brauchen: Ausrüstung, Figuren, Namen, Zurufe. */

const JAGDZEIT = 1200, PFEILE = 8, PFEIL_TEMPO = 95;

const AUSRUESTUNG = [
  { id: 'pfeil', bild: 'schuss', name: 'Stärkere Pfeile', text: 'Machen das Wesen schneller müde.', preis: [250, 600, 1200, 2400, 4800], wert: [1, 1.4, 1.8, 2.4, 3, 3.7] },
  { id: 'lader', bild: 'magazin', name: 'Schnelllader', text: 'Weniger Wartezeit zwischen zwei Schüssen.', preis: [150, 400, 800, 1800, 3600], wert: [2.6, 2, 1.5, 1, 0.82, 0.68] },
  { id: 'stiefel', bild: 'stiefel', name: 'Leise Stiefel', text: 'Das Wesen hört dich erst später.', preis: [150, 400, 800, 1600, 3200], wert: [1, 0.8, 0.62, 0.46, 0.36, 0.28] },
  { id: 'akku', bild: 'waerme', name: 'Größerer Akku', text: 'Die Wärmebildkamera hält länger durch.', preis: [120, 300, 650, 1300, 2600], wert: [14, 22, 32, 48, 66, 90] },
  { id: 'netz', bild: 'netz', name: 'Mehr Netzfallen', text: 'Eine Falle mehr pro Jagd.', preis: [200, 450, 900, 1800, 3600], wert: [1, 2, 3, 4, 5, 6] },
  { id: 'koeder', bild: 'koeder', name: 'Mehr Köder', text: 'Ein Fischkorb mehr pro Jagd.', preis: [100, 250, 500, 1000, 2000], wert: [1, 2, 3, 4, 5, 6] },
  { id: 'weste', bild: 'weste', name: 'Schutzweste', text: 'Ein Herz mehr.', preis: [300, 700, 1400], wert: [3, 4, 5, 6] },
  { id: 'foto', bild: 'foto', name: 'Mehr Fotofallen', text: 'Eine Fotofalle mehr pro Jagd. Sie meldet, wenn er vorbeikommt.', preis: [200, 450, 900], wert: [2, 3, 4, 5] },
  { id: 'fackel', bild: 'fackel', name: 'Mehr Leuchtfackeln', text: 'Eine Fackel mehr pro Jagd. Ihr Licht vertreibt ihn kurz.', preis: [200, 450, 900], wert: [2, 3, 4, 5] },
];
/* Fotofalle: löst aus, wenn er so nah vorbeikommt. Leuchtfackel: so lange brennt sie, und so weit hält er Abstand. */
const FOTO_WEIT = 14, FOTO_PAUSE = 18, FACKEL_DAUER = 22, FACKEL_WEIT = 16;
/* Ein Spieler als Bigfoot: Pausen zwischen Hieben, Schlägen an die Tür, Brüllen und Wittern in Sekunden, dazu Tempo und Dauer der Jagd */
const BESTIE = { hieb: 1.3, tuer: 2.4, bruell: 12, witter: 20, gehen: 4.3, rennen: 8.4, puste: 7, zeit: 600 };

/* ---------- Gefahrenstufen und Umstände ----------
   Jedes gefangene Wesen kommt eine Stufe gefährlicher zurück: zäher, schlauer, schneller, mit mehr Prämie. Das geht bis Stufe 10.
   Dazu hat eine Jagd oft einen Umstand, der etwas anders macht als sonst. Beides rechnet jagdWesen in die Werte des Wesens ein,
   im Einzelspiel im Browser und beim Zusammenspielen auf dem Server. */
const STUFE_MAX = 10;
const UMSTAENDE = [
  { id: 'nebel', name: 'Dichter Nebel', text: 'Du siehst kaum dreißig Meter weit. Er dich aber auch nicht.', sicht: 0.3, sinne: 0.75, lohn: 1.15 },
  { id: 'wut', name: 'Schlechte Laune', text: 'Er ist gereizt und greift schneller an.', mut: 0.3, tempo: 1.07, lohn: 1.3 },
  { id: 'riese', name: 'Ein Riese', text: 'Dieser hier ist viel größer. Er hält mehr aus, ist aber langsamer.', groesse: 1.3, leben: 1.4, tempo: 0.93, lohn: 1.4 },
  { id: 'knapp', name: 'Knappe Pfeile', text: 'Nur fünf Pfeile passen heute in den Köcher. Merk dir, wo die Kisten stehen.', pfeile: 5, lohn: 1.25 },
  { id: 'spuren', name: 'Frische Spuren', text: 'Er hat überall etwas liegen lassen. Jede Spur bringt Geld.', funde: 2 },
  { id: 'eile', name: 'Er zieht weiter', text: 'In zehn Minuten ist er über alle Berge.', zeit: 600, lohn: 1.3 },
  { id: 'wach', name: 'Hellwach', text: 'Er hört heute jeden Schritt. Schleich dich an!', sinne: 1.35, lohn: 1.25 },
  { id: 'lampe', name: 'Schwache Lampe', text: 'Deine Lampe leuchtet nur halb so weit.', lampe: 0.55, lohn: 1.2 },
  { id: 'glueck', name: 'Glückstag', text: 'Ein Forscher zahlt heute das Doppelte.', lohn: 2 },
];
function jagdWesen(r, stufe = 1, umstand = '') {
  const s = klemm(Math.round(Number(stufe) || 1), 1, STUFE_MAX) - 1, u = UMSTAENDE.find(q => q.id === umstand) || {};
  return { ...r, stufe: s + 1, umstand: u.id || '', umName: u.name || '', umText: u.text || '',
    leben: r.leben * (1 + 0.45 * s) * (u.leben || 1), schlau: Math.min(5, r.schlau + s), tempo: r.tempo * Math.min(1.18, 1 + 0.025 * s) * (u.tempo || 1), mut: Math.min(1, r.mut + 0.1 * s + (u.mut || 0)),
    sinne: r.sinne * Math.min(1.4, 1 + 0.05 * s) * (u.sinne || 1), groesse: r.groesse * (u.groesse || 1), lohn: Math.round(r.lohn * (1 + 0.5 * s) * (u.lohn || 1) / 10) * 10,
    zeit: u.zeit || JAGDZEIT, pfeile: u.pfeile || 0, funde: u.funde || 1, sichtMal: u.sicht || 1, lampeMal: u.lampe || 1 };
}
/* Ab Stufe 2 hat jede Jagd einen Umstand, auf Stufe 1 jede zweite */
const umstandWuerfeln = (stufe, zufall = Math.random) => (stufe >= 2 || zufall() < 0.5 ? UMSTAENDE[Math.floor(zufall() * UMSTAENDE.length)].id : '');

/* ---------- Wetter ----------
   Während der Jagd wechselt das Wetter, etwa alle 80 Sekunden. Der Verlauf folgt allein aus der Zahl der Jagd (seed) und der Zeit:
   So sehen alle in einer Lobby dasselbe, und der Bigfoot auf dem Server hört und sieht genauso schlecht wie die Jäger.
   taub: um wie viel schlechter er hört, sicht: wie weit man noch sieht (1 = normal). */
const WETTER = {
  klar: { name: 'Klar', text: 'Das Wetter beruhigt sich.', taub: 0, sicht: 1 },
  regen: { name: 'Regen', text: 'Es fängt an zu regnen. Er hört dich jetzt schlechter.', taub: 0.3, sicht: 0.85, nass: 1 },
  gewitter: { name: 'Gewitter', text: 'Ein Gewitter zieht auf. Achte auf die Blitze: Dann siehst du weit.', taub: 0.45, sicht: 0.75, nass: 1, wind: 0.6, blitz: true },
  sturm: { name: 'Sturm', text: 'Sturm kommt auf. Er hört dich kaum, du ihn aber auch nicht.', taub: 0.55, sicht: 0.82, nass: 0.5, wind: 1 },
  schnee: { name: 'Schneetreiben', text: 'Schneetreiben! Man sieht kaum noch die Hand vor Augen.', taub: 0.4, sicht: 0.58, wind: 0.8 },
  asche: { name: 'Aschesturm', text: 'Ein Aschesturm fegt durch die Schlucht.', taub: 0.45, sicht: 0.55, wind: 0.9 },
};
const WETTERLAGE = { tannental: ['klar', 'klar', 'klar', 'regen', 'gewitter', 'sturm'], nebelsee: ['klar', 'klar', 'regen', 'gewitter'], schwarzmoor: ['klar', 'klar', 'regen', 'gewitter', 'gewitter'], frostkamm: ['klar', 'klar', 'schnee', 'sturm'], blutmond: ['klar', 'klar', 'asche', 'gewitter'], geisterdorf: ['klar', 'klar', 'regen', 'gewitter', 'gewitter', 'sturm'] };
const WETTER_DAUER = 80, streu = (a, b) => { let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b)) >>> 0; h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
function wetterBei(seed, t, id) {
  const L = WETTERLAGE[id] || WETTERLAGE.tannental, n = Math.max(0, Math.floor(t / WETTER_DAUER)), wahl = k => (k < 1 ? 'klar' : L[Math.floor(streu(seed, k) * L.length)]);
  const art = wahl(n), seit = t - n * WETTER_DAUER, davor = wahl(n - 1), danach = wahl(n + 1);
  const kraft = art === 'klar' ? 0 : Math.min(1, davor === art ? 1 : seit / 12, danach === art ? 1 : (WETTER_DAUER - seit) / 10), W = WETTER[art];
  return { art, kraft, phase: n, taub: W.taub * kraft, sicht: 1 - (1 - W.sicht) * kraft, nass: (W.nass || 0) * kraft, wind: (W.wind || 0) * kraft };
}
/* Wann es in einer Gewitter-Phase blitzt (Sekunden seit Jagdbeginn) */
const blitzZeiten = (seed, n) => [0, 1, 2, 3, 4].map(i => n * WETTER_DAUER + 9 + i * 14 + streu(seed, n * 31 + i + 500) * 8);

/* Jede Figur kann eine Sache besser als die anderen. mal = vervielfacht, plus = zusätzlich */
const FIGUREN = [
  { id: 'mia', name: 'Mia', beruf: 'Waldläuferin', kann: 'Leise Sohlen', text: 'Sie geht wie ein Reh. Er hört sie viel später als alle anderen.', bild: 'schleich', mal: { stiefel: 0.62 } },
  { id: 'anton', name: 'Anton', beruf: 'Förster', kann: 'Flinke Hände', text: 'Seit vierzig Jahren im Wald. Er lädt das Gewehr schneller nach.', bild: 'magazin', mal: { lader: 0.74 } },
  { id: 'frieda', name: 'Oma Frieda', beruf: 'Fallenstellerin', kann: 'Voller Korb', text: 'Sie hat immer einen Köder und eine Netzfalle mehr dabei.', bild: 'netz', plus: { netz: 1, koeder: 1 } },
  { id: 'jamal', name: 'Jamal', beruf: 'Sprinter', kann: 'Schnelle Beine', text: 'Er rennt schneller und kommt viel später aus der Puste.', bild: 'stiefel', mal: { tempo: 1.13, puste: 1.6 } },
  { id: 'selma', name: 'Dr. Selma', beruf: 'Forscherin', kann: 'Extra-Akku', text: 'Ihre Wärmebildkamera hält doppelt so lange durch.', bild: 'waerme', mal: { akku: 2 } },
  { id: 'bruno', name: 'Bruno', beruf: 'Holzfäller', kann: 'Dickes Fell', text: 'Den haut so schnell nichts um. Er hat ein Herz mehr.', bild: 'herz', plus: { weste: 1 } },
  { id: 'nuri', name: 'Nuri', beruf: 'Sanitäter', kann: 'Erste Hilfe', text: 'Er erholt sich von selbst und hilft Freunden doppelt so schnell auf.', bild: 'hilfe', mal: { helfen: 0.5 }, plus: { heilen: 50 } },
  { id: 'lumi', name: 'Lumi', beruf: 'Nachteule', kann: 'Helle Lampe', text: 'Ihre Lampe leuchtet weiter und geht nie aus. Auch nicht, wenn er will.', bild: 'lampe', mal: { lampe: 1.55 } },
];

/* Was am Ende zählt: Ausrüstung und Figur zusammen */
function werteVon(stufen, figur) {
  const w = { tempo: 1, puste: 1, helfen: 1, heilen: 0, lampe: 1 }, f = FIGUREN[figur] || FIGUREN[0];
  for (const a of AUSRUESTUNG) w[a.id] = a.wert[klemm(Math.round(Number(stufen?.[a.id]) || 0), 0, a.preis.length)];
  for (const k in f.mal) w[k] *= f.mal[k];
  for (const k in f.plus) w[k] += f.plus[k];
  return w;
}

/* Rufnamen werden gewürfelt statt getippt. So steht in offenen Lobbys nie etwas Gemeines. */
const NAME_A = ['Flinker', 'Mutiger', 'Leiser', 'Wilder', 'Schlauer', 'Müder', 'Kühner', 'Stiller', 'Zäher', 'Frecher', 'Lustiger', 'Wacher', 'Kleiner', 'Großer', 'Roter', 'Grauer', 'Schneller', 'Tapferer', 'Hungriger', 'Listiger'];
const NAME_B = ['Fuchs', 'Dachs', 'Luchs', 'Marder', 'Uhu', 'Bär', 'Wolf', 'Hirsch', 'Biber', 'Igel', 'Falke', 'Rabe', 'Hase', 'Otter', 'Specht', 'Iltis', 'Elch', 'Kauz', 'Dackel', 'Hamster'];
const rufname = n => `${NAME_A[n[0]] || NAME_A[0]} ${NAME_B[n[1]] || NAME_B[0]}`;
const nameWuerfeln = () => [Math.floor(Math.random() * NAME_A.length), Math.floor(Math.random() * NAME_B.length)];

/* ---------- Eigene Namen ----------
   Jäger und Lobbys dürfen einen eigenen Namen tragen. Erlaubt sind Buchstaben, Ziffern, Leerzeichen, Binde- und Unterstrich.
   Schimpfwörter fängt ein Wortfilter ab. Die Liste steht verdreht da (ROT13), damit sie niemand beim Lesen vor der Nase hat.
   teil: steckt irgendwo im Namen, fest: ebenso, aber nur genau so geschrieben, anfang: ein Wort beginnt so, ganz: ein Wort lautet so. */
const NAME_LANG = 14, LOBBY_LANG = 20;
const rot13 = t => t.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)), einfach = t => t.replace(/(.)\1+/g, '$1');
const SPERRE = {
  teil: rot13('nefpuybpu jvpuf svpx uherafbua fpuynzcr sbgmr zvfftroheg fcnfg oruvaqreg fpujhpugry xnanxr artre mvtrhare onfgneq qerpxfnh whqrafnh fpurvff xnpx cravf cvzzry zhfpuv gvggra cbeab iretrjnyg xvaqrefpunaq anmv uvgyre fvrturvy ubybpnhfg shpx fuvg ovgpu phag nffubyr chffl juber fyhg avttn snttbg ergneq intvan qvyqb oybjwbo jnaxre qvpxurnq').split(' '),
  fest: rot13('avttre cvff ahggr').split(' '), anfang: rot13('nefpu frk uher crqb cnrqb cnqb cbea encvfg').split(' '), ganz: rot13('pbpx pbpxf nany zbatb xxx gjng snt sntf ff jnax genafr genafra').split(' '),
};
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
function gemein(text) {
  const roh = text.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (roh.includes('1488')) return true;
  for (const v of [roh, roh.replace(/[013457]/g, c => LEET[c])]) {
    const woerter = v.replace(/(.)\1{2,}/g, '$1$1').split(/[^a-z]+/).filter(Boolean), lang = woerter.join(''), kurz = einfach(lang);
    if (SPERRE.teil.some(s => lang.includes(s) || kurz.includes(einfach(s))) || SPERRE.fest.some(s => lang.includes(s))) return true;
    if ([lang, ...woerter, ...v.split(/[^a-z]+/)].some(w => SPERRE.ganz.includes(w) || SPERRE.anfang.some(s => w.startsWith(s)))) return true;
  }
  return false;
}
/* Gibt den aufgeräumten Namen zurück, oder '' wenn er nicht geht */
function eigenName(text, lang = NAME_LANG) {
  if (typeof text !== 'string' || text.length > 80) return '';
  const t = [...text.normalize('NFKC').replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, lang).join('').trim();
  if (t.length < 2 || (t.match(/\p{L}/gu) || []).length < 2 || (t.match(/\p{N}/gu) || []).length > 4 || gemein(t)) return '';
  return t;
}

/* Kurze Zurufe statt Chat */
const ZURUFE = ['Hier ist er!', 'Kommt her!', 'Hilfe!', 'Pssst, leise!', 'Vorsicht!', 'Super gemacht!'];
const LOBBY_WORTE = ['WALD', 'MOOS', 'UHU', 'FUCHS', 'BACH', 'TANNE', 'NEBEL', 'FARN', 'PILZ', 'DACHS', 'LUCHS', 'RABE', 'EICHE', 'BIRKE', 'STEIN', 'HIRSCH', 'WOLF', 'EULE', 'SPUR', 'MOOR', 'MOND', 'NACHT', 'LAGER', 'FEUER', 'KIEFER', 'BEERE', 'IGEL', 'OTTER', 'BIBER', 'FALKE', 'HUFE', 'FELS', 'QUELLE', 'WURZEL', 'ZWEIG', 'NUSS'];
const TEAMFARBEN = ['#ffc83d', '#58c7ff', '#ff7fb0', '#8be36a'];
const TEAM_MAX = 4;
/* Zu mehreren hält er mehr aus */
const zaeher = n => 1 + 0.6 * (Math.max(1, n) - 1);
