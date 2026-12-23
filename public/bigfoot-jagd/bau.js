'use strict';
/* Bigfoot-Jagd – Bausteine: alle 3D-Modelle (alles aus Code, keine Bilddateien). */

const T = THREE;
const F = h => new T.Color(h);
const FM = (a, b, t) => F(a).lerp(F(b), t);
const _q = new T.Quaternion(), _e = new T.Euler();
const matrix = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new T.Vector3(sx, sy, sz));

/* Sammelt Dreiecke mit Eckfarben und macht daraus ein einziges Modell */
class Netz {
  constructor() { this.p = []; this.c = []; }

  dreieck(a, b, c, fa, fb = fa, fc = fa) {
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.c.push(fa.r, fa.g, fa.b, fb.r, fb.g, fb.b, fc.r, fc.g, fc.b);
  }

  /* Dreieck, das immer von der Mitte m weg zeigt */
  aussen(m, a, b, c, fa, fb = fa, fc = fa) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const s = nx * (a[0] - m[0]) + ny * (a[1] - m[1]) + nz * (a[2] - m[2]);
    if (s >= 0) this.dreieck(a, b, c, fa, fb, fc); else this.dreieck(a, c, b, fa, fc, fb);
  }

  /* Fertige THREE-Form übernehmen; farbe ist eine Farbe oder eine Funktion(x, y, z) */
  form(geo, farbe, m) {
    const g = geo.index ? geo.toNonIndexed() : geo, q = g.attributes.position, v = new T.Vector3();
    for (let i = 0; i < q.count; i++) {
      v.fromBufferAttribute(q, i);
      const f = typeof farbe === 'function' ? farbe(v.x, v.y, v.z) : farbe;
      if (m) v.applyMatrix4(m);
      this.p.push(v.x, v.y, v.z);
      this.c.push(f.r, f.g, f.b);
    }
    return this;
  }

  bau() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals();
    return g;
  }
}

const kasten = (x, y, z) => new T.BoxGeometry(x, y, z);
const walze = (r0, r1, h, n = 7) => new T.CylinderGeometry(r0, r1, h, n, 1);
const knolle = (n = 1) => new T.IcosahedronGeometry(1, n);

/* ---------- Pflanzen und Steine ---------- */

function kranz(n, z, y, r, h, k, innen, rand, unten) {
  const p = [], spitze = [0, y + h, 0], bauch = [0, y + h * 0.22, 0];
  for (let j = 0; j < k * 2; j++) {
    const a = (j / (k * 2)) * TAU + z() * 0.12, aus = j % 2;
    const rr = r * (aus ? 1 : 0.66) * (0.88 + z() * 0.24);
    p.push([Math.cos(a) * rr, y + (aus ? -0.16 * r : 0.1 * r) + z() * 0.1, Math.sin(a) * rr]);
  }
  for (let j = 0; j < p.length; j++) {
    const a = p[j], b = p[(j + 1) % p.length];
    n.aussen([0, y, 0], spitze, a, b, innen, rand, rand);
    n.aussen([0, y + h, 0], bauch, a, b, unten, unten, unten);
  }
}

function baueTanne(z, f) {
  const n = new Netz(), lagen = 6;
  n.form(walze(0.13, 0.36, 4, 6), F(f.stamm), matrix(0, 1.8, 0));
  for (let i = 0; i < lagen; i++) {
    const t = i / (lagen - 1);
    const r = misch(2.35, 0.75, t) * (0.92 + z() * 0.16);
    kranz(n, z, 1.7 + i * 1.32, r, misch(2.5, 2.1, t), 7,
      FM(f.innen, f.rand, 0.15 + t * 0.35), FM(f.rand, f.licht, t * 0.8), F(f.unten));
  }
  return n.bau();
}

function baueLaub(z, f) {
  const n = new Netz();
  n.form(walze(0.1, 0.24, 4.6, 6), (x, y) => (Math.sin(y * 9 + x * 20) > 0.72 ? F(f.fleck) : F(f.stamm)), matrix(0, 2.2, 0));
  n.form(walze(0.05, 0.1, 1.8, 5), F(f.stamm), matrix(0.5, 3.7, 0.1, 0, 0, -0.8));
  n.form(walze(0.05, 0.1, 1.6, 5), F(f.stamm), matrix(-0.5, 4.1, -0.1, 0, 0, 0.8));
  const ballen = [[0, 5.9, 0, 1.55], [1.15, 4.9, 0.3, 1.15], [-1.1, 5.2, -0.3, 1.2], [0.1, 4.8, 1.0, 1.0], [-0.1, 5.1, -1.1, 1.0]];
  for (const [x, y, zz, r] of ballen) {
    n.form(knolle(1), (a, b) => FM(f.innen, f.licht, klemm(b * 0.5 + 0.45 + z() * 0.25, 0, 1)),
      matrix(x, y, zz, z() * 3, z() * 3, 0, r, r * 0.86, r));
  }
  return n.bau();
}

function baueTot(z, f) {
  const n = new Netz(), c = F(f.stamm), d = F(f.fleck);
  n.form(walze(0.09, 0.42, 6.4, 7), (x, y) => (y > 0 ? c : d), matrix(0, 3, 0, 0.04, 0, 0.06));
  for (let i = 0; i < 7; i++) {
    const h = 2.4 + i * 0.6, a = i * 2.4 + z(), l = 2.2 - i * 0.2;
    const m = matrix(0, h, 0, 0, a, 0).multiply(matrix(l * 0.42, l * 0.26, 0, 0, 0, -1.0));
    n.form(walze(0.02, 0.11, l, 5), c, m);
    n.form(walze(0.01, 0.05, l * 0.55, 4), c, matrix(0, h, 0, 0, a, 0).multiply(matrix(l * 0.72, l * 0.62, 0.1, 0.5, 0, -0.3)));
  }
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    n.form(walze(0.03, 0.16, 1, 5), d, matrix(Math.cos(a) * 0.45, 0.12, Math.sin(a) * 0.45, 0, -a, 1.15));
  }
  return n.bau();
}

function baueStein(z, f) {
  const n = new Netz(), g = knolle(1), q = g.attributes.position, merk = {};
  for (let i = 0; i < q.count; i++) {
    const k = [q.getX(i), q.getY(i), q.getZ(i)].map(v => v.toFixed(2)).join();
    const s = merk[k] ??= 0.78 + z() * 0.4;
    q.setXYZ(i, q.getX(i) * s, q.getY(i) * s * 0.72, q.getZ(i) * s);
  }
  n.form(g, (x, y) => (y > 0.34 ? F(f.oben) : FM(f.unten, f.stein, klemm(y + 0.8, 0, 1))), matrix(0, 0.28, 0));
  return n.bau();
}

