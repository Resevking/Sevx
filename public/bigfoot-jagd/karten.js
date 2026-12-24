'use strict';
/* Bigfoot-Jagd – die sechs Karten: Form, Berge, Wasser, Wege und Orte. Jede ist für ihr Wesen gebaut und bleibt immer gleich,
   nur Bäume, Tiere und Spuren sind bei jeder Jagd anders. Maße in Metern, Westen ist -x, Norden ist -z.
   Das Lager liegt überall bei (80, 0), der erste Weg führt von dort nach Westen.

   gebiet: Kapseln [x1, z1, x2, z2, Halbmesser]; zusammen ergeben sie die begehbare Fläche. Gleiche Endpunkte verbinden sich zu Wegen für das Wesen.
   rand: [Höhe, von, bis] – so steigen die Berge am Rand an. berge: [große Wellen, kleine Wellen].
   wald: Zonen [x, z, Halbmesser, Dichte]. stege: Bretterwege [x1, z1, x2, z2, Breite, Geländer]. */

const KARTEN = {
  /* Langes Tal mit zwei Seitentälern und einem Bach. Dichte Tannen, hinter denen der Lauerer verschwindet. */
  tannental: {
    same: 4101, gebiet: [[30, 0, -50, 2, 78], [-50, 2, -120, 6, 74], [-120, 6, -180, 8, 78], [-50, 2, -92, -96, 48], [-50, 2, 4, 104, 48]],
    rand: [26, -14, 22], berge: [5.5, 1.7], huegel: [[-20, 40, 34, 5], [-150, -30, 36, 6]],
    wasser: [[8, 118, 13]], bach: { breite: 2.7, punkte: [[-104, -150], [-84, -96], [-62, -46], [-50, 0], [-36, 46], [-6, 88], [8, 112]] },
    wege: [[[74, 0], [40, 6], [5, -6], [-28, 2], [-50, 0], [-72, -6], [-98, 2], [-130, 10], [-168, 4], [-226, 12]], [[5, -6], [16, 24], [14, 50], [4, 84], [-4, 104]], [[-72, -6], [-80, -44], [-98, -84], [-96, -124]]],
    stege: [[-41, 1.5, -59, -1.5, 3.2, 1]],
    orte: [
      { art: 'saegewerk', name: 'Das alte Sägewerk', kurz: 'Sägewerk', x: -86, z: -28, w: 0.5 }, { art: 'hochsitz', name: 'Der Hochsitz', kurz: 'Hochsitz', x: 22, z: 42, w: 2.6 },
      { art: 'baumriese', name: 'Der gefallene Riese', kurz: 'Gefallener Riese', x: -22, z: -46, w: 0.45 }, { art: 'baerenstein', name: 'Der Bärenstein', kurz: 'Bärenstein', x: -190, z: -22, w: 0 },
      { art: 'kahlschlag', name: 'Der Kahlschlag', kurz: 'Kahlschlag', x: -130, z: 44, w: 0 }, { art: 'huette', name: 'Die Köhlerhütte', kurz: 'Köhlerhütte', x: -114, z: -80, w: 2.2 }, { art: 'teich', name: 'Der Forellenteich', kurz: 'Forellenteich', x: 8, z: 118, w: 0 },
    ],
    dichte: 0.0135, wald: [[-20, -30, 30, 1.7], [-160, 30, 26, 1.7], [-96, -100, 40, 1.8], [0, 60, 30, 1.4]], beginn: [-70, 10, 30],
  },

  /* Rundes Becken um einen großen See mit Insel. Überall stehen Steinmänner im Nebel – oder ist das er? */
  nebelsee: {
    same: 5202, gebiet: [[-38, 0, -48, 0, 150]],
    rand: [22, -16, 24], berge: [4.2, 1.5], huegel: [[-30, 118, 34, 6], [-160, 30, 36, 6], [40, -62, 30, 4]],
    wasser: [[-62, 4, 49], [-142, -84, 15], [34, 82, 12]], flach: [[-52, -62, 20]], inseln: [[-72, 8, 12.5]],
    wege: [[[74, 0], [46, -5], [20, 0], [-3, 2]], [[20, 0], [12, 40], [-26, 72], [-78, 78], [-120, 52], [-136, 10], [-132, -34], [-124, -62]], [[20, 0], [8, -46], [-20, -92], [-72, -104], [-112, -78]], [[-26, 72], [-34, 98]]],
    stege: [[-7, 2, -61, 6.5, 2.4, 0], [-82, 9.5, -119, 16, 2.4, 0]],
    orte: [
      { art: 'bootshaus', name: 'Das Bootshaus', kurz: 'Bootshaus', x: 2, z: -20, w: -1.2 }, { art: 'steinkreis', name: 'Der Steinkreis', kurz: 'Steinkreis', x: -128, z: -72 + 24, w: 0 },
      { art: 'kapelle', name: 'Die verfallene Kapelle', kurz: 'Kapelle', x: -38, z: 112, w: 0.4 }, { art: 'insel', name: 'Die schweigende Insel', kurz: 'Insel', x: -72, z: 8, w: 0 },
      { art: 'ertrunken', name: 'Der ertrunkene Wald', kurz: 'Ertrunkener Wald', x: -52, z: -62, w: 0 },
      ...[[34, 24], [-4, 62], [-58, 92], [-104, 88], [-150, 40], [-160, -14], [-96, -96], [-44, -112], [22, -72], [44, -34], [-70, 1], [-8, -66], [-134, 78]].map(([x, z], i) => ({ art: 'steinmann', x, z, w: i * 2.4 })),
    ],
    dichte: 0.0125, wald: [[-150, 60, 30, 1.6], [20, -70, 36, 1.5], [-80, 120, 26, 1.5]], beginn: [-20, 84, 26],
  },

  /* Ein Labyrinth aus schwarzen Tümpeln. Bretterwege führen hindurch, und unter ihnen schwimmt etwas. */
  schwarzmoor: {
    same: 6303, gebiet: [[24, 0, -60, 0, 88], [-60, 0, -132, 0, 84], [-60, 0, -52, 92, 58], [24, 0, 2, -96, 52]],
    rand: [18, -12, 24], berge: [2.6, 1.1], huegel: [[-132, 62, 30, 5], [50, 52, 28, 4]],
    wasser: [[-8, -18, 13], [22, 28, 11], [-42, 24, 15], [-36, -44, 12], [30, -40, 9], [-80, -9, 18], [-70, 60, 14], [-112, 34, 13], [-116, -44, 15], [-158, -8, 13], [-44, 100, 13], [-86, 104, 9], [2, -86, 13], [-10, 62, 10], [-166, 36, 10], [-74, -62, 10], [36, -88, 8]],
    wege: [[[74, 0], [46, -4], [22, -8], [8, -14], [-26, -22], [-46, -8], [-58, -1], [-104, -16], [-134, -20], [-150, -30], [-182, -24]], [[22, -8], [0, 8], [-24, 17], [-60, 31], [-68, 42], [-72, 78], [-62, 98], [-60, 124]], [[8, -14], [14, -54], [18, -76], [20, -112]]],
    stege: [[8, -13.5, -25, -22.5, 2.2, 0], [-24, 17, -61, 31, 2.2, 0], [-58, -1, -72, -5, 2.2, 0], [-88, -10, -104, -16, 2.2, 0], [-69, 42, -72, 78, 2.2, 0], [-99, -36, -134, -52, 2.2, 0], [-14, -80, 18, -90, 2.2, 0], [-71.5, -7.5, -88.5, -7.5, 9, 0]],
    orte: [
      { art: 'pfahlhaus', name: 'Das Pfahlhaus', kurz: 'Pfahlhaus', x: -80, z: -8.6, w: 0 }, { art: 'mooreiche', name: 'Die Mooreiche', kurz: 'Mooreiche', x: -136, z: 14, w: 0 },
      { art: 'torfstich', name: 'Der alte Torfstich', kurz: 'Torfstich', x: -58, z: -78 + 8, w: 0.8 }, { art: 'wrack', name: 'Das versunkene Boot', kurz: 'Boot', x: 24, z: 29, w: 0.7 },
      { art: 'wrack', x: -45, z: 101, w: 2.3 }, { art: 'kraehenbaum', name: 'Der Krähenbaum', kurz: 'Krähenbaum', x: -30, z: 72, w: 0 },
    ],
    dichte: 0.012, wald: [[-140, 50, 34, 1.5], [44, -50, 30, 1.4], [-20, 40, 24, 1.4]], beginn: [-64, 20, 24],
  },

  /* Zwei Hochebenen, dazwischen ein enger Pass. Gefrorener See, Eisnadeln und eine verlassene Station. */
  frostkamm: {
    same: 7404, gebiet: [[30, 0, -46, 8, 80], [-46, 8, -104, -42, 46], [-104, -42, -168, -46, 80], [-46, 8, -66, 104, 58]],
    rand: [34, -12, 20], berge: [6.6, 2.3], huegel: [[-176, -84, 50, 17], [-74, -14, 26, 6], [-96, 116, 34, 9], [20, 58, 34, 7]],
    wasser: [], eis: [[-34, 44, 31]],
    wege: [[[74, 0], [46, -5], [12, 2], [-24, -2], [-48, 2], [-74, -16], [-92, -32], [-116, -36], [-140, -28], [-168, -46], [-214, -40]], [[-48, 2], [-70, 44], [-74, 84], [-66, 122]], [[-168, -46], [-172, -76]]],
    stege: [],
    orte: [
      { art: 'station', name: 'Die verlassene Station', kurz: 'Station', x: -136, z: -10, w: 0.3 }, { art: 'flugzeug', name: 'Das abgestürzte Flugzeug', kurz: 'Flugzeug', x: -2, z: -48, w: 0.7 },
      { art: 'eistor', name: 'Das Eistor', kurz: 'Eistor', x: -84, z: -25, w: 0.85 }, { art: 'eisnadeln', name: 'Die Eisnadeln', kurz: 'Eisnadeln', x: -68, z: 104, w: 0 },
      { art: 'gipfel', name: 'Der Gipfel', kurz: 'Gipfel', x: -176, z: -84, w: 0 }, { art: 'eissee', name: 'Der gefrorene See', kurz: 'Eissee', x: -34, z: 44, w: 0 },
    ],
    dichte: 0.0125, wald: [[-150, -90, 34, 1.5], [44, 44, 30, 1.5], [-110, -60, 26, 1.4]], beginn: [-60, 24, 24],
  },

  /* Eine Schlucht mit Seitenarmen. Oben kommt niemand raus, und am Ende liegt seine Höhle. */
  blutmond: {
    same: 8505, gebiet: [[66, 0, 40, 0, 47], [40, 0, -20, -16, 42], [-20, -16, -80, 18, 41], [-80, 18, -146, -8, 43], [-146, -8, -196, 8, 44], [-196, 8, -226, 14, 48], [-20, -16, -42, -98, 33], [-42, -98, -96, -128, 38], [-80, 18, -64, 104, 33], [-64, 104, -8, 126, 38], [-196, 8, -206, -86, 34]],
    rand: [30, -5, 8], berge: [3.4, 1.3], huegel: [],
    wasser: [], schichten: ['#8a4034', '#4a2226'],
    wege: [[[74, 0], [40, 2], [4, -9], [-24, -14], [-50, 1], [-80, 17], [-112, 5], [-146, -6], [-196, 8], [-244, 15]], [[-24, -14], [-36, -56], [-44, -96], [-84, -122]], [[-80, 17], [-74, 62], [-62, 102], [-6, 127]], [[-196, 8], [-204, -84]]],
    stege: [],
    orte: [
      { art: 'felsentor', name: 'Das Felsentor', kurz: 'Felsentor', x: -50, z: 1, w: -1.03 }, { art: 'gerippe', name: 'Das Riesengerippe', kurz: 'Gerippe', x: -118, z: 14, w: 0.35 },
      { art: 'truemmer', name: 'Das zerstörte Lager', kurz: 'Zerstörtes Lager', x: -74, z: -112, w: 0.6 }, { art: 'felsnadeln', name: 'Die Felsnadeln', kurz: 'Felsnadeln', x: -70, z: 78, w: 0 },
      { art: 'stollen', name: 'Der alte Stollen', kurz: 'Stollen', x: 26.5, z: 128, w: -Math.PI / 2 }, { art: 'hoehle', name: 'Die Höhle des Alphas', kurz: 'Höhle', x: -269, z: 14, w: Math.PI / 2 },
      { art: 'schwarzstein', name: 'Der schwarze Stein', kurz: 'Schwarzer Stein', x: -207, z: -92, w: 0 }, { art: 'huette', name: 'Die letzte Hütte', kurz: 'Letzte Hütte', x: -166, z: -22, w: 0.3 },
    ],
    glut: [[[-150, 8], [-164, 14], [-176, 8], [-190, 22], [-206, 26], [-222, 36]], [[-206, 26], [-214, 6], [-228, -8]], [[-54, -112], [-66, -128], [-86, -132]], [[-44, 112], [-30, 124], [-24, 140]]],
    dichte: 0.0105, wald: [[-96, -128, 30, 1.3], [40, 0, 40, 1.3]], beginn: [-100, 6, 22],
  },

  /* Ein verlassenes Dorf an einer Straße: fünf Häuser, Kirche, Brunnen, dahinter die Mühle am Teich. Hier kann man sich überall verschanzen. */
  geisterdorf: {
    same: 9606, gebiet: [[66, 0, 20, 0, 44], [20, 0, -40, 0, 56], [-40, 0, -100, 4, 54], [-40, 0, -46, -84, 38], [-40, 0, -28, 82, 40], [-100, 4, -150, 8, 44]],
    rand: [22, -12, 20], berge: [2.8, 1.1], huegel: [[-80, -52, 26, 4]],
    wasser: [[-56, -100, 10]],
    wege: [[[74, 0], [40, 2], [14, -1], [-14, 1], [-40, 0], [-70, 3], [-100, 4], [-150, 8]], [[-40, 0], [-42, -30], [-45, -60], [-46, -84]], [[-40, 0], [-36, 30], [-30, 60], [-28, 82]]],
    stege: [],
    strasse: 3.2,
    orte: [
      { art: 'gasthof', name: 'Der Gasthof zum Hirschen', kurz: 'Gasthof', x: -12, z: -6.6, w: 0 }, { art: 'schmiede', name: 'Die Schmiede', kurz: 'Schmiede', x: -24, z: 7.6, w: Math.PI },
      { art: 'brunnen', name: 'Der Dorfbrunnen', kurz: 'Brunnen', x: -37, z: 6.5, w: 0 }, { art: 'schule', name: 'Das Schulhaus', kurz: 'Schule', x: -48, z: -6.4, w: 0 },
      { art: 'kapelle', name: 'Die Dorfkirche', kurz: 'Kirche', x: -62, z: 15, w: Math.PI }, { art: 'pfarrhaus', name: 'Das Pfarrhaus', kurz: 'Pfarrhaus', x: -76, z: -3.6, w: 0 },
      { art: 'muehle', name: 'Die alte Mühle', kurz: 'Mühle', x: -42, z: -82, w: 1.35 }, { art: 'kahlschlag', name: 'Der Holzplatz', kurz: 'Holzplatz', x: -28, z: 72, w: 0 },
      { art: 'hochsitz', name: 'Der Hochsitz am Waldrand', kurz: 'Hochsitz', x: -112, z: 12, w: 1 },
      { art: 'ruine', x: -30, z: -7.2, w: 0.06 }, { art: 'ruine', x: -50, z: 8.6, w: Math.PI - 0.08 }, { art: 'ruine', x: -90, z: -4.5, w: 0.2 },
      /* Laternen an der Dorfstraße: Sie gehen aus, wenn er in der Nähe ist */
      { art: 'laterne', x: -6, z: -2.3, w: 0 }, { art: 'laterne', x: -18, z: 3.6, w: Math.PI }, { art: 'laterne', x: -30, z: -2.3, w: 0 }, { art: 'laterne', x: -42, z: 2.9, w: Math.PI }, { art: 'laterne', x: -54, z: -1.3, w: 0 }, { art: 'laterne', x: -66, z: 5.3, w: Math.PI }, { art: 'laterne', x: -80, z: 0.6, w: 0 },
    ],
    dichte: 0.0068, wald: [[-150, 8, 38, 1.7], [-46, -84, 24, 1.3], [-28, 82, 20, 0.5], [60, 0, 30, 1.3]], beginn: [-100, 4, 24],
  },
};

