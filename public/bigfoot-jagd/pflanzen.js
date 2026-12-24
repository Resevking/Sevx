'use strict';
/* Bigfoot-Jagd – Pflanzen: Tannen, Laubbäume, Büsche, Farne und Gras.
   Äste, Nadeln und Blätter sind gezeichnete Bilder mit Durchsicht, gespannt auf flache Karten. Die Farbe kommt vom Revier,
   das Bild bringt nur Hell und Dunkel. Alles entsteht im Code, es gibt keine Bilddateien. */

/* ---------- Ein Bild mit allen Pflanzenteilen ----------
   links oben Tannenast (von links am Stamm nach rechts zur Spitze), rechts oben Rinde,
   links unten Laubbüschel, rechts unten ein Farnwedel und ein Grasbüschel (beide wachsen von unten nach oben) */
const PG = 1024, PF = PG / 2;
const FELD = { ast: [0.004, 0.004, 0.496, 0.496], astUnten: [0.004, 0.25, 0.496, 0.496], rinde: [0.508, 0.008, 0.992, 0.492], laub: [0.004, 0.504, 0.496, 0.996], farn: [0.504, 0.504, 0.746, 0.996], gras: [0.754, 0.504, 0.996, 0.996] };
let pflanzenBild = null;
function pflanzenTextur() {
  if (pflanzenBild) return pflanzenBild;
  const c = document.createElement('canvas'); c.width = c.height = PG; const x = c.getContext('2d', { willReadFrequently: true }), z = wuerfel(77);
  const grau = (l, a = 1) => `rgba(${l | 0},${l | 0},${l | 0},${a})`, strich = (x0, y0, x1, y1) => { x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  const feld = (fx, fy, b, h, male) => { x.save(); x.beginPath(); x.rect(fx, fy, b, h); x.clip(); x.lineCap = 'round'; male(); x.restore(); };

  /* Tannenast: eine Achse, davon gehen Zweige schräg nach vorn ab, an jedem sitzen dicht die Nadeln */
  feld(0, 0, PF, PF, () => {
    const zweig = (x0, y0, w, l, dick) => {
      const x1 = x0 + Math.cos(w) * l, y1 = y0 + Math.sin(w) * l, n = Math.floor(l / 1.5);
      x.strokeStyle = grau(84 + z() * 30); x.lineWidth = dick * 1.9; strich(x0, y0, x1, y1);
      for (let i = 0; i < n; i++) {
        const t = i / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
        for (const s of [-1, 1]) { const a = w + s * (0.42 + z() * 0.6), nl = dick * 4.6 * (0.65 + z() * 0.7) * (1 - t * 0.25); x.strokeStyle = grau(105 + z() * 150); x.lineWidth = 0.9 + z() * 0.9; strich(px, py, px + Math.cos(a) * nl, py + Math.sin(a) * nl); }
      }
      x.strokeStyle = grau(62); x.lineWidth = dick; strich(x0, y0, x1, y1);
    };
    const L = 490, mitte = PF / 2;
    for (let i = 0; i < 15; i++) {
      const t = 0.05 + (i / 15) * 0.9, px = 6 + L * t, len = (188 * (1 - t) + 34) * (0.85 + z() * 0.3);
      for (const s of [-1, 1]) {
        const w = s * (0.95 + z() * 0.28 - t * 0.35); zweig(px, mitte, w, len, 3);
        if (len > 60) for (let k = 1; k <= 3; k++) { const q = k / 4 + z() * 0.1; for (const d of [-0.7, 0.7]) zweig(px + Math.cos(w) * len * q, mitte + Math.sin(w) * len * q, w + d * (0.8 + z() * 0.4), len * (0.36 - q * 0.14), 2.1); }
      }
    }
    zweig(6, mitte, 0, L, 3.6);
  });

  /* Rinde: senkrechte Furchen, helle Leisten, ein paar Risse. Passt an allen Rändern an sich selbst. */
  { const b = document.createElement('canvas'); b.width = b.height = PF; const y = b.getContext('2d'); y.fillStyle = grau(150); y.fillRect(0, 0, PF, PF); y.lineCap = 'round';
    for (let i = 0; i < 520; i++) {
      const hell = z() < 0.42, l = 26 + z() * 150, kr = (z() - 0.5) * 18, ende = (z() - 0.5) * 7; y.strokeStyle = hell ? grau(222, 0.22 + z() * 0.3) : grau(34, 0.3 + z() * 0.42); y.lineWidth = hell ? 2 + z() * 5 : 2 + z() * 9;
      kachelnd(y, PF, z() * PF, z() * PF, l, () => { y.beginPath(); y.moveTo(0, -l / 2); y.quadraticCurveTo(kr, 0, ende, l / 2); y.stroke(); });
    }
    for (let i = 0; i < 110; i++) { const l = 6 + z() * 22, h = (z() - 0.5) * 5; y.strokeStyle = grau(28, 0.3 + z() * 0.3); y.lineWidth = 1 + z() * 2.4; kachelnd(y, PF, z() * PF, z() * PF, l, () => { y.beginPath(); y.moveTo(-l / 2, 0); y.lineTo(l / 2, h); y.stroke(); }); }
    x.drawImage(b, PF, 0); }

  /* Laubbüschel: ein dunkler Kern, darüber viele einzelne Blätter, zum Rand hin heller */
  feld(0, PF, PF, PF, () => {
    const cx = PF / 2, cy = PF * 1.5;
    for (let i = 0; i < 30; i++) { const a = z() * TAU, r = z() * 125; x.fillStyle = grau(62 + z() * 34); x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 38 + z() * 46, 0, TAU); x.fill(); }
    for (let i = 0; i < 1100; i++) {
      const a = z() * TAU, r = Math.sqrt(z()) * 232, l = 8 + z() * 8, hell = 100 + z() * 155 * (0.45 + (0.55 * r) / 226);
      x.save(); x.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.rotate(z() * TAU); x.fillStyle = grau(hell);
      x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -l * 0.64, l, 0); x.quadraticCurveTo(0, l * 0.64, -l, 0); x.fill();
      x.strokeStyle = grau(hell * 0.58, 0.85); x.lineWidth = 1; strich(-l, 0, l, 0); x.restore();
    }
  });

  /* Farnwedel: eine Rippe, links und rechts gefiederte Blättchen, in der Mitte am längsten */
  feld(PF, PF, PF / 2, PF, () => {
    const fx = PF * 1.25, unten = PG - 6, hoch = PF - 16;
    for (let i = 0; i < 36; i++) {
      const t = i / 36, py = unten - 12 - t * (hoch - 18), len = 110 * Math.sin(Math.min(1, t * 1.2 + 0.14) * Math.PI) ** 0.7 * (1 - t * 0.3) + 6;
      for (const s of [-1, 1]) {
        const hell = 118 + z() * 120; x.save(); x.translate(fx, py); x.scale(s, 1); x.rotate(-0.3 - t * 0.5); x.fillStyle = grau(hell);
        x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(len * 0.45, -8.5, len, 0); x.quadraticCurveTo(len * 0.45, 8.5, 0, 0); x.fill();
        x.strokeStyle = grau(Math.min(255, hell + 18)); x.lineWidth = 2.2; for (let q = 6; q < len - 3; q += 6) { const h = 7.5 * (1 - q / len) + 2.5; strich(q, 0, q + 3.5, -h); strich(q, 0, q + 3.5, h); }
        x.restore();
      }
    }
    x.strokeStyle = grau(76); x.lineWidth = 3; strich(fx, unten, fx, unten - hoch);
  });

  /* Grasbüschel: gebogene Halme, unten dunkel, oben hell */
  feld(PF * 1.5, PF, PF / 2, PF, () => {
    const gx = PF * 1.5;
    for (let i = 0; i < 80; i++) {
      const bx = gx + 26 + z() * 204, h = (0.3 + z() * 0.66) * 496, neig = (z() - 0.5) * 130, br = 2.6 + z() * 3.4, hell = 112 + z() * 130;
      const g = x.createLinearGradient(0, PG, 0, PG - h); g.addColorStop(0, grau(hell * 0.5)); g.addColorStop(1, grau(hell)); x.fillStyle = g;
      x.beginPath(); x.moveTo(bx - br, PG); x.quadraticCurveTo(bx - br * 0.4 + neig * 0.3, PG - h * 0.6, bx + neig, PG - h); x.quadraticCurveTo(bx + br * 0.6 + neig * 0.35, PG - h * 0.55, bx + br, PG); x.fill();
    }
  });

  /* Wo nichts gemalt ist, steht trotzdem ein mittleres Grau: So bekommen die Ränder keinen schwarzen Saum */
  const d = x.getImageData(0, 0, PG, PG).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 10) { d[i] = d[i + 1] = d[i + 2] = 128; d[i + 3] = 0; }
  const t = new T.DataTexture(new Uint8Array(d.buffer.slice(0)), PG, PG, T.RGBAFormat); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  c.width = c.height = 0; return (pflanzenBild = t);
}

