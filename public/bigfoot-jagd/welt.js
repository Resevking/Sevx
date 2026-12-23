'use strict';
/* Bigfoot-Jagd – macht aus dem Gelände (gelaende.js) eine sichtbare Landschaft. Westen ist -x, Norden ist -z. */

function baueWelt(revier, seed, fein) {
  const w = baueGelaende(revier, seed), { zu, r1, r2, r3, H, hoehe, liste, weg, wegAbstand } = w;
  const szene = new T.Scene(), g = new T.Group(); szene.add(g);
  Object.assign(w, { szene, fein, zeit: { value: 0 } });
  const nebelF = F(revier.nebel);
  szene.fog = new T.Fog(nebelF.clone(), revier.sicht[0], revier.sicht[1]);

  const typen = {
    tanneA: baueTanne(wuerfel(3), revier.tanne), tanneB: baueTanne(wuerfel(8), revier.tanne), laub: baueLaub(wuerfel(5), revier.laub),
    tot: baueTot(wuerfel(6), revier.tot), stein: baueStein(wuerfel(9), revier.stein), busch: baueBusch(wuerfel(4), revier.busch),
    stamm: baueStamm(wuerfel(2), { stamm: revier.tot.stamm, oben: revier.stein.oben }),
  };

  /* ---------- Boden: Farben, Weg und lange Schatten werden aufgemalt ---------- */
  const so = revier.sonne, el = so.h, sonne = new T.Vector3(-Math.cos(el) * Math.cos(so.a), Math.sin(el), -Math.cos(el) * Math.sin(so.a));
  const bf = revier.boden.map(F), bodenFarbe = (x, z, c = new T.Color()) => {
    const m = klemm(r2(x / 15 + 7, z / 15) * 0.7 + r3(x / 4, z / 4) * 0.35 + 0.45, 0, 1);
    return c.copy(bf[0]).lerp(bf[1], m);
  };
  const KL = 240, klein = document.createElement('canvas'); klein.width = klein.height = KL;
  const kx = klein.getContext('2d'), bild = kx.createImageData(KL, KL), c = new T.Color(), nv = new T.Vector3();
  for (let j = 0; j < KL; j++) for (let i = 0; i < KL; i++) {
    const x = (i + 0.5) / KL * FELD - FELD / 2, z = (j + 0.5) / KL * FELD - FELD / 2;
    bodenFarbe(x, z, c);
    c.lerp(bf[3], glatt(0.9, 0.74, w.neigung(x, z, nv).y));
    c.lerp(bf[2], glatt(WASSER + 0.95, WASSER + 0.3, hoehe(x, z)) * 0.85);
    const s = 0.95 + zu() * 0.1, k = (j * KL + i) * 4;
    bild.data[k] = c.r * 255 * s; bild.data[k + 1] = c.g * 255 * s; bild.data[k + 2] = c.b * 255 * s; bild.data[k + 3] = 255;
  }
  kx.putImageData(bild, 0, 0);
  const G = fein ? 2048 : 1024, gross = document.createElement('canvas'); gross.width = gross.height = G;
  const x2 = gross.getContext('2d'), M = G / FELD, px = v => (v + FELD / 2) * M;
  x2.imageSmoothingQuality = 'high'; x2.drawImage(klein, 0, 0, G, G);
  const rgba = (f, a) => `rgba(${(f.r * 255) | 0},${(f.g * 255) | 0},${(f.b * 255) | 0},${a})`;
  x2.lineCap = x2.lineJoin = 'round';
  for (const [b, a, f] of [[3.4, 0.3, bf[2]], [2.4, 0.4, bf[2]], [1.2, 0.35, FM(revier.boden[2], '#ffffff', 0.18)]]) {
    x2.strokeStyle = rgba(f, a); x2.lineWidth = b * M; x2.beginPath();
    weg.forEach(([x, z], i) => (i ? x2.lineTo(px(x), px(z)) : x2.moveTo(px(x), px(z)))); x2.stroke();
  }
  x2.fillStyle = rgba(bf[2], 0.45); x2.beginPath(); x2.ellipse(px(80), px(-1), 7 * M, 6 * M, 0, 0, TAU); x2.fill();
  const flecken = [FM(revier.gras[1], '#ffffff', 0.1), F(revier.gras[0]), F(revier.busch.licht)];
  for (let i = 0; i < 15000; i++) {
    x2.fillStyle = rgba(flecken[i % 3], 0.2 + zu() * 0.3);
    const s = (0.05 + zu() * 0.12) * M; x2.fillRect(zu() * G, zu() * G, s, s * (0.6 + zu()));
  }
  const schatten = FM(revier.himmel[0], '#05080c', 0.45), lang = klemm(1 / Math.tan(el), 1.6, 3.6);
  for (const typ of ['tanneA', 'tanneB', 'laub', 'tot', 'busch', 'stein']) for (const b of liste[typ]) {
    const baum = typ !== 'busch' && typ !== 'stein', hh = (baum ? 6.2 : 0.8) * b.s * lang * 0.62, br = (typ === 'tot' ? 0.5 : baum ? 1.9 : 0.8) * b.s;
    x2.save(); x2.translate(px(b.x), px(b.z)); x2.rotate(Math.atan2(-sonne.z, -sonne.x)); x2.scale(M, M);
    x2.fillStyle = rgba(schatten, 0.2);
    x2.beginPath();
    if (typ[0] === 't' && typ !== 'tot') { x2.moveTo(0, -br); for (let i = 1; i <= 4; i++) { const t = i / 4; x2.lineTo(hh * t, -br * (1 - t) * 1.05); x2.lineTo(hh * t, -br * (1 - t) * 0.6 - (i < 4 ? 0.25 : 0)); } for (let i = 4; i >= 1; i--) { const t = i / 4; x2.lineTo(hh * t, br * (1 - t) * 0.6 + (i < 4 ? 0.25 : 0)); x2.lineTo(hh * (t - 0.05), br * (1 - t) * 1.05); } x2.lineTo(0, br); }
    else x2.ellipse(hh * 0.5, 0, hh * 0.58, br, 0, 0, TAU);
    x2.fill();
    x2.fillStyle = rgba(bf[2], 0.26); x2.beginPath(); x2.arc(0, 0, br * 0.85, 0, TAU); x2.fill();
    x2.fillStyle = rgba(schatten, 0.26); x2.beginPath(); x2.arc(0, 0, br * 0.45, 0, TAU); x2.fill();
    x2.restore();
  }
  const gl = x2.createRadialGradient(px(LAGER.feuer[0]), px(LAGER.feuer[1]), 0, px(LAGER.feuer[0]), px(LAGER.feuer[1]), 8 * M);
  gl.addColorStop(0, 'rgba(255,168,70,.75)'); gl.addColorStop(0.35, 'rgba(255,130,50,.28)'); gl.addColorStop(1, 'rgba(255,120,40,0)');
  x2.fillStyle = gl; x2.fillRect(px(LAGER.feuer[0] - 8), px(LAGER.feuer[1] - 8), 16 * M, 16 * M);
  const tex = new T.CanvasTexture(gross); tex.flipY = false; tex.anisotropy = 4;

  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { pos.push(i * ZELLE - FELD / 2, H[j * (N + 1) + i], j * ZELLE - FELD / 2); uv.push(i / N, j / N); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); }
  const bg = new T.BufferGeometry();
  bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals();
  g.add(new T.Mesh(bg, new T.MeshLambertMaterial({ map: tex })));

  /* ---------- Bäume zeichnen, in Stücken von 48 m ---------- */
  const wind = (st, art) => {
    st.onBeforeCompile = s => {
      s.uniforms.uZeit = w.zeit;
      s.vertexShader = 'uniform float uZeit;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float wi = sin(uZeit * 1.4 + instanceMatrix[3].x * .21 + instanceMatrix[3].z * .17) + .5 * sin(uZeit * 2.7 + instanceMatrix[3].z * .6);
        transformed.x += wi * ${art};`);
    };
    st.customProgramCacheKey = () => art;
    return st;
  };
  const baumStoff = wind(stoff(), 'position.y * position.y * .0016'), festStoff = stoff();
  w.stuecke = [];
  const STK = 48, o = new T.Object3D();
  for (const typ in liste) {
    const fach = {};
    for (const b of liste[typ]) (fach[Math.floor((b.x + 120) / STK) + ',' + Math.floor((b.z + 120) / STK)] ??= []).push(b);
    for (const k in fach) {
      const l = fach[k], m = new T.InstancedMesh(typen[typ], typ === 'stein' || typ === 'stamm' ? festStoff : baumStoff, l.length);
      l.forEach((b, i) => {
        o.position.set(b.x, hoehe(b.x, b.z) - (typ === 'stein' ? 0.1 : 0.05), b.z); o.rotation.set(0, b.ry, 0); o.scale.setScalar(b.s); o.updateMatrix();
        m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.setScalar(b.t));
      });
      m.frustumCulled = false; g.add(m);
      const [a, b] = k.split(',').map(Number);
      w.stuecke.push({ m, kugel: new T.Sphere(new T.Vector3(a * STK - 120 + STK / 2, 5, b * STK - 120 + STK / 2), 40) });
    }
  }

  /* ---------- Gras rund um den Spieler ---------- */
  const GR = fein ? 1500 : 650, GF = fein ? 25 : 19;
  const gras = new T.InstancedMesh(baueGras(wuerfel(12), { unten: revier.gras[0], licht: revier.gras[1] }),
    wind(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), 'max(position.y, 0.) * .16'), GR);
  const gp = Array.from({ length: GR }, () => [zu() * GF * 2, zu() * GF * 2, zu() * TAU, 0.7 + zu() * 0.8]);
  gras.frustumCulled = false; g.add(gras);
  let gx = 1e9, gz = 1e9;
  w.graeser = (x, z) => {
    if (Math.hypot(x - gx, z - gz) < 1.2) return;
    gx = x; gz = z;
    gp.forEach(([a, b, ry, s], i) => {
      const mod = (v, q) => ((v % q) + q) % q;
      const X = x - GF + mod(a - x, GF * 2), Z = z - GF + mod(b - z, GF * 2), h = hoehe(X, Z);
      let q = s * glatt(GF, GF * 0.7, Math.hypot(X - x, Z - z)) * (0.55 + klemm(r3(X / 5, Z / 5) + 0.4, 0, 1));
      if (h < WASSER + 0.25 || wegAbstand(X, Z) < 1.3 || Math.hypot(X - 80, Z + 1) < 6.5 || Math.hypot(X - x, Z - z) < 1.3) q = 0;
      o.position.set(X, h, Z); o.rotation.set(0, ry, 0); o.scale.setScalar(q || 0.0001); o.updateMatrix(); gras.setMatrixAt(i, o.matrix);
    });
    gras.instanceMatrix.needsUpdate = true;
  };

  /* ---------- Himmel, Berge, Wasser ---------- */
  const hu = {
    oben: { value: F(revier.himmel[0]) }, mitte: { value: F(revier.himmel[1]) }, unten: { value: F(revier.himmel[2]) }, nebel: { value: nebelF.clone() },
    sonne: { value: sonne }, sf: { value: F(so.farbe) }, hof: { value: F(so.hof) }, r: { value: so.r }, mond: { value: so.mond || 0 },
    wf: { value: F(revier.wolke) }, zeit: w.zeit, warm: { value: 0 },
  };
  const himmel = new T.Mesh(new T.SphereGeometry(420, 24, 16), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: hu,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 oben, mitte, unten, nebel, sonne, sf, hof, wf; uniform float r, mond, zeit, warm;
      float z(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(z(i),z(i+vec2(1,0)),f.x), mix(z(i+vec2(0,1)),z(i+vec2(1,1)),f.x), f.y); }
      void main(){ vec3 e = normalize(d); float y = e.y;
        vec3 c = mix(unten, mitte, smoothstep(.02,.3,y)); c = mix(c, oben, smoothstep(.2,.8,y));
        float s = max(dot(e, sonne), 0.);
        c += hof * (pow(s, 7.) * .28 + pow(s, 48.) * .4) * (1. - warm);
        vec2 p = e.xz / (abs(y) + .16) * vec2(2.4, 1.1) + vec2(zeit * .006, 0.);
        float w = n(p) * .55 + n(p * 2.3) * .3 + n(p * 5.1) * .15;
        c = mix(c, wf + hof * pow(s, 5.) * .25, smoothstep(.5, .74, w) * smoothstep(.03, .2, y) * (1. - smoothstep(.45, .95, y)) * .62 * (1. - warm));
        vec3 sc = sf; if (mond > .5) { vec3 q = (e - sonne) * 34.; sc *= .84 + .2 * n(q.yz * 1.1 + 3.) + .08 * n(q.yz * 3.); }
        c = mix(c, sc, smoothstep(r, r + .0004, s) * (1. - warm));
        c = mix(nebel, c, smoothstep(-.02, .13, y)); gl_FragColor = vec4(c, 1.); }`,
  }));
  himmel.renderOrder = -10; himmel.frustumCulled = false; g.add(himmel);
  let sterne = null;
  if (revier.sterne) {
    const p = []; for (let i = 0; i < 500; i++) { const a = zu() * TAU, y = 0.12 + zu() * 0.88, q = Math.sqrt(1 - y * y); p.push(Math.cos(a) * q * 400, y * 400, Math.sin(a) * q * 400); }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    sterne = new T.Points(sg, new T.PointsMaterial({ color: '#fff7e0', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    sterne.renderOrder = -9; sterne.frustumCulled = false; g.add(sterne);
  }
  const bergStoff = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
  [[370, 118, 0.3], [300, 82, 0.5], [225, 56, 0.72]].forEach(([R, hh, dunst], q) => {
    const m = new Netz(), K = 84, fuss = nebelF, grat = F(revier.himmel[1]).lerp(F(revier.himmel[0]), 0.62 - q * 0.05).lerp(F(revier.tanne.innen), q * 0.24).lerp(nebelF, (1 - dunst) * 0.55);
    const hz = i => { const a = (i % K) * 1.7; return hh * (0.5 + 0.5 * Math.abs(r1(a * 0.21 + q * 9, q * 5)) + 0.32 * r2(a * 0.9, q * 7) + (q === 2 ? 0.06 * (i % 2) : 0)); };
    for (let i = 0; i < K; i++) {
      const a = (i / K) * TAU, b = ((i + 1) / K) * TAU, p1 = [Math.cos(a) * R, 0, Math.sin(a) * R], p2 = [Math.cos(b) * R, 0, Math.sin(b) * R];
      const t1 = [p1[0], hz(i), p1[2]], t2 = [p2[0], hz(i + 1), p2[2]], hell = grat.clone().lerp(F(revier.wolke), i % 3 === 0 ? 0.1 : 0);
      m.aussen([p1[0] * 3, 0, p1[2] * 3], [p1[0], -10, p1[2]], [p2[0], -10, p2[2]], t1, fuss, fuss, hell);
      m.aussen([p1[0] * 3, 0, p1[2] * 3], [p2[0], -10, p2[2]], t2, t1, fuss, hell, hell);
    }
    const b = new T.Mesh(m.bau(), bergStoff); b.material.side = T.DoubleSide; b.renderOrder = -8 + q; b.frustumCulled = false; g.add(b);
  });
  const wu = { zeit: w.zeit, tief: { value: F(revier.himmel[0]).lerp(F(revier.boden[2]), 0.45) }, hell: { value: F(revier.himmel[2]).lerp(F(revier.himmel[1]), 0.35) }, nebel: { value: szene.fog.color }, sicht: { value: new T.Vector2(...revier.sicht) }, sonne: hu.sonne, sf: hu.hof };
  for (const [wx, wz, wr] of revier.wasser) {
    const m = new T.Mesh(new T.CircleGeometry(wr * 1.42, 28).rotateX(-Math.PI / 2), new T.ShaderMaterial({
      uniforms: wu, transparent: true,
      vertexShader: 'varying vec3 p; varying vec3 q; void main(){ vec4 w = modelMatrix * vec4(position,1.); p = w.xyz; q = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 p; varying vec3 q; uniform float zeit; uniform vec3 tief, hell, nebel, sonne, sf; uniform vec2 sicht;
        void main(){ float l = length(q); vec3 v = q / l;
          float r = sin(p.x * 1.9 + zeit * 1.1 + sin(p.z * 1.3)) * sin(p.z * 2.6 - zeit * .8 + sin(p.x * .7) * 2.);
          float f = pow(1. - abs(v.y), 2.2); vec3 c = mix(tief, hell, clamp(f + r * .08, 0., 1.));
          vec3 rf = reflect(v, normalize(vec3(r * .1, 1., r * .07))); c += sf * pow(max(dot(rf, sonne), 0.), 60.) * .8;
          c += step(.93, r) * .1; gl_FragColor = vec4(mix(c, nebel, smoothstep(sicht.x, sicht.y, l)), .92); }`,
    }));
    m.position.set(wx, WASSER, wz); g.add(m);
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

  /* ---------- Lager ---------- */
  const stelle = (m, x, z, ry = 0) => { m.position.set(x, hoehe(x, z), z); m.rotation.y = ry; g.add(m); return m; };
  stelle(baueHuette(), ...LAGER.huette, -Math.PI / 2 + 0.25);
  w.feuer = stelle(baueFeuer(), ...LAGER.feuer);
  stelle(baueKiste(), ...LAGER.kiste, -1.9);
  stelle(baueSchild(revier.name), ...LAGER.schild, Math.PI / 2 - 0.5);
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
  w.sonnenLicht = new T.DirectionalLight(F(L[0]), L[1]); w.sonnenLicht.position.copy(sonne).setY(Math.max(sonne.y, 0.42)).multiplyScalar(50);
  w.himmelsLicht = new T.HemisphereLight(F(L[2]), F(L[3]), L[4]);
  w.lampe = new T.SpotLight('#ffe9c0', 0, 46, 0.5, 0.75, 1);
  w.feuerLicht = new T.PointLight('#ff8a3c', 0, 17, 1.4); w.feuerLicht.position.set(LAGER.feuer[0], hoehe(...LAGER.feuer) + 1, LAGER.feuer[1]);
  w.lampe.target = new T.Object3D(); szene.add(w.sonnenLicht, w.himmelsLicht, w.lampe, w.lampe.target, w.feuerLicht);
  w.flacker = 1; w.lampeSoll = 0;
  /* Für die Fußabdrücke, die ihr Licht selbst ausrechnen */
  w.licht = { lp: { value: w.lampe.position }, ld: { value: new T.Vector3() }, li: { value: 0 }, umg: { value: 1 } };

  const vorn = new T.Vector3(), frust = new T.Frustum(), pm = new T.Matrix4();
  w.schritt = (zeit, kamera, pxHoehe) => {
    w.zeit.value = zeit;
    const p = kamera.position;
    himmel.position.copy(p); if (sterne) sterne.position.copy(p);
    lu.auge.value.copy(p); lu.gr.value = pxHoehe / 900;
    w.graeser(p.x, p.z);
    w.feuer.userData.flammen.forEach((f, i) => { f.scale.set(1 + Math.sin(zeit * 9 + i * 2) * 0.12, 0.9 + Math.sin(zeit * 13 + i * 1.7) * 0.2, 1 + Math.cos(zeit * 8 + i) * 0.12); f.rotation.y = zeit * (1 + i); });
    kamera.getWorldDirection(vorn);
    w.lampe.position.copy(p).addScaledVector(vorn, -0.4); w.lampe.position.y += 0.15;
    w.lampe.target.position.copy(p).addScaledVector(vorn, 12);
    w.lampe.intensity = w.lampeSoll * w.flacker; w.licht.ld.value.copy(vorn); w.licht.li.value = w.lampe.intensity;
    w.feuerLicht.intensity = w.feuerSoll * (0.85 + Math.sin(zeit * 11) * 0.08 + Math.sin(zeit * 17.3) * 0.07);
    frust.setFromProjectionMatrix(pm.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse));
    const weit = revier.sicht[1] + 40;
    for (const s of w.stuecke) s.m.visible = s.kugel.center.distanceTo(p) < weit && frust.intersectsSphere(s.kugel);
  };

  /* Alle Farben hängen von zwei Dingen ab: Wie dunkel ist es (0 bis 1), und läuft das Wärmebild? */
  let heiss = false, dunkel = 0, dunst = 0;
  const weiss = F('#ffffff'), nachtF = F(revier.nacht), ton = new T.Color(), lichtTon = new T.Color(), tiefF = wu.tief.value.clone(), hellF = wu.hell.value.clone(), leuchtet = art === 'gluehwurm' || art === 'asche';
  const farben = () => {
    const an = heiss, k = dunkel;
    ton.copy(weiss).lerp(nachtF, k); lichtTon.copy(weiss).lerp(nachtF.clone().multiplyScalar(1.75), k);
    const s = (u, f, kalt) => (an ? u.value.set(kalt) : u.value.set(f).multiply(ton));
    hu.warm.value = an ? 1 : 0;
    s(hu.oben, revier.himmel[0], '#0a0620'); s(hu.mitte, revier.himmel[1], '#150b38'); s(hu.unten, revier.himmel[2], '#241255'); s(hu.nebel, revier.nebel, '#1d1048'); s(hu.wf, revier.wolke, '#150b38');
    if (so.mond) hu.hof.value.set(so.hof).multiplyScalar(1 - k * 0.55); else { hu.hof.value.set(so.hof).multiply(ton); hu.sf.value.set(so.farbe).multiply(ton); }
    szene.fog.color.copy(hu.nebel.value); szene.fog.near = an ? 4 : revier.sicht[0] * (1 - k * 0.6) * (1 - dunst * 0.6); szene.fog.far = an ? 90 : misch(misch(revier.sicht[1], Math.min(revier.sicht[1], 64), k), 34, dunst); wu.sicht.value.set(szene.fog.near, szene.fog.far);
    bergStoff.color.copy(an ? F('#2a1f66') : ton);
    wu.tief.value.copy(tiefF).multiply(ton); wu.hell.value.copy(hellF).multiply(ton);
    if (an) {
      w.sonnenLicht.color.set('#3a2a9a'); w.sonnenLicht.intensity = 0.5; w.himmelsLicht.color.set('#3d3ab8'); w.himmelsLicht.groundColor.set('#160a3a'); w.himmelsLicht.intensity = 0.85; w.lampeSoll = 0; w.feuerSoll = 0;
    } else {
      w.sonnenLicht.color.set(L[0]).multiply(lichtTon); w.sonnenLicht.intensity = L[1]; w.himmelsLicht.color.set(L[2]).multiply(lichtTon); w.himmelsLicht.groundColor.set(L[3]).multiply(lichtTon); w.himmelsLicht.intensity = L[4];
      w.lampeSoll = (revier.id === 'frostkamm' ? 1.05 : 1.75) * glatt(0.3, 0.72, k); w.feuerSoll = 1.7 * k;
    }
    w.licht.umg.value = misch(1, 0.3, k); if (sterne) sterne.material.opacity = an ? 0.2 : 0.85 * revier.sterne * glatt(0.35, 0.85, k);
    if (an) lu.f.value.set('#4a3fb0'); else { lu.f.value.set(luftF); if (!leuchtet) lu.f.value.multiply(lichtTon).multiplyScalar(1 + k * 0.6); }
  };
  w.waerme = an => { heiss = an; farben(); };
  w.dunkelheit = k => { if (Math.abs(k - dunkel) > 0.004) { dunkel = k; farben(); } };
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
