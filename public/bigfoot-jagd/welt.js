'use strict';
/* Bigfoot-Jagd – macht aus dem Gelände (gelaende.js) eine sichtbare Landschaft. Westen ist -x, Norden ist -z. */

/* Feine Struktur für den Boden, einmal gezeichnet und immer wieder aneinandergelegt.
   Rot: Körnung von Erde und Gras. Grün: Risse im Fels. Blau: Steinchen, Nadeln und Krümel. */
let bodenFein = null;
function bodenStruktur() {
  const G = 1024, c = document.createElement('canvas'); c.width = c.height = G; const x = c.getContext('2d', { willReadFrequently: true }), z = wuerfel(41), grau = (hell, a) => `rgba(${hell ? '255,255,255' : '0,0,0'},${a})`, aus = x.createImageData(G, G);
  const neu = () => { x.globalCompositeOperation = 'source-over'; x.fillStyle = '#808080'; x.fillRect(0, 0, G, G); x.lineCap = 'round'; };
  const flecken = (n, r0, r1, a) => { for (let i = 0; i < n; i++) { const r = r0 + z() * r1, h = z() < 0.5; kachelnd(x, G, z() * G, z() * G, r, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, grau(h, a)); g.addColorStop(1, grau(h, 0)); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2); }); } };
  const fertig = kanal => { const d = ausgleichen(x, G).data; for (let i = 0; i < d.length; i += 4) { aus.data[i + kanal] = d[i]; aus.data[i + 3] = 255; } };
  /* Erde und Gras: Flecken, Krümel und viele kurze Halme in alle Richtungen */
  neu(); flecken(260, 20, 60, 0.12);
  for (let i = 0; i < 30000; i++) { x.fillStyle = grau(z() < 0.5, 0.06 + z() * 0.16); const s = 1 + z() * 2.6; x.fillRect(z() * G, z() * G, s, s); }
  for (let i = 0; i < 9000; i++) { const l = 5 + z() * 17, w = z() * TAU, kr = (z() - 0.5) * l * 0.7; x.strokeStyle = grau(z() < 0.55, 0.1 + z() * 0.22); x.lineWidth = 0.8 + z() * 1.5; kachelnd(x, G, z() * G, z() * G, l, () => { x.rotate(w); x.beginPath(); x.moveTo(0, -l / 2); x.quadraticCurveTo(kr, 0, 0, l / 2); x.stroke(); }); }
  fertig(0);
  /* Fels: große Flecken, raue Körnung und gezackte Risse */
  neu(); flecken(200, 30, 90, 0.16);
  for (let i = 0; i < 22000; i++) { x.fillStyle = grau(z() < 0.5, 0.05 + z() * 0.13); const s = 1 + z() * 3; x.fillRect(z() * G, z() * G, s * (1 + z() * 2), s); }
  for (let i = 0; i < 230; i++) { const n = 4 + Math.floor(z() * 7); let w = z() * TAU; const p = [[0, 0]]; for (let k = 0; k < n; k++) { w += (z() - 0.5) * 1.5; const l = 9 + z() * 26, q = p[p.length - 1]; p.push([q[0] + Math.cos(w) * l, q[1] + Math.sin(w) * l]); }
    x.strokeStyle = grau(false, 0.3 + z() * 0.4); x.lineWidth = 0.9 + z() * 2; kachelnd(x, G, z() * G, z() * G, 240, () => { x.beginPath(); p.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); x.strokeStyle = grau(true, 0.16); x.lineWidth = 1; x.translate(1.4, 1.4); x.stroke(); }); }
  fertig(1);
  /* Steinchen und Krümel: helle Punkte mit dunklem Rand, dazu Nadeln */
  neu();
  for (let i = 0; i < 1500; i++) { const r = 1.4 + z() * z() * 6.5, w = z() * TAU, e = 0.6 + z() * 0.4, h = 0.25 + z() * 0.6; kachelnd(x, G, z() * G, z() * G, 12, () => { x.rotate(w); x.fillStyle = grau(false, 0.35); x.beginPath(); x.ellipse(0.8, 0.8, r * 1.15, r * e * 1.15, 0, 0, TAU); x.fill(); x.fillStyle = grau(true, h); x.beginPath(); x.ellipse(0, 0, r, r * e, 0, 0, TAU); x.fill(); }); }
  for (let i = 0; i < 1300; i++) { const l = 7 + z() * 13, w = z() * TAU; x.strokeStyle = grau(z() < 0.3, 0.3 + z() * 0.3); x.lineWidth = 1 + z(); kachelnd(x, G, z() * G, z() * G, l, () => { x.rotate(w); x.beginPath(); x.moveTo(0, -l / 2); x.lineTo(0, l / 2); x.stroke(); }); }
  fertig(2);
  x.putImageData(aus, 0, 0); return kachelTextur(c);
}
/* Wie stark Körnung, Steinchen und Relief in jedem Revier sind. Schnee ist glatt und glitzert, Fels ist rau. */
const BODENART = { tannental: [0.66, 0.32, 0.008, 0.85], nebelsee: [0.58, 0.26, 0.007, 0.8], schwarzmoor: [0.68, 0.3, 0.008, 0.85], frostkamm: [0.2, 0.1, 0.003, 0.5], blutmond: [0.74, 0.42, 0.011, 0.9], geisterdorf: [0.64, 0.3, 0.008, 0.85] };