/* ---------- Sammelt Karten und Röhren mit Bildausschnitt, Richtung und Farbe ---------- */
const _pa = new T.Vector3(), _pb = new T.Vector3(), _pc = new T.Vector3();
const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const einheit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
class Laubwerk {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  ecke(p, n, u, v, f) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(f.r, f.g, f.b); return this.p.length / 3 - 1; }
  /* Karte längs: innen (am Stamm) liegt links im Bild, außen rechts. iL/iR = innen links und rechts, aR/aL = außen. */
  karte(iL, iR, aR, aL, nI, nA, [u0, v0, u1, v1], fI, fA) { const a = this.ecke(iL, nI, u0, v0, fI), b = this.ecke(iR, nI, u0, v1, fI), c = this.ecke(aR, nA, u1, v1, fA), d = this.ecke(aL, nA, u1, v0, fA); this.i.push(a, b, c, a, c, d); }
  /* Karte hoch: unten im Bild ist unten. uL/uR = unten links und rechts, oR/oL = oben. */
  hoch(uL, uR, oR, oL, nU, nO, [u0, v0, u1, v1], fU, fO) { const a = this.ecke(uL, nU, u0, v1, fU), b = this.ecke(uR, nU, u1, v1, fU), c = this.ecke(oR, nO, u1, v0, fO), d = this.ecke(oL, nO, u0, v0, fO); this.i.push(a, b, c, a, c, d); }
  /* Stamm oder Ast: Röhre von p0 (Halbmesser r0) nach p1 (r1) mit k Seiten, darauf die Rinde */
  rohr(p0, p1, r0, r1, k, f0, f1 = f0) {
    const d = _pa.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).normalize(), e1 = _pb.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), e2 = _pc.copy(d).cross(e1), [u0, v0, u1, v1] = FELD.rinde, start = this.p.length / 3;
    for (let j = 0; j <= k; j++) {
      const a = (j / k) * TAU, c = Math.cos(a), s = Math.sin(a), n = [e1.x * c + e2.x * s, e1.y * c + e2.y * s, e1.z * c + e2.z * s], u = u0 + (j / k) * (u1 - u0);
      this.ecke(plus(p0, n, r0), n, u, v1, f0); this.ecke(plus(p1, n, r1), n, u, v0, f1);
    }
    for (let j = 0; j < k; j++) { const a = start + j * 2; this.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  bau() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g;
  }
}
/* Das Bild ist im Schnitt nur halb so hell wie Weiß: Die Farben werden entsprechend angehoben */
const HELLER = 1.5, heller = (f, k = HELLER) => F(f).multiplyScalar(k);

