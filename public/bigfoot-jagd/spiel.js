'use strict';
/* Bigfoot-Jagd – Spielablauf: Speicherstand, Steuerung, Anzeige und Menüs. Wie sich die Wesen verhalten, steht in wesen.js,
   das Zusammenspielen in zusammen.js. */
const ruhig = matchMedia('(prefers-reduced-motion:reduce)').matches;
const grob = matchMedia('(pointer:coarse)').matches;
/* Am PC mit Maus und Tastatur sieht die Anzeige etwas anders aus */
document.documentElement.classList.toggle('pc', !grob);

/* ---------- Speicherstand ---------- */
const SCHLUESSEL = 'bigfoot-jagd-v1';
const neu = () => ({ v: 1, n: 0, seit: Date.now(), geld: 0, reviere: {}, stufen: {}, tipps: 0, figur: 0, name: nameWuerfeln(), eigen: '', auftraege: [], erledigt: 0, letzter: '', set: { empf: 1, ton: 0.8, hilfe: true, fein: true } });
function sauber(d) {
  const b = neu(); if (!d || typeof d !== 'object') return b;
  const z = (x, s, a = 0, e = 1e9) => (Number.isFinite(x) ? klemm(x, a, e) : s);
  b.n = z(d.n, 0); b.seit = z(d.seit, b.seit, 0, 1e15); b.geld = Math.round(z(d.geld, 0)); b.tipps = z(d.tipps, 0);
  for (const r of REVIERE) { const q = d.reviere?.[r.id]; if (q) b.reviere[r.id] = { fang: z(q.fang, 0), stufe: Math.round(z(q.stufe, q.fang > 0 ? 1 : 0, q.fang > 0 ? 1 : 0, STUFE_MAX)), zeit: z(q.zeit, 0), sterne: z(q.sterne, 0, 0, 3), foto: typeof q.foto === 'string' && q.foto.startsWith('data:image/jpeg') ? q.foto : '' }; }
  for (const a of AUSRUESTUNG) b.stufen[a.id] = Math.round(z(d.stufen?.[a.id], 0, 0, a.preis.length));
  if (Array.isArray(d.auftraege)) b.auftraege = d.auftraege.filter(q => q && typeof q.id === 'string').slice(0, 3).map(q => ({ id: q.id, n: z(q.n, 0, 0, 99) })); b.erledigt = Math.round(z(d.erledigt, 0)); if (typeof d.letzter === 'string') b.letzter = d.letzter.slice(0, 12);
  b.figur = Math.round(z(d.figur, 0, 0, FIGUREN.length - 1)); if (Array.isArray(d.name) && NAME_A[d.name[0]] && NAME_B[d.name[1]]) b.name = [d.name[0], d.name[1]]; b.eigen = eigenName(d.eigen, NAME_LANG);
  if (d.set) b.set = { empf: z(d.set.empf, 1, 0.3, 2.5), ton: z(d.set.ton, 0.8, 0, 1), hilfe: d.set.hilfe !== false, fein: d.set.fein !== false };
  return b;
}
let S; try { S = sauber(JSON.parse(localStorage.getItem(SCHLUESSEL))); } catch { S = neu(); }
let wolke = null, wolkeUhr = 0, werte = null;
function sichern() {
  S.n++; werte = null;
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
        const alt = S; S = f; werte = null; S.set = leer ? f.set : alt.set;
        for (const k in alt.reviere) { const q = S.reviere[k]; if (q) q.foto ||= alt.reviere[k].foto; else if (f.seit === alt.seit) S.reviere[k] = alt.reviere[k]; }
        try { localStorage.setItem(SCHLUESSEL, JSON.stringify(S)); } catch { /* egal */ }
        Ton.lautstaerke(S.set.ton); if (zustand === 'menu') { gewehrBauen(); menuFuellen(); }
      }
    }
    wolke = doc; hochladen();
  } catch { /* ohne Konto bleibt der Stand auf diesem Gerät */ }
}
const stufe = id => S.stufen[id] || 0;
/* Was Ausrüstung und Figur zusammen bringen */
const wert = id => (werte ||= werteVon(S.stufen, S.figur))[id];
const gefangen = i => (S.reviere[REVIERE[i].id]?.fang || 0) > 0;
const offen = i => i === 0 || gefangen(i - 1) || gefangen(i);
/* Gefahrenstufen: Nach jedem Fang ist die nächste Stufe offen. Gejagt wird die höchste, außer man stellt sie herunter. */
const stufenWahl = {}, frei = i => { const q = S.reviere[REVIERE[i].id]; return q?.fang ? Math.min(STUFE_MAX, (q.stufe || 1) + 1) : 1; }, gewaehlt = i => klemm(stufenWahl[i] ?? frei(i), 1, frei(i));

/* ---------- Aufträge ----------
   Immer drei kleine Ziele. Ist eines geschafft, gibt es Geld, und ein neues rückt nach. z bekommt, was in der Jagd geschah,
   und sagt, wie viel davon zählt. wenn: Den Auftrag gibt es erst, wenn er auch zu schaffen ist. */
const AUFTRAEGE = [
  { id: 'fang', g: 'fang', text: 'Fang ein Wesen', ziel: 1, lohn: 80, z: e => e.sieg },
  { id: 'fang3', g: 'fang', text: 'Fang drei Wesen', ziel: 3, lohn: 240, z: e => e.sieg },
  { id: 'heil', text: 'Fang eines, ohne ein Herz zu verlieren', ziel: 1, lohn: 160, z: e => e.sieg && !e.verletzt },
  { id: 'flink', text: 'Fang eines in unter sechs Minuten', ziel: 1, lohn: 160, z: e => e.sieg && e.zeit < 360 },
  { id: 'sparsam', text: 'Fang eines mit höchstens zehn Schüssen', ziel: 1, lohn: 180, z: e => e.sieg && e.schuesse <= 10 },
  { id: 'spuren', text: 'Finde acht Spuren', ziel: 8, lohn: 140, z: e => e.funde },
  { id: 'doppelt', text: 'Lande drei Treffer, die doppelt zählen', ziel: 3, lohn: 180, z: e => e.doppelt },
  { id: 'bretter', text: 'Verrammle zwei Türen', ziel: 2, lohn: 100, z: e => e.bretter },
  { id: 'halten', text: 'Halte in einem Haus durch, bis er aufgibt', ziel: 1, lohn: 220, z: e => e.belagert },
  { id: 'foto', text: 'Erwische ihn dreimal mit einer Fotofalle', ziel: 3, lohn: 160, z: e => e.fotos },
  { id: 'stufe', text: 'Fang eines auf Gefahrenstufe 3 oder höher', ziel: 1, lohn: 300, z: e => e.sieg && e.stufe >= 3, wenn: () => REVIERE.some((_, i) => frei(i) >= 3) },
  { id: 'umstand', text: 'Fang zwei bei einem besonderen Umstand', ziel: 2, lohn: 220, z: e => e.sieg && !!e.umstand, wenn: () => REVIERE.some((_, i) => gefangen(i)) },
  { id: 'team', text: 'Fang eines zusammen mit anderen', ziel: 1, lohn: 150, z: e => e.sieg && e.team > 1, wenn: () => SERVER },
  { id: 'helfen', text: 'Hilf zwei Mitspielern wieder auf', ziel: 2, lohn: 150, z: e => e.geholfen, wenn: () => SERVER },
  ...REVIERE.map((q, i) => ({ id: 'w' + i, text: `Fang ${q.wen}`, ziel: 1, lohn: 80 + i * 50, z: e => e.sieg && e.nr === i, wenn: () => offen(i) })),
];
const auftrag = id => AUFTRAEGE.find(a => a.id === id);
function auftraegeFuellen() {
  S.auftraege = (S.auftraege || []).filter(q => auftrag(q.id));
  while (S.auftraege.length < 3) { const l = AUFTRAEGE.filter(a => (!a.wenn || a.wenn()) && a.id !== S.letzter && !S.auftraege.some(q => q.id === a.id || (a.g && auftrag(q.id).g === a.g))); if (!l.length) break; S.auftraege.push({ id: l[Math.floor(Math.random() * l.length)].id, n: 0 }); }
}
function auftraegeWerten(e) {
  auftraegeFuellen(); const fertig = []; for (const q of S.auftraege) { const a = auftrag(q.id); q.n = Math.min(a.ziel, q.n + Number(a.z(e) || 0)); if (q.n >= a.ziel) fertig.push(a); }
  if (fertig.length) { S.auftraege = S.auftraege.filter(q => !fertig.includes(auftrag(q.id))); S.erledigt = (S.erledigt || 0) + fertig.length; S.letzter = fertig[0].id; auftraegeFuellen(); } return fertig;
}
const auftragListe = () => { auftraegeFuellen(); return `<ul class="auftraege">${S.auftraege.map(q => { const a = auftrag(q.id); return `<li><span>${a.text}</span><b>${dollar(a.lohn)}</b>${a.ziel > 1 ? `<i style="--n:${q.n / a.ziel}"></i><small>${q.n} von ${a.ziel}</small>` : ''}</li>`; }).join('')}</ul>`; };
/* Der Rang wächst mit jeder neuen Gefahrenstufe und mit erledigten Aufträgen */
const RAENGE = [[0, 'Neuling'], [3, 'Spurensucher'], [6, 'Fährtenleser'], [10, 'Waldläufer'], [15, 'Jäger'], [22, 'Meisterjäger'], [32, 'Waldlegende']];
const rang = () => { const p = REVIERE.reduce((n, q) => n + (S.reviere[q.id]?.fang ? S.reviere[q.id].stufe || 1 : 0), 0) + Math.floor((S.erledigt || 0) / 2); let i = 0; while (RAENGE[i + 1] && p >= RAENGE[i + 1][0]) i++; return { name: RAENGE[i][1], p, dann: RAENGE[i + 1] }; };
const dollar = n => '$' + Math.round(n).toLocaleString('de-CH');
const uhrzeit = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- Bildfläche ---------- */
const leinwand = $('#bild');
const maler = new T.WebGLRenderer({ canvas: leinwand, antialias: true, powerPreference: 'high-performance' });
/* Schatten gibt es nur von der Taschenlampe. Reicht die Kraft des Geräts nicht, schalten sie sich später von selbst ab. */
maler.shadowMap.enabled = true; maler.shadowMap.type = T.PCFShadowMap;
/* Sehr helle Stellen (dicht vor der Lampe) laufen weich aus, statt hart weiß zu werden */
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', 'vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; vec3 rest = max(color - .72, 0.); return min(color, vec3(.72)) + .28 * (1. - exp(-rest / .28)); }');
maler.toneMapping = T.CustomToneMapping;
maler.autoClear = false;
const kamera = new T.PerspectiveCamera(60, 1, 0.08, 900); kamera.rotation.order = 'YXZ';
const waffenSzene = new T.Scene(), waffenKamera = new T.PerspectiveCamera(50, 1, 0.01, 10);
const waffenSonne = new T.DirectionalLight('#fff', 1), waffenHimmel = new T.HemisphereLight('#fff', '#444', 0.8); let gewehr = null;
waffenSzene.add(waffenSonne, waffenHimmel);
/* Ärmel und Hände gehören zur gewählten Figur */
function gewehrBauen() { const a = aussehen(S.figur); if (gewehr) { waffenSzene.remove(gewehr); gewehr.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); } gewehr = baueGewehr(a.aermel, a.hand); waffenSzene.add(gewehr); }
gewehrBauen();
let W = 0, H = 0, dichte = 1, bildMass = 16, seitWechsel = 0, schattenZuTeuer = false;
function groesse() {
  W = innerWidth; H = innerHeight;
  /* Neu setzen leert das Bild, also nur, wenn sich etwas ändert */
  if (leinwand.width !== Math.floor(W * dichte) || leinwand.height !== Math.floor(H * dichte)) { maler.setPixelRatio(dichte); maler.setSize(W, H, false); }
  kamera.aspect = waffenKamera.aspect = W / H; waffenKamera.updateProjectionMatrix();
  const k = $('#kompass'), r = k.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
  if (r.width) { k.width = r.width * d; k.height = r.height * d; }
  versatz();
}
/* Mit schöner Grafik wird so scharf gezeichnet, wie der Bildschirm kann. Ruckelt es, geht die Schärfe von selbst zurück. */
const dichteMax = () => Math.min(devicePixelRatio || 1, S.set.fein ? 3 : 1.25);
/* Im Menü rückt das Bild aus dem Bereich der Bedienfläche heraus */
function versatz() {
  if (zustand === 'menu' && !$('#menu').hidden) {
    const r = $('.revier:not([hidden])').getBoundingClientRect(), quer = W > H;
    if (quer) kamera.setViewOffset(W, H, (r.left > W / 3 ? 1 : -1) * r.width * 0.5, 0, W, H); else kamera.setViewOffset(W, H, 0, r.height * 0.42, W, H);
  } else kamera.clearViewOffset();
  kamera.updateProjectionMatrix();
}
addEventListener('resize', groesse);

/* ---------- Spielzustand ---------- */
let zustand = 'laden', vorPause = 'jagd', wahl = 0, welt = null, tier = null, jagd = null, zeit = 0, ruettel = 0, fahrt = 0, thermo = false, zoom = false, aktion = null, aktion2 = null, wesen = null, wild = null, regie = null;
const auge = new T.Vector3(), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), HOCH = new T.Vector3(0, 1, 0);
const sp = { id: 0, da: true, halb: 0.6, liegt: false, x: 0, z: 0, hoch: 1.68, blick: Math.PI / 2, nick: 0, herzen: 3, schleicht: false, puste: 1, laerm: 0, weg: 0, schonung: 0, stossX: 0, stossZ: 0, v: 0, lade: 1, akku: 1, ruf: 1 };

/* Dinge, die in jeder Welt gebraucht werden */
const punktBild = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.scale(2, 2); const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
const schattenStoff = new T.MeshBasicMaterial({ map: punktBild, color: '#050a0c', transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
const scheibe = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const fussBild = (() => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 800; const x = c.getContext('2d'); x.scale(4, 4);
  const male = () => { x.beginPath(); x.ellipse(62, 88, 37, 36, 0, 0, TAU); x.fill(); x.beginPath(); x.moveTo(28, 92); x.quadraticCurveTo(40, 130, 36, 164); x.quadraticCurveTo(60, 196, 88, 164); x.quadraticCurveTo(86, 130, 98, 90); x.fill(); [[28, 38, 14, 17], [52, 26, 10, 13], [72, 27, 9, 12], [89, 35, 8, 10], [103, 48, 7, 9]].forEach(([a, b, r, s]) => { x.beginPath(); x.ellipse(a, b, r, s, 0, 0, TAU); x.fill(); }); };
  x.shadowColor = '#0f0'; x.shadowBlur = 52; x.fillStyle = '#0f0'; male(); male(); x.shadowBlur = 0; x.fillStyle = '#f00'; male();
  return Object.assign(new T.CanvasTexture(c), { anisotropy: 8 });
})();

const ABDR = 600;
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
  for (const x of [-0.066, 0.066]) { const s = new T.Sprite(m); s.position.x = x; s.renderOrder = 3; g.add(s); } g.userData.m = m; return g;
}
function augenSetzen(g, d, deck, gr = 1) { g.userData.m.opacity = deck * klemm(d / 7, 0.3, 1); const s = (0.045 + d * 0.0095) / gr; for (const a of g.children) a.scale.setScalar(s); g.children[0].position.x = -(g.children[1].position.x = 0.066 + d * 0.0015); g.visible = deck > 0.01; }

