'use strict';
/* Bigfoot-Jagd – die fünf Reviere und das Gelände: Höhen, Bäume, Hindernisse, freie Sicht.
   Ohne Bild, damit Spiel und Spielserver aus derselben Zahl (seed) denselben Wald bauen. Westen ist -x, Norden ist -z. */

const REVIERE = [
  {
    id: 'tannental', name: 'Tannental', zeit: 'Letztes Licht', wesen: 'Der Lauerer', wen: 'den Lauerer', art: 'Bigfoot',
    text: 'Er versteckt sich hinter den Tannen und schaut hervor. Drei Wanderer hat er so geholt.', eigen: 'versteck',
    tipp: 'Schieß, sobald er hinter der Tanne hervorschaut. Das zählt doppelt.',
    leben: 4, tempo: 0.92, mut: 0.2, sinne: 0.8, wirft: false, groesse: 1, lohn: 300,
    fell: ['#3b2213', '#a56a3a'], haut: '#6a4c3a', auge: '#ffd36b',
    himmel: ['#35406e', '#c7667a', '#ffb877'], nebel: '#dd9680', sicht: [16, 118],
    sonne: { a: 0.3, h: 0.2, farbe: '#ffe3a8', r: 0.9985, hof: '#ff9a5a' }, wolke: '#ff9f86', sterne: 0.8,
    licht: ['#ffb271', 1.35, '#a596c4', '#7a5540', 1.0],
    boden: ['#6d7c36', '#a8883f', '#6e4c2d', '#80695f'], gras: ['#4d5a26', '#c4a84e'],
    tanne: { stamm: '#4a2d1e', innen: '#15332f', rand: '#2f5c44', licht: '#7a9450', unten: '#0f2422' },
    laub: { stamm: '#dcd0c0', fleck: '#3a302c', innen: '#96381a', licht: '#f3a63c' }, tot: { stamm: '#6a5344', fleck: '#4a382d' },
    stein: { stein: '#8d7a74', unten: '#4f403e', oben: '#7f8347' }, busch: { innen: '#5b3a1c', licht: '#c97d33' },
    mix: [0.62, 0.34, 0.04], anzahl: 560, wasser: [], luft: ['blatt', '#f09a35', 1],
    nacht: '#161d36', dunkel: [0.42, 0.95],
  },
  {
    id: 'nebelsee', name: 'Nebelsee', zeit: 'Vor Sonnenaufgang', wesen: 'Der Nebelschrat', wen: 'den Nebelschrat', art: 'Waldmensch',
    text: 'Er steht reglos im Nebel und starrt dich an. Schau nicht weg, sonst steht er näher.', eigen: 'nebel',
    tipp: 'Er bewegt sich nur, wenn du wegschaust. Behalte ihn im Blick und schieß.',
    leben: 5, tempo: 1, mut: 0.35, sinne: 0.9, wirft: true, groesse: 1.04, lohn: 450,
    fell: ['#30393a', '#8d9a92'], haut: '#59605c', auge: '#e8f6b0', moos: '#6f8f45',
    himmel: ['#7ba4a8', '#c2d2c4', '#f6e9c6'], nebel: '#cbd5c7', sicht: [5, 66],
    sonne: { a: -0.35, h: 0.26, farbe: '#fffbe6', r: 0.998, hof: '#a08c58' }, wolke: '#ffffff', sterne: 0.15,
    licht: ['#fff0cc', 0.95, '#dfeae4', '#66745a', 0.95],
    boden: ['#5d8049', '#8b9b5b', '#6b6146', '#7c857d'], gras: ['#41603a', '#b9c67c'],
    tanne: { stamm: '#4b3a30', innen: '#1c4040', rand: '#3f7262', licht: '#8fb184', unten: '#16302f' },
    laub: { stamm: '#ece7da', fleck: '#3b3b38', innen: '#6f8433', licht: '#dcd36c' }, tot: { stamm: '#7c786c', fleck: '#5a564c' },
    stein: { stein: '#8f9a94', unten: '#525d59', oben: '#7f9a5b' }, busch: { innen: '#355a3b', licht: '#83a75c' },
    mix: [0.55, 0.38, 0.07], anzahl: 520, wasser: [[-14, 14, 27], [30, -48, 11]], luft: ['pollen', '#fffbe0', 0.7],
    nacht: '#1b2830', dunkel: [0.42, 0.9],
  },
  {
    id: 'schwarzmoor', name: 'Schwarzmoor', zeit: 'Mondnacht', wesen: 'Der Moorschlinger', wen: 'den Moorschlinger', art: 'Skunk Ape',
    text: 'Er taucht im schwarzen Wasser. Siehst du darin zwei Augen, dann weg vom Ufer!', eigen: 'taucher',
    tipp: 'Bleib vom Ufer weg und ziel auf die Augen im Wasser. Das zählt doppelt.',
    leben: 7, tempo: 1.06, mut: 0.5, sinne: 1, wirft: true, groesse: 1.02, lohn: 650,
    fell: ['#2a1a10', '#b0552a'], haut: '#4d3b31', auge: '#b8ff5a', moos: '#5c7a2c',
    himmel: ['#0c1a2b', '#1d4250', '#5a9187'], nebel: '#2c5653', sicht: [6, 78],
    sonne: { a: 0.28, h: 0.36, farbe: '#eef6e2', r: 0.9968, hof: '#6fb8ac', mond: 1 }, wolke: '#3d6e72', sterne: 1,
    licht: ['#b4e0e4', 0.95, '#5b97a0', '#26382c', 1.0],
    boden: ['#33523a', '#55663a', '#26332a', '#46524c'], gras: ['#1f3a2c', '#8a9a4e'],
    tanne: { stamm: '#2b241f', innen: '#0f2a2c', rand: '#22504a', licht: '#4d7d62', unten: '#0a1c1e' },
    laub: { stamm: '#6d7a70', fleck: '#2a302c', innen: '#1f3f2d', licht: '#64864a' }, tot: { stamm: '#59645c', fleck: '#333b36' },
    stein: { stein: '#56645f', unten: '#28322f', oben: '#4d6b3a' }, busch: { innen: '#1b3a2b', licht: '#557a40' },
    mix: [0.34, 0.2, 0.46], anzahl: 500, wasser: [[-8, -18, 13], [22, 26, 11], [-44, 20, 14], [-36, -46, 10], [28, -34, 8]], luft: ['gluehwurm', '#dcff7a', 1],
    nacht: '#22363f', dunkel: [0.45, 0.95],
  },
  {
    id: 'frostkamm', name: 'Frostkamm', zeit: 'Polarnacht', wesen: 'Der Bleiche', wen: 'den Bleichen', art: 'Yeti',
    text: 'Er legt falsche Spuren und gräbt sich im Schnee ein. Pass auf, wo du hintrittst.', eigen: 'faehrte',
    tipp: 'Hört eine Spur einfach auf, lauert er schon. Mit dem Wärmebild siehst du ihn im Schnee.',
    leben: 9, tempo: 1.08, mut: 0.6, sinne: 1, wirft: true, groesse: 1.14, lohn: 900,
    fell: ['#93a4c4', '#fbfdff'], haut: '#5a6d8f', auge: '#7fe3ff',
    himmel: ['#2c4a8c', '#908fca', '#ffc9c0'], nebel: '#c6c0de', sicht: [10, 98],
    sonne: { a: -0.3, h: 0.16, farbe: '#fff0e4', r: 0.9986, hof: '#ffb0a8' }, wolke: '#ffd4d4', sterne: 1,
    licht: ['#ffd2c4', 0.75, '#c2cdf4', '#9196bb', 0.86],
    boden: ['#eef2fb', '#d3dcf0', '#b4bfdc', '#767c9b'], gras: ['#9aa5c4', '#e2d9c6'],
    tanne: { stamm: '#3d3138', innen: '#234359', rand: '#dfe7f6', licht: '#ffffff', unten: '#1a3044' },
    laub: { stamm: '#d8d6de', fleck: '#40404c', innen: '#b9c4e0', licht: '#ffffff' }, tot: { stamm: '#6b6472', fleck: '#e4e9f6' },
    stein: { stein: '#7c82a0', unten: '#4a506e', oben: '#f6f8ff' }, busch: { innen: '#8d9cc2', licht: '#ffffff' },
    mix: [0.84, 0.05, 0.11], anzahl: 540, wasser: [], luft: ['schnee', '#ffffff', 1.6],
    nacht: '#1b2850', dunkel: [0.42, 0.92],
  },
  {
    id: 'blutmond', name: 'Blutmondschlucht', zeit: 'Roter Mond', wesen: 'Der Alpha', wen: 'den Alpha', art: 'Ur-Bigfoot',
    text: 'Drei Meter groß, und er flieht nie. Geht deine Lampe aus, ist er schon bei dir.', eigen: 'jaeger',
    tipp: 'Spar dir den Schuss auf, bis er brüllt. Triffst du ihn dann, taumelt er.',
    leben: 11, tempo: 1.12, mut: 0.78, sinne: 1.1, wirft: true, groesse: 1.32, lohn: 1500,
    fell: ['#1a1014', '#85504a'], haut: '#3a2a2b', auge: '#ff4a2a',
    himmel: ['#190c1f', '#641d2e', '#dc5a34'], nebel: '#6b262a', sicht: [8, 88],
    sonne: { a: 0.26, h: 0.34, farbe: '#ff8a62', r: 0.9952, hof: '#ff4a2a', mond: 1 }, wolke: '#7a2530', sterne: 0.7,
    licht: ['#ff9468', 1.05, '#a04c5c', '#3a1c20', 1.0],
    boden: ['#4a3432', '#6a4236', '#2f2224', '#3d2c30'], gras: ['#2d1d20', '#a4503a'],
    tanne: { stamm: '#1d1416', innen: '#1b1218', rand: '#41232b', licht: '#7d352f', unten: '#120b10' },
    laub: { stamm: '#4a3a3a', fleck: '#1d1416', innen: '#5a1a20', licht: '#c8452f' }, tot: { stamm: '#3d2c2c', fleck: '#1d1416' },
    stein: { stein: '#57403f', unten: '#241a1d', oben: '#6d3a34' }, busch: { innen: '#331a20', licht: '#8a3830' },
    mix: [0.5, 0.16, 0.34], anzahl: 520, wasser: [], luft: ['asche', '#ff9a4a', 1],
    nacht: '#3a1a22', dunkel: [0.5, 0.85],
  },
];

