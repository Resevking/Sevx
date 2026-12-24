'use strict';
/* Bigfoot-Jagd – die besonderen Orte auf den Karten als 3D-Modelle. Wo man anstößt, steht in karten.js (ORTFORM), die Maße müssen passen.
   Jeder Ort schaut nach +z. y = 0 ist der Boden am Ort. */

function baueStumpf(z, f) {
  const n = new Weich(); n.form(walze(0.36, 0.46, 0.62, 9), (x, y) => (y > 0.3 ? F('#d3a468') : F(f.stamm)), matrix(0, 0.28, 0));
  n.form(walze(0.2, 0.2, 0.01, 8), F('#b98a50'), matrix(0.03, 0.597, 0)); for (let i = 0; i < 5; i++) { const a = i * 1.26 + z(); n.form(walze(0.04, 0.15, 0.6, 5), F(f.stamm), matrix(Math.cos(a) * 0.46, 0.08, Math.sin(a) * 0.46, 0, -a, 1.2)); } return n.bau();
}
function baueSchilf(z, f) {
  const n = new Netz(); for (let i = 0; i < 15; i++) {
    const a = z() * TAU, r = Math.sqrt(z()) * 0.75, x = Math.cos(a) * r, y = Math.sin(a) * r, h = 0.9 + z() * 0.9, k = z() * TAU, b = 0.03, lx = (z() - 0.5) * 0.5, lz = (z() - 0.5) * 0.5;
    n.dreieck([x - Math.cos(k) * b, -0.4, y - Math.sin(k) * b], [x + Math.cos(k) * b, -0.4, y + Math.sin(k) * b], [x + lx, h, y + lz], F(f.unten), F(f.unten), F(f.licht));
    if (i % 4 === 0) n.form(walze(0.04, 0.04, 0.26, 5), F('#5a3a22'), matrix(x + lx * 0.9, h, y + lz * 0.9));
  } return n.bau();
}

/* Ein weicher Lichtschein für Laternen, Irrlichter und Augen */
let scheinBild = null;
function schein(farbe, groesse, deck = 0.9) {
  if (!scheinBild) { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.scale(2, 2); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); scheinBild = new T.CanvasTexture(c); }
  /* Jeder Schein hat seine eigene Kopie, sonst nähme das Aufräumen einer Karte der nächsten das Bild weg */
  const s = new T.Sprite(new T.SpriteMaterial({ map: scheinBild.clone(), color: farbe, transparent: true, opacity: deck, blending: T.AdditiveBlending, depthWrite: false })); s.material.map.needsUpdate = true; s.scale.setScalar(groesse); return s;
}

/* Bretterweg oder Brücke in Weltkoordinaten */
function baueSteg(s, grund, revier) {
  const n = new Netz(), z = wuerfel(Math.round(s.ax * 7 + s.az * 13 + 999)), h1 = FM('#7a5636', revier.boden[2], 0.25), h2 = FM('#5e4029', revier.boden[2], 0.25), w = Math.atan2(s.ex, s.ez), anz = Math.round(s.l / 0.34), o = [], hb = s.breite / 2;
  const punkt = (u, v, y) => [s.ax + s.ex * u + s.ez * v, s.ya + (s.yb - s.ya) * (u / s.l) + y, s.az + s.ez * u - s.ex * v];
  for (let i = 0; i < anz; i++) { if (s.breite < 3 && z() < 0.035) continue; const u = (i + 0.5) * (s.l / anz), p = punkt(u, (z() - 0.5) * 0.12, -0.045 + z() * 0.012); n.form(kasten(s.breite + z() * 0.16, 0.07, 0.3), i % 3 ? h1 : h2, matrix(p[0], p[1], p[2], (z() - 0.5) * 0.03, w + (z() - 0.5) * 0.05, 0)); }
  for (const v of s.breite > 5 ? [-hb + 0.3, -1.5, 1.5, hb - 0.3] : [-hb + 0.25, hb - 0.25]) { const p = punkt(s.l / 2, v, -0.17); n.form(kasten(0.14, 0.18, s.l), h2, matrix(p[0], p[1], p[2], Math.atan2(s.ya - s.yb, s.l), w, 0)); }
  for (let u = 0.4; u < s.l; u += 3) for (const v of [-hb + 0.1, hb - 0.1]) {
    const p = punkt(u, v, 0), t = Math.max(0.3, p[1] - grund(p[0], p[2]) + 0.4), oben = s.gel ? 1.05 : 0.22 + z() * 0.25; n.form(walze(0.09, 0.11, t + oben, 6), h2, matrix(p[0], p[1] + (oben - t) / 2, p[2], (z() - 0.5) * 0.05, 0, (z() - 0.5) * 0.05)); o.push([u, v]);
  }
  if (s.gel) for (const v of [-hb + 0.1, hb - 0.1]) for (const y of [0.55, 1]) { const p = punkt(s.l / 2, v, y); n.form(kasten(0.08, 0.1, s.l), h1, matrix(p[0], p[1], p[2], Math.atan2(s.ya - s.yb, s.l), w, 0)); }
  return n.bau();
}

