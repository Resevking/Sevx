'use strict';
/* Bigfoot-Jagd – Spielablauf: Speicherstand, Steuerung, Verhalten des Wesens, Anzeige und Menüs. */
if (window.THREE) {
const $ = s => document.querySelector(s);
const ikone = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
const grob = matchMedia('(pointer:coarse)').matches;

/* ---------- Ausrüstung und Speicherstand ---------- */
const AUSRUESTUNG = [
  { id: 'pfeil', bild: 'schuss', name: 'Stärkere Pfeile', text: 'Machen das Wesen schneller müde.', preis: [250, 600, 1200], wert: [1, 1.4, 1.8, 2.4] },
  { id: 'lader', bild: 'magazin', name: 'Schnelllader', text: 'Weniger Wartezeit zwischen zwei Schüssen.', preis: [150, 400, 800], wert: [2.6, 2, 1.5, 1] },
  { id: 'stiefel', bild: 'stiefel', name: 'Leise Stiefel', text: 'Das Wesen hört dich erst später.', preis: [150, 400, 800], wert: [1, 0.8, 0.62, 0.46] },
  { id: 'akku', bild: 'waerme', name: 'Größerer Akku', text: 'Die Wärmebildkamera hält länger durch.', preis: [120, 300, 650], wert: [14, 22, 32, 48] },
  { id: 'netz', bild: 'netz', name: 'Mehr Netzfallen', text: 'Eine Falle mehr pro Jagd.', preis: [200, 450, 900], wert: [1, 2, 3, 4] },
  { id: 'koeder', bild: 'koeder', name: 'Mehr Köder', text: 'Ein Fischkorb mehr pro Jagd.', preis: [100, 250, 500], wert: [1, 2, 3, 4] },
  { id: 'weste', bild: 'weste', name: 'Schutzweste', text: 'Ein Herz mehr.', preis: [300, 700, 1400], wert: [3, 4, 5, 6] },
];
const SCHLUESSEL = 'bigfoot-jagd-v1';
const neu = () => ({ v: 1, n: 0, seit: Date.now(), geld: 0, reviere: {}, stufen: {}, tipps: 0, set: { empf: 1, ton: 0.8, hilfe: true, fein: true } });
function sauber(d) {
  const b = neu(); if (!d || typeof d !== 'object') return b;
  const z = (x, s, a = 0, e = 1e9) => (Number.isFinite(x) ? klemm(x, a, e) : s);
  b.n = z(d.n, 0); b.seit = z(d.seit, b.seit, 0, 1e15); b.geld = Math.round(z(d.geld, 0)); b.tipps = z(d.tipps, 0);
  for (const r of REVIERE) { const q = d.reviere?.[r.id]; if (q) b.reviere[r.id] = { fang: z(q.fang, 0), zeit: z(q.zeit, 0), sterne: z(q.sterne, 0, 0, 3), foto: typeof q.foto === 'string' && q.foto.startsWith('data:image/jpeg') ? q.foto : '' }; }
  for (const a of AUSRUESTUNG) b.stufen[a.id] = Math.round(z(d.stufen?.[a.id], 0, 0, 3));
  if (d.set) b.set = { empf: z(d.set.empf, 1, 0.3, 2.5), ton: z(d.set.ton, 0.8, 0, 1), hilfe: d.set.hilfe !== false, fein: d.set.fein !== false };
  return b;
}
let S; try { S = sauber(JSON.parse(localStorage.getItem(SCHLUESSEL))); } catch { S = neu(); }
let wolke = null, wolkeUhr = 0;
function sichern() {
  S.n++;
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(S)); } catch { /* Speicher voll oder gesperrt: Spiel läuft weiter */ }
  clearTimeout(wolkeUhr); if (wolke) wolkeUhr = setTimeout(hochladen, 1500);
}
async function hochladen() {
  if (!wolke) return;
  const d = JSON.parse(JSON.stringify(S)); for (const k in d.reviere) delete d.reviere[k].foto;
  try { await wolke.set(d); } catch { /* beim nächsten Speichern neuer Versuch */ }
}
async function wolkeVerbinden() {
  try {
    if (!window.claude?.use) return;
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    const id = await user?.id(); if (!db || !id) return;
    const doc = db.doc(`data/users/${id}/stand`), snap = await doc.get();
    if (!snap.exists && snap.metadata?.fromCache) return;
    if (snap.exists) {
      const f = sauber(snap.data()), leer = !S.geld && !Object.keys(S.reviere).length && S.n < 3;
      if (leer || f.seit > S.seit || (f.seit === S.seit && f.n > S.n)) {
        const alt = S; S = f; S.set = leer ? f.set : alt.set;
        for (const k in alt.reviere) { const q = S.reviere[k]; if (q) q.foto ||= alt.reviere[k].foto; else if (f.seit === alt.seit) S.reviere[k] = alt.reviere[k]; }
        try { localStorage.setItem(SCHLUESSEL, JSON.stringify(S)); } catch { /* egal */ }
        Ton.lautstaerke(S.set.ton); if (zustand === 'menu') menuFuellen();
      }
    }
    wolke = doc; hochladen();
  } catch { /* ohne Konto bleibt der Stand auf diesem Gerät */ }
}
const stufe = id => S.stufen[id] || 0;
const wert = id => AUSRUESTUNG.find(a => a.id === id).wert[stufe(id)];
const gefangen = i => (S.reviere[REVIERE[i].id]?.fang || 0) > 0;
const offen = i => i === 0 || gefangen(i - 1);
const dollar = n => '$' + Math.round(n).toLocaleString('de-CH');
const uhrzeit = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- Bildfläche ---------- */
const leinwand = $('#bild');
const maler = new T.WebGLRenderer({ canvas: leinwand, antialias: true, powerPreference: 'high-performance' });
maler.autoClear = false;
const kamera = new T.PerspectiveCamera(60, 1, 0.08, 900); kamera.rotation.order = 'YXZ';
const waffenSzene = new T.Scene(), waffenKamera = new T.PerspectiveCamera(50, 1, 0.01, 10);
const waffenSonne = new T.DirectionalLight('#fff', 1), waffenHimmel = new T.HemisphereLight('#fff', '#444', 0.8), gewehr = baueGewehr();
waffenSzene.add(waffenSonne, waffenHimmel, gewehr);
let W = 0, H = 0, dichte = 1, bildMass = 16, seitWechsel = 0;
function groesse() {
  W = innerWidth; H = innerHeight;
  maler.setPixelRatio(dichte); maler.setSize(W, H, false);
  kamera.aspect = waffenKamera.aspect = W / H; waffenKamera.updateProjectionMatrix();
  const k = $('#kompass'), r = k.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  if (r.width) { k.width = r.width * d; k.height = r.height * d; }
  versatz();
}
const dichteMax = () => Math.min(devicePixelRatio || 1, S.set.fein ? 2 : 1.25);
/* Im Menü rückt das Bild aus dem Bereich der Bedienfläche heraus */
function versatz() {
  if (zustand === 'menu' && !$('#menu').hidden) {
    const r = $('.revier').getBoundingClientRect(), quer = W > H;
    if (quer) kamera.setViewOffset(W, H, (r.left > W / 3 ? 1 : -1) * r.width * 0.5, 0, W, H); else kamera.setViewOffset(W, H, 0, r.height * 0.42, W, H);
  } else kamera.clearViewOffset();
  kamera.updateProjectionMatrix();
}
addEventListener('resize', groesse);

/* ---------- Spielzustand ---------- */
let zustand = 'laden', vorPause = 'jagd', wahl = 0, welt = null, tier = null, jagd = null, zeit = 0, ruettel = 0, fahrt = 0, thermo = false, zoom = false, aktion = null;
const auge = new T.Vector3(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), HOCH = new T.Vector3(0, 1, 0);
const sp = { x: 0, z: 0, hoch: 1.68, blick: Math.PI / 2, nick: 0, herzen: 3, schleicht: false, puste: 1, laerm: 0, weg: 0, schonung: 0, stossX: 0, stossZ: 0, v: 0, lade: 1, akku: 1, ruf: 1 };

