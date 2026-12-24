'use strict';
/* Bigfoot-Jagd – Pflanzen: Tannen, Laubbäume, Büsche, Farne, Gras und was am Waldboden liegt.
   Äste, Nadeln und Blätter sind gezeichnete Bilder mit Durchsicht, gespannt auf flache Karten. Die Farbe kommt vom Revier,
   das Bild bringt nur Hell und Dunkel. Alles entsteht im Code, es gibt keine Bilddateien. */

/* ---------- Ein Bild mit allen Pflanzenteilen: acht Felder in zwei Reihen ----------
   oben:  Tannenast von oben (links am Stamm, rechts die Spitze) | Rinde | Tannenast von der Seite mit hängenden Zweigen | Streu vom Waldboden
   unten: Laubbüschel | Farnwedel und Grasbüschel (wachsen von unten nach oben) | lange Halme | frei */
const PF = 512, PB = PF * 4, PH = PF * 2;
const feldUV = (sp, zl, x0 = 0, y0 = 0, x1 = 1, y1 = 1) => [(sp + x0) / 4 + 0.002, (zl + y0) / 2 + 0.003, (sp + x1) / 4 - 0.002, (zl + y1) / 2 - 0.003];
const FELD = { ast: feldUV(0, 0), rinde: feldUV(1, 0), zweig: feldUV(2, 0, 0, 0.14, 1, 1), streu: feldUV(3, 0), laub: feldUV(0, 1), farn: feldUV(1, 1, 0, 0, 0.5, 1), gras: feldUV(1, 1, 0.5, 0, 1, 1), halme: feldUV(2, 1) };
let pflanzenBild = null;
function pflanzenTextur() {
  if (pflanzenBild) return pflanzenBild;
  const c = document.createElement('canvas'); c.width = PB; c.height = PH; const x = c.getContext('2d', { willReadFrequently: true }), z = wuerfel(77);
  const grau = (l, a = 1) => `rgba(${l | 0},${l | 0},${l | 0},${a})`, strich = (x0, y0, x1, y1) => { x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); };
  /* In einem Feld wird gemalt, als wäre es allein: 512 mal 512, nichts läuft über den Rand */
  const feld = (sp, zl, male) => { x.save(); x.translate(sp * PF, zl * PF); x.beginPath(); x.rect(0, 0, PF, PF); x.clip(); x.lineCap = 'round'; male(); x.restore(); };
  /* Ein Zweig mit Nadeln links und rechts. hell0 bis hell1: wie hell die Nadeln am Anfang und am Ende sind. */
  const zweig = (x0, y0, w, l, dick, hell0 = 105, hell1 = 255, bogen = 0) => {
    const n = Math.max(2, Math.floor(l / 1.5)); let px = x0, py = y0, a = w;
    x.strokeStyle = grau(78 + z() * 26); x.lineWidth = dick * 1.9; x.beginPath(); x.moveTo(x0, y0);
    const punkte = []; for (let i = 0; i < n; i++) { a += bogen / n; px += Math.cos(a) * 1.5; py += Math.sin(a) * 1.5; punkte.push([px, py, a]); x.lineTo(px, py); } x.stroke();
    punkte.forEach(([qx, qy, qa], i) => { const t = i / n, hell = misch(hell0, hell1, t); for (const s of [-1, 1]) { const na = qa + s * (0.42 + z() * 0.6), nl = dick * 4.6 * (0.65 + z() * 0.7) * (1 - t * 0.25); x.strokeStyle = grau(hell * (0.72 + z() * 0.28)); x.lineWidth = 0.9 + z() * 0.9; strich(qx, qy, qx + Math.cos(na) * nl, qy + Math.sin(na) * nl); } });
    x.strokeStyle = grau(58); x.lineWidth = dick; x.beginPath(); x.moveTo(x0, y0); for (const q of punkte) x.lineTo(q[0], q[1]); x.stroke();
  };

  /* Tannenast von oben: eine Achse, davon gehen Zweige schräg nach vorn ab */
  feld(0, 0, () => {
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

  /* Tannenast von der Seite: der Ast hängt leicht durch, darunter ein dichter Vorhang aus Zweigen, obenauf nur kurze Triebe */
  feld(2, 0, () => {
    const ax = t => 4 + t * 498, ay = t => 150 + t * 34 + Math.sin(t * Math.PI) * 26;
    for (let i = 0; i < 78; i++) {
      const t = 0.02 + (i / 78) * 0.96, lang = Math.min(486 - ay(t), (60 + 250 * Math.sin(Math.min(1, t * 1.12 + 0.1) * Math.PI) ** 0.75) * (0.5 + z() * 0.55));
      zweig(ax(t), ay(t), Math.PI / 2 - 0.1 + (z() - 0.5) * 0.5, lang, 2.4, 95, 245, (z() - 0.5) * 0.5);
    }
    for (let i = 0; i < 30; i++) { const t = 0.04 + z() * 0.92; zweig(ax(t), ay(t), -Math.PI / 2 + 0.25 + (z() - 0.5) * 0.9, 16 + z() * 46, 2.2, 150, 255); }
    x.strokeStyle = grau(52); x.lineWidth = 5; x.beginPath(); x.moveTo(ax(0), ay(0)); for (let t = 0.05; t <= 1; t += 0.05) x.lineTo(ax(t), ay(t)); x.stroke();
  });

  /* Streu: Nadeln, Ästchen, welke Blätter und ein paar Zapfen, locker verstreut. Liegt flach auf dem Waldboden. */
  feld(3, 0, () => {
    for (let i = 0; i < 900; i++) { const px = 20 + z() * 472, py = 20 + z() * 472, a = z() * TAU, l = 5 + z() * 9, d = Math.hypot(px - 256, py - 256) / 256; if (z() < d * d) continue; x.strokeStyle = grau(90 + z() * 150); x.lineWidth = 0.9 + z() * 0.8; strich(px, py, px + Math.cos(a) * l, py + Math.sin(a) * l); }
    for (let i = 0; i < 46; i++) { const px = 40 + z() * 432, py = 40 + z() * 432, a = z() * TAU, l = 22 + z() * 60; x.strokeStyle = grau(60 + z() * 60); x.lineWidth = 1.6 + z() * 2.4; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + (z() - 0.5) * 14, py + Math.sin(a) * l * 0.5 + (z() - 0.5) * 14, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }
    for (let i = 0; i < 70; i++) { const l = 9 + z() * 9, hell = 120 + z() * 120; x.save(); x.translate(40 + z() * 432, 40 + z() * 432); x.rotate(z() * TAU); x.fillStyle = grau(hell); x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -l * 0.66, l, 0); x.quadraticCurveTo(0, l * 0.66, -l, 0); x.fill(); x.strokeStyle = grau(hell * 0.55); x.lineWidth = 1; strich(-l, 0, l, 0); x.restore(); }
    for (let i = 0; i < 7; i++) { x.save(); x.translate(70 + z() * 372, 70 + z() * 372); x.rotate(z() * TAU); for (let k = 0; k < 7; k++) { x.fillStyle = grau(k % 2 ? 150 : 96); x.beginPath(); x.ellipse(k * 3.6 - 12, 0, 4.4, 7.5 - Math.abs(k - 3) * 1.1, 0, 0, TAU); x.fill(); } x.restore(); }
  });

  /* Laubbüschel: ein dunkler Kern, darüber viele einzelne Blätter, zum Rand hin heller */
  feld(0, 1, () => {
    const cx = PF / 2, cy = PF / 2;
    for (let i = 0; i < 30; i++) { const a = z() * TAU, r = z() * 125; x.fillStyle = grau(62 + z() * 34); x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 38 + z() * 46, 0, TAU); x.fill(); }
    for (let i = 0; i < 1100; i++) {
      const a = z() * TAU, r = Math.sqrt(z()) * 232, l = 8 + z() * 8, hell = 100 + z() * 155 * (0.45 + (0.55 * r) / 226);
      x.save(); x.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.rotate(z() * TAU); x.fillStyle = grau(hell);
      x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(0, -l * 0.64, l, 0); x.quadraticCurveTo(0, l * 0.64, -l, 0); x.fill();
      x.strokeStyle = grau(hell * 0.58, 0.85); x.lineWidth = 1; strich(-l, 0, l, 0); x.restore();
    }
  });

  /* Farnwedel (linke Hälfte) und Grasbüschel (rechte Hälfte) */
  feld(1, 1, () => {
    const fx = PF / 4, unten = PF - 6, hoch = PF - 16;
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
    x.beginPath(); x.rect(PF / 2, 0, PF / 2, PF); x.clip();
    for (let i = 0; i < 80; i++) {
      const bx = PF / 2 + 26 + z() * 204, h = (0.3 + z() * 0.66) * 496, neig = (z() - 0.5) * 130, br = 2.6 + z() * 3.4, hell = 112 + z() * 130;
      const g = x.createLinearGradient(0, PF, 0, PF - h); g.addColorStop(0, grau(hell * 0.5)); g.addColorStop(1, grau(hell)); x.fillStyle = g;
      x.beginPath(); x.moveTo(bx - br, PF); x.quadraticCurveTo(bx - br * 0.4 + neig * 0.3, PF - h * 0.6, bx + neig, PF - h); x.quadraticCurveTo(bx + br * 0.6 + neig * 0.35, PF - h * 0.55, bx + br, PF); x.fill();
    }
  });

  /* Lange Halme für die Wiese direkt vor den Füßen: viele dünne, dazu ein paar mit Rispen */
  feld(2, 1, () => {
    for (let i = 0; i < 150; i++) {
      const bx = 14 + z() * 484, h = (0.25 + z() * z() * 0.72) * 500, neig = (z() - 0.5) * 110, br = 1.6 + z() * 2.6, hell = 105 + z() * 140;
      const g = x.createLinearGradient(0, PF, 0, PF - h); g.addColorStop(0, grau(hell * 0.45)); g.addColorStop(1, grau(hell)); x.fillStyle = g;
      x.beginPath(); x.moveTo(bx - br, PF); x.quadraticCurveTo(bx - br * 0.4 + neig * 0.3, PF - h * 0.6, bx + neig, PF - h); x.quadraticCurveTo(bx + br * 0.6 + neig * 0.35, PF - h * 0.55, bx + br, PF); x.fill();
      if (h > 360 && z() < 0.5) for (let k = 0; k < 9; k++) { x.fillStyle = grau(hell + 10); x.beginPath(); x.ellipse(bx + neig * (1 - k * 0.012) + (k % 2 ? 3 : -3), PF - h + k * 7, 2.4, 4.2, k % 2 ? 0.5 : -0.5, 0, TAU); x.fill(); }
    }
  });

  /* Wo nichts gemalt ist, steht trotzdem ein mittleres Grau: So bekommen die Ränder keinen schwarzen Saum */
  const d = x.getImageData(0, 0, PB, PH).data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 10) { d[i] = d[i + 1] = d[i + 2] = 128; d[i + 3] = 0; }
  const t = new T.DataTexture(new Uint8Array(d.buffer.slice(0)), PB, PH, T.RGBAFormat); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  c.width = c.height = 0; return (pflanzenBild = t);
}