/* ---------- Die Orte ---------- */
function baueOrt(o, w, revier) {
  const n = new Netz(), z = wuerfel(Math.round(Math.abs(o.x * 31 + o.z * 17)) + 5), gruppe = new T.Group();
  const st = revier.stein, holz = F('#7b4a2a'), holz2 = F('#5a3620'), brett = F('#a5794a'), eisen = F('#6d747a'), rost = F('#8a4f2e'), schwarz = F('#14100f'), moos = F(st.oben);
  /* Kasten: Mitte, Größe, Farbe, Drehung */
  const k = (x, y, q, a, b, c, f, ry = 0, rx = 0, rz = 0) => n.form(kasten(a, b, c), typeof f === 'string' ? F(f) : f, matrix(x, y, q, rx, ry, rz));
  /* Rundholz von einem Punkt zum anderen */
  const v1_ = new T.Vector3(), v2_ = new T.Vector3(), q_ = new T.Quaternion(), hoch = new T.Vector3(0, 1, 0);
  const stab = (a, b, r0, r1, f, ecken = 6) => { v1_.set(...a); v2_.set(...b).sub(v1_); const l = v2_.length(); q_.setFromUnitVectors(hoch, v2_.normalize()); const m = new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q_, new T.Vector3(1, 1, 1)); n.form(walze(r1, r0, l, ecken), typeof f === 'string' ? F(f) : f, m); };
  /* Unregelmäßiger Brocken */
  const brocken = (x, y, q, a, b, c, f1 = st.stein, f2 = st.unten, f3 = null, ry = z() * 6) => {
    const g = knolle(1), p = g.attributes.position, merk = {}; for (let i = 0; i < p.count; i++) { const s = merk[[p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join()] ??= 0.82 + z() * 0.32; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s); }
    n.form(g, (vx, vy) => (f3 && vy > 0.42 ? F(f3) : FM(f2, f1, klemm(vy * 0.6 + 0.6, 0, 1))), matrix(x, y, q, 0, ry, 0, a, b, c));
  };
  /* Nadel aus Eis oder Fels: Mitte unten, Halbmesser, Höhe, Neigung */
  const nadel = (x, q, r, h, f1, f2, ecken = 5, neig = 0.1) => { const a = z() * TAU, m = matrix(x, h * 0.46 - 0.4, q, Math.cos(a) * neig, z() * 3, Math.sin(a) * neig); n.form(new T.CylinderGeometry(r * 0.16, r, h, ecken, 3), (vx, vy) => FM(f1, f2, klemm(vy / h + 0.5 + (z() - 0.5) * 0.22, 0, 1)), m); };
  const boden = (x, q) => { const p = w.vonOrt(o, x, q); return w.grund(p[0], p[1]) - o.y; };
  const licht = (x, y, q, farbe, gr, takt, deck = 0.9) => { const s = schein(farbe, gr, deck); s.position.set(x, y, q); gruppe.add(s); w.lichter.push((t, d) => { s.material.opacity = deck * takt(t, d); }); return s; };
  const laterne = (x, y, q) => { k(x, y, q, 0.16, 0.26, 0.16, '#ffd889'); k(x, y + 0.17, q, 0.22, 0.05, 0.22, schwarz); licht(x, y, q, '#ffb04a', 2.2, t => (0.8 + 0.2 * Math.sin(t * 7 + x)) * (Math.sin(t * 1.7 + x * 3) > -0.97 ? 1 : 0.2)); };
  const stapel = (x, q, laenge, unten, reihen, r, ry, laengs) => { for (let i = 0; i < reihen; i++) for (let j = 0; j < unten - i; j++) { const v = (j - (unten - i - 1) / 2) * r * 2.02, y = r + i * r * 1.76, c = Math.cos(ry), e = Math.sin(ry), a = laengs ? [v, laenge / 2] : [laenge / 2, v], b = laengs ? [v, -laenge / 2] : [-laenge / 2, v]; const d = ([m, l]) => [x + m * c + l * e, y, q - m * e + l * c]; const A = d(a), B = d(b), rr = r * (0.88 + z() * 0.14); stab(A, B, rr, rr, z() < 0.5 ? holz : holz2, 8); for (const [P, s] of [[A, 1], [B, -1]]) { const dx = (A[0] - B[0]) / laenge * s, dz = (A[2] - B[2]) / laenge * s; stab([P[0] - dx * 0.02, y, P[2] - dz * 0.02], [P[0] + dx * 0.02, y, P[2] + dz * 0.02], rr * 0.86, rr * 0.86, '#d8ab70', 8); } } };
  const dach = (bx, tz, yu, yo, f1, f2, luecken = 0) => { const l = Math.hypot(tz, yo - yu), a = Math.atan2(yo - yu, tz), nb = Math.round(bx * 2 / 0.5); for (const s of [-1, 1]) for (let i = 0; i < nb; i++) { if (z() < luecken) continue; k(-bx + (i + 0.5) * (bx * 2 / nb), (yu + yo) / 2, s * tz / 2, bx * 2 / nb - 0.03, 0.07, l + 0.25 + z() * 0.15, i % 2 ? f1 : f2, 0, s * a, 0); } };
  const felsF = w.karte.schichten || [st.stein, st.unten];

  switch (o.art) {
    case 'saegewerk': {
      for (const x of [-5.6, 0, 5.6]) for (const q of [-3.6, 3.6]) { stab([x, 0, q], [x, 4, q], 0.2, 0.17, holz2); stab([x, 3.2, q], [x, 4, q * 0.72], 0.08, 0.08, holz); }
      for (const q of [-3.6, 3.6]) k(0, 4, q, 11.8, 0.2, 0.2, holz2); k(0, 5.5, 0, 12.6, 0.2, 0.2, holz2); dach(6.4, 4.4, 3.9, 5.6, F('#6a4a33'), F('#573a28'), 0.13);
      for (const x of [-3, 3]) for (const q of [-0.55, 0.55]) k(x, 0.45, q, 0.2, 0.9, 0.2, holz2); k(0, 0.95, 0, 6.8, 0.16, 1.4, holz);
      n.form(walze(0.95, 0.95, 0.05, 20), F('#aab2b6'), matrix(0.8, 1.2, 0, Math.PI / 2, 0, 0)); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; n.form(new T.ConeGeometry(0.1, 0.2, 3), F('#c9d0d3'), matrix(0.8 + Math.cos(a) * 1.0, 1.2 + Math.sin(a) * 1.0, 0, 0, 0, a - 0.9, 1, 1, 0.35)); } n.form(walze(0.16, 0.16, 0.2, 8), eisen, matrix(0.8, 1.2, 0, Math.PI / 2, 0, 0));
      stab([-3.2, 1.38, 0], [0, 1.38, 0], 0.33, 0.33, holz2, 8); stapel(-1, -8.6, 8.2, 4, 3, 0.38, 0.04, false); stapel(-10.6, 1.4, 7, 4, 3, 0.37, 0.1, true);
      for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) if (i < 6 || j < 2) k(3 + (z() - 0.5) * 0.15, 0.1 + i * 0.19, 8.2 + (j - 1.5) * 0.52, 7 + z() * 0.3, 0.12, 0.46, z() < 0.5 ? brett : '#8f6539', -0.06);
      for (let i = 0; i < 9; i++) n.form(knolle(0), F('#c99b5e'), matrix(1 + z() * 2.6, 0.02, z() * 2.4 - 1.2, 0, z() * 3, 0, 0.7 + z() * 0.5, 0.14, 0.6)); laterne(5.6, 2.6, 3.36); break;
    }
    case 'hochsitz': {
      for (const x of [-1, 1]) for (const q of [-1, 1]) stab([x * 1.3, 0, q * 1.3], [x * 0.95, 4, q * 0.95], 0.13, 0.11, holz2); for (const y of [1.4, 2.8]) for (const s of [-1, 1]) { k(0, y, s * (1.25 - y * 0.07), 2.4, 0.1, 0.1, holz); k(s * (1.25 - y * 0.07), y, 0, 0.1, 0.1, 2.4, holz); }
      k(0, 4.05, 0, 2.7, 0.14, 2.7, brett); for (const s of [-1, 1]) { k(0, 4.7, s * 1.22, 2.5, 1.2, 0.08, s < 0 ? holz : brett); k(s * 1.22, 4.7, 0, 0.08, 1.2, 2.5, holz); for (const q of [-1.2, 1.2]) stab([s * 1.2, 4, q], [s * 1.2, 6.2, q], 0.07, 0.07, holz2); }
      k(0, 6.3, 0, 3.1, 0.1, 3.1, '#4d3b30', 0, 0.13); for (const s of [-1, 1]) stab([s * 0.32, 0, 2.6], [s * 0.32, 4.2, 1.35], 0.06, 0.06, holz2); for (let i = 1; i < 10; i++) stab([-0.36, i * 0.42, 2.6 - i * 0.125], [0.36, i * 0.42, 2.6 - i * 0.125], 0.045, 0.045, brett); break;
    }
    case 'baumriese': {
      n.form(new T.CylinderGeometry(0.85, 1.2, 22, 11, 9), (x, y) => (x > 0.55 ? FM(st.oben, '#000000', z() * 0.2) : FM(revier.tanne.stamm, '#a07a55', z() * 0.35)), matrix(0, 1.05, 0, 0, 0, -Math.PI / 2));
      n.form(walze(0.82, 0.82, 0.05, 11), F('#c99b5e'), matrix(11, 1.05, 0, 0, 0, Math.PI / 2)); for (let i = 0; i < 9; i++) { const x = -5 + i * 1.7, a = (z() - 0.5) * 2.4, l = 0.8 + z() * 2; stab([x, 1.05 + Math.cos(a) * 0.9, Math.sin(a) * 0.9], [x + 0.5, 1.05 + Math.cos(a) * (0.9 + l), Math.sin(a) * (0.9 + l)], 0.17, 0.05, holz2, 5); }
      for (let i = 0; i < 17; i++) { const a = i / 17 * TAU, l = 1.8 + z() * 0.9; stab([-11.3, 1.3, 0], [-11.9 - z() * 0.7, 1.7 + Math.sin(a) * l, Math.cos(a) * l], 0.3, 0.05, i % 2 ? holz2 : F(revier.boden[2]), 5); } n.form(knolle(1), F(revier.boden[2]), matrix(-11.4, 1.5, 0, 0, 0, 0, 0.6, 1.9, 1.9)); break;
    }
    case 'baerenstein': brocken(0, 1.2, 0, 4.7, 2.5, 4.4, st.stein, st.unten, null, 0.4); brocken(-0.7, 3.4, -0.5, 3.6, 2.1, 3.3, st.stein, st.unten, st.oben, 1.1); brocken(0.6, 5.1, -0.8, 2.2, 1.6, 2, st.stein, st.unten, st.oben, 2); brocken(2.7, 3.1, 0.8, 1.7, 1.5, 1.9, st.stein, st.unten, st.oben); brocken(5, 0.7, -3, 1.7, 1.5, 1.6, st.stein, st.unten, st.oben); brocken(-4.6, 0.8, 3.6, 2, 1.7, 1.9, st.stein, st.unten, st.oben); for (let i = 0; i < 4; i++) k(-0.9 + i * 0.5, 1.7 - i * 0.1, 4.15 - Math.abs(i - 1.5) * 0.14, 0.12, 1.5, 0.3, '#2c2420', 0, -0.22, 0.22); break;
    case 'kahlschlag': for (const [x, q, ry] of [[6, -5, 0.7], [-9, 8, 2.1]]) { const y0 = boden(x, q), vor = n.p.length; stapel(x, q, 7, 3, 2, 0.4, ry, false); for (let i = vor + 1; i < n.p.length; i += 3) n.p[i] += y0; } { const y = boden(0, 0); n.form(walze(0.5, 0.6, 0.7, 10), (x, v) => (v > 0.3 ? F('#d3a468') : holz2), matrix(0, y + 0.3, 0)); stab([0.1, y + 0.75, 0], [0.75, y + 1.35, 0.2], 0.035, 0.035, brett, 5); k(0.08, y + 0.76, 0, 0.3, 0.2, 0.06, eisen, 0.3, 0, 0.7); } break;
    case 'teich': { const y = boden(-3, -16); k(-3, y + 0.45, -16, 2, 0.1, 0.5, brett); for (const x of [-3.8, -2.2]) k(x, y + 0.2, -16, 0.16, 0.45, 0.4, holz2); stab([-4.6, boden(-4.6, -14.6), -14.6], [-3, y + 2.6, -10.6], 0.04, 0.015, brett, 5); stab([-3, y + 2.6, -10.6], [-2.9, y - 0.2, -10.4], 0.008, 0.008, '#e8e8e0', 3); laterne(-1.6, y + 0.65, -16); break; }
    case 'bootshaus': {
      const bx = 6.8, bz = 3.6, c = Math.cos(0.5), e = Math.sin(0.5), d = (lx, y, lz, a, b, t, f, rz = 0) => k(bx + lx * c + lz * e, y, bz - lx * e + lz * c, a, b, t, f, 0.5, 0, rz);
      for (const q of [-1, 1]) d(q * 0.6, 0.5, 0, 0.08, 0.5, 3.4, '#8c3b2c', q * -0.28); d(0, 0.24, 0, 0.9, 0.08, 3.6, holz2); for (const q of [-0.8, 0.9]) d(0, 0.6, q, 1.2, 0.07, 0.3, brett);
      stab([-3.6, 0, 3.6], [-3.6, 2.3, 3.6], 0.07, 0.06, holz2); laterne(-3.6, 2.4, 3.6); stab([3.2, 0, 4.6], [3.9, 2.4, 4.3], 0.04, 0.04, brett, 5); k(3.92, 2.5, 4.3, 0.24, 0.6, 0.05, brett); break;
    }
    case 'brunnen': {
      /* Gemauerter Ring, zwei Pfosten, ein kleines Dach und der Eimer am Seil */
      n.form(new T.CylinderGeometry(1.2, 1.3, 0.95, 10, 1, true), (x, y) => FM(st.unten, st.stein, klemm(y + 0.6 + (z() - 0.5) * 0.4, 0, 1)), matrix(0, 0.47, 0));
      n.form(new T.TorusGeometry(1.2, 0.13, 5, 10), F(st.stein), matrix(0, 0.95, 0, Math.PI / 2, 0, 0)); n.form(new T.CylinderGeometry(1.08, 1.08, 0.05, 10), schwarz, matrix(0, 0.42, 0));
      for (const q of [-1, 1]) { stab([q * 1.15, 0.9, 0], [q * 1.15, 2.5, 0], 0.09, 0.08, holz2); k(0, 2.72, q * 0.4, 2.9, 0.07, 0.98, q > 0 ? holz : holz2, 0, q * 0.6); }
      stab([-1.3, 2.3, 0], [1.3, 2.3, 0], 0.07, 0.07, holz, 6); stab([0.2, 2.3, 0], [0.2, 1.35, 0], 0.016, 0.016, brett, 4); n.form(walze(0.2, 0.16, 0.3, 8), holz2, matrix(0.2, 1.2, 0)); break;
    }
    case 'ruine': {
      /* Vier Mauerreste mit ausgebrochenen Kanten, ein gestürzter Balken und Schutt */
      const mauer = (x, q, a, b, hoch) => { k(x, hoch / 2, q, a * 2, hoch, b * 2, FM(st.unten, st.stein, 0.55)); for (let i = 0; i < 3; i++) { const l = Math.max(a, b) * 2, u = (z() - 0.5) * l * 0.8, e = 0.3 + z() * 0.5; if (a > b) k(x + u, hoch + e / 2, q, l * 0.24, e, b * 2, FM(st.unten, st.stein, 0.4 + z() * 0.3)); else k(x, hoch + e / 2, q + u, a * 2, e, l * 0.24, FM(st.unten, st.stein, 0.4 + z() * 0.3)); } };
      mauer(0, -2.4, 3, 0.3, 2.5); mauer(-3, -0.3, 0.3, 2.4, 2); mauer(3, -1.2, 0.3, 1.5, 1.5); mauer(-2, 2.1, 1.3, 0.3, 1.1); k(1.2, 1.35, -2.42, 1, 1.1, 0.7, schwarz);
      stab([-2.8, 1.9, -0.6], [1.9, 0.2, 1.2], 0.13, 0.13, holz2, 6); stab([2.6, 1.4, -1.6], [0.2, 0.18, -0.4], 0.11, 0.11, holz, 6);
      for (let i = 0; i < 7; i++) brocken((z() - 0.5) * 5, 0.12, (z() - 0.5) * 3.4, 0.3 + z() * 0.3, 0.2 + z() * 0.2, 0.3 + z() * 0.3); break;
    }
    case 'laterne': {
      /* Straßenlaterne. Ist der Schattenläufer nah, flackert sie und geht aus. */
      stab([0, 0, 0], [0, 2.8, 0], 0.08, 0.055, eisen, 6); stab([0, 2.7, 0], [0, 2.95, 0.5], 0.035, 0.03, eisen, 5); k(0, 2.62, 0.5, 0.3, 0.42, 0.3, schwarz); k(0, 2.6, 0.5, 0.24, 0.3, 0.24, '#8a6a34'); k(0, 2.86, 0.5, 0.42, 0.06, 0.42, eisen);
      let hell = 1; licht(0, 2.6, 0.5, '#ffb04a', 3, t => { const s = w.scheu, soll = s && Math.hypot(s.x - o.x, s.z - o.z) < 24 ? 0 : 1; hell += klemm(soll - hell, -0.06, 0.015); const mitte = hell > 0.04 && hell < 0.96; return hell * (0.82 + 0.18 * Math.sin(t * 7 + o.x)) * (mitte && Math.sin(t * 43 + o.z) < 0 ? 0.25 : 1); }); break;
    }
    case 'schmiede': {
      /* Amboss auf einem Klotz, daneben ein altes Wagenrad */
      n.form(walze(0.42, 0.48, 0.55, 8), holz2, matrix(-4.2, 0.28, 1.6)); k(-4.2, 0.68, 1.6, 0.7, 0.22, 0.26, eisen); k(-4.2, 0.86, 1.6, 0.92, 0.14, 0.3, eisen);
      n.form(new T.TorusGeometry(0.6, 0.06, 5, 12), rost, matrix(-3.4, 0.62, -2.7, 0.25, 0.3, 0)); break;
    }
    case 'muehle': {
      /* Das Mühlrad an der Seitenwand: Es dreht sich nicht mehr */
      n.form(new T.TorusGeometry(1.6, 0.12, 5, 14), holz2, matrix(3.6, 1.75, 0, 0, Math.PI / 2, 0));
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, y = 1.75 + Math.sin(a) * 1.6, q = Math.cos(a) * 1.6; stab([3.6, 1.75, 0], [3.6, y, q], 0.05, 0.05, holz, 5); k(3.6, y, q, 0.62, 0.06, 0.42, brett, 0, -a); } break;
    }
    case 'huette': {
      /* Holzstoß und Hackklotz neben der Hütte */
      for (let i = 0; i < 4; i++) for (let q = 0; q < 7 - i; q++) stab([-4.9, 0.14 + i * 0.26, -0.4 + (q + i * 0.5) * 0.42], [-3.9, 0.14 + i * 0.26, -0.3 + (q + i * 0.5) * 0.42], 0.13, 0.13, z() < 0.5 ? holz : holz2, 7);
      n.form(walze(0.38, 0.44, 0.6, 9), (x, y) => (y > 0.28 ? F('#d3a468') : holz2), matrix(-3.4, 0.3, 3.4)); stab([-3.3, 0.6, 3.4], [-2.8, 1.25, 3.6], 0.035, 0.035, brett, 5); k(-3.32, 0.62, 3.4, 0.3, 0.2, 0.06, eisen, 0.3, 0, 0.7); break;
    }
    case 'steinkreis': kreis(9, 9, (a, i, r) => { const h = 2.7 + (i % 3) * 0.5; n.form(new T.CylinderGeometry(0.62, 1.02, h + 0.5, 5, 2), (x, y) => (y > h * 0.36 ? moos : FM(st.unten, st.stein, klemm(y / h + 0.6 + (z() - 0.5) * 0.3, 0, 1))), matrix(Math.sin(a) * r, h / 2 - 0.2, Math.cos(a) * r, (z() - 0.5) * 0.14, a, (z() - 0.5) * 0.14, 1, 1, 0.5)); });
      k(-0.9, 0.35, 0.4, 0.5, 0.7, 1.2, st.unten, 0.4); k(0.9, 0.35, -0.4, 0.5, 0.7, 1.2, st.unten, 0.4); k(0, 0.8, 0, 3.1, 0.28, 1.7, st.stein, 0.4); for (const [x, q] of [[-0.8, 0.5], [0.2, 0.1], [0.9, -0.5]]) { k(x, 1.04, q, 0.09, 0.2, 0.09, '#efe6cf'); licht(x, 1.24, q, '#ffb04a', 0.7, t => 0.75 + 0.25 * Math.sin(t * 9 + x * 5)); } break;
    case 'kapelle': {
      const mauer = (x, q, hx, hz, h, bruch) => { const laengs = hz > hx, l = (laengs ? hz : hx) * 2, anz = Math.round(l / 0.9); for (let i = 0; i < anz; i++) { const p = -l / 2 + (i + 0.5) * l / anz, hh = h * (1 - bruch * z()); for (let y = 0; y < hh - 0.1; y += 0.6) k(x + (laengs ? 0 : p) + (y % 1.2 && !laengs ? 0.1 : 0), y + 0.3, q + (laengs ? p : 0), laengs ? hx * 2 : l / anz - 0.03, 0.57, laengs ? l / anz - 0.03 : hz * 2, FM(st.stein, st.unten, z() * 0.55)); } };
      mauer(-3.2, 0, 0.35, 5, 3.4, 0.35); mauer(3.2, -1.6, 0.35, 3.4, 2.6, 0.55); mauer(0, -5, 3.2, 0.35, 4.2, 0.4); mauer(-2.2, 5, 1.1, 0.35, 3.6, 0.2);
      for (const s of [-1, 1]) { k(-4.6 + s * 1.2, 2.7, 5.6, 0.45, 5.4, 2.8, FM(st.stein, st.unten, 0.25)); k(-4.6, 2.7, 5.6 + s * 1.2, 2.8, 5.4, 0.45, FM(st.stein, st.unten, 0.4)); for (const q of [-1, 1]) k(-4.6 + s * 1.15, 6.2, 5.6 + q * 1.15, 0.45, 1.7, 0.45, st.unten); }
      n.form(new T.ConeGeometry(2.2, 2.4, 4), F('#474a4c'), matrix(-4.6, 8.2, 5.6, 0.05, Math.PI / 4, 0.09)); n.form(walze(0.2, 0.5, 0.65, 9), F('#b08a3a'), matrix(-4.6, 6.3, 5.6, 0.14)); k(-4.6, 6.8, 5.6, 2.2, 0.12, 0.12, holz2); k(-4.6, 1.1, 7.02, 1.1, 2.2, 0.08, schwarz);
      for (let i = 0; i < 6; i++) { const x = 6 + (i % 3) * 1.7 + z() * 0.4, q = -3 + Math.floor(i / 3) * 3.4 + z(); k(x, boden(x, q) + 0.35, q, 0.55, 0.9, 0.14, FM(st.stein, st.oben, z() * 0.5), z() * 0.5, (z() - 0.5) * 0.4, (z() - 0.5) * 0.35); } for (let i = 0; i < 3; i++) k((z() - 0.5) * 4, 0.16, -2 + i * 2.1, 2.6, 0.3, 0.4, holz2, (z() - 0.5) * 0.7); laterne(-2.2, 2.1, 5.45); break;
    }
    case 'insel': steinmann(0, -2, 1.12, 0); kreis(7, 3.1, (a, i, r) => { if (i === 0) return; const x = Math.sin(a) * r, q = -2 + Math.cos(a) * r; brocken(x, boden(x, q) + 0.1, q, 0.35, 0.3, 0.35); }); for (const s of [-1, 1]) licht(s * 0.11, boden(0, -2) + 2.32, -1.62, '#e8f6b0', 0.34, (t, d) => glatt(0.4, 0.8, d) * (Math.sin(t * 0.8) > 0.93 ? 0 : 1)); break;
    case 'steinmann': steinmann(0, 0, 1, 0); break;
    case 'pfahlhaus': for (const q of [-1, 1]) stab([q * 4 - 2.2, 0, -3.3], [q * 4 - 2.2, 2.2, -3.3], 0.07, 0.07, holz2); for (let i = 0; i < 6; i++) k(-5.4 + i * 1.3, 1.3 + (i % 2) * 0.2, -3.3, 0.34, 0.9, 0.04, FM('#8d8a72', '#4a4a3c', z()), 0.1); stab([-6.2, 2.1, -3.3], [1.8, 2.1, -3.3], 0.03, 0.03, brett, 4); break;
    case 'mooreiche': case 'kraehenbaum': {
      const gross = o.art === 'mooreiche', H_ = gross ? 13 : 8.5, R = gross ? 1.5 : 0.75, f = FM(revier.tot.stamm, '#000000', gross ? 0.25 : 0.45), f2 = f.clone().lerp(F('#ffffff'), 0.05); let y = -0.4, x = 0, q = 0, r = R * 1.25; const pt = [[0, -0.4, 0]];
      for (let i = 1; i <= 6; i++) { const a = [x + (z() - 0.5) * 0.9, y + H_ / 6, q + (z() - 0.5) * 0.9], r2_ = R * (1 - i / 7.2); stab([x, y, q], a, r, r2_, i % 2 ? f : f2, 9); [x, y, q] = a; r = r2_; pt.push(a); }
      const ast = (a, l, w1, steig, r0, tiefe) => { const b = [a[0] + Math.cos(w1) * l * Math.cos(steig), a[1] + Math.sin(steig) * l, a[2] + Math.sin(w1) * l * Math.cos(steig)]; stab(a, b, r0, r0 * 0.5, f, 6); if (tiefe) for (let i = 0; i < 2; i++) ast(b, l * 0.62, w1 + (i ? 0.7 : -0.6) + (z() - 0.5) * 0.4, steig + (z() - 0.4) * 0.7, r0 * 0.5, tiefe - 1); else if (gross) for (let i = 0; i < 2; i++) { const m = 0.4 + i * 0.5, p = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m], l2 = 0.8 + z() * 1.6; n.aussen([p[0], p[1], p[2] - 1], [p[0] - 0.16, p[1], p[2]], [p[0] + 0.16, p[1], p[2]], [p[0], p[1] - l2, p[2]], FM('#5c7a2c', '#26351a', z())); n.aussen([p[0], p[1], p[2] + 1], [p[0] - 0.16, p[1], p[2]], [p[0] + 0.16, p[1], p[2]], [p[0], p[1] - l2, p[2]], F('#3b4d22')); } };
      for (let i = 0; i < (gross ? 8 : 6); i++) ast(pt[2 + (i % 4)], (gross ? 3.6 : 2.2) - (i % 4) * 0.4, i * 2.4, 0.25 + z() * 0.5, R * 0.3, 2 - (gross ? 0 : 1)); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, l = R * (1.7 + z()); stab([Math.cos(a) * R * 0.6, 0.6, Math.sin(a) * R * 0.6], [Math.cos(a) * l, boden(Math.cos(a) * l, Math.sin(a) * l) - 0.15, Math.sin(a) * l], R * 0.32, 0.08, f, 5); }
      if (gross) { n.form(knolle(1), schwarz, matrix(0.1, 2.5, 1.16, 0, 0, 0, 0.55, 0.85, 0.35)); for (const s of [-1, 1]) licht(0.1 + s * 0.17, 2.7, 1.62, '#ffd23c', 0.32, (t, d) => glatt(0.4, 0.8, d) * (Math.sin(t * 0.6 + 1) > 0.95 || Math.sin(t * 0.23) > 0.6 ? 0 : 1)); }
      else for (let i = 0; i < 11; i++) { const a = i * 2.4, p = pt[2 + (i % 4)], l = 1.2 + z() * 1.4, X = p[0] + Math.cos(a) * l, Y = p[1] + 0.55 + l * 0.42, Q = p[2] + Math.sin(a) * l; n.form(knolle(0), F('#0d0c10'), matrix(X, Y, Q, 0, a, 0.3, 0.2, 0.15, 0.11)); n.form(knolle(0), F('#15131a'), matrix(X + 0.16 * Math.cos(a), Y + 0.13, Q - 0.16 * Math.sin(a), 0, 0, 0, 0.09)); n.form(new T.ConeGeometry(0.035, 0.12, 4), F('#5a5046'), matrix(X + 0.28 * Math.cos(a), Y + 0.12, Q - 0.28 * Math.sin(a), 0, a, -Math.PI / 2)); } break;
    }
    case 'torfstich': for (const [x, q, ry] of [[-4, -2.6, 0.1], [2, -4, -0.2], [5.6, 1.6, 1.4]]) { const c = Math.cos(ry), e = Math.sin(ry); for (let i = 0; i < 5; i++) for (let j = 0; j < 8 - (i > 3 ? 2 : 0); j++) for (const t of [-0.4, 0.4]) { const l = -2 + (j + 0.5 + (i % 2) * 0.3) * 0.52; k(x + l * c + t * e, 0.15 + i * 0.29, q - l * e + t * c, 0.46, 0.26, 0.7, FM('#3b2819', '#5b4029', z()), ry + (z() - 0.5) * 0.12); } }
      k(-5.4, 0.72, 3.4, 2, 0.1, 1.1, brett, 0.6); for (const s of [-1, 1]) { k(-5.4 + s * 0.31, 0.95, 3.4 + s * 0.45, 2, 0.4, 0.07, holz, 0.6); n.form(walze(0.48, 0.48, 0.09, 12), holz2, matrix(-5.4 + s * 0.4, 0.48, 3.4 + s * 0.58, Math.PI / 2, 0, -0.6)); } stab([-4.7, 0.8, 2.6], [-3.4, 0.3, 1.9], 0.05, 0.05, holz2); stab([-1, 0, 1], [-0.7, 1.3, 1.2], 0.035, 0.035, brett, 5); k(-1.02, 0.08, 0.98, 0.26, 0.4, 0.04, eisen, 0.3); laterne(-4.6, 1.05, 3.6); break;
    case 'wrack': { const y = WASSER - o.y; for (const s of [-1, 1]) { k(s * 0.72, y + 0.12 + s * 0.16, -0.2, 0.09, 0.7, 4, FM('#5d4a3a', '#2f2a22', 0.3), 0, 0.12, s * -0.3); k(s * 0.4, y - 0.12 + s * 0.1, 2, 0.09, 0.65, 1.3, '#4a3b2f', s * -0.62, 0.12); } k(0, y - 0.14, 0, 1.2, 0.08, 4, '#3a2f26', 0, 0.12, 0.12); k(0, y + 0.42, -2.1, 1.4, 0.8, 0.09, '#4a3b2f', 0, 0.12, 0.12); for (const q of [-1, 0.6]) k(0, y + 0.2 - q * 0.1, q, 1.4, 0.07, 0.28, holz2, 0, 0, 0.12); stab([0.7, y, 0.4], [2.4, y + 1.1, 1], 0.035, 0.035, brett, 5); break; }
    case 'station': {
      const con = (x, q, ry, f, fl) => { const c = Math.cos(ry), e = Math.sin(ry), d = (lx, ly, lz, a, b, t, g) => k(x + lx * c + lz * e, ly, q - lx * e + lz * c, a, b, t, g, ry); d(0, 1.4, 0, 6.2, 2.5, 2.6, f); for (let i = 0; i < 13; i++) for (const s of [-1, 1]) d(-2.9 + i * 0.48, 1.4, s * 1.32, 0.16, 2.4, 0.06, FM(f, '#000000', 0.18)); d(0, 2.78, 0, 6.5, 0.3, 2.9, '#f4f7ff'); d(1.6, 1.15, 1.35, 0.95, 2, 0.08, '#d6d9de'); d(-1.2, 1.6, 1.36, 1.1, 0.7, 0.06, fl ? '#ffd88a' : '#1a2430'); if (fl) licht(x + -1.2 * c + 1.6 * e, 1.6, q + 1.2 * e + 1.6 * c, '#ffb454', 2.6, t => (Math.sin(t * 13) * Math.sin(t * 3.1) > 0.55 ? 0.15 : 0.75)); };
      con(4.6, -3, 0.5, F('#3c5f86'), false); for (const [x, q] of [[-0.4, -0.35], [0.4, -0.35], [0, 0.42]]) stab([7.6 + x, 0, 5 + q], [7.6 + x * 0.35, 9, 5 + q * 0.35], 0.05, 0.04, eisen, 5); for (let y = 0.8; y < 9; y += 0.9) { const s = 1 - y / 13.5; stab([7.6 - 0.4 * s, y, 5 - 0.35 * s], [7.6 + 0.4 * s, y + 0.5, 5 - 0.35 * s], 0.025, 0.025, eisen, 4); stab([7.6 + 0.4 * s, y, 5 - 0.35 * s], [7.6, y + 0.5, 5 + 0.42 * s], 0.025, 0.025, eisen, 4); }
      k(7.6, 9.1, 5, 0.16, 0.24, 0.16, '#ff3a2a'); licht(7.6, 9.1, 5, '#ff2a1a', 2.6, t => (t % 2.2 < 0.35 ? 1 : 0.06)); n.form(new T.SphereGeometry(0.8, 10, 4, 0, TAU, 0, 1), F('#dfe4ea'), matrix(4.6, 3.5, -3, 2.3, 0.6, 0)); stab([4.6, 2.9, -3], [4.6, 3.4, -3], 0.07, 0.07, eisen);
      k(-5.5, 0.55, 5.2, 1.9, 0.4, 0.8, '#d8b12f', 0.3); k(-6, 0.85, 5.35, 0.8, 0.25, 0.5, schwarz, 0.3); k(-4.9, 0.95, 5, 0.2, 0.4, 0.7, '#9fc0d6', 0.3, 0, 0.4); for (const s of [-1, 1]) k(-5.5 + s * 0.12, 0.12, 5.2 + s * 0.42, 2.2, 0.08, 0.16, schwarz, 0.3); break;
    }
    case 'flugzeug': {
      const rot = F('#c23a2c'), weiss = F('#e9ecef'); n.form(new T.CylinderGeometry(0.5, 1.05, 6.4, 10, 5), (x, y) => (y > -0.4 && y < 0.5 ? rot : weiss), matrix(0, 1.35, 1, 1.36, 0, 0)); n.form(new T.SphereGeometry(0.5, 8, 5), rot, matrix(0, 2.02, 4.1, 0, 0, 0, 1, 1, 1.3)); n.form(new T.SphereGeometry(1.05, 10, 6), rot, matrix(0, 0.8, -2.2, 0, 0, 0, 1, 0.95, 1.4)); k(0, 1.95, -0.9, 1.1, 0.7, 1.2, '#22313c', 0, 0.18);
      k(-4.6, 0.75, -0.4, 6.8, 0.16, 1.5, weiss, 0.12, 0, 0.11); k(-7.6, 0.5, -0.05, 0.9, 0.18, 1.52, rot, 0.12, 0, 0.11); k(6.6, 0.4, 2.2, 5.2, 0.16, 1.5, weiss, -0.5, 0.18, -0.09); k(8.6, 0.5, 3.3, 0.9, 0.18, 1.52, rot, -0.5, 0.18, -0.09); k(1.5, 1.15, -0.4, 1.4, 0.16, 1.5, weiss, 0, 0, -0.2);
      k(0, 3, 4, 0.12, 1.7, 1.1, rot, 0, 0.3); k(0, 2.2, 4, 3, 0.1, 0.85, weiss, 0, -0.2); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k(s * (0.95 - i * 0.07), 1.65 + i * 0.12, 0.2 + i * 0.75, 0.06, 0.34, 0.36, '#22313c', 0, -0.2); for (const a of [0.5, 2.6]) k(Math.cos(a) * 0.7, 0.75 + Math.sin(a) * 0.7, -3.75, 1.4, 0.2, 0.06, schwarz, 0, 0, a); for (let i = 0; i < 9; i++) brocken((z() - 0.5) * 5, 0, -2.4 - z() * 2.4, 0.6 + z(), 0.3 + z() * 0.3, 0.6 + z(), '#ffffff', '#c8d2e8'); break;
    }
    case 'eistor': case 'eisnadeln': {
      const e1 = '#6f9cc4', e2 = '#eaf5ff'; for (const t of o.teile) { const [, x, q, r, h] = t, y = boden(x, q), vor = n.p.length; if (o.art === 'eisnadeln') { nadel(x, q, r * 1.15, h, e1, e2, 6, 0.16); for (let i = 0; i < 3; i++) nadel(x + (z() - 0.5) * r * 2.6, q + (z() - 0.5) * r * 2.6, r * 0.45, h * (0.25 + z() * 0.3), e1, e2, 5, 0.4); } else { n.form(new T.CylinderGeometry(r * 0.8, r * 1.15, h + 1, 7, 4), (a, b) => FM(e1, e2, klemm(b / h + 0.5 + (z() - 0.5) * 0.3, 0, 1)), matrix(x, h / 2 - 0.4, q, 0, z(), x > 0 ? 0.1 : -0.1)); brocken(x * 1.15, 0.3, q + 1, r, 0.9, r, e2, e1); } for (let i = vor + 1; i < n.p.length; i += 3) n.p[i] += y; }
      if (o.art === 'eistor') { const y = (boden(-5.2, 0) + boden(5.2, 0)) / 2; for (let i = 0; i <= 8; i++) { const a = Math.PI * (i / 8); brocken(-Math.cos(a) * 5.1, y + 6.9 + Math.sin(a) * 2, 0, 1.25, 1, 1.4, e2, e1); if (i % 2) n.form(new T.ConeGeometry(0.16, 1.3 + z() * 1.2, 5), F('#cfe6f8'), matrix(-Math.cos(a) * 4.6, y + 5.4 + Math.sin(a) * 1.7, (z() - 0.5) * 0.8, Math.PI, 0, 0)); } } break;
    }
    case 'gipfel': for (let i = 0; i < 26; i++) { const t = i / 26, r = 1.1 * (1 - t), a = i * 2.4; brocken(Math.cos(a) * r, 0.1 + t * 1.6, Math.sin(a) * r, 0.42 - t * 0.2, 0.28, 0.4 - t * 0.18, st.stein, st.unten, i % 4 ? null : '#ffffff'); } stab([0, 1.4, 0], [0.1, 4.6, 0], 0.05, 0.035, holz2, 5); for (let i = 0; i < 4; i++) k(0.35 + i * 0.36, 4.2 + Math.sin(i * 1.4) * 0.09 - i * 0.05, Math.sin(i * 1.1) * 0.1, 0.38, 0.72 - i * 0.12, 0.03, i % 2 ? '#c23a2c' : '#a82f24', Math.sin(i * 1.7) * 0.35); break;
    case 'felsentor': { const y = [boden(-10, 0), boden(10, 0)]; [[-10, 3.6], [10, 3.9]].forEach(([x, r], i) => { for (let j = 0; j < 7; j++) brocken(x * (1 - j * 0.012), y[i] + 0.8 + j * 2.1, (z() - 0.5) * 0.6, r * (1.06 - j * 0.035) * (0.95 + z() * 0.12), 1.7, r * (1.02 - j * 0.03), felsF[j % 2], felsF[(j + 1) % 2]); }); const m = (y[0] + y[1]) / 2; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; brocken(-Math.cos(a) * 9.6, m + 14.2 + Math.sin(a) * 4.2, 0, 2.5, 1.9, 2.9, felsF[i % 2], felsF[1]); } break; }
    case 'gerippe': {
      const kn = F('#d9ceb3'), kd = F('#a5977c'); [-7, -4.4, -1.8, 0.8, 3.4].forEach((q, i) => { const b = 2.7 + (i === 2 ? 0.4 : i === 1 || i === 3 ? 0.2 : 0), h = 3.5 + (i === 2 ? 0.4 : 0); for (const s of [-1, 1]) { const pt = [[0, h, q], [s * b * 0.55, h + 0.25, q], [s * b, h * 0.72, q + 0.1], [s * b * 1.06, h * 0.36, q + 0.2], [s * b * 0.92, -0.2, q + 0.35]]; for (let j = 1; j < 5; j++) stab(pt[j - 1], pt[j], 0.2 - j * 0.02, 0.19 - j * 0.025, j % 2 ? kn : kd, 6); } });
      for (let i = 0; i < 17; i++) { const q = -8.6 + i * 0.95, y = i < 13 ? 3.6 + Math.sin(i * 0.26) * 0.4 : 3.5 - (i - 12) * 0.5; n.form(knolle(1), i % 2 ? kn : kd, matrix(0, y, q, 0, 0, 0, 0.36, 0.34, 0.42)); k(0, y + 0.42, q, 0.12, 0.5, 0.26, kd, 0, -0.3); } for (let i = 0; i < 7; i++) stab([Math.sin(i * 0.5) * 0.5, 3.1 - i * 0.48, -9 - i * 0.7], [Math.sin(i * 0.5 + 0.5) * 0.5, 2.62 - i * 0.48, -9.7 - i * 0.7], 0.2 - i * 0.024, 0.18 - i * 0.024, kn, 5);
      n.form(knolle(2), kn, matrix(0, 1.35, 9.1, 0, 0, 0, 1.5, 1.25, 1.6)); k(0, 0.75, 10.6, 1.7, 0.8, 1.5, kn, 0, 0.12); k(0, 0.2, 10.4, 1.6, 0.25, 1.7, kd, 0, 0.05); for (const s of [-1, 1]) { n.form(knolle(1), schwarz, matrix(s * 0.62, 1.55, 10.28, 0, 0, 0, 0.42, 0.36, 0.3)); for (let i = 0; i < 4; i++) n.form(new T.ConeGeometry(0.12, 0.42 + (i === 3 ? 0.2 : 0), 5), F('#f1e9d4'), matrix(s * 0.72, 0.28, 9.9 + i * 0.4, Math.PI, 0, 0)); stab([s * 1.1, 2.2, 8.7], [s * 2, 2.9, 8.2], 0.28, 0.05, kd, 6); } k(0, 1.1, 11.3, 0.4, 0.3, 0.12, schwarz); break;
    }
    case 'truemmer': {
      for (const [x, q, ry, f] of [[-4.6, -3, 0.5, '#8a6a3a'], [5, -3.6, -0.7, '#5a6b52']]) { const c = Math.cos(ry), e = Math.sin(ry), d = (a, y, b) => [x + a * c + b * e, y, q - a * e + b * c]; stab(d(-1.2, 0, 1.4), d(0, 1.7, 1.4), 0.04, 0.04, holz2, 5); stab(d(1.2, 0, 1.4), d(0, 1.7, 1.4), 0.04, 0.04, holz2, 5); const F1 = F(f), F2 = FM(f, '#000000', 0.35); for (const s of [-1, 1]) { const m = [x, 0.4, q]; n.aussen(m, d(0, 1.6, 1.4), d(s * 1.25, 0, 1.5), d(s * 1.1, 0.02, -1.5), F1, F1, F2); n.aussen(m, d(0, 1.6, 1.4), d(s * 1.1, 0.02, -1.5), d(s * 0.1, 0.5, -1.3), F1, F2, F2); } for (let i = 0; i < 3; i++) { const p = d(-0.5 + i * 0.4, 0.95 - i * 0.12, 0.4); k(p[0] + e * 0.05, p[1], p[2], 0.05, 1, 0.05, schwarz, ry, 0.5, 0.6); } }
      k(0.4, 0.95, -6.4, 3.6, 0.1, 1.7, brett, 0.2, 1.25); for (const s of [-1, 1]) n.form(walze(0.62, 0.62, 0.1, 12), holz2, matrix(0.4 + s * 1.4, 1.05, -6 - s * 0.28, Math.PI / 2 + 1.25, 0.2, 0)); for (let i = 0; i < 9; i++) { const a = i * 0.7 - 0.4, r = 9.6 + (z() - 0.5), x = Math.sin(a) * r, q = Math.cos(a) * r; if (i % 3 !== 1) { stab([x, 0, q], [x + (z() - 0.5) * 0.5, 0.9 + z() * 0.4, q + (z() - 0.5) * 0.5], 0.08, 0.07, holz2, 5); k(x * 0.99, 0.6, q * 0.99, 1.9, 0.1, 0.07, holz, a, 0, (z() - 0.5) * 0.7); } }
      kreis(8, 0.8, (a, i, r) => brocken(Math.sin(a) * r, 0.08, 1 + Math.cos(a) * r, 0.2, 0.16, 0.2)); for (let i = 0; i < 4; i++) stab([Math.sin(i * 1.6) * 0.6, 0.08, 1 + Math.cos(i * 1.6) * 0.6], [0, 0.25, 1], 0.07, 0.05, schwarz, 5); licht(0, 0.2, 1, '#ff5a1a', 1.5, t => 0.3 + 0.2 * Math.sin(t * 2.2) * Math.sin(t * 5)); laterne(1.6, 0.16, 3.4); break;
    }
    case 'felsnadeln': for (const [, x, q, r, h] of o.teile) { const y = boden(x, q); let yy = y - 0.6, i = 0; while (yy < y + h) { const t = (yy - y) / h, rr = r * (1.12 - t * 0.72) * (0.9 + z() * 0.2); brocken(x + (z() - 0.5) * r * 0.2, yy + 0.8, q + (z() - 0.5) * r * 0.2, rr, 1.35, rr, felsF[i % 2], felsF[(i + 1) % 2]); yy += 1.5; i++; } } break;
    case 'stollen': case 'hoehle': {
      const h = o.art === 'hoehle', br = h ? 4.6 : 2.4, ho = h ? 5.4 : 3.2, vz = h ? 5.2 : 2.2; const loch = new T.Mesh(h ? new T.CircleGeometry(1, 16) : new T.PlaneGeometry(2, 1), new T.MeshBasicMaterial({ color: '#040203', fog: false, side: T.DoubleSide })); if (h) { loch.scale.set(br, ho, 1); loch.position.set(0, 0, vz); } else { loch.scale.set(br, ho, 1); loch.position.set(0, ho / 2, vz); } gruppe.add(loch);
      const nb = h ? 15 : 9; for (let ring = 0; ring < 3; ring++) for (let i = 0; i < nb; i++) { const a = Math.PI * (i / (nb - 1)), r = 1.1 + ring * (h ? 0.38 : 0.62); brocken(-Math.cos(a) * br * r, Math.sin(a) * ho * r - 0.2, vz - ring * 1.7 + (h ? 0 : -0.4), (h ? 1.5 : 1.15) + ring * 0.5, (h ? 1.3 : 1) + ring * 0.4, 1.7 + ring * 0.6, felsF[(i + ring) % 2], felsF[(i + ring + 1) % 2]); }
      if (h) { brocken(-5.4, 1.4, 7, 2.3, 2.6, 2.2, felsF[0], felsF[1]); brocken(5.8, 1.6, 7.2, 2.5, 2.9, 2.4, felsF[1], felsF[0]); for (let i = 0; i < 14; i++) { const x = (z() - 0.5) * 9, q = 6.4 + z() * 5, a = z() * 3; stab([x, 0.08, q], [x + Math.cos(a) * 0.9, 0.12, q + Math.sin(a) * 0.9], 0.06, 0.05, '#d9ceb3', 5); } for (let i = 0; i < 5; i++) n.form(new T.ConeGeometry(0.28, 1.2 + z(), 5), F(felsF[1]), matrix(-2.6 + i * 1.3, ho * 0.86 - Math.abs(i - 2) * 0.5, vz + 0.4, Math.PI, 0, 0));
        for (const s of [-1, 1]) licht(s * 0.42, 2.7, vz + 0.12, '#ff3a1a', 0.75, (t, d) => glatt(0.35, 0.7, d) * (Math.sin(t * 0.9) > 0.94 || Math.sin(t * 0.31) > 0.35 ? 0 : 1)); }
      else { for (const s of [-1, 1]) { k(s * 2.1, 1.6, 2.4, 0.4, 3.2, 0.4, holz2); k(s * 1.5, 2.7, 2.4, 1.2, 0.2, 0.2, holz, 0, 0, s * -0.8); } k(0, 3.3, 2.4, 5.2, 0.4, 0.5, holz2); for (let i = 0; i < 3; i++) k(-0.6 + i * 0.7, 1.5 + (i - 1) * 0.5, 2.55, 4.4, 0.24, 0.07, i % 2 ? brett : holz, 0, 0, [0.35, -0.42, 0.1][i]); for (const s of [-1, 1]) k(3.4 + s * 0.42, 0.1, 6, 0.08, 0.1, 8, rost, 0.05); for (let i = 0; i < 9; i++) k(3.4, 0.05, 2.4 + i * 0.9, 1.5, 0.08, 0.22, holz2, 0.05); k(3.4, 0.85, 7.4, 1.25, 0.8, 1.9, rost, 0.3, 0, 0.05); k(3.4, 1.24, 7.4, 1.05, 0.1, 1.7, schwarz, 0.3); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) n.form(walze(0.25, 0.25, 0.1, 10), eisen, matrix(3.4 + a * 0.55, 0.28, 7.4 + b * 0.6, 0, 0.3, Math.PI / 2)); laterne(-1.75, 2.35, 2.7); } break;
    }
    case 'schwarzstein': { const s1 = F('#17131a'), s2 = F('#2b2430'); n.form(new T.CylinderGeometry(0.7, 1.7, 7, 5, 4), (x, y) => (z() < 0.4 ? s2 : s1), matrix(0, 2.9, 0, 0.05, 0.3, 0.04)); kreis(6, 5.6, (a, i, r) => n.form(walze(0.28, 0.52, 1.6, 5), z() < 0.5 ? s1 : s2, matrix(Math.sin(a) * r, 0.5, Math.cos(a) * r, (z() - 0.5) * 0.3, a, (z() - 0.5) * 0.3))); const r = new Netz(), f = F('#ff5a2a'); for (let i = 0; i < 6; i++) { const y = 1.2 + i * 0.7, d = 1.52 - y * 0.135; for (const q of [0, 1, 2]) r.form(kasten(0.34 - (i % 3) * 0.08, 0.07, 0.05), f, matrix(Math.sin(q * 1.257 + 0.93) * d, y + (i % 2) * 0.1, Math.cos(q * 1.257 + 0.93) * d, 0, q * 1.257 + 0.93, (i % 3 - 1) * 0.7)); } const st_ = new T.MeshBasicMaterial({ color: '#ffffff', vertexColors: true }); gruppe.add(new T.Mesh(r.bau(), st_)); w.lichter.push(t => st_.color.setScalar(0.35 + 0.65 * Math.max(0, Math.sin(t * 0.9)))); licht(0, 3, 0, '#ff3a10', 7, t => 0.1 + 0.16 * Math.max(0, Math.sin(t * 0.9))); break; }
    default: return null;
  }
  /* Steinmann: grob aufgeschichtet, so groß wie der Nebelschrat und in derselben Haltung */
  function steinmann(x, q, s, ry) {
    const y = boden(x, q), b = (px, py, pz, a, c, d, f3) => brocken(x + px * s, y + py * s, q + pz * s, a * s, c * s, d * s, '#8f9a94', '#4c5753', f3, ry); b(-0.26, 0.4, 0, 0.27, 0.56, 0.28); b(0.27, 0.38, 0.05, 0.27, 0.54, 0.28); b(0, 1.1, 0, 0.56, 0.44, 0.42); b(0, 1.62, 0, 0.64, 0.42, 0.44, st.oben); b(0.02, 2.17, 0.12, 0.33, 0.36, 0.34, st.oben); for (const e of [-1, 1]) { b(e * 0.68, 1.46, 0.02, 0.2, 0.46, 0.22); b(e * 0.72, 0.86, 0.1, 0.18, 0.4, 0.2); k(x + e * 0.12 * s, y + 2.2 * s, q + 0.42 * s, 0.12 * s, 0.07 * s, 0.08 * s, '#1b211f', 0, 0, e * 0.25); }
  }
  if (n.p.length) gruppe.add(new T.Mesh(n.bau(), stoff({ side: T.DoubleSide }))); return gruppe;
}