function baueBusch(z, f) {
  const n = new Netz();
  for (const [x, y, zz, r] of [[0, 0.5, 0, 0.72], [0.6, 0.36, 0.2, 0.5], [-0.5, 0.36, -0.25, 0.55], [0, 0.3, 0.6, 0.45]]) {
    n.form(knolle(1), (a, b) => FM(f.innen, f.licht, klemm(b * 0.5 + 0.35 + z() * 0.3, 0, 1)), matrix(x, y, zz, z() * 3, z() * 3, 0, r));
  }
  return n.bau();
}

function baueGras(z, f) {
  const n = new Netz();
  for (let i = 0; i < 6; i++) {
    const a = z() * TAU, r = z() * 0.16, x = Math.cos(a) * r, zz = Math.sin(a) * r;
    const h = 0.24 + z() * 0.3, b = 0.022, k = z() * TAU, lx = (z() - 0.5) * 0.24, lz = (z() - 0.5) * 0.24;
    n.dreieck([x - Math.cos(k) * b, -0.05, zz - Math.sin(k) * b], [x + Math.cos(k) * b, -0.05, zz + Math.sin(k) * b],
      [x + lx, h, zz + lz], F(f.unten), F(f.unten), F(f.licht));
  }
  return n.bau();
}

function baueStamm(z, f) {
  const n = new Netz();
  n.form(walze(0.34, 0.42, 5, 9), (x, y, zz) => (Math.abs(y) > 2.4 ? F('#c69a62') : x > 0.15 ? F(f.oben) : F(f.stamm)), matrix(0, 0.3, 0, 0, 0, Math.PI / 2));
  n.form(walze(0.05, 0.1, 0.8, 5), F(f.stamm), matrix(0.7, 0.75, 0.2, 0.5, 0, 0.3));
  return n.bau();
}

/* ---------- Lager ---------- */

function baueHuette() {
  const n = new Netz(), h1 = F('#7b4a2a'), h2 = F('#5e3720'), dach = F('#3c3a3b'), dach2 = F('#4d4a48');
  const b = 5, t = 4;
  for (let i = 0; i < 9; i++) {
    const y = 0.16 + i * 0.29, f = i % 2 ? h1 : h2;
    for (const s of [-1, 1]) {
      n.form(walze(0.16, 0.16, b + 0.5, 6), f, matrix(0, y, (s * t) / 2, 0, 0, Math.PI / 2));
      n.form(walze(0.16, 0.16, t + 0.5, 6), f, matrix((s * b) / 2, y + 0.12, 0, Math.PI / 2, 0, 0));
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      n.form(kasten(b + 1.1, 0.09, 0.82), i % 2 ? dach : dach2, matrix(0, 4.12 - i * 0.44, s * (0.32 + i * 0.6), s * 0.64, 0, 0));
    }
    const x = (s * b) / 2;
    n.aussen([0, 3, 0], [x, 2.6, -2.1], [x, 2.6, 2.1], [x, 4.15, 0], h2);
  }
  n.form(kasten(0.6, 2.2, 0.6), F('#77706b'), matrix(1.5, 4.0, -0.9));
  n.form(kasten(1.05, 2.0, 0.12), F('#3f2413'), matrix(-0.9, 1.02, 2.2));
  n.form(kasten(1.2, 0.1, 0.9), F('#8a6238'), matrix(-0.9, 0.06, 2.6));
  n.form(knolle(0), F('#e0b04a'), matrix(-0.52, 1.0, 2.29, 0, 0, 0, 0.05));
  const wand = n.bau();
  const l = new Netz();
  l.form(kasten(1.15, 0.85, 0.1), F('#ffd889'), matrix(1.15, 1.55, 2.2));
  l.form(kasten(0.1, 0.85, 1.1), F('#ffd889'), matrix(-2.7, 1.6, 0));
  const r = new Netz();
  for (const x of [0.55, 1.15, 1.75]) r.form(kasten(0.07, 0.95, 0.14), h2, matrix(x, 1.55, 2.22));
  for (const y of [1.1, 1.55, 2.0]) r.form(kasten(1.27, 0.07, 0.14), h2, matrix(1.15, y, 2.22));
  const g = new T.Group();
  g.add(new T.Mesh(wand, stoff()), new T.Mesh(l.bau(), leuchtstoff()), new T.Mesh(r.bau(), stoff()));
  return g;
}

function baueFeuer() {
  const n = new Netz();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    n.form(knolle(0), F(i % 2 ? '#6f6a68' : '#8a8480'), matrix(Math.cos(a) * 0.72, 0.1, Math.sin(a) * 0.72, a, a, 0, 0.2));
  }
  for (let i = 0; i < 5; i++) {
    n.form(walze(0.07, 0.09, 1.1, 6), F(i % 2 ? '#3a2114' : '#5a3520'), matrix(0, 0.2, 0, 0, i * 1.26, 0).multiply(matrix(0.24, 0.1, 0, 0, 0, 0.9)));
  }
  const g = new T.Group();
  g.add(new T.Mesh(n.bau(), stoff()));
  const flammen = [];
  for (const [r, h, f, x] of [[0.34, 1.15, '#ff7a1f', 0], [0.22, 0.85, '#ffb53a', 0.07], [0.12, 0.5, '#fff0b0', 0.02]]) {
    const m = new T.Mesh(new T.ConeGeometry(r, h, 6).translate(0, h / 2, 0), new T.MeshBasicMaterial({ color: f, transparent: true, opacity: 0.9 }));
    m.position.set(x, 0.12, 0);
    flammen.push(m); g.add(m);
  }
  g.userData.flammen = flammen;
  return g;
}

function baueKiste() {
  const n = new Netz(), h = F('#8c6237'), d = F('#5f3f22');
  n.form(kasten(1.1, 0.55, 0.65), h, matrix(0, 0.3, 0));
  for (const x of [-0.5, 0.5]) n.form(kasten(0.1, 0.62, 0.72), d, matrix(x, 0.31, 0));
  n.form(kasten(1.14, 0.06, 0.7), d, matrix(0, 0.6, -0.12, -0.5, 0, 0));
  for (let i = 0; i < 5; i++) {
    n.form(walze(0.025, 0.025, 0.4, 5), F('#d8dde0'), matrix(-0.32 + i * 0.16, 0.66, 0.08, 0.3, 0, 0));
    n.form(new T.ConeGeometry(0.07, 0.16, 5), F('#ff6a1f'), matrix(-0.32 + i * 0.16, 0.9, 0.16, 0.3, 0, 0));
  }
  return new T.Mesh(n.bau(), stoff());
}