/* ---------- Welt und Wesen aufbauen ---------- */
function weltLaden(i, seed = (Math.random() * 1e9) | 0) {
  welt?.entsorge();
  const r = REVIERE[i];
  welt = baueWelt(r, seed, S.set.fein); welt.nr = i;
  const k = baueBestie(r);
  tier = { o: r, k, x: 64, z: 0, w: 0, v: 0, zustand: 'menu', zt: 0, leben: r.leben, max: r.leben, aufmerk: 0, phase: 0, seite: 1, sink: 0, opfer: null }; wesen = null; lagerListe = [];
  k.wurzel.traverse(m => { if (m.isMesh) m.castShadow = true; });
  welt.szene.add(k.wurzel); schattenAn(tier, 1.15 * r.groesse); tier.glanz = augenPaar(r.auge); tier.glanz.position.set(0, 0.04, 0.33); k.kopf.add(tier.glanz);
  welt.abdruecke = baueAbdruecke();
  thermo = false; hitze(false);
  if (!offen(i)) { const s = new T.MeshBasicMaterial({ color: F(r.himmel[0]).multiplyScalar(0.35) }); for (const t of k.teile) t.material = s; }
  const L = r.licht; waffenSonne.color.set(L[0]); waffenSonne.intensity = L[1] * 0.8; waffenSonne.position.set(-0.6, 1, 0.7); waffenHimmel.color.set(L[2]); waffenHimmel.groundColor.set(L[3]); waffenHimmel.intensity = L[4];
  tierZeigen(0);
}
function hitze(an) {
  welt.waerme(an); welt.abdruecke.u.warm.value = an ? 1 : 0; schattenStoff.visible = !an;
  for (const q of [tier.k, ...(jagd?.tiere || []), ...kameraden()]) for (const t of q.teile) if (an) t.material = waermeStoff; else if (t.material === waermeStoff) t.material = t.userData.stoff;
}
function tierZeigen(dt) {
  const k = tier.k, d = Math.hypot(sp.x - tier.x, sp.z - tier.z);
  let blick = 0, nick = 0;
  const schaut = tier.zustand !== 'wandern' && tier.zustand !== 'flucht' && tier.zustand !== 'betaeubt' && tier.zustand !== 'koeder';
  if (schaut || tier.aufmerk > 0.3) { const p = zustand === 'menu' ? kamera.position : tier.opfer || sp; blick = winkelDiff(Math.atan2(p.x - tier.x, p.z - tier.z), tier.w); if (Math.abs(blick) > 2) blick = 0; nick = klemm(-(auge.y - fuss() - 2) / Math.max(d, 3), -0.3, 0.3); }
  const zugedeckt = tier.zustand === 'lauern' && d > 9 && zeit % 5.3 > 0.55; if (zugedeckt) nick = 0.62;
  tier.blick = misch(tier.blick || 0, blick, klemm(dt * 5, 0, 1));
  const s = k.stand, zu = (n, z, t) => { s[n] += klemm(z - s[n], -dt / t, dt / t); };
  zu('sitz', tier.zustand === 'betaeubt' && !tier.ufer ? 1 : 0, 0.9); zu('bruell', tier.zustand === 'drohen' || (tier.zustand === 'menu' && tier.bruellt > zeit) ? 1 : 0, 0.22);
  zu('pack', tier.zustand === 'packen' || zeit < (tier.hiebBis || 0) ? 1 : 0, 0.1); zu('wurf', tier.zustand === 'werfen' && tier.zt > 0.35 ? 1 : 0, 0.18); zu('fress', tier.zustand === 'koeder' && tier.frisst ? 1 : 0, 0.4);
  s.phase = tier.phase; bewegeBestie(k, zeit, dt, tier.v, tier.blick, nick);
  k.wurzel.position.set(tier.x, fuss(), tier.z); k.wurzel.rotation.y = tier.w; if (zugedeckt) for (const a of k.augen) a.scale.y = 0.1;
  if (tier.zustand === 'falle') k.wurzel.rotation.y += Math.sin(zeit * 21) * 0.13;
  const gx = kamera.position.x - tier.x, gz = kamera.position.z - tier.z, zu2 = Math.cos(winkelDiff(Math.atan2(gx, gz), tier.w + tier.blick)), zwinker = Math.sin(zeit * 0.9) > 0.985 ? 0.05 : 1;
  augenSetzen(tier.glanz, Math.hypot(gx, gz), thermo || s.sitz > 0.4 || zugedeckt ? 0 : glatt(0.25, 0.7, zu2) * Math.max(glatt(0.3, 0.75, welt.istDunkel()), tier.sink > 0.8 ? 0.75 : 0) * zwinker * (tier.zustand === 'packen' ? 0.45 : 0.95), tier.o.groesse);
  schattenSetzen(tier); tier.schatten.visible = tier.sink < 0.4; wellenZeigen();
  const netz = tier.zustand === 'falle'; if (netz && !tier.netz) { tier.netz = baueNetzUeber(); tier.netz.scale.setScalar(tier.o.groesse); welt.szene.add(tier.netz); } else if (!netz && tier.netz) { welt.szene.remove(tier.netz); tier.netz = null; }
  if (tier.netz) { tier.netz.position.copy(k.wurzel.position); tier.netz.rotation.y = tier.w + Math.sin(zeit * 21) * 0.1; }
}