/* ---------- Sammelt Karten und Röhren mit Bildausschnitt, Richtung und Farbe ---------- */
const _pa = new T.Vector3(), _pb = new T.Vector3(), _pc = new T.Vector3();
const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const einheit = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
class Laubwerk {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  ecke(p, n, u, v, f) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(f.r, f.g, f.b); return this.p.length / 3 - 1; }
  /* Karte längs: innen (am Stamm) liegt links im Bild, außen rechts. iL/iR = innen oben und unten im Bild, aR/aL = außen. */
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

/* Stoff für alles mit Blättern: Durchsicht, wo nichts gemalt ist, und von beiden Seiten gleich hell.
   relief: Im Licht der Lampe treten Rinde und Nadeln plastisch hervor (kostet etwas Kraft, darum nur auf starken Geräten). */
function blattStoff(o = {}, relief = false) {
  const bild = pflanzenTextur(), m = new T.MeshLambertMaterial({ map: bild, vertexColors: true, alphaTest: 0.32, side: T.DoubleSide, ...(relief ? { bumpMap: bild, bumpScale: 0.035 } : {}), ...o });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 geometryNormal = normal;'); };
  m.customProgramCacheKey = () => 'blatt' + relief;
  return m;
}
/* Damit Blätter im Lampenlicht keinen Schatten als ganze Karte werfen */
let blattTiefe = null;
const blattSchatten = () => (blattTiefe ||= new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: pflanzenTextur(), alphaTest: 0.32, side: T.DoubleSide }));