function baueSchild(text) {
  const n = new Netz(), h = F('#6b4226');
  for (const x of [-0.95, 0.95]) n.form(walze(0.09, 0.11, 2.1, 6), h, matrix(x, 0.9, 0));
  const g = new T.Group();
  g.add(new T.Mesh(n.bau(), stoff()));
  const c = document.createElement('canvas'); c.width = 1024; c.height = 384;
  const x = c.getContext('2d'); x.scale(2, 2);
  x.fillStyle = '#5b3620'; x.fillRect(0, 0, 512, 192);
  x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 3;
  for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(0, i * 17); x.bezierCurveTo(150, i * 17 + 9, 330, i * 17 - 9, 512, i * 17 + 4); x.stroke(); }
  x.strokeStyle = '#f4dfa6'; x.lineWidth = 6; x.strokeRect(14, 14, 484, 164);
  x.fillStyle = '#f4dfa6'; x.textAlign = 'center'; x.textBaseline = 'middle';
  let px = 78; do { x.font = `800 ${px}px "National Park", "Trebuchet MS", sans-serif`; px -= 4; } while (x.measureText(text).width > 440);
  x.fillText(text, 256, 100);
  const tex = new T.CanvasTexture(c); tex.anisotropy = 8;
  const b = new T.Mesh(kasten(2.3, 0.86, 0.1), new T.MeshLambertMaterial({ map: tex }));
  b.position.y = 1.5; g.add(b);
  return g;
}

/* Zerrissenes, verlassenes Zelt */
function baueZelt() {
  const n = new Netz(), a = F('#b8562a'), b = F('#7c3518'), st = F('#c9c2b2');
  const L = [-1.5, -0.5, 0.4, 1.5], H = [1.35, 1.2, 0.95, 0.5];
  for (let i = 0; i < 3; i++) {
    n.dreieck([L[i], 0, 1.05], [L[i + 1], 0, 1.05], [L[i], H[i], 0], a, b, a);
    if (i !== 1) n.dreieck([L[i + 1], 0, 1.05], [L[i + 1], H[i + 1], 0], [L[i], H[i], 0], b, a, a);
    n.dreieck([L[i], 0, -1.05], [L[i], H[i], 0], [L[i + 1], 0, -1.05], b, a, b);
    n.dreieck([L[i + 1], 0, -1.05], [L[i], H[i], 0], [L[i + 1], H[i + 1], 0], b, a, b);
  }
  for (const [x, z, h, r] of [[0.1, 0.9, 0.5, 0.5], [0.35, 1.3, 0.3, -0.7]]) n.dreieck([x, 0.03, z], [x + 0.3, 0.05, z + 0.5], [x + r * 0.5, h, z + 0.1], a, b, a);
  n.form(walze(0.025, 0.025, 1.6, 5), st, matrix(-1.5, 0.7, 0, 0, 0, 0.1)); n.form(walze(0.025, 0.025, 1.3, 5), st, matrix(1.3, 0.25, 0.2, 0, 0.4, 1.2));
  n.form(knolle(1), F('#34506b'), matrix(-2.2, 0.2, 0.8, 0, 0.5, 0, 0.28, 0.24, 0.42)); n.form(kasten(0.9, 0.05, 1.7), F('#4d5f3a'), matrix(-0.6, 0.04, 0.2, 0, 0.3, 0));
  return new T.Mesh(n.bau(), stoff({ side: T.DoubleSide }));
}

/* Schiefes Warnschild, hastig bemalt */
function baueWarnung(text, z) {
  const n = new Netz(), g = new T.Group();
  n.form(walze(0.05, 0.08, 1.7, 5), F('#4a3424'), matrix(0, 0.75, 0, 0, 0, 0.07)); g.add(new T.Mesh(n.bau(), stoff()));
  const c = document.createElement('canvas'); c.width = 768; c.height = 320; const x = c.getContext('2d'); x.scale(2, 2);
  x.fillStyle = '#6d5038'; x.fillRect(0, 0, 384, 160); x.strokeStyle = 'rgba(20,10,4,.35)'; x.lineWidth = 3;
  for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(0, i * 19 + z() * 9); x.lineTo(384, i * 19 + z() * 14); x.stroke(); }
  x.fillStyle = x.strokeStyle = '#d9cdb0'; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = 340 / text.length, f = Math.min(80, w * 1.55);
  [...text].forEach((b, i) => { x.save(); x.translate(22 + w * (i + 0.5), 78 + (z() - 0.5) * 18); x.rotate((z() - 0.5) * 0.28); x.font = `800 ${f * (0.9 + z() * 0.2)}px "National Park", "Trebuchet MS", sans-serif`; x.fillText(b, 0, 0); if (z() < 0.4) { x.lineWidth = 4; x.beginPath(); x.moveTo(0, f * 0.2); x.lineTo((z() - 0.5) * 4, f * 0.45 + z() * 26); x.stroke(); } x.restore(); });
  const b = new T.Mesh(kasten(1.35, 0.56, 0.06), new T.MeshLambertMaterial({ map: Object.assign(new T.CanvasTexture(c), { anisotropy: 8 }) })); b.position.set(-0.08, 1.38, 0.07); b.rotation.z = (z() - 0.5) * 0.3; g.add(b);
  return g;
}

/* ---------- Stoffe ---------- */

/* ---------- Feine Oberflächen ----------
   Die Modelle haben nur Farben an den Ecken. Damit Rinde, Fell, Holz und Stein auch von Nahem nicht glatt aussehen,
   legt sich eine fein gezeichnete Struktur darüber: an den Seiten Striche von oben nach unten, obenauf Körnung. */