/* ---------- Wo ist was, und wie klingt es von hier? ---------- */
/* Punkt am Körper in Höhe h (bei normaler Größe) */
const fuss = () => Math.max((tier.zustand === 'tauchen' ? welt.grund : welt.hoehe)(tier.x, tier.z), WASSER - 0.9) - tier.sink;
const koerper = (h, v = v2) => v.set(tier.x, fuss() + h * tier.o.groesse, tier.z);
const zumSpieler = () => Math.hypot(sp.x - tier.x, sp.z - tier.z);
const vonOrt = (x, z) => { const d = Math.hypot(x - sp.x, z - sp.z), a = winkelDiff(Math.atan2(-(x - sp.x), -(z - sp.z)), sp.blick); return { d, pan: -Math.sin(a) * klemm(d / 6, 0, 1) * 0.9, vol: klemm(1.15 / (1 + d / 26), 0, 1) }; };
const ortTon = (name, x, z, v = 1, ...r) => { const o = vonOrt(x, z); Ton[name](o.pan, o.vol * v, ...r); };
const marke = (art, x, z, dauer) => jagd.marken.push({ art, x, z, bis: zeit + dauer });
const tiefe = () => 1 / tier.o.groesse ** 1.6;
const v5 = new T.Vector3(), halbBild = () => Math.atan(Math.tan((kamera.fov * Math.PI) / 360) * (W / H));
const winkelZu = (x, z) => Math.abs(winkelDiff(Math.atan2(-(x - sp.x), -(z - sp.z)), sp.blick));
/* Habe ich die Stelle (x, z) in Höhe h gerade im Bild, ohne dass etwas davor steht? */
const sichtbar = (x, z, h, rand = 0) => Math.hypot(x - sp.x, z - sp.z) < 60 && winkelZu(x, z) < halbBild() + rand && welt.freieSicht(auge, v5.set(x, Math.max(welt.hoehe(x, z), WASSER) + h, z));
function hinweis(text) { if (jagd.hinweise.has(text)) return; jagd.hinweise.add(text); melden(text, 3); }
function wellenZeigen() {
  const an = tier.zustand === 'tauchen' && tier.nass; if (an && !tier.wellen) tier.wellen = [0, 1, 2].map(() => { const m = new T.Mesh(new T.RingGeometry(0.86, 1, 30).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#a9d3c6', transparent: true, depthWrite: false })); m.renderOrder = 1; welt.szene.add(m); return m; });
  tier.wellen?.forEach((m, i) => { m.visible = an; if (!an) return; const p = (zeit * 0.42 + i / 3) % 1; m.position.set(tier.x, WASSER + 0.03, tier.z); m.scale.setScalar(0.35 + p * 2.4); m.material.opacity = (1 - p) * 0.38; });
}
/* stark: der Schattenläufer. Bei ihm hilft keine Pause, nur die helle Lampe von Lumi. */
function lampeAus(s, stark) { if (wert('lampe') > 1 || welt.istDunkel() < 0.55 || thermo || (!stark && zeit < jagd.lampeUhr)) return; const j = jagd; j.lampeUhr = zeit + 18; dunkelBis = zeit + s; Ton.lampe(); setTimeout(() => zustand === 'jagd' && jagd === j && Ton.lampe(), s * 1000); }

/* ---------- Was das Wesen tut, kommt als Ereignis: im Einzelspiel aus wesen.js, zusammen vom Server ---------- */
const WEIT_HOERBAR = ['heulen', 'klopfen', 'bruellen'];
const EREIGNIS = {
  ton(name, x, z, v) { if (typeof Ton[name] === 'function' && (WEIT_HOERBAR.includes(name) || Math.hypot(x - sp.x, z - sp.z) < 75)) ortTon(name, x, z, v, tiefe()); },
  marke(x, z, dauer) { marke(dauer > 1e8 ? 'ziel' : 'laut', x, z, dauer); }, melden(t) { melden(t); }, hinweis(t) { hinweis(t); },
  schreck(v) { Ton.schreck(v); }, husch(x, z, k) { Ton.husch(vonOrt(x, z).pan * k); }, atmen(x, z, v) { Ton.atmen(vonOrt(x, z).pan, v); },
  beben(v, x, z) { if (x === undefined || Math.hypot(x - sp.x, z - sp.z) < 45) ruettel = Math.max(ruettel, v); }, flackern(s) { flackern(s); }, lampeAus(s, stark) { lampeAus(s, stark); },
  tritt(x, z, w, seite, v) { abdruck(x, z, w, seite); const d = Math.hypot(x - sp.x, z - sp.z); if (d < 40) ortTon('stampf', x, z, (v > 4 ? 0.7 : 0.26) * tier.o.groesse); if (v > 4 && d < 14) ruettel = Math.max(ruettel, 0.16 * (1 - d / 14)); },
  spuren(l) { for (const q of l) abdruck(...q); }, funde(l) { for (const q of l) fund(...q); },
  spritzt(x, z, n) { for (let i = 0; i < 3; i++) funken(v3.set(x + Math.random() - 0.5, WASSER + 0.3 + i * 0.5, z + Math.random() - 0.5), i ? '#d6ece4' : '#7fb0a4', n / 3); },
  schneit(x, z) { for (let i = 0; i < 3; i++) funken(v3.set(x, welt.hoehe(x, z) + 0.3 + i * 0.5, z), '#ffffff', 12); },
  schnarchen(x, z) { Ton.schnarchen(vonOrt(x, z).vol * 0.5); },
  sackgasse() { melden('Die Spur hört einfach auf …', 3.2); Ton.schreck(0.3); flackern(0.6); },
  stein(id, x, y, z, vx, vy, vz) { const m = new T.Mesh(baueStein(wuerfel(3), tier.o.stein), stoff()); m.scale.setScalar(0.34 * tier.o.groesse); m.position.set(x, y, z); welt.szene.add(m); jagd.steine.push({ id, m, v: new T.Vector3(vx, vy, vz) }); },
  steinWeg(id, art) { const s = jagd.steine.find(q => q.id === id); if (!s) return; const q = s.m.position; if (art) { funken(q, welt.revier.boden[0], 10); ortTon('stampf', q.x, q.z, 0.8); } welt.szene.remove(s.m); jagd.steine = jagd.steine.filter(k => k !== s); },
  koeder(id, x, z) { const m = baueKoeder(); jagd.koeder.push({ id, m, x, z, rest: 1 }); hinlegen(m, x, z); }, koederLeer(id) { const k = jagd.koeder.find(q => q.id === id); if (k) { k.rest = 0; k.m.visible = false; } },
  /* Hinterhältig: Er klaut Köder, zerreißt Netze, zertrümmert Fotofallen und ahmt Stimmen nach */
  koederWeg(id) { const k = jagd.koeder.find(q => q.id === id); if (k) { k.rest = 0; k.m.visible = false; } },
  fallKaputt(id) { const f = jagd.fallen.find(q => q.id === id); if (f) { f.offen = false; f.m.visible = false; v3.set(f.x, welt.hoehe(f.x, f.z) + 0.3, f.z); funken(v3, '#c9a06a', 8); } },
  fotoKaputt(id) { const i = jagd.fotos.findIndex(q => q.id === id); if (i < 0) return; const f = jagd.fotos[i]; jagd.fotos.splice(i, 1); welt.szene.remove(f.m); v3.set(f.x, welt.hoehe(f.x, f.z) + 0.6, f.z); funken(v3, '#7f9a5a', 8); },
  nachruf(wen, n, x, z) {
    const m = mit ? spielerVon(wen) : null; melden(wen === sp.id && mit ? 'Etwas ruft mit deiner Stimme …' : `${m ? nameVon(m) : 'Jemand'}: ${ZURUFE[n]}`, 3);
    ortTon('ruf2', x, z, 1, true); marke('laut', x, z, 5); jagd.nachruf = { x, z, zeit: jagd.dauer };
  },
  /* Fotofalle und Leuchtfackel */
  fotofalle(id, x, z) { const m = baueFotofalle(); jagd.fotos.push({ id, m, x, z }); hinlegen(m, x, z); m.quaternion.identity(); m.rotation.y = Math.atan2(sp.x - x, sp.z - z) + Math.PI; },
  ausgeloest(id, x, z) {
    const f = jagd.fotos.find(q => q.id === id); if (!f) return; jagd.fotoTreffer++; jagd.sichtung = { x, z, zeit: jagd.dauer };
    const b = schein('#ffffff', 5, 1); b.position.set(f.x, welt.hoehe(f.x, f.z) + 0.7, f.z); welt.szene.add(b); setTimeout(() => { welt.szene?.remove(b); b.material.map.dispose(); b.material.dispose(); }, 160);
    ortTon('foto', f.x, f.z, 1.2); marke('foto', x, z, 22); const d = Math.round(Math.hypot(x - sp.x, z - sp.z)); melden(`Fotofalle! Er ist dort vorbei, ${d} m von dir.`, 3.5);
  },
  fackel(id, x, z, dauer) {
    const m = baueFackel(), y = welt.hoehe(x, z), s = schein('#ff5a40', 3.4, 0.95); hinlegen(m, x, z); s.position.set(x, y + 0.35, z); s.renderOrder = 4; welt.szene.add(s);
    jagd.fackeln.push({ id, m, schein: s, x, y, z, rest: dauer, uhr: 0, fl: 1 }); ortTon('zischen', x, z, 1.4);
  },
  scheu() { if (zumSpieler() < 45) melden('Das Licht vertreibt ihn!', 2.6); },
  falle(id, x, z) { const m = baueFalle(); jagd.fallen.push({ id, m, x, z, offen: true }); hinlegen(m, x, z); }, fallZu(id) { const f = jagd.fallen.find(q => q.id === id); if (f) { f.offen = false; f.m.visible = false; } },
  gefunden(id, id_, n) { const f = jagd.funde.find(q => q.id === id); jagd.gefunden = n; if (id_ === sp.id) jagd.meineFunde++; if (!f) return; f.da = false; f.m.visible = f.g.visible = false; Ton.fund(); melden(`${id_ === sp.id ? FUNDE[f.art] : `${wer(id_)} hat eine Spur gefunden`}: $40. Der Kompass zeigt, wohin er ging.`, 3.2); },
  getroffen(id, doppelt, n) { jagd.treffer = n; if (id === sp.id && doppelt === 1) jagd.doppelt++; $('#wach').hidden = false; wachBalken(); melden(id !== sp.id ? `${wer(id)} hat getroffen!` : doppelt === 2 ? 'Kaum Wirkung! Warte kurz, oder triff ihn von hinten.' : doppelt ? 'Überraschungstreffer, zählt doppelt!' : ['Getroffen!', 'Der sitzt!', 'Volltreffer!'][n % 3]); },
  schlaeft() { $('#wach').hidden = false; tier.leben = 0; wachBalken(); jagd.fangZeit = jagd.dauer; Ton.sieg(); melden(`Er schläft! ${mit ? 'Geht hin und legt' : 'Geh hin und leg'} ihm den Peilsender an.`, 5); },
  packen(id, a) { if (id === sp.id) gepackt(a); else { melden(`Er hat ${wen(id)} gepackt! Schieß ihn weg!`, 3); ortTon('bruellen', tier.x, tier.z, 1.2, tiefe()); } },
  befreit(id, von) { if (id === sp.id) { $('#hud').classList.remove('pack'); melden(`${wer(von)} hat dich befreit!`, 3); } else if (von === sp.id) melden(`Du hast ${wen(id)} befreit!`, 3); },
  /* Häuser */
  tuer(id, zu, hp, kaputt, bretter) {
    const h = welt.haeuser[id]; if (!h) return; const tr = h.tuer, vorher = tr.gemeldet || 0, nah = Math.hypot(tr.x - sp.x, tr.z - sp.z) < 7;
    Object.assign(tr, { zu: !!zu, hp, kaputt: !!kaputt, gemeldet: zu ? hp : 0 }); tr.block.aus = !zu; h.bretter = bretter; if (!nah || !zu || hp <= vorher) return;
    if (hp > 2 && jagd.dauer - jagd.brettZeit < 2) { jagd.bretter++; jagd.brettZeit = -9; }
    /* Rückmeldung für alle, die an der Tür stehen */
    melden(hp > 2 ? `Verrammelt! Die Tür hält jetzt ${hp} Schläge.` : bretter > 0 ? 'Tür zu. Sie hält 2 Schläge. Mit Brettern hält sie 6.' : 'Tür zu. Sie hält 2 Schläge.', 3);
  },
  gehalten() { jagd.belagert++; },
  /* Stand eines Hauses: Licht, Vorrat an Brettern, Bretter vor jedem Fenster, wer im Schrank steckt */
  haus(id, licht, bretter, fenster, wer) {
    const h = welt.haeuser[id]; if (!h) return; const drin = welt.imHaus(sp.x, sp.z) === h, warLicht = h.licht;
    h.licht = !!licht; h.bretter = bretter; (fenster || []).forEach((hp, i) => { const f = h.fenster[i]; if (!f) return; if (drin && hp > 0 && !f.zu) melden('Fenster vernagelt. Hier kommt er nicht mehr durch.', 3); f.zu = hp > 0; f.hp = hp; f.block.hoch = f.zu ? h.hoch : 1.02; });
    if (drin && warLicht !== h.licht) melden(h.licht ? 'Licht an. Jetzt sieht er von weitem, dass jemand da ist.' : 'Licht aus. Im Dunkeln bemerkt er das Haus nicht so leicht.', 3.2);
    h.schrank.wer = wer; if (wer === sp.id) schrankSetzen(h); else if (sp.versteck === h) schrankSetzen(null);
  },
  tuerHaelt(hp) { melden(hp > 1 ? `Die Tür hält noch ${hp} Schläge!` : 'Noch ein Schlag, dann ist die Tür hin!', 2); },
  erholt() { wachBalken(); if (!jagd.erholtGesagt) { jagd.erholtGesagt = true; melden('Er erholt sich! Bleib ihm auf den Fersen.', 3.2); } },
  sprung() { Ton.schreck(0.6); hinweis('Er springt! Renn zur Seite!'); },
  verfehlt() { melden('Daneben! Triff ihn jetzt von hinten: Das zählt doppelt.', 2.4); },
  autsch(x, z, text, h) { autsch(x, z, text, h); }, ko() { sp.da = false; jagdEnde('ko'); },
};
const ereignis = (was, an, ...w) => { if (an === null || an === sp.id) EREIGNIS[was]?.(...w); };
function hinlegen(m, x, z) { m.position.set(x, welt.hoehe(x, z), z); m.quaternion.setFromUnitVectors(HOCH, welt.neigung(x, z, v3)); welt.szene.add(m); ortTon('holz', x, z, 0.3); }

/* Spielt man allein, läuft das Verhalten des Wesens gleich hier. Das Gegenstück für mehrere steht in zusammen.js. */
const ALLEIN = {
  anfang(neuling) { Object.assign(sp, { id: 0, da: true, liegt: false }); wesen = neuesWesen(tier, welt, [sp], ereignis); wild = neueTiere(welt, [sp]); wesen.anfang(neuling); },
  schritt(dt) { sp.halb = halbBild(); if (tier.zustand !== 'betaeubt') jagd.zeit -= dt; if (jagd.zeit <= 0) return jagdEnde('zeit'); if (fahrt < 0.5) { wesen.schritt(dt); wild.schritt(dt); } },
  schuss() { wesen.schuss(sp, wert('lader')); }, tuer(id, was) { wesen.tuer(sp, id, was); }, treffer(p) { wesen.getroffen(sp, wert('pfeil'), p.frei); }, einschlag(x, z) { wesen.einschlag(sp, x, z); }, wild(i) { wild.liste[i].schlaf = 25; },
  haus(id, art, nr) { wesen.haus(sp, id, art, nr); }, koeder(x, z) { wesen.koederLegen(x, z); }, netz(x, z) { wesen.netzLegen(x, z); }, foto(x, z) { wesen.fotoLegen(x, z); }, fackel(x, z) { wesen.fackelAn(x, z); }, rufen() { wesen.rufen(sp); }, finden(id) { wesen.finden(sp, id); }, auffuellen() {}, anlegen() { jagdEnde('sieg'); },
};

/* Er hat dich: einen Moment lang ist nur noch sein Gesicht da */
function gepackt(a) {
  if (zoom) zielen(false); if (thermo) waermebild(false); loslassen(); const r = 1.3 * tier.o.groesse;
  Object.assign(tier, { zustand: 'packen', zt: 1.15, opfer: sp, x: sp.x + Math.sin(a) * r, z: sp.z + Math.cos(a) * r, w: a + Math.PI, v: 0, vonQ: kamera.quaternion.clone() });
  sp.blick = Math.atan2(-Math.sin(a), -Math.cos(a)); sp.nick = 0.12; sp.vx = sp.vz = 0; Ton.schreck(1.3); Ton.bruellen(0, 1.5, tiefe()); ruettel = 1; $('#hud').classList.add('pack'); try { navigator.vibrate?.([60, 40, 300]); } catch { /* nicht erlaubt */ }
}
const inKlauen = () => tier.zustand === 'packen' && tier.opfer === sp;

/* ---------- Grusel: Nacht, Angst, flackernde Lampe und Dinge im Augenwinkel ---------- */
let angst = 0, flackerBis = 0, dunkelBis = 0;
const hinten = (weit, seite = 0) => ({ x: sp.x + Math.sin(sp.blick) * weit + Math.cos(sp.blick) * seite, z: sp.z + Math.cos(sp.blick) * weit - Math.sin(sp.blick) * seite });
function flackern(s) { if (wert('lampe') > 1 || welt.istDunkel() < 0.55 || thermo) return; flackerBis = zeit + s; Ton.lampe(); }
function lampeRegeln() { if (wert('lampe') > 1) { welt.flacker = 1.35; return; } welt.flacker = zeit < dunkelBis ? 0 : zeit < flackerBis && !ruhig ? (Math.sin(zeit * 16) + Math.sin(zeit * 9.3) > -0.1 ? 1 : 0.18) : 1 - 0.05 * Math.sin(zeit * 3.1) * Math.sin(zeit * 1.3); }
/* Wetter: Regen, Sturm, Schneetreiben und Gewitter wechseln während der Jagd. Im Blitz ist es kurz taghell. */
function wetterSchritt() {
  const j = jagd, W = wetterBei(welt.seed, j.dauer, welt.revier.id), drin = !!welt.imHaus(sp.x, sp.z);
  if (W.art !== j.wetter) { if (j.wetter !== undefined && !j.bestie) melden(WETTER[W.art].text, 4.5); j.wetter = W.art; }
  welt.dicht(tier.o.sichtMal * W.sicht); welt.wetter(W.art, drin ? 0 : W.kraft); Ton.wetter(W.nass, W.wind, drin);
  if (WETTER[W.art].blitz) for (const t of blitzZeiten(welt.seed, W.phase)) if (t > (j.blitzZeit || 0) && t <= j.dauer) {
    j.blitzZeit = t; if (j.dauer - t > 1.5) continue; j.blitzAn = zeit; const nah = streu(welt.seed, Math.round(t * 10)) < 0.4, pan = streu(welt.seed, Math.round(t * 7)) * 1.6 - 0.8;
    setTimeout(() => zustand === 'jagd' && Ton.donner(pan, nah ? 0.9 : 0.55, nah), nah ? 350 : 1500 + Math.random() * 1200); if (nah) ruettel = Math.max(ruettel, 0.25);
  }
  const b = zeit - (j.blitzAn ?? -9); welt.blitz(thermo ? 0 : b < 0.09 ? 1 : b < 0.17 ? 0.12 : b < 0.3 ? 0.75 : b < 0.65 ? 0.75 * (1 - (b - 0.3) / 0.35) : 0);
}
function gruseln(dt) {
  const z = tier.zustand, d = zumSpieler(), r = welt.revier, j = jagd; j.grusel -= dt;
  if (inKlauen()) ruettel = Math.max(ruettel, 0.72);
  const soll = z === 'betaeubt' ? 0 : ['drohen', 'angriff', 'packen', 'sprung', 'belagern'].includes(z) ? 1 : z === 'kreisen' ? 0.9 : ['pirschen', 'starren', 'tauchen', 'verstecken', 'jagen'].includes(z) ? 0.45 + 0.4 * glatt(30, 10, d) : 0.12 + 0.6 * glatt(45, 13, d);
  angst = misch(angst, soll, klemm(dt * (soll > angst ? 1.6 : 0.6), 0, 1)); welt.dunkelheit(misch(r.dunkel[0], r.dunkel[1], glatt(0, 90, j.dauer)));
  j.angstUhr = (j.angstUhr || 0) - dt; if (j.angstUhr < 0) { j.angstUhr = 0.2; Ton.angst(angst); $('#duester').style.opacity = (0.42 + 0.58 * angst).toFixed(2); }
  if (j.dauer > 32 && j.tag < 1) { j.tag = 1; melden('Es wird dunkel …'); } if (j.dauer > 85 && j.tag < 2) { j.tag = 2; melden('Jetzt ist es Nacht. Er sieht dich besser als du ihn.', 3.2); }
  j.dunst = klemm(j.dunst + (z === 'starren' && d < 60 ? dt * 0.45 : -dt * 0.3), 0, 1); welt.nebel(j.dunst);
  wetterSchritt(); fackelSchritt(dt);
  /* Wer einem nachgeahmten Ruf folgt und ihn dort findet, erfährt einmal, was los war */
  const nr = j.nachruf; if (nr && !j.nachGesagt && j.dauer - nr.zeit < 90 && Math.hypot(nr.x - sp.x, nr.z - sp.z) < 16 && d < 22) { j.nachGesagt = true; melden('Das war gar kein Mensch. Er ahmt Stimmen nach!', 4); }
  /* Ist er nah, knurrt er aus seiner Richtung. Steht er dicht hinter dir, hörst du ihn atmen. */
  j.knurrUhr = (j.knurrUhr ?? 6) - dt;
  if (j.knurrUhr < 0 && d < 26 && ['pirschen', 'kreisen', 'starren', 'lauern', 'jagen', 'belagern', 'verstecken'].includes(z)) {
    j.knurrUhr = 4.5 + Math.random() * 5; const hinter = Math.abs(winkelDiff(Math.atan2(-(tier.x - sp.x), -(tier.z - sp.z)), sp.blick)) > 1.75, o = vonOrt(tier.x, tier.z);
    if (d < 9 && hinter) Ton.atmen(o.pan, 0.65); else Ton.knurren(o.pan, Math.max(0.25, o.vol) * 1.1, tiefe());
  }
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
const naechsteKiste = () => welt.kisten.reduce((a, b) => (Math.hypot(b[0] - sp.x, b[1] - sp.z) < Math.hypot(a[0] - sp.x, a[1] - sp.z) ? b : a));
const wachBalken = () => { $('#wBalken').style.width = klemm((tier.leben / tier.max) * 100, 0, 100) + '%'; $('#wName').textContent = jagd?.bestie ? (tier.leben > 0 ? 'Deine Kraft' : 'Du schläfst') : tier.leben > 0 ? 'Wie wach: ' + tier.o.wesen : tier.o.wesen + ' schläft'; };

/* ---------- Spieler ---------- */
function autsch(x, z, text, uebrig) {
  if (zustand !== 'jagd') return;
  $('#hud').classList.remove('pack'); sp.herzen = uebrig; jagd.verletzt = true; jagd.heilUhr = 0; ruettel = 1; Ton.au();
  const a = Math.atan2(sp.x - x, sp.z - z); sp.stossX = Math.sin(a) * 9; sp.stossZ = Math.cos(a) * 9;
  const v = $('#treffer'); v.classList.add('an'); requestAnimationFrame(() => requestAnimationFrame(() => v.classList.remove('an')));
  try { navigator.vibrate?.(180); } catch { /* nicht erlaubt */ }
  herzen(); if (uebrig > 0) melden(text);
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
  if (jagd?.bestie) return bestieTat(1);
  if (zustand !== 'jagd' || inKlauen() || sp.liegt || sp.versteck || menuAuf()) return;
  Ton.start();
  if (sp.lade < 1) return;
  if (jagd.pfeile <= 0) { Ton.leer(); melden('Keine Pfeile mehr! Der Kompass zeigt dir die nächste Kiste.', 3); marke('kiste', ...naechsteKiste(), 14); return; }
  jagd.pfeile--; sp.lade = 0; jagd.schuesse++; Ton.schuss(); setTimeout(() => zustand === 'jagd' && jagd.pfeile > 0 && Ton.laden(), wert('lader') * 550);
  const r = kamera.getWorldDirection(new T.Vector3()), hit = aufZiel(), v = PFEIL_TEMPO;
  if (hit && S.set.hilfe) { koerper(hit.h); const t = hit.d / v, fahr = tier.zustand === 'taumeln' ? 0 : tier.v; v2.x += Math.sin(tier.w) * fahr * t; v2.z += Math.cos(tier.w) * fahr * t; r.copy(v2.sub(auge).normalize()); }
  const m = bauePfeil(); m.position.copy(auge).addScaledVector(r, 0.6); m.position.y -= 0.08; m.lookAt(v3.copy(m.position).add(r)); welt.szene.add(m);
  regie.schuss(jagd.schuesse, r); jagd.fliegend.push({ m, nr: jagd.schuesse, r: r.multiplyScalar(v), weg: 0, frei: VERBORGEN.includes(tier.zustand) || (tier.aufmerk < 0.5 && RUHIG.includes(tier.zustand)) });
  gewehr.userData.stoss = 1; ruettel = Math.max(ruettel, 0.12); sp.laerm = 26; if (jagd.tipp === 4) jagd.tippFertig = true; anzeigePfeile();
}
function pfeileFliegen(dt) {
  jagd.fliegend = jagd.fliegend.filter(p => {
    const l = p.r.length() * dt, n = Math.ceil(l / 0.35);
    for (let i = 0; i < n; i++) {
      p.m.position.addScaledVector(p.r, dt / n); p.weg += l / n; const q = p.m.position, g = tier.o.groesse, h = q.y - fuss();
      if (tier.zustand !== 'betaeubt' && Math.hypot(q.x - tier.x, q.z - tier.z) < 0.68 * g && h > 0 && h < 2.6 * g) { funken(q, '#ffb27a', 10); welt.szene.remove(p.m); if (!p.fremd) regie.treffer(p); return false; }
      if (!p.fremd) for (const t of jagd.tiere) if (!(t.schlaf > 0) && Math.hypot(q.x - t.x, q.z - t.z) < t.radius && q.y - welt.hoehe(t.x, t.z) < t.hoehe && q.y > welt.hoehe(t.x, t.z)) {
        t.schlaf = 25; regie.wild(jagd.tiere.indexOf(t)); welt.szene.remove(p.m); ortTon('treffer', t.x, t.z, 0.6); jagd.strafe += 50; melden(t.art === 'hirsch' ? 'Das war ein Hirsch! $50 Strafe.' : 'Das war ein Hase! $50 Strafe.'); return false;
      }
      const nass = q.y < WASSER, boden = nass || q.y < welt.hoehe(q.x, q.z);
      if (boden || welt.trifftBaum(q.x, q.y, q.z)) {
        funken(q, nass ? '#bfe0d8' : boden ? welt.revier.boden[2] : '#c9a06a', 6); if (nass) { p.m.visible = false; ortTon('platsch', q.x, q.z, 0.35); } else ortTon('holz', q.x, q.z, boden ? 0.2 : 0.5); setTimeout(() => welt?.szene.remove(p.m), 15000);
        if (!p.fremd && Math.hypot(q.x - tier.x, q.z - tier.z) < 18) regie.einschlag(q.x, q.z); return false;
      }
    }
    if (p.weg > 110) { welt.szene.remove(p.m); return false; } return true;
  });
  for (const s of jagd.steine) { s.v.y -= 9.8 * dt; s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 7; s.m.rotation.z += dt * 5; }
  jagd.funken = jagd.funken.filter(f => { f.t -= dt; f.m.material.opacity = klemm(f.t * 1.8, 0, 1); f.v.y -= 7 * dt; f.m.position.addScaledVector(f.v, dt); return f.t > 0 || (welt.szene.remove(f.m), f.m.material.dispose(), false); });
}
function funken(p, farbe, n) { for (let i = 0; i < n; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: punktBild, color: farbe, transparent: true, depthWrite: false })); m.scale.setScalar(0.12 + Math.random() * 0.22); m.position.copy(p); welt.szene.add(m); jagd.funken.push({ m, t: 0.4 + Math.random() * 0.4, v: new T.Vector3((Math.random() - 0.5) * 4, Math.random() * 3.5, (Math.random() - 0.5) * 4) }); } }

const eingabe = { x: 0, y: 0, tasten: {} };
function spielerSchritt(dt) {
  if (inKlauen() || sp.liegt) { sp.v = 0; sp.rennt = false; sp.laerm = 0; if (sp.liegt) sp.hoch = misch(sp.hoch, 0.62, klemm(dt * 4, 0, 1)); return; }
  /* Im Schrank: stillstehen, nur der Kopf dreht sich ein Stück */
  if (sp.versteck) { sp.v = 0; sp.vx = sp.vz = 0; sp.rennt = false; sp.laerm = 0; sp.hoch = misch(sp.hoch, 1.5, klemm(dt * 6, 0, 1)); sp.blick = sp.mitte + klemm(winkelDiff(sp.blick, sp.mitte), -0.75, 0.75); sp.nick = klemm(sp.nick, -0.4, 0.4); return; }
  const T_ = eingabe.tasten; let ix = eingabe.x + ((T_.d || T_.arrowright ? 1 : 0) - (T_.a || T_.arrowleft ? 1 : 0)), iy = eingabe.y + ((T_.w || T_.arrowup ? 1 : 0) - (T_.s || T_.arrowdown ? 1 : 0));
  const l = Math.hypot(ix, iy); if (l > 1) { ix /= l; iy /= l; }
  const willRennen = (T_.shift || stick.rennt) && iy > 0.25, rennt = willRennen && sp.puste > 0.02 && !sp.erschoepft && !zoom;
  if (rennt && sp.schleicht) schleichen(false);
  sp.puste = klemm(sp.puste + (rennt ? -dt / (6.5 * wert('puste')) : dt / 7), 0, 1); if (sp.puste <= 0.02) sp.erschoepft = true; if (sp.puste > 0.3) sp.erschoepft = false;
  const tief = welt.tief(sp.x, sp.z), tempo = (rennt ? 6.7 : sp.schleicht ? 1.9 : 3.8) * wert('tempo') * (zoom ? 0.55 : 1) * (tief > 0.15 ? 0.6 : 1);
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
  sp.hoch = misch(sp.hoch, sp.schleicht ? 1.08 : 1.68, klemm(dt * 8, 0, 1)); sp.lade = Math.min(1, sp.lade + dt / wert('lader')); sp.ruf = Math.min(1, sp.ruf + dt / 22);
  if (thermo) { sp.akku -= dt / wert('akku'); if (sp.akku <= 0) { sp.akku = 0; waermebild(false); melden('Akku leer. Lädt sich langsam wieder auf.'); } } else sp.akku = Math.min(1, sp.akku + dt / 34);
  /* Nuri erholt sich von selbst */
  const h = wert('heilen'); if (h && !mit && sp.herzen < wert('weste') && (jagd.heilUhr = (jagd.heilUhr || 0) + dt) > h) { jagd.heilUhr = 0; sp.herzen++; herzen(); Ton.fund(); melden('Ein Herz ist wieder da.'); }
  sp.rennt = rennt; $('#stick').classList.toggle('renn', rennt);
}
function kameraSetzen(dt) {
  const wipp = ruhig ? 0 : 1, p = (sp.weg / (sp.rennt ? 1.7 : 1.25)) * Math.PI, a = klemm(sp.v / 6, 0, 1) * wipp;
  auge.set(sp.x, Math.max(welt.hoehe(sp.x, sp.z), WASSER - 0.9) + sp.hoch + Math.sin(p * 2) * 0.035 * a, sp.z);
  /* Im Schrank sitzt die Kamera im Schrank, obwohl man für das Spiel davor steht */
  if (sp.versteck) { const q = sp.versteck.schrank; auge.x = q.x + (q.vor[0] - q.x) * 0.2; auge.z = q.z + (q.vor[1] - q.z) * 0.2; auge.y = sp.versteck.y + 1.5; }
  ruettel = Math.max(0, ruettel - dt * 1.6); const q = ruettel * ruettel * wipp;
  const fovZ = (W < H ? 76 : 62), fov = zoom ? 17 : fovZ + (sp.rennt ? 6 : 0); kamera.fov = misch(kamera.fov, fov, klemm(dt * 10, 0, 1)); kamera.updateProjectionMatrix();
  if (inKlauen()) {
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
function tiereSetzen(liste) { jagd.tiere = liste.map(q => { const t = (q.art === 'hase' ? baueHase : baueHirsch)(); Object.assign(t, { x: q.x, z: q.z, w: q.w, v: 0, schlaf: 0, liegt: 0 }); welt.szene.add(t.wurzel); schattenAn(t, t.radius * 1.5); return t; }); }
function tiereZeigen(dt) {
  jagd.tiere.forEach((t, i) => {
    const hase = t.art === 'hase', q = wild?.liste[i]; if (q) { t.x = q.x; t.z = q.z; t.w = q.w; t.v = q.v; t.schlaf = q.schlaf; }
    t.liegt = t.schlaf > 0 ? Math.min(1, t.liegt + dt * 2) : Math.max(0, t.liegt - dt); t.phase = (t.phase || 0) + t.v * dt * (hase ? 5 : 2.6);
    t.wurzel.position.set(t.x, welt.hoehe(t.x, t.z) + (hase ? Math.abs(Math.sin(t.phase)) * 0.2 : Math.abs(Math.sin(t.phase)) * 0.05) * klemm(t.v, 0, 1) + t.liegt * t.radius * 0.3, t.z); t.wurzel.rotation.set(0, t.w, t.liegt * 1.45);
    t.beine.forEach((b, n) => { b.rotation.x = Math.sin(t.phase + (n % 3 ? Math.PI : 0)) * 0.6 * klemm(t.v / 3, 0, 1); }); schattenSetzen(t);
  });
}
function kraehenLos(x, z) { const k = jagd.kraehen; if (k.aktiv) return; k.aktiv = 7; k.uhr = 45 + Math.random() * 30; const h = welt.hoehe(x, z); k.voegel.forEach(v => { v.visible = true; v.position.set(x + (Math.random() - 0.5) * 5, h + 3 + Math.random() * 5, z + (Math.random() - 0.5) * 5); const a = Math.random() * TAU; v.userData.v = new T.Vector3(Math.sin(a) * 5, 2.6 + Math.random() * 1.6, Math.cos(a) * 5); v.rotation.y = a; }); ortTon('kraehen', x, z, 0.4); }
function kraehenSchritt(dt) {
  const k = jagd.kraehen;
  if (!k.aktiv) { k.uhr -= dt; if (k.uhr < 0 && (tier.zustand === 'wandern' || tier.zustand === 'flucht') && zumSpieler() > 18) kraehenLos(tier.x, tier.z); return; }
  k.aktiv = Math.max(0, k.aktiv - dt); for (const v of k.voegel) { v.position.addScaledVector(v.userData.v, dt); const s = Math.sin(zeit * 17 + v.id) * 0.8; v.userData.fluegel[0].rotation.z = -s; v.userData.fluegel[1].rotation.z = s; if (!k.aktiv) v.visible = false; }
}
const FUNDE = { haar: 'Haarbüschel gefunden', nest: 'Schlafnest gefunden', fisch: 'Fischreste gefunden' };
function fund(id, art, x, z, w) {
  const m = baueSpur(art, tier.o.fell); m.position.set(x, welt.hoehe(x, z), z); m.rotation.y = w; welt.szene.add(m);
  const g = new T.Sprite(new T.SpriteMaterial({ map: punktBild, color: '#ffe9a0', transparent: true, opacity: 0.5, depthWrite: false })); g.position.set(x, m.position.y + 0.6, z); welt.szene.add(g); jagd.funde.push({ id, art, x, z, m, g, da: true });
}

/* ---------- Jagd: Anfang und Ende ---------- */
function jagdStart(alt, netz) {
  /* Gefahrenstufe und Umstand: zusammen sagt sie der Server, allein gilt die Wahl aus dem Menü. Beim allerersten Fang bleibt alles wie gewohnt. */
  const st = netz ? netz.stufe : alt ? alt.jagd.stufe : gewaehlt(welt.nr), o = jagdWesen(REVIERE[welt.nr], st, netz ? netz.umstand : alt ? alt.jagd.umstand : gefangen(welt.nr) ? umstandWuerfeln(st) : '');
  tier.o = o; tier.leben = tier.max = o.leben; tier.k.wurzel.scale.setScalar(o.groesse / REVIERE[welt.nr].groesse);
  Ton.start(); zustand = 'jagd'; regie = netz ? MIT : ALLEIN; werte = null; $('#menu').hidden = true; $('#hud').hidden = false; $('#blatt').hidden = true;
  kamera.clearViewOffset(); kamera.updateMatrixWorld();
  jagd = { stufe: o.stufe, umstand: o.umstand, umSagen: o.stufe > 1 || !!o.umstand, meineFunde: 0, doppelt: 0, bretter: 0, belagert: 0, brettZeit: -9, pfeile: o.pfeile || PFEILE, schuesse: 0, treffer: 0, dauer: 0, zeit: o.zeit, strafe: 0, gefunden: 0, verletzt: false, fliegend: [], steine: [], funken: [], marken: [], koeder: [], fallen: [], funde: [], tiere: [], kraehen: { uhr: 12, aktiv: 0, voegel: [] }, netzN: wert('netz'), koederN: wert('koeder'), fotoN: wert('foto'), fackelN: wert('fackel'), fotos: [], fackeln: [], fotoTreffer: 0, sichtung: null,
    tipp: S.tipps ? 9 : 0, tippUhr: 0, grusel: S.tipps ? 22 : 40, tag: 0, schritte: 0, schrittUhr: 0, phantom: null, augen: null, hinweise: new Set(), lampeUhr: 0, dunst: 0, vonPos: kamera.position.clone(), vonQ: kamera.quaternion.clone(), warn: 0, herzUhr: 0 };
  Object.assign(sp, { x: LAGER.start[0], z: LAGER.start[1], blick: Math.PI / 2, nick: 0, herzen: wert('weste'), schleicht: false, puste: 1, laerm: 0, weg: 0, schonung: 0, stossX: 0, stossZ: 0, vx: 0, vz: 0, lade: 1, akku: 1, ruf: 1, erschoepft: false, gesamt: 0, da: true, liegt: false, gesehen: 0, schrank: null, versteck: null });
  zoom = false; thermo = false; hitze(false); schleichen(false); fahrt = 1; ruettel = 0;
  angst = 0.1; flackerBis = dunkelBis = 0; $('#hud').classList.remove('pack', 'schrank'); welt.nebel(0); welt.dicht(o.sichtMal); welt.lampe.distance = 46 * wert('lampe') * o.lampeMal; lagerRaeumen(); $('#hud').classList.toggle('mit', !!netz); bestieKnoepfe(false); tier.hiebBis = 0;
  regie.anfang(!S.tipps, netz); if (wild) tiereSetzen(wild.liste); for (let i = 0; i < 6; i++) { const v = baueKraehe(); v.visible = false; welt.szene.add(v); jagd.kraehen.voegel.push(v); }
  if (alt) {
    fahrt = 0; Object.assign(jagd, alt.jagd); Object.assign(sp, alt.sp); tier.leben = alt.leben; if (tier.leben < tier.max) { $('#wach').hidden = false; wachBalken(); }
  } else $('#wach').hidden = !(netz && tier.leben < tier.max);
  /* Mit guter Ausrüstung passt mehr in die Tasche; zusammen zählt der Server die Pfeile */
  if (!netz && !o.pfeile && stufe('pfeil') + stufe('lader') >= 4) jagd.pfeile = Math.max(jagd.pfeile, 10);
  kamera.fov = W < H ? 76 : 62; $('#rohr').hidden = true; $('#hud').classList.remove('zoom'); $('#waerme').hidden = true; $('#kreuz').hidden = false; $('#ziel').classList.remove('an'); $('#wWaerme').classList.remove('an'); $('#hilfe').hidden = true;
  herzen(); anzeigePfeile(); stickRuhe(); groesse();
  if (!alt) startSpruch();
}
/* Der erste Satz der Jagd. Spielt einer den Bigfoot, erfahren es alle. */
function startSpruch() {
  if (jagd.bestie) melden(`Du bist ${tier.o.wesen.replace(/^Der /, 'der ')}. Erwisch alle Jäger, bevor sie dich betäuben!`, 6);
  else if (jagd.mensch) melden(`${wer(jagd.gegner)} spielt ${tier.o.wen}. Passt auf, er denkt mit!`, 5);
  else melden(`${welt.revier.name}: ${mit ? 'Findet' : 'Finde'} ${tier.o.wen}!`, 3.5);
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
/* Wer hat was geschafft? */
const teamTafel = () => `<ul class="lteam tafel">${(jagd.liste || []).map(([id, treffer, , geholfen]) => { const m = spielerVon(id); return m ? `<li><i style="background:${m.farbe}"></i><span><b>${esc(nameVon(m))}${id === mit.id ? ' (du)' : ''}</b>${treffer} Treffer${geholfen ? `, ${geholfen}× aufgeholfen` : ''}</span></li>` : ''; }).join('')}</ul>`;
function jagdEnde(grund) {
  if (zustand !== 'jagd') return; if (jagd.bestie) return bestieEnde(grund);
  const r = tier.o, nr = welt.nr, sieg = grund === 'sieg', q = S.reviere[r.id] ||= { fang: 0, stufe: 0, zeit: 0, sterne: 0, foto: '' }, zeilen = [], warFrei = frei(nr); let foto = '', sterne = 0, geld = 0;
  if (thermo) waermebild(false); if (zoom) zielen(false); loslassen(); $('#hud').classList.remove('pack'); flackerBis = dunkelBis = 0; welt.flacker = 1; angst = 0; Ton.angst(0); Ton.wetter(0, 0, false); welt.wetter('klar', 0); welt.blitz(0); $('#duester').style.opacity = 0.5; $('#hud').classList.remove('liegt', 'mit', 'schrank'); $('#zurufe').hidden = true; document.exitPointerLock?.();
  const plus = (t, n) => { if (n) { zeilen.push([t, (n < 0 ? '−' : '') + dollar(Math.abs(n))]); geld += n; } };
  if (sieg) {
    foto = schnappschuss(); const b = $('#blitz'); b.classList.add('an'); requestAnimationFrame(() => requestAnimationFrame(() => b.classList.remove('an'))); Ton.foto();
    /* War der Bigfoot ein Spieler, gibt es die halbe Prämie. Für die Akte und neue Reviere zählt nur der echte. */
    if (jagd.mensch) plus('Spieler-Bigfoot gefangen', Math.round(r.lohn * 0.5));
    const schnell = jagd.fangZeit < 480; if (!jagd.mensch) { sterne = 1 + !jagd.verletzt + schnell; plus(r.stufe > 1 ? `Prämie Stufe ${r.stufe}` : 'Prämie', r.lohn); if (!jagd.verletzt) plus('Kein Kratzer', r.lohn * 0.3); if (schnell) plus('Unter 8 Minuten', r.lohn * 0.3); }
    if (!jagd.mensch) { q.fang++; q.stufe = Math.max(q.stufe || 0, r.stufe); delete stufenWahl[nr]; q.zeit = q.zeit ? Math.min(q.zeit, jagd.fangZeit) : jagd.fangZeit; q.sterne = Math.max(q.sterne, sterne); q.foto = foto || q.foto; } S.tipps = 1;
  }
  plus(`Spuren (${jagd.gefunden})`, jagd.gefunden * 40); plus('Falsches Tier', -Math.min(jagd.strafe, geld + S.geld));
  /* Aufträge: was in dieser Jagd dazukam */
  const ich = mit && (jagd.liste || []).find(l => l[0] === mit.id), geschafft = auftraegeWerten({ sieg: sieg && !jagd.mensch, nr, verletzt: jagd.verletzt, zeit: jagd.fangZeit, schuesse: jagd.schuesse, funde: jagd.meineFunde, doppelt: jagd.doppelt, bretter: jagd.bretter, belagert: jagd.belagert, fotos: jagd.fotoTreffer, stufe: r.stufe, umstand: r.umstand, team: mit ? mit.spieler.size : 1, geholfen: ich ? ich[3] : 0 });
  for (const a of geschafft) plus(`Auftrag: ${a.text}`, a.lohn);
  S.geld = Math.max(0, S.geld + geld); sichern();
  zustand = 'ende'; $('#hud').hidden = true; if (sieg) Ton.sieg(); else Ton.verloren();
  const neuFrei = sieg && !jagd.mensch && q.fang === 1 && REVIERE[nr + 1], neueStufe = sieg && frei(nr) > warFrei ? frei(nr) : 0, titel = sieg ? `${r.wesen} hat jetzt einen Peilsender` : grund === 'zeit' ? 'Die Spur ist kalt' : mit ? 'Er hat euch alle erwischt' : 'Er hat dich erwischt';
  const text = sieg ? `Er schläft sich aus und darf weiterlaufen.${neuFrei ? ` Neues Revier offen: ${neuFrei.name}.` : ''}${neueStufe ? ` Beim nächsten Mal ist er gefährlicher: Stufe ${neueStufe} ist offen, mit mehr Prämie.` : ''}` : grund === 'zeit' ? 'Die Zeit ist um und er ist weg. Folge den Abdrücken und lausche auf sein Klopfen.' : mit ? 'Ihr wacht in der Hütte auf. Draußen kratzt etwas an der Tür. Bleibt zusammen und helft euch schnell auf.' : 'Du wachst in der Hütte auf. Draußen kratzt etwas an der Tür. ' + r.tipp;
  if (grund === 'ko') { $('#schwarz').classList.add('an'); Ton.atmen(0, 0.9); }
  setTimeout(() => {
    $('#schwarz').classList.remove('an'); if (zustand !== 'ende') return;
    blatt(titel, `${foto ? `<div class="schluss"><div class="foto"><span><img alt="Foto von ${r.wesen}" src="${foto}"></span><b>${r.wesen}</b>${r.name}, nach ${uhrzeit(jagd.fangZeit)}${sternReihe(sterne)}</div>` : '<div class="schluss" style="grid-template-columns:1fr">'}
      <dl>${zeilen.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}<dt class="summe">Verdient</dt><dd class="summe">${geld < 0 ? '−' : ''}${dollar(Math.abs(geld))}</dd></dl></div>
      ${mit ? teamTafel() : ''}<p style="margin-bottom:14px;color:var(--matt)">${text}</p><h3 class="akopf">Deine Aufträge</h3>${auftragListe()}${mit ? '<div class="knoepfe"><button class="haupt" data-tu="lobby">Zurück zur Lobby</button><button class="zweit" data-tu="laden">Ausrüstung kaufen</button></div>' : `<div class="knoepfe"><button class="haupt" data-tu="${neuFrei ? 'weiter' : 'nochmal'}">${neuFrei ? 'Weiter nach ' + neuFrei.name : frei(nr) > 1 ? `Stufe ${gewaehlt(nr)} jagen` : 'Nochmal jagen'}</button><button class="zweit" data-tu="laden">Ausrüstung kaufen</button><button class="zweit" data-tu="menu">Zum Lager</button></div>`}`, false);
  }, sieg ? 1500 : grund === 'ko' ? 2600 : 900);
}

/* ---------- Werkzeuge ---------- */
/* Dieselben Knöpfe tun beim Bigfoot etwas anderes: brüllen und wittern */
function zielKnopf() { if (jagd?.bestie) bestieTat(2); else zielen(); }
function schleichKnopf() { if (jagd?.bestie) bestieTat(3); else schleichen(); }
function schleichen(an = !sp.schleicht) { sp.schleicht = an; $('#schleich').classList.toggle('an', an); }
function zielen(an = !zoom) { zoom = an; $('#rohr').hidden = !an; $('#hud').classList.toggle('zoom', an); $('#kreuz').hidden = an; $('#ziel').classList.toggle('an', an); }
function waermebild(an = !thermo) { if (an && sp.akku < 0.08) { Ton.leer(); return; } thermo = an; hitze(an); $('#waerme').hidden = !an; $('#wWaerme').classList.toggle('an', an); Ton.piep(an); if (an && jagd.tipp === 3) jagd.tippFertig = true; }
const AUSLEGEN = {
  koeder: ['koederN', 'Kein Köder mehr übrig.', 'Fischkorb steht. Versteck dich und warte.'], netz: ['netzN', 'Keine Netzfalle mehr übrig.', 'Netz liegt. Lock ihn hierher.'],
  foto: ['fotoN', 'Keine Fotofalle mehr übrig.', 'Fotofalle steht. Sie meldet, wenn er vorbeikommt.'], fackel: ['fackelN', 'Keine Leuchtfackel mehr übrig.', 'Die Fackel brennt! Solange sie leuchtet, hält er Abstand.'],
};
function ausrollen(was) {
  if (sp.liegt || sp.versteck) return;
  const [n, leer, da] = AUSLEGEN[was]; if (jagd[n] <= 0) { Ton.leer(); melden(leer); return; }
  const x = sp.x - Math.sin(sp.blick) * 2.4, z = sp.z - Math.cos(sp.blick) * 2.4; if (welt.tief(x, z) > 0.05) { melden('Hier ist es zu nass.'); return; }
  jagd[n]--; regie[was](x, z); melden(da, was === 'fackel' ? 3.2 : 2.4); anzeigePfeile();
}
/* Leuchtfackeln brennen, sprühen Funken und werfen rotes Licht. Die nächste bekommt das echte Licht. */
function fackelSchritt(dt) {
  const j = jagd; let nah = null, nd = 1e9;
  for (const f of j.fackeln) {
    f.rest -= dt; const an = f.rest > 0, fl = 0.75 + Math.sin(zeit * 31 + f.id) * 0.13 + Math.sin(zeit * 17.3) * 0.12;
    f.schein.visible = an && !thermo; f.schein.scale.setScalar(3.4 * fl * glatt(0, 1.5, f.rest)); f.uhr -= dt;
    if (an && f.uhr < 0) { f.uhr = 0.42; v3.set(f.x, f.y + 0.2, f.z); funken(v3, Math.random() < 0.5 ? '#ffb070' : '#ff5a40', 2); ortTon('zischen', f.x, f.z, 0.8); }
    if (!an && f.m.parent) { welt.szene.remove(f.m, f.schein); f.schein.material.map.dispose(); f.schein.material.dispose(); f.m.geometry.dispose(); }
    const d = Math.hypot(f.x - sp.x, f.z - sp.z); if (an && d < nd) { nd = d; nah = f; f.fl = fl; }
  }
  j.fackeln = j.fackeln.filter(f => f.rest > 0);
  const l = welt.fackelLicht; if (nah && !thermo) { l.position.set(nah.x, nah.y + 0.6, nah.z); l.intensity = 2.6 * nah.fl * glatt(0, 1.5, nah.rest); } else l.intensity = 0;
}
function rufen() { if (sp.ruf < 1 || sp.liegt) return; sp.ruf = 0; Ton.ruf(); regie.rufen(); }
/* An einer Haustür: schließen, öffnen, verrammeln oder flicken */
/* Im Haus: Fenster vernageln, im Schrank verstecken, Licht löschen. Es gilt, was am nächsten ist. Gibt wie tuerAktion zwei Knöpfe zurück. */
function hausAktion() {
  if (sp.versteck) return [['Aus dem Schrank steigen', () => regie.haus(sp.versteck.id, 4)], null];
  const tr = tuerAktion(); if (tr) return tr; const h = welt.imHaus(sp.x, sp.z); if (!h) return null;
  const weit = (x, z) => Math.hypot(x - sp.x, z - sp.z), s = h.schrank, c = Math.cos(h.w), si = Math.sin(h.w), tx = -h.hx + 0.8, tz = -h.hz + 0.65, wahl = [];
  h.fenster.forEach((f, i) => { const d = weit(f.ix, f.iz); if (d < 1.45 && (f.zu || h.bretter > 0)) wahl.push([d, f.zu ? ['Bretter abnehmen', () => regie.haus(h.id, 2, i)] : [`Fenster vernageln (noch ${h.bretter}×)`, () => regie.haus(h.id, 1, i)]]); });
  if (s.wer < 0) { const d = weit(s.vor[0], s.vor[1]); if (d < 1.2) wahl.push([d * 0.8, ['Im Schrank verstecken', () => regie.haus(h.id, 3)]]); }
  { const d = weit(h.x + tx * c + tz * si, h.z - tx * si + tz * c); if (d < 1.5) wahl.push([d * 0.9, [h.licht ? 'Licht ausmachen' : 'Licht anmachen', () => regie.haus(h.id, 0)]]); }
  return wahl.length ? [wahl.sort((a, b) => a[0] - b[0])[0][1], null] : null;
}
/* In den Schrank und wieder heraus: Man bleibt stehen, schaut durch die Schlitze und ist still */
function schrankSetzen(h) {
  if (sp.versteck === h) return; sp.versteck = h; $('#hud').classList.toggle('schrank', !!h); if (!h) return;
  if (zoom) zielen(false); if (thermo) waermebild(false); schleichen(false); loslassen(); const s = h.schrank; sp.x = s.vor[0]; sp.z = s.vor[1]; sp.vx = sp.vz = 0; sp.blick = sp.mitte = Math.atan2(-(s.vor[0] - s.x), -(s.vor[1] - s.z)); sp.nick = 0;
  melden('Pssst! Durch die Schlitze siehst du hinaus. Rühr dich nicht.', 3.2);
}
function tuerAktion() {
  const h = welt.haeuser.find(q => Math.hypot(q.tuer.x - sp.x, q.tuer.z - sp.z) < 2.3); if (!h) return null; const tr = h.tuer, drin = h.innen(sp.x, sp.z), noch = ` (noch ${h.bretter}×)`;
  /* Der zweite Knopf ist für die Bretter: verrammeln geht nur von drinnen, solange noch ein Stapel da ist */
  const bretter = drin && h.bretter > 0 && (tr.kaputt || tr.hp < 5) ? [(tr.kaputt ? 'Tür flicken' : 'Tür verrammeln') + noch, () => { jagd.brettZeit = jagd.dauer; regie.tuer(h.id, 1); }] : null;
  return [tr.kaputt ? null : tr.zu ? [tr.hp > 2 ? 'Tür öffnen (Bretter weg)' : 'Tür öffnen', () => regie.tuer(h.id, 0)] : ['Tür schließen', () => regie.tuer(h.id, 0)], bretter];
}
function aktionSuchen() {
  aktion = aktion2 = null; const nah = (x, z, r) => Math.hypot(x - sp.x, z - sp.z) < r;
  const hilfe = !sp.liegt && mit && hilfeSuchen();
  if (sp.liegt) aktion = null; else if (hilfe) aktion = hilfe;
  else if (tier.zustand === 'betaeubt' && !tier.ufer && nah(tier.x, tier.z, 3.1 * tier.o.groesse)) aktion = ['Peilsender anlegen', () => regie.anlegen()];
  else { const f = jagd.funde.find(q => q.da && nah(q.x, q.z, 2.4)), tr = hausAktion();
    if (tr) [aktion, aktion2] = tr; else if (f) aktion = ['Spur untersuchen', () => regie.finden(f.id)];
    else if (nah(...naechsteKiste(), 3) && jagd.pfeile < (tier.o.pfeile || PFEILE)) aktion = ['Pfeile auffüllen', () => { jagd.pfeile = tier.o.pfeile || PFEILE; regie.auffuellen(); Ton.laden(); anzeigePfeile(); melden('Der Köcher ist wieder voll.'); }]; }
  for (const [b, a] of [[$('#aktion'), aktion], [$('#aktion2'), aktion2]]) { const t = a ? a[0] : ''; if (b.dataset.t !== t) { b.dataset.t = t; b.textContent = t; } b.hidden = !a; }
}

/* ---------- Anzeige ---------- */
let meldeUhr = 0;
/* Meldung und Ortsname stehen an derselben Stelle: Die Meldung geht vor, der Ortsname wartet */
function melden(t, s = 2.4) { const m = $('#meldung'); m.textContent = t; m.classList.add('an'); $('#ort').classList.remove('an'); clearTimeout(meldeUhr); meldeUhr = setTimeout(() => m.classList.remove('an'), s * 1000); }
function herzen() { $('#herzen').innerHTML = Array.from({ length: wert('weste') }, (_, i) => `<svg class="${i < sp.herzen ? '' : 'leer'}"><use href="#i-herz"/></svg>`).join(''); }
function anzeigePfeile() { $('#pfeile').textContent = jagd.pfeile; $('#schuss').classList.toggle('leer', !jagd.pfeile); for (const [id, n] of [['#wKoeder', jagd.koederN], ['#wNetz', jagd.netzN], ['#wFoto', jagd.fotoN], ['#wFackel', jagd.fackelN]]) { $(id + ' .zahl').textContent = n; $(id).style.opacity = n ? 1 : 0.45; } }
$('#laerm').insertAdjacentHTML('beforeend', [6, 9, 12, 15, 18].map((h, i) => `<i style="height:${h}px" class="${i > 2 ? 'viel' : ''}"></i>`).join(''));
const laermBalken = [...document.querySelectorAll('#laerm i')], RICHTUNG = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'];
const peilung = (x, z) => Math.atan2(x - sp.x, -(z - sp.z));
const TIPPS = [
  [grob ? 'Zieh mit dem linken Daumen, um zu laufen. Ganz nach außen: rennen.' : 'Lauf mit W A S D. Umschalttaste: rennen.', () => sp.gesamt > 5],
  [grob ? 'Wisch rechts über das Bild, um dich umzuschauen.' : 'Klick ins Bild und schau dich mit der Maus um.', () => jagd.geschaut > 1.2],
  ['Siehst du die großen Fußabdrücke? Die Zehen zeigen, wohin er lief. Folge ihnen!', () => zumSpieler() < 44 || jagd.dauer > 40],
  ['Tipp oben auf den Kompass. Dann siehst du die Karte mit allen Orten und Pfeilkisten.', () => false],
  ['Schalte die Wärmebildkamera ein. Alles Lebendige leuchtet orange.', () => false],
  ['Schleichen macht dich leise. Merkt er nichts, zählt dein erster Treffer doppelt.', () => sp.schleicht && jagd.tippUhr > 5],
];
let lageUhr = 0;
function anzeigen(dt) {
  $('#schuss').style.setProperty('--lad', sp.lade.toFixed(3)); $('#puste b').style.width = sp.puste * 100 + '%'; $('#puste').style.opacity = sp.puste < 0.99 ? 1 : 0; $('#wWaerme b').style.width = sp.akku * 100 + '%'; $('#wRuf b').style.width = sp.ruf * 100 + '%';
  $('#uhr').textContent = uhrzeit(jagd.zeit); const l = sp.laerm / 6.2; laermBalken.forEach((b, i) => b.classList.toggle('an', l > i + 0.25));
  const a = aufZiel(), drauf = !!a && (zoom || a.d < 60); $('#kreuz').classList.toggle('drauf', drauf); $('#rohr').classList.toggle('drauf', drauf); sp.drauf = drauf;
  if (zoom) $('#weite').textContent = a ? Math.round(a.d) + ' m' : '';
  kompassMalen(); lageUhr -= dt; if (lageUhr < 0) { lageUhr = 0.25; lagebericht(); aktionSuchen(); if (mit) teamZeigen(); }
  if (jagd.tipp < TIPPS.length && fahrt <= 0 && !sp.liegt) { const h = $('#hilfe'); jagd.tippUhr += dt; if (h.hidden) { h.textContent = TIPPS[jagd.tipp][0]; h.hidden = false; } if (jagd.tippFertig || TIPPS[jagd.tipp][1]() || jagd.tippUhr > 16) { jagd.tippFertig = false; jagd.tipp++; jagd.tippUhr = 0; h.hidden = true; if (jagd.tipp >= TIPPS.length) { S.tipps = 1; sichern(); } } }
}
function lagebericht() {
  const e = $('#lage'), d = zumSpieler(), z = tier.zustand; let t, alarm = false;
  /* Hat er es auf jemand anderen abgesehen, steht dort der Name */
  const er = mit && tier.opfer && tier.opfer !== sp && z !== 'wandern' ? tier.opfer.id : null;
  if (sp.liegt) { t = liegeText(); alarm = true; }
  else if (z === 'betaeubt') t = `Peilsender anlegen, noch ${Math.round(d)}\u00a0m`;
  else if (er !== null && z === 'packen') { t = `Er hat ${wen(er)}! Schieß!`; alarm = true; }
  else if (z === 'verfehlt') { t = 'Er ist ins Leere gerannt. Schieß!'; alarm = true; }
  else if (z === 'suchen') { t = sp.versteck ? 'Er sucht dich. Keinen Mucks!' : 'Er durchsucht das Haus!'; alarm = true; }
  else if (z === 'belagern') { t = tier.opfer === sp || !er ? 'Er will ins Haus!' : 'Er belagert das Haus!'; alarm = true; }
  else if (er !== null && (z === 'drohen' || z === 'angriff' || z === 'sprung')) { t = `Er greift ${wen(er)} an!`; alarm = d < 60; }
  else if (er !== null && z === 'kreisen') { t = `Er umkreist ${wen(er)}!`; alarm = d < 60; }
  else if (er !== null && z === 'pirschen' && !(tier.starr > 0)) t = `Er schleicht ${dem(er)} nach …`;
  else if (er !== null && z === 'jagen') t = `Er hat es auf ${wen(er)} abgesehen.`;
  else if (z === 'sprung') { t = 'Renn zur Seite!'; alarm = true; }
  else if (z === 'drohen' || z === 'angriff') { t = tier.o.schlau >= 4 ? 'Er greift an! Weich ihm aus!' : 'Er greift an! Triff ihn!'; alarm = true; }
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
  jagd.marken = jagd.marken.filter(m => m.bis > zeit); for (const m of jagd.marken) if (m.art === 'kiste') { const q = klem(peilung(m.x, m.z)); komp.globalAlpha = 1; komp.fillStyle = '#ff6a1f'; komp.fillRect(q - 5, 33, 10, 9); komp.fillStyle = '#2a1206'; komp.fillRect(q - 5, 36, 10, 1.6); } else { const q = klem(peilung(m.x, m.z)), p = m.bis > 1e8 ? 1 : klemm((m.bis - zeit) / 2, 0, 1); komp.globalAlpha = p; komp.fillStyle = '#ff6a1f'; const g = 7 + Math.sin(zeit * 7) * 1.3; komp.beginPath(); komp.moveTo(q, 44); komp.lineTo(q - g, 32); komp.lineTo(q + g, 32); komp.fill(); }
  for (const k of [...jagd.koeder.filter(q => q.rest > 0), ...jagd.fallen.filter(q => q.offen), ...jagd.fotos]) { const q = klem(peilung(k.x, k.z)); komp.globalAlpha = 0.9; komp.fillStyle = '#f8e8bd'; komp.beginPath(); komp.arc(q, 38, 3.5, 0, TAU); komp.fill(); }
  for (const m of kameraden()) { const q = klem(peilung(m.x, m.z)); komp.globalAlpha = m.weg ? 0.35 : 1; komp.fillStyle = m.farbe; komp.beginPath(); komp.arc(q, 37, m.liegt ? 5 + Math.sin(zeit * 8) * 1.5 : 4.5, 0, TAU); komp.fill(); }
  komp.globalAlpha = 1; komp.fillStyle = '#ff6a1f'; komp.fillRect(w / 2 - 1.5, 0, 3, 7);
}

/* ---------- Karte: gezeichnet wie von Hand, mit Wegen, Orten und dir ---------- */
function karteMalen(cv, breit, namen = true) {
  const d = Math.min(devicePixelRatio || 1, 2), rand = 9, m = (breit - rand * 2) / welt.breite, hoch = Math.round(welt.tiefe * m + rand * 2), x = cv.getContext('2d'), X = v => rand + (v - welt.x0) * m, Z = v => rand + (v - welt.z0) * m;
  cv.width = breit * d; cv.height = hoch * d; cv.style.aspectRatio = `${breit}/${hoch}`; x.setTransform(d, 0, 0, d, 0, 0); x.lineCap = x.lineJoin = 'round'; const r = wuerfel(5);
  x.fillStyle = '#e6d2a0'; x.fillRect(0, 0, breit, hoch); for (let i = 0; i < 240; i++) { x.fillStyle = `rgba(122,84,40,${r() * 0.07})`; x.beginPath(); x.arc(r() * breit, r() * hoch, 2 + r() * 14, 0, TAU); x.fill(); }
  /* Das Gebiet, dahinter die Berge */
  const form = mehr => { x.beginPath(); for (const [ax, az, bx, bz, R] of welt.karte.gebiet) { const w = Math.atan2(bz - az, bx - ax), q = (R + mehr) * m; x.moveTo(X(ax) + Math.cos(w + Math.PI / 2) * q, Z(az) + Math.sin(w + Math.PI / 2) * q); x.arc(X(ax), Z(az), q, w + Math.PI / 2, w + Math.PI * 1.5); x.arc(X(bx), Z(bz), q, w - Math.PI / 2, w + Math.PI / 2); x.closePath(); } };
  for (let i = 0; i < 200; i++) { const px = welt.x0 + r() * welt.breite, pz = welt.z0 + r() * welt.tiefe, a = welt.aussen(px, pz); if (a < 5) continue; const g = 3 + r() * 5; x.strokeStyle = 'rgba(94,62,30,.38)'; x.lineWidth = 1; x.beginPath(); x.moveTo(X(px) - g, Z(pz) + g * 0.7); x.lineTo(X(px), Z(pz) - g * 0.7); x.lineTo(X(px) + g, Z(pz) + g * 0.7); x.stroke(); }
  x.fillStyle = 'rgba(94,62,30,.55)'; form(4); x.fill(); x.save(); form(0); x.clip(); x.fillStyle = '#efdfb4'; x.fillRect(0, 0, breit, hoch); x.globalAlpha = 0.42; x.drawImage(welt.klein, X(welt.x0), Z(welt.z0), welt.breite * m, welt.tiefe * m); x.globalAlpha = 1;
  /* Wasser und Eis */
  const kreis_ = (a, f) => { x.fillStyle = f; for (const [cx, cz, R] of a) { x.beginPath(); x.arc(X(cx), Z(cz), R * m, 0, TAU); x.fill(); } }; if (welt.karte.bach) { x.strokeStyle = '#5d8fa0'; x.lineWidth = Math.max(2.4, welt.karte.bach.breite * 2 * m); x.beginPath(); welt.karte.bach.punkte.forEach(([a, b], i) => (i ? x.lineTo(X(a), Z(b)) : x.moveTo(X(a), Z(b)))); x.stroke(); }
  kreis_(welt.karte.flach || [], '#88aeb0'); kreis_(welt.wasser, '#5d8fa0'); kreis_(welt.karte.inseln || [], '#e2d09c'); kreis_(welt.eis, '#b9d8ea');
  for (const [a, b, c, e] of welt.stege.map(s => [s.ax, s.az, s.bx, s.bz])) { x.strokeStyle = '#5a3b20'; x.lineWidth = Math.max(2.2, 2.4 * m); x.beginPath(); x.moveTo(X(a), Z(b)); x.lineTo(X(c), Z(e)); x.stroke(); }
  for (const p of welt.karte.glut || []) { x.strokeStyle = '#d8491c'; x.lineWidth = 1.6; x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(X(a), Z(b)) : x.moveTo(X(a), Z(b)))); x.stroke(); }
  /* Bäume und Wege */
  const g = Math.max(1.5, 1.9 * m * 1.4); x.fillStyle = 'rgba(38,66,44,.6)'; if (namen) for (let i = 0; i < welt.tannen.length; i += 2) { const b = welt.tannen[i]; x.beginPath(); x.moveTo(X(b.x), Z(b.z) - g * 1.7); x.lineTo(X(b.x) + g, Z(b.z) + g * 0.6); x.lineTo(X(b.x) - g, Z(b.z) + g * 0.6); x.fill(); }
  x.setLineDash([4, 4]); x.strokeStyle = '#7a4a22'; x.lineWidth = 1.9; for (const p of welt.wege) { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(X(a), Z(b)) : x.moveTo(X(a), Z(b)))); x.stroke(); } x.setLineDash([]); x.restore();
  /* Orte, Kisten und das Lager */
  const schrift = (t, px, pz, gr = 12) => { x.font = `800 ${gr}px "National Park",sans-serif`; const l = x.measureText(t).width, links = px + l / 2 > breit - 5 ? breit - 5 - l : px - l / 2 < 5 ? 5 : px - l / 2; x.textAlign = 'left'; x.textBaseline = 'middle'; x.lineWidth = 3.5; x.strokeStyle = 'rgba(243,228,187,.92)'; x.strokeText(t, links, pz); x.fillStyle = '#3a2210'; x.fillText(t, links, pz); };
  if (namen) for (const [a, b] of welt.kisten) { x.fillStyle = '#ff6a1f'; x.strokeStyle = '#3a2210'; x.lineWidth = 1.3; x.fillRect(X(a) - 3, Z(b) - 3, 6, 6); x.strokeRect(X(a) - 3, Z(b) - 3, 6, 6); }
  for (const h of welt.haeuser.slice(1)) { const hx = X(h.x), hz = Z(h.z), g = namen ? 1 : 0.6; x.fillStyle = '#8c3b2c'; x.strokeStyle = '#3a2210'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(hx, hz - 8 * g); x.lineTo(hx + 7 * g, hz - 2 * g); x.lineTo(hx + 5 * g, hz - 2 * g); x.lineTo(hx + 5 * g, hz + 4 * g); x.lineTo(hx - 5 * g, hz + 4 * g); x.lineTo(hx - 5 * g, hz - 2 * g); x.lineTo(hx - 7 * g, hz - 2 * g); x.closePath(); x.fill(); x.stroke(); }
  for (const o of welt.orte) if (o.name) { x.fillStyle = '#3a2210'; x.beginPath(); x.arc(X(o.x), Z(o.z), namen ? 3.2 : 1.6, 0, TAU); x.fill(); if (namen) schrift(o.kurz, X(o.x), Z(o.z) + (o.z > 60 ? 12 : -12)); }
  { const hx = X(84), hz = Z(-3); if (!namen) { x.translate(hx * 0.45, hz * 0.45); x.scale(0.55, 0.55); } x.fillStyle = '#8c3b2c'; x.strokeStyle = '#3a2210'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(hx, hz - 9); x.lineTo(hx + 8, hz - 2); x.lineTo(hx + 6, hz - 2); x.lineTo(hx + 6, hz + 5); x.lineTo(hx - 6, hz + 5); x.lineTo(hx - 6, hz - 2); x.lineTo(hx - 8, hz - 2); x.closePath(); x.fill(); x.stroke(); if (namen) schrift('Lager', hx, hz + 14); }
  if (jagd && zustand !== 'menu') {
    const punkt = (a, b, f, blick) => { const q = X(a), s = Z(b); x.save(); x.translate(q, s); x.rotate(-blick); x.fillStyle = f; x.strokeStyle = '#fff8e2'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -11); x.lineTo(7, 7); x.lineTo(0, 3.5); x.lineTo(-7, 7); x.closePath(); x.fill(); x.stroke(); x.restore(); };
    for (const f of [...jagd.fallen.filter(q => q.offen), ...jagd.koeder.filter(q => q.rest > 0), ...jagd.fotos]) { x.fillStyle = '#fff8e2'; x.strokeStyle = '#3a2210'; x.lineWidth = 1.5; x.beginPath(); x.arc(X(f.x), Z(f.z), 3.4, 0, TAU); x.fill(); x.stroke(); }
    /* Wo die Fotofalle ihn zuletzt erwischt hat */
    const si = jagd.sichtung; if (si && jagd.dauer - si.zeit < 120) { x.strokeStyle = '#d2351f'; x.lineWidth = 2.5; x.beginPath(); x.arc(X(si.x), Z(si.z), 8, 0, TAU); x.stroke(); x.beginPath(); x.arc(X(si.x), Z(si.z), 2.5, 0, TAU); x.fillStyle = '#d2351f'; x.fill(); if (namen) schrift(`vor ${Math.round(jagd.dauer - si.zeit)} s`, X(si.x), Z(si.z) - 14); }
    for (const k of kameraden()) punkt(k.x, k.z, k.farbe, k.blick); punkt(sp.x, sp.z, '#d3341f', sp.blick);
  }
  x.setTransform(d, 0, 0, d, 0, 0); x.strokeStyle = '#7a4a22'; x.lineWidth = 2; x.strokeRect(3, 3, breit - 6, hoch - 6);
}
/* Kleines Vorschaubild im Hauptmenü, nur für Reviere, die schon offen sind */
function karteKnopf() { const an = menuBild === 'revier' && offen(wahl); $('#bKarte').hidden = !an; if (an && welt?.revier === REVIERE[wahl]) karteMalen($('#karteKlein'), 82, false); }
const karteFeld = '<canvas id="karteGross" class="karte" role="img" aria-label="Karte des Reviers mit Wegen, Orten, Häusern und Pfeilkisten"></canvas><p class="legende"><i style="background:#ff6a1f"></i>Pfeile<i style="background:#8c3b2c;margin-left:12px"></i>Haus zum Verschanzen<i class="weg"></i>Weg</p>';
function karteFuellen() { const c = $('#karteGross'); if (c) document.fonts.ready.then(() => c.isConnected && karteMalen(c, Math.min(620, c.parentElement.clientWidth - 2 * parseFloat(getComputedStyle(c.parentElement).paddingLeft || 0)))); }
function karteZeigen() { blatt(welt.revier.name, `${karteFeld}<p style="color:var(--matt)">${KARTENTEXT[welt.revier.id]}</p>`); karteFuellen(); }