const FELD = 240, RAND = 104, ZELLE = 2, N = FELD / ZELLE, WASSER = -3;
const LAGER = { x: 78, z: 0, huette: [90, -7], kiste: [82.5, 3.6], feuer: [80, -3.6], schild: [74.5, 5.2], start: [73.5, 0.6] };

function baueGelaende(revier, seed) {
  const zu = wuerfel(seed), r1 = rauschen(seed + 1), r2 = rauschen(seed + 2), r3 = rauschen(seed + 3);
  const w = { revier, seed, zu, r1, r2, r3, hindernisse: new Map(), baeume: [] };

  /* ---------- Höhen ---------- */
  const roh = (x, z) => {
    let h = r1(x / 46, z / 46) * 5.5 + r2(x / 19, z / 19) * 1.7 + r3(x / 7, z / 7) * 0.28;
    const lag = glatt(26, 9, Math.hypot(x - 80, (z + 1) * 1.05));
    h = misch(h, 1.2, lag);
    h = misch(h, 1.0 + r3(x / 9, z / 9) * 0.15, glatt(15, 5, Math.hypot(x - 60, z)) * 0.92);
    if (h < WASSER + 1) h = WASSER + 1 - (WASSER + 1 - h) * 0.12;
    for (const [wx, wz, wr] of revier.wasser) {
      const d = Math.hypot(x - wx, z - wz) + r3(x / 6 + 9, z / 6) * 2;
      h = misch(h, WASSER + 0.55, glatt(wr * 1.55, wr * 1.02, d));
      h = misch(h, WASSER - 2.4, glatt(wr * 1.04, wr * 0.55, d));
    }
    return h + glatt(RAND - 12, 128, Math.hypot(x, z)) * 24;
  };
  const H = w.H = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = roh(i * ZELLE - FELD / 2, j * ZELLE - FELD / 2);
  const hoehe = w.hoehe = (x, z) => {
    const fx = klemm((x + FELD / 2) / ZELLE, 0, N - 0.001), fz = klemm((z + FELD / 2) / ZELLE, 0, N - 0.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * (N + 1) + i;
    const b = H[k + 1], c = H[k + N + 1];
    return u + v < 1 ? H[k] + u * (b - H[k]) + v * (c - H[k]) : H[k + N + 2] + (1 - u) * (c - H[k + N + 2]) + (1 - v) * (b - H[k + N + 2]);
  };
  w.neigung = (x, z, v = {}) => {
    const a = hoehe(x - 0.8, z) - hoehe(x + 0.8, z), b = hoehe(x, z - 0.8) - hoehe(x, z + 0.8), l = Math.hypot(a, 1.6, b);
    v.x = a / l; v.y = 1.6 / l; v.z = b / l; return v;
  };
  w.tief = (x, z) => Math.max(0, WASSER - hoehe(x, z));

  /* ---------- Bäume verteilen ---------- */
  const liste = w.liste = { tanneA: [], tanneB: [], laub: [], tot: [], stein: [], busch: [], stamm: [] };
  const schluessel = (x, z) => ((x / 4) | 0) * 1000 + ((z / 4) | 0);
  const hindernis = (x, z, r, hoch, typ = '', s = 1, ry = 0) => {
    const k = schluessel(x + 500, z + 500);
    if (!w.hindernisse.has(k)) w.hindernisse.set(k, []);
    w.hindernisse.get(k).push({ x, z, r, hoch, typ, s, ry, y: hoehe(x, z) });
  };
  const nahe = (x, z, fn) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = w.hindernisse.get(schluessel(x + 500 + a * 4, z + 500 + b * 4));
      if (l) for (const o of l) if (fn(o)) return true;
    }
    return false;
  };
  const weg = w.weg = [];
  for (let i = 0; i <= 60; i++) { const x = 74 - i * 2.7; weg.push([x, Math.sin(i * 0.17 + seed) * 11 * glatt(0, 14, i) + r1(i * 0.12, 5) * 13 * glatt(3, 20, i)]); }
  const wegAbstand = w.wegAbstand = (x, z) => { const i = klemm(Math.round((74 - x) / 2.7), 0, 60); return Math.abs(z - weg[i][1]); };
  const frei = (x, z, extra = 0) =>
    Math.hypot(x - 82, z + 1) > 14 + extra && Math.hypot(x - 62, z) > 10.5 + extra && wegAbstand(x, z) > 2 && hoehe(x, z) > WASSER + 0.35;
  const drauf = (typ, x, z, s, r, hoch) => {
    const ry = zu() * TAU; liste[typ].push({ x, z, s, ry, t: 0.84 + zu() * 0.28 });
    /* Büsche und liegende Stämme halten niemanden auf (r = -1), verdecken aber die Sicht */
    hindernis(x, z, r ? r * s : -1, hoch, typ, s, ry);
  };
  let n = 0;
  for (let v = 0; v < 9000 && n < revier.anzahl; v++) {
    const a = zu() * TAU, rr = Math.sqrt(zu()) * 119, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    const dicht = r2(x / 24 + 40, z / 24) > -0.12 || rr > RAND - 6 ? 0.95 : 0.12;
    if (zu() > dicht || !frei(x, z) || nahe(x, z, o => Math.hypot(o.x - x, o.z - z) < 2.5)) continue;
    const q = zu(), m = revier.mix, typ = q < m[0] ? (zu() < 0.5 ? 'tanneA' : 'tanneB') : q < m[0] + m[1] ? 'laub' : 'tot';
    drauf(typ, x, z, (typ === 'laub' ? 0.95 : 0.86) + zu() * 0.62, 0.36, 1);
    n++;
  }
  /* Rahmen für das Menübild: zwei Gruppen links und rechts der Lichtung */
  for (const [x, z, s] of [[50, -11, 1.5], [47, -8.5, 1.2], [52, 12, 1.45], [48, 10, 1.7], [56, -13, 1.25], [44, 4, 1.05], [43, -3.5, 1.2]]) drauf('tanne' + (zu() < 0.5 ? 'A' : 'B'), x, z, s, 0.36, 1);
  for (const [typ, anz, s0, s1, r] of [['stein', 95, 0.4, 1.5, 0.85], ['busch', 170, 0.6, 0.8, 0], ['stamm', 16, 0.8, 0.5, 0]]) {
    for (let i = 0; i < anz; i++) {
      const a = zu() * TAU, rr = Math.sqrt(zu()) * 112, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (frei(x, z, -3) && !nahe(x, z, o => Math.hypot(o.x - x, o.z - z) < 1.4)) drauf(typ, x, z, s0 + zu() * s1, r, 0);
    }
  }
  for (const [x, z, r, h] of [[LAGER.huette[0], LAGER.huette[1], 3.4, 4.4], [...LAGER.feuer, 0.9, 0.5], [...LAGER.kiste, 0.7, 0.8], [...LAGER.schild, 0.5, 2]]) hindernis(x, z, r, h);

  w.tannen = [...liste.tanneA, ...liste.tanneB];

  /* Schiebt einen Kreis aus Bäumen, Wasser und Rand heraus */
  w.stossen = (p, r) => {
    nahe(p.x, p.z, o => {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = r + o.r;
      if (d < m && d > 0.001) { p.x = o.x + (dx / d) * m; p.z = o.z + (dz / d) * m; }
      return false;
    });
    const d = Math.hypot(p.x, p.z);
    if (d > RAND) { p.x *= RAND / d; p.z *= RAND / d; }
    return p;
  };
  /* Was steckt an diesem Punkt? 0 = Luft, 1 = Zweige (verdecken nur), 2 = Holz oder Stein (hält Pfeile auf) */
  const masse = (o, x, y, z) => {
    const d = Math.hypot(o.x - x, o.z - z), h = (y - o.y) / o.s, q = d / o.s;
    if (o.typ === 'stein') return q * q + ((h - 0.2) / 0.76) ** 2 < 1 ? 2 : 0;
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
  w.freierPunkt = (wahl, cx, cz, von, bis, rand = 88) => {
    for (let i = 0; i < 60; i++) {
      const a = wahl() * TAU, d = misch(von, bis, wahl()), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (Math.hypot(x, z) < rand && Math.hypot(x - 80, z) > 24 && hoehe(x, z) > WASSER + 0.2 && !nahe(x, z, o => Math.hypot(o.x - x, o.z - z) < o.r + 1)) return { x, z };
    }
    return { x: wahl() * 40 - 20, z: wahl() * 40 - 20 };
  };

  /* Was die anderen zurückgelassen haben: ein Zelt und Warnschilder */
  const zelt = w.freierPunkt(zu, 10, 0, 6, 52);
  w.zelt = { ...zelt, w: zu() * TAU }; hindernis(zelt.x, zelt.z, 1.2, 1.3);
  w.warnungen = ['KEHR UM', 'ER HÖRT DICH', 'NICHT RENNEN', 'ZU SPÄT', 'SCHAU NICHT HIN'].map((text, i) => {
    const p = i ? w.freierPunkt(zu, 0, 0, 12, 82) : { x: 49.5, z: 3.4 }; hindernis(p.x, p.z, 0.25, 1.7);
    return { text, x: p.x, z: p.z, w: Math.atan2(74 - p.x, -p.z) + (zu() - 0.5) * 0.7 };
  });
  return w;
}