const FEIN = { an: true, bild: { value: null }, stark: { value: 1 }, sanft: { value: 0.4 } };
/* Zeichnet etwas so, dass es am Rand des Bildes auf der anderen Seite weitergeht */
function kachelnd(x, G, px, py, rand, male) {
  for (const dx of px < rand ? [0, G] : px > G - rand ? [0, -G] : [0]) for (const dy of py < rand ? [0, G] : py > G - rand ? [0, -G] : [0]) { x.save(); x.translate(px + dx, py + dy); male(); x.restore(); }
}
/* Bringt ein graues Bild auf mittlere Helligkeit, damit die Struktur nichts heller oder dunkler macht */
function ausgleichen(x, G) {
  const b = x.getImageData(0, 0, G, G), d = b.data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i]; const ab = 127.5 - s / (d.length / 4);
  for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = klemm(d[i] + ab, 0, 255); x.putImageData(b, 0, 0); return b;
}
const kachelTextur = c => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
function oberflaeche() {
  const G = 512, c = document.createElement('canvas'); c.width = c.height = G; const x = c.getContext('2d', { willReadFrequently: true }), z = wuerfel(31), grau = (hell, a) => `rgba(${hell ? '255,255,255' : '0,0,0'},${a})`;
  x.fillStyle = '#808080'; x.fillRect(0, 0, G, G);
  /* weiche Flecken, dann Sprenkel, dann breite und feine Striche */
  for (let i = 0; i < 150; i++) { const r = 18 + z() * 46, h = z() < 0.5; kachelnd(x, G, z() * G, z() * G, r, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, grau(h, 0.1)); g.addColorStop(1, grau(h, 0)); x.fillStyle = g; x.fillRect(-r, -r, r * 2, r * 2); }); }
  for (let i = 0; i < 9000; i++) { x.fillStyle = grau(z() < 0.5, 0.05 + z() * 0.12); const s = 1 + z() * 2.2; x.fillRect(z() * G, z() * G, s, s * (1 + z() * 2)); }
  x.lineCap = 'round';
  for (let i = 0; i < 1500; i++) {
    const breit = i < 260, l = (breit ? 40 : 10) + z() * (breit ? 120 : 64), w = (z() - 0.5) * 0.14, kr = (z() - 0.5) * l * 0.2;
    x.strokeStyle = grau(z() < 0.47, breit ? 0.07 + z() * 0.1 : 0.1 + z() * 0.2); x.lineWidth = breit ? 3 + z() * 6 : 0.7 + z() * 1.6;
    kachelnd(x, G, z() * G, z() * G, l, () => { x.rotate(w); x.beginPath(); x.moveTo(0, -l / 2); x.quadraticCurveTo(kr, 0, 0, l / 2); x.stroke(); });
  }
  ausgleichen(x, G); return kachelTextur(c);
}
function stoff(o = {}, sanft = false) {
  const m = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o });
  /* Ohne „Schöne Grafik“ bleibt alles beim Einfachen, das schont schwache Handys */
  m.onBeforeCompile = s => {
    if (!FEIN.an) return; s.uniforms.feinBild = FEIN.bild; s.uniforms.feinStark = sanft ? FEIN.sanft : FEIN.stark; FEIN.bild.value ||= oberflaeche();
    s.vertexShader = 'varying vec3 feinOrt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n feinOrt = position;');
    s.fragmentShader = 'uniform sampler2D feinBild; uniform float feinStark; varying vec3 feinOrt;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 feinN = abs(normalize(cross(dFdx(feinOrt), dFdy(feinOrt))));
      vec2 feinUv = feinN.y > .7 ? feinOrt.xz * .95 : vec2((feinN.x > feinN.z ? feinOrt.z : feinOrt.x) * .95, feinOrt.y * .3);
      diffuseColor.rgb *= 1. + (texture2D(feinBild, feinUv).r - .5) * feinStark;`);
  };
  m.customProgramCacheKey = () => 'fein' + FEIN.an;
  return m;
}
const leuchtstoff = (o = {}) => new T.MeshBasicMaterial({ vertexColors: true, ...o });

/* Sieht im Wärmebild heiß aus: Mitte hell, Rand rot */
const waermeStoff = new T.ShaderMaterial({
  side: T.DoubleSide,
  vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vec4 p = modelViewMatrix * vec4(position,1.0); vP = p.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec3 vN; varying vec3 vP;
    void main(){ float h = abs(dot(normalize(vN), normalize(-vP)));
      vec3 c = mix(vec3(.86,.12,.22), vec3(1.,.62,.12), smoothstep(.1,.6,h));
      c = mix(c, vec3(1.,.97,.78), smoothstep(.55,1.,h)); gl_FragColor = vec4(c,1.); }`,
});

/* ---------- Das Wesen ---------- */

/* Ein Ring aus zotteligem Fell: oben glatt, unten gezackt */
function zottel(n, z, o) {
  const { y0, r0, y1, r1, k = 8, sx = 1, sz = 1, cx = 0, cz0 = 0, cz1 = cz0, dunkel, hell, deckel } = o;
  const oben = [], unten = [], ph = z() * TAU;
  for (let j = 0; j < k; j++) {
    const a = (j / k) * TAU + ph;
    oben.push([cx + Math.cos(a) * r0 * sx, y0, cz0 + Math.sin(a) * r0 * sz]);
  }
  for (let j = 0; j < k * 2; j++) {
    const a = (j / (k * 2)) * TAU + ph, s = j % 2, l = (y0 - y1) * (s ? 0.18 + z() * 0.24 : -0.14), r = r1 * (s ? 1.06 + z() * 0.12 : 0.94);
    unten.push([cx + Math.cos(a) * r * sx, y1 - l, cz1 + Math.sin(a) * r * sz]);
  }
  const m = [cx, (y0 + y1) / 2, (cz0 + cz1) / 2], h2 = hell.clone().lerp(dunkel, 0.45);
  for (let j = 0; j < k; j++) {
    const a = oben[j], b = oben[(j + 1) % k], u0 = unten[j * 2], u1 = unten[j * 2 + 1], u2 = unten[(j * 2 + 2) % (k * 2)];
    n.aussen(m, a, u0, u1, dunkel, h2, hell);
    n.aussen(m, a, u1, b, dunkel, hell, dunkel);
    n.aussen(m, b, u1, u2, dunkel, hell, h2);
    if (deckel) n.aussen(m, a, b, [cx, y0 + deckel, cz0], dunkel, dunkel, hell);
  }
}

function fellGlied(n, z, laenge, radien, dunkel, hell, sz = 1) {
  const l = radien.length - 1;
  for (let i = l - 1; i >= 0; i--) {
    zottel(n, z, { y0: -laenge * (i / l) + 0.03, r0: radien[i] * 0.82, y1: -laenge * ((i + 1) / l) - 0.05, r1: radien[i + 1], k: 7, sz,
      dunkel, hell, deckel: i === 0 ? 0.07 : 0 });
  }
}