/* Die Datenschutzseite liegt als eigene Datei neben dem Spiel. Hier wird ihr Text ins Blatt geholt. */
async function datenschutzZeigen() {
  let text = '<p>Die Datenschutzerklärung steht unter <b>bigfoot.r2games.tech/datenschutz.html</b>.</p>';
  try { const m = /<main>([\s\S]*)<\/main>/.exec(await (await fetch('datenschutz.html')).text()); if (m) text = m[1].replace(/<h1>[\s\S]*?<\/h1>/, '').replace(/<h2>/g, '<h3 style="margin:20px 0 6px;font-size:19px">').replace(/<\/h2>/g, '</h3>').replace(/<p( class="klein")?>/g, '<p style="margin-bottom:10px">').replace(/<ul>/g, '<ul style="padding-left:22px;margin-bottom:10px">').replace(/<a [^>]*>([^<]*)<\/a>/g, '$1'); } catch { /* ohne Netz bleibt der Hinweis */ }
  blatt('Datenschutz', text);
}

/* ---------- Steuerung ---------- */
const stick = { id: null, x: 0, y: 0, rennt: false }, blicke = new Map();
function stickRuhe() { const b = 88 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 0); stick.x = 92; stick.y = H - b; const e = $('#stick'); e.style.left = stick.x + 'px'; e.style.top = stick.y + 'px'; e.style.opacity = grob ? 0.55 : 0; e.firstElementChild.style.transform = ''; }
function loslassen() { stick.id = null; stick.rennt = false; eingabe.x = eingabe.y = 0; eingabe.tasten = {}; blicke.clear(); stickRuhe(); }
function drehen(dx, dy) {
  if (fahrt > 0.3 || inKlauen() || menuAuf()) return; let k = 0.0046 * S.set.empf * (zoom ? 0.26 : 1); if (sp.drauf && S.set.hilfe) k *= 0.6;
  sp.blick -= dx * k; sp.nick = klemm(sp.nick - dy * k * 0.9, -1.3, 1.3); jagd.geschaut = (jagd.geschaut || 0) + Math.abs(dx * k);
}
leinwand.addEventListener('pointerdown', e => {
  Ton.start(); if (zustand === 'menu') { menuBruell(); return; } if (zustand !== 'jagd') return; e.preventDefault();
  if (e.pointerType === 'mouse') { if (document.pointerLockElement === leinwand) { if (e.button === 2) zielKnopf(); else schiessen(); return; } try { leinwand.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dann eben ziehen */ } blicke.set(e.pointerId, [e.clientX, e.clientY]); return; }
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
function zurufeZeigen() { if (mit) $('#zurufe').hidden = !$('#zurufe').hidden; }
const taste = (id, f, ziehen) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); if (zustand !== 'jagd') return; Ton.start(); if (ziehen) blicke.set(e.pointerId, [e.clientX, e.clientY]); if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); f(); }); b.addEventListener('click', e => { if (e.detail === 0 && zustand === 'jagd') f(); }); };
taste('#schuss', schiessen, true); taste('#ziel', () => { zielKnopf(); Ton.klick(); }); taste('#schleich', () => { schleichKnopf(); Ton.klick(); }); taste('#wWaerme', () => waermebild()); taste('#wRuf', rufen); taste('#wKoeder', () => ausrollen('koeder')); taste('#wNetz', () => ausrollen('netz')); taste('#wFoto', () => ausrollen('foto')); taste('#wFackel', () => ausrollen('fackel')); taste('#wZuruf', zurufeZeigen); taste('#aktion', () => aktion?.[1]()); taste('#aktion2', () => aktion2?.[1]()); taste('#pause', () => pausieren());
addEventListener('keydown', e => {
  const k = e.key.toLowerCase(); if (e.target.matches?.('input,textarea')) return; if (zustand === 'jagd' && !menuAuf()) {
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault(); eingabe.tasten[k] = true; if (e.repeat) return;
    if (jagd.bestie && !' qcpm'.includes(k) && k !== 'escape') return;
    ({ ' ': schiessen, q: zielKnopf, c: schleichKnopf, 1: waermebild, 2: rufen, 3: () => ausrollen('koeder'), 4: () => ausrollen('netz'), 5: zurufeZeigen, 6: () => ausrollen('foto'), 7: () => ausrollen('fackel'), e: () => aktion?.[1](), f: () => aktion2?.[1](), escape: pausieren, p: pausieren, m: pausieren })[k]?.();
  } else if (k === 'escape' && !$('#blatt').hidden && $('#blatt [data-tu=zu]')) $('#blatt [data-tu=zu]').click(); else if (zustand === 'menu' && $('#blatt').hidden && (k === 'arrowleft' || k === 'arrowright')) blaettern(k === 'arrowleft' ? -1 : 1);
  else if (k === 'enter' && zustand === 'menu' && menuBild === 'revier' && $('#blatt').hidden && !e.target.closest?.('button')) $('#los').click();
});
addEventListener('keyup', e => { delete eingabe.tasten[e.key.toLowerCase()]; });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && zustand === 'jagd') pausieren(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (zustand === 'jagd') pausieren(); Ton.pause(true); } else { Ton.pause(false); if (mit && funk.ws?.readyState !== 1) { funk.versuche = 0; clearTimeout(funk.uhr); verbinden('wieder', mit.code, mit.marke); } } });