/* ---------- Tanne ----------
   Die Äste sitzen in einer Schraube rund um den Stamm, unten lang und hängend, oben kurz und aufstrebend.
   Jeder Ast ist ein Kreuz aus zwei Karten: eine steht aufrecht (Ast von der Seite, mit hängenden Zweigen), eine liegt (Ast von oben).
   fern = die einfache Fassung für Bäume weit hinten. */
function baueTanne(z, f, fein = true, fern = false) {
  const n = new Laubwerk(), stamm = heller(f.stamm, 1.7), hoch = 10.3, kr = z() * 6;
  const mitte = y => [Math.sin(y * 0.24 + kr) * 0.14 * klemm(y / hoch, 0, 1), y, Math.cos(y * 0.2 + kr) * 0.1 * klemm(y / hoch, 0, 1)], dick = y => 0.4 * Math.max(0, 1 - y / (hoch + 0.5)) ** 0.9 + 0.03;
  /* Stamm: unten breit auslaufend wie mit Wurzeln, nach oben dünner und leicht gebogen */
  const seiten = fern ? 5 : fein ? 9 : 6; n.rohr([0, -0.4, 0], [0, 0.55, 0], dick(0) * 1.75, dick(0.55) * 1.08, seiten, stamm.clone().multiplyScalar(0.72), stamm);
  const ST = fern ? 3 : 6; for (let i = 0; i < ST; i++) { const y0 = 0.55 + (i / ST) * (hoch - 0.3), y1 = 0.55 + ((i + 1) / ST) * (hoch - 0.3); n.rohr(mitte(y0), mitte(y1), dick(y0) * (i ? 1 : 1.08), dick(y1), seiten, stamm); }
  /* Abgestorbene Aststummel unter der Krone */
  if (!fern) for (let i = 0; i < 4; i++) { const a = z() * TAU, y = 1.6 + z() * 0.9, l = 0.2 + z() * 0.35, m = mitte(y); n.rohr(plus(m, [Math.cos(a), 0, Math.sin(a)], dick(y) * 0.8), plus(m, [Math.cos(a), -0.25, Math.sin(a)], dick(y) + l), 0.032, 0.012, 4, stamm.clone().multiplyScalar(0.7)); }
  /* Ein dunkler Kern, damit man nicht durch den Baum hindurchsieht */
  { const kf = heller(FM(f.innen, f.unten, 0.3), 1.2), [u0, v0, u1, v1] = FELD.rinde, K = fern ? 6 : 7, kr0 = fern ? 1.2 : 0.62, spitze = mitte(hoch - 0.6);
    for (let j = 0; j < K; j++) { const a0 = (j / K) * TAU, a1 = ((j + 1) / K) * TAU, p0 = [Math.cos(a0) * kr0, 2.7, Math.sin(a0) * kr0], p1 = [Math.cos(a1) * kr0, 2.7, Math.sin(a1) * kr0];
      const a = n.ecke(p0, einheit([p0[0], 0.5, p0[2]]), u0, v1, kf), b = n.ecke(p1, einheit([p1[0], 0.5, p1[2]]), u1, v1, kf), c = n.ecke(spitze, [0, 1, 0], (u0 + u1) / 2, v0, kf); n.i.push(a, b, c); } }
  const N = fern ? 26 : fein ? 82 : 46, innen = FM(f.innen, f.unten, 0.25), auf = [0, 1, 0];
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), y = 2.5 + t ** 0.94 * (hoch - 3.2) + (z() - 0.5) * 0.12, a = i * 2.39996 + (z() - 0.5) * 0.7, l = (2.75 * (1 - t) ** 0.82 + 0.38) * (0.78 + z() * 0.4) * (fern ? 1.3 : 1) * (t < 0.06 ? 0.8 : 1);
    /* unten hängen die Äste, ganz oben streben sie zur Spitze */
    const haeng = 0.1 + (1 - t) * 0.24 - glatt(0.82, 1, t) * 0.75 + (z() - 0.5) * 0.16, ca = Math.cos(a), sa = Math.sin(a), ch = Math.cos(haeng), sh = Math.sin(haeng), m = mitte(y);
    const aus = [ca * ch, -sh, sa * ch], p0 = plus(m, aus, 0.03), p1 = plus(p0, aus, l), hell = 0.86 + z() * 0.28, nI = einheit([ca * 0.35, 0.94, sa * 0.35]), nA = einheit([ca * 0.8, 0.6, sa * 0.8]);
    const fI = heller(FM(innen, f.unten, (1 - t) * 0.45)).multiplyScalar(hell), fA = heller(FM(f.rand, f.licht, klemm(0.1 + t * 0.5 + z() * 0.3, 0, 1))).multiplyScalar(hell);
    /* aufrecht: Der Ast liegt im Bild im oberen Drittel, darunter hängen die Zweige. Ganz unten am Baum sind sie kürzer, damit der Stamm frei bleibt. */
    const h = l * 0.6 * (t < 0.12 ? 0.6 : 1), oben = h * 0.2, unten = h * 0.8;
    n.karte(plus(p0, auf, oben), plus(p0, auf, -unten), plus(p1, auf, -unten), plus(p1, auf, oben), nI, nA, FELD.zweig, fI, fA.clone().multiplyScalar(0.9));
    if (fern) continue;
    /* liegend: derselbe Ast von oben, etwas um seine Achse gekippt */
    const runter = [-ca * sh, -ch, -sa * sh], roll = (z() - 0.5) * 0.9, cr = Math.cos(roll), sr = Math.sin(roll), seit = [-sa * cr + runter[0] * sr, runter[1] * sr, ca * cr + runter[2] * sr], b = l * 0.46;
    n.karte(plus(p0, seit, -b), plus(p0, seit, b), plus(p1, seit, b), plus(p1, seit, -b), nI, nA, FELD.ast, fI, fA);
  }
  /* Die Spitze: zwei aufrechte Karten über Kreuz */
  { const p0 = mitte(hoch - 1.5), p1 = plus(mitte(hoch), [0, 0.5, 0]), fI = heller(f.rand), fA = heller(f.licht);
    for (const q of [kr, kr + Math.PI / 2]) { const s = [Math.cos(q) * 0.5, 0, Math.sin(q) * 0.5]; n.karte(plus(p0, s, -1), plus(p0, s), plus(p1, s), plus(p1, s, -1), auf, auf, FELD.ast, fI, fA); } }
  return n.bau();
}