/* Stoff für alles mit Blättern: Durchsicht, wo nichts gemalt ist, und von beiden Seiten gleich hell */
function blattStoff(o = {}) {
  const m = new T.MeshLambertMaterial({ map: pflanzenTextur(), vertexColors: true, alphaTest: 0.32, side: T.DoubleSide, ...o });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 geometryNormal = normal;'); };
  m.customProgramCacheKey = () => 'blatt';
  return m;
}
/* Damit Blätter im Lampenlicht keinen Schatten als ganze Karte werfen */
let blattTiefe = null;
const blattSchatten = () => (blattTiefe ||= new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: pflanzenTextur(), alphaTest: 0.32, side: T.DoubleSide }));

/* ---------- Tanne: Stamm, dunkler Kern und Astkränze. Jeder Ast ist ein Kreuz aus einer liegenden und einer hängenden Karte. ---------- */
/* fern = die einfache Fassung für Bäume weit hinten: wenige große Karten, die denselben Umriss geben */
function baueTanne(z, f, fein = true, fern = false) {
  const n = new Laubwerk(), stamm = heller(f.stamm, 1.7), hoch = 10.3, kr = z() * 6;
  const mitte = y => [Math.sin(y * 0.24 + kr) * 0.14 * klemm(y / hoch, 0, 1), y, Math.cos(y * 0.2 + kr) * 0.1 * klemm(y / hoch, 0, 1)], dick = y => 0.4 * Math.max(0, 1 - y / (hoch + 0.5)) ** 0.9 + 0.03;
  const ST = fern ? 3 : 6; for (let i = 0; i < ST; i++) { const y0 = -0.35 + (i / ST) * (hoch + 0.3), y1 = -0.35 + ((i + 1) / ST) * (hoch + 0.3); n.rohr(mitte(y0), mitte(y1), dick(Math.max(y0, 0)) * (i ? 1 : 1.3), dick(y1), fern ? 5 : fein ? 8 : 6, i ? stamm : stamm.clone().multiplyScalar(0.8), stamm); }
  /* Der Kern hält den Baum auch von weitem dicht */
  { const kf = heller(FM(f.innen, f.unten, 0.3), 1.25), [u0, v0, u1, v1] = FELD.rinde, K = fern ? 6 : 7, kr0 = fern ? 1.25 : 0.8, spitze = mitte(hoch - 0.5);
    for (let j = 0; j < K; j++) { const a0 = (j / K) * TAU, a1 = ((j + 1) / K) * TAU, p0 = [Math.cos(a0) * kr0, 2.2, Math.sin(a0) * kr0], p1 = [Math.cos(a1) * kr0, 2.2, Math.sin(a1) * kr0];
      const a = n.ecke(p0, einheit([p0[0], 0.5, p0[2]]), u0, v1, kf), b = n.ecke(p1, einheit([p1[0], 0.5, p1[2]]), u1, v1, kf), c = n.ecke(spitze, [0, 1, 0], (u0 + u1) / 2, v0, kf); n.i.push(a, b, c); } }
  const W = fern ? 6 : fein ? 11 : 8, innen = FM(f.innen, f.unten, 0.2);
  for (let i = 0; i < W; i++) {
    const t = i / (W - 1), y = 2.05 + t * (hoch - 3) + (z() - 0.5) * 0.2, L = (2.6 * (1 - t) ** 0.8 + 0.45) * (0.9 + z() * 0.2) * (fern ? 1.12 : 1) * (i ? 1 : 0.86), N = fern ? 4 : t > 0.82 ? 4 : fein ? 6 : 5, dreh = z() * TAU, m = mitte(y);
    for (let j = 0; j < N; j++) {
      const a = dreh + (j / N) * TAU + (z() - 0.5) * 0.5, l = L * (0.8 + z() * 0.36), haeng = 0.08 + (1 - t) * 0.24 + (z() - 0.5) * 0.14, ca = Math.cos(a), sa = Math.sin(a), ch = Math.cos(haeng), sh = Math.sin(haeng);
      const aus = [ca * ch, -sh, sa * ch], runter = [-ca * sh, -ch, -sa * sh], roll = (z() - 0.5) * 1.1, cr = Math.cos(roll), sr = Math.sin(roll), seit = [-sa * cr + runter[0] * sr, runter[1] * sr, ca * cr + runter[2] * sr];
      const p0 = plus(m, aus, 0.04), p1 = plus(p0, aus, l), b = l * 0.5, nI = einheit([ca * 0.3, 0.95, sa * 0.3]), nA = einheit([ca * 0.8, 0.6, sa * 0.8]);
      const fI = heller(FM(innen, f.unten, (1 - t) * 0.5)), fA = heller(FM(f.rand, f.licht, klemm(0.12 + t * 0.5 + z() * 0.3, 0, 1)));
      /* Der Ast steigt erst leicht an und hängt dann durch: zwei Karten hintereinander */
      const [u0, v0, u1, v1] = FELD.ast, um = (u0 + u1) / 2, pm = plus(plus(p0, aus, l * 0.5), [0, 1, 0], l * (0.05 + z() * 0.07)), fM = fI.clone().lerp(fA, 0.5), nM = einheit(plus(nI, nA));
      if (fern || t > 0.6) { n.karte(plus(p0, seit, -b), plus(p0, seit, b), plus(p1, seit, b), plus(p1, seit, -b), nI, nA, FELD.ast, fI, fA); if (fern) continue; }
      else { n.karte(plus(p0, seit, -b), plus(p0, seit, b), plus(pm, seit, b), plus(pm, seit, -b), nI, nM, [u0, v0, um, v1], fI, fM); n.karte(plus(pm, seit, -b), plus(pm, seit, b), plus(p1, seit, b), plus(p1, seit, -b), nM, nA, [um, v0, u1, v1], fM, fA); }
      /* Hängende Zweige nur weiter oben, damit unter dem Baum der Blick frei bleibt */
      if (i > 1 && j % 2 === i % 2) n.karte(p0, plus(p0, runter, b * 0.6), plus(p1, runter, b * 0.45), p1, nI, nA, FELD.astUnten, fI, fA.clone().multiplyScalar(0.86));
    }
  }
  /* Die Spitze: zwei aufrechte Karten über Kreuz */
  { const p0 = mitte(hoch - 1.7), p1 = plus(mitte(hoch), [0, 0.45, 0]), fI = heller(f.rand), fA = heller(f.licht);
    for (const q of [kr, kr + Math.PI / 2]) { const s = [Math.cos(q) * 0.62, 0, Math.sin(q) * 0.62]; n.karte(plus(p0, s, -1), plus(p0, s), plus(p1, s), plus(p1, s, -1), [0, 1, 0], [0, 1, 0], FELD.ast, fI, fA); } }
  return n.bau();
}