/* ---------- Menü ---------- */
const stufenReihe = (n, von) => Array.from({ length: von }, (_, i) => `<i class="${i < n ? 'an' : ''}"></i>`).join('');
const sternReihe = n => `<div class="sterne" role="img" aria-label="${n} von 3 Sternen">${[1, 2, 3].map(i => `<svg class="${i <= n ? 'an' : ''}"><use href="#i-stern"/></svg>`).join('')}</div>`;
function menuFuellen() {
  $('#bFigurName').textContent = FIGUREN[S.figur].name;   const r = REVIERE[wahl], auf = offen(wahl); $('#geld').textContent = dollar(S.geld); $('#rName').textContent = r.name; $('#rZeit').textContent = `${r.zeit}, ${auf ? r.wesen : 'noch gesperrt'}`;
  $('#rText').textContent = auf ? r.text : `Von hier ist noch niemand zurückgekommen. Fang zuerst ${REVIERE[wahl - 1].wen} (${REVIERE[wahl - 1].name}).`;
  const st = gewaehlt(wahl), o = jagdWesen(r, st), hoch = frei(wahl); $('#rLeben').innerHTML = stufenReihe(Math.min(5, wahl + 1 + Math.floor(st / 3)), 5); $('#rMut').innerHTML = stufenReihe(Math.min(5, Math.round(o.mut * 6)), 5); $('#rLohn').textContent = dollar(o.lohn);
  $('#rGefahr').hidden = !auf || hoch < 2; $('#stZahl').textContent = st; $('#stVon').textContent = ` von ${hoch}`; $('#stMinus').disabled = st <= 1; $('#stPlus').disabled = st >= hoch;
  $('#zurueck').disabled = wahl === 0; $('#vor').disabled = wahl === REVIERE.length - 1; const l = $('#los'); l.disabled = !auf; l.textContent = auf ? (gefangen(wahl) ? `Stufe ${st} jagen` : 'Jagd starten') : 'Gesperrt';
}
let blendUhr = 0;
function blenden(f, text = '') { $('#ladetext').textContent = text; $('#blende').classList.remove('weg'); clearTimeout(blendUhr); blendUhr = setTimeout(() => { f(); requestAnimationFrame(() => requestAnimationFrame(() => $('#blende').classList.add('weg'))); }, 460); }
function blaettern(d) { if (menuBild === 'figur') return figurBlaettern(d); if (menuBild !== 'revier') return; const n = klemm(wahl + d, 0, REVIERE.length - 1); if (n === wahl) return; wahl = n; Ton.klick(); menuFuellen(); $('#bKarte').hidden = true; blenden(() => { weltLaden(wahl); karteKnopf(); menuKamera(0); versatz(); }, REVIERE[wahl].name); }
function insMenu(i = wahl) { wahl = i; blenden(() => { jagd = null; zustand = 'menu'; $('#hud').hidden = true; $('#blatt').hidden = true; $('#menu').hidden = false; weltLaden(wahl); menuFuellen(); bildWechseln('revier'); }, REVIERE[i].name); }
function menuBruell() { if (menuBild !== 'revier') { for (const f of lagerListe) f.wink = Math.max(f.wink, menuBild === 'figur' && f !== lagerListe[figurWahl] ? 0 : 1.6); return; } if (tier.bruellt > zeit || !offen(wahl)) return; tier.bruellt = zeit + 1.2; Ton.bruellen(0, 0.7, tiefe()); ruettel = 0.4; }
/* Schrittbewegung der Beine, passend zum Tempo */
const phaseWeiter = dt => { tier.phase += (tier.v * dt * Math.PI) / (misch(0.95, 1.9, glatt(3, 7, tier.v)) * tier.o.groesse); };
function menuKamera(dt) {
  if (menuBild !== 'revier') { welt.dunkelheit(0.7); lampeRegeln(); lagerKamera(dt); return; }
  /* Das Wesen dreht seine Runde auf der Lichtung und bleibt ab und zu stehen */
  const q = zeit % 17, geht = tier.bruellt > zeit ? 0 : q < 12 ? 1.35 : 0; tier.v = misch(tier.v, geht, klemm(dt * 3, 0, 1)); tier.runde = (tier.runde ?? 0.25) + (tier.v * dt) / 2.7;
  tier.x = 64.6 + Math.sin(tier.runde) * 1.9; tier.z = Math.cos(tier.runde) * 3.2; const soll = geht || dt === 0 ? Math.atan2(Math.cos(tier.runde) * 1.9, -Math.sin(tier.runde) * 3.2) : Math.atan2(kamera.position.x - tier.x, kamera.position.z - tier.z);
  welt.dunkelheit(0.7); lampeRegeln(); if (Math.random() < dt * 0.07) flackerBis = zeit + 0.7;
  tier.w += klemm(winkelDiff(soll, tier.w), -dt * 1.8 - (dt ? 0 : 9), dt * 1.8 + (dt ? 0 : 9)); tier.aufmerk = geht ? (q > 8 ? 1 : 0) : 1; phaseWeiter(dt);
  const h = welt.hoehe(64.6, 0), g = tier.o.groesse, weit = (W < H ? 9.6 : 8) * (0.45 + 0.55 * g); ruettel = Math.max(0, ruettel - dt); const r = ruhig ? 0 : ruettel ** 2 * 0.05;
  kamera.position.set(64.6 + weit, h + 1.15 + Math.sin(zeit * 0.4) * 0.05, 1.3 + Math.sin(zeit * 0.13) * 0.5); auge.copy(kamera.position); tier.sz = misch(tier.sz ?? tier.z, tier.z, klemm(dt * 2, 0, 1));
  kamera.lookAt(tier.x * 0.5 + 32.3, h + (W < H ? 1.52 : 1.3) * g, tier.sz * (W < H ? 0.96 : 0.7)); kamera.rotation.z += (Math.random() - 0.5) * r; if (Math.abs(kamera.fov - 50) > 0.01) { kamera.fov = 50; kamera.updateProjectionMatrix(); }
}