/* Irrlichter über den Tümpeln: kommt man näher, weichen sie aus */
function baueIrrlichter(w) {
  const l = w.wasser.filter((_, i) => i % 2 === 0).map(([x, z, r], i) => { const s = schein('#9dffb0', 1.7, 0.8); w.szene.add(s); return { s, x, z, r, i }; });
  w.lichter.push((t, d, p) => { for (const q of l) { const a = t * 0.16 + q.i * 1.7, r = q.r * (0.35 + 0.25 * Math.sin(t * 0.23 + q.i)); let x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a * 1.3) * r; if (p) { const e = Math.hypot(x - p.x, z - p.z), f = klemm(1 - e / 14, 0, 1) * 9; x += (x - p.x) / Math.max(e, 0.1) * f; z += (z - p.z) / Math.max(e, 0.1) * f; } q.s.position.set(x, WASSER + 1.1 + Math.sin(t * 0.9 + q.i * 2) * 0.4, z); q.s.material.opacity = glatt(0.35, 0.8, d) * (0.45 + 0.35 * Math.sin(t * 1.7 + q.i * 3)); } });
}

/* ---------- Häuser zum Verschanzen ----------
   Gebaut aus denselben Wandstücken, an denen man auch anstößt (gelaende.js). Zurück kommen die Teile, die sich im Spiel ändern:
   die Tür, die Bretter davor, die Trümmer und der Vorrat an Brettern. */