/* ---------- Häuser zum Verschanzen ----------
   hx, hz: halbe Breite und Tiefe. tuer: [Wand, Stelle, Breite], fenster_: Liste davon. Wand 0 ist vorn, 1 rechts, 2 hinten, 3 links.
   kiste: Pfeilkiste im Haus. lx, lz: Lage zum Ort. stil: wie es aussieht. */
const HAUSFORM = { hx: 2.7, hz: 2.2, hoch: 2.7, tuer: [0, -0.95, 1.5], fenster_: [[0, 1.4, 1.1], [1, 0.2, 1.3], [3, -0.2, 1.3]], kiste: [1.95, -1.5], stil: 'block' };

/* Steht unter der Karte im Menü */
const KARTENTEXT = {
  tannental: 'Ein langes Tal mit einem Bach und dichten Tannen. Der Lauerer kennt hier jeden Baum. Bleib am Weg und schau hinter die Stämme. Tief im Wald steht die Köhlerhütte.',
  nebelsee: 'Ein großer See mit einer Insel, dazu 13 Steinmänner. Zähl sie gut: Einer davon ist vielleicht keiner. Im Bootshaus kannst du dich verschanzen.',
  schwarzmoor: 'Ein Labyrinth aus Tümpeln. Auf den Bretterwegen kommst du schnell voran, aber darunter schwimmt etwas. Das Pfahlhaus hat eine Tür, die hält.',
  frostkamm: 'Zwei Hochebenen, verbunden durch einen engen Pass. In der Station kannst du dich verschanzen, dort und beim Flugzeug liegen Pfeile.',
  geisterdorf: 'Ein verlassenes Dorf an einer Straße. In jedem Haus kannst du dich verschanzen, in jedem steht eine Laterne. Lass sie brennen, solange du kannst.',
  blutmond: 'Eine Schlucht mit Seitenarmen. Raus kommst du nur, wie du hineingekommen bist. Ganz im Westen liegt seine Höhle, auf halbem Weg die letzte Hütte.',
};