/* ---------- Blätter ---------- */
function blatt(titel, inhalt, zu = true, geld = false) {
  const d = $('#blatt>div'); d.innerHTML = `<header><h2>${titel}</h2>${geld ? `<div class="geld">${dollar(S.geld)}</div>` : ''}${zu ? `<button data-tu="zu" aria-label="Schließen">${ikone('zu')}</button>` : ''}</header>${inhalt}`; const neuAuf = $('#blatt').hidden; $('#blatt').hidden = false; if (neuAuf) d.scrollTop = 0;
}
function ladenZeigen() {
  blatt('Ausrüstung', AUSRUESTUNG.map(a => { const s = stufe(a.id), p = a.preis[s]; return `<div class="ding">${ikone(a.bild)}<div><h3>${a.name}</h3><p>${a.text}</p></div><div class="stufen" role="img" aria-label="Stufe ${s} von ${a.preis.length}">${stufenReihe(s, a.preis.length)}</div><button data-kauf="${a.id}" ${p === undefined || p > S.geld ? 'disabled' : ''}>${p === undefined ? 'Voll' : dollar(p)}</button></div>`; }).join(''), true, true);
}
function aktenZeigen() {
  const g = rang(); blatt('Aufträge', `<p class="rang">Dein Rang: <b>${g.name}</b>${g.dann ? `<span>Noch ${g.dann[0] - g.p} ${g.dann[0] - g.p === 1 ? 'Punkt' : 'Punkte'} bis ${g.dann[1]}</span>` : ''}</p>${auftragListe()}<p class="tasten" style="margin:10px 0 18px">Punkte gibt es für jede neue Gefahrenstufe und für erledigte Aufträge.</p><h3 class="akopf">Akten</h3><div class="akten">${REVIERE.map((r, i) => { const q = S.reviere[r.id], f = q?.fang; return `<div class="foto"><span>${f && q.foto ? `<img alt="Foto von ${r.wesen}" src="${q.foto}">` : '<svg><use href="#i-fuss"/></svg>'}</span><b>${f || offen(i) ? r.wesen : 'Unbekannt'}</b>${f ? `${r.art}, ${f}× gefangen<br>${(q.stufe || 1) > 1 ? `Höchste Stufe ${q.stufe}<br>` : ''}Bestzeit ${uhrzeit(q.zeit)}` : `${r.name}<br>Noch nicht gefangen`}${sternReihe(q?.sterne || 0)}</div>`; }).join('')}</div><p class="tasten" style="margin-top:14px">Sterne gibt es fürs Fangen, für keinen Kratzer und für unter 8 Minuten.</p>`);
}
const regler = (id, t, a, b, s, v) => `<label class="reihe" for="${id}">${t}<input type="range" id="${id}" min="${a}" max="${b}" step="${s}" value="${v}"></label>`;
const schalter = (id, t, v) => `<div class="reihe"><span id="${id}L">${t}</span><button class="schalter" id="${id}" role="switch" aria-checked="${v}" aria-labelledby="${id}L"></button></div>`;
const einstellungen = () => `${regler('eEmpf', 'Umschau-Tempo', 0.4, 2.4, 0.1, S.set.empf)}${regler('eTon', 'Lautstärke', 0, 1, 0.05, S.set.ton)}${schalter('eHilfe', 'Zielhilfe', S.set.hilfe)}${schalter('eFein', 'Schöne Grafik', S.set.fein)}${grob || !document.documentElement.requestFullscreen ? '' : schalter('eVoll', 'Vollbild', !!document.fullscreenElement)}${einbauen ? '<button class="zweit" data-tu="einbauen" style="width:100%;margin-top:12px">Als Programm installieren</button>' : ''}${grob ? '' : '<p class="tasten">Tastatur: W A S D laufen, Umschalt rennen, C schleichen, Maus oder Leertaste schießen, rechte Maustaste oder Q zielen, 1 Wärmebild, 2 Lockruf, 3 Köder, 4 Netz, 5 Zuruf, 6 Fotofalle, 7 Leuchtfackel, E Aktion, F verrammeln, M Karte, P oder Esc Pause.</p>'}`;
let loeschen = false;
function einstellungenZeigen() { loeschen = false; blatt('Einstellungen', `${einstellungen()}<div class="knoepfe" style="margin-top:14px"><button class="zweit" data-tu="mitnehmen">Spielstand mitnehmen</button><button class="zweit" data-tu="loeschen">Spielstand löschen</button></div><p style="margin-top:16px;text-align:center"><button data-tu="datenschutz" style="color:var(--matt);text-decoration:underline;min-height:44px;padding:0 12px">Datenschutz</button></p>`); }
/* Als Programm installieren: Der Browser meldet, wenn das geht. Dann steht der Knopf in den Optionen. */
let einbauen = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); einbauen = e; }); addEventListener('appinstalled', () => { einbauen = null; });
/* Am PC schaut man sich mit der Maus um. Das geht nur nach einem Klick oder Tastendruck. */
function mausFangen() { if (grob || document.pointerLockElement === leinwand) return; try { leinwand.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dann eben nach dem ersten Klick ins Bild */ } }
function pausieren() {
  if (zustand !== 'jagd') return;
  const o = tier.o, wt = jagd.wetter && jagd.wetter !== 'klar' ? WETTER[jagd.wetter].name : '', lage = o.stufe > 1 || o.umstand || wt ? `<p class="umstand">${o.stufe > 1 ? `<b>Gefahrenstufe ${o.stufe}</b>` : ''}${o.umstand ? `<b>${o.umName}</b>${o.umText}` : ''}${wt ? `<b>Wetter: ${wt}</b>Er hört und sieht jetzt schlechter. Du aber auch.` : ''}</p>` : '';
  if (mit) { if (!$('#blatt').hidden) return; loslassen(); $('#zurufe').hidden = true; blatt('Kurze Pause', `${lage}${karteFeld}<p style="color:var(--matt);margin-bottom:14px">Die anderen jagen weiter, und er auch. Pass auf dich auf!</p><div class="knoepfe" style="padding:4px 0 18px"><button class="haupt" data-tu="fortsetzen">Weiterspielen</button><button class="zweit" data-tu="abbruch">Jagd und Lobby verlassen</button></div>${einstellungen()}`, false); karteFuellen(); document.exitPointerLock?.(); return; }
  zustand = 'pause'; Ton.angst(0); loslassen(); document.exitPointerLock?.(); blatt('Pause', `${lage}${karteFeld}<div class="knoepfe" style="padding:4px 0 18px"><button class="haupt" data-tu="fortsetzen">Weiterspielen</button><button class="zweit" data-tu="abbruch">Jagd abbrechen</button></div>${einstellungen()}`, false); karteFuellen(); }