const HAUSSTIL = {
  block: { wand: ['#7b4a2a', '#5e3720'], dach: ['#3c3a3b', '#4d4a48'], boden: ['#8a6238', '#77532e'], tuer: '#4a2a16', rahmen: '#3a2212' },
  bretter: { wand: ['#6b5a48', '#55483a'], dach: ['#4a4a36', '#3a3b2c'], boden: ['#7a6248', '#655038'], tuer: '#3c3128', rahmen: '#2c241c' },
  container: { wand: ['#b9482f', '#a03c26'], dach: ['#eef2f8', '#dfe4ea'], boden: ['#6d747a', '#5c6268'], tuer: '#d6d9de', rahmen: '#7e8890' },
};
function baueHaus(h, w) {
  const S = HAUSSTIL[h.stil] || HAUSSTIL.block, n = new Netz(), z = wuerfel(h.id * 7 + 3), gruppe = new T.Group(), flach = h.stil === 'container', tr = h.tuer;
  const k = (netz, x, y, q, a, b, c, f, ry = 0, rx = 0, rz = 0) => netz.form(kasten(a, b, c), typeof f === 'string' ? F(f) : f, matrix(x, y, q, rx, ry, rz));
  const teil = (netz, sichtbar = true) => { const m = new T.Mesh(netz.bau(), stoff({ side: T.DoubleSide })); m.visible = sichtbar; gruppe.add(m); return m; };
  gruppe.position.set(h.x, h.y, h.z); gruppe.rotation.y = h.w;
  /* Sockel und Dielen */
  k(n, 0, -0.55, 0, h.hx * 2 + 0.5, 1.2, h.hz * 2 + 0.5, S.rahmen); for (let i = 0; i * 0.4 < h.hx * 2; i++) k(n, -h.hx + 0.2 + i * 0.4, 0.06, 0, 0.38, 0.04, h.hz * 2, S.boden[i % 2]);
  /* Wände: Balken oder Blech, mit Öffnungen für Tür und Fenster */
  for (const wd of h.waende) {
    const quer = wd.k % 2 === 1, fest = (quer ? h.hx : h.hz) * (wd.k < 2 ? 1 : -1), m = (wd.a + wd.b) / 2, l = wd.b - wd.a, raus = Math.sign(fest);
    const lage = (y, hh, f, dick = 0.3, ort = m, lang = l, versatz = 0) => (quer ? k(n, fest + versatz, y, ort, dick, hh, lang, f) : k(n, ort, y, fest + versatz, lang, hh, dick, f));
    const reihen = (von, bis) => { if (flach) { lage((von + bis) / 2, bis - von, S.wand[0], 0.22); for (let q = wd.a + 0.2; q < wd.b; q += 0.45) lage((von + bis) / 2, bis - von, S.wand[1], 0.3, q, 0.1); } else for (let y = von, i = Math.round(von / 0.3); y < bis - 0.01; y += 0.3, i++) lage(y + 0.15, 0.29, S.wand[i % 2], 0.28 + (i % 2) * 0.06); };
    if (wd.art === 'wand') reihen(0, h.hoch);
    else if (wd.art === 'fenster') { reihen(0, 0.9); lage(0.96, 0.09, S.rahmen, 0.44); reihen(2.1, h.hoch); lage(2.07, 0.08, S.rahmen, 0.36); for (const q of [-1, 1]) lage(1.52, 1.1, S.tuer, 0.05, m + q * (l / 2 + 0.24), 0.44, raus * 0.2); }
    else { reihen(2.1, h.hoch); lage(2.07, 0.08, S.rahmen, 0.36); }
  }
  /* Dach */
  if (flach) k(n, 0, h.hoch + 0.1, 0, h.hx * 2 + 0.5, 0.2, h.hz * 2 + 0.5, S.dach[0]);
  else {
    const halb = h.hz + 0.6, first = 1.35, lang = Math.hypot(halb, first), a = Math.atan2(first, halb);
    for (const q of [-1, 1]) { k(n, 0, h.hoch + first / 2 + 0.05, (q * halb) / 2, h.hx * 2 + 0.9, 0.1, lang + 0.12, S.dach[0], 0, q * a); for (let i = 0; i < 6; i++) k(n, -h.hx - 0.3 + (i * (h.hx * 2 + 0.6)) / 5, h.hoch + first / 2 + 0.11, (q * halb) / 2, 0.14, 0.05, lang + 0.12, S.dach[1], 0, q * a);
      const x = q * (h.hx + 0.02); n.aussen([0, h.hoch, 0], [x, h.hoch, -halb], [x, h.hoch, halb], [x, h.hoch + first, 0], F(S.wand[1])); }
    k(n, 0, h.hoch + first + 0.08, 0, h.hx * 2 + 1, 0.12, 0.2, S.dach[1]); if (h.stil === 'block') k(n, h.hx - 0.8, h.hoch + 1.25, -0.7, 0.6, 1.5, 0.6, '#77706b');
  }
  /* Drinnen: ein Tisch mit Laterne */
  const tx = -h.hx + 0.8, tz = -h.hz + 0.65; k(n, tx, 0.78, tz, 1.15, 0.07, 0.75, S.boden[0]); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k(n, tx + a * 0.48, 0.4, tz + b * 0.28, 0.08, 0.74, 0.08, S.rahmen);
  k(n, tx, 0.95, tz, 0.16, 0.26, 0.16, '#ffd889'); k(n, tx, 1.11, tz, 0.22, 0.05, 0.22, '#14100f');
  const s = schein('#ffb04a', 2.1, 0.75); s.position.set(tx, 0.98, tz); gruppe.add(s); w.lichter.push(t => { s.material.opacity = h.licht ? 0.62 + 0.14 * Math.sin(t * 6 + h.id * 2) : 0; });
  /* Der Schrank an der Rückwand: Durch die Schlitze in den Türen sieht man hinaus */
  { const sx = h.schrank.lx, sz = h.schrank.lz, holz = FM(S.tuer, '#000000', 0.35), hell = FM(S.tuer, '#000000', 0.15);
    k(n, sx, 1.0, sz - 0.27, 1.04, 2.0, 0.06, holz); for (const q of [-1, 1]) k(n, sx + q * 0.5, 1.0, sz, 0.06, 2.0, 0.6, holz); k(n, sx, 2.03, sz, 1.12, 0.07, 0.68, holz); k(n, sx, 0.05, sz, 1.04, 0.1, 0.6, holz);
    for (const q of [-1, 1]) { for (let i = 0; i < 9; i++) k(n, sx + q * 0.245, 0.3 + i * 0.19, sz + 0.3, 0.46, 0.13, 0.035, i % 2 ? hell : holz, 0, 0.35); k(n, sx + q * 0.04, 1.05, sz + 0.33, 0.035, 0.2, 0.04, '#c9a040'); }
    k(n, sx, 1.0, sz + 0.3, 0.03, 1.9, 0.05, holz); }
  teil(n);
  /* Bretter vor den Fenstern: innen quer davorgenagelt, eines für jeden Schlag, den sie aushalten */
  const fenster = h.fenster.map(f => { const quer = f.k % 2 === 1, fest = (quer ? h.hx : h.hz) * (f.k < 2 ? 1 : -1), innen = fest - Math.sign(fest) * 0.24;
    return [0, 1, 2].map(i => { const b = new Netz(), y = 1.18 + i * 0.36, f1 = i % 2 ? '#b98a4a' : '#a5794a', schief = (z() - 0.5) * 0.14; if (quer) k(b, innen, y, f.m, 0.06, 0.2, f.breit + 0.55, f1, 0, schief); else k(b, f.m, y, innen, f.breit + 0.55, 0.2, 0.06, f1, 0, 0, schief); return teil(b, false); }); });
  /* Tür: Der Drehpunkt liegt am Rahmen, offen schwingt sie nach innen */
  const tuer = new T.Group(), tn = new Netz(); tuer.position.set(tr.m - tr.breit / 2, 0.08, h.hz); tuer.rotation.y = 1.85;
  for (let i = 0; i < 4; i++) k(tn, ((i + 0.5) * tr.breit) / 4, 1, 0, tr.breit / 4 - 0.02, 2, 0.09, i % 2 ? S.tuer : FM(S.tuer, '#000000', 0.2));
  for (const y of [0.45, 1.6]) k(tn, tr.breit / 2, y, -0.06, tr.breit - 0.1, 0.14, 0.05, S.rahmen); k(tn, tr.breit - 0.16, 1, 0.07, 0.07, 0.22, 0.06, '#c9a040');
  tuer.add(new T.Mesh(tn.bau(), stoff({ side: T.DoubleSide }))); gruppe.add(tuer);
  /* Bretter vor der Tür, eines für jeden Schlag, den sie zusätzlich aushält */
  const bretter = [0, 1, 2, 3].map(i => { const b = new Netz(); k(b, tr.m, 0.5 + i * 0.42, h.hz - 0.25, tr.breit + 0.75, 0.2, 0.06, i % 2 ? '#b98a4a' : '#a5794a', 0, 0, (z() - 0.5) * 0.18); return teil(b, false); });
  const kn = new Netz(); for (let i = 0; i < 6; i++) k(kn, tr.m + (z() - 0.5) * 1.6, 0.13 + z() * 0.08, h.hz - 0.6 - z() * 1.5, 0.2 + z() * 0.14, 0.06, 0.7 + z() * 0.8, S.tuer, z() * 3, 0, (z() - 0.5) * 0.25); k(kn, tr.m - tr.breit / 2 + 0.16, 0.5, h.hz, 0.3, 0.9, 0.09, S.tuer, 0, 0, 0.12);
  const truemmer = teil(kn, false);
  /* Der Vorrat: vier Stapel Bretter neben der Tür, für Tür und Fenster */
  const vorrat = [0, 1, 2, 3].map(i => { const b = new Netz(); for (let q = 0; q < 4; q++) k(b, tr.m + tr.breit / 2 + 0.6 + i * 0.36, 0.14 + q * 0.07, h.hz - 0.75, 0.24, 0.06, 1.1, q % 2 ? '#b98a4a' : '#a5794a', 0.1 * (q % 2)); return teil(b); });
  return { gruppe, tuer, bretter, truemmer, vorrat, fenster };
}