function baueBestie(o) {
  const z = wuerfel(77), d = F(o.fell[0]), h = F(o.fell[1]), haut = F(o.haut), hautD = F(o.haut).multiplyScalar(0.6);
  const fell = stoff({ side: T.DoubleSide }), teile = [];
  const teil = (n, vater, x, y, zz) => {
    const g = new T.Group(); g.position.set(x, y, zz);
    if (n) { const m = new T.Mesh(n.bau(), fell); m.userData.stoff = fell; teile.push(m); g.add(m); }
    vater.add(g); return g;
  };
  const wurzel = new T.Group(), k = { wurzel };
  k.koerper = new T.Group(); wurzel.add(k.koerper);
  k.koerper.scale.setScalar(o.groesse);

  let n = new Netz();
  n.form(knolle(1), d, matrix(0, 0.02, 0, 0, 0, 0, 0.32, 0.26, 0.26));
  zottel(n, z, { y0: 0.14, r0: 0.36, y1: -0.3, r1: 0.4, k: 10, sz: 0.8, dunkel: d, hell: h });
  k.huefte = teil(n, k.koerper, 0, 1.18, 0);

  n = new Netz();
  n.form(knolle(1), d, matrix(0, 0.52, 0.1, 0.16, 0, 0, 0.46, 0.58, 0.32));
  const prof = [[1.06, 0.3, 0.24], [0.9, 0.5, 0.17], [0.66, 0.56, 0.12], [0.42, 0.53, 0.07], [0.18, 0.46, 0.02], [-0.1, 0.42, 0]];
  for (let i = prof.length - 2; i >= 0; i--) {
    const [y0, r0, c0] = prof[i], [y1, r1, c1] = prof[i + 1];
    zottel(n, z, { y0: y0 + 0.03, r0: r0 * 0.9, y1, r1, k: 11, sz: 0.68, cz0: c0, cz1: c1, dunkel: d, hell: h, deckel: i === 0 ? 0.08 : 0 });
  }
  if (o.moos) {
    const m = F(o.moos), md = F(o.moos).multiplyScalar(0.55);
    zottel(n, z, { y0: 1.12, r0: 0.34, y1: 0.72, r1: 0.62, k: 8, sz: 0.7, cz0: 0.2, cz1: 0.12, dunkel: md, hell: m, deckel: 0.05 });
  }
  k.rumpf = teil(n, k.huefte, 0, 0.06, 0);

  n = new Netz();
  n.form(knolle(1), d, matrix(0, 0.05, 0, 0, 0, 0, 0.23, 0.28, 0.25));
  zottel(n, z, { y0: 0.26, r0: 0.2, y1: -0.02, r1: 0.29, k: 9, sz: 0.95, cz0: -0.02, cz1: -0.05, dunkel: d, hell: h });
  zottel(n, z, { y0: 0.42, r0: 0.05, y1: 0.2, r1: 0.23, k: 8, sz: 0.95, cz0: -0.05, cz1: -0.03, dunkel: d, hell: h, deckel: 0.05 });
  zottel(n, z, { y0: 0.02, r0: 0.24, y1: -0.34, r1: 0.3, k: 9, sz: 0.8, cz0: -0.06, cz1: -0.05, dunkel: d, hell: h });
  n.form(knolle(1), haut, matrix(0, 0.03, 0.16, 0, 0, 0, 0.18, 0.18, 0.12));
  n.form(knolle(1), (x, y) => (y < -0.3 ? hautD : haut), matrix(0, -0.09, 0.22, 0, 0, 0, 0.14, 0.085, 0.1));
  n.form(knolle(0), hautD, matrix(0, -0.015, 0.285, 0, 0, 0, 0.062, 0.042, 0.045));
  n.form(kasten(0.36, 0.075, 0.12), d, matrix(0, 0.115, 0.235, 0.25, 0, 0));
  const braue = F(o.fell[0]).multiplyScalar(0.4);
  n.form(kasten(0.17, 0.06, 0.1), braue, matrix(-0.095, 0.128, 0.275, 0.2, 0, -0.42));
  n.form(kasten(0.17, 0.06, 0.1), braue, matrix(0.095, 0.128, 0.275, 0.2, 0, 0.42));
  n.form(kasten(0.17, 0.03, 0.05), F('#3a0f12'), matrix(0, -0.165, 0.25));
  for (const [x, l] of [[-0.075, 0.05], [-0.05, 0.095], [-0.018, 0.045], [0.018, 0.045], [0.05, 0.095], [0.075, 0.05]]) n.form(new T.ConeGeometry(0.014, l, 4), F('#e9dcb8'), matrix(x, -0.15 - l / 2, 0.298 - Math.abs(x) * 0.35, Math.PI, 0, 0));
  k.kopf = teil(n, k.rumpf, 0, 1.12, 0.36);

  n = new Netz();
  n.form(knolle(1), hautD, matrix(0, -0.02, 0.1, 0, 0, 0, 0.125, 0.045, 0.1));
  n.form(kasten(0.17, 0.03, 0.12), F('#4a0d12'), matrix(0, 0.012, 0.1));
  for (const [x, l] of [[-0.062, 0.075], [-0.03, 0.04], [0, 0.04], [0.03, 0.04], [0.062, 0.075]]) n.form(new T.ConeGeometry(0.013, l, 4), F('#e9dcb8'), matrix(x, 0.02 + l / 2, 0.175 - Math.abs(x) * 0.35));
  zottel(n, z, { y0: 0, r0: 0.12, y1: -0.2, r1: 0.12, k: 6, sz: 0.7, cz0: 0.08, cz1: 0.12, dunkel: d, hell: h });
  k.kiefer = teil(n, k.kopf, 0, -0.17, 0.12);

  const auge = new T.MeshBasicMaterial({ color: o.auge });
  k.augen = [];
  for (const x of [-0.075, 0.075]) {
    const a = new T.Mesh(new T.SphereGeometry(0.027, 8, 6), auge); a.position.set(x, 0.05, 0.268); k.kopf.add(a); k.augen.push(a);
    const p = new T.Mesh(new T.SphereGeometry(0.013, 6, 5), new T.MeshBasicMaterial({ color: '#150a05' })); p.position.set(x, 0.05, 0.287); p.scale.set(0.42, 1.25, 1); k.kopf.add(p);
  }

  for (const s of [-1, 1]) {
    const q = s < 0 ? 'L' : 'R';
    n = new Netz(); fellGlied(n, z, 0.6, [0.2, 0.2, 0.17, 0.15], d, h);
    k['arm' + q] = teil(n, k.rumpf, s * 0.52, 0.86, 0.14);
    n = new Netz(); fellGlied(n, z, 0.56, [0.15, 0.17, 0.16, 0.11], d, h);
    k['elle' + q] = teil(n, k['arm' + q], 0, -0.58, 0);
    n = new Netz();
    n.form(kasten(0.1, 0.18, 0.16), hautD, matrix(0, -0.08, 0));
    for (let i = 0; i < 4; i++) n.form(kasten(0.05, 0.17, 0.036), haut, matrix(-s * 0.015, -0.23, -0.06 + i * 0.041, 0, 0, s * 0.14)), n.form(new T.ConeGeometry(0.017, 0.1, 4), F('#17100d'), matrix(-s * 0.032, -0.355, -0.06 + i * 0.041, Math.PI, 0, s * 0.14));
    n.form(kasten(0.045, 0.12, 0.04), haut, matrix(-s * 0.03, -0.1, 0.1, -0.7, 0, 0));
    k['hand' + q] = teil(n, k['elle' + q], 0, -0.52, 0);

    n = new Netz(); fellGlied(n, z, 0.58, [0.24, 0.25, 0.21, 0.17], d, h);
    k['bein' + q] = teil(n, k.huefte, s * 0.2, -0.04, 0);
    n = new Netz(); fellGlied(n, z, 0.5, [0.17, 0.19, 0.18, 0.15], d, h);
    k['wade' + q] = teil(n, k['bein' + q], 0, -0.56, 0);
    n = new Netz();
    n.form(kasten(0.2, 0.11, 0.46), haut, matrix(0, -0.03, 0.1));
    zottel(n, z, { y0: 0.1, r0: 0.12, y1: 0.0, r1: 0.16, k: 6, sz: 1.3, cz0: 0.02, dunkel: d, hell: h });
    for (let i = 0; i < 5; i++) n.form(knolle(0), hautD, matrix(-s * 0.08 + s * i * 0.04, -0.04, 0.35 - i * 0.018, 0, 0, 0, i === 0 ? 0.045 : 0.032));
    k['fuss' + q] = teil(n, k['wade' + q], 0, -0.5, 0);
  }
  k.teile = teile;
  k.stand = { phase: 0, laerm: 0, bruell: 0, sitz: 0, wurf: 0, pack: 0, fress: 0 };
  return k;
}