$('#blatt').addEventListener('click', e => {
  const k = e.target.closest('[data-kauf]'); if (k) { const a = AUSRUESTUNG.find(q => q.id === k.dataset.kauf), s = stufe(a.id), p = a.preis[s]; if (p !== undefined && S.geld >= p) { S.geld -= p; S.stufen[a.id] = s + 1; Ton.start(); Ton.kauf(); sichern(); if (mit) ichMelden(); ladenZeigen(); $('#geld').textContent = dollar(S.geld); } return; }
  const w = e.target.closest('.schalter'); if (w) { const an = w.getAttribute('aria-checked') !== 'true'; w.setAttribute('aria-checked', an); if (w.id === 'eVoll') { try { (an ? document.documentElement.requestFullscreen() : document.exitFullscreen())?.catch?.(() => {}); } catch { /* geht hier nicht */ } return; } S.set[w.id === 'eHilfe' ? 'hilfe' : 'fein'] = an; if (w.id === 'eFein') { dichte = dichteMax(); groesse(); } sichern(); return; }
  const t = e.target.closest('[data-tu]')?.dataset.tu || (e.target.id === 'blatt' && $('#blatt [data-tu=zu]') ? 'zu' : ''); if (!t) return; Ton.klick();
  if (t === 'zu') { if (zustand === 'ende') { if (mit) insLobby(); else insMenu(); } else $('#blatt').hidden = true; } else if (t === 'fortsetzen') { $('#blatt').hidden = true; zustand = 'jagd'; mausFangen(); }
  else if (t === 'einbauen') { const f = einbauen; einbauen = null; e.target.closest('[data-tu]').remove(); f?.prompt?.(); } else if (t === 'abbruch' || t === 'menu') { if (mit) trennen(); insMenu(); }
  else if (t === 'lobby') { if (mit) insLobby(); else insMenu(); } else if (t === 'datenschutz') datenschutzZeigen(); else if (t === 'mitnehmen') mitnehmenZeigen(); else if (t === 'kopieren') kopieren(); else if (t === 'einsetzen') einsetzen();
  else if (t === 'laden') ladenZeigen(); else if (t === 'weiter') insMenu(wahl + 1); else if (t === 'nochmal') { mausFangen(); blenden(() => { zustand = 'menu'; weltLaden(wahl); menuKamera(0); jagdStart(); }, REVIERE[wahl].name); }
  else if (t === 'loeschen') { if (!loeschen) { loeschen = true; e.target.textContent = 'Wirklich alles löschen? Nochmal tippen'; } else { const s = S.set; S = neu(); S.set = s; sichern(); gewehrBauen(); if (mit) trennen(); $('#blatt').hidden = true; insMenu(0); } }
});
$('#blatt').addEventListener('input', e => { if (e.target.id === 'eEmpf') S.set.empf = +e.target.value; if (e.target.id === 'eTon') { S.set.ton = +e.target.value; Ton.lautstaerke(S.set.ton); } });
$('#blatt').addEventListener('change', e => { if (e.target.type === 'range') { sichern(); Ton.klick(); } });
for (const [id, d] of [['#stMinus', -1], ['#stPlus', 1]]) $(id).onclick = () => { if (zustand !== 'menu' || menuBild !== 'revier') return; stufenWahl[wahl] = klemm(gewaehlt(wahl) + d, 1, frei(wahl)); Ton.klick(); menuFuellen(); };
$('#zurueck').onclick = () => blaettern(-1); $('#vor').onclick = () => blaettern(1); $('#los').onclick = () => { if (zustand === 'menu' && offen(wahl) && menuBild === 'revier' && $('#blende').classList.contains('weg')) { if (mit) trennen(); jagdStart(); mausFangen(); } };
$('#bKarte').onclick = () => { if (zustand !== 'menu' || !offen(wahl)) return; Ton.start(); Ton.klick(); karteZeigen(); }; $('#kompass').addEventListener('pointerdown', e => { e.preventDefault(); if (zustand === 'jagd') { Ton.klick(); pausieren(); } });
$('#bAusr').onclick = () => { Ton.start(); Ton.klick(); ladenZeigen(); }; $('#bAkten').onclick = () => { Ton.start(); Ton.klick(); aktenZeigen(); }; $('#bEinst').onclick = () => { Ton.start(); Ton.klick(); einstellungenZeigen(); };