/* Dinge, die in jeder Welt gebraucht werden */
const punktBild = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
const schattenStoff = new T.MeshBasicMaterial({ map: punktBild, color: '#050a0c', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
const scheibe = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const fussBild = (() => {
  const c = document.createElement('canvas'); c.width = 128; c.height = 200; const x = c.getContext('2d');
  const male = () => { x.beginPath(); x.ellipse(62, 88, 37, 36, 0, 0, TAU); x.fill(); x.beginPath(); x.moveTo(28, 92); x.quadraticCurveTo(40, 130, 36, 164); x.quadraticCurveTo(60, 196, 88, 164); x.quadraticCurveTo(86, 130, 98, 90); x.fill(); [[28, 38, 14, 17], [52, 26, 10, 13], [72, 27, 9, 12], [89, 35, 8, 10], [103, 48, 7, 9]].forEach(([a, b, r, s]) => { x.beginPath(); x.ellipse(a, b, r, s, 0, 0, TAU); x.fill(); }); };
  x.shadowColor = '#0f0'; x.shadowBlur = 13; x.fillStyle = '#0f0'; male(); male(); x.shadowBlur = 0; x.fillStyle = '#f00'; male();
  return new T.CanvasTexture(c);
})();

const ABDR = 340;
function baueAbdruecke() {
  const g = new T.PlaneGeometry(0.62, 0.98).rotateX(-Math.PI / 2).rotateY(Math.PI), geburt = new T.InstancedBufferAttribute(new Float32Array(ABDR).fill(-9999), 1);
  g.setAttribute('geburt', geburt);
  const r = welt.revier, dunkel = F(r.boden[2]).multiplyScalar(r.id === 'frostkamm' ? 0.62 : 0.3), hell = r.id === 'frostkamm' ? F('#ffffff') : F(r.licht[0]).lerp(F(r.boden[1]), 0.35);
  const u = { b: { value: fussBild }, zeit: { value: 0 }, dunkel: { value: dunkel }, hell: { value: hell }, warm: { value: 0 }, sicht: { value: new T.Vector2(...r.sicht) }, ...welt.licht };
  const m = new T.InstancedMesh(g, new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
    vertexShader: 'attribute float geburt; varying vec2 q; varying float al; varying float l; varying float he; uniform float zeit, li, umg; uniform vec3 lp, ld; void main(){ q = uv; al = zeit - geburt; vec4 wp = instanceMatrix * vec4(position,1.); vec3 zl = wp.xyz - lp; he = umg + li * .62 * smoothstep(.877, .985, dot(normalize(zl), ld)) * max(0., 1. - length(zl) / 46.); vec4 p = viewMatrix * wp; l = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform sampler2D b; uniform vec3 dunkel, hell; uniform vec2 sicht; uniform float warm; varying vec2 q; varying float al; varying float l; varying float he;
      void main(){ vec4 t = texture2D(b, q); float f = max(.42, 1. - al / 190.) * (1. - smoothstep(330., 420., al)) * (1. - smoothstep(sicht.x + 8., min(sicht.y, 46.), l));
        vec3 c = mix(hell, dunkel, t.r) * min(he, 1.15); float a = max(t.r * .92, t.g * .55) * f;
        if (warm > .5) { c = mix(vec3(.4,.1,.7), vec3(1.,.6,.2), clamp(1. - al / 70., 0., 1.)); a = t.r * clamp(1.1 - al / 110., .12, 1.); }
        gl_FragColor = vec4(c, a); }`,
  }), ABDR);
  m.frustumCulled = false; m.renderOrder = 2; welt.szene.add(m);
  return { m, geburt, u, i: 0, liste: [] };
}
const ob = new T.Object3D(), drehQ = new T.Quaternion();
function abdruck(x, z, w, seite, alter = 0) {
  const a = welt.abdruecke, i = a.i++ % ABDR, gr = tier.o.groesse, X = x + Math.cos(w) * seite * 0.2 * gr, Z = z - Math.sin(w) * seite * 0.2 * gr;
  if (welt.hoehe(X, Z) < WASSER + 0.05) return;
  ob.position.set(X, welt.hoehe(X, Z) + 0.035, Z);
  ob.quaternion.setFromUnitVectors(HOCH, welt.neigung(X, Z, v3)).multiply(drehQ.setFromAxisAngle(HOCH, w));
  ob.scale.set(seite * gr, 1, gr); ob.updateMatrix();
  a.m.setMatrixAt(i, ob.matrix); a.m.instanceMatrix.needsUpdate = true;
  a.geburt.array[i] = zeit - alter; a.geburt.needsUpdate = true;
  a.liste[i] = { x: X, z: Z, w, t: zeit - alter };
}
function schattenAn(o, r) { const m = new T.Mesh(scheibe, schattenStoff); m.scale.setScalar(r); m.renderOrder = 1; welt.szene.add(m); o.schatten = m; }
function schattenSetzen(o) { o.schatten.position.set(o.x, welt.hoehe(o.x, o.z) + 0.05, o.z); o.schatten.quaternion.setFromUnitVectors(HOCH, welt.neigung(o.x, o.z, v3)); }

/* Zwei Augen, die im Dunkeln leuchten */
function augenPaar(farbe) {
  const g = new T.Group(), m = new T.SpriteMaterial({ map: punktBild, color: farbe, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  for (const x of [-0.075, 0.075]) { const s = new T.Sprite(m); s.position.x = x; s.renderOrder = 3; g.add(s); } g.userData.m = m; return g;
}
function augenSetzen(g, d, deck, gr = 1) { g.userData.m.opacity = deck; const s = (0.12 + d * 0.0085) / gr; for (const a of g.children) a.scale.setScalar(s); g.children[0].position.x = -(g.children[1].position.x = 0.075 + d * 0.0014); g.visible = deck > 0.01; }

/* ---------- Welt und Wesen aufbauen ---------- */
function weltLaden(i, seed = (Math.random() * 1e9) | 0) {
  welt?.entsorge();
  const r = REVIERE[i];
  welt = baueWelt(r, seed, S.set.fein); welt.nr = i;
  const k = baueBestie(r);
  tier = { o: r, k, x: 64, z: 0, w: 0, v: 0, zustand: 'menu', zt: 0, leben: r.leben, aufmerk: 0, sichtUhr: 0, sieht: false, fest: 0, ziel: null, naechsterRuf: 14, wut: 0, seite: 1, sink: 0, sinkSoll: 0 };
  welt.szene.add(k.wurzel); schattenAn(tier, 1.15 * r.groesse); tier.glanz = augenPaar(r.auge); tier.glanz.position.set(0, 0.05, 0.31); k.kopf.add(tier.glanz); tier.pirschUhr = 45;
  welt.abdruecke = baueAbdruecke();
  thermo = false; hitze(false);
  if (!offen(i)) { const s = new T.MeshBasicMaterial({ color: F(r.himmel[0]).multiplyScalar(0.35) }); for (const t of k.teile) t.material = s; }
  const L = r.licht; waffenSonne.color.set(L[0]); waffenSonne.intensity = L[1] * 0.8; waffenSonne.position.set(-0.6, 1, 0.7); waffenHimmel.color.set(L[2]); waffenHimmel.groundColor.set(L[3]); waffenHimmel.intensity = L[4];
  tierZeigen(0);
}
function hitze(an) {
  welt.waerme(an); welt.abdruecke.u.warm.value = an ? 1 : 0; schattenStoff.visible = !an;
  for (const q of [tier.k, ...(jagd?.tiere || [])]) for (const t of q.teile) if (an) t.material = waermeStoff; else if (t.material === waermeStoff) t.material = t.userData.stoff;
}
function tierZeigen(dt) {
  const k = tier.k, d = Math.hypot(sp.x - tier.x, sp.z - tier.z);
  let blick = 0, nick = 0;
  const schaut = tier.zustand !== 'wandern' && tier.zustand !== 'flucht' && tier.zustand !== 'betaeubt' && tier.zustand !== 'koeder';
  if (schaut || tier.aufmerk > 0.3) { const p = zustand === 'menu' ? kamera.position : sp; blick = winkelDiff(Math.atan2(p.x - tier.x, p.z - tier.z), tier.w); if (Math.abs(blick) > 2) blick = 0; nick = klemm(-(auge.y - fuss() - 2) / Math.max(d, 3), -0.3, 0.3); }
  const zugedeckt = tier.zustand === 'lauern' && d > 9 && zeit % 5.3 > 0.55; if (zugedeckt) nick = 0.62;
  tier.blick = misch(tier.blick || 0, blick, klemm(dt * 5, 0, 1));
  const s = k.stand, zu = (n, z, t) => { s[n] += klemm(z - s[n], -dt / t, dt / t); };
  zu('sitz', tier.zustand === 'betaeubt' && !tier.ufer ? 1 : 0, 0.9); zu('bruell', tier.zustand === 'drohen' || (tier.zustand === 'menu' && tier.bruellt > zeit) ? 1 : 0, 0.22);
  zu('pack', tier.zustand === 'packen' ? 1 : 0, 0.1); zu('wurf', tier.zustand === 'werfen' && tier.zt > 0.35 ? 1 : 0, 0.18); zu('fress', tier.zustand === 'koeder' && tier.frisst ? 1 : 0, 0.4);
  bewegeBestie(k, zeit, dt, tier.v, tier.blick, nick);
  k.wurzel.position.set(tier.x, fuss(), tier.z); k.wurzel.rotation.y = tier.w; if (zugedeckt) for (const a of k.augen) a.scale.y = 0.1;
  if (tier.zustand === 'falle') k.wurzel.rotation.y += Math.sin(zeit * 21) * 0.13;
  const gx = kamera.position.x - tier.x, gz = kamera.position.z - tier.z, zu2 = Math.cos(winkelDiff(Math.atan2(gx, gz), tier.w + tier.blick)), zwinker = Math.sin(zeit * 0.9) > 0.985 ? 0.05 : 1;
  augenSetzen(tier.glanz, Math.hypot(gx, gz), thermo || s.sitz > 0.4 || zugedeckt ? 0 : glatt(0.25, 0.7, zu2) * Math.max(glatt(0.3, 0.75, welt.istDunkel()), tier.sink > 0.8 ? 0.75 : 0) * zwinker * (tier.zustand === 'packen' ? 0.45 : 0.95), tier.o.groesse);
  schattenSetzen(tier); tier.schatten.visible = tier.sink < 0.4; wellenZeigen();
  if (tier.netz) { tier.netz.position.copy(k.wurzel.position); tier.netz.rotation.y = tier.w + Math.sin(zeit * 21) * 0.1; }
}

/* ---------- Wesen: Verhalten ---------- */
/* Punkt am Körper in Höhe h (bei normaler Größe) */
const fuss = () => Math.max(welt.hoehe(tier.x, tier.z), WASSER - 0.9) - tier.sink;
const koerper = (h, v = v2) => v.set(tier.x, fuss() + h * tier.o.groesse, tier.z);
function wechsel(z, dauer = 0) { tier.zustand = z; tier.zt = dauer; tier.fest = 0; tier.sinkSoll = 0; if (z !== 'koeder') tier.frisst = false; }
const zumSpieler = () => Math.hypot(sp.x - tier.x, sp.z - tier.z);
const vonOrt = (x, z) => { const d = Math.hypot(x - sp.x, z - sp.z), a = winkelDiff(Math.atan2(-(x - sp.x), -(z - sp.z)), sp.blick); return { d, pan: -Math.sin(a) * klemm(d / 6, 0, 1) * 0.9, vol: klemm(1.15 / (1 + d / 26), 0, 1) }; };
const ortTon = (name, x, z, v = 1, ...r) => { const o = vonOrt(x, z); Ton[name](o.pan, o.vol * v, ...r); };
const marke = (art, x, z, dauer) => jagd.marken.push({ art, x, z, bis: zeit + dauer });
const tiefe = () => 1 / tier.o.groesse ** 1.6;

function neuesZiel() {
  /* Er zieht in seinem Gebiet umher, bleibt aber in erreichbarer Entfernung */
  const d = zumSpieler();
  if (d > 100) { tier.ziel = welt.freierPunkt(Math.random, sp.x, sp.z, 45, 80); return; }
  let q; for (let i = 0; i < 8; i++) { q = welt.freierPunkt(Math.random, tier.x, tier.z, 18, 42); const e = Math.hypot(q.x - sp.x, q.z - sp.z); if (e > 32 && e < 95) break; }
  tier.ziel = q;
}
function fliehen(dauer = 9) {
  if (tier.zustand === 'betaeubt') return;
  if (tier.o.eigen === 'jaeger') return kreisenAn(2.2 + dauer * 0.35 + Math.random() * 1.5, dauer > 7 ? 24 : 17);
  if (tier.o.eigen === 'taucher' && tier.zustand !== 'flucht' && Math.random() < 0.5 && tauchenAn()) return;
  wechsel('flucht', dauer + Math.random() * 2);
  const a = Math.atan2(tier.x - sp.x, tier.z - sp.z); let bester = null, wertB = -1e9;
  for (let i = 0; i < 12; i++) {
    const b = a + (Math.random() - 0.5) * 2.4, l = 62 + Math.random() * 26, x = tier.x + Math.sin(b) * l, z = tier.z + Math.cos(b) * l;
    const q = Math.hypot(x - sp.x, z - sp.z) - Math.max(0, Math.hypot(x, z) - 90) * 6 - welt.tief(x, z) * 30 - (Math.hypot(x - 80, z) < 26 ? 40 : 0);
    if (q > wertB) { wertB = q; bester = { x, z }; }
  }
  tier.ziel = bester; tier.aufmerk = 0.6; tier.schub = 2.6;
}
function drohen() { wechsel('drohen', 1.15); tier.wut = 0; ortTon('bruellen', tier.x, tier.z, 1.1, tiefe()); ruettel = Math.max(ruettel, 0.35); marke('laut', tier.x, tier.z, 3); }
function reagieren() {
  const d = zumSpieler(), r = Math.random();
  tier.aufmerk = 1; if (tier.o.eigen === 'jaeger' && d >= 42) return jagenAn();
  if (tier.o.wirft && d > 11 && d < 34 && r < 0.42 && siehtMich()) return wechsel('werfen', 1.0);
  if (d < 42 && Math.random() < tier.o.mut + tier.wut * 0.2) return drohen();
  ortTon('ast', tier.x, tier.z, 0.9); if (d < 9 || Math.random() < 0.4 || !EIGEN[tier.o.eigen]()) fliehen();
}
function laufen(zx, zz, tempo, wende, dt) {
  let soll = Math.atan2(zx - tier.x, zz - tier.z);
  /* Bäume voraus umgehen */
  for (const a of [0, 0.5, -0.5, 1, -1]) {
    const b = soll + a, p = v1.set(tier.x + Math.sin(b) * 1.9, 0, tier.z + Math.cos(b) * 1.9), x = p.x, z = p.z; welt.stossen(p, 0.55);
    if (Math.hypot(p.x - x, p.z - z) < 0.25) { soll = b; break; }
  }
  tier.w += klemm(winkelDiff(soll, tier.w), -wende * dt, wende * dt);
  const nass = welt.tief(tier.x, tier.z) > 0.2 ? 0.7 : 1, ist = tempo * nass * klemm(1.15 - Math.abs(winkelDiff(soll, tier.w)) * 0.5, 0.25, 1);
  tier.v = misch(tier.v, ist, klemm(dt * 4, 0, 1));
  const ax = tier.x, az = tier.z; v1.set(tier.x + Math.sin(tier.w) * tier.v * dt, 0, tier.z + Math.cos(tier.w) * tier.v * dt);
  welt.stossen(v1, 0.5); tier.x = v1.x; tier.z = v1.z;
  tier.fest = Math.hypot(tier.x - ax, tier.z - az) < tier.v * dt * 0.35 ? tier.fest + dt : Math.max(0, tier.fest - dt);
  schreiten(dt);
}
function schreiten(dt) {
  const s = tier.k.stand, vorher = Math.floor(s.phase / Math.PI), schritt = misch(0.95, 1.9, glatt(3, 7, tier.v)) * tier.o.groesse;
  s.phase += (tier.v * dt * Math.PI) / schritt;
  if (Math.floor(s.phase / Math.PI) !== vorher && zustand !== 'menu') {
    tier.seite = -tier.seite; abdruck(tier.x, tier.z, tier.w, tier.seite);
    const d = zumSpieler();
    if (d < 40) { ortTon('stampf', tier.x, tier.z, (tier.v > 4 ? 0.7 : 0.26) * tier.o.groesse); if (tier.v > 4 && d < 14) ruettel = Math.max(ruettel, 0.16 * (1 - d / 14)); }
    if (tier.v > 4 && Math.random() < 0.12 && d < 60) ortTon('ast', tier.x, tier.z, 0.5);
  }
}
const siehtMich = () => welt.freieSicht(koerper(2.1), auge);
function wahrnehmen(dt) {
  const d = zumSpieler(), o = tier.o;
  tier.sichtUhr -= dt;
  if (tier.sichtUhr < 0) {
    tier.sichtUhr = 0.2;
    const w = Math.abs(winkelDiff(Math.atan2(sp.x - tier.x, sp.z - tier.z), tier.w)), weit = 30 * o.sinne * (sp.schleicht ? 0.5 : 1) * (sp.v < 0.3 ? 0.75 : 1);
    tier.sieht = d < weit && w < 1.15 && siehtMich() ? 0.25 + 1.4 * (1 - d / weit) : 0;
    if (d < 4) tier.sieht = 3;
  }
  const hoert = sp.laerm > 1 ? klemm(1 - d / (sp.laerm * o.sinne), 0, 1) * 1.7 : 0, reiz = (tier.sieht + hoert) * (tier.frisst ? 0.4 : 1);
  tier.aufmerk = klemm(tier.aufmerk + (reiz > 0.02 ? reiz * 0.75 : -0.09) * dt, 0, 1.2);
}
function tierSchritt(dt) {
  const t = tier, o = t.o, d = zumSpieler(), muede = 1 - 0.15 * (1 - t.leben / o.leben), renn = 7.9 * o.tempo * muede;
  t.zt -= dt; t.sink += klemm(t.sinkSoll - t.sink, -5 * dt, 2.4 * dt);
  if (['wandern', 'lauschen', 'koeder'].includes(t.zustand)) {
    wahrnehmen(dt);
    if (t.aufmerk >= 1) return reagieren();
    if (t.aufmerk > 0.5 && t.zustand === 'wandern') { wechsel('lauschen', 2.4); if (d < 45) ortTon('ast', t.x, t.z, 0.5); }
    /* Ab und zu dreht er den Spieß um: meistens auf seine eigene Art, sonst schleicht er dir nach */
    t.pirschUhr -= dt; if (t.pirschUhr < 0 && (d < 90 || o.eigen === 'jaeger') && t.zustand === 'wandern' && !jagd.koeder.some(q => q.rest > 0)) { t.pirschUhr = 36 + Math.random() * 26; if ((o.eigen === 'jaeger' || !jagd.eigen || Math.random() < 0.7) && EIGEN[o.eigen]()) { jagd.eigen++; return; } t.starr = 0; t.atem = 1; t.gewarnt = false; wechsel('pirschen', 34); return; }
    /* Köder und Fallen */
    const k = jagd.koeder.find(q => q.rest > 0 && Math.hypot(q.x - t.x, q.z - t.z) < 75);
    if (k && t.zustand === 'wandern') { wechsel('koeder', 60); t.ziel = k; }
    t.naechsterRuf -= dt;
    if (t.naechsterRuf < 0) { t.naechsterRuf = 24 + Math.random() * 18; ortTon(Math.random() < 0.5 ? 'klopfen' : 'heulen', t.x, t.z, 0.8, tiefe()); marke('laut', t.x + (Math.random() - 0.5) * 14, t.z + (Math.random() - 0.5) * 14, 6); }
  }
  for (const f of jagd.fallen) if (f.offen && t.zustand !== 'betaeubt' && t.zustand !== 'packen' && Math.hypot(f.x - t.x, f.z - t.z) < 1.5) {
    f.offen = false; f.m.visible = false; wechsel('falle', 9 - o.leben * 0.35); t.v = 0; t.netz = baueNetzUeber(); t.netz.scale.setScalar(o.groesse); welt.szene.add(t.netz);
    ortTon('netz', f.x, f.z, 1); ortTon('bruellen', t.x, t.z, 0.9, tiefe()); marke('laut', t.x, t.z, 9); melden('Er hängt im Netz! Schnell hin!'); return;
  }
  switch (t.zustand) {
    case 'wandern':
      if (!t.ziel || t.fest > 0.8) neuesZiel();
      laufen(t.ziel.x, t.ziel.z, (d > 85 ? 3 : 1.45) * o.tempo, 2, dt);
      if (Math.hypot(t.ziel.x - t.x, t.ziel.z - t.z) < 2) { wechsel('rast', 2 + Math.random() * 3.5); t.ziel = null; }
      break;
    case 'rast': t.v = misch(t.v, 0, klemm(dt * 5, 0, 1)); wahrnehmen(dt); if (t.aufmerk >= 1) return reagieren(); if (t.zt < 0) wechsel('wandern'); break;
    case 'lauschen': t.v = misch(t.v, 0, klemm(dt * 6, 0, 1)); t.w += klemm(winkelDiff(Math.atan2(sp.x - t.x, sp.z - t.z), t.w), -dt * 0.8, dt * 0.8); if (t.zt < 0 && t.aufmerk < 0.5) wechsel('wandern'); break;
    case 'koeder': {
      const k = t.ziel, q = Math.hypot(k.x - t.x, k.z - t.z);
      if (q > 1.3) { laufen(k.x, k.z, 2.3 * o.tempo, 2.5, dt); if (t.fest > 1.5) wechsel('wandern'); }
      else { t.v = misch(t.v, 0, klemm(dt * 6, 0, 1)); t.frisst = true; t.w += klemm(winkelDiff(Math.atan2(k.x - t.x, k.z - t.z), t.w), -dt * 2, dt * 2); k.rest -= dt; if (k.rest <= 0) { k.m.visible = false; t.ziel = null; wechsel('wandern'); } }
      break;
    }
    case 'pirschen': pirschen(dt, d); break;
    case 'verstecken': verstecken(dt, d); break;
    case 'starren': starren(dt, d); break;
    case 'tauchen': tauchen(dt, d); break;
    case 'lauern': lauern(dt, d); break;
    case 'jagen': jagen(dt, d); break;
    case 'kreisen': kreisen(dt, d, renn); break;
    case 'packen': t.v = 0; ruettel = Math.max(ruettel, 0.72); if (t.zt < 0) { autsch(t.x, t.z, o.eigen === 'jaeger' ? 'Er lässt dich los. Er ist noch nicht fertig.' : 'Weg ist er. Lauf!'); if (zustand === 'jagd') fliehen(8); } break;
    case 'flucht':
      t.schub = Math.max(0, (t.schub || 0) - dt); if (o.eigen === 'faehrte' && zeit > jagd.falschUhr && t.zt < 6 && !sichtbar(t.x, t.z, 1)) { jagd.falschUhr = zeit + 16; falscheFaehrte(t.x, t.z, t.w + (Math.random() < 0.5 ? -0.9 : 0.9), 14, 3); }
      laufen(t.ziel.x + Math.sin(zeit * 1.9) * 6, t.ziel.z + Math.cos(zeit * 1.9) * 6, renn * (t.schub > 0 ? 1.42 : 1), 3.4, dt);
      if (t.fest > 0.5 || (Math.hypot(t.ziel.x - t.x, t.ziel.z - t.z) < 3 && t.zt > 1)) fliehen(Math.max(1, t.zt));
      else if (t.zt < 0 && d > 42) { t.aufmerk = 0.3; t.ziel = null; wechsel('wandern'); }
      break;
    case 'drohen': t.v = misch(t.v, 0, klemm(dt * 8, 0, 1)); t.w += klemm(winkelDiff(Math.atan2(sp.x - t.x, sp.z - t.z), t.w), -dt * 4, dt * 4); if (t.zt < 0) wechsel('angriff', 6.5); break;
    case 'angriff':
      laufen(sp.x, sp.z, renn, 2.6, dt);
      if (d < 1.75 * o.groesse) packen(); else if (t.zt < 0 || t.fest > 1.2) fliehen(6);
      break;
    case 'werfen':
      t.v = misch(t.v, 0, klemm(dt * 8, 0, 1)); t.w += klemm(winkelDiff(Math.atan2(sp.x - t.x, sp.z - t.z), t.w), -dt * 4, dt * 4);
      if (t.zt < 0.35 && !t.geworfen) { t.geworfen = true; steinWurf(); }
      if (t.zt < 0) { t.geworfen = false; if (Math.random() < o.mut * 0.7) drohen(); else if (Math.random() < 0.4 && d > 10 && d < 34) wechsel('werfen', 1.2); else fliehen(6); }
      break;
    case 'taumeln': t.v = misch(t.v, 0, klemm(dt * 5, 0, 1)); t.w += Math.sin(zeit * 12) * dt * 1.5; if (t.zt < 0) fliehen(8); break;
    case 'falle': t.v = 0; if (t.zt < 0) { welt.szene.remove(t.netz); t.netz = null; melden('Er hat sich losgerissen!'); if (d < 40 && Math.random() < o.mut) drohen(); else fliehen(); } break;
    case 'betaeubt':
      if (t.ufer) { laufen(t.ufer.x, t.ufer.z, 2.6, 4, dt); if (Math.hypot(t.ufer.x - t.x, t.ufer.z - t.z) < 1 || t.zt < -9) { t.x = t.ufer.x; t.z = t.ufer.z; t.ufer = null; } break; }
      t.v = misch(t.v, 0, klemm(dt * 3, 0, 1)); t.schnarch = (t.schnarch || 0) - dt; if (t.schnarch < 0) { t.schnarch = 2.6; Ton.schnarchen(vonOrt(t.x, t.z).vol * 0.5); } break;
  }
}
/* Er folgt dir von hinten, geht nur, wenn du gehst, und erstarrt, wenn du ihn ansiehst */
function pirschen(dt, d) {
  const t = tier, w = Math.abs(winkelDiff(Math.atan2(-(t.x - sp.x), -(t.z - sp.z)), sp.blick)), gesehen = w < (W < H ? 0.36 : 0.6) && d < 38 && welt.freieSicht(auge, koerper(1.9));
  if (gesehen || t.starr > 0) {
    if (!t.starr) { Ton.schreck(klemm(1.25 - d / 34, 0.25, 1)); ruettel = Math.max(ruettel, 0.3); }
    t.starr += dt; t.v = misch(t.v, 0, klemm(dt * 12, 0, 1)); t.w += klemm(winkelDiff(Math.atan2(sp.x - t.x, sp.z - t.z), t.w), -dt * 5, dt * 5);
    if (t.starr > 1 + t.o.mut * 0.5) { t.starr = 0; if (Math.random() < t.o.mut + 0.15) drohen(); else { Ton.husch(vonOrt(t.x, t.z).pan); fliehen(6); } }
    return;
  }
  const vorn = w < 1.3, seite = winkelDiff(Math.atan2(-(t.x - sp.x), -(t.z - sp.z)), sp.blick) > 0 ? -1 : 1, z = vorn && d < 45 ? hinten(8, seite * 22) : hinten(9), tempo = d > 24 ? 4.6 : d < 9 ? 0 : sp.v > 0.6 ? Math.min(sp.v * 1.08, 4.4) : vorn ? 2.4 : 0;
  if (tempo) laufen(z.x, z.z, tempo, 3, dt); else { t.v = misch(t.v, 0, klemm(dt * 8, 0, 1)); t.w += klemm(winkelDiff(Math.atan2(sp.x - t.x, sp.z - t.z), t.w), -dt * 3, dt * 3); }
  t.atem -= dt; if (d < 17 && t.atem < 0) { t.atem = 3; const o = vonOrt(t.x, t.z); Ton.atmen(o.pan, 0.75 * klemm(1.5 - d / 15, 0.2, 1)); if (!t.gewarnt) { t.gewarnt = true; flackern(0.8); } }
  if (t.zt < 0) { if (d < 20 && Math.random() < t.o.mut + 0.1) drohen(); else { t.ziel = null; wechsel('wandern'); } }
}
/* ---------- Jeder auf seine Art ---------- */
const AUGE_H = 2.3, VERBORGEN = ['verstecken', 'tauchen', 'lauern'], EIGEN = { versteck: versteckenAn, nebel: starrenAn, taucher: tauchenAn, faehrte: lauernAn, jaeger: jagenAn }, v5 = new T.Vector3();
const halbBild = () => Math.atan(Math.tan((kamera.fov * Math.PI) / 360) * (W / H));
const winkelZu = (x, z) => Math.abs(winkelDiff(Math.atan2(-(x - sp.x), -(z - sp.z)), sp.blick));
/* Hat der Spieler die Stelle (x, z) in Höhe h gerade im Bild, ohne dass etwas davor steht? */
const sichtbar = (x, z, h, rand = 0) => Math.hypot(x - sp.x, z - sp.z) < 60 && winkelZu(x, z) < halbBild() + rand && welt.freieSicht(auge, v5.set(x, Math.max(welt.hoehe(x, z), WASSER) + h, z));
const zuwenden = (dt, tempo) => { tier.w += klemm(winkelDiff(Math.atan2(sp.x - tier.x, sp.z - tier.z), tier.w), -dt * tempo, dt * tempo); };
const stehen = dt => { tier.v = misch(tier.v, 0, klemm(dt * 8, 0, 1)); };
/* Bewegt sich, ohne das Gesicht vom Spieler abzuwenden */
function gleiten(x, z, tempo, dt) {
  const dx = x - tier.x, dz = z - tier.z, l = Math.hypot(dx, dz), s = Math.min(l, tempo * dt);
  if (l > 0.02) { v1.set(tier.x + (dx / l) * s, 0, tier.z + (dz / l) * s); welt.stossen(v1, 0.45); tier.x = v1.x; tier.z = v1.z; }
  tier.v = misch(tier.v, l > 0.15 ? Math.min(tempo, 1.6) : 0, klemm(dt * 8, 0, 1)); if (tier.sink < 0.4) schreiten(dt); return l;
}
function hinweis(text) { if (jagd.hinweise.has(text)) return; jagd.hinweise.add(text); melden(text, 3); }
function genug() { tier.ziel = null; tier.aufmerk = 0.2; wechsel('wandern'); }
/* Setzt ihn dorthin, wo der Spieler gerade nicht hinsieht. Nur erlaubt, wenn er auch jetzt nicht zu sehen ist. */
function umsetzen(weit, streu, frei, richtung, faecher, hoch = 1.8) {
  if (sichtbar(tier.x, tier.z, hoch, 0.1)) return false;
  for (let i = 0; i < 48; i++) {
    const a = richtung + (Math.random() - 0.5) * (i < 30 ? faecher : TAU), e = weit + (Math.random() - 0.5) * streu, x = sp.x + Math.sin(a) * e, z = sp.z + Math.cos(a) * e; v1.set(x, 0, z); welt.stossen(v1, 0.8);
    if (Math.hypot(v1.x - x, v1.z - z) > 1.2 || Math.hypot(v1.x, v1.z) > 96 || Math.hypot(v1.x - 80, v1.z) < 11 || welt.tief(v1.x, v1.z) > 0 || sichtbar(v1.x, v1.z, hoch, 0.15)) continue;
    if (frei && i < 34 && !welt.freieSicht(auge, v5.set(v1.x, welt.hoehe(v1.x, v1.z) + 1.9, v1.z))) continue;
    tier.x = v1.x; tier.z = v1.z; tier.w = Math.atan2(sp.x - v1.x, sp.z - v1.z); tier.v = 0; return true;
  }
  return false;
}

/* Der Lauerer: hinter einer Tanne stehen, hervorschauen, sich ertappt wieder verstecken */
const versteckOrt = (b, seite) => { const a = Math.atan2(b.x - sp.x, b.z - sp.z), h = 1.15 * b.s + 0.2, q = seite * (1.8 * b.s + 0.5); return { x: b.x + Math.sin(a) * h + Math.cos(a) * q, z: b.z + Math.cos(a) * h - Math.sin(a) * q }; };
const guckSeite = b => { const s = Math.random() < 0.5 ? -1 : 1; for (const q of [s, -s]) { const o = versteckOrt(b, q); if (welt.freieSicht(auge, v5.set(o.x, welt.hoehe(o.x, o.z) + 2.1, o.z))) return q; } return 0; };
function versteckenAn() {
  const t = tier, l = []; for (const b of welt.tannen) { const e = Math.hypot(b.x - sp.x, b.z - sp.z); if (e > 11 && e < 27 && b.s < 1.32 && b !== t.baum && Math.hypot(b.x, b.z) < 98) l.push([b, Math.hypot(b.x - t.x, b.z - t.z) * 0.6 + Math.abs(e - 17) + winkelZu(b.x, b.z) * 3 + Math.random() * 7]); }
  const b = l.sort((p, q) => p[1] - q[1]).slice(0, 14).find(q => guckSeite(q[0]))?.[0]; if (!b) return false;
  const neu = t.zustand !== 'verstecken', rest = t.zt; wechsel('verstecken', neu ? 42 : rest); if (neu) t.mal = 0; Object.assign(t, { baum: b, da: false, guckt: false, guckUhr: 0, ertappt: 0, unterwegs: 0, aufmerk: 0.6 }); return true;
}
function verstecken(dt, d) {
  const t = tier, ort = versteckOrt(t.baum, t.guckt), weg = Math.hypot(ort.x - t.x, ort.z - t.z);
  if (!t.da) { t.unterwegs += dt; laufen(ort.x, ort.z, d > 34 ? 6.4 : 4.8, 4, dt); if (weg < 2.4) { t.da = true; t.guckUhr = 0.8 + Math.random(); } else if (t.fest > 1 || t.unterwegs > 17) return genug(); }
  else {
    gleiten(ort.x, ort.z, t.guckt ? 2.6 : 4.6, dt); zuwenden(dt, 5); if (!t.guckt || weg < 0.5 || (t.hin += dt) > 2.2) t.guckUhr -= dt;
    if (t.guckt) {
      if (weg < 0.8 && sichtbar(t.x, t.z, 2)) { if (!t.erkannt) { t.erkannt = true; Ton.schreck(klemm(0.95 - d / 40, 0.3, 0.8)); hinweis('Da! Hinter der Tanne!'); } if (winkelZu(t.x, t.z) < 0.15) t.ertappt += dt; }
      if (t.ertappt > 0.75 || t.guckUhr < 0) { if (t.ertappt > 0.75) Ton.husch(vonOrt(t.x, t.z).pan * 0.8); t.guckt = 0; t.guckUhr = 1.3 + Math.random() * 2.2; t.mal++; }
    } else if (t.guckUhr < 0 && weg < 0.8) {
      if (t.mal > 6) return genug(); if ((t.ertappt > 0.75 && Math.random() < 0.6) || t.mal === 3) { t.mal++; if (versteckenAn()) return; }
      t.guckt = guckSeite(t.baum); if (!t.guckt) { if (!versteckenAn()) genug(); return; } t.guckUhr = 1.4 + Math.random() * 1.6; t.hin = 0; t.ertappt = 0; t.erkannt = false; ortTon('ast', t.x, t.z, 0.4);
    }
  }
  if (d < 7.5) { t.baum = null; if (Math.random() < 0.6) { Ton.schreck(1.1); drohen(); } else { Ton.husch(vonOrt(t.x, t.z).pan); fliehen(6); } } else if (t.zt < 0) genug();
}

/* Der Nebelschrat: steht still, solange du ihn ansiehst. Schaust du weg, steht er näher. */
function starrenAn() { const t = tier, d = zumSpieler(); if (d > 75) return false; wechsel('starren', 48); Object.assign(t, { weit: klemm(d, 18, 25), an: 0, unbemerkt: 0, frisch: true, sprung: 0, aufmerk: 0.6 }); return true; }
function starren(dt, d) {
  const t = tier, da = d < 46 && sichtbar(t.x, t.z, 1.9 * t.o.groesse); stehen(dt); zuwenden(dt, da ? 1.2 : 4); t.sprung -= dt;
  if (da) {
    if (t.frisch) { t.frisch = false; Ton.schreck(klemm(1.3 - d / 24, 0.35, 1.2)); ruettel = Math.max(ruettel, 0.25); hinweis('Schau nicht weg!'); }
    t.unbemerkt = 0; t.an += dt; if (d < 6) return drohen(); if (t.an > 6 && d > 11) { t.an = 0; return wechsel('werfen', 1); }
  } else {
    t.unbemerkt += dt; const nah = t.weit < 7.6 && d < 10;
    if (nah) { if (t.atem > 0) { t.atem = 0; Ton.atmen(vonOrt(t.x, t.z).pan, 0.95); flackern(0.9); } if (t.unbemerkt > 3) { Ton.schreck(0.8); return drohen(); } }
    else if (t.unbemerkt > (t.frisch ? 3.4 : 0.5) && t.sprung < 0) {
      const neu = Math.max(6.6, Math.min(t.weit, d) * (t.frisch && t.weit > 17 ? 1 : 0.72));
      if (umsetzen(neu, neu * 0.15, true, Math.random() * TAU, TAU)) { t.weit = neu * 0.999; if (t.weit > 17) t.weit = 16.9; t.frisch = true; t.unbemerkt = 0; t.atem = 1; t.an = 0; t.sprung = 1.5; abdruck(t.x, t.z, t.w, 1); abdruck(t.x, t.z, t.w, -1); ortTon('ast', t.x, t.z, 0.35); } else t.sprung = 0.4;
    }
  }
  if (t.zt < 0) genug();
}

/* Der Moorschlinger: nur die Augen über Wasser, und er kommt dorthin, wo du am Ufer stehst */
function tauchenAn() {
  const t = tier; let see = null, bester = 24; for (const s of welt.revier.wasser) { const e = Math.hypot(sp.x - s[0], sp.z - s[1]) - s[2]; if (e < bester && Math.hypot(t.x - s[0], t.z - s[1]) < 70) { bester = e; see = s; } } if (!see) return false;
  wechsel('tauchen', 46); Object.assign(t, { see, nass: false, unten: 0, versatz: 0, ertappt: 0, erkannt: false, blubb: 1, aufmerk: 0.6 }); return true;
}
function wasserSpritzt(n) { for (let i = 0; i < 3; i++) funken(v3.set(tier.x + Math.random() - 0.5, WASSER + 0.3 + i * 0.5, tier.z + Math.random() - 0.5), i ? '#d6ece4' : '#7fb0a4', n / 3); }
function tauchen(dt, d) {
  const t = tier, [sx, sz, sr] = t.see, g = t.o.groesse, vomSee = Math.hypot(sp.x - sx, sp.z - sz), a = Math.atan2(sp.x - sx, sp.z - sz) + t.versatz, r = klemm(vomSee - 3, 0, sr * 0.72), zx = sx + Math.sin(a) * r, zz = sz + Math.cos(a) * r;
  if (!t.nass) { laufen(sx, sz, 5.4, 3.6, dt); if (welt.tief(t.x, t.z) > 0.9) { t.nass = true; ortTon('platsch', t.x, t.z, 1); wasserSpritzt(18); } else if (t.fest > 1.4 || t.zt < 22) genug(); return; }
  t.unten -= dt; t.blubb -= dt; t.sinkSoll = Math.max(welt.hoehe(t.x, t.z), WASSER - 0.9) - WASSER - 0.16 + AUGE_H * g + (t.unten > 0 ? 0.7 : 0);
  const da = t.unten < -0.4 && sichtbar(t.x, t.z, 0.2), direkt = da && winkelZu(t.x, t.z) < 0.14; gleiten(zx, zz, t.unten > 0 ? 4.4 : direkt ? 0 : 1.5, dt); zuwenden(dt, 4);
  if (t.blubb < 0) { t.blubb = 2 + Math.random() * 2; if (d < 40) ortTon('blubbern', t.x, t.z, 0.6); }
  if (da && !t.erkannt) { t.erkannt = true; Ton.schreck(klemm(1 - d / 36, 0.3, 0.8)); hinweis('Augen im Wasser! Weg vom Ufer!'); }
  if (direkt) { t.ertappt += dt; if (t.ertappt > 1.2) { t.ertappt = 0; t.unten = 1.6 + Math.random() * 1.4; t.versatz = klemm(t.versatz + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6), -1.2, 1.2); ortTon('blubbern', t.x, t.z, 0.9); } } else t.versatz *= 1 - dt * 0.12;
  if (t.unten <= 0 && t.sink > 0.8 && (d < 8.5 || (d < 12 && welt.tief(sp.x, sp.z) > 0.1))) { ortTon('platsch', t.x, t.z, 1.4); wasserSpritzt(30); Ton.schreck(1.1); drohen(); t.zt = 0.7; }
  else if (vomSee - sr > 32 || t.zt < 0) genug();
}
function wellenZeigen() {
  const an = tier.zustand === 'tauchen' && tier.nass; if (an && !tier.wellen) tier.wellen = [0, 1, 2].map(() => { const m = new T.Mesh(new T.RingGeometry(0.86, 1, 30).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#a9d3c6', transparent: true, depthWrite: false })); m.renderOrder = 1; welt.szene.add(m); return m; });
  tier.wellen?.forEach((m, i) => { m.visible = an; if (!an) return; const p = (zeit * 0.42 + i / 3) % 1; m.position.set(tier.x, WASSER + 0.03, tier.z); m.scale.setScalar(0.35 + p * 2.4); m.material.opacity = (1 - p) * 0.38; });
}

/* Der Bleiche: Spuren, die ins Nichts führen, und eingegraben im Schnee warten */
function falscheFaehrte(x, z, w, n, alter) {
  let s = 1; const kurve = (Math.random() - 0.5) * 0.07; for (let i = 0; i < n; i++) { w += kurve + Math.sin(i * 0.4) * 0.05; v1.set(x + Math.sin(w) * 0.95, 0, z + Math.cos(w) * 0.95); welt.stossen(v1, 0.6); x = v1.x; z = v1.z; s = -s; abdruck(x, z, w, s, alter + (n - i) * 0.9); }
  jagd.sackgassen.push({ x, z, da: true });
}
function lauernAn() {
  const t = tier, tief = (AUGE_H - 0.3) * t.o.groesse; if (zumSpieler() > 90 || !umsetzen(21, 12, false, Math.atan2(-Math.sin(sp.blick), -Math.cos(sp.blick)), 2.2, 0.9)) return false;
  wechsel('lauern', 44); t.sink = t.sinkSoll = tief; t.ertappt = 0; t.aufmerk = 0.6; return true;
}
function lauern(dt, d) {
  const t = tier; t.sinkSoll = (AUGE_H - 0.3) * t.o.groesse; stehen(dt); zuwenden(dt, 1.5); if (d < 12 && winkelZu(t.x, t.z) < 0.1 && sichtbar(t.x, t.z, 0.4)) t.ertappt += dt;
  if (d < 6.8 || t.ertappt > 1.3) { ortTon('schnee', t.x, t.z, 1.5); Ton.schreck(1.2); for (let i = 0; i < 3; i++) funken(v3.set(t.x, welt.hoehe(t.x, t.z) + 0.3 + i * 0.5, t.z), '#ffffff', 12); hinweis('Er war im Schnee!'); drohen(); t.zt = 0.75; }
  else if (d > 44 || t.zt < 0) { if (t.zt < 0 || !lauernAn()) genug(); }
}
function sackgassen() {
  for (const s of jagd.sackgassen) if (s.da && Math.hypot(s.x - sp.x, s.z - sp.z) < 3.4) { s.da = false; melden('Die Spur hört einfach auf …', 3.2); Ton.schreck(0.3); flackern(0.6); if (['wandern', 'rast', 'lauschen'].includes(tier.zustand)) lauernAn(); }
}

/* Der Alpha: kommt von allein, kreist dich ein und flieht nie */
function lampeAus(s) { if (welt.istDunkel() < 0.55 || thermo || zeit < jagd.lampeUhr) return; const j = jagd; j.lampeUhr = zeit + 18; dunkelBis = zeit + s; Ton.lampe(); setTimeout(() => zustand === 'jagd' && jagd === j && Ton.lampe(), s * 1000); }
function jagenAn() { wechsel('jagen', 1e9); tier.aufmerk = 1; tier.naechsterRuf = Math.min(tier.naechsterRuf, 1.5); return true; }
function jagen(dt, d) {
  const t = tier; if (t.fest > 0.7) { t.fest = 0; t.bogen = zeit + 1.6; t.dir = -(t.dir || 1); } const b = zeit < t.bogen ? t.dir * 14 : Math.sin(zeit * 0.7) * 4, a = Math.atan2(sp.x - t.x, sp.z - t.z);
  laufen(sp.x + Math.cos(a) * b, sp.z - Math.sin(a) * b, (d > 46 ? 4.6 : 2.7) * t.o.tempo, 2.6, dt); t.naechsterRuf -= dt; if (t.naechsterRuf < 0) { t.naechsterRuf = 11 + Math.random() * 6; ortTon(d > 45 ? 'heulen' : 'bruellen', t.x, t.z, 0.9, tiefe()); marke('laut', t.x, t.z, 6); hinweis('Er hat dich gerochen. Er kommt!'); }
  const k = jagd.koeder.find(q => q.rest > 0 && Math.hypot(q.x - t.x, q.z - t.z) < 40); if (k && d > 16) { wechsel('koeder', 60); t.ziel = k; t.aufmerk = 0.2; return; }
  if (d < 25 && (d < 15 || siehtMich())) kreisenAn(2.4 + Math.random() * 2, 17);
}
function kreisenAn(dauer, weit) { wechsel('kreisen', dauer); Object.assign(tier, { dir: Math.random() < 0.5 ? -1 : 1, kreis: weit, aufmerk: 1 }); lampeAus(2.6); }
function kreisen(dt, d, renn) {
  const t = tier, a = Math.atan2(t.x - sp.x, t.z - sp.z) + t.dir * 0.6; laufen(sp.x + Math.sin(a) * t.kreis, sp.z + Math.cos(a) * t.kreis, renn * 0.74, 5, dt); if (t.fest > 0.5) { t.fest = 0; t.dir = -t.dir; }
  if (d > 50) jagenAn(); else if (t.zt < 0) { if (d > 32) jagenAn(); else if (d > 12 && Math.random() < 0.22 && siehtMich()) wechsel('werfen', 1); else drohen(); }
}

/* Er hat dich: einen Moment lang ist nur noch sein Gesicht da */
function packen() {
  if (sp.schonung > 0) return fliehen(8);
  if (zoom) zielen(false); if (thermo) waermebild(false); loslassen(); wechsel('packen', 1.15);
  const a = Math.atan2(tier.x - sp.x, tier.z - sp.z), r = 1.3 * tier.o.groesse; tier.x = sp.x + Math.sin(a) * r; tier.z = sp.z + Math.cos(a) * r; tier.w = a + Math.PI; tier.v = 0; tier.vonQ = kamera.quaternion.clone();
  sp.blick = Math.atan2(-Math.sin(a), -Math.cos(a)); sp.nick = 0.12; sp.vx = sp.vz = 0; Ton.schreck(1.3); Ton.bruellen(0, 1.5, tiefe()); ruettel = 1; $('#hud').classList.add('pack'); try { navigator.vibrate?.([60, 40, 300]); } catch { /* nicht erlaubt */ }
}

/* ---------- Grusel: Nacht, Angst, flackernde Lampe und Dinge im Augenwinkel ---------- */
let angst = 0, flackerBis = 0, dunkelBis = 0;
const hinten = (weit, seite = 0) => ({ x: sp.x + Math.sin(sp.blick) * weit + Math.cos(sp.blick) * seite, z: sp.z + Math.cos(sp.blick) * weit - Math.sin(sp.blick) * seite });
function flackern(s) { if (welt.istDunkel() < 0.55 || thermo) return; flackerBis = zeit + s; Ton.lampe(); }
function lampeRegeln() { welt.flacker = zeit < dunkelBis ? 0 : zeit < flackerBis && !ruhig ? (Math.sin(zeit * 16) + Math.sin(zeit * 9.3) > -0.1 ? 1 : 0.18) : 1 - 0.05 * Math.sin(zeit * 3.1) * Math.sin(zeit * 1.3); }
function gruseln(dt) {
  const z = tier.zustand, d = zumSpieler(), r = welt.revier, j = jagd; j.grusel -= dt;
  const soll = z === 'betaeubt' ? 0 : z === 'drohen' || z === 'angriff' || z === 'packen' ? 1 : z === 'kreisen' ? 0.9 : ['pirschen', 'starren', 'tauchen', 'verstecken', 'jagen'].includes(z) ? 0.45 + 0.4 * glatt(30, 10, d) : 0.12 + 0.6 * glatt(45, 13, d);
  angst = misch(angst, soll, klemm(dt * (soll > angst ? 1.6 : 0.6), 0, 1)); welt.dunkelheit(misch(r.dunkel[0], r.dunkel[1], glatt(0, 90, j.dauer)));
  j.angstUhr = (j.angstUhr || 0) - dt; if (j.angstUhr < 0) { j.angstUhr = 0.2; Ton.angst(angst); $('#duester').style.opacity = (0.42 + 0.58 * angst).toFixed(2); }
  if (j.dauer > 32 && j.tag < 1) { j.tag = 1; melden('Es wird dunkel …'); } if (j.dauer > 85 && j.tag < 2) { j.tag = 2; melden('Jetzt ist es Nacht. Er sieht dich besser als du ihn.', 3.2); }
  j.dunst = klemm(j.dunst + (z === 'starren' ? dt * 0.45 : -dt * 0.3), 0, 1); welt.nebel(j.dunst); sackgassen();
  lampeRegeln(); if (z !== 'betaeubt' && z !== 'packen' && d < 20 && Math.random() < dt * 0.09) flackern(0.5);
  if (j.grusel < 0) { j.grusel = 20 + Math.random() * 22; if (z === 'wandern' || z === 'rast') spuk(); }
  const p = j.phantom; if (p) { p.t -= dt; p.x += p.vx * dt; p.z += p.vz * dt; p.m.position.set(p.x, welt.hoehe(p.x, p.z) + Math.abs(Math.sin(p.t * 11)) * 0.12, p.z); p.m.visible = !thermo; if (p.t < 0) { welt.szene.remove(p.m); p.stoff.dispose(); j.phantom = null; } }
  const a = j.augen; if (a) {
    a.t -= dt; const w = Math.abs(winkelDiff(Math.atan2(-(a.x - sp.x), -(a.z - sp.z)), sp.blick)), e = Math.hypot(a.x - sp.x, a.z - sp.z); if (w < 0.13) a.an += dt; const weg = a.an > 0.45 || a.t < 0 || e < 12; a.deck = klemm(a.deck + (weg ? -dt * 5 : dt * 0.9), 0, 0.95);
    augenSetzen(a.g, e, thermo ? 0 : a.deck * (Math.sin(zeit * 1.7) > 0.96 ? 0.05 : 1)); if (weg && a.deck <= 0) { welt.szene.remove(a.g); a.g.userData.m.dispose(); j.augen = null; if (a.an > 0.45) Ton.husch(0); }
  }
  if (j.schritte > 0) { j.schrittUhr -= dt; if (j.schrittUhr < 0) { j.schrittUhr = 0.52; j.schritte--; const q = hinten(4 + j.schritte); ortTon('stampf', q.x, q.z, 0.75); if (!j.schritte) ortTon('ast', q.x, q.z, 0.8); } }
}
function spuk(art = -1) {
  const j = jagd, dunkel = welt.istDunkel() > 0.6; if (art < 0) do { art = Math.floor(Math.random() * 6); } while (art === j.letzterSpuk || (!dunkel && (art === 1 || art === 4))); j.letzterSpuk = art;
  if (art === 0) { /* Eine schwarze Gestalt rennt vor dir quer durch den Wald */
    const s = Math.random() < 0.5 ? -1 : 1, q = hinten(-19 - Math.random() * 5, -s * 9), st = tier.k.stand, ph = st.phase; st.phase = 1.2; bewegeBestie(tier.k, zeit, 0, 8, 0, 0); st.phase = ph;
    const m = tier.k.wurzel.clone(true), dunkelStoff = new T.MeshBasicMaterial({ color: '#030507', fog: false }); m.traverse(o => { if (o.isMesh) o.material = dunkelStoff; else if (o.isSprite) o.visible = false; });
    const vx = Math.cos(sp.blick) * s * 10.5, vz = -Math.sin(sp.blick) * s * 10.5; m.rotation.y = Math.atan2(vx, vz); welt.szene.add(m); j.phantom = { m, stoff: dunkelStoff, x: q.x, z: q.z, vx, vz, t: 1.75 }; Ton.husch(-s * 0.7); Ton.schreck(0.35);
  } else if (art === 1) { /* Ein Augenpaar zwischen den Bäumen; siehst du hin, ist es weg */
    for (let i = 0; i < 14; i++) { const q = hinten(-20 - Math.random() * 10, (Math.random() < 0.5 ? -1 : 1) * (W < H ? 5 + Math.random() * 4 : 9 + Math.random() * 8)), p = new T.Vector3(q.x, welt.hoehe(q.x, q.z) + 1.9, q.z); if (!welt.freieSicht(auge, p)) continue; const g = augenPaar(tier.o.auge); g.position.copy(p); welt.szene.add(g); g.rotation.y = sp.blick; j.augen = { g, x: q.x, z: q.z, t: 9, an: 0, deck: 0 }; break; }
  } else if (art === 2) { j.schritte = 6; j.schrittUhr = 0; } else if (art === 3) { Ton.schrei(Math.random() * 1.6 - 0.8, 0.3); flackern(0.7); }
  else if (art === 4) { flackern(0.7); dunkelBis = zeit + 2.3; j.schritte = 3; j.schrittUhr = 0.8; Ton.atmen(Math.random() < 0.5 ? -0.8 : 0.8, 0.7); setTimeout(() => zustand === 'jagd' && Ton.lampe(), 2300); }
  else { const q = hinten(-8, Math.random() * 6 - 3); kraehenLos(q.x, q.z); }
}
/* Im Wasser schläft er nicht ein, sondern torkelt erst ans nächste Ufer */
function ufer() {
  tier.ufer = null; if (welt.tief(tier.x, tier.z) < 0.05) return;
  for (let r = 1.5; r < 45; r += 1.5) for (let i = 0; i < 20; i++) { const x = tier.x + Math.cos(i * 0.314) * r, z = tier.z + Math.sin(i * 0.314) * r; if (welt.hoehe(x, z) > WASSER + 0.25 && Math.hypot(x, z) < 100) { v1.set(x, 0, z); welt.stossen(v1, 1); tier.ufer = { x: v1.x, z: v1.z }; return; } }
}
function tierGetroffen(ueberrascht) {
  const t = tier; if (t.zustand === 'betaeubt') return;
  t.leben -= wert('pfeil') * (ueberrascht ? 2 : 1); jagd.treffer++;
  ortTon('treffer', t.x, t.z, 1); $('#wach').hidden = false; wachBalken();
  if (t.netz && t.leben <= 0) { welt.szene.remove(t.netz); t.netz = null; }
  if (t.leben <= 0) {
    wechsel('betaeubt'); ufer(); jagd.fangZeit = jagd.dauer; Ton.sieg(); marke('ziel', t.x, t.z, 1e9);
    melden('Er schläft! Geh hin und leg ihm den Peilsender an.', 5); return;
  }
  melden(ueberrascht ? 'Überraschungstreffer, zählt doppelt!' : ['Getroffen!', 'Der sitzt!', 'Volltreffer!'][jagd.treffer % 3]);
  if (t.zustand === 'falle') return;
  if (t.zustand === 'angriff' || t.zustand === 'drohen') { wechsel('taumeln', 1.1); return; }
  t.wut++;
  ortTon('bruellen', t.x, t.z, 0.8, tiefe());
  if (zumSpieler() < 45 && Math.random() < t.o.mut + 0.12 * t.wut) drohen(); else fliehen();
}
const wachBalken = () => { $('#wBalken').style.width = klemm((tier.leben / tier.o.leben) * 100, 0, 100) + '%'; $('#wName').textContent = tier.leben > 0 ? 'Wie wach: ' + tier.o.wesen : tier.o.wesen + ' schläft'; };

/* ---------- Spieler ---------- */
function autsch(x, z, text) {
  if (sp.schonung > 0 || zustand !== 'jagd') return;
  sp.herzen--; sp.schonung = 2.2; jagd.verletzt = true; ruettel = 1; Ton.au();
  const a = Math.atan2(sp.x - x, sp.z - z); sp.stossX = Math.sin(a) * 9; sp.stossZ = Math.cos(a) * 9;
  const v = $('#treffer'); v.classList.add('an'); requestAnimationFrame(() => requestAnimationFrame(() => v.classList.remove('an')));
  try { navigator.vibrate?.(180); } catch { /* nicht erlaubt */ }
  herzen(); if (sp.herzen <= 0) return jagdEnde('ko'); melden(text);
}
function steinWurf() {
  const m = new T.Mesh(baueStein(wuerfel(3), tier.o.stein), stoff()), s = 0.34 * tier.o.groesse; m.scale.setScalar(s);
  const h = welt.hoehe(tier.x, tier.z) + 2.6 * tier.o.groesse, d = zumSpieler(), t = klemm(d / 17, 0.55, 1.7), zy = auge.y - 0.4;
  m.position.set(tier.x, h, tier.z); welt.szene.add(m);
  jagd.steine.push({ m, v: new T.Vector3((sp.x - tier.x) / t, (zy - h) / t + 4.9 * t, (sp.z - tier.z) / t), t: 4 }); ortTon('wurf', tier.x, tier.z, 1);
}
/* Zielhilfe: passt die Richtung an, wenn das Fadenkreuz schon fast stimmt */
function aufZiel() {
  if (tier.zustand === 'betaeubt') return false;
  /* Rot wird das Fadenkreuz nur, wenn ein Körperteil wirklich frei zu sehen ist: Rumpf, Kopf oder Beine */
  const g = tier.o.groesse; kamera.getWorldDirection(v1); let bester = null;
  for (const h of tier.sink > 0.8 ? [AUGE_H + 0.06] : [1.45, 2.1, 0.75]) {
    koerper(h).sub(auge); const d = v2.length(); if (d > 75) return false;
    const w = v1.angleTo(v2), grenze = (S.set.hilfe ? (zoom ? 0.03 : 0.055) : 0) + 0.42 * g / d;
    if (w < grenze && (!bester || w < bester.w) && welt.freieSicht(auge, koerper(h))) bester = { d, w, h };
  }
  return bester || false;
}
function schiessen() {
  if (zustand !== 'jagd' || tier.zustand === 'packen') return;
  Ton.start();
  if (sp.lade < 1) return;
  if (jagd.pfeile <= 0) { Ton.leer(); melden('Keine Pfeile mehr! Nachschub liegt in der Kiste an der Hütte.'); marke('huette', ...LAGER.kiste, 8); return; }
  jagd.pfeile--; sp.lade = 0; jagd.schuesse++; Ton.schuss(); setTimeout(() => zustand === 'jagd' && jagd.pfeile > 0 && Ton.laden(), wert('lader') * 550);
  const r = kamera.getWorldDirection(new T.Vector3()), hit = aufZiel(), v = 95;
  if (hit && S.set.hilfe) { koerper(hit.h); const t = hit.d / v, fahr = tier.zustand === 'taumeln' ? 0 : tier.v; v2.x += Math.sin(tier.w) * fahr * t; v2.z += Math.cos(tier.w) * fahr * t; r.copy(v2.sub(auge).normalize()); }
  const m = bauePfeil(); m.position.copy(auge).addScaledVector(r, 0.6); m.position.y -= 0.08; m.lookAt(v3.copy(m.position).add(r)); welt.szene.add(m);
  jagd.fliegend.push({ m, r: r.multiplyScalar(v), weg: 0, frei: VERBORGEN.includes(tier.zustand) || (tier.aufmerk < 0.5 && ['wandern', 'rast', 'koeder', 'lauschen'].includes(tier.zustand)) });
  gewehr.userData.stoss = 1; ruettel = Math.max(ruettel, 0.12); sp.laerm = 26; if (jagd.tipp === 4) jagd.tippFertig = true; anzeigePfeile();
}
function pfeileFliegen(dt) {
  jagd.fliegend = jagd.fliegend.filter(p => {
    const l = p.r.length() * dt, n = Math.ceil(l / 0.35);
    for (let i = 0; i < n; i++) {
      p.m.position.addScaledVector(p.r, dt / n); p.weg += l / n; const q = p.m.position, g = tier.o.groesse, h = q.y - fuss();
      if (tier.zustand !== 'betaeubt' && Math.hypot(q.x - tier.x, q.z - tier.z) < 0.68 * g && h > 0 && h < 2.6 * g) { funken(q, '#ffb27a', 10); welt.szene.remove(p.m); tierGetroffen(p.frei); return false; }
      for (const t of jagd.tiere) if (!t.schlaf && Math.hypot(q.x - t.x, q.z - t.z) < t.radius && q.y - welt.hoehe(t.x, t.z) < t.hoehe && q.y > welt.hoehe(t.x, t.z)) {
        t.schlaf = 25; welt.szene.remove(p.m); ortTon('treffer', t.x, t.z, 0.6); jagd.strafe += 50; melden(t.art === 'hirsch' ? 'Das war ein Hirsch! $50 Strafe.' : 'Das war ein Hase! $50 Strafe.'); return false;
      }
      const nass = q.y < WASSER, boden = nass || q.y < welt.hoehe(q.x, q.z);
      if (boden || welt.trifftBaum(q.x, q.y, q.z)) {
        funken(q, nass ? '#bfe0d8' : boden ? welt.revier.boden[2] : '#c9a06a', 6); if (nass) { p.m.visible = false; ortTon('platsch', q.x, q.z, 0.35); } else ortTon('holz', q.x, q.z, boden ? 0.2 : 0.5); setTimeout(() => welt?.szene.remove(p.m), 15000);
        if (Math.hypot(q.x - tier.x, q.z - tier.z) < 16 && ['wandern', 'rast', 'lauschen', 'koeder', 'pirschen', 'starren', 'jagen', ...VERBORGEN].includes(tier.zustand)) reagieren(); return false;
      }
    }
    if (p.weg > 110) { welt.szene.remove(p.m); return false; } return true;
  });
  jagd.steine = jagd.steine.filter(s => {
    s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 7; s.m.rotation.z += dt * 5; s.t -= dt; const q = s.m.position;
    if (Math.hypot(q.x - sp.x, q.z - sp.z) < 0.85 && Math.abs(q.y - auge.y + 0.5) < 1.1) { autsch(q.x - s.v.x, q.z - s.v.z, 'Ein Stein! Weich zur Seite aus.'); welt.szene.remove(s.m); return false; }
    if (q.y < welt.hoehe(q.x, q.z)) { funken(q, welt.revier.boden[0], 10); ortTon('stampf', q.x, q.z, 0.8); welt.szene.remove(s.m); return false; }
    return s.t > 0 || (welt.szene.remove(s.m), false);
  });
  jagd.funken = jagd.funken.filter(f => { f.t -= dt; f.m.material.opacity = klemm(f.t * 1.8, 0, 1); f.v.y -= 7 * dt; f.m.position.addScaledVector(f.v, dt); return f.t > 0 || (welt.szene.remove(f.m), f.m.material.dispose(), false); });
}
function funken(p, farbe, n) { for (let i = 0; i < n; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: punktBild, color: farbe, transparent: true, depthWrite: false })); m.scale.setScalar(0.12 + Math.random() * 0.22); m.position.copy(p); welt.szene.add(m); jagd.funken.push({ m, t: 0.4 + Math.random() * 0.4, v: new T.Vector3((Math.random() - 0.5) * 4, Math.random() * 3.5, (Math.random() - 0.5) * 4) }); } }

const eingabe = { x: 0, y: 0, tasten: {} };
function spielerSchritt(dt) {
  if (tier.zustand === 'packen') { sp.v = 0; sp.rennt = false; return; }
  const T_ = eingabe.tasten; let ix = eingabe.x + ((T_.d || T_.arrowright ? 1 : 0) - (T_.a || T_.arrowleft ? 1 : 0)), iy = eingabe.y + ((T_.w || T_.arrowup ? 1 : 0) - (T_.s || T_.arrowdown ? 1 : 0));
  const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  const willRennen = (T_.shift || stick.rennt) && iy > 0.25, rennt = willRennen && sp.puste > 0.02 && !sp.erschoepft && !zoom;
  if (rennt && sp.schleicht) schleichen(false);
  sp.puste = klemm(sp.puste + (rennt ? -dt / 6.5 : dt / 7), 0, 1); if (sp.puste <= 0.02) sp.erschoepft = true; if (sp.puste > 0.3) sp.erschoepft = false;
  const tief = welt.tief(sp.x, sp.z), tempo = (rennt ? 6.7 : sp.schleicht ? 1.9 : 3.8) * (zoom ? 0.55 : 1) * (tief > 0.15 ? 0.6 : 1);
  const s = Math.sin(sp.blick), c = Math.cos(sp.blick), wx = (-s * iy + c * ix) * tempo, wz = (-c * iy - s * ix) * tempo;
  sp.vx = misch(sp.vx || 0, wx, klemm(dt * 9, 0, 1)); sp.vz = misch(sp.vz || 0, wz, klemm(dt * 9, 0, 1));
  const ax = sp.x, az = sp.z; v1.set(sp.x + (sp.vx + sp.stossX) * dt, 0, sp.z + (sp.vz + sp.stossZ) * dt); sp.stossX *= Math.exp(-dt * 5); sp.stossZ *= Math.exp(-dt * 5);
  if (welt.tief(v1.x, v1.z) > 0.95) { if (welt.tief(v1.x, az) < 0.95) v1.z = az; else if (welt.tief(ax, v1.z) < 0.95) v1.x = ax; else v1.set(ax, 0, az); }
  welt.stossen(v1, 0.35);
  if (tier.zustand === 'betaeubt') { const d = Math.hypot(v1.x - tier.x, v1.z - tier.z), m = 1.25 * tier.o.groesse; if (d < m && d > 0.01) { v1.x = tier.x + ((v1.x - tier.x) / d) * m; v1.z = tier.z + ((v1.z - tier.z) / d) * m; } }
  sp.x = v1.x; sp.z = v1.z; const w = Math.hypot(sp.x - ax, sp.z - az); sp.v = w / Math.max(dt, 0.001); sp.gesamt = (sp.gesamt || 0) + w;
  const schritt = rennt ? 1.7 : sp.schleicht ? 0.95 : 1.25, vor = Math.floor(sp.weg / schritt); sp.weg += w;
  if (Math.floor(sp.weg / schritt) !== vor) { Ton.schritt((rennt ? 0.34 : sp.schleicht ? 0.05 : 0.15) * (0.5 + wert('stiefel') * 0.5), welt.revier.id === 'frostkamm'); if (tief > 0.1) sp.laerm += 4; }
  const soll = sp.v < 0.4 ? 0 : (rennt ? 34 : sp.schleicht ? 5 : 16) * wert('stiefel') * klemm(sp.v / tempo, 0.3, 1) * (tief > 0.15 ? 1.4 : 1);
  sp.laerm = misch(sp.laerm, soll, klemm(dt * (soll > sp.laerm ? 6 : 2.2), 0, 1));
  sp.hoch = misch(sp.hoch, sp.schleicht ? 1.08 : 1.68, klemm(dt * 8, 0, 1)); sp.schonung -= dt; sp.lade = Math.min(1, sp.lade + dt / wert('lader')); sp.ruf = Math.min(1, sp.ruf + dt / 22);
  if (thermo) { sp.akku -= dt / wert('akku'); if (sp.akku <= 0) { sp.akku = 0; waermebild(false); melden('Akku leer. Lädt sich langsam wieder auf.'); } } else sp.akku = Math.min(1, sp.akku + dt / 34);
  sp.rennt = rennt; $('#stick').classList.toggle('renn', rennt);
}
function kameraSetzen(dt) {
  const wipp = ruhig ? 0 : 1, p = (sp.weg / (sp.rennt ? 1.7 : 1.25)) * Math.PI, a = klemm(sp.v / 6, 0, 1) * wipp;
  auge.set(sp.x, Math.max(welt.hoehe(sp.x, sp.z), WASSER - 0.9) + sp.hoch + Math.sin(p * 2) * 0.035 * a, sp.z);
  ruettel = Math.max(0, ruettel - dt * 1.6); const q = ruettel * ruettel * wipp;
  const fovZ = (W < H ? 76 : 62), fov = zoom ? 17 : fovZ + (sp.rennt ? 6 : 0); kamera.fov = misch(kamera.fov, fov, klemm(dt * 10, 0, 1)); kamera.updateProjectionMatrix();
  if (tier.zustand === 'packen') {
    const t = glatt(0, 0.17, 1.15 - tier.zt); tier.k.kopf.getWorldPosition(v3); kamera.fov = 62; kamera.updateProjectionMatrix();
    v1.set(v3.x + Math.sin(tier.w) * 0.98 * tier.o.groesse, v3.y - 0.1, v3.z + Math.cos(tier.w) * 0.98 * tier.o.groesse); kamera.position.lerpVectors(auge, v1, t); kamera.up.copy(HOCH); kamera.lookAt(v3.x, v3.y - 0.02, v3.z);
    drehQ.copy(kamera.quaternion); kamera.quaternion.copy(tier.vonQ).slerp(drehQ, t); const r = 0.05 * wipp; kamera.position.x += (Math.random() - 0.5) * r; kamera.position.y += (Math.random() - 0.5) * r; kamera.rotation.z += (Math.random() - 0.5) * r * 1.6; return;
  }
  if (fahrt > 0) {
    fahrt = Math.max(0, fahrt - dt / 1.3); const t = glatt(0, 1, 1 - fahrt); kamera.position.lerpVectors(jagd.vonPos, auge, t);
    kamera.quaternion.copy(jagd.vonQ).slerp(drehQ.setFromEuler(new T.Euler(sp.nick, sp.blick, 0, 'YXZ')), t); return;
  }
  kamera.position.copy(auge); kamera.rotation.set(sp.nick + (Math.random() - 0.5) * q * 0.12, sp.blick + (Math.random() - 0.5) * q * 0.12, Math.sin(p) * 0.006 * a + (Math.random() - 0.5) * q * 0.08);
}
function waffeSetzen(dt) {
  const u = gewehr.userData, hoch = W < H, a = klemm(sp.v / 6, 0, 1) * (ruhig ? 0 : 1), p = (sp.weg / 1.25) * Math.PI; u.stoss = Math.max(0, (u.stoss || 0) - dt * 5); const hl = misch(1, 0.42, welt.istDunkel()); waffenSonne.intensity = welt.revier.licht[1] * 0.8 * hl; waffenHimmel.intensity = welt.revier.licht[4] * hl;
  const lad = sp.lade < 1 ? Math.sin(klemm(sp.lade * 1.1, 0, 1) * Math.PI) : 0; u.renn = misch(u.renn || 0, sp.rennt ? 1 : 0, klemm(dt * 7, 0, 1)); u.ab = misch(u.ab ?? 1, fahrt > 0.25 || zustand !== 'jagd' ? 1 : 0, klemm(dt * 5, 0, 1));
  gewehr.position.set((hoch ? 0.13 : 0.24) + Math.sin(p) * 0.008 * a - u.renn * 0.06, (hoch ? -0.3 : -0.235) - Math.abs(Math.cos(p)) * 0.011 * a - lad * 0.07 - u.ab * 0.5 - (sp.schleicht ? 0.012 : 0), (hoch ? -0.66 : -0.5) + u.stoss * 0.07);
  gewehr.rotation.set((hoch ? 0.1 : 0.04) + u.stoss * 0.1 - lad * 0.32 - u.renn * 0.25, 0.055 + u.renn * 0.6, lad * 0.3 + u.renn * 0.15); u.pfeil.visible = sp.lade > 0.55 && jagd?.pfeile > 0;
}

/* ---------- Tiere, Krähen, Fundstücke ---------- */
function tiereSetzen() {
  jagd.tiere = [];
  for (const [f, n] of [[baueHirsch, 3], [baueHase, 4]]) for (let i = 0; i < n; i++) {
    const t = f(), p = welt.freierPunkt(Math.random, 0, 0, 5, 80); Object.assign(t, p, { w: Math.random() * TAU, v: 0, zt: Math.random() * 4, geht: false, schlaf: 0 });
    welt.szene.add(t.wurzel); schattenAn(t, t.radius * 1.5); jagd.tiere.push(t);
  }
}
function tiereSchritt(dt) {
  for (const t of jagd.tiere) {
    const d = Math.hypot(sp.x - t.x, sp.z - t.z), hase = t.art === 'hase';
    if (t.schlaf > 0) { t.schlaf -= dt; t.v = 0; t.liegt = Math.min(1, (t.liegt || 0) + dt * 2); }
    else {
      t.liegt = Math.max(0, (t.liegt || 0) - dt); t.zt -= dt;
      if (d < Math.max(7, sp.laerm * 0.7) && !t.flieht) { t.flieht = true; t.zt = 3 + Math.random() * 2; t.w = Math.atan2(t.x - sp.x, t.z - sp.z) + Math.random() - 0.5; }
      if (t.zt < 0) { t.flieht = false; t.geht = !t.geht; t.zt = 2 + Math.random() * 5; if (t.geht) t.w += (Math.random() - 0.5) * 2.5; }
      t.v = misch(t.v, t.flieht ? (hase ? 6.5 : 8) : t.geht ? 1.1 : 0, klemm(dt * 4, 0, 1));
      v1.set(t.x + Math.sin(t.w) * t.v * dt, 0, t.z + Math.cos(t.w) * t.v * dt); if (welt.hoehe(v1.x, v1.z) < WASSER + 0.2 || Math.hypot(v1.x, v1.z) > 96) t.w += Math.PI * 0.8; else { welt.stossen(v1, t.radius * 0.8); t.x = v1.x; t.z = v1.z; }
    }
    t.phase = (t.phase || 0) + t.v * dt * (hase ? 5 : 2.6);
    t.wurzel.position.set(t.x, welt.hoehe(t.x, t.z) + (hase ? Math.abs(Math.sin(t.phase)) * 0.2 : Math.abs(Math.sin(t.phase)) * 0.05) * klemm(t.v, 0, 1) + t.liegt * t.radius * 0.3, t.z); t.wurzel.rotation.set(0, t.w, t.liegt * 1.45);
    t.beine.forEach((b, i) => { b.rotation.x = Math.sin(t.phase + (i % 3 ? Math.PI : 0)) * 0.6 * klemm(t.v / 3, 0, 1); }); schattenSetzen(t);
  }
}
function kraehenLos(x, z) { const k = jagd.kraehen; if (k.aktiv) return; k.aktiv = 7; k.uhr = 45 + Math.random() * 30; const h = welt.hoehe(x, z); k.voegel.forEach(v => { v.visible = true; v.position.set(x + (Math.random() - 0.5) * 5, h + 3 + Math.random() * 5, z + (Math.random() - 0.5) * 5); const a = Math.random() * TAU; v.userData.v = new T.Vector3(Math.sin(a) * 5, 2.6 + Math.random() * 1.6, Math.cos(a) * 5); v.rotation.y = a; }); ortTon('kraehen', x, z, 0.4); }
function kraehenSchritt(dt) {
  const k = jagd.kraehen;
  if (!k.aktiv) { k.uhr -= dt; if (k.uhr < 0 && (tier.zustand === 'wandern' || tier.zustand === 'flucht') && zumSpieler() > 18) kraehenLos(tier.x, tier.z); return; }
  k.aktiv = Math.max(0, k.aktiv - dt); for (const v of k.voegel) { v.position.addScaledVector(v.userData.v, dt); const s = Math.sin(zeit * 17 + v.id) * 0.8; v.userData.fluegel[0].rotation.z = -s; v.userData.fluegel[1].rotation.z = s; if (!k.aktiv) v.visible = false; }
}
const FUNDE = { haar: ['Haarbüschel gefunden', 'Fell am Ast'], nest: ['Schlafnest gefunden', 'Schlafplatz'], fisch: ['Fischreste gefunden', 'Mahlzeit'] };
function fund(art, x, z) {
  const m = baueSpur(art, tier.o.fell); m.position.set(x, welt.hoehe(x, z), z); m.rotation.y = Math.random() * TAU; welt.szene.add(m);
  const g = new T.Sprite(new T.SpriteMaterial({ map: punktBild, color: '#ffe9a0', transparent: true, opacity: 0.5, depthWrite: false })); g.position.set(x, m.position.y + 0.6, z); welt.szene.add(g); jagd.funde.push({ art, x, z, m, g, da: true });
}
function faehrteLegen() {
  const ziel = welt.freierPunkt(Math.random, -30, 0, 5, 48), p = { x: 65, z: (Math.random() - 0.5) * 4 }; let w = Math.atan2(ziel.x - p.x, ziel.z - p.z), punkte = [], seite = 1;
  for (let i = 0; i < 190; i++) { const soll = Math.atan2(ziel.x - p.x, ziel.z - p.z) + Math.sin(i * 0.22) * 0.55; w += klemm(winkelDiff(soll, w), -0.35, 0.35); v1.set(p.x + Math.sin(w) * 0.95, 0, p.z + Math.cos(w) * 0.95); welt.stossen(v1, 0.6); p.x = v1.x; p.z = v1.z; punkte.push([p.x, p.z, w]); if (Math.hypot(ziel.x - p.x, ziel.z - p.z) < 2) break; }
  punkte.forEach(([x, z, q], i) => { seite = -seite; abdruck(x, z, q, seite, (punkte.length - i) * 1.1); }); tier.x = p.x; tier.z = p.z; tier.w = w;
  if (tier.o.eigen === 'faehrte') for (const t of [0.24, 0.52]) { const i = Math.floor(punkte.length * t), [x, z, q] = punkte[i]; falscheFaehrte(x, z, q + (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.4), 24 + Math.floor(Math.random() * 8), (punkte.length - i) * 1.1); }
  const arten = ['haar', 'fisch', 'nest', 'haar', 'fisch']; [0.3, 0.68].forEach((t, i) => { const [x, z] = punkte[Math.floor(punkte.length * t)]; v1.set(x + 1.2, 0, z + 0.8); welt.stossen(v1, 0.4); fund(arten[i], v1.x, v1.z); });
  for (let i = 2; i < 5; i++) { const q = welt.freierPunkt(Math.random, 0, 0, 10, 82); fund(arten[i], q.x, q.z); }
}

/* ---------- Jagd: Anfang und Ende ---------- */
function jagdStart(alt) {
  Ton.start(); zustand = 'jagd'; $('#menu').hidden = true; $('#hud').hidden = false; $('#blatt').hidden = true;
  kamera.clearViewOffset(); kamera.updateMatrixWorld();
  jagd = { pfeile: 8, schuesse: 0, treffer: 0, dauer: 0, zeit: 720, strafe: 0, gefunden: 0, verletzt: false, fliegend: [], steine: [], funken: [], marken: [], koeder: [], fallen: [], funde: [], tiere: [], kraehen: { uhr: 12, aktiv: 0, voegel: [] }, netzN: wert('netz'), koederN: wert('koeder'),
    tipp: S.tipps ? 9 : 0, tippUhr: 0, grusel: S.tipps ? 22 : 40, tag: 0, schritte: 0, schrittUhr: 0, phantom: null, augen: null, eigen: 0, hinweise: new Set(), sackgassen: [], falschUhr: 0, lampeUhr: 0, dunst: 0, vonPos: kamera.position.clone(), vonQ: kamera.quaternion.clone(), warn: 0, herzUhr: 0 };
  Object.assign(sp, { x: LAGER.start[0], z: LAGER.start[1], blick: Math.PI / 2, nick: 0, herzen: wert('weste'), schleicht: false, puste: 1, laerm: 0, weg: 0, schonung: 0, stossX: 0, stossZ: 0, vx: 0, vz: 0, lade: 1, akku: 1, ruf: 1, erschoepft: false, gesamt: 0 });
  zoom = false; thermo = false; hitze(false); schleichen(false); fahrt = 1; ruettel = 0;
  angst = 0.1; flackerBis = dunkelBis = 0; $('#hud').classList.remove('pack'); tier.pirschUhr = tier.o.eigen === 'jaeger' ? 4 : S.tipps ? 28 : 55; Object.assign(tier, { starr: 0, sink: 0, sinkSoll: 0, baum: null, see: null, nass: false, bogen: 0, dir: 1 }); welt.nebel(0);
  tier.zustand = 'wandern'; tier.aufmerk = 0; tier.ziel = tier.ufer = null; tier.leben = tier.o.leben; tier.wut = 0; tier.netz = null; tier.naechsterRuf = 16; tier.v = 0; tier.k.stand.bruell = tier.k.stand.sitz = 0;
  faehrteLegen(); tiereSetzen(); for (let i = 0; i < 6; i++) { const v = baueKraehe(); v.visible = false; welt.szene.add(v); jagd.kraehen.voegel.push(v); }
  if (alt) {
    fahrt = 0; Object.assign(jagd, alt.jagd); Object.assign(sp, alt.sp); tier.leben = alt.leben; if (tier.leben < tier.o.leben) { $('#wach').hidden = false; wachBalken(); }
  } else $('#wach').hidden = true;
  if (stufe('pfeil') + stufe('lader') >= 4) jagd.pfeile = Math.max(jagd.pfeile, 10);
  kamera.fov = W < H ? 76 : 62; $('#rohr').hidden = true; $('#hud').classList.remove('zoom'); $('#waerme').hidden = true; $('#kreuz').hidden = false; $('#ziel').classList.remove('an'); $('#wWaerme').classList.remove('an'); $('#hilfe').hidden = true;
  herzen(); anzeigePfeile(); stickRuhe(); groesse();
  if (!alt) melden(`${welt.revier.name}: Finde ${tier.o.wen}!`, 3.5);
}
function schnappschuss() {
  const w = tier.w + 0.35, g = tier.o.groesse, h = welt.hoehe(tier.x, tier.z), kp = kamera.position.clone(), kq = kamera.quaternion.clone(), f = kamera.fov;
  kamera.position.set(tier.x + Math.sin(w) * 3.3 * g, 0, tier.z + Math.cos(w) * 3.3 * g); kamera.position.y = Math.max(h, welt.hoehe(kamera.position.x, kamera.position.z)) + 1.35 * g;
  kamera.lookAt(tier.x, h + 0.78 * g, tier.z); kamera.fov = W < H ? 46 / Math.max(0.5, W / H) * 0.9 : 46; kamera.updateProjectionMatrix(); kamera.updateMatrixWorld();
  hitze(false); welt.flacker = 1; tier.glanz.visible = false; welt.schritt(zeit, kamera, H * dichte); maler.clear(); maler.render(welt.szene, kamera);
  const s = Math.min(leinwand.width, leinwand.height), c = document.createElement('canvas'); c.width = c.height = 300; c.getContext('2d').drawImage(leinwand, (leinwand.width - s) / 2, (leinwand.height - s) / 2, s, s, 0, 0, 300, 300);
  jagd.fotoPos = kamera.position.clone(); kamera.position.copy(kp); kamera.quaternion.copy(kq); kamera.fov = f; kamera.updateProjectionMatrix();
  try { return c.toDataURL('image/jpeg', 0.8); } catch { return ''; }
}
function jagdEnde(grund) {
  if (zustand !== 'jagd') return;
  const r = tier.o, nr = welt.nr, sieg = grund === 'sieg', q = S.reviere[r.id] ||= { fang: 0, zeit: 0, sterne: 0, foto: '' }, zeilen = []; let foto = '', sterne = 0, geld = 0;
  if (thermo) waermebild(false); if (zoom) zielen(false); loslassen(); $('#hud').classList.remove('pack'); flackerBis = dunkelBis = 0; welt.flacker = 1; angst = 0; Ton.angst(0); $('#duester').style.opacity = 0.5; document.exitPointerLock?.();
  const plus = (t, n) => { if (n) { zeilen.push([t, (n < 0 ? '−' : '') + dollar(Math.abs(n))]); geld += n; } };
  if (sieg) {
    foto = schnappschuss(); const b = $('#blitz'); b.classList.add('an'); requestAnimationFrame(() => requestAnimationFrame(() => b.classList.remove('an'))); Ton.foto();
    const schnell = jagd.fangZeit < 300; sterne = 1 + !jagd.verletzt + schnell; plus('Prämie', r.lohn); if (!jagd.verletzt) plus('Kein Kratzer', r.lohn * 0.3); if (schnell) plus('Unter 5 Minuten', r.lohn * 0.3);
    q.fang++; q.zeit = q.zeit ? Math.min(q.zeit, jagd.fangZeit) : jagd.fangZeit; q.sterne = Math.max(q.sterne, sterne); q.foto = foto || q.foto; S.tipps = 1;
  }
  plus(`Spuren (${jagd.gefunden})`, jagd.gefunden * 40); plus('Falsches Tier', -Math.min(jagd.strafe, geld + S.geld));
  S.geld = Math.max(0, S.geld + geld); sichern();
  zustand = 'ende'; $('#hud').hidden = true; if (sieg) Ton.sieg(); else Ton.verloren();
  const neuFrei = sieg && q.fang === 1 && REVIERE[nr + 1], titel = sieg ? `${r.wesen} hat jetzt einen Peilsender` : grund === 'zeit' ? 'Die Spur ist kalt' : 'Er hat dich erwischt';
  const text = sieg ? (neuFrei ? `Er schläft sich aus und darf weiterlaufen. Neues Revier offen: ${neuFrei.name}.` : 'Er schläft sich aus und darf weiterlaufen.') : grund === 'zeit' ? 'Zwölf Minuten sind um und er ist weg. Folge den Abdrücken und lausche auf sein Klopfen.' : 'Du wachst in der Hütte auf. Draußen kratzt etwas an der Tür. ' + r.tipp;
  if (grund === 'ko') { $('#schwarz').classList.add('an'); Ton.atmen(0, 0.9); }
  setTimeout(() => {
    $('#schwarz').classList.remove('an'); if (zustand !== 'ende') return;
    blatt(titel, `${foto ? `<div class="schluss"><div class="foto"><span><img alt="Foto von ${r.wesen}" src="${foto}"></span><b>${r.wesen}</b>${r.name}, nach ${uhrzeit(jagd.fangZeit)}${sternReihe(sterne)}</div>` : '<div class="schluss" style="grid-template-columns:1fr">'}
      <dl>${zeilen.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}<dt class="summe">Verdient</dt><dd class="summe">${geld < 0 ? '−' : ''}${dollar(Math.abs(geld))}</dd></dl></div>
      <p style="margin-bottom:18px;color:var(--matt)">${text}</p><div class="knoepfe"><button class="haupt" data-tu="${neuFrei ? 'weiter' : 'nochmal'}">${neuFrei ? 'Weiter nach ' + neuFrei.name : 'Nochmal jagen'}</button><button class="zweit" data-tu="laden">Ausrüstung kaufen</button><button class="zweit" data-tu="menu">Zum Lager</button></div>`, false);
  }, sieg ? 1500 : grund === 'ko' ? 2600 : 900);
}

/* ---------- Werkzeuge ---------- */
function schleichen(an = !sp.schleicht) { sp.schleicht = an; $('#schleich').classList.toggle('an', an); }
function zielen(an = !zoom) { zoom = an; $('#rohr').hidden = !an; $('#hud').classList.toggle('zoom', an); $('#kreuz').hidden = an; $('#ziel').classList.toggle('an', an); }
function waermebild(an = !thermo) { if (an && sp.akku < 0.08) { Ton.leer(); return; } thermo = an; hitze(an); $('#waerme').hidden = !an; $('#wWaerme').classList.toggle('an', an); Ton.piep(an); if (an && jagd.tipp === 3) jagd.tippFertig = true; }
function ausrollen(was) {
  const k = was === 'koeder', n = k ? 'koederN' : 'netzN'; if (jagd[n] <= 0) { Ton.leer(); melden(k ? 'Kein Köder mehr übrig.' : 'Keine Netzfalle mehr übrig.'); return; }
  const x = sp.x - Math.sin(sp.blick) * 2.4, z = sp.z - Math.cos(sp.blick) * 2.4; if (welt.tief(x, z) > 0.05) { melden('Hier ist es zu nass.'); return; }
  jagd[n]--; const m = k ? baueKoeder() : baueFalle(); m.position.set(x, welt.hoehe(x, z), z); m.quaternion.setFromUnitVectors(HOCH, welt.neigung(x, z, v3)); welt.szene.add(m); Ton.holz(0, 0.3);
  if (k) { jagd.koeder.push({ m, x, z, rest: 10 }); melden('Fischkorb steht. Versteck dich und warte.'); } else { jagd.fallen.push({ m, x, z, offen: true }); melden('Netz liegt. Lock ihn hierher.'); } anzeigePfeile();
}
function rufen() {
  if (sp.ruf < 1) return; sp.ruf = 0; Ton.ruf(); const j = jagd;
  setTimeout(() => { if (zustand !== 'jagd' || jagd !== j || tier.zustand === 'betaeubt') return; ortTon('heulen', tier.x, tier.z, 1, tiefe()); marke('laut', tier.x, tier.z, 7); melden('Er antwortet. Und er kommt näher …');
    if (['wandern', 'rast'].includes(tier.zustand)) { wechsel('wandern'); tier.ziel = welt.freierPunkt(Math.random, sp.x, sp.z, 8, 16); tier.aufmerk = Math.min(0.45, tier.aufmerk + 0.2); if (Math.random() < 0.6) tier.pirschUhr = Math.min(tier.pirschUhr, 4); } }, 1900);
}
function aktionSuchen() {
  aktion = null; const nah = (x, z, r) => Math.hypot(x - sp.x, z - sp.z) < r;
  if (tier.zustand === 'betaeubt' && nah(tier.x, tier.z, 3.1 * tier.o.groesse)) aktion = ['Peilsender anlegen', () => jagdEnde('sieg')];
  else { const f = jagd.funde.find(q => q.da && nah(q.x, q.z, 2.4));
    if (f) aktion = ['Spur untersuchen', () => { f.da = false; f.m.visible = f.g.visible = false; jagd.gefunden++; Ton.fund(); marke('laut', tier.x, tier.z, 8); melden(`${FUNDE[f.art][0]}: $40. Der Kompass zeigt, wohin er ging.`, 3.2); }];
    else if (nah(...LAGER.kiste, 3) && jagd.pfeile < 8) aktion = ['Pfeile auffüllen', () => { jagd.pfeile = 8; Ton.laden(); anzeigePfeile(); melden('Wieder 8 Pfeile.'); }]; }
  const b = $('#aktion'), t = aktion ? aktion[0] : ''; if (b.dataset.t !== t) { b.dataset.t = t; b.textContent = t; } b.hidden = !aktion;
}

/* ---------- Anzeige ---------- */
let meldeUhr = 0;
function melden(t, s = 2.4) { const m = $('#meldung'); m.textContent = t; m.classList.add('an'); clearTimeout(meldeUhr); meldeUhr = setTimeout(() => m.classList.remove('an'), s * 1000); }
function herzen() { $('#herzen').innerHTML = Array.from({ length: wert('weste') }, (_, i) => `<svg class="${i < sp.herzen ? '' : 'leer'}"><use href="#i-herz"/></svg>`).join(''); }
function anzeigePfeile() { $('#pfeile').textContent = jagd.pfeile; $('#schuss').classList.toggle('leer', !jagd.pfeile); for (const [id, n] of [['#wKoeder', jagd.koederN], ['#wNetz', jagd.netzN]]) { $(id + ' .zahl').textContent = n; $(id).style.opacity = n ? 1 : 0.45; } }
$('#laerm').insertAdjacentHTML('beforeend', [6, 9, 12, 15, 18].map((h, i) => `<i style="height:${h}px" class="${i > 2 ? 'viel' : ''}"></i>`).join(''));
const laermBalken = [...document.querySelectorAll('#laerm i')], RICHTUNG = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const peilung = (x, z) => Math.atan2(x - sp.x, -(z - sp.z));
const TIPPS = [
  [grob ? 'Zieh mit dem linken Daumen, um zu laufen. Ganz nach außen: rennen.' : 'Lauf mit W A S D. Umschalttaste: rennen.', () => sp.gesamt > 5],
  [grob ? 'Wisch rechts über das Bild, um dich umzuschauen.' : 'Klick ins Bild und schau dich mit der Maus um.', () => jagd.geschaut > 1.2],
  ['Siehst du die großen Fußabdrücke? Die Zehen zeigen, wohin er lief. Folge ihnen!', () => zumSpieler() < 44 || jagd.dauer > 40],
  ['Schalte die Wärmebildkamera ein. Alles Lebendige leuchtet orange.', () => false],
  ['Schleichen macht dich leise. Merkt er nichts, zählt dein erster Treffer doppelt.', () => sp.schleicht && jagd.tippUhr > 5],
];
let lageUhr = 0;
function anzeigen(dt) {
  $('#schuss').style.setProperty('--lad', sp.lade.toFixed(3)); $('#puste b').style.width = sp.puste * 100 + '%'; $('#puste').style.opacity = sp.puste < 0.99 ? 1 : 0; $('#wWaerme b').style.width = sp.akku * 100 + '%'; $('#wRuf b').style.width = sp.ruf * 100 + '%';
  $('#uhr').textContent = uhrzeit(jagd.zeit); const l = sp.laerm / 6.2; laermBalken.forEach((b, i) => b.classList.toggle('an', l > i + 0.25));
  const a = aufZiel(), drauf = !!a && (zoom || a.d < 60); $('#kreuz').classList.toggle('drauf', drauf); $('#rohr').classList.toggle('drauf', drauf); sp.drauf = drauf;
  if (zoom) $('#weite').textContent = a ? Math.round(a.d) + ' m' : '';
  kompassMalen(); lageUhr -= dt; if (lageUhr < 0) { lageUhr = 0.25; lagebericht(); aktionSuchen(); }
  if (jagd.tipp < TIPPS.length && fahrt <= 0) { const h = $('#hilfe'); jagd.tippUhr += dt; if (h.hidden) { h.textContent = TIPPS[jagd.tipp][0]; h.hidden = false; } if (jagd.tippFertig || TIPPS[jagd.tipp][1]() || jagd.tippUhr > 16) { jagd.tippFertig = false; jagd.tipp++; jagd.tippUhr = 0; h.hidden = true; if (jagd.tipp >= TIPPS.length) { S.tipps = 1; sichern(); } } }
}
function lagebericht() {
  const e = $('#lage'), d = zumSpieler(), z = tier.zustand; let t, alarm = false;
  if (z === 'betaeubt') t = `Peilsender anlegen, noch ${Math.round(d)}\u00a0m`;
  else if (z === 'drohen' || z === 'angriff') { t = 'Er greift an! Triff ihn!'; alarm = true; }
  else if (z === 'pirschen' && tier.starr > 0) { t = 'DA STEHT ER!'; alarm = true; }
  else if (z === 'pirschen' && d < 17) t = 'Irgendwas ist hinter dir …';
  else if (z === 'verstecken') { if (tier.guckt && tier.erkannt && sichtbar(tier.x, tier.z, 2)) { t = 'Er beobachtet dich!'; alarm = true; } else t = 'Jemand beobachtet dich …'; }
  else if (z === 'starren') { if (!tier.frisch) { t = 'Er starrt dich an'; alarm = true; } else t = d < 10 ? 'Er steht hinter dir …' : 'Der Nebel zieht zu …'; }
  else if (z === 'tauchen' && tier.nass) { t = d < 20 ? 'Etwas ist im Wasser!' : 'Im Wasser bewegt sich etwas …'; alarm = d < 20; }
  else if (z === 'lauern' && d < 24) t = 'Es ist viel zu still …';
  else if (z === 'jagen') { t = d < 45 ? 'Er kommt! Mach dich bereit!' : 'Er hat deine Witterung.'; alarm = d < 45; }
  else if (z === 'kreisen') { t = 'Er umkreist dich!'; alarm = true; }
  else if (z === 'werfen') { t = 'Achtung, er wirft Steine!'; alarm = true; }
  else if (z === 'falle') { t = 'Er hängt im Netz. Jetzt schießen!'; alarm = true; }
  else if (z === 'flucht' && d < 60) t = 'Er flieht! Hinterher!';
  else if (z === 'lauschen' && d < 45) { t = 'Er lauscht. Beweg dich nicht!'; alarm = true; }
  else if (z === 'koeder' && tier.frisst && d < 50) t = 'Er frisst deinen Köder.';
  else {
    let n = null, nd = 3.2; for (const p of welt.abdruecke.liste) if (p && Math.hypot(p.x - sp.x, p.z - sp.z) < nd && (!n || p.t > n.t)) n = p;
    if (n) { const alt = zeit - n.t, r = RICHTUNG[((Math.round(Math.atan2(Math.sin(n.w), -Math.cos(n.w)) / (Math.PI / 4)) % 8) + 8) % 8]; t = `${alt < 25 ? 'Ganz frische Fährte' : alt < 90 ? 'Frische Fährte' : 'Alte Fährte'} nach ${r}`; }
    else t = d < 24 ? 'Er ist ganz in der Nähe …' : 'Such die Fußabdrücke';
  }
  if (e.textContent !== t) e.textContent = t; e.classList.toggle('alarm', alarm);
}
const komp = $('#kompass').getContext('2d');
function kompassMalen() {
  const c = komp.canvas, d = Math.min(devicePixelRatio || 1, 2), w = c.width / d, h = c.height / d, sicht = 1.25; if (!w) return;
  komp.setTransform(d, 0, 0, d, 0, 0); komp.clearRect(0, 0, w, h);
  komp.fillStyle = 'rgba(14,30,26,.76)'; komp.beginPath(); komp.roundRect ? komp.roundRect(0, 0, w, 32, 16) : komp.rect(0, 0, w, 32); komp.fill();
  const x = b => w / 2 + (winkelDiff(b, -sp.blick) / sicht) * (w / 2 - 14); komp.textAlign = 'center'; komp.textBaseline = 'middle'; komp.fillStyle = komp.strokeStyle = '#f8e8bd';
  for (let i = 0; i < 24; i++) { const q = x((i * TAU) / 24); if (q < 12 || q > w - 12) continue; const f = i % 6 === 0; if (i % 3 === 0) { komp.font = `800 ${f ? 17 : 13}px "National Park",sans-serif`; komp.globalAlpha = f ? 1 : 0.75; komp.fillText(['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'][i / 3], q, 17); } else { komp.globalAlpha = 0.45; komp.fillRect(q - 1, 13, 2, 7); } }
  komp.globalAlpha = 1; const klem = b => klemm(x(b), 13, w - 13);
  const hu = klem(peilung(LAGER.huette[0], LAGER.huette[1])); komp.fillStyle = '#c3cdb2'; komp.beginPath(); komp.moveTo(hu, 33); komp.lineTo(hu + 7, 39); komp.lineTo(hu + 5, 39); komp.lineTo(hu + 5, 44); komp.lineTo(hu - 5, 44); komp.lineTo(hu - 5, 39); komp.lineTo(hu - 7, 39); komp.fill();
  jagd.marken = jagd.marken.filter(m => m.bis > zeit); for (const m of jagd.marken) if (m.art !== 'huette') { const q = klem(peilung(m.x, m.z)), p = m.bis > 1e8 ? 1 : klemm((m.bis - zeit) / 2, 0, 1); komp.globalAlpha = p; komp.fillStyle = '#ff6a1f'; const g = 7 + Math.sin(zeit * 7) * 1.3; komp.beginPath(); komp.moveTo(q, 44); komp.lineTo(q - g, 32); komp.lineTo(q + g, 32); komp.fill(); }
  for (const k of [...jagd.koeder.filter(q => q.rest > 0), ...jagd.fallen.filter(q => q.offen)]) { const q = klem(peilung(k.x, k.z)); komp.globalAlpha = 0.9; komp.fillStyle = '#f8e8bd'; komp.beginPath(); komp.arc(q, 38, 3.5, 0, TAU); komp.fill(); }
  komp.globalAlpha = 1; komp.fillStyle = '#ff6a1f'; komp.fillRect(w / 2 - 1.5, 0, 3, 7);
}

/* ---------- Steuerung ---------- */
const stick = { id: null, x: 0, y: 0, rennt: false }, blicke = new Map();
function stickRuhe() { const b = 88 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 0); stick.x = 92; stick.y = H - b; const e = $('#stick'); e.style.left = stick.x + 'px'; e.style.top = stick.y + 'px'; e.style.opacity = grob ? 0.55 : 0; e.firstElementChild.style.transform = ''; }
function loslassen() { stick.id = null; stick.rennt = false; eingabe.x = eingabe.y = 0; eingabe.tasten = {}; blicke.clear(); stickRuhe(); }
function drehen(dx, dy) {
  if (fahrt > 0.3 || tier.zustand === 'packen') return; let k = 0.0046 * S.set.empf * (zoom ? 0.26 : 1); if (sp.drauf && S.set.hilfe) k *= 0.6;
  sp.blick -= dx * k; sp.nick = klemm(sp.nick - dy * k * 0.9, -1.3, 1.3); jagd.geschaut = (jagd.geschaut || 0) + Math.abs(dx * k);
}
leinwand.addEventListener('pointerdown', e => {
  Ton.start(); if (zustand === 'menu') { menuBruell(); return; } if (zustand !== 'jagd') return; e.preventDefault();
  if (e.pointerType === 'mouse') { if (document.pointerLockElement === leinwand) { if (e.button === 2) zielen(); else schiessen(); return; } try { leinwand.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dann eben ziehen */ } blicke.set(e.pointerId, [e.clientX, e.clientY]); return; }
  if (stick.id === null && e.clientX < W * 0.46 && e.clientY > H * 0.3) { stick.id = e.pointerId; stick.x = Math.max(70, e.clientX); stick.y = Math.min(H - 60, e.clientY); const s = $('#stick'); s.style.left = stick.x + 'px'; s.style.top = stick.y + 'px'; s.style.opacity = 1; stickBewegt(e); } else blicke.set(e.pointerId, [e.clientX, e.clientY]);
});
function stickBewegt(e) { let x = e.clientX - stick.x, y = e.clientY - stick.y; const l = Math.hypot(x, y), m = 46; stick.rennt = l > 68; if (l > m) { x *= m / l; y *= m / l; } $('#stick').firstElementChild.style.transform = `translate(${x}px,${y}px)`; const k = l < 7 ? 0 : 1; eingabe.x = (x / m) * k; eingabe.y = (-y / m) * k; }
addEventListener('pointermove', e => {
  if (zustand !== 'jagd') return; if (document.pointerLockElement === leinwand) { drehen(e.movementX * 0.55, e.movementY * 0.55); return; }
  if (e.pointerId === stick.id) { stickBewegt(e); return; } const b = blicke.get(e.pointerId); if (b) { drehen(e.clientX - b[0], e.clientY - b[1]); b[0] = e.clientX; b[1] = e.clientY; }
});
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerId === stick.id) { stick.id = null; stick.rennt = false; eingabe.x = eingabe.y = 0; stickRuhe(); } blicke.delete(e.pointerId); if (n === 'pointerup') Ton.start(); });
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('touchmove', e => { if (zustand === 'jagd') e.preventDefault(); }, { passive: false });
const taste = (id, f, ziehen) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); if (zustand !== 'jagd') return; Ton.start(); if (ziehen) blicke.set(e.pointerId, [e.clientX, e.clientY]); if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); f(); }); b.addEventListener('click', e => { if (e.detail === 0 && zustand === 'jagd') f(); }); };
taste('#schuss', schiessen, true); taste('#ziel', () => { zielen(); Ton.klick(); }); taste('#schleich', () => { schleichen(); Ton.klick(); }); taste('#wWaerme', () => waermebild()); taste('#wRuf', rufen); taste('#wKoeder', () => ausrollen('koeder')); taste('#wNetz', () => ausrollen('netz')); taste('#aktion', () => aktion?.[1]()); taste('#pause', () => pausieren());
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); if (zustand === 'jagd') {
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault(); eingabe.tasten[k] = true; if (e.repeat) return;
    ({ ' ': schiessen, q: zielen, c: schleichen, 1: waermebild, 2: rufen, 3: () => ausrollen('koeder'), 4: () => ausrollen('netz'), e: () => aktion?.[1](), escape: pausieren, p: pausieren })[k]?.();
  } else if (k === 'escape' && !$('#blatt').hidden && $('#blatt [data-tu=zu]')) $('#blatt [data-tu=zu]').click(); else if (zustand === 'menu' && $('#blatt').hidden && (k === 'arrowleft' || k === 'arrowright')) blaettern(k === 'arrowleft' ? -1 : 1);
});
addEventListener('keyup', e => { delete eingabe.tasten[e.key.toLowerCase()]; });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && zustand === 'jagd') pausieren(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (zustand === 'jagd') pausieren(); Ton.pause(true); } else Ton.pause(false); });

/* ---------- Menü ---------- */
const stufenReihe = (n, von) => Array.from({ length: von }, (_, i) => `<i class="${i < n ? 'an' : ''}"></i>`).join('');
const sternReihe = n => `<div class="sterne" role="img" aria-label="${n} von 3 Sternen">${[1, 2, 3].map(i => `<svg class="${i <= n ? 'an' : ''}"><use href="#i-stern"/></svg>`).join('')}</div>`;
function menuFuellen() {
  const r = REVIERE[wahl], auf = offen(wahl); $('#geld').textContent = dollar(S.geld); $('#rName').textContent = r.name; $('#rZeit').textContent = `${r.zeit}, ${auf ? r.wesen : 'noch gesperrt'}`;
  $('#rText').textContent = auf ? r.text : `Von hier ist noch niemand zurückgekommen. Fang zuerst ${REVIERE[wahl - 1].wen} (${REVIERE[wahl - 1].name}).`;
  $('#rLeben').innerHTML = stufenReihe(wahl + 1, 5); $('#rMut').innerHTML = stufenReihe(Math.round(r.mut * 6), 5); $('#rLohn').textContent = dollar(r.lohn);
  $('#zurueck').disabled = wahl === 0; $('#vor').disabled = wahl === REVIERE.length - 1; const l = $('#los'); l.disabled = !auf; l.textContent = auf ? (gefangen(wahl) ? 'Nochmal jagen' : 'Jagd starten') : 'Gesperrt';
}
let blendUhr = 0;
function blenden(f, text = '') { $('#ladetext').textContent = text; $('#blende').classList.remove('weg'); clearTimeout(blendUhr); blendUhr = setTimeout(() => { f(); requestAnimationFrame(() => requestAnimationFrame(() => $('#blende').classList.add('weg'))); }, 460); }
function blaettern(d) { const n = klemm(wahl + d, 0, REVIERE.length - 1); if (n === wahl) return; wahl = n; Ton.klick(); menuFuellen(); blenden(() => { weltLaden(wahl); menuKamera(0); versatz(); }, REVIERE[wahl].name); }
function insMenu(i = wahl) { wahl = i; blenden(() => { jagd = null; zustand = 'menu'; $('#hud').hidden = true; $('#blatt').hidden = true; $('#menu').hidden = false; weltLaden(wahl); menuFuellen(); menuKamera(0); groesse(); }, REVIERE[i].name); }
function menuBruell() { if (tier.bruellt > zeit || !offen(wahl)) return; tier.bruellt = zeit + 1.2; Ton.bruellen(0, 0.7, tiefe()); ruettel = 0.4; }
function menuKamera(dt) {
  /* Das Wesen dreht seine Runde auf der Lichtung und bleibt ab und zu stehen */
  const q = zeit % 17, geht = tier.bruellt > zeit ? 0 : q < 12 ? 1.35 : 0; tier.v = misch(tier.v, geht, klemm(dt * 3, 0, 1)); tier.runde = (tier.runde ?? 0.25) + (tier.v * dt) / 2.7;
  tier.x = 64.6 + Math.sin(tier.runde) * 1.9; tier.z = Math.cos(tier.runde) * 3.2; const soll = geht || dt === 0 ? Math.atan2(Math.cos(tier.runde) * 1.9, -Math.sin(tier.runde) * 3.2) : Math.atan2(kamera.position.x - tier.x, kamera.position.z - tier.z);
  welt.dunkelheit(0.7); lampeRegeln(); if (Math.random() < dt * 0.07) flackerBis = zeit + 0.7;
  tier.w += klemm(winkelDiff(soll, tier.w), -dt * 1.8 - (dt ? 0 : 9), dt * 1.8 + (dt ? 0 : 9)); tier.aufmerk = geht ? (q > 8 ? 1 : 0) : 1; schreiten(dt);
  const h = welt.hoehe(64.6, 0), g = tier.o.groesse, weit = (W < H ? 9.6 : 8) * (0.45 + 0.55 * g); ruettel = Math.max(0, ruettel - dt); const r = ruhig ? 0 : ruettel ** 2 * 0.05;
  kamera.position.set(64.6 + weit, h + 1.15 + Math.sin(zeit * 0.4) * 0.05, 1.3 + Math.sin(zeit * 0.13) * 0.5); auge.copy(kamera.position); tier.sz = misch(tier.sz ?? tier.z, tier.z, klemm(dt * 2, 0, 1));
  kamera.lookAt(tier.x * 0.5 + 32.3, h + (W < H ? 1.52 : 1.3) * g, tier.sz * (W < H ? 0.96 : 0.7)); kamera.rotation.z += (Math.random() - 0.5) * r; if (Math.abs(kamera.fov - 50) > 0.01) { kamera.fov = 50; kamera.updateProjectionMatrix(); }
}

/* ---------- Blätter ---------- */
function blatt(titel, inhalt, zu = true, geld = false) {
  const d = $('#blatt>div'); d.innerHTML = `<header><h2>${titel}</h2>${geld ? `<div class="geld">${dollar(S.geld)}</div>` : ''}${zu ? `<button data-tu="zu" aria-label="Schließen">${ikone('zu')}</button>` : ''}</header>${inhalt}`; const neuAuf = $('#blatt').hidden; $('#blatt').hidden = false; if (neuAuf) d.scrollTop = 0;
}
function ladenZeigen() {
  blatt('Ausrüstung', AUSRUESTUNG.map(a => { const s = stufe(a.id), p = a.preis[s]; return `<div class="ding">${ikone(a.bild)}<div><h3>${a.name}</h3><p>${a.text}</p></div><div class="stufen" role="img" aria-label="Stufe ${s} von 3">${stufenReihe(s, 3)}</div><button data-kauf="${a.id}" ${p === undefined || p > S.geld ? 'disabled' : ''}>${p === undefined ? 'Voll' : dollar(p)}</button></div>`; }).join(''), true, true);
}
function aktenZeigen() {
  blatt('Akten', `<div class="akten">${REVIERE.map((r, i) => { const q = S.reviere[r.id], f = q?.fang; return `<div class="foto"><span>${f && q.foto ? `<img alt="Foto von ${r.wesen}" src="${q.foto}">` : '<svg><use href="#i-fuss"/></svg>'}</span><b>${f || offen(i) ? r.wesen : 'Unbekannt'}</b>${f ? `${r.art}, ${f}× gefangen<br>Bestzeit ${uhrzeit(q.zeit)}` : `${r.name}<br>Noch nicht gefangen`}${sternReihe(q?.sterne || 0)}</div>`; }).join('')}</div><p class="tasten" style="margin-top:14px">Sterne gibt es fürs Fangen, für keinen Kratzer und für unter 5 Minuten.</p>`);
}
const regler = (id, t, a, b, s, v) => `<label class="reihe" for="${id}">${t}<input type="range" id="${id}" min="${a}" max="${b}" step="${s}" value="${v}"></label>`;
const schalter = (id, t, v) => `<div class="reihe"><span id="${id}L">${t}</span><button class="schalter" id="${id}" role="switch" aria-checked="${v}" aria-labelledby="${id}L"></button></div>`;
const einstellungen = () => `${regler('eEmpf', 'Umschau-Tempo', 0.4, 2.4, 0.1, S.set.empf)}${regler('eTon', 'Lautstärke', 0, 1, 0.05, S.set.ton)}${schalter('eHilfe', 'Zielhilfe', S.set.hilfe)}${schalter('eFein', 'Schöne Grafik', S.set.fein)}${grob ? '' : '<p class="tasten">Tastatur: W A S D laufen, Umschalt rennen, C schleichen, Maus oder Leertaste schießen, rechte Maustaste oder Q zielen, 1 Wärmebild, 2 Lockruf, 3 Köder, 4 Netz, E Aktion, P Pause.</p>'}`;
let loeschen = false;
function einstellungenZeigen() { loeschen = false; blatt('Einstellungen', `${einstellungen()}<button class="zweit" data-tu="loeschen" style="margin-top:14px">Spielstand löschen</button>`); }
function pausieren() { if (zustand !== 'jagd') return; zustand = 'pause'; Ton.angst(0); loslassen(); document.exitPointerLock?.(); blatt('Pause', `<div class="knoepfe" style="padding:4px 0 18px"><button class="haupt" data-tu="fortsetzen">Weiterspielen</button><button class="zweit" data-tu="abbruch">Jagd abbrechen</button></div>${einstellungen()}`, false); }
$('#blatt').addEventListener('click', e => {
  const k = e.target.closest('[data-kauf]'); if (k) { const a = AUSRUESTUNG.find(q => q.id === k.dataset.kauf), s = stufe(a.id), p = a.preis[s]; if (p !== undefined && S.geld >= p) { S.geld -= p; S.stufen[a.id] = s + 1; Ton.start(); Ton.kauf(); sichern(); ladenZeigen(); $('#geld').textContent = dollar(S.geld); } return; }
  const w = e.target.closest('.schalter'); if (w) { const an = w.getAttribute('aria-checked') !== 'true'; w.setAttribute('aria-checked', an); S.set[w.id === 'eHilfe' ? 'hilfe' : 'fein'] = an; if (w.id === 'eFein') { dichte = dichteMax(); groesse(); } sichern(); return; }
  const t = e.target.closest('[data-tu]')?.dataset.tu || (e.target.id === 'blatt' && $('#blatt [data-tu=zu]') ? 'zu' : ''); if (!t) return; Ton.klick();
  if (t === 'zu') { if (zustand === 'ende') insMenu(); else $('#blatt').hidden = true; } else if (t === 'fortsetzen') { $('#blatt').hidden = true; zustand = 'jagd'; } else if (t === 'abbruch' || t === 'menu') insMenu();
  else if (t === 'laden') ladenZeigen(); else if (t === 'weiter') insMenu(wahl + 1); else if (t === 'nochmal') blenden(() => { zustand = 'menu'; weltLaden(wahl); menuKamera(0); jagdStart(); }, REVIERE[wahl].name);
  else if (t === 'loeschen') { if (!loeschen) { loeschen = true; e.target.textContent = 'Wirklich alles löschen? Nochmal tippen'; } else { const s = S.set; S = neu(); S.set = s; sichern(); $('#blatt').hidden = true; insMenu(0); } }
});
$('#blatt').addEventListener('input', e => { if (e.target.id === 'eEmpf') S.set.empf = +e.target.value; if (e.target.id === 'eTon') { S.set.ton = +e.target.value; Ton.lautstaerke(S.set.ton); } });
$('#blatt').addEventListener('change', e => { if (e.target.type === 'range') { sichern(); Ton.klick(); } });
$('#zurueck').onclick = () => blaettern(-1); $('#vor').onclick = () => blaettern(1); $('#los').onclick = () => { if (zustand === 'menu' && offen(wahl) && $('#blende').classList.contains('weg')) jagdStart(); };
$('#bAusr').onclick = () => { Ton.start(); Ton.klick(); ladenZeigen(); }; $('#bAkten').onclick = () => { Ton.start(); Ton.klick(); aktenZeigen(); }; $('#bEinst').onclick = () => { Ton.start(); Ton.klick(); einstellungenZeigen(); };

/* ---------- Hauptschleife ---------- */
let letzte = 0;
function schritt(dt) {
  zeit += dt; welt.abdruecke.u.zeit.value = zeit;
  if (zustand === 'menu') { menuKamera(dt); tierZeigen(dt); Ton.umwelt(zeit, welt.revier.id); Ton.angst(0.3); }
  else if (zustand === 'jagd') {
    jagd.dauer += dt; if (tier.zustand !== 'betaeubt') jagd.zeit -= dt; if (jagd.zeit <= 0) return jagdEnde('zeit');
    if (jagd.zeit < 60 && !jagd.warn) { jagd.warn = 1; melden('Nur noch eine Minute!'); }
    spielerSchritt(dt); kameraSetzen(dt); if (fahrt < 0.5) tierSchritt(dt); if (zustand !== 'jagd') return; pfeileFliegen(dt); if (zustand !== 'jagd') return; tiereSchritt(dt); kraehenSchritt(dt); tierZeigen(dt);
    for (const f of jagd.funde) if (f.da) f.g.scale.setScalar(1.1 + Math.sin(zeit * 3) * 0.25);
    const d = zumSpieler(); jagd.herzUhr -= dt; if (d < 30 && tier.zustand !== 'betaeubt' && jagd.herzUhr < 0) { jagd.herzUhr = misch(0.55, 1.3, d / 30); Ton.herz(misch(0.5, 0.05, d / 30)); }
    gruseln(dt); Ton.umwelt(zeit, welt.revier.id, angst); anzeigen(dt);
  } else if (zustand === 'ende') {
    tierZeigen(dt); if (tier.zustand === 'betaeubt') { const a = tier.w + 0.35 + Math.sin(zeit * 0.12) * 0.5, g = tier.o.groesse, h = welt.hoehe(tier.x, tier.z), r = 3.6 * g; kamera.position.set(tier.x + Math.sin(a) * r, 0, tier.z + Math.cos(a) * r); kamera.position.y = Math.max(h, welt.hoehe(kamera.position.x, kamera.position.z)) + 1.4 * g; kamera.lookAt(tier.x, h + (W < H ? -0.5 : 0.7) * g, tier.z); if (kamera.fov !== 55) { kamera.fov = 55; kamera.updateProjectionMatrix(); } }
    else { kamera.rotation.z = misch(kamera.rotation.z, 0.5, klemm(dt * 2, 0, 1)); kamera.position.y = misch(kamera.position.y, welt.hoehe(sp.x, sp.z) + 0.4, klemm(dt * 2.5, 0, 1)); }
  }
}
function malen(dt) {
  kamera.updateMatrixWorld(); welt.schritt(zeit, kamera, H * dichte * (62 / Math.max(kamera.fov, 30))); maler.clear(); maler.render(welt.szene, kamera);
  if (zustand === 'jagd' || zustand === 'pause') { waffeSetzen(dt); if (!zoom && tier.zustand !== 'packen') { maler.clearDepth(); maler.render(waffenSzene, waffenKamera); } }
}
function lauf(t) {
  requestAnimationFrame(lauf); const roh = t - letzte; letzte = t; if (!welt || !W) return; const dt = klemm(roh / 1000, 0, 0.05);
  if (zustand !== 'pause') schritt(dt); malen(dt);
  /* Ruckelt es, wird die Auflösung schrittweise gesenkt */
  if (roh < 250) bildMass = misch(bildMass, roh, 0.04); if (t - seitWechsel > 2500) { if (bildMass > 27 && dichte > 0.75) { dichte = Math.max(0.75, dichte * 0.82); seitWechsel = t; bildMass = 18; groesse(); } }
}

/* Filmkorn */
(() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), b = x.createImageData(128, 128), r = wuerfel(9); for (let i = 0; i < b.data.length; i += 4) { b.data[i] = b.data[i + 1] = b.data[i + 2] = r() < 0.5 ? 0 : 255; b.data[i + 3] = r() * 150; }
  x.putImageData(b, 0, 0); document.documentElement.style.setProperty('--korn', `url(${c.toDataURL()})`);
})();
/* Holzmaserung für das Titelbrett */
(() => {
  const c = document.createElement('canvas'); c.width = 520; c.height = 120; const x = c.getContext('2d'), r = wuerfel(4); x.fillStyle = '#5f3921'; x.fillRect(0, 0, 520, 120);
  for (let i = 0; i < 34; i++) { x.strokeStyle = r() < 0.5 ? 'rgba(30,14,6,.22)' : 'rgba(165,110,68,.2)'; x.lineWidth = 0.8 + r() * 2.4; const y = r() * 120, a = r() * 9; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(130, y + a, 330, y - a, 520, y + a * 0.6); x.stroke(); }
  for (const [a, b] of [[88, 84], [430, 30]]) for (let i = 5; i > 0; i--) { x.strokeStyle = 'rgba(30,14,6,.28)'; x.lineWidth = 1.6; x.beginPath(); x.ellipse(a, b, i * 5.5, i * 2.4, 0.1, 0, TAU); x.stroke(); }
  document.documentElement.style.setProperty('--maserung', `url(${c.toDataURL()})`);
})();

function los(d) {
  Ton.lautstaerke(S.set.ton); dichte = dichteMax(); while (wahl < REVIERE.length - 1 && gefangen(wahl)) wahl++;
  const alt = d?.jagd && REVIERE[d.revier] ? d : null; if (alt) wahl = d.revier;
  weltLaden(wahl, alt?.seed); zustand = 'menu'; $('#menu').hidden = false; menuFuellen(); menuKamera(0); groesse(); if (alt) { jagdStart(alt); pausieren(); }
  requestAnimationFrame(t => { letzte = t; seitWechsel = t + 3000; lauf(t); $('#blende').classList.add('weg'); }); wolkeVerbinden();
}
/* Wird die Seite aktualisiert, geht eine laufende Jagd weiter */
window.claude?.hot?.snapshot?.(() => (jagd && (zustand === 'jagd' || zustand === 'pause') && tier.zustand !== 'betaeubt' ? { revier: welt.nr, seed: welt.seed, leben: tier.leben,
  jagd: { pfeile: jagd.pfeile, zeit: jagd.zeit, dauer: jagd.dauer, strafe: jagd.strafe, gefunden: jagd.gefunden, verletzt: jagd.verletzt, netzN: jagd.netzN, koederN: jagd.koederN, treffer: jagd.treffer }, sp: { x: sp.x, z: sp.z, blick: sp.blick, nick: sp.nick, herzen: sp.herzen } } : {}));
const beginn = d => { let ab = false; const f = () => { if (!ab) { ab = true; los(d); } }; (document.fonts?.load ? Promise.race([document.fonts.load('800 40px "National Park"'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve()).then(f, f); };
if (window.claude?.hot?.ready) claude.hot.ready(beginn); else beginn(window.claude?.hot?.data ?? {});

/* Für Tests in der Konsole */
window.bigfoot = { EIGEN, sichtbar, falscheFaehrte, spuk, packen, aufZiel, get angst() { return angst; }, get auge() { return auge; }, get W() { return W; }, jagdStart, jagdEnde, insMenu, aktionSuchen, get aktion() { return aktion; }, get drauf() { return sp.drauf; }, get welt() { return welt; }, get tier() { return tier; }, get jagd() { return jagd; }, get zustand() { return zustand; }, get S() { return S; }, sp, kamera, maler, schritt, malen, schiessen, drohen, fliehen, wechsel, waermebild, zielen, weltLaden, tierGetroffen, eingabe };
}