/* Ein Büschel aus Blattkarten rund um einen Punkt. Die Karten stehen quer zur Richtung nach außen und sind leicht verdreht. */
function blattBall(n, z, [bx, by, bz, r], anzahl, mitte, f, gr = 1) {
  for (let i = 0; i < anzahl; i++) {
    const a = z() * TAU, yy = -0.35 + z() * 1.35, q = Math.sqrt(Math.max(0, 1 - Math.min(1, yy * yy))), d = [Math.cos(a) * q, Math.min(yy, 1), Math.sin(a) * q], p = [bx + d[0] * r * 0.72, by + d[1] * r * 0.62, bz + d[2] * r * 0.72];
    const blick = einheit([d[0] + (z() - 0.5) * 0.9, d[1] + (z() - 0.5) * 0.9, d[2] + (z() - 0.5) * 0.9]), e1 = einheit([blick[2], (z() - 0.5) * 0.6, -blick[0] + 0.001]), e2 = einheit([blick[1] * e1[2] - blick[2] * e1[1], blick[2] * e1[0] - blick[0] * e1[2], blick[0] * e1[1] - blick[1] * e1[0]]);
    const s = r * (0.78 + z() * 0.42) * gr, nrm = einheit([p[0] - mitte[0], p[1] - mitte[1] + 0.6, p[2] - mitte[2]]), hell = klemm(d[1] * 0.5 + 0.42 + z() * 0.3, 0, 1), fa = heller(FM(f.innen, f.licht, hell * 0.75)), fb = heller(FM(f.innen, f.licht, hell));
    n.hoch(plus(plus(p, e1, -s), e2, -s), plus(plus(p, e1, s), e2, -s), plus(plus(p, e1, s), e2, s), plus(plus(p, e1, -s), e2, s), nrm, nrm, FELD.laub, fa, fb);
  }
}
/* Laubbaum: heller Stamm mit dunklen Flecken, drei Äste, eine Krone aus Blattbüscheln */
function baueLaub(z, f, fein = true, fern = false) {
  const n = new Laubwerk(), stamm = heller(FM(f.stamm, f.fleck, 0.12), 1.7), ast = heller(FM(f.stamm, f.fleck, 0.45), 1.6);
  const k = fern ? 5 : 7; n.rohr([0, -0.35, 0], [0.04, 2.3, 0.03], 0.31, 0.21, k, stamm.clone().multiplyScalar(0.8), stamm); n.rohr([0.04, 2.3, 0.03], [0.02, 4.7, -0.02], 0.21, 0.11, k, stamm, ast);
  const ballen = [[0, 5.9, 0, 1.6], [1.15, 4.9, 0.3, 1.2], [-1.1, 5.2, -0.3, 1.25], [0.1, 4.8, 1.0, 1.05], [-0.1, 5.1, -1.1, 1.05]];
  if (!fern) for (const [x, y, zz] of ballen.slice(1, 4)) n.rohr([0.03, 3.2 + z() * 0.9, 0], [x * 0.85, y - 0.2, zz * 0.85], 0.1, 0.04, 5, ast);
  if (!fern) n.rohr([0.02, 4.7, -0.02], [0, 6.2, 0], 0.11, 0.03, 5, ast);
  for (const b of ballen) blattBall(n, z, b, fern ? 3 : fein ? 8 : 5, [0, 5.2, 0], f, fern ? 1.3 : 1);
  return n.bau();
}
/* Busch: niedrige Büschel dicht am Boden */
function baueBusch(z, f, fein = true) {
  const n = new Laubwerk();
  for (const b of [[0, 0.5, 0, 0.78], [0.6, 0.36, 0.2, 0.55], [-0.5, 0.36, -0.25, 0.6], [0, 0.3, 0.6, 0.5]]) blattBall(n, z, b, fein ? 5 : 3, [0, 0, 0], f, 1.15);
  return n.bau();
}
/* Grasbüschel: drei Karten über Kreuz. Sie zeigen nach oben, damit sie so hell sind wie der Boden darunter. */
function baueGras(z, f) {
  const n = new Laubwerk(), unten = heller(f.unten, 1.5), oben = heller(FM(f.licht, f.unten, 0.35), 1.25), auf = [0, 1, 0];
  for (let i = 0; i < 2; i++) { const a = (i / 2) * Math.PI + z() * 0.5, b = 0.32 + z() * 0.1, h = 0.3 + z() * 0.12, s = [Math.cos(a) * b, 0, Math.sin(a) * b], kipp = [(z() - 0.5) * 0.16, h, (z() - 0.5) * 0.16];
    n.hoch(plus([0, -0.05, 0], s, -1), plus([0, -0.05, 0], s), plus(kipp, s), plus(kipp, s, -1), auf, auf, FELD.gras, unten, oben); }
  return n.bau();
}
/* Farn: sieben Wedel, die steil aufsteigen und sich dann nach außen neigen */
function baueFarn(z, f) {
  const n = new Laubwerk(), unten = heller(f.unten, 1.35), oben = heller(f.licht, 1.3), [u0, v0, u1, v1] = FELD.farn, vm = (v0 + v1) / 2;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + z() * 0.7, l = 0.7 + z() * 0.45, b = 0.2, ca = Math.cos(a), sa = Math.sin(a), s = [-sa * b, 0, ca * b], aus = 0.5 + z() * 0.35, p0 = [ca * 0.04, -0.03, sa * 0.04], p1 = [ca * l * 0.3 * aus, l * 0.62, sa * l * 0.3 * aus], p2 = [ca * l * aus, l * (0.68 + (z() - 0.5) * 0.2), sa * l * aus], nrm = einheit([ca * 0.45, 1, sa * 0.45]);
    const e = [n.ecke(plus(p0, s, -0.5), nrm, u0, v1, unten), n.ecke(plus(p0, s, 0.5), nrm, u1, v1, unten), n.ecke(plus(p1, s, -1), nrm, u0, vm, oben), n.ecke(plus(p1, s), nrm, u1, vm, oben), n.ecke(plus(p2, s, -1), nrm, u0, v0, oben), n.ecke(plus(p2, s), nrm, u1, v0, oben)];
    n.i.push(e[0], e[1], e[3], e[0], e[3], e[2], e[2], e[3], e[5], e[2], e[5], e[4]);
  }
  return n.bau();
}