/* Stein: rund, mit Körnung und Rissen von allen Seiten (dieselbe Zeichnung wie am Fels im Boden) */
function felsStoff() {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.uniforms.felsBild = { value: bodenFein ||= bodenStruktur() };
    s.vertexShader = 'varying vec3 felsOrt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n felsOrt = position;');
    s.fragmentShader = 'uniform sampler2D felsBild; varying vec3 felsOrt;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 fn = abs(normalize(cross(dFdx(felsOrt), dFdy(felsOrt)))); fn /= fn.x + fn.y + fn.z;
      vec3 fa = texture2D(felsBild, felsOrt.yz * .55).rgb, fb = texture2D(felsBild, felsOrt.xz * .55).rgb, fc = texture2D(felsBild, felsOrt.xy * .55).rgb;
      float fels = fa.g * fn.x + fb.r * fn.y + fc.g * fn.z, klein = fa.b * fn.x + fb.b * fn.y + fc.b * fn.z;
      diffuseColor.rgb *= (.55 + fels * .9) * (.86 + klein * .28);`);
  };
  m.extensions = { derivatives: true }; m.customProgramCacheKey = () => 'fels';
  return m;
}
/* Bis zu dieser Entfernung (zur Mitte eines Waldstücks) stehen die Bäume in voller Pracht da */
const NAH_BAUM = 66;
function baueWelt(revier, seed, fein) {
  FEIN.an = fein; FEIN.stark.value = (BODENART[revier.id] || BODENART.tannental)[3];
  const w = baueGelaende(revier, seed), { zu, r1, r2, r3, H, hoehe, grund, liste, wegAbstand, x0, z0, nx, nz, breite, tiefe } = w;
  const szene = new T.Scene(), g = new T.Group(); szene.add(g);
  Object.assign(w, { szene, fein, zeit: { value: 0 } });
  const nebelF = F(revier.nebel);
  szene.fog = new T.Fog(nebelF.clone(), revier.sicht[0], revier.sicht[1]);

  const typen = {
    tanneA: baueTanne(wuerfel(3), revier.tanne, fein), tanneB: baueTanne(wuerfel(8), revier.tanne, fein), laub: baueLaub(wuerfel(5), revier.laub, fein),
    tot: baueTot(wuerfel(6), revier.tot), stein: baueStein(wuerfel(9), revier.stein), busch: baueBusch(wuerfel(4), revier.busch, fein),
    /* Dieselben Bäume noch einmal einfach, für weit hinten */
  }, typenFern = { tanneA: baueTanne(wuerfel(3), revier.tanne, fein, true), tanneB: baueTanne(wuerfel(8), revier.tanne, fein, true), laub: baueLaub(wuerfel(5), revier.laub, fein, true) };
  Object.assign(typen, {
    stamm: baueStamm(wuerfel(2), { stamm: revier.tot.stamm, oben: revier.stein.oben }), stumpf: baueStumpf(wuerfel(7), { stamm: revier.tanne.stamm }), schilf: baueSchilf(wuerfel(11), { unten: revier.gras[0], licht: revier.gras[1] }),
  });

  /* ---------- Boden: Farben, Weg und lange Schatten werden aufgemalt ---------- */
  const so = revier.sonne, el = so.h, sonne = new T.Vector3(-Math.cos(el) * Math.cos(so.a), Math.sin(el), -Math.cos(el) * Math.sin(so.a));
  const bf = revier.boden.map(F), bodenFarbe = (x, z, c = new T.Color()) => {
    const m = klemm(r2(x / 15 + 7, z / 15) * 0.7 + r3(x / 4, z / 4) * 0.35 + 0.45, 0, 1);
    return c.copy(bf[0]).lerp(bf[1], m);
  };
  const lang_ = Math.max(breite, tiefe), KB = Math.round(breite / lang_ * 340), KT = Math.round(tiefe / lang_ * 340), klein = w.klein = document.createElement('canvas'); klein.width = KB; klein.height = KT;
  const kx = klein.getContext('2d'), bild = kx.createImageData(KB, KT), c = new T.Color(), nv = new T.Vector3();
  for (let j = 0; j < KT; j++) for (let i = 0; i < KB; i++) {
    const x = (i + 0.5) / KB * breite + x0, z = (j + 0.5) / KT * tiefe + z0, a = grund(x - 0.8, z) - grund(x + 0.8, z), b = grund(x, z - 0.8) - grund(x, z + 0.8);
    bodenFarbe(x, z, c);
    c.lerp(bf[3], glatt(0.9, 0.74, 1.6 / Math.hypot(a, 1.6, b)));
    c.lerp(bf[2], glatt(WASSER + 0.95, WASSER + 0.3, grund(x, z)) * 0.85);
    const s = 0.95 + zu() * 0.1, k = (j * KB + i) * 4;
    bild.data[k] = c.r * 255 * s; bild.data[k + 1] = c.g * 255 * s; bild.data[k + 2] = c.b * 255 * s; bild.data[k + 3] = 255;
  }
  kx.putImageData(bild, 0, 0);
  /* Die große Zeichnung des Bodens: so fein, wie das Gerät es verträgt */
  /* Echte Schatten von Mond, Sonne und Lampe: am PC und auf starken Handys. Wo es trotzdem ruckelt, schaltet das Spiel sie später selbst ab. */
  const handy = matchMedia('(pointer:coarse)').matches, genugKraft = maler.capabilities.maxTextureSize >= 4096 && (navigator.deviceMemory || 4) >= 4;
  w.schatten = !!fein && genugKraft && !schattenZuTeuer && (!handy || navigator.deviceMemory === undefined || navigator.deviceMemory >= 6);
  const kraeftig = maler.capabilities.maxTextureSize >= 4096 && (navigator.deviceMemory || 4) >= 4, G = !fein ? 1024 : !kraeftig ? 2048 : matchMedia('(pointer:coarse)').matches && !(navigator.deviceMemory >= 8) ? 3072 : 4096, M = G / lang_, gross = document.createElement('canvas'); gross.width = Math.round(breite * M); gross.height = Math.round(tiefe * M);
  const x2 = gross.getContext('2d'), px = v => (v - x0) * M, pz = v => (v - z0) * M;
  x2.imageSmoothingQuality = 'high'; x2.drawImage(klein, 0, 0, gross.width, gross.height);
  const rgba = (f, a) => `rgba(${(f.r * 255) | 0},${(f.g * 255) | 0},${(f.b * 255) | 0},${a})`;
  x2.lineCap = x2.lineJoin = 'round';
  for (const [b, a, f] of [[3.4, 0.3, bf[2]], [2.4, 0.4, bf[2]], [1.2, 0.35, FM(revier.boden[2], '#ffffff', 0.18)]]) {
    x2.strokeStyle = rgba(f, a); x2.lineWidth = b * M;
    for (const p of w.wege) { x2.beginPath(); p.forEach(([x, z], i) => (i ? x2.lineTo(px(x), pz(z)) : x2.moveTo(px(x), pz(z)))); x2.stroke(); }
  }
  x2.fillStyle = rgba(bf[2], 0.45); x2.beginPath(); x2.ellipse(px(80), pz(-1), 7 * M, 6 * M, 0, 0, TAU); x2.fill();
  const flecken = [FM(revier.gras[1], '#ffffff', 0.1), F(revier.gras[0]), F(revier.busch.licht)];
  /* Plätze an den Orten: ausgetretene Erde. Eis: blanke Fläche mit Rissen */
  for (const o of w.orte) if (o.flach && o.r) { const g = x2.createRadialGradient(px(o.x), pz(o.z), 0, px(o.x), pz(o.z), o.r * 0.9 * M); g.addColorStop(0, rgba(bf[2], 0.5)); g.addColorStop(0.6, rgba(bf[2], 0.3)); g.addColorStop(1, rgba(bf[2], 0)); x2.fillStyle = g; x2.fillRect(px(o.x - o.r), pz(o.z - o.r), o.r * 2 * M, o.r * 2 * M); }
  for (const [ex, ez, er] of w.eis) {
    const g = x2.createRadialGradient(px(ex), pz(ez), 0, px(ex), pz(ez), er * 1.04 * M); g.addColorStop(0, 'rgba(150,184,208,.92)'); g.addColorStop(0.8, 'rgba(178,205,224,.9)'); g.addColorStop(1, 'rgba(214,228,242,0)'); x2.fillStyle = g; x2.beginPath(); x2.arc(px(ex), pz(ez), er * 1.04 * M, 0, TAU); x2.fill();
    for (let i = 0; i < 46; i++) { let a = zu() * TAU, x = ex + Math.cos(a) * zu() * er * 0.8, z = ez + Math.sin(a) * zu() * er * 0.8; a = zu() * TAU; x2.strokeStyle = `rgba(236,246,255,${0.25 + zu() * 0.45})`; x2.lineWidth = (0.06 + zu() * 0.14) * M; x2.beginPath(); x2.moveTo(px(x), pz(z)); for (let q = 0; q < 7; q++) { a += (zu() - 0.5) * 1.1; x += Math.cos(a) * 2; z += Math.sin(a) * 2; if (Math.hypot(x - ex, z - ez) > er * 0.96) break; x2.lineTo(px(x), pz(z)); } x2.stroke(); }
  }
  for (let i = 0; i < 13 * G; i++) {
    x2.fillStyle = rgba(flecken[i % 3], 0.2 + zu() * 0.3);
    const s = (0.05 + zu() * 0.12) * M; x2.fillRect(zu() * gross.width, zu() * gross.height, s, s * (0.6 + zu()));
  }
  const schatten = FM(revier.himmel[0], '#05080c', 0.45), lang = klemm(1 / Math.tan(el), 1.6, 3.6), gemalt = w.schatten ? 0.45 : 1;
  for (const typ of ['tanneA', 'tanneB', 'laub', 'tot', 'busch', 'stein', 'stumpf']) for (const b of liste[typ]) {
    const baum = typ !== 'busch' && typ !== 'stein' && typ !== 'stumpf', hh = (baum ? 6.2 : 0.8) * b.s * lang * 0.62, br = (typ === 'tot' ? 0.5 : baum ? 1.9 : 0.8) * b.s;
    x2.save(); x2.translate(px(b.x), pz(b.z)); x2.rotate(Math.atan2(-sonne.z, -sonne.x)); x2.scale(M, M);
    x2.fillStyle = rgba(schatten, 0.2 * gemalt);
    x2.beginPath();
    if (baum && typ[0] === 't' && typ !== 'tot') { x2.moveTo(0, -br); for (let i = 1; i <= 4; i++) { const t = i / 4; x2.lineTo(hh * t, -br * (1 - t) * 1.05); x2.lineTo(hh * t, -br * (1 - t) * 0.6 - (i < 4 ? 0.25 : 0)); } for (let i = 4; i >= 1; i--) { const t = i / 4; x2.lineTo(hh * t, br * (1 - t) * 0.6 + (i < 4 ? 0.25 : 0)); x2.lineTo(hh * (t - 0.05), br * (1 - t) * 1.05); } x2.lineTo(0, br); }
    else x2.ellipse(hh * 0.5, 0, hh * 0.58, br, 0, 0, TAU);
    x2.fill();
    x2.fillStyle = rgba(bf[2], 0.26); x2.beginPath(); x2.arc(0, 0, br * 0.85, 0, TAU); x2.fill();
    x2.fillStyle = rgba(schatten, 0.26); x2.beginPath(); x2.arc(0, 0, br * 0.45, 0, TAU); x2.fill();
    x2.restore();
  }
  const gl = x2.createRadialGradient(px(LAGER.feuer[0]), pz(LAGER.feuer[1]), 0, px(LAGER.feuer[0]), pz(LAGER.feuer[1]), 8 * M);
  gl.addColorStop(0, 'rgba(255,168,70,.75)'); gl.addColorStop(0.35, 'rgba(255,130,50,.28)'); gl.addColorStop(1, 'rgba(255,120,40,0)');
  x2.fillStyle = gl; x2.fillRect(px(LAGER.feuer[0] - 8), pz(LAGER.feuer[1] - 8), 16 * M, 16 * M);
  const tex = new T.CanvasTexture(gross); tex.flipY = false; tex.anisotropy = 8;
  /* Ist das Bild bei der Grafikkarte angekommen, braucht es den Platz im Arbeitsspeicher nicht mehr */
  tex.onUpdate = () => { gross.width = gross.height = 0; };

  /* Von Nahem reicht die große Zeichnung nicht: Die feine Struktur wiederholt sich darüber, steile Hänge zeigen Gesteinsschichten,
     und im Licht der Lampe wirft jede Unebenheit einen kleinen Schatten. */
  const kornTex = bodenFein ||= bodenStruktur(), [koernung, kiesel, relief] = BODENART[revier.id];
  const [s1, s2] = (w.karte.schichten || [FM(revier.boden[3], '#ffffff', 0.07), FM(revier.boden[3], '#000000', 0.16)]).map(F), stark = w.karte.schichten ? 1 : 0.6;
  const bodenStoff = new T.MeshLambertMaterial({ map: tex }); bodenStoff.extensions = { derivatives: true };
  bodenStoff.customProgramCacheKey = () => 'boden' + fein;
  bodenStoff.onBeforeCompile = q => {
    Object.assign(q.uniforms, { korn: { value: kornTex }, s1: { value: s1 }, s2: { value: s2 }, stark: { value: stark }, art: { value: new T.Vector3(koernung, kiesel, fein ? relief : 0) } });
    q.vertexShader = 'varying vec3 ort; varying vec3 lot;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n ort = position; lot = normal;');
    q.fragmentShader = 'uniform sampler2D korn; uniform vec3 s1, s2, art; uniform float stark; varying vec3 ort; varying vec3 lot; float bodenHoch;\n' + q.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 nah = texture2D(korn, ort.xz * .23).rgb; float kf = texture2D(korn, ort.xz * .029).r;
      float hang = smoothstep(.8, .58, lot.y + (kf - .5) * .16) * stark, band = ort.y * .5 + (kf - .5) * .9 + sin(ort.x * .09) * .5 + sin(ort.z * .11) * .5;
      float fb = fract(band), st = smoothstep(.3, .36, fb) * smoothstep(.98, .92, fb) * .8 + .35 * step(.7, fract(band * .37));
      float gx = lot.x * lot.x, gz = lot.z * lot.z;
      float fels = mix(texture2D(korn, vec2(ort.x, ort.y) * .17).g, texture2D(korn, vec2(ort.z, ort.y) * .17).g, gx / (gx + gz + .0001));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(s1, s2, clamp(st, 0., 1.)), hang);
      bodenHoch = mix(nah.r + (nah.b - .5) * .8, fels, min(hang * 1.5, 1.));
      diffuseColor.rgb *= (1. + (mix(nah.r, fels, min(hang * 1.5, 1.)) - .5) * art.x * 2.) * (1. + (nah.b - .5) * art.y * (1. - hang)) * (.88 + kf * .24);`)
      .replace('#include <normal_fragment_maps>', !fein ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
      { float nahe = smoothstep(34., 5., length(vViewPosition)); vec2 dH = vec2(dFdx(bodenHoch), dFdy(bodenHoch)) * art.z * nahe;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2)); }`);
  };
  /* Der Boden ist in Stücke von 64 m geteilt, damit nur gezeichnet wird, was im Bild ist */
  const NB = nx + 1, hAt = (i, j) => H[klemm(j, 0, nz) * NB + klemm(i, 0, nx)], TEIL = 32;
  for (let J = 0; J < nz; J += TEIL) for (let I = 0; I < nx; I += TEIL) {
    const bi = Math.min(TEIL, nx - I), bj = Math.min(TEIL, nz - J), pos = [], nor = [], uv = [], idx = [];
    for (let j = J; j <= J + bj; j++) for (let i = I; i <= I + bi; i++) {
      const a = hAt(i - 1, j) - hAt(i + 1, j), b = hAt(i, j - 1) - hAt(i, j + 1), l = Math.hypot(a, ZELLE * 2, b);
      pos.push(x0 + i * ZELLE, hAt(i, j), z0 + j * ZELLE); nor.push(a / l, (ZELLE * 2) / l, b / l); uv.push(i / nx, j / nz);
    }
    for (let j = 0; j < bj; j++) for (let i = 0; i < bi; i++) { const k = j * (bi + 1) + i; idx.push(k, k + bi + 1, k + 1, k + 1, k + bi + 1, k + bi + 2); }
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); bg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); bg.setIndex(idx);
    g.add(new T.Mesh(bg, bodenStoff));
  }

  /* ---------- Bäume zeichnen, in Stücken von 48 m ---------- */
  const wind = (st, art) => {
    const vorher = st.onBeforeCompile, kennung = st.customProgramCacheKey();
    st.onBeforeCompile = s => {
      vorher.call(st, s); s.uniforms.uZeit = w.zeit;
      s.vertexShader = 'uniform float uZeit;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float wi = sin(uZeit * 1.4 + instanceMatrix[3].x * .21 + instanceMatrix[3].z * .17) + .5 * sin(uZeit * 2.7 + instanceMatrix[3].z * .6);
        transformed.x += wi * ${art};`);
    };
    st.customProgramCacheKey = () => art + kennung;
    return st;
  };
  /* Bäume und Büsche tragen Blätter mit Durchsicht, tote Bäume, Steine und Stämme sind rund und fest */
  const blattSt = wind(blattStoff({}, w.schatten), 'position.y * position.y * .0016'), baumStoff = wind(stoff({ flatShading: false }), 'position.y * position.y * .0016'), festStoff = stoff({ flatShading: false }), steinStoff = felsStoff(), schilfStoff = wind(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'max(position.y, 0.) * .05');
  w.stuecke = [];
  const STK = 48, o = new T.Object3D();
  for (const typ in liste) {
    const fach = {};
    for (const b of liste[typ]) (fach[Math.floor((b.x - x0) / STK) + ',' + Math.floor((b.z - z0) / STK)] ??= []).push(b);
    for (const k in fach) {
      const l = fach[k], blatt = typ === 'tanneA' || typ === 'tanneB' || typ === 'laub' || typ === 'busch', m = new T.InstancedMesh(typen[typ], blatt ? blattSt : typ === 'stein' ? steinStoff : typ[0] === 's' && typ !== 'schilf' ? festStoff : typ === 'schilf' ? schilfStoff : baumStoff, l.length);
      l.forEach((b, i) => {
        o.position.set(b.x, grund(b.x, b.z) - (typ === 'stein' ? 0.1 : 0.05), b.z); o.rotation.set(0, b.ry, 0); o.scale.setScalar(b.s); o.updateMatrix();
        m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setScalar(b.t));
      });
      m.frustumCulled = false; g.add(m);
      /* Für die Ferne dieselben Bäume als einfache Fassung: Es ist immer nur eine von beiden zu sehen */
      let fern = null; if (typenFern[typ]) { fern = new T.InstancedMesh(typenFern[typ], blattSt, l.length); fern.instanceMatrix = m.instanceMatrix; fern.instanceColor = m.instanceColor; fern.frustumCulled = false; fern.userData.fern = true; g.add(fern); }
      const [a, b] = k.split(',').map(Number);
      w.stuecke.push({ m, fern, kugel: new T.Sphere(new T.Vector3(a * STK + x0 + STK / 2, 6, b * STK + z0 + STK / 2), 46) });
    }
  }

  /* ---------- Was am Boden wächst und liegt, rund um den Spieler ----------
     Vier Lagen, jede wandert mit: Grasbüschel bis weit hinaus, dichte Halme direkt vor den Füßen, Farn in feuchten Flecken
     und Streu (Nadeln, Ästchen, Laub), die flach am Boden liegt. Pro Bild wird höchstens eine Lage neu gesetzt. */
  const grasStoff = wind(blattStoff(), 'max(position.y, 0.) * .16'), streuStoff = blattStoff(), grasF = { unten: revier.gras[0], licht: revier.gras[1] };
  const mod = (v, q) => ((v % q) + q) % q, belegt = (X, Z, h) => h < WASSER + 0.25 || w.eis.some(e => Math.hypot(X - e[0], Z - e[1]) < e[2]) || (w.stege.length && w.aufSteg(X, Z, 0.4) !== null) || Math.hypot(X - 80, Z + 1) < 6.5 || !!w.imHaus(X, Z);
  const lage = (geo, stoff, anzahl, weit, schritt, setze) => {
    const m = new T.InstancedMesh(geo, stoff, anzahl), orte = Array.from({ length: anzahl }, () => [zu() * weit * 2, zu() * weit * 2, zu() * TAU, zu()]); m.frustumCulled = false; g.add(m);
    return { m, x: 1e9, z: 1e9, schritt, neu(x, z) { this.x = x; this.z = z; orte.forEach(([a, b, ry, s], i) => { const X = x - weit + mod(a - x, weit * 2), Z = z - weit + mod(b - z, weit * 2), h = hoehe(X, Z), d = Math.hypot(X - x, Z - z); setze(X, Z, h, d, ry, s, weit); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; } };
  };
  const stell = (X, Z, h, ry, q) => { o.position.set(X, h, Z); o.rotation.set(0, ry, 0); o.scale.setScalar(q || 0.0001); };
  const gras = lage(baueGras(wuerfel(12), grasF), grasStoff, fein ? 1700 : 700, fein ? 26 : 19, 1.2, (X, Z, h, d, ry, s, weit) => stell(X, Z, h, ry, belegt(X, Z, h) || wegAbstand(X, Z) < 1.3 || d < 1.1 ? 0 : (0.7 + s * 0.8) * glatt(weit, weit * 0.7, d) * (0.55 + klemm(r3(X / 5, Z / 5) + 0.4, 0, 1))));
  /* Halme: nur wo Gras wächst (nicht unter dichten Tannen), und zum Rand der Lage hin kleiner, damit man keinen Kreis sieht */
  const halme = lage(baueGras(wuerfel(14), grasF, true), grasStoff, fein ? 1500 : 0, 9, 0.6, (X, Z, h, d, ry, s, weit) => stell(X, Z, h, ry, belegt(X, Z, h) || wegAbstand(X, Z) < 1.2 || d < 0.9 ? 0 : (0.55 + s * 0.6) * glatt(weit, weit * 0.55, d) * glatt(-0.35, 0.15, r3(X / 5, Z / 5) + r2(X / 19, Z / 19) * 0.6)));
  const farn = lage(baueFarn(wuerfel(13), { unten: FM(revier.gras[0], revier.tanne.innen, 0.35), licht: FM(revier.gras[1], revier.tanne.licht, 0.5) }), grasStoff, fein ? 240 : 90, 30, 1.5, (X, Z, h, d, ry, s, weit) => stell(X, Z, h - 0.03, ry, belegt(X, Z, h) || wegAbstand(X, Z) < 2.2 || d < 1.3 ? 0 : (0.75 + s * 0.7) * glatt(weit, weit * 0.75, d) * glatt(0.05, 0.3, r2(X / 13 + 3, Z / 13))));
  /* Streu schmiegt sich an den Hang: Sie wird nach der Neigung des Bodens gekippt */
  const neigQ = new T.Quaternion(), drehQ2 = new T.Quaternion(), aufV = new T.Vector3(0, 1, 0), nV = new T.Vector3();
  const streu = lage(baueStreu({ unten: FM(revier.boden[2], revier.tanne.stamm, 0.5), licht: FM(revier.boden[1], revier.laub.licht, 0.35) }), streuStoff, fein ? 520 : 0, 13, 1.4, (X, Z, h, d, ry, s, weit) => {
    const q = belegt(X, Z, h) || wegAbstand(X, Z) < 0.9 || revier.id === 'frostkamm' ? 0 : (0.7 + s * 0.9) * glatt(weit, weit * 0.7, d);
    nV.set(grund(X - 0.5, Z) - grund(X + 0.5, Z), 1, grund(X, Z - 0.5) - grund(X, Z + 0.5)).normalize(); o.position.set(X, h, Z); o.quaternion.copy(neigQ.setFromUnitVectors(aufV, nV)).multiply(drehQ2.setFromAxisAngle(aufV, ry)); o.scale.setScalar(q || 0.0001);
  });
  const lagen = [halme, gras, farn, streu].filter(l => l.m.count);
  w.graeser = (x, z) => { for (const l of lagen) if (Math.hypot(x - l.x, z - l.z) > l.schritt) { l.neu(x, z); break; } };

  /* ---------- Himmel, Berge, Wasser ---------- */
  const hu = {
    oben: { value: F(revier.himmel[0]) }, mitte: { value: F(revier.himmel[1]) }, unten: { value: F(revier.himmel[2]) }, nebel: { value: nebelF.clone() },
    sonne: { value: sonne }, sf: { value: F(so.farbe) }, hof: { value: F(so.hof) }, r: { value: so.r }, mond: { value: so.mond || 0 },
    wf: { value: F(revier.wolke) }, zeit: w.zeit, warm: { value: 0 }, nacht: { value: 0 },
  };
  const himmel = new T.Mesh(new T.SphereGeometry(420, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: hu,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 oben, mitte, unten, nebel, sonne, sf, hof, wf; uniform float r, mond, zeit, warm, nacht;
      float z(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(z(i),z(i+vec2(1,0)),f.x), mix(z(i+vec2(0,1)),z(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < ${fein ? 5 : 3}; i++) { s += a * n(p); p = p * 2.03 + vec2(17.3, 9.1); a *= .5; } return s; }
      void main(){ vec3 e = normalize(d); float y = e.y;
        vec3 c = mix(unten, mitte, smoothstep(.0,.28,y)); c = mix(c, oben, smoothstep(.18,.8,y));
        float s = max(dot(e, sonne), 0.);
        /* Nachts: feiner Sternenstaub, der funkelt, und das Band der Milchstraße */
        if (nacht > .01 && y > .01) {
          vec2 g = vec2(atan(e.z, e.x) * 92., y * 150.), zelle = floor(g), in_ = fract(g) - .5; float h = z(zelle);
          float stern = step(.988, h) * smoothstep(.2, .0, length(in_ - (vec2(z(zelle + 3.1), z(zelle + 7.7)) - .5) * .6)) * (.35 + .65 * z(zelle + 1.3));
          float band = exp(-pow(dot(e, vec3(.48, .52, -.7)) * 3.4, 2.));
          c += nacht * (stern * (.72 + .28 * sin(zeit * (2. + h * 30.) + h * 90.)) + band * (.03 + .06 * fbm(g * .045))) * smoothstep(.02, .22, y) * vec3(.92, .95, 1.);
        }
        /* Wolken: zwei Schichten, die sich ineinander schieben. Zum Mond hin leuchten die dünnen Ränder. */
        vec2 p = e.xz / (abs(y) + .18) * vec2(1.7, 1.);
        float w1 = fbm(p * 1.1 + vec2(zeit * .008, 0.) + fbm(p * .7 + 3.) * .9), w2 = fbm(p * 2.7 - vec2(zeit * .013, zeit * .004));
        float dicht = smoothstep(.44, .76, w1 * .78 + w2 * .3) * smoothstep(.02, .2, y) * (1. - smoothstep(.5, .98, y)) * (1. - warm);
        vec3 wolke = wf * (.7 + .55 * w2) + hof * (pow(s, 4.) * .45 + pow(s, 22.) * .7) * (1. - dicht * .55);
        c = mix(c, wolke, dicht * .72);
        c += hof * (pow(s, 6.) * .2 + pow(s, 42.) * .32 + pow(s, 420.) * .5) * (1. - warm) * (1. - dicht * .5);
        float scheibe = smoothstep(r, r + .0005, s) * (1. - warm);
        if (scheibe > 0.) { vec3 sc = sf;
          if (mond > .5) { vec3 a1 = normalize(cross(sonne, vec3(0., 1., 0.))), a2 = cross(a1, sonne); vec2 q = vec2(dot(e, a1), dot(e, a2)) / sqrt(1. - r * r);
            sc *= (.6 + .52 * smoothstep(.36, .68, fbm(q * 2.3 + 4.))) * (.88 + .24 * fbm(q * 7. + 9.)) * (1. - .34 * pow(min(length(q), 1.), 3.)); }
          c = mix(c, sc, scheibe * (1. - dicht * .7)); }
        c = mix(nebel, c, smoothstep(-.02, .13, y));
        gl_FragColor = vec4(c + (z(gl_FragCoord.xy) - .5) * .012, 1.); }`,
  }));
  himmel.renderOrder = -10; himmel.frustumCulled = false; g.add(himmel);
  let sterne = null;
  if (revier.sterne) {
    const p = []; for (let i = 0; i < 500; i++) { const a = zu() * TAU, y = 0.12 + zu() * 0.88, q = Math.sqrt(1 - y * y); p.push(Math.cos(a) * q * 400, y * 400, Math.sin(a) * q * 400); }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    sterne = new T.Points(sg, new T.PointsMaterial({ color: '#fff7e0', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    sterne.renderOrder = -9; sterne.frustumCulled = false; g.add(sterne);
  }
  /* Die fernen Berge wandern mit, damit man nie bei ihnen ankommt */
  const bergStoff = new T.MeshBasicMaterial({ vertexColors: true, fog: false }), ferne = new T.Group(); g.add(ferne);
  [[370, 118, 0.3], [300, 82, 0.5], [225, 56, 0.72]].forEach(([R, hh, dunst], q) => {
    const m = new Netz(), K = fein ? 280 : 140, fuss = nebelF, grat = F(revier.himmel[1]).lerp(F(revier.himmel[0]), 0.62 - q * 0.05).lerp(F(revier.tanne.innen), q * 0.24).lerp(nebelF, (1 - dunst) * 0.55);
    /* Das Rauschen läuft im Kreis, damit der Grat nirgends einen Sprung hat */
    const ring = (rf, fq, k) => { const a = (k / K) * TAU; return rf(Math.cos(a) * fq + q * 9, Math.sin(a) * fq + q * 5); };
    /* breite Rücken und wenige Gipfel, darauf nur feine Zacken: so sehen ferne Berge aus */
    const hz = k => hh * (0.5 + 0.46 * Math.abs(ring(r1, 2.6, k)) ** 1.35 + 0.2 * ring(r2, 7, k) + 0.07 * ring(r3, 22, k) + 0.022 * ring(r1, 70, k) + 0.01 * ring(r2, 160, k));
    const lichtW = Math.atan2(sonne.z, sonne.x), hellF = F(revier.wolke);
    for (let i = 0; i < K; i++) {
      const a = (i / K) * TAU, b = ((i + 1) / K) * TAU, p1 = [Math.cos(a) * R, 0, Math.sin(a) * R], p2 = [Math.cos(b) * R, 0, Math.sin(b) * R], h1 = hz(i), h2 = hz(i + 1);
      /* Steigt der Grat zum Licht hin an, liegt diese Flanke im Licht */
      const zuLicht = Math.sin(lichtW - a) * (h2 - h1) / (hh * 0.06), hell = grat.clone().lerp(hellF, klemm(0.04 + zuLicht * 0.1, 0, 0.2)), t1 = [p1[0], h1, p1[2]], t2 = [p2[0], h2, p2[2]];
      m.aussen([p1[0] * 3, 0, p1[2] * 3], [p1[0], -10, p1[2]], [p2[0], -10, p2[2]], t1, fuss, fuss, hell);
      m.aussen([p1[0] * 3, 0, p1[2] * 3], [p2[0], -10, p2[2]], t2, t1, fuss, hell, hell);
    }
    const b = new T.Mesh(m.bau(), bergStoff); b.material.side = T.DoubleSide; b.renderOrder = -8 + q; b.frustumCulled = false; b.material.depthWrite = false; ferne.add(b);
  });
  const wu = { zeit: w.zeit, tief: { value: F(revier.himmel[0]).lerp(F(revier.boden[2]), 0.45) }, hell: { value: F(revier.himmel[2]).lerp(F(revier.himmel[1]), 0.35) }, nebel: { value: szene.fog.color }, sicht: { value: new T.Vector2(...revier.sicht) }, sonne: hu.sonne, sf: hu.hof,
    oben: hu.oben, mitte: hu.mitte, unten: hu.unten, ecke: { value: new T.Vector2(x0, z0) }, gitter: { value: new T.Vector2(nx + 1, nz + 1) }, zelle: { value: ZELLE }, grundBild: { value: null } };
  /* Eine einzige Wasserfläche: Zu sehen ist sie nur, wo der Boden tiefer liegt. Sie weiß, wie tief es unter ihr ist:
     Am Ufer läuft sie durchsichtig aus und schäumt, im Tiefen ist sie dunkel. Darauf spiegeln sich Himmel und Mond. */
  if (w.wasser.length) {
    const tn = (nx + 1) * (nz + 1), td = new Uint8Array(tn * 4); for (let i = 0; i < tn; i++) { td[i * 4] = klemm((WASSER - H[i]) / 3, 0, 1) * 255; td[i * 4 + 3] = 255; }
    const tt = new T.DataTexture(td, nx + 1, nz + 1, T.RGBAFormat); tt.magFilter = tt.minFilter = T.LinearFilter; tt.needsUpdate = true; wu.grundBild.value = tt;
    const m = new T.Mesh(new T.PlaneGeometry(breite, tiefe).rotateX(-Math.PI / 2), new T.ShaderMaterial({
      uniforms: wu, transparent: true,
      vertexShader: 'varying vec3 p; varying vec3 q; void main(){ vec4 w = modelMatrix * vec4(position,1.); p = w.xyz; q = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 p; varying vec3 q; uniform float zeit, zelle; uniform vec3 tief, hell, nebel, sonne, sf, oben, mitte, unten; uniform vec2 sicht, ecke, gitter; uniform sampler2D grundBild;
        float hsh(vec2 v){ return fract(sin(dot(v, vec2(127.1,311.7))) * 43758.5); }
        float rau(vec2 v){ vec2 i = floor(v), f = fract(v); f = f*f*(3.-2.*f); return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x), mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x), f.y); }
        void main(){ float l = length(q); vec3 v = q / l;
          float d = texture2D(grundBild, ((p.xz - ecke) / zelle + .5) / gitter).r * 3.;
          vec2 w = vec2(.8, .6) * cos(dot(p.xz, vec2(.8, .6)) * 1.7 + zeit * 1.1) * .05 + vec2(-.5, .86) * cos(dot(p.xz, vec2(-.5, .86)) * 2.9 - zeit * 1.4) * .035 + vec2(.3, -.95) * cos(dot(p.xz, vec2(.3, -.95)) * 5.3 + zeit * 2.1) * .02;
          w += (vec2(rau(p.xz * 3.1 + zeit * vec2(.3, .2)), rau(p.xz * 3.1 + 7. - zeit * vec2(.2, .3))) - .5) * .1 * smoothstep(45., 3., l);
          vec3 nrm = normalize(vec3(-w.x, 1., -w.y)), rf = reflect(v, nrm); float ry = max(rf.y, 0.), fres = pow(1. - max(dot(-v, nrm), 0.), 4.) * .86 + .05;
          vec3 himmel = mix(mix(unten, mitte, smoothstep(.0, .28, ry)), oben, smoothstep(.18, .8, ry));
          vec3 c = mix(mix(tief * 1.8 + hell * .1, tief, smoothstep(.0, 1.4, d)), himmel, fres);
          float gl = max(dot(rf, sonne), 0.); c += sf * (pow(gl, 240.) * 1.5 + pow(gl, 28.) * .1);
          float schaum = smoothstep(.24, .03, d) * smoothstep(.38, .72, rau(p.xz * 2.3 + vec2(zeit * .25, -zeit * .18)) + .2 * sin(zeit * 1.3 + p.x * .7));
          c = mix(c, hell * 1.25 + .12, schaum * .55);
          gl_FragColor = vec4(mix(c, nebel, smoothstep(sicht.x, sicht.y, l)), smoothstep(.0, .28, d) * .95); }`,
    }));
    m.position.set(x0 + breite / 2, WASSER, z0 + tiefe / 2); m.renderOrder = 0.5; g.add(m);
  }
  /* Glut in den Spalten: ein heller Kern und ein Schein darum */
  const glutStoffe = [];
  for (const [b, farbe, deck, hoch] of [[1.5, '#ff3a10', 0.3, 0.05], [0.3, '#ffb14a', 1, 0.07]]) {
    if (!w.glut.length) break; const n = new Netz(), f = F('#ffffff'), z = wuerfel(21);
    for (const linie of w.glut) { let vor = null; for (let i = 1; i < linie.length; i++) { const [ax, az] = linie[i - 1], [bx, bz] = linie[i], l = Math.hypot(bx - ax, bz - az), st = Math.ceil(l / 1.3); for (let k = 0; k < st; k++) {
      const t = k / st, x = misch(ax, bx, t) + (z() - 0.5) * 1.1, y = misch(az, bz, t) + (z() - 0.5) * 1.1, br = b * (0.35 + z() * 0.65), nxx = -(bz - az) / l, nzz = (bx - ax) / l, a = [x + nxx * br, 0, y + nzz * br], d = [x - nxx * br, 0, y - nzz * br];
      for (const q of [a, d]) q[1] = grund(q[0], q[2]) + hoch; if (vor) { n.dreieck(vor[0], a, vor[1], f); n.dreieck(vor[1], a, d, f); } vor = [a, d];
    } } }
    const st = new T.MeshBasicMaterial({ color: farbe, transparent: true, opacity: deck, side: T.DoubleSide, depthWrite: false, blending: deck < 1 ? T.AdditiveBlending : T.NormalBlending }); const m = new T.Mesh(n.bau(), st); m.renderOrder = 1; g.add(m); glutStoffe.push([st, F(farbe)]);
  }

  /* ---------- Was durch die Luft fliegt ---------- */
  const [art, luftF, viel] = revier.luft, LN = Math.round((fein ? 260 : 130) * viel), lp = [], ls = [];
  for (let i = 0; i < LN; i++) { lp.push(zu() * 44, zu() * 16, zu() * 44); ls.push(zu()); }
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3)); lg.setAttribute('s', new T.Float32BufferAttribute(ls, 1));
  const tempo = { blatt: [0.9, -0.8, 0.4], pollen: [0.25, 0.05, 0.1], gluehwurm: [0.12, 0.02, 0.08], schnee: [0.6, -1.3, 0.3], asche: [0.4, 0.7, 0.2] }[art];
  const lu = { zeit: w.zeit, auge: { value: new T.Vector3() }, f: { value: F(luftF) }, v: { value: new T.Vector3(...tempo) }, gr: { value: 1 }, art: { value: { blatt: 0, pollen: 1, gluehwurm: 2, schnee: 3, asche: 4 }[art] } };
  const luft = new T.Points(lg, new T.ShaderMaterial({
    uniforms: lu, transparent: true, depthWrite: false,
    vertexShader: `attribute float s; uniform float zeit, gr, art; uniform vec3 auge, v; varying float a; varying float k;
      void main(){ vec3 b = vec3(44.,16.,44.); vec3 p = position + v * zeit * (.6 + s);
        p.x += sin(zeit * (.7 + s) + s * 40.) * .7; p.z += cos(zeit * (.6 + s) + s * 70.) * .7;
        if (art > 1.5 && art < 2.5) { p.y = position.y * .22; p.y += sin(zeit * .6 + s * 30.) * .4; }
        p = mod(p - auge, b) - b * .5; if (art > 1.5 && art < 2.5) p.y = mod(position.y * .3, 3.6) - 1.7 + sin(zeit * .6 + s * 30.) * .4;
        float d = length(p); vec4 m = viewMatrix * vec4(p + auge, 1.);
        k = s; a = smoothstep(21., 14., d) * smoothstep(.6, 2., d);
        if (art > 1.5 && art < 2.5) a *= pow(max(0., sin(zeit * (1. + s) + s * 50.)), 2.);
        gl_PointSize = gr * (art < .5 ? 95. : art > 2.5 && art < 3.5 ? 62. : 48.) * (.6 + s * .8) / -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform vec3 f; uniform float zeit, art; varying float a; varying float k;
      void main(){ vec2 p = gl_PointCoord - .5; float w = zeit * 2. + k * 30.; float al;
        if (art < .5) { p = mat2(cos(w), sin(w), -sin(w), cos(w)) * p; p.y *= 2. + sin(w * 1.7); al = step(length(p), .42); }
        else al = smoothstep(.5, art > 1.5 && art < 2.5 ? .0 : .28, length(p));
        gl_FragColor = vec4(f * (art < .5 ? .7 + k * .4 : 1.), al * a * .9); }`,
  }));
  luft.frustumCulled = false; g.add(luft);

  /* ---------- Regen, Schneetreiben, Aschesturm: kurze Striche, die mit dem Wind um die Kamera herum fallen ---------- */
  const NN = fein ? 1100 : 500, np = [], ne = [];
  for (let i = 0; i < NN; i++) { const x = zu() * 34, y = zu() * 20, z = zu() * 34, q = zu(); np.push(x, y, z, x, y, z); ne.push(0, q, 1, q); }
  const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(np, 3)); ng.setAttribute('e', new T.Float32BufferAttribute(ne, 2));
  const nu = { zeit: w.zeit, auge: { value: new T.Vector3() }, fall: { value: new T.Vector3(1.5, -17, 0.6) }, lang: { value: 0.045 }, f: { value: F('#b9c8d8') }, kraft: { value: 0 }, deck: { value: 0.4 } };
  const nieder = new T.LineSegments(ng, new T.ShaderMaterial({
    uniforms: nu, transparent: true, depthWrite: false,
    vertexShader: `attribute vec2 e; uniform float zeit, lang, kraft; uniform vec3 auge, fall; varying float a;
      void main(){ vec3 b = vec3(34., 20., 34.); vec3 p = position + fall * zeit * (.8 + e.y * .4); p = mod(p - auge, b) - b * .5; p += fall * lang * e.x;
        a = smoothstep(17., 9., length(p.xz)) * smoothstep(.5, 1.6, length(p)) * step(e.y, kraft) * (1. - e.x * .6); gl_Position = projectionMatrix * viewMatrix * vec4(p + auge, 1.); }`,
    fragmentShader: 'uniform vec3 f; uniform float deck; varying float a; void main(){ gl_FragColor = vec4(f, a * deck); }',
  }));
  nieder.frustumCulled = false; nieder.visible = false; nieder.renderOrder = 2; g.add(nieder);
  const NIEDER = { regen: [[1.5, -17, 0.6], 0.05, '#b9c8d8', 0.5], gewitter: [[4, -20, 1.8], 0.055, '#c3d0e0', 0.58], sturm: [[9, -15, 4], 0.055, '#b9c8d8', 0.45], schnee: [[10, -3.4, 4.5], 0.03, '#ffffff', 0.8], asche: [[9, -1.2, 4], 0.035, '#ff9a4a', 0.6] };
  /* art = Name aus WETTER, kraft = 0 bis 1 (so viele Striche sind zu sehen) */
  const niederF = new T.Color();
  w.wetter = (art, kraft) => { const q = NIEDER[art]; nieder.visible = !!q && kraft > 0.02; if (!nieder.visible) return; nu.fall.value.set(...q[0]); nu.lang.value = q[1]; niederF.set(q[2]); nu.deck.value = q[3]; nu.kraft.value = kraft; };

  /* ---------- Lager ---------- */
  const stelle = (m, x, z, ry = 0) => { m.position.set(x, hoehe(x, z), z); m.rotation.y = ry; g.add(m); return m; };
  /* Häuser: Die Tür schwingt, und die Bretter davor zeigen, wie viel sie noch aushält */
  w.lichter = []; for (const h of w.haeuser) { h.bild = baueHaus(h, w); g.add(h.bild.gruppe); }
  w.feuer = stelle(baueFeuer(), ...LAGER.feuer);
  stelle(baueKiste(), ...LAGER.kiste, -1.9);
  stelle(baueSchild(revier.name), ...LAGER.schild, Math.PI / 2 - 0.5);
  /* Stege, Pfeilkisten und die besonderen Orte dieser Karte (orte.js) */
  w.lichter ||= [];
  for (const s of w.stege) g.add(new T.Mesh(baueSteg(s, grund, revier), stoff()));
  for (const [x, z] of w.kisten.slice(1)) stelle(baueKiste(), x, z, zu() * TAU);
  for (const o of w.orte) { const m = baueOrt(o, w, revier); if (m) { m.position.set(o.x, o.y, o.z); m.rotation.y = o.w; g.add(m); } }
  if (revier.id === 'schwarzmoor') baueIrrlichter(w);
  /* Was die anderen zurückgelassen haben */
  stelle(baueZelt(), w.zelt.x, w.zelt.z, w.zelt.w);
  w.warnungen.forEach((s, i) => stelle(baueWarnung(s.text, wuerfel(i + 3)), s.x, s.z, s.w));
  const kr = new Netz(), kf = FM(revier.tanne.stamm, '#f0cfa0', 0.62);
  for (const b of [...liste.tanneA, ...liste.tanneB, ...liste.laub].filter(q => q.s > 1.1).filter((q, i) => i % 9 === 0)) {
    const a = zu() * TAU, h = hoehe(b.x, b.z) + 1.25 * b.s, r = (b.t && liste.laub.includes(b) ? 0.2 : 0.29) * b.s;
    for (let i = 0; i < 4; i++) { const q = a + (i - 1.5) * 0.3; kr.form(kasten(0.045, 0.6 + zu() * 0.25, 0.05), kf, matrix(b.x + Math.sin(q) * r, h - Math.abs(i - 1.4) * 0.06, b.z + Math.cos(q) * r, 0, q, 0.2)); }
  }
  g.add(new T.Mesh(kr.bau(), stoff()));

  /* ---------- Licht ---------- */
  const L = revier.licht;
  w.sonnenLicht = new T.DirectionalLight(F(L[0]), L[1]); w.sonnenLicht.position.copy(sonne).setY(Math.max(sonne.y, 0.42)).multiplyScalar(50); const lichtRichtung = w.sonnenLicht.position.clone().normalize(); szene.add(w.sonnenLicht.target);
  w.himmelsLicht = new T.HemisphereLight(F(L[2]), F(L[3]), L[4]);
  w.lampe = new T.SpotLight('#ffe9c0', 0, 46, 0.5, 0.75, 1);
  w.feuerLicht = new T.PointLight('#ff8a3c', 0, 17, 1.4); w.feuerLicht.position.set(LAGER.feuer[0], hoehe(...LAGER.feuer) + 1, LAGER.feuer[1]);
  w.fackelLicht = new T.PointLight('#ff4030', 0, 26, 1.3);
  w.lampe.target = new T.Object3D(); szene.add(w.sonnenLicht, w.himmelsLicht, w.lampe, w.lampe.target, w.feuerLicht, w.fackelLicht);
  w.flacker = 1; w.lampeSoll = 0;
  /* Die Lampe wirft echte Schatten: hinter jedem Stamm wird es schwarz. Nur mit „Schöne Grafik“, und nur solange sie brennt. */
  /* Am Handy nur auf starken Geräten: Wo es trotzdem ruckelt, schaltet das Spiel sie später selbst ab */
  if (w.schatten) {
    const sh = w.lampe.shadow; w.lampe.castShadow = true; sh.mapSize.set(1024, 1024); sh.camera.near = 0.5; sh.camera.far = 46; sh.bias = -0.0022; sh.normalBias = 0.035; sh.autoUpdate = false;
    /* Mond und Sonne: Ein Ausschnitt rund um den Spieler bekommt Schatten, er wandert mit */
    const so2 = w.sonnenLicht.shadow, R = handy ? 36 : 48; w.sonnenLicht.castShadow = true; so2.mapSize.set(handy ? 1024 : 2048, handy ? 1024 : 2048); Object.assign(so2.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 260 }); so2.bias = -0.0005; so2.normalBias = 0.09; so2.autoUpdate = false; w.schattenWeit = R;
    szene.traverse(m => { if (!m.isMesh || !m.material.isMeshLambertMaterial) return; m.receiveShadow = true; m.castShadow = m.material !== bodenStoff && !lagen.some(l => l.m === m) && !m.userData.fern && !m.material.transparent; if (m.material.alphaTest) m.customDepthMaterial = blattSchatten(); });
    farn.m.castShadow = true;
  }
  w.schattenAus = () => { if (!w.schatten) return; w.schatten = false; w.lampe.castShadow = w.sonnenLicht.castShadow = false; };
  /* Für die Fußabdrücke, die ihr Licht selbst ausrechnen */
  w.licht = { lp: { value: w.lampe.position }, ld: { value: new T.Vector3() }, li: { value: 0 }, umg: { value: 1 } };

  const vorn = new T.Vector3(), seite = new T.Vector3(), HOCH_W = new T.Vector3(0, 1, 0), frust = new T.Frustum(), pm = new T.Matrix4();
  w.schritt = (zeit, kamera, pxHoehe) => {
    w.zeit.value = zeit;
    const p = kamera.position;
    himmel.position.copy(p); ferne.position.set(p.x, 0, p.z); if (sterne) sterne.position.copy(p);
    lu.auge.value.copy(p); lu.gr.value = pxHoehe / 900; nu.auge.value.copy(p); if (nieder.visible) nu.f.value.copy(niederF).multiplyScalar(0.45 + 0.55 * (1 - dunkel) + blitzK);
    w.graeser(p.x, p.z);
    /* Der Schattenausschnitt liegt vor dem Spieler und springt in festen Schritten, damit die Schattenränder nicht flimmern */
    if (w.schatten) { kamera.getWorldDirection(vorn); const st = (w.schattenWeit * 2) / w.sonnenLicht.shadow.mapSize.x * 4, cx = Math.round((p.x + vorn.x * w.schattenWeit * 0.55) / st) * st, cz = Math.round((p.z + vorn.z * w.schattenWeit * 0.55) / st) * st; const tp = w.sonnenLicht.target.position, neu = tp.x !== cx || tp.z !== cz; tp.set(cx, p.y - 2, cz); w.sonnenLicht.position.copy(tp).addScaledVector(lichtRichtung, 120);
      /* Diese Schatten ändern sich kaum: Es reicht, sie jedes zweite Bild neu zu rechnen */
      w.bildNr = (w.bildNr || 0) + 1; w.sonnenLicht.shadow.needsUpdate = neu || w.bildNr % 2 === 0; }
    w.feuer.userData.flammen.forEach((f, i) => { f.scale.set(1 + Math.sin(zeit * 9 + i * 2) * 0.12, 0.9 + Math.sin(zeit * 13 + i * 1.7) * 0.2, 1 + Math.cos(zeit * 8 + i) * 0.12); f.rotation.y = zeit * (1 + i); });
    kamera.getWorldDirection(vorn);
    /* Die Lampe sitzt etwas rechts unter dem Auge, wie in der Hand gehalten: So sieht man die Schatten neben den Stämmen */
    seite.crossVectors(vorn, HOCH_W).normalize(); w.lampe.position.copy(p).addScaledVector(vorn, -0.25).addScaledVector(seite, 0.3); w.lampe.position.y -= 0.22;
    w.lampe.target.position.copy(p).addScaledVector(vorn, 12);
    w.lampe.intensity = w.lampeSoll * w.flacker; w.licht.ld.value.copy(vorn); w.licht.li.value = w.lampe.intensity; if (w.schatten) w.lampe.shadow.needsUpdate = w.lampe.intensity > 0.02;
    w.feuerLicht.intensity = w.feuerSoll * (0.85 + Math.sin(zeit * 11) * 0.08 + Math.sin(zeit * 17.3) * 0.07);
    frust.setFromProjectionMatrix(pm.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
    for (const l of w.lichter) l(zeit, heiss ? 0 : dunkel, p);
    const schwung = klemm(zeit - (w.zuletzt ?? zeit), 0, 1) * 5.5; w.zuletzt = zeit;
    for (const h of w.haeuser) { const b = h.bild, tr = h.tuer, soll = tr.zu ? 0 : 1.85; b.tuer.visible = !tr.kaputt; b.truemmer.visible = tr.kaputt; b.tuer.rotation.y += klemm(soll - b.tuer.rotation.y, -schwung, schwung); b.bretter.forEach((m, i) => { m.visible = tr.zu && tr.hp - 2 > i; }); b.vorrat.forEach((m, i) => { m.visible = h.bretter > i; }); b.fenster.forEach((l, i) => l.forEach((m, q) => { m.visible = h.fenster[i].zu && h.fenster[i].hp > q; })); } for (const [st, f] of glutStoffe) st.color.copy(f).multiplyScalar(0.75 + 0.25 * Math.sin(zeit * 1.3 + f.g * 9) * Math.sin(zeit * 0.7));
    const weit = revier.sicht[1] + 30;
    for (const s of w.stuecke) { const d = s.kugel.center.distanceTo(p), da = d < weit && (frust.intersectsSphere(s.kugel) || (w.schatten && d < 78)); s.m.visible = da && (!s.fern || d < NAH_BAUM); s.m.castShadow = w.schatten && d < 58; if (s.fern) s.fern.visible = da && d >= NAH_BAUM; }
  };

  /* Alle Farben hängen von zwei Dingen ab: Wie dunkel ist es (0 bis 1), und läuft das Wärmebild? */
  let heiss = false, dunkel = 0, dunst = 0, dicht = 1, blitzK = 0;
  const weiss = F('#ffffff'), blitzF = F('#dfe8ff'), nachtF = F(revier.nacht), ton = new T.Color(), lichtTon = new T.Color(), tiefF = wu.tief.value.clone(), hellF = wu.hell.value.clone(), leuchtet = art === 'gluehwurm' || art === 'asche';
  const farben = () => {
    /* Im Blitz ist es für einen Augenblick taghell, und man sieht doppelt so weit */
    const an = heiss, bl = an ? 0 : blitzK, k = dunkel * (1 - bl * 0.95);
    ton.copy(weiss).lerp(nachtF, k); lichtTon.copy(weiss).lerp(nachtF.clone().multiplyScalar(1.75), k);
    const s = (u, f, kalt) => (an ? u.value.set(kalt) : u.value.set(f).multiply(ton));
    hu.warm.value = an ? 1 : 0; hu.nacht.value = an ? 0 : (revier.sterne || 0) * glatt(0.35, 0.85, k);
    s(hu.oben, revier.himmel[0], '#0a0620'); s(hu.mitte, revier.himmel[1], '#150b38'); s(hu.unten, revier.himmel[2], '#241255'); s(hu.nebel, revier.nebel, '#1d1048'); s(hu.wf, revier.wolke, '#150b38');
    if (so.mond) hu.hof.value.set(so.hof).multiplyScalar(1 - k * 0.55); else { hu.hof.value.set(so.hof).multiply(ton); hu.sf.value.set(so.farbe).multiply(ton); }
    szene.fog.color.copy(hu.nebel.value); szene.fog.near = an ? 4 : revier.sicht[0] * dicht * (1 - k * 0.6) * (1 - dunst * 0.6); szene.fog.far = an ? 90 : misch(misch(revier.sicht[1] * dicht, Math.min(revier.sicht[1] * dicht, 64), k), 34 * Math.min(1, dicht * 1.4), dunst) * (1 + bl); wu.sicht.value.set(szene.fog.near, szene.fog.far);
    bergStoff.color.copy(an ? F('#2a1f66') : ton);
    wu.tief.value.copy(tiefF).multiply(ton); wu.hell.value.copy(hellF).multiply(ton);
    if (an) {
      w.sonnenLicht.color.set('#3a2a9a'); w.sonnenLicht.intensity = 0.5; w.himmelsLicht.color.set('#3d3ab8'); w.himmelsLicht.groundColor.set('#160a3a'); w.himmelsLicht.intensity = 0.85; w.lampeSoll = 0; w.feuerSoll = 0;
    } else {
      w.sonnenLicht.color.set(L[0]).multiply(lichtTon); w.sonnenLicht.intensity = L[1]; w.himmelsLicht.color.set(L[2]).multiply(lichtTon); w.himmelsLicht.groundColor.set(L[3]).multiply(lichtTon); w.himmelsLicht.intensity = L[4];
      w.lampeSoll = (revier.id === 'frostkamm' ? 1.05 : 1.75) * glatt(0.3, 0.72, k); w.feuerSoll = 1.7 * k;
    }
    w.licht.umg.value = misch(1, 0.3, k) * (1 + bl * 3.4); if (bl) { w.himmelsLicht.intensity *= 1 + bl * 3.2; w.himmelsLicht.color.lerp(blitzF, bl * 0.8); w.sonnenLicht.intensity += bl * 1.6; w.sonnenLicht.color.lerp(blitzF, bl); for (const u of [hu.oben, hu.mitte, hu.unten, hu.nebel]) u.value.lerp(blitzF, bl * 0.72); szene.fog.color.copy(hu.nebel.value); } if (sterne) sterne.material.opacity = an ? 0.2 : 0.85 * revier.sterne * glatt(0.35, 0.85, k);
    if (an) lu.f.value.set('#4a3fb0'); else { lu.f.value.set(luftF); if (!leuchtet) lu.f.value.multiply(lichtTon).multiplyScalar(1 + k * 0.6); }
  };
  w.waerme = an => { heiss = an; farben(); };
  w.dunkelheit = k => { if (Math.abs(k - dunkel) > 0.004) { dunkel = k; farben(); } };
  w.blitz = k => { if (Math.abs(k - blitzK) > 0.01) { blitzK = k; farben(); } };
  /* Umstand „Dichter Nebel“: Die Sicht reicht nur noch einen Teil so weit */
  w.dicht = k => { if (k !== dicht) { dicht = k; farben(); } };
  /* Zieht der Nebel zu? 0 = normal, 1 = ganz dicht */
  w.nebel = k => { if (Math.abs(k - dunst) > 0.01 || (k !== dunst && (k === 0 || k === 1))) { dunst = k; farben(); } };
  w.istDunkel = () => dunkel;
  farben();

  w.entsorge = () => szene.traverse(m => {
    if (m.geometry) m.geometry.dispose();
    for (const s of [m.material].flat()) if (s && s !== waermeStoff) { s.map?.dispose(); s.dispose(); }
    if (m.isInstancedMesh) m.dispose();
  });
  w.wahl = zu;
  return w;
}