/* Setzt die Haltung. v = Tempo, blick = Kopfdrehung zum Spieler (rad), z = Zustände 0..1 */
function bewegeBestie(k, zeit, dt, v, blick, nick) {
  const s = k.stand, gehen = glatt(0, 0.6, v), rennen = glatt(3.6, 7, v);
  const p = s.phase, sitz = s.sitz, br = s.bruell, wu = s.wurf, fr = s.fress, pk = s.pack;
  const amp = gehen * misch(0.52, 0.92, rennen), atem = Math.sin(zeit * 1.7) * 0.025;
  for (const [q, w] of [['L', p], ['R', p + Math.PI]]) {
    const vor = Math.sin(w), heb = Math.max(0, Math.cos(w));
    k['bein' + q].rotation.x = misch(-vor * amp - heb * 0.25 * gehen - 0.06, -1.42, sitz);
    k['bein' + q].rotation.z = (q === 'L' ? -1 : 1) * 0.22 * sitz;
    k['wade' + q].rotation.x = misch(0.18 + heb * misch(0.75, 1.35, rennen) * gehen, 0.42, sitz);
    k['fuss' + q].rotation.x = misch(-0.12 + vor * amp * 0.4 - heb * 0.25 * gehen, -0.2, sitz);
    const seite = q === 'L' ? 1 : -1, wurfArm = q === 'R' ? wu : 0;
    let ax = vor * amp * 0.95 - 0.12 + atem, az = -seite * (0.1 + 0.05 * rennen), el = -0.28 - Math.max(0, -vor) * 0.5 * amp - rennen * 0.5;
    ax = misch(ax, -2.5 + Math.sin(zeit * 19) * 0.05, br); az = misch(az, -seite * 0.62, br); el = misch(el, -0.55, br);
    ax = misch(ax, -2.9, wurfArm); el = misch(el, -0.7, wurfArm);
    ax = misch(ax, -1.05 + Math.sin(zeit * 6 + (q === 'L' ? 0 : 2)) * 0.22, fr); el = misch(el, -1.5, fr);
    ax = misch(ax, -1.5 + Math.sin(zeit * 31) * 0.06, pk); az = misch(az, -seite * 0.5, pk); el = misch(el, -0.35, pk);
    ax = misch(ax, 0.1, sitz); az = misch(az, -seite * 0.2, sitz); el = misch(el, -0.25, sitz);
    k['arm' + q].rotation.set(ax, 0, az);
    k['elle' + q].rotation.x = el;
    k['hand' + q].rotation.x = -0.1;
  }
  const hub = Math.abs(Math.cos(p)) * 0.06 * gehen * (1 + rennen);
  k.koerper.position.y = (misch(hub - 0.05 * gehen - fr * 0.1, -0.98 + atem * 0.3, sitz)) * k.koerper.scale.y;
  k.huefte.rotation.set(0, Math.sin(p) * 0.14 * gehen, Math.cos(p) * 0.05 * gehen);
  k.rumpf.rotation.set(misch(0.2 + rennen * 0.36 + atem + fr * 0.35 - br * 0.42 - wu * 0.25, 0.34 + atem, sitz), -Math.sin(p) * 0.24 * gehen + wu * 0.35, 0);
  const b = klemm(blick, -1.35, 1.35);
  k.rumpf.rotation.x = misch(k.rumpf.rotation.x, 0.42, pk);
  k.kopf.rotation.set(pk > 0.02 ? misch(-0.16, -0.36 + Math.sin(zeit * 37) * 0.05, pk) : misch(-0.16 - rennen * 0.28 + nick - br * 0.35 + fr * 0.3, 0.55 + atem, sitz), misch(b, 0.2, sitz), misch(b * -0.12, 0.22, sitz));
  k.kiefer.rotation.x = br * (0.62 + Math.sin(zeit * 23) * 0.06) + fr * (0.2 + Math.sin(zeit * 11) * 0.18) + sitz * 0.12 + pk * (0.85 + Math.sin(zeit * 29) * 0.09);
  for (const a of k.augen) a.scale.y = sitz > 0.6 ? 0.12 : (Math.sin(zeit * 0.9) > 0.985 ? 0.1 : 1);
}

