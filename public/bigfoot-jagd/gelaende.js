'use strict';
/* Bigfoot-Jagd – die sechs Reviere und das Gelände: Höhen, Bäume, Hindernisse, freie Sicht. Die Karten stehen in karten.js.
   Ohne Bild, damit Spiel und Spielserver aus derselben Zahl (seed) denselben Wald bauen. Westen ist -x, Norden ist -z. */

const REVIERE = [
  {
    id: 'tannental', name: 'Tannental', zeit: 'Letztes Licht', wesen: 'Der Lauerer', wen: 'den Lauerer', art: 'Bigfoot',
    text: 'Er versteckt sich hinter den Tannen und schaut hervor. Drei Wanderer hat er so geholt.', eigen: 'versteck',
    tipp: 'Schieß, sobald er hinter der Tanne hervorschaut. Das zählt doppelt.',
    leben: 6, schlau: 1, tempo: 0.92, mut: 0.2, sinne: 0.8, wirft: false, groesse: 1, lohn: 300,
    fell: ['#2b1b11', '#7d5534'], haut: '#5a4033', auge: '#ffd36b', bau: {},
    himmel: ['#35406e', '#c7667a', '#ffb877'], nebel: '#dd9680', sicht: [16, 118],
    sonne: { a: 0.3, h: 0.2, farbe: '#ffe3a8', r: 0.9985, hof: '#ff9a5a' }, wolke: '#ff9f86', sterne: 0.8,
    licht: ['#ffb271', 1.35, '#a596c4', '#7a5540', 1.0],
    boden: ['#6d7c36', '#a8883f', '#6e4c2d', '#80695f'], gras: ['#4d5a26', '#c4a84e'],
    tanne: { stamm: '#4a2d1e', innen: '#15332f', rand: '#2f5c44', licht: '#7a9450', unten: '#0f2422' },
    laub: { stamm: '#dcd0c0', fleck: '#3a302c', innen: '#96381a', licht: '#f3a63c' }, tot: { stamm: '#6a5344', fleck: '#4a382d' },
    stein: { stein: '#8d7a74', unten: '#4f403e', oben: '#7f8347' }, busch: { innen: '#5b3a1c', licht: '#c97d33' },
    mix: [0.62, 0.34, 0.04], luft: ['blatt', '#f09a35', 1],
    nacht: '#161d36', dunkel: [0.42, 0.95],
  },
  {
    id: 'nebelsee', name: 'Nebelsee', zeit: 'Vor Sonnenaufgang', wesen: 'Der Nebelschrat', wen: 'den Nebelschrat', art: 'Waldmensch',
    text: 'Er steht reglos im Nebel und starrt dich an. Schau nicht weg, sonst steht er näher.', eigen: 'nebel',
    tipp: 'Er bewegt sich nur, wenn du wegschaust. Behalte ihn im Blick und schieß.',
    leben: 9, schlau: 2, tempo: 1, mut: 0.35, sinne: 0.9, wirft: true, groesse: 1.04, lohn: 450,
    fell: ['#2a3131', '#8a958d'], haut: '#4f5653', auge: '#e8f6b0', moos: '#6f8f45', bau: { schlank: 0.84, arme: 1.1, fell: 1.2, dicht: 0.8 },
    himmel: ['#7ba4a8', '#c2d2c4', '#f6e9c6'], nebel: '#cbd5c7', sicht: [5, 66],
    sonne: { a: -0.35, h: 0.26, farbe: '#fffbe6', r: 0.998, hof: '#a08c58' }, wolke: '#ffffff', sterne: 0.15,
    licht: ['#fff0cc', 0.95, '#dfeae4', '#66745a', 0.95],
    boden: ['#5d8049', '#8b9b5b', '#6b6146', '#7c857d'], gras: ['#41603a', '#b9c67c'],
    tanne: { stamm: '#4b3a30', innen: '#1c4040', rand: '#3f7262', licht: '#8fb184', unten: '#16302f' },
    laub: { stamm: '#ece7da', fleck: '#3b3b38', innen: '#6f8433', licht: '#dcd36c' }, tot: { stamm: '#7c786c', fleck: '#5a564c' },
    stein: { stein: '#8f9a94', unten: '#525d59', oben: '#7f9a5b' }, busch: { innen: '#355a3b', licht: '#83a75c' },
    mix: [0.55, 0.38, 0.07], luft: ['pollen', '#fffbe0', 0.7],
    nacht: '#1b2830', dunkel: [0.42, 0.9],
  },
  {
    id: 'schwarzmoor', name: 'Schwarzmoor', zeit: 'Mondnacht', wesen: 'Der Moorschlinger', wen: 'den Moorschlinger', art: 'Skunk Ape',
    text: 'Er taucht im schwarzen Wasser. Siehst du darin zwei Augen, dann weg vom Ufer!', eigen: 'taucher',
    tipp: 'Bleib vom Ufer weg und ziel auf die Augen im Wasser. Das zählt doppelt.',
    leben: 12, schlau: 3, tempo: 1.06, mut: 0.5, sinne: 1, wirft: true, groesse: 1.02, lohn: 650,
    fell: ['#1e140d', '#70402a'], haut: '#46362d', auge: '#b8ff5a', moos: '#5c7a2c', bau: { bauch: 1.16, breit: 1.5, dicht: 0.72, fell: 1.1 },
    himmel: ['#0c1a2b', '#1d4250', '#5a9187'], nebel: '#2c5653', sicht: [6, 78],
    sonne: { a: 0.28, h: 0.36, farbe: '#eef6e2', r: 0.9968, hof: '#6fb8ac', mond: 1 }, wolke: '#3d6e72', sterne: 1,
    licht: ['#b4e0e4', 0.95, '#5b97a0', '#26382c', 1.0],
    boden: ['#33523a', '#55663a', '#26332a', '#46524c'], gras: ['#1f3a2c', '#8a9a4e'],
    tanne: { stamm: '#2b241f', innen: '#0f2a2c', rand: '#22504a', licht: '#4d7d62', unten: '#0a1c1e' },
    laub: { stamm: '#6d7a70', fleck: '#2a302c', innen: '#1f3f2d', licht: '#64864a' }, tot: { stamm: '#59645c', fleck: '#333b36' },
    stein: { stein: '#56645f', unten: '#28322f', oben: '#4d6b3a' }, busch: { innen: '#1b3a2b', licht: '#557a40' },
    mix: [0.34, 0.2, 0.46], luft: ['gluehwurm', '#dcff7a', 1],
    nacht: '#22363f', dunkel: [0.45, 0.95],
  },
  {
    id: 'frostkamm', name: 'Frostkamm', zeit: 'Polarnacht', wesen: 'Der Bleiche', wen: 'den Bleichen', art: 'Yeti',
    text: 'Er legt falsche Spuren und gräbt sich im Schnee ein. Pass auf, wo du hintrittst.', eigen: 'faehrte',
    tipp: 'Hört eine Spur einfach auf, lauert er schon. Mit dem Wärmebild siehst du ihn im Schnee.',
    leben: 16, schlau: 4, tempo: 1.08, mut: 0.6, sinne: 1, wirft: true, groesse: 1.14, lohn: 900,
    fell: ['#8796b0', '#f4f8fc'], haut: '#55678a', auge: '#7fe3ff', bau: { fell: 1.45, dicht: 1.25, breit: 0.95 },
    himmel: ['#2c4a8c', '#908fca', '#ffc9c0'], nebel: '#c6c0de', sicht: [10, 98],
    sonne: { a: -0.3, h: 0.16, farbe: '#fff0e4', r: 0.9986, hof: '#ffb0a8' }, wolke: '#ffd4d4', sterne: 1,
    licht: ['#ffd2c4', 0.75, '#c2cdf4', '#9196bb', 0.86],
    boden: ['#eef2fb', '#d3dcf0', '#b4bfdc', '#767c9b'], gras: ['#9aa5c4', '#e2d9c6'],
    tanne: { stamm: '#3d3138', innen: '#234359', rand: '#dfe7f6', licht: '#ffffff', unten: '#1a3044' },
    laub: { stamm: '#d8d6de', fleck: '#40404c', innen: '#b9c4e0', licht: '#ffffff' }, tot: { stamm: '#6b6472', fleck: '#e4e9f6' },
    stein: { stein: '#7c82a0', unten: '#4a506e', oben: '#f6f8ff' }, busch: { innen: '#8d9cc2', licht: '#ffffff' },
    mix: [0.84, 0.05, 0.11], luft: ['schnee', '#ffffff', 1.6],
    nacht: '#1b2850', dunkel: [0.42, 0.92],
  },
  {
    id: 'blutmond', name: 'Blutmondschlucht', zeit: 'Roter Mond', wesen: 'Der Alpha', wen: 'den Alpha', art: 'Ur-Bigfoot',
    text: 'Drei Meter groß, und er flieht nie. Geht deine Lampe aus, ist er schon bei dir.', eigen: 'jaeger',
    tipp: 'Spar dir den Schuss auf, bis er brüllt. Triffst du ihn dann, taumelt er.',
    leben: 22, schlau: 5, tempo: 1.12, mut: 0.78, sinne: 1.1, wirft: true, groesse: 1.32, lohn: 1500,
    fell: ['#140c0e', '#5c3832'], haut: '#372829', auge: '#ff4a2a', bau: { schulter: 1.12, grau: 0.7, narbe: true, blind: true, fell: 1.05 },
    himmel: ['#190c1f', '#641d2e', '#dc5a34'], nebel: '#6b262a', sicht: [8, 88],
    sonne: { a: 0.26, h: 0.34, farbe: '#ff8a62', r: 0.9952, hof: '#ff4a2a', mond: 1 }, wolke: '#7a2530', sterne: 0.7,
    licht: ['#ff9468', 1.05, '#a04c5c', '#3a1c20', 1.0],
    boden: ['#4a3432', '#6a4236', '#2f2224', '#3d2c30'], gras: ['#2d1d20', '#a4503a'],
    tanne: { stamm: '#1d1416', innen: '#1b1218', rand: '#41232b', licht: '#7d352f', unten: '#120b10' },
    laub: { stamm: '#4a3a3a', fleck: '#1d1416', innen: '#5a1a20', licht: '#c8452f' }, tot: { stamm: '#3d2c2c', fleck: '#1d1416' },
    stein: { stein: '#57403f', unten: '#241a1d', oben: '#6d3a34' }, busch: { innen: '#331a20', licht: '#8a3830' },
    mix: [0.5, 0.16, 0.34], luft: ['asche', '#ff9a4a', 1],
    nacht: '#3a1a22', dunkel: [0.5, 0.85],
  },
  {
    id: 'geisterdorf', name: 'Geisterdorf', zeit: 'Mitternacht', wesen: 'Der Schattenläufer', wen: 'den Schattenläufer', art: 'Nachtwesen',
    text: 'Seit Jahren wohnt hier niemand mehr. Nur er. Wo er hinkommt, gehen die Lichter aus.', eigen: 'licht',
    tipp: 'Er hasst Licht. Fackel, Fotofalle und Blitz blenden ihn. Triff ihn dann, das zählt doppelt.',
    leben: 26, schlau: 5, tempo: 1.14, mut: 0.72, sinne: 1.15, wirft: false, groesse: 1.2, lohn: 2200,
    fell: ['#0c0c10', '#32323c'], haut: '#8f9299', auge: '#f4f8ff', bau: { schlank: 0.8, arme: 1.2, fell: 0.75, dicht: 1.15 },
    himmel: ['#0a1224', '#1f3352', '#4a6a8c'], nebel: '#2c405a', sicht: [8, 82],
    sonne: { a: 0.3, h: 0.34, farbe: '#e4ecf8', r: 0.9962, hof: '#6a86b0', mond: 1 }, wolke: '#2c4260', sterne: 1.2,
    licht: ['#b8cdea', 1.1, '#6a86ac', '#2a3644', 1.05],
    boden: ['#3a4038', '#55523f', '#2a2a26', '#454a48'], gras: ['#2a3328', '#8a8a5a'],
    tanne: { stamm: '#241f1c', innen: '#0f1c1f', rand: '#1f3a3a', licht: '#3f5f58', unten: '#0a1416' },
    laub: { stamm: '#5c5850', fleck: '#24221f', innen: '#3a3424', licht: '#7d7444' }, tot: { stamm: '#55504a', fleck: '#2a2724' },
    stein: { stein: '#5d6268', unten: '#2c3035', oben: '#4f5a48' }, busch: { innen: '#232d24', licht: '#5a6a44' },
    mix: [0.3, 0.26, 0.44], luft: ['pollen', '#c9d6e8', 0.6],
    nacht: '#182840', dunkel: [0.4, 0.9],
  },
];