/* Ein Büschel aus Blattkarten rund um einen Punkt. Die Karten stehen quer zur Richtung nach außen und sind leicht verdreht. */
function blattBall(n, z, [bx, by, bz, r], anzahl, mitte, f, gr = 1) {
  for (let i = 0; i < anzahl; i++) {
    const a = z() * TAU, yy = -0.4 + z() * 1.4, q = Math.sqrt(Math.max(0, 1 - Math.min(1, yy * yy))), d = [Math.cos(a) * q, Math.min(yy, 1), Math.sin(a) * q], weit = 0.45 + z() * 0.45, p = [bx + d[0] * r * weit, by + d[1] * r * weit * 0.85, bz + d[2] * r * weit];
    const blick = einheit([d[0] + (z() - 0.5) * 1.1, d[1] + (z() - 0.5) * 1.1, d[2] + (z() - 0.5) * 1.1]), e1 = einheit([blick[2], (z() - 0.5) * 0.6, -blick[0] + 0.001]), e2 = einheit([blick[1] * e1[2] - blick[2] * e1[1], blick[2] * e1[0] - blick[0] * e1[2], blick[0] * e1[1] - blick[1] * e1[0]]);
    /* innen dunkel, außen und oben hell: so wirkt die Krone rund */
    const s = r * (0.5 + z() * 0.3) * gr, nrm = einheit([p[0] - mitte[0], p[1] - mitte[1] + 0.6, p[2] - mitte[2]]), hell = klemm(d[1] * 0.45 + weit * 0.55 + z() * 0.25 - 0.1, 0, 1), fa = heller(FM(f.innen, f.licht, hell * 0.7)), fb = heller(FM(f.innen, f.licht, hell));
    n.hoch(plus(plus(p, e1, -s), e2, -s), plus(plus(p, e1, s), e2, -s), plus(plus(p, e1, s), e2, s), plus(plus(p, e1, -s), e2, s), nrm, nrm, FELD.laub, fa, fb);
  }
}
/* Laubbaum: heller Stamm mit dunklen Flecken, Äste, die sich gabeln, eine Krone aus vielen kleinen Blattbüscheln */
function baueLaub(z, f, fein = true, fern = false) {
  const n = new Laubwerk(), stamm = heller(FM(f.stamm, f.fleck, 0.12), 1.7), ast = heller(FM(f.stamm, f.fleck, 0.45), 1.6);
  const k = fern ? 5 : 8; n.rohr([0, -0.4, 0], [0, 0.5, 0], 0.46, 0.3, k, stamm.clone().multiplyScalar(0.75), stamm); n.rohr([0, 0.5, 0], [0.04, 2.3, 0.03], 0.3, 0.21, k, stamm); n.rohr([0.04, 2.3, 0.03], [0.02, 4.7, -0.02], 0.21, 0.11, k, stamm, ast);
  const ballen = [[0, 5.9, 0, 1.6], [1.15, 4.9, 0.3, 1.2], [-1.1, 5.2, -0.3, 1.25], [0.1, 4.8, 1.0, 1.05], [-0.1, 5.1, -1.1, 1.05], [0.7, 6.3, -0.6, 0.95], [-0.6, 6.2, 0.7, 0.95]];
  if (!fern) { for (const [x, y, zz] of ballen.slice(1)) { const fuss = [0.03, 2.9 + z() * 1.4, 0], mitte = [x * 0.5, (fuss[1] + y) / 2 + 0.3, zz * 0.5]; n.rohr(fuss, mitte, 0.1, 0.06, 5, ast); n.rohr(mitte, [x * 0.9, y - 0.1, zz * 0.9], 0.06, 0.02, 4, ast); } n.rohr([0.02, 4.7, -0.02], [0, 6.2, 0], 0.11, 0.03, 5, ast); }
  for (const b of fern ? ballen.slice(0, 5) : ballen) blattBall(n, z, b, fern ? 3 : fein ? 12 : 6, [0, 5.3, 0], f, fern ? 1.9 : fein ? 1 : 1.35);
  return n.bau();
}
/* Busch: niedrige Büschel dicht am Boden */
function baueBusch(z, f, fein = true) {
  const n = new Laubwerk();
  for (const b of [[0, 0.5, 0, 0.78], [0.6, 0.36, 0.2, 0.55], [-0.5, 0.36, -0.25, 0.6], [0, 0.3, 0.6, 0.5]]) blattBall(n, z, b, fein ? 7 : 4, [0, 0, 0], f, fein ? 1.3 : 1.7);
  return n.bau();
}
/* Grasbüschel: Karten über Kreuz. Sie zeigen nach oben, damit sie so hell sind wie der Boden darunter. */
function baueGras(z, f, lang = false) {
  const n = new Laubwerk(), unten = heller(f.unten, 1.5), oben = heller(FM(f.licht, f.unten, 0.35), 1.25), auf = [0, 1, 0], N = lang ? 3 : 2;
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI + z() * 0.5, b = (lang ? 0.36 : 0.32) + z() * 0.1, h = (lang ? 0.34 : 0.3) + z() * 0.12, s = [Math.cos(a) * b, 0, Math.sin(a) * b], kipp = [(z() - 0.5) * 0.16, h, (z() - 0.5) * 0.16];
    n.hoch(plus([0, -0.05, 0], s, -1), plus([0, -0.05, 0], s), plus(kipp, s), plus(kipp, s, -1), auf, auf, lang ? FELD.halme : FELD.gras, unten, oben); }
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
/* Streu: eine Karte, die flach am Boden liegt, mit Nadeln, Ästchen und welkem Laub */
function baueStreu(f) {
  const n = new Laubwerk(), a = heller(f.unten, 1.5), b = heller(f.licht, 1.5), auf = [0, 1, 0];
  n.hoch([-0.6, 0.02, 0.6], [0.6, 0.02, 0.6], [0.6, 0.02, -0.6], [-0.6, 0.02, -0.6], auf, auf, FELD.streu, a, b);
  return n.bau();
}