/* ---------- Tiere ---------- */

function baueHirsch() {
  const f = F('#9a663b'), hell = F('#d8b58a'), d = F('#5f3c22'), st = stoff(), teile = [], g = new T.Group();
  const n = new Netz();
  n.form(knolle(1), (x, y) => (y < -0.45 ? hell : f), matrix(0, 1.05, 0, 0, 0, 0, 0.27, 0.3, 0.62));
  n.form(walze(0.11, 0.2, 0.75, 7), f, matrix(0, 1.45, 0.62, 0.55, 0, 0));
  n.form(knolle(1), f, matrix(0, 1.82, 0.88, 0.2, 0, 0, 0.12, 0.13, 0.2));
  n.form(knolle(0), d, matrix(0, 1.76, 1.08, 0, 0, 0, 0.055));
  n.form(knolle(0), hell, matrix(0, 1.2, -0.62, 0, 0, 0, 0.1, 0.15, 0.09));
  for (const s of [-1, 1]) {
    n.form(new T.ConeGeometry(0.06, 0.24, 4), f, matrix(s * 0.17, 1.94, 0.8, 0, 0, -s * 1.1));
    n.form(walze(0.018, 0.03, 0.55, 5), F('#c9b48a'), matrix(s * 0.17, 2.2, 0.76, -0.2, 0, -s * 0.45));
    n.form(walze(0.012, 0.022, 0.32, 5), F('#c9b48a'), matrix(s * 0.24, 2.3, 0.88, 0.8, 0, -s * 0.2));
    n.form(walze(0.012, 0.02, 0.3, 5), F('#c9b48a'), matrix(s * 0.33, 2.5, 0.72, -0.3, 0, s * 0.1));
  }
  const m = new T.Mesh(n.bau(), st); m.userData.stoff = st; teile.push(m); g.add(m);
  const beine = [];
  for (const [x, zz] of [[-0.14, 0.42], [0.14, 0.42], [-0.14, -0.42], [0.14, -0.42]]) {
    const b = new Netz();
    b.form(walze(0.075, 0.035, 0.95, 5), (a, y) => (y < -0.3 ? d : f), matrix(0, -0.46, 0));
    const bm = new T.Mesh(b.bau(), st); bm.position.set(x, 0.94, zz); bm.userData.stoff = st; teile.push(bm); beine.push(bm); g.add(bm);
  }
  return { wurzel: g, teile, beine, art: 'hirsch', hoehe: 1.9, radius: 0.6 };
}

function baueHase() {
  const f = F('#9b8570'), hell = F('#e8dccb'), st = stoff(), n = new Netz(), g = new T.Group();
  n.form(knolle(1), f, matrix(0, 0.18, 0, 0, 0, 0, 0.13, 0.15, 0.2));
  n.form(knolle(1), f, matrix(0, 0.32, 0.17, 0, 0, 0, 0.09, 0.09, 0.1));
  n.form(knolle(0), hell, matrix(0, 0.2, -0.2, 0, 0, 0, 0.06));
  for (const s of [-1, 1]) n.form(new T.ConeGeometry(0.03, 0.24, 4), f, matrix(s * 0.045, 0.49, 0.13, -0.25, 0, -s * 0.12));
  const m = new T.Mesh(n.bau(), st); m.userData.stoff = st; g.add(m);
  return { wurzel: g, teile: [m], beine: [], art: 'hase', hoehe: 0.5, radius: 0.3 };
}

function baueKraehe() {
  const g = new T.Group(), c = F('#17181c'), k = new Netz();
  k.form(new T.ConeGeometry(0.1, 0.55, 5), c, matrix(0, 0, 0, Math.PI / 2, 0, 0));
  const st = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  g.add(new T.Mesh(k.bau(), st));
  g.userData.fluegel = [-1, 1].map(s => {
    const n = new Netz(); n.dreieck([0, 0, 0.16], [0, 0, -0.16], [s * 0.55, 0.02, -0.12], c);
    const m = new T.Mesh(n.bau(), st); g.add(m); return m;
  });
  return g;
}

/* ---------- Ausrüstung ---------- */

function baueGewehr(aermel = '#4c5a3a', hand = '#c8752f') {
  const g = new T.Group(), n = new Netz(), holz = F('#8a5430'), holzD = F('#5c361e'), stahl = F('#59626a'), stahlH = F('#97a3ab'), schwarz = F('#23262a');
  const hf = (x, y) => (y > 0 ? holz : holzD);
  n.form(kasten(0.07, 0.09, 0.42), hf, matrix(0, -0.025, -0.1));
  n.form(kasten(0.062, 0.13, 0.32), hf, matrix(0, -0.07, 0.26, 0.22, 0, 0));
  n.form(kasten(0.066, 0.17, 0.03), schwarz, matrix(0, -0.105, 0.42, 0.22, 0, 0));
  n.form(kasten(0.05, 0.13, 0.06), hf, matrix(0, -0.12, 0.09, -0.4, 0, 0));
  n.form(walze(0.021, 0.021, 0.78, 8), (x) => (x > 0 ? stahlH : stahl), matrix(0, 0.035, -0.52, Math.PI / 2, 0, 0));
  n.form(walze(0.031, 0.031, 0.12, 8), schwarz, matrix(0, 0.035, -0.9, Math.PI / 2, 0, 0));
  n.form(walze(0.027, 0.027, 0.3, 8), stahl, matrix(0, -0.02, -0.42, Math.PI / 2, 0, 0));
  n.form(walze(0.029, 0.029, 0.26, 9), schwarz, matrix(0, 0.12, -0.08, Math.PI / 2, 0, 0));
  n.form(walze(0.042, 0.032, 0.09, 9), schwarz, matrix(0, 0.12, -0.25, -Math.PI / 2, 0, 0));
  n.form(walze(0.032, 0.038, 0.06, 9), schwarz, matrix(0, 0.12, 0.08, -Math.PI / 2, 0, 0));
  for (const z of [-0.15, 0.0]) n.form(kasten(0.02, 0.06, 0.03), stahl, matrix(0, 0.08, z));
  n.form(kasten(0.05, 0.018, 0.018), stahlH, matrix(0.05, 0.03, 0.05));
  n.form(knolle(0), stahlH, matrix(0.085, 0.03, 0.05, 0, 0, 0, 0.02));
  const hs = F(hand), hsD = F(hand).multiplyScalar(0.68), arm = F(aermel);
  n.form(knolle(1), (x, y) => (y > 0 ? hs : hsD), matrix(0.005, -0.075, -0.3, 0, 0, 0, 0.06, 0.05, 0.075));
  n.form(walze(0.05, 0.075, 0.42, 7), arm, matrix(-0.12, -0.2, -0.16, 0.9, 0, -0.75));
  n.form(knolle(1), (x, y) => (y > 0 ? hs : hsD), matrix(0.012, -0.11, 0.11, 0, 0, 0, 0.055, 0.06, 0.06));
  n.form(walze(0.05, 0.08, 0.44, 7), arm, matrix(0.08, -0.22, 0.3, 1.0, 0, 0.35));
  const m = new T.Mesh(n.bau(), stoff());
  const p = new Netz();
  p.form(walze(0.012, 0.012, 0.1, 6), F('#dfe6ea'), matrix(0, 0.035, 0.02, Math.PI / 2, 0, 0));
  p.form(new T.ConeGeometry(0.026, 0.05, 6), F('#ff6a1f'), matrix(0, 0.035, 0.08, -Math.PI / 2, 0, 0));
  const pf = new T.Mesh(p.bau(), stoff());
  g.add(m, pf); g.userData.pfeil = pf;
  return g;
}