const ZELLE = 2, UM = 24, WASSER = -3;
const LAGER = { x: 78, z: 0, huette: [90, -7], kiste: [82.5, 3.6], feuer: [80, -3.6], schild: [74.5, 5.2], start: [73.5, 0.6] };

/* Berge, Wasser und Wege sind immer gleich und werden nur einmal ausgerechnet */
const GITTER = new Map();

function baueGelaende(revier, seed) {
  const K = KARTEN[revier.id], zu = wuerfel(seed), r1 = rauschen(K.same + 1), r2 = rauschen(K.same + 2), r3 = rauschen(K.same + 3);
  const w = { revier, karte: K, seed, zu, r1, r2, r3, hindernisse: new Map(), wasser: K.wasser, eis: K.eis || [], glut: K.glut || [] };
  const drehung = (h, lx, lz) => [h.x + lx * h.c + lz * h.s, h.z - lx * h.s + lz * h.c];

  /* ---------- Form der Karte ---------- */
  const strecke = (ax, az, bx, bz, x, z) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? klemm(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  /* Abstand zum Rand: unter 0 ist man drin, über 0 draußen */
  const aussen = w.aussen = (x, z) => { let m = 1e9; for (const g of K.gebiet) { const d = strecke(g[0], g[1], g[2], g[3], x, z) - g[4]; if (d < m) m = d; } return m; };
  const zug = (p, x, z) => { let m = 1e9; for (let i = 1; i < p.length; i++) { const d = strecke(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], x, z); if (d < m) m = d; } return m; };
  const gerade = f => Math.floor(f / ZELLE) * ZELLE, werte = i => K.gebiet.flatMap(g => [g[i] - g[4], g[i + 2] - g[4], g[i] + g[4], g[i + 2] + g[4]]);
  const X0 = w.x0 = gerade(Math.min(...werte(0)) - UM), Z0 = w.z0 = gerade(Math.min(...werte(1)) - UM);
  const NX = w.nx = Math.ceil((Math.max(...werte(0)) + UM - X0) / ZELLE), NZ = w.nz = Math.ceil((Math.max(...werte(1)) + UM - Z0) / ZELLE);
  w.breite = NX * ZELLE; w.tiefe = NZ * ZELLE;

  /* ---------- Höhen ---------- */
  const grundform = (x, z) => { let h = r1(x / 46, z / 46) * K.berge[0] + r2(x / 19, z / 19) * K.berge[1] + r3(x / 7, z / 7) * 0.28; for (const [hx, hz, r, hh] of K.huegel) h += hh * glatt(r, 0, Math.hypot(x - hx, z - hz)); return Math.max(h, WASSER + 1.2); };
  const orte = w.orte = K.orte.map(o => ({ ...o, ...ORTFORM[o.art], h: grundform(o.x, o.z) })), vonOrt_ = (o, lx, lz) => [o.x + lx * Math.cos(o.w) + lz * Math.sin(o.w), o.z - lx * Math.sin(o.w) + lz * Math.cos(o.w)];
  /* Häuser, in denen man sich verschanzen kann: die Jagdhütte am Lager und die Häuser an den Orten */
  const haeuser = w.haeuser = [{ ...HAUSFORM, x: LAGER.huette[0], z: LAGER.huette[1], w: -Math.PI / 2 + 0.25, kiste: null, grund: 1.2, name: 'Jagdhütte' }];
  for (const o of orte) if (o.haus) { const f = { ...HAUSFORM, ...o.haus }, [x, z] = vonOrt_(o, f.lx || 0, f.lz || 0); haeuser.push({ ...f, x, z, w: o.w, grund: o.h, ort: o }); }
  haeuser.forEach((h, i) => { h.id = i; h.c = Math.cos(h.w); h.s = Math.sin(h.w); h.um = Math.hypot(h.hx, h.hz); h.bretter = 4; h.licht = true; h.lokal = (x, z) => { const dx = x - h.x, dz = z - h.z; return [dx * h.c - dz * h.s, dx * h.s + dz * h.c]; }; h.innen = (x, z, mehr = 0) => { const [lx, lz] = h.lokal(x, z); return Math.abs(lx) < h.hx + mehr && Math.abs(lz) < h.hz + mehr; }; });
  w.imHaus = (x, z) => { for (const h of haeuser) if (Math.abs(x - h.x) < 6 && Math.abs(z - h.z) < 6 && h.innen(x, z)) return h; return null; };
  const roh = (x, z) => {
    let h = grundform(x, z);
    for (const o of orte) if (o.flach) h = misch(h, o.h, glatt(o.r * 1.3, o.r * 0.75, Math.hypot(x - o.x, z - o.z)));
    h = misch(h, 1.2, glatt(26, 9, Math.hypot(x - 80, (z + 1) * 1.05)));
    h = misch(h, 1.0 + r3(x / 9, z / 9) * 0.15, glatt(15, 5, Math.hypot(x - 60, z)) * 0.92);
    for (const q of haeuser) if (q.eben !== 0) h = misch(h, q.grund, glatt(q.um + 4.5, q.um + 0.6, Math.hypot(x - q.x, z - q.z)));
    for (const [wx, wz, wr] of K.wasser) {
      const d = Math.hypot(x - wx, z - wz) + r3(x / 6 + 9, z / 6) * 2;
      h = misch(h, WASSER + 0.55, glatt(wr + 9, wr + 0.4, d)); h = misch(h, WASSER - 2.4, glatt(wr * 1.04, Math.max(wr * 0.55, wr - 9), d));
    }
    for (const [wx, wz, wr] of K.flach || []) h = misch(h, WASSER - 0.42, glatt(wr * 1.25, wr * 0.7, Math.hypot(x - wx, z - wz) + r3(x / 6, z / 6) * 2));
    if (K.bach) { const d = zug(K.bach.punkte, x, z) + r3(x / 8, z / 8) * 0.8, b = K.bach.breite; h = misch(h, WASSER + 0.5, glatt(b * 5.5, b * 1.5, d)); h = misch(h, WASSER - 0.6, glatt(b * 1.35, b * 0.55, d)); }
    for (const [ix, iz, r] of K.inseln || []) h = Math.max(h, misch(WASSER - 2.4, WASSER + 1.5 + r3(x / 5, z / 5) * 0.4, glatt(r * 1.25, r * 0.55, Math.hypot(x - ix, z - iz))));
    for (const [ex, ez, r] of K.eis || []) h = misch(h, WASSER + 1.4, glatt(r * 1.32, r * 0.98, Math.hypot(x - ex, z - ez) + r3(x / 7, z / 7) * 1.6));
    return h + glatt(K.rand[1], K.rand[2], aussen(x, z) + r3(x / 5 + 3, z / 5) * 1.6) * K.rand[0] * (1 + r2(x / 26, z / 26) * 0.22);
  };
  let G = GITTER.get(revier.id); const neu = !G; if (neu) GITTER.set(revier.id, G = { H: new Float32Array((NX + 1) * (NZ + 1)), W: new Float32Array((NX + 1) * (NZ + 1)), da: new Uint8Array(NX * NZ), flaeche: 0 });
  const H = w.H = G.H, W = G.W;
  if (neu) for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const x = X0 + i * ZELLE, z = Z0 + j * ZELLE; H[j * (NX + 1) + i] = roh(x, z); let m = 60; for (const p of K.wege) m = Math.min(m, zug(p, x, z)); W[j * (NX + 1) + i] = m; }
  /* Höhe des Bodens, auch unter Stegen */
  const grund = w.grund = (x, z) => {
    const fx = klemm((x - X0) / ZELLE, 0, NX - 0.001), fz = klemm((z - Z0) / ZELLE, 0, NZ - 0.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * (NX + 1) + i, b = H[k + 1], c = H[k + NX + 1], d = H[k + NX + 2];
    return u + v < 1 ? H[k] + u * (b - H[k]) + v * (c - H[k]) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
  };
  /* Bretterwege und Brücken liegen über dem Wasser. Die Karte STEGE merkt sich, wo überhaupt einer in der Nähe ist. */
  const da = G.da, stege = w.stege = K.stege.map(([ax, az, bx, bz, br, gel]) => {
    const l = Math.hypot(bx - ax, bz - az), s = { ax, az, bx, bz, breite: br, gel, l, ex: (bx - ax) / l, ez: (bz - az) / l, ya: Math.max(grund(ax, az) + 0.06, WASSER + 0.5), yb: Math.max(grund(bx, bz) + 0.06, WASSER + 0.5) };
    if (neu) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (strecke(ax, az, bx, bz, X0 + (i + 0.5) * ZELLE, Z0 + (j + 0.5) * ZELLE) < br * 0.75 + 2) da[j * NX + i] = 1; return s;
  });
  const aufSteg = (x, z, mehr = 0) => { for (const s of stege) { const dx = x - s.ax, dz = z - s.az, u = dx * s.ex + dz * s.ez, v = dx * s.ez - dz * s.ex; if (u >= -mehr && u <= s.l + mehr && Math.abs(v) <= s.breite / 2 + mehr) return s.ya + (s.yb - s.ya) * klemm(u / s.l, 0, 1); } return null; };
  w.aufSteg = aufSteg;
  const hoehe = w.hoehe = (x, z) => {
    const h = grund(x, z), i = ((x - X0) / ZELLE) | 0, j = ((z - Z0) / ZELLE) | 0;
    if (i >= 0 && j >= 0 && i < NX && j < NZ && da[j * NX + i]) { const y = aufSteg(x, z); if (y !== null && y > h) return y; } return h;
  };
  w.neigung = (x, z, v = {}) => {
    if (aufSteg(x, z) !== null) { v.x = v.z = 0; v.y = 1; return v; }
    const a = grund(x - 0.8, z) - grund(x + 0.8, z), b = grund(x, z - 0.8) - grund(x, z + 0.8), l = Math.hypot(a, 1.6, b);
    v.x = a / l; v.y = 1.6 / l; v.z = b / l; return v;
  };
  w.tief = (x, z) => Math.max(0, WASSER - hoehe(x, z));
  w.wege = K.wege;
  const wegAbstand = w.wegAbstand = (x, z) => {
    const fx = klemm((x - X0) / ZELLE, 0, NX - 0.001), fz = klemm((z - Z0) / ZELLE, 0, NZ - 0.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * (NX + 1) + i;
    return misch(misch(W[k], W[k + 1], u), misch(W[k + NX + 1], W[k + NX + 2], u), v);
  };

  /* ---------- Hindernisse: runde Dinge und Kästen, in Fächern von 4 m ---------- */
  const liste = w.liste = { tanneA: [], tanneB: [], laub: [], tot: [], stein: [], busch: [], stamm: [], stumpf: [], schilf: [] };
  const schluessel = (x, z) => ((x / 4) | 0) * 1000 + ((z / 4) | 0);
  const eintragen = (o, r) => {
    const n = Math.max(0, Math.ceil((r - 1) / 4)); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const k = schluessel(o.x + 500 + a * 4, o.z + 500 + b * 4), l = w.hindernisse.get(k); if (l) l.push(o); else w.hindernisse.set(k, [o]); }
  };
  const hindernis = (x, z, r, hoch, typ = '', s = 1, ry = 0) => eintragen({ x, z, r, hoch, typ, s, ry, y: hoehe(x, z) }, r);
  const block = (x, z, hx, hz, ry, hoch, y = hoehe(x, z)) => { const o = { x, z, r: 0, hx, hz, c: Math.cos(ry), e: Math.sin(ry), hoch, typ: 'block', s: 1, ry, y }; eintragen(o, Math.hypot(hx, hz)); return o; };
  const nahe = (x, z, fn) => {
    const X = ((x + 500) / 4) | 0, Z = ((z + 500) / 4) | 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = w.hindernisse.get((X + a) * 1000 + Z + b); if (l) for (const o of l) if (fn(o)) return true; }
    return false;
  };
  w.kisten = [LAGER.kiste];
  /* Dreht einen Punkt mit dem Ort mit */
  const vonOrt = w.vonOrt = (o, lx, lz) => [o.x + lx * Math.cos(o.w) + lz * Math.sin(o.w), o.z - lx * Math.sin(o.w) + lz * Math.cos(o.w)];
  for (const o of orte) {
    o.y = o.flach ? o.h : hoehe(o.x, o.z);
    for (const t of o.teile) { const [x, z] = vonOrt(o, t[1], t[2]); if (t[0] === 'b') block(x, z, t[3], t[4], o.w + t[5], t[6], o.flach || !o.r ? o.y : hoehe(x, z)); else hindernis(x, z, t[3], t[4]); }
    if (o.kiste) { const p = vonOrt(o, ...o.kiste); w.kisten.push(p); hindernis(p[0], p[1], 0.6, 0.8); }
  }

  /* Wände, Tür und Fenster der Häuser. Wand 0 ist vorn (+z), dann rechts, hinten, links. Unter den Fenstern steht nur eine Brüstung:
     Man sieht und schießt darüber hinweg, hindurchgehen kann niemand. Die Tür ist ein Hindernis, das es nur gibt, solange sie zu ist. */
  for (const h of haeuser) {
    h.y = h.eben === 0 ? hoehe(h.x, h.z) : h.grund; h.waende = []; h.fenster = [];
    for (let k = 0; k < 4; k++) {
      const lang = k % 2 ? h.hz : h.hx, fest = (k % 2 ? h.hx : h.hz) * (k === 0 || k === 1 ? 1 : -1), ort = (m, raus = 0) => (k % 2 ? drehung(h, fest + Math.sign(fest) * raus, m) : drehung(h, m, fest + Math.sign(fest) * raus));
      const stueck = (a, b, hoch, art) => { if (b - a < 0.05) return null; const [x, z] = ort((a + b) / 2), halb = (b - a) / 2; h.waende.push({ k, a, b, art }); return block(x, z, k % 2 ? 0.15 : halb, k % 2 ? halb : 0.15, h.w, hoch, h.y); };
      const luecken = [...(h.tuer[0] === k ? [[h.tuer[1], h.tuer[2], 'tuer']] : []), ...h.fenster_.filter(f => f[0] === k).map(f => [f[1], f[2], 'fenster'])].sort((a, b) => a[0] - b[0]); let von = -lang - 0.15;
      for (const [m, breit, art] of luecken) {
        stueck(von, m - breit / 2, h.hoch, 'wand'); von = m + breit / 2; const [x, z] = ort(m), [ax, az] = ort(m, art === 'tuer' ? 1.3 : 1.05), [ix, iz] = ort(m, -1.25);
        if (art === 'tuer') { h.tuer_ = h.tuer; h.tuer = { x, z, ax, az, ix, iz, k, m, breit, zu: false, hp: 0, kaputt: false, block: stueck(m - breit / 2, m + breit / 2, h.hoch, 'tuer') }; h.tuer.block.aus = true; }
        else h.fenster.push({ x, z, ax, az, ix, iz, k, m, breit, zu: false, hp: 0, block: stueck(m - breit / 2, m + breit / 2, 1.02, 'fenster') });
      }
      stueck(von, lang + 0.15, h.hoch, 'wand');
    }
    /* Der Schrank steht an der Rückwand. Wer sich darin versteckt, steht für das Spiel direkt davor (vor). */
    { const lx = 0.3, lz = -h.hz + 0.5, [x, z] = drehung(h, lx, lz); h.schrank = { lx, lz, x, z, vor: drehung(h, lx, lz + 0.85), wer: -1, gesehen: false }; block(x, z, 0.52, 0.32, h.w, 2, h.y); }
    /* Führt außen um das Haus herum: der nächste Punkt auf dem Weg zum Ziel */
    const durch = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5); for (let i = 1; i < n; i++) if (h.innen(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, 0.75)) return true; return false; };
    h.ecken = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => drehung(h, a * (h.hx + 1.5), b * (h.hz + 1.5)));
    h.weg = (x, z, zx, zz) => {
      if (!durch(x, z, zx, zz)) return [zx, zz]; let best = null, bw = 1e9;
      for (const e of h.ecken) { if (Math.hypot(e[0] - x, e[1] - z) < 0.8 || durch(x, z, e[0], e[1])) continue; const l = Math.hypot(e[0] - x, e[1] - z) + Math.hypot(e[0] - zx, e[1] - zz) + (durch(e[0], e[1], zx, zz) ? 7 : 0); if (l < bw) { bw = l; best = e; } }
      return best || [zx, zz];
    };
    if (h.kiste) { const p = drehung(h, ...h.kiste); w.kisten.push(p); hindernis(p[0], p[1], 0.55, 0.8); }
  }
  const hausNah = (x, z, mehr) => haeuser.some(h => Math.abs(x - h.x) < 9 && Math.abs(z - h.z) < 9 && h.innen(x, z, mehr));

  /* ---------- Bäume verteilen ---------- */
  const amOrt = (x, z, mehr) => orte.some(o => o.r && Math.hypot(x - o.x, z - o.z) < o.r + mehr);
  const frei = (x, z, extra = 0) =>
    Math.hypot(x - 82, z + 1) > 14 + extra && Math.hypot(x - 62, z) > 10.5 + extra && wegAbstand(x, z) > (K.strasse || 2) && grund(x, z) > WASSER + 0.35 && !amOrt(x, z, extra) && aufSteg(x, z, 1.5) === null && !w.eis.some(e => Math.hypot(x - e[0], z - e[1]) < e[2] + 1) && !hausNah(x, z, 1.6);
  const drauf = (typ, x, z, s, r, hoch) => {
    const ry = zu() * TAU; liste[typ].push({ x, z, s, ry, t: 0.84 + zu() * 0.28 });
    /* Büsche und liegende Stämme halten niemanden auf (r = -1), verdecken aber die Sicht */
    hindernis(x, z, r ? r * s : -1, hoch, typ, s, ry);
  };
  if (neu) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (aussen(X0 + (i + 0.5) * ZELLE, Z0 + (j + 0.5) * ZELLE) < 0) G.flaeche += ZELLE * ZELLE;
  const flaeche = w.flaeche = G.flaeche;
  const innen = w.innen = (wahl, bis) => { for (let i = 0; i < 200; i++) { const x = X0 + wahl() * w.breite, z = Z0 + wahl() * w.tiefe; if (aussen(x, z) < bis) return [x, z]; } return [0, 0]; };
  const steil = K.rand[2] - K.rand[1] < 16, saum = steil ? K.rand[1] - 1 : 12, ziel = flaeche * K.dichte; let n = 0;
  for (let v = 0; v < ziel * 14 && n < ziel; v++) {
    const [x, z] = innen(zu, saum); let dicht = r2(x / 24 + 40, z / 24) > -0.12 || (!steil && aussen(x, z) > -7) ? 0.62 : 0.08;
    for (const [zx, zz, r, f] of K.wald) if (Math.hypot(x - zx, z - zz) < r) dicht = Math.max(dicht, 0.35) * f;
    if (zu() > dicht || !frei(x, z) || nahe(x, z, o => Math.hypot(o.x - x, o.z - z) < 2.5 + (o.r > 1 ? o.r : 0))) continue;
    const q = zu(), m = revier.mix, typ = q < m[0] ? (zu() < 0.5 ? 'tanneA' : 'tanneB') : q < m[0] + m[1] ? 'laub' : 'tot';
    drauf(typ, x, z, (typ === 'laub' ? 0.95 : 0.86) + zu() * 0.62, 0.36, 1);
    n++;
  }
  /* Rahmen für das Menübild: zwei Gruppen links und rechts der Lichtung */
  for (const [x, z, s] of [[50, -11, 1.5], [47, -8.5, 1.2], [52, 12, 1.45], [48, 10, 1.7], [56, -13, 1.25], [44, 4, 1.05], [43, -3.5, 1.2]]) drauf('tanne' + (zu() < 0.5 ? 'A' : 'B'), x, z, s, 0.36, 1);
  /* Was zu einzelnen Orten gehört: Stümpfe, tote Bäume im Wasser, Schilf an den Ufern */
  for (const o of orte) {
    if (o.art === 'kahlschlag') for (let i = 0; i < 46; i++) { const a = zu() * TAU, r = Math.sqrt(zu()) * 26, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; if (aussen(x, z) < -2 && !nahe(x, z, q => Math.hypot(q.x - x, q.z - z) < 1.6 + (q.hx || 0))) drauf('stumpf', x, z, 0.8 + zu() * 0.6, 0.42, 0); }
    if (o.art === 'ertrunken') for (let i = 0; i < 26; i++) { const a = zu() * TAU, r = Math.sqrt(zu()) * 22, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; if (grund(x, z) > WASSER - 1.4 && !nahe(x, z, q => Math.hypot(q.x - x, q.z - z) < 2.4)) drauf('tot', x, z, 0.8 + zu() * 0.5, 0.36, 1); }
  }
  const mehr = Math.sqrt(flaeche / 34000);
  for (const [typ, anz, s0, s1, r] of [['stein', 95 * mehr * (steil ? 1.7 : 1), 0.4, 1.5, 0.85], ['busch', 170 * mehr, 0.6, 0.8, 0], ['stamm', 16 * mehr, 0.8, 0.5, 0]]) for (let i = 0; i < anz; i++) {
    const [x, z] = innen(zu, steil ? K.rand[1] + 1 : 6); if (frei(x, z, -3) && !(x > 58 && x < 88 && Math.abs(z) < 7) && !nahe(x, z, o => Math.hypot(o.x - x, o.z - z) < 1.4 + (o.r > 1 ? o.r : 0) + (o.hx ? Math.max(o.hx, o.hz) : 0))) drauf(typ, x, z, s0 + zu() * s1, r, 0);
  }
  if (revier.id === 'schwarzmoor' || revier.id === 'nebelsee') for (const [wx, wz, wr] of [...K.wasser, ...(K.flach || [])]) for (let i = 0; i < wr * 1.5; i++) {
    const a = zu() * TAU; for (let r = wr * 0.6; r < wr + 5; r += 0.5) { const x = wx + Math.cos(a) * r, z = wz + Math.sin(a) * r, h = grund(x, z); if (h > WASSER - 0.35) { if (h < WASSER + 0.5 && aufSteg(x, z, 1.4) === null) liste.schilf.push({ x, z, s: 0.8 + zu() * 0.6, ry: zu() * TAU, t: 0.84 + zu() * 0.28 }); break; } }
  }
  for (const [x, z, r, h] of [[...LAGER.feuer, 0.9, 0.5], [...LAGER.kiste, 0.7, 0.8], [...LAGER.schild, 0.5, 2]]) hindernis(x, z, r, h);
  w.tannen = [...liste.tanneA, ...liste.tanneB];

  /* ---------- Anstoßen, Treffen, Sehen ---------- */
  /* Schiebt einen Kreis aus Bäumen, Mauern und dem Rand heraus */
  w.stossen = (p, r) => {
    nahe(p.x, p.z, o => {
      if (o.aus) return false; const dx = p.x - o.x, dz = p.z - o.z;
      if (o.typ === 'block') {
        let lx = dx * o.c - dz * o.e, lz = dx * o.e + dz * o.c; const ux = o.hx + r - Math.abs(lx), uz = o.hz + r - Math.abs(lz); if (ux <= 0 || uz <= 0) return false;
        if (ux < uz) lx = (lx < 0 ? -1 : 1) * (o.hx + r); else lz = (lz < 0 ? -1 : 1) * (o.hz + r); p.x = o.x + lx * o.c + lz * o.e; p.z = o.z - lx * o.e + lz * o.c; return false;
      }
      const d = Math.hypot(dx, dz), m = r + o.r; if (d < m && d > 0.001) { p.x = o.x + (dx / d) * m; p.z = o.z + (dz / d) * m; }
      return false;
    });
    let b = null, bd = 1e9; for (const g of K.gebiet) { const d = strecke(g[0], g[1], g[2], g[3], p.x, p.z) - g[4]; if (d < bd) { bd = d; b = g; } }
    if (bd > 0) { const [ax, az, bx, bz, R] = b, dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? klemm(((p.x - ax) * dx + (p.z - az) * dz) / l, 0, 1) : 0, mx = ax + dx * t, mz = az + dz * t, f = R / (bd + R); p.x = mx + (p.x - mx) * f; p.z = mz + (p.z - mz) * f; }
    return p;
  };
  /* Was steckt an diesem Punkt? 0 = Luft, 1 = Zweige (verdecken nur), 2 = Holz oder Stein (hält Pfeile auf) */
  const masse = (o, x, y, z) => {
    if (o.typ === 'block') { if (o.aus || y > o.y + o.hoch || y < o.y - 1) return 0; const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.c - dz * o.e) < o.hx && Math.abs(dx * o.e + dz * o.c) < o.hz ? 2 : 0; }
    const d = Math.hypot(o.x - x, o.z - z), h = (y - o.y) / o.s, q = d / o.s;
    if (o.typ === 'stein') return q * q + ((h - 0.2) / 0.76) ** 2 < 1 ? 2 : 0;
    if (o.typ === 'stumpf') return q < 0.4 && h < 0.7 ? 2 : 0;
    if (o.typ === 'busch') return (q / 0.8) ** 2 + ((h - 0.4) / 0.65) ** 2 < 1 ? 1 : 0;
    if (o.typ === 'stamm') { const c = Math.cos(o.ry), e = Math.sin(o.ry), lx = x - o.x, lz = z - o.z; return Math.abs(lx * c - lz * e) < 2.5 * o.s && Math.hypot((lx * e + lz * c) / o.s, h - 0.27) < 0.44 ? 2 : 0; }
    if (d < o.r * 0.9 && y - o.y < (o.typ ? 9 : o.hoch)) return 2;
    if (o.typ[0] === 't' && o.typ !== 'tot') return h > 1.15 && q < 2 * (1 - (h - 1.15) / 9.2) ? 1 : 0;
    if (o.typ === 'laub') return (q / 1.8) ** 2 + ((h - 5.3) / 1.6) ** 2 < 1 ? 1 : 0;
    return 0;
  };
  w.trifftBaum = (x, y, z) => nahe(x, z, o => masse(o, x, y, z) === 2);
  /* Freie Sicht in 3D: weder Hügel noch Felsen, Stämme oder Zweige dazwischen */
  w.freieSicht = (a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz), n = Math.ceil(l / 0.35);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t;
      if (y < Math.max(hoehe(x, z) + 0.04, WASSER)) return false;
      if (l * (1 - t) > 0.6 && nahe(x, z, o => masse(o, x, y, z) > 0)) return false;
    }
    return true;
  };

  /* ---------- Freie Plätze und Umwege ---------- */
  const wegpunkte = K.wege.flat();
  const passt = (x, z, rand) => aussen(x, z) < -rand && !hausNah(x, z, 1) && Math.hypot(x - 80, z) > 24 && hoehe(x, z) > WASSER + 0.2 && !nahe(x, z, o => (o.typ === 'block' ? Math.hypot(o.x - x, o.z - z) < Math.max(o.hx, o.hz) + 1 : Math.hypot(o.x - x, o.z - z) < o.r + 1));
  w.freierPunkt = (wahl, cx, cz, von, bis, rand = steil ? 8 : 15) => {
    for (let i = 0; i < 60; i++) { const a = wahl() * TAU, d = misch(von, bis, wahl()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (passt(x, z, rand)) return { x, z }; }
    /* Nichts gefunden: ein Platz am Weg, möglichst in der Nähe */
    const l = wegpunkte.map(([x, z]) => [Math.hypot(x - cx, z - cz), x, z]).sort((a, b) => a[0] - b[0]);
    for (const [, x, z] of l) for (let i = 0; i < 8; i++) { const a = wahl() * TAU, d = wahl() * 9, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (passt(px, pz, 4)) return { x: px, z: pz }; }
    return { x: 40, z: 4 };
  };
  /* Irgendwo auf der Karte, aber nicht zu weit weg von einem Weg */
  w.irgendwo = (wahl, bis = 26) => { const p = wegpunkte[1 + Math.floor(wahl() * (wegpunkte.length - 1))]; return w.freierPunkt(wahl, p[0], p[1], 5, bis); };
  /* Führt um Ecken: Liegt der Rand im Weg, geht es über die Endpunkte der Kapseln. Liefert den nächsten Punkt, den man gerade erreicht. */
  const knoten = [], nr = (x, z) => { let i = knoten.findIndex(k => k[0] === x && k[1] === z); if (i < 0) i = knoten.push([x, z]) - 1; return i; }, kanten = K.gebiet.map(g => [nr(g[0], g[1]), nr(g[2], g[3])]);
  const weit = knoten.map((a, i) => knoten.map((b, j) => (i === j ? 0 : 1e9))), dann = knoten.map(() => knoten.map((_, j) => j));
  for (const [a, b] of kanten) weit[a][b] = weit[b][a] = Math.hypot(knoten[a][0] - knoten[b][0], knoten[a][1] - knoten[b][1]);
  for (let k = 0; k < knoten.length; k++) for (let i = 0; i < knoten.length; i++) for (let j = 0; j < knoten.length; j++) if (weit[i][k] + weit[k][j] < weit[i][j]) { weit[i][j] = weit[i][k] + weit[k][j]; dann[i][j] = dann[i][k]; }
  const offen = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4); for (let i = 1; i < n; i++) if (aussen(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n) > -1.5) return false; return true; };
  const inKapsel = (x, z) => { let b = 0, bd = 1e9; K.gebiet.forEach((g, i) => { const d = strecke(g[0], g[1], g[2], g[3], x, z) - g[4]; if (d < bd) { bd = d; b = i; } }); return kanten[b]; };
  w.umweg = (x, z, zx, zz) => {
    if (offen(x, z, zx, zz)) return [zx, zz];
    let best = null, bw = 1e9; for (const a of inKapsel(x, z)) for (const b of inKapsel(zx, zz)) { const l = Math.hypot(knoten[a][0] - x, knoten[a][1] - z) + weit[a][b] + Math.hypot(knoten[b][0] - zx, knoten[b][1] - zz); if (l < bw) { bw = l; best = [a, b]; } }
    let [a, b] = best, punkt = knoten[a]; for (let i = 0; i < 12 && a !== b; i++) { a = dann[a][b]; if (!offen(x, z, ...knoten[a])) break; punkt = knoten[a]; }
    return Math.hypot(punkt[0] - x, punkt[1] - z) < 3 ? (a === b ? [zx, zz] : knoten[dann[a][b]]) : punkt;
  };
  /* An welchem Ort ist man gerade? */
  w.ortBei = (x, z) => orte.find(o => o.name && Math.hypot(x - o.x, z - o.z) < Math.max(o.r, 9) + 5);

  /* Was die anderen zurückgelassen haben: ein Zelt und Warnschilder */
  const zelt = w.irgendwo(zu, 16);
  w.zelt = { ...zelt, w: zu() * TAU }; hindernis(zelt.x, zelt.z, 1.2, 1.3);
  w.warnungen = ['KEHR UM', 'ER HÖRT DICH', 'NICHT RENNEN', 'ZU SPÄT', 'SCHAU NICHT HIN', 'DREH DICH UM', 'ER WAR HIER'].map((text, i) => {
    const p = i ? w.irgendwo(zu, 12) : { x: 49.5, z: 3.4 }; hindernis(p.x, p.z, 0.25, 1.7);
    return { text, x: p.x, z: p.z, w: Math.atan2(74 - p.x, -p.z) + (zu() - 0.5) * 0.7 };
  });
  return w;
}
