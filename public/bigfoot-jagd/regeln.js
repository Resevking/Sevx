'use strict';
/* Bigfoot-Jagd – Spielregeln, die Spiel und Spielserver gemeinsam brauchen: Ausrüstung, Figuren, Namen, Zurufe. */

const JAGDZEIT = 1200, PFEILE = 8, PFEIL_TEMPO = 95;

const AUSRUESTUNG = [
  { id: 'pfeil', bild: 'schuss', name: 'Stärkere Pfeile', text: 'Machen das Wesen schneller müde.', preis: [250, 600, 1200], wert: [1, 1.4, 1.8, 2.4] },
  { id: 'lader', bild: 'magazin', name: 'Schnelllader', text: 'Weniger Wartezeit zwischen zwei Schüssen.', preis: [150, 400, 800], wert: [2.6, 2, 1.5, 1] },
  { id: 'stiefel', bild: 'stiefel', name: 'Leise Stiefel', text: 'Das Wesen hört dich erst später.', preis: [150, 400, 800], wert: [1, 0.8, 0.62, 0.46] },
  { id: 'akku', bild: 'waerme', name: 'Größerer Akku', text: 'Die Wärmebildkamera hält länger durch.', preis: [120, 300, 650], wert: [14, 22, 32, 48] },
  { id: 'netz', bild: 'netz', name: 'Mehr Netzfallen', text: 'Eine Falle mehr pro Jagd.', preis: [200, 450, 900], wert: [1, 2, 3, 4] },
  { id: 'koeder', bild: 'koeder', name: 'Mehr Köder', text: 'Ein Fischkorb mehr pro Jagd.', preis: [100, 250, 500], wert: [1, 2, 3, 4] },
  { id: 'weste', bild: 'weste', name: 'Schutzweste', text: 'Ein Herz mehr.', preis: [300, 700, 1400], wert: [3, 4, 5, 6] },
];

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
  for (const a of AUSRUESTUNG) w[a.id] = a.wert[klemm(Math.round(Number(stufen?.[a.id]) || 0), 0, 3)];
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