function bauePfeil() {
  const n = new Netz();
  n.form(walze(0.012, 0.012, 0.22, 5), F('#dfe6ea'), matrix(0, 0, 0.05, Math.PI / 2, 0, 0));
  n.form(new T.ConeGeometry(0.05, 0.13, 6), F('#ff6a1f'), matrix(0, 0, -0.1, Math.PI / 2, 0, 0));
  n.form(walze(0.005, 0.005, 0.1, 4), F('#ffffff'), matrix(0, 0, 0.2, Math.PI / 2, 0, 0));
  return new T.Mesh(n.bau(), leuchtstoff());
}

function baueFalle() {
  const n = new Netz(), seil = F('#d9c08a'), h = F('#6b4226');
  for (let i = -3; i <= 3; i++) {
    const l = 2 * Math.sqrt(1.7 * 1.7 - (i * 0.45) ** 2);
    n.form(kasten(l, 0.02, 0.03), seil, matrix(0, 0.05, i * 0.45));
    n.form(kasten(0.03, 0.02, l), seil, matrix(i * 0.45, 0.055, 0));
  }
  for (let i = 0; i < 6; i++) n.form(walze(0.03, 0.05, 0.42, 5), h, matrix(Math.cos(i * 1.05) * 1.7, 0.14, Math.sin(i * 1.05) * 1.7));
  n.form(new T.TorusGeometry(1.7, 0.03, 4, 18), seil, matrix(0, 0.08, 0, Math.PI / 2, 0, 0));
  return new T.Mesh(n.bau(), stoff());
}

function baueNetzUeber() {
  const g = new T.ConeGeometry(1.05, 2.7, 12, 7, true).translate(0, 1.3, 0);
  return new T.Mesh(g, new T.MeshBasicMaterial({ color: '#e2cb95', wireframe: true }));
}

function baueKoeder() {
  const n = new Netz();
  n.form(walze(0.34, 0.24, 0.26, 9), F('#a87a45'), matrix(0, 0.13, 0));
  n.form(new T.TorusGeometry(0.34, 0.035, 5, 10), F('#7a5429'), matrix(0, 0.26, 0, Math.PI / 2, 0, 0));
  for (const [x, z, f] of [[-0.14, 0.05, '#c8322b'], [0.12, 0.12, '#d8512e'], [0.05, -0.14, '#a9271f'], [-0.08, -0.16, '#e0a030']]) n.form(knolle(1), F(f), matrix(x, 0.32, z, 0, 0, 0, 0.11));
  n.form(knolle(1), F('#9fb3bd'), matrix(0.02, 0.4, 0.02, 0, 0.5, 0.5, 0.3, 0.075, 0.1));
  n.form(new T.ConeGeometry(0.1, 0.14, 4), F('#7f939d'), matrix(0.26, 0.54, -0.13, 0, 0.5, 2.1));
  return new T.Mesh(n.bau(), stoff());
}

function baueSpur(art, f) {
  const n = new Netz(), z = wuerfel(5);
  if (art === 'haar') {
    n.form(walze(0.03, 0.06, 1.1, 5), F('#5a3a22'), matrix(0, 0.5, 0, 0, 0, 0.25));
    n.form(walze(0.02, 0.03, 0.6, 5), F('#5a3a22'), matrix(-0.05, 0.85, 0, 0, 0, -0.9));
    for (let i = 0; i < 4; i++) zottel(n, z, { y0: 0.98 - i * 0.05, r0: 0.03, y1: 0.55 - i * 0.05, r1: 0.12, k: 5, cx: 0.12 - i * 0.12, dunkel: F(f[0]), hell: F(f[1]) });
  } else if (art === 'nest') {
    for (let i = 0; i < 26; i++) {
      const a = i * 0.7 + z() * 0.3, r = 0.7 + z() * 0.25;
      n.form(walze(0.025, 0.035, 1.1, 4), F(i % 3 ? '#7a5a35' : '#4f6b3a'), matrix(Math.cos(a) * r, 0.08 + z() * 0.22, Math.sin(a) * r, Math.PI / 2, 0, a + z() * 0.4));
    }
  } else {
    n.form(knolle(1), F('#8fa5b0'), matrix(0, 0.1, 0.1, 0, 0, 0, 0.12, 0.1, 0.2));
    for (let i = 0; i < 5; i++) n.form(kasten(0.2 - i * 0.02, 0.02, 0.02), F('#f0ead8'), matrix(0, 0.1, -0.12 - i * 0.07));
    n.form(kasten(0.02, 0.02, 0.5), F('#f0ead8'), matrix(0, 0.1, -0.3));
    n.form(new T.ConeGeometry(0.12, 0.16, 4), F('#7f939d'), matrix(0, 0.1, -0.58, Math.PI / 2, 0, 0));
    n.form(knolle(0), F('#c8322b'), matrix(0.35, 0.09, 0.2, 0, 0, 0, 0.1));
  }
  return new T.Mesh(n.bau(), stoff({ side: T.DoubleSide }));
}