/* ---------- Woran man an den Orten hängen bleibt ----------
   r = so viel Platz bleibt frei von Bäumen, flach = Boden einebnen, kiste = Pfeile zum Auffüllen, blick = Orte ohne Namen melden sich nicht.
   Teile: ['b', x, z, halbe Breite, halbe Tiefe, Drehung, Höhe] oder ['r', x, z, Halbmesser, Höhe], vom Ort aus gemessen. */
const kreis = (n, r, f) => Array.from({ length: n }, (_, i) => f((i / n) * TAU, i, r));
const ORTFORM = {
  saegewerk: { r: 15, flach: 1, kiste: [7.6, 3.2], teile: [...[-5.6, 0, 5.6].flatMap(x => [-3.6, 3.6].map(z => ['r', x, z, 0.3, 4])), ['b', 0, 0, 3.4, 0.75, 0, 1.05], ['b', -1, -8.6, 4.2, 1.5, 0.04, 2.3], ['b', -10.6, 1.4, 1.5, 3.6, 0.1, 1.9], ['b', 3, 8.2, 3.6, 1.1, -0.06, 1.35]] },
  hochsitz: { r: 5, flach: 1, kiste: [2.2, 1.6], teile: [-1, 1].flatMap(x => [-1, 1].map(z => ['r', x * 1.15, z * 1.15, 0.18, 4])) },
  baumriese: { r: 13, flach: 0, teile: [['b', 0, 0, 11, 1.15, 0, 2.3], ['r', -11.6, 0, 2.3, 4.4]] },
  baerenstein: { r: 9, flach: 1, kiste: [5.6, 3.4], teile: [['r', 0, 0, 4.4, 6.2], ['r', 5, -3, 1.6, 2.1], ['r', -4.6, 3.6, 1.9, 2.4]] },
  kahlschlag: { r: 27, flach: 0, teile: [['b', 6, -5, 3.6, 1.1, 0.7, 1.4], ['b', -9, 8, 3.6, 1.1, 2.1, 1.4]] },
  teich: { r: 6, flach: 0, teile: [] },
  bootshaus: { r: 10, flach: 1, haus: { stil: 'bretter' }, teile: [['b', 6.8, 3.6, 0.75, 1.9, 0.5, 0.8]] },
  huette: { r: 9, flach: 1, haus: {}, teile: [['b', -4.4, 1, 0.7, 1.6, 0.1, 1.2]] },
  /* Die Häuser im Geisterdorf */
  gasthof: { r: 11, flach: 1, haus: { hx: 3.6, hz: 2.6, hoch: 2.9, tuer: [0, -1.7, 1.5], fenster_: [[0, 0.4, 1.2], [0, 2.4, 1.2], [1, 0.2, 1.3], [3, -0.2, 1.3]], kiste: [2.9, -1.9] }, teile: [] },
  schmiede: { r: 9, flach: 1, haus: { stil: 'bretter' }, teile: [['r', -4.2, 1.6, 0.55, 0.9]] },
  schule: { r: 10, flach: 1, haus: { hx: 3.2, hz: 2.3, fenster_: [[0, 1.6, 1.2], [1, 0.2, 1.3], [3, -0.2, 1.3], [2, 2.1, 1.1]], kiste: [2.4, -1.6] }, teile: [] },
  pfarrhaus: { r: 9, flach: 1, haus: {}, teile: [] },
  muehle: { r: 10, flach: 1, haus: { stil: 'bretter', hoch: 3.1 }, teile: [['b', 3.6, 0, 0.4, 1.7, 0, 3.2]] },
  brunnen: { r: 5, flach: 1, teile: [['r', 0, 0, 1.2, 1]] },
  /* Eingestürztes Haus: nur noch Mauern, kein Dach */
  ruine: { r: 7, flach: 1, teile: [['b', 0, -2.4, 3, 0.3, 0, 2.5], ['b', -3, -0.3, 0.3, 2.4, 0, 2], ['b', 3, -1.2, 0.3, 1.5, 0, 1.5], ['b', -2, 2.1, 1.3, 0.3, 0, 1.1]] },
  /* r hält die Dorfstraße von Bäumen frei */
  laterne: { r: 9, flach: 0, teile: [['r', 0, 0, 0.16, 3]] },
  steinkreis: { r: 14, flach: 1, teile: [...kreis(9, 9, (a, i, r) => ['b', Math.sin(a) * r, Math.cos(a) * r, 0.75, 0.38, a, 2.7 + (i % 3) * 0.5]), ['b', 0, 0, 1.5, 0.8, 0.4, 0.9]] },
  kapelle: { r: 13, flach: 1, kiste: [0, -3.4], teile: [['b', -3.2, 0, 0.35, 5, 0, 3.4], ['b', 3.2, -1.6, 0.35, 3.4, 0, 2.6], ['b', 0, -5, 3.2, 0.35, 0, 4.2], ['b', -2.2, 5, 1.1, 0.35, 0, 3.6], ['b', -4.6, 5.6, 1.4, 1.4, 0, 8]] },
  insel: { r: 7, flach: 0, kiste: [2.4, 2.6], teile: [['r', 0, -2, 0.7, 2.6]] },
  ertrunken: { r: 0, flach: 0, teile: [] },
  steinmann: { r: 2.4, flach: 0, teile: [['r', 0, 0, 0.55, 2.35]] },
  pfahlhaus: { r: 0, flach: 0, haus: { lx: 0.4, lz: 0.3, hx: 2.5, hz: 2.1, stil: 'bretter', eben: 0 }, teile: [] },
  mooreiche: { r: 9, flach: 1, teile: [['r', 0, 0, 1.5, 9]] },
  torfstich: { r: 11, flach: 1, kiste: [-1.5, 4.4], teile: [['b', -4, -2.6, 2.2, 0.8, 0.1, 1.5], ['b', 2, -4, 2.2, 0.8, -0.2, 1.5], ['b', 5.6, 1.6, 2.2, 0.8, 1.4, 1.5], ['b', -5.4, 3.4, 1, 0.6, 0.6, 1]] },
  wrack: { r: 0, flach: 0, teile: [['b', 0, 0, 0.9, 2.6, 0, 1.2]] },
  kraehenbaum: { r: 7, flach: 0, teile: [['r', 0, 0, 0.8, 7]] },
  station: { r: 14, flach: 1, haus: { lx: -4.4, lz: -1, hx: 3.1, hz: 1.5, hoch: 2.6, stil: 'container', tuer: [0, -1.3, 1.4], fenster_: [[0, 1.5, 1.1], [2, -1.2, 1.1], [1, 0, 1]], kiste: [2.4, -0.75] }, teile: [['b', 4.6, -3, 3.1, 1.3, 0.5, 2.7], ['r', 7.6, 5, 0.5, 9], ['b', -5.5, 5.2, 1.1, 0.7, 0.3, 1.1]] },
  flugzeug: { r: 11, flach: 1, kiste: [3.4, 3.8], teile: [['b', 0, 0, 1.05, 4.6, 0, 2.3], ['b', -4.6, -0.4, 3.4, 0.75, 0.12, 0.9], ['b', 6.6, 2.2, 2.6, 0.75, -0.5, 0.7]] },
  eistor: { r: 9, flach: 0, teile: [['r', -5.2, 0, 1.7, 7], ['r', 5.2, 0, 1.9, 7]] },
  eisnadeln: { r: 19, flach: 0, teile: [[0, 0, 1.7, 8], [4.6, -3.4, 1.1, 5], [-4.4, -3, 1.2, 6], [2.8, 6, 1.3, 6.5], [-6.4, 5, 1.5, 7], [9.6, 3.6, 1.4, 6], [-11, -4, 1.2, 4.6], [-1.6, -9.6, 1.4, 7], [8.6, -9.4, 1.1, 4.4], [-9.4, 11, 1, 4.2], [4.4, 13, 1.2, 5.4], [14, -3, 0.9, 3.6], [-15, 3, 0.9, 3.8]].map(q => ['r', ...q]) },
  gipfel: { r: 5, flach: 1, teile: [['r', 0, 0, 0.9, 1.9]] },
  eissee: { r: 0, flach: 0, teile: [] },
  felsentor: { r: 12, flach: 0, teile: [['r', -10, 0, 3.6, 16], ['r', 10, 0, 3.9, 16]] },
  gerippe: { r: 14, flach: 1, teile: [['r', 0, 9.6, 1.7, 2.4], ...[-7, -4.4, -1.8, 0.8, 3.4].flatMap((z, i) => [-1, 1].map(s => ['r', s * (2.7 + (i === 2 ? 0.4 : i === 1 || i === 3 ? 0.2 : 0)), z, 0.22, 2.6]))] },
  truemmer: { r: 12, flach: 1, kiste: [2.6, 4.4], teile: [['b', -4.6, -3, 1.2, 1.5, 0.5, 1.4], ['b', 5, -3.6, 1.2, 1.5, -0.7, 1.4], ['b', 0.4, -6.4, 1.9, 0.9, 0.2, 1.6]] },
  felsnadeln: { r: 19, flach: 0, teile: [[0, 0, 2.4, 13], [8, -7, 1.9, 9], [-9, -4, 2.1, 11], [4.6, 11, 1.8, 8], [-7, 10, 1.5, 7], [13, 6, 1.5, 6], [-2, -13, 1.7, 9], [-15, 8, 1.4, 6]].map(q => ['r', ...q]) },
  stollen: { r: 10, flach: 1, kiste: [-3.6, 7.6], teile: [['b', -2.1, 2.4, 0.3, 0.3, 0, 3.2], ['b', 2.1, 2.4, 0.3, 0.3, 0, 3.2], ['b', 3.4, 7.4, 0.7, 1.05, 0.3, 1.2]] },
  hoehle: { r: 13, flach: 1, teile: [['r', -5.4, 7, 2.2, 4], ['r', 5.8, 7.2, 2.4, 4.4]] },
  schwarzstein: { r: 9, flach: 1, teile: [['r', 0, 0, 1.6, 6], ...kreis(6, 5.6, (a, i, r) => ['r', Math.sin(a) * r, Math.cos(a) * r, 0.5, 1.2])] },
};