/* ---------- Hauptschleife ---------- */
let letzte = 0;
function schritt(dt) {
  zeit += dt; welt.abdruecke.u.zeit.value = zeit;
  if (zustand === 'menu') { menuKamera(dt); tierZeigen(dt); Ton.umwelt(zeit, welt.revier.id); Ton.angst(0.3); }
  else if (zustand === 'jagd') {
    if (jagd.umSagen && jagd.dauer > 4.5 && fahrt < 0.05) { jagd.umSagen = false; const o = tier.o; melden(`${o.stufe > 1 ? `Gefahrenstufe ${o.stufe}. ` : ''}${o.umstand ? `${o.umName}: ${o.umText}` : 'Er ist stärker und schlauer als beim letzten Mal.'}`, 7); }
    jagd.dauer += dt;
    if (jagd.zeit < 60 && !jagd.warn) { jagd.warn = 1; melden('Nur noch eine Minute!'); }
    if (jagd.bestie) bestieLaufen(dt); else { spielerSchritt(dt); kameraSetzen(dt); } regie.schritt(dt); if (zustand !== 'jagd') return; pfeileFliegen(dt); if (zustand !== 'jagd') return; tiereZeigen(dt); kraehenSchritt(dt); tierZeigen(dt);
    /* Wer den Bigfoot spielt, hat seine eigene Kamera und Anzeige */
    if (jagd.bestie) { bestieKamera(dt); wetterSchritt(); fackelSchritt(dt); Ton.umwelt(zeit, welt.revier.id, 0.15); bestieAnzeigen(dt); return; }
    for (const f of jagd.funde) if (f.da) f.g.scale.setScalar(1.1 + Math.sin(zeit * 3) * 0.25);
    const d = zumSpieler(); jagd.herzUhr -= dt; if (d < 30 && tier.zustand !== 'betaeubt' && jagd.herzUhr < 0) { jagd.herzUhr = misch(0.55, 1.3, d / 30); Ton.herz(misch(0.5, 0.05, d / 30)); }
    /* Kommt man an einen besonderen Ort, steht sein Name da */
    jagd.ortUhr = (jagd.ortUhr || 0) - dt; if (jagd.ortUhr < 0) { jagd.ortUhr = 0.5; const o = welt.ortBei(sp.x, sp.z); if (o && o !== jagd.ort && !['angriff', 'packen', 'drohen'].includes(tier.zustand) && !$('#meldung').classList.contains('an')) { jagd.ort = o; const e = $('#ort'); e.textContent = o.name; e.classList.remove('an'); void e.offsetWidth; e.classList.add('an'); } else if (!o && jagd.ort && Math.hypot(jagd.ort.x - sp.x, jagd.ort.z - sp.z) > jagd.ort.r + 25) jagd.ort = null; }
    if (!jagd.hausTipp && jagd.ortUhr === 0.5 && welt.imHaus(sp.x, sp.z)) { jagd.hausTipp = true; melden('Hier kannst du dich verschanzen: Tür und Fenster verrammeln, Licht aus, oder ab in den Schrank!', 4); }
    gruseln(dt); Ton.umwelt(zeit, welt.revier.id, angst); anzeigen(dt);
  } else if (zustand === 'ende') {
    tierZeigen(dt); if (tier.zustand === 'betaeubt') { const a = tier.w + 0.35 + Math.sin(zeit * 0.12) * 0.5, g = tier.o.groesse, h = welt.hoehe(tier.x, tier.z), r = 3.6 * g; kamera.position.set(tier.x + Math.sin(a) * r, 0, tier.z + Math.cos(a) * r); kamera.position.y = Math.max(h, welt.hoehe(kamera.position.x, kamera.position.z)) + 1.4 * g; kamera.lookAt(tier.x, h + (W < H ? -0.5 : 0.7) * g, tier.z); if (kamera.fov !== 55) { kamera.fov = 55; kamera.updateProjectionMatrix(); } }
    else if (!jagd.bestie) { kamera.rotation.z = misch(kamera.rotation.z, 0.5, klemm(dt * 2, 0, 1)); kamera.position.y = misch(kamera.position.y, welt.hoehe(sp.x, sp.z) + 0.4, klemm(dt * 2.5, 0, 1)); }
  }
}
function malen(dt) {
  welt.scheu = jagd && tier && welt.revier.eigen === 'licht' && !['betaeubt', 'falle'].includes(tier.zustand) ? tier : null;
  kamera.updateMatrixWorld(); welt.schritt(zeit, kamera, H * dichte * (62 / Math.max(kamera.fov, 30))); maler.clear(); maler.render(welt.szene, kamera);
  if (zustand === 'jagd' || zustand === 'pause') { waffeSetzen(dt); if (!zoom && !inKlauen() && !sp.liegt && !sp.versteck && !jagd.bestie) { maler.clearDepth(); maler.render(waffenSzene, waffenKamera); } }
}
function lauf(t) {
  requestAnimationFrame(lauf); const roh = t - letzte; letzte = t; if (!welt || !W) return; const dt = klemm(roh / 1000, 0, 0.05);
  if (zustand !== 'pause') schritt(dt); malen(dt);
  /* Ruckelt es, wird die Auflösung schrittweise gesenkt */
  if (roh < 250) bildMass = misch(bildMass, roh, 0.04); if (t - seitWechsel > 2500) {
    /* Läuft es zu langsam, fallen zuerst die Schatten der Lampe weg (für den Rest der Sitzung), erst dann wird das Bild gröber */
    if (bildMass > 27 && welt.schatten && zustand === 'jagd') { welt.schattenAus(); schattenZuTeuer = true; seitWechsel = t; bildMass = 20; }
    else if (bildMass > (dichte > 2 ? 21 : 27) && dichte > 0.75) { dichte = Math.max(0.75, dichte * 0.82); seitWechsel = t; bildMass = 18; groesse(); }
  }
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
  weltLaden(wahl, alt?.seed); karteKnopf(); zustand = 'menu'; $('#menu').hidden = false; menuFuellen(); menuKamera(0); groesse(); if (alt) { jagdStart(alt); pausieren(); } else lobbyVomLink();
  requestAnimationFrame(t => { letzte = t; seitWechsel = t + 3000; lauf(t); $('#blende').classList.add('weg'); window.spielLaeuft?.(); }); wolkeVerbinden();
}
/* Wird die Seite aktualisiert, geht eine laufende Jagd weiter */
window.claude?.hot?.snapshot?.(() => (jagd && !mit && (zustand === 'jagd' || zustand === 'pause') && tier.zustand !== 'betaeubt' ? { revier: welt.nr, seed: welt.seed, leben: tier.leben,
  jagd: { stufe: jagd.stufe, umstand: jagd.umstand, meineFunde: jagd.meineFunde, doppelt: jagd.doppelt, bretter: jagd.bretter, belagert: jagd.belagert, schuesse: jagd.schuesse, pfeile: jagd.pfeile, zeit: jagd.zeit, dauer: jagd.dauer, strafe: jagd.strafe, gefunden: jagd.gefunden, verletzt: jagd.verletzt, netzN: jagd.netzN, koederN: jagd.koederN, fotoN: jagd.fotoN, fackelN: jagd.fackelN, treffer: jagd.treffer }, sp: { x: sp.x, z: sp.z, blick: sp.blick, nick: sp.nick, herzen: sp.herzen } } : {}));
const beginn = d => { let ab = false; const f = () => { if (!ab) { ab = true; los(d); } }; (document.fonts?.load ? Promise.race([document.fonts.load('800 40px "National Park"'), new Promise(r => setTimeout(r, 1500))]) : Promise.resolve()).then(f, f); };
if (window.claude?.hot?.ready) claude.hot.ready(beginn); else beginn(window.claude?.hot?.data ?? {});

/* Für Tests in der Konsole */
window.bigfoot = { get EIGEN() { return wesen?.EIGEN; }, get wesen() { return wesen; }, get wild() { return wild; }, get mit() { return mit; }, get lager() { return lagerListe; }, sichtbar, spuk, aufZiel, get angst() { return angst; }, get auge() { return auge; }, get W() { return W; }, jagdStart, jagdEnde, insMenu, aktionSuchen, get aktion() { return aktion; }, get aktion2() { return aktion2; }, get drauf() { return sp.drauf; }, get welt() { return welt; }, get tier() { return tier; }, get jagd() { return jagd; }, get zustand() { return zustand; }, get S() { return S; }, get wahl() { return wahl; }, sp, kamera, maler, schritt, malen, schiessen, waermebild, zielen, weltLaden, eingabe, bildWechseln, funk, senden,
  wechsel: (z, d) => wesen.wechsel(z, d), drohen: () => wesen.drohen(), fliehen: () => wesen.fliehen(), packen: () => wesen.packen(sp), tierGetroffen: u => wesen.getroffen(sp, wert('pfeil'), u) };