/* ---------- Alles größer ----------
   Die Karten oben sind im kleinen Maßstab gezeichnet. Hier werden sie vom Lager aus gestreckt: fast doppelt so viel Fläche.
   Die Orte selbst bleiben so groß, wie sie sind, nur die Wege dazwischen werden länger. */
const WEITE = 1.4;
for (const K of Object.values(KARTEN)) {
  const X = x => 80 + (x - 80) * WEITE, Z = z => z * WEITE, punkt = ([x, z]) => [X(x), Z(z)], rund = ([x, z, r, ...rest]) => [X(x), Z(z), r * WEITE, ...rest];
  K.gebiet = K.gebiet.map(([a, b, c, d, r]) => [X(a), Z(b), X(c), Z(d), r * WEITE]);
  for (const n of ['huegel', 'wasser', 'flach', 'inseln', 'eis', 'wald']) if (K[n]) K[n] = K[n].map(rund);
  K.beginn = rund(K.beginn); K.wege = K.wege.map(p => p.map(punkt)); if (K.glut) K.glut = K.glut.map(p => p.map(punkt)); if (K.bach) K.bach.punkte = K.bach.punkte.map(punkt);
  /* Brücken mit Geländer bleiben so kurz, wie sie waren */
  K.stege = K.stege.map(([a, b, c, d, breit, gel]) => { let p = [X(a), Z(b), X(c), Z(d)]; if (gel) { const mx = (p[0] + p[2]) / 2, mz = (p[1] + p[3]) / 2; p = p.map((v, i) => (i % 2 ? mz : mx) + (v - (i % 2 ? mz : mx)) / WEITE); } return [...p, breit, gel]; });
  K.orte = K.orte.map(o => ({ ...o, x: X(o.x), z: Z(o.z) }));
}
