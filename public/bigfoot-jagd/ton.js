'use strict';
/* Bigfoot-Jagd – alle Geräusche werden live erzeugt (Web Audio), es gibt keine Tondateien. */

const Ton = (() => {
  let ac = null, haupt, echo, wind, windG, droehnG, schrillG, laut = 0.8, rausch, naechstesTier = 0, regenG, regenF, dachG, sturm = 0, nass = 0;

  function start() {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
    const K = window.AudioContext || window.webkitAudioContext;
    if (!K) return;
    try { ac = new K(); } catch { return; }
    haupt = ac.createGain(); haupt.gain.value = laut;
    const presse = ac.createDynamicsCompressor(); haupt.connect(presse); presse.connect(ac.destination);
    rausch = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = rausch.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 2.2, ac.sampleRate);
    for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) { const t = i / q.length; q[i] = (Math.random() * 2 - 1) * (1 - t) ** 3.2 * (t < 0.03 ? 0.1 : 1); } }
    const hall = ac.createConvolver(); hall.buffer = ir;
    echo = ac.createGain(); echo.gain.value = 0.5; echo.connect(hall); hall.connect(haupt);
    wind = ac.createBufferSource(); wind.buffer = rausch; wind.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 330; f.Q.value = 0.6;
    windG = ac.createGain(); windG.gain.value = 0.05; wind.connect(f); f.connect(windG); windG.connect(haupt); wind.start();
    /* Regen: helles Rauschen, im Haus dumpf und mit Trommeln auf dem Dach */
    const regen = ac.createBufferSource(); regen.buffer = rausch; regen.loop = true; const rh = ac.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 1300;
    regenF = ac.createBiquadFilter(); regenF.type = 'lowpass'; regenF.frequency.value = 9000; regenG = ac.createGain(); regenG.gain.value = 0; regen.connect(rh); rh.connect(regenF); regenF.connect(regenG); regenG.connect(haupt); regen.start(0, 0.7);
    const dach = ac.createBufferSource(); dach.buffer = rausch; dach.loop = true; const df = ac.createBiquadFilter(); df.type = 'bandpass'; df.frequency.value = 420; df.Q.value = 0.8; dachG = ac.createGain(); dachG.gain.value = 0; dach.connect(df); df.connect(dachG); dachG.connect(haupt); dach.start(0, 1.3);
    /* Dauerton, der mit der Angst anschwillt: unten ein Dröhnen, oben ein schiefer Akkord */
    droehnG = ac.createGain(); droehnG.gain.value = 0; droehnG.connect(haupt); schrillG = ac.createGain(); schrillG.gain.value = 0; schrillG.connect(echo); schrillG.connect(haupt);
    const tp = ac.createBiquadFilter(); tp.type = 'lowpass'; tp.frequency.value = 170; tp.connect(droehnG);
    for (const [form, f, z] of [['sawtooth', 41.2, tp], ['sawtooth', 43.9, tp], ['triangle', 82, tp], ['sine', 587, schrillG], ['sine', 622, schrillG], ['sine', 663, schrillG], ['triangle', 1245, schrillG]]) {
      const o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.type = form; o.frequency.value = f; g.gain.value = f > 1000 ? 0.12 : 0.5;
      l.frequency.value = f > 500 ? 4 + (f % 3) : 0.13; lg.gain.value = f > 500 ? 0.3 : 0.2; l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(z); o.start(); l.start();
    }
  }

  const an = () => ac && ac.state === 'running' && laut > 0;
  function weg(pan, vol, hall = 0) {
    const g = ac.createGain(); g.gain.value = vol;
    let e = g;
    if (ac.createStereoPanner) { e = ac.createStereoPanner(); e.pan.value = klemm(pan, -1, 1); g.connect(e); }
    e.connect(haupt); if (hall) { const h = ac.createGain(); h.gain.value = hall; e.connect(h); h.connect(echo); }
    return g;
  }
  function huelle(g, t, a, h, r, v = 1) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + a + h); g.gain.exponentialRampToValueAtTime(0.0001, t + a + h + r); }
  function stoss(ziel, t, dauer, art, freq, q, v) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = rausch; f.type = art; f.frequency.value = freq; f.Q.value = q; huelle(g, t, 0.004, 0, dauer, v);
    s.connect(f); f.connect(g); g.connect(ziel); s.start(t, Math.random()); s.stop(t + dauer + 0.1); return f;
  }
  function ton(ziel, t, form, f0, f1, dauer, v, a = 0.005) {
    const o = ac.createOscillator(), g = ac.createGain(); o.type = form; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dauer);
    huelle(g, t, a, 0, dauer, v); o.connect(g); g.connect(ziel); o.start(t); o.stop(t + dauer + a + 0.1); return o;
  }

  const S = {
    start,
    lautstaerke(v) { laut = v; if (haupt) haupt.gain.value = v; },
    pause(p) { if (ac) (p ? ac.suspend() : ac.resume()).catch(() => {}); },
    schritt(v, schnee) { const t = ac.currentTime, z = weg(0, v); stoss(z, t, 0.09, 'lowpass', schnee ? 1700 : 520, 0.7, 1); stoss(z, t + 0.03, 0.11, 'bandpass', schnee ? 3200 : 1900, 0.9, 0.35); },
    stampf(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.15); ton(z, t, 'sine', 78, 38, 0.18, 1); stoss(z, t, 0.12, 'lowpass', 260, 0.7, 0.9); },
    ast(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.5); stoss(z, t, 0.05, 'bandpass', 2100, 2, 1.6); stoss(z, t + 0.05, 0.07, 'bandpass', 1300, 2, 1); },
    schuss() { const t = ac.currentTime, z = weg(0.1, 0.55, 0.25); stoss(z, t, 0.16, 'highpass', 900, 0.6, 0.9); ton(z, t, 'triangle', 210, 60, 0.12, 0.9); },
    pfeilschuss(pan, v) { const t = ac.currentTime, z = weg(pan, v * 0.6, 0.35); stoss(z, t, 0.16, 'highpass', 900, 0.6, 0.9); ton(z, t, 'triangle', 210, 60, 0.12, 0.8); },
    /* schief: so klingt es, wenn der Bigfoot einen Ruf nachahmt. Ein bisschen zu tief und zu langsam. */
    ruf2(pan, v, schief) { const t = ac.currentTime, z = weg(pan, v * 0.35, schief ? 0.6 : 0.3), q = schief ? 0.86 : 1; for (const [d, f] of [[0, 620], [schief ? 0.2 : 0.13, 830]]) ton(z, t + d, 'triangle', f * q, f * q * (schief ? 0.94 : 1.04), schief ? 0.17 : 0.11, 1); },
    leer() { stoss(weg(0.1, 0.25), ac.currentTime, 0.03, 'bandpass', 2600, 4, 1); },
    laden() { const t = ac.currentTime, z = weg(0.15, 0.22); stoss(z, t, 0.04, 'bandpass', 1800, 5, 1.6); stoss(z, t + 0.22, 0.05, 'bandpass', 1100, 5, 2); ton(z, t + 0.22, 'square', 190, 140, 0.03, 0.2); },
    treffer(pan) { const t = ac.currentTime, z = weg(pan, 0.6, 0.2); stoss(z, t, 0.08, 'bandpass', 700, 1, 1.4); ton(z, t, 'sine', 880, 1320, 0.16, 0.35); ton(z, t + 0.07, 'sine', 1320, 1760, 0.2, 0.25); },
    rumms(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.25); ton(z, t, 'sine', 95, 34, 0.32, 1.4); stoss(z, t, 0.16, 'lowpass', 420, 0.8, 1.4); stoss(z, t + 0.03, 0.06, 'bandpass', 1500, 2, 0.7); },
    holzbruch(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.3); ton(z, t, 'sine', 110, 40, 0.3, 1.2); for (let i = 0; i < 6; i++) stoss(z, t + i * 0.045 + Math.random() * 0.02, 0.07, 'bandpass', 900 + Math.random() * 1600, 2.5, 1.5); },
    tuer(pan, v) { const t = ac.currentTime, z = weg(pan, v * 0.8, 0.2); ton(z, t, 'sawtooth', 240, 150, 0.22, 0.2); stoss(z, t + 0.24, 0.07, 'lowpass', 700, 1, 1.2); },
    haemmern(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.2); for (let i = 0; i < 4; i++) { stoss(z, t + i * 0.17, 0.05, 'bandpass', 1100, 3, 1.3); ton(z, t + i * 0.17, 'triangle', 260, 170, 0.06, 0.6); } },
    holz(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.3); stoss(z, t, 0.05, 'bandpass', 900, 3, 1.3); ton(z, t, 'triangle', 320, 180, 0.06, 0.7); },
    klopfen(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.9); for (let i = 0; i < 3; i++) { const q = t + i * 0.55 + (i === 2 ? 0.1 : 0); ton(z, q, 'triangle', 420, 210, 0.1, 1); stoss(z, q, 0.05, 'bandpass', 1100, 3, 0.9); } },
    bruellen(pan, v, tief = 1) {
      const t = ac.currentTime, z = weg(pan, v, 0.45), d = 1.35, g = ac.createGain(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter();
      huelle(g, t, 0.09, 0.75, 0.55, 0.9); f1.type = 'bandpass'; f1.Q.value = 1.6; f1.frequency.setValueAtTime(380, t); f1.frequency.linearRampToValueAtTime(760, t + 0.35); f1.frequency.linearRampToValueAtTime(300, t + d);
      f2.type = 'lowpass'; f2.frequency.value = 1500;
      for (const [q, k] of [[1, 0.8], [1.503, 0.5], [0.5, 0.8]]) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95 * q * tief, t); o.frequency.linearRampToValueAtTime(150 * q * tief, t + 0.3); o.frequency.linearRampToValueAtTime(70 * q * tief, t + d);
        const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 27; lg.gain.value = 22 * q; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 1.6);
        const og = ac.createGain(); og.gain.value = k; o.connect(og); og.connect(f1); og.connect(f2); o.start(t); o.stop(t + 1.6);
      }
      f1.connect(g); const fg = ac.createGain(); fg.gain.value = 0.3; f2.connect(fg); fg.connect(g); g.connect(z); stoss(z, t + 0.05, 1.0, 'bandpass', 900, 0.8, 0.35);
    },
    heulen(pan, v, tief = 1) {
      const t = ac.currentTime, z = weg(pan, v, 1.1);
      for (const [form, q, k] of [['triangle', 1, 0.8], ['sawtooth', 1.005, 0.12], ['sine', 2, 0.18]]) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = form;
        o.frequency.setValueAtTime(190 * q * tief, t); o.frequency.exponentialRampToValueAtTime(470 * q * tief, t + 0.6); o.frequency.setValueAtTime(470 * q * tief, t + 1.1); o.frequency.exponentialRampToValueAtTime(230 * q * tief, t + 2.1);
        huelle(g, t, 0.35, 0.9, 0.9, k); o.connect(g); g.connect(z); o.start(t); o.stop(t + 2.4);
      }
    },
    schnarchen(v) { const t = ac.currentTime, z = weg(0, v, 0.1); const f = stoss(z, t, 0.9, 'bandpass', 240, 3, 1.6); f.frequency.linearRampToValueAtTime(420, t + 0.8); ton(z, t + 1.1, 'sine', 900, 500, 0.5, 0.05, 0.1); },
    herz(v) { const t = ac.currentTime, z = weg(0, v); ton(z, t, 'sine', 62, 40, 0.13, 1); ton(z, t + 0.19, 'sine', 55, 36, 0.15, 0.7); },
    au() { const t = ac.currentTime, z = weg(0, 0.8, 0.2); ton(z, t, 'sine', 130, 34, 0.4, 1); stoss(z, t, 0.25, 'lowpass', 600, 0.7, 1.4); },
    wurf(pan) { stoss(weg(pan, 0.4, 0.1), ac.currentTime, 0.4, 'bandpass', 600, 1.5, 1).frequency.linearRampToValueAtTime(1500, ac.currentTime + 0.35); },
    kraehen(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.6); for (let i = 0; i < 4; i++) { const o = ton(z, t + i * 0.27 + Math.random() * 0.1, 'sawtooth', 760, 520, 0.16, 0.35, 0.02); o.detune.value = Math.random() * 300 - 150; } },
    netz(pan) { const t = ac.currentTime, z = weg(pan, 0.6, 0.3); stoss(z, t, 0.25, 'bandpass', 1400, 1, 1.2); ton(z, t, 'triangle', 500, 120, 0.3, 0.5); },
    ruf() { const t = ac.currentTime, z = weg(0, 0.4, 0.8); for (const [d, a, b] of [[0, 260, 340], [0.45, 280, 420]]) { ton(z, t + d, 'sawtooth', a, b, 0.4, 0.35, 0.05); ton(z, t + d, 'triangle', a, b, 0.4, 0.6, 0.05); } },
    foto() { const t = ac.currentTime, z = weg(0, 0.5); stoss(z, t, 0.03, 'highpass', 2500, 1, 1.4); stoss(z, t + 0.09, 0.05, 'highpass', 1800, 1, 1.4); },
    klick() { ton(weg(0, 0.16), ac.currentTime, 'triangle', 520, 380, 0.05, 1); },
    fund() { const t = ac.currentTime, z = weg(0, 0.22, 0.2); [523, 659, 784].forEach((f, i) => ton(z, t + i * 0.08, 'triangle', f, f, 0.18, 0.8)); },
    kauf() { const t = ac.currentTime, z = weg(0, 0.22, 0.15); [392, 587, 784].forEach((f, i) => ton(z, t + i * 0.06, 'square', f, f, 0.1, 0.3)); stoss(z, t + 0.2, 0.1, 'highpass', 5000, 1, 0.5); },
    sieg() { const t = ac.currentTime, z = weg(0, 0.28, 0.5); [[0, 392], [0.16, 523], [0.32, 659], [0.52, 784], [0.52, 523], [0.52, 659]].forEach(([d, f]) => ton(z, t + d, 'triangle', f, f, 0.7, 0.6, 0.02)); },
    verloren() { const t = ac.currentTime, z = weg(0, 0.28, 0.5); [[0, 392], [0.25, 349], [0.5, 311], [0.8, 262]].forEach(([d, f]) => ton(z, t + d, 'triangle', f, f * 0.98, 0.6, 0.6, 0.03)); },
    piep(h) { ton(weg(0, 0.12), ac.currentTime, 'sine', h ? 1500 : 900, h ? 1900 : 700, 0.08, 1); },
    angst(a) { const t = ac.currentTime; droehnG.gain.setTargetAtTime(0.03 + 0.24 * a * a, t, 0.4); schrillG.gain.setTargetAtTime(0.045 * glatt(0.5, 1, a), t, 0.35); },
    /* Schreckmoment: schiefer Streicherschlag */
    schreck(v = 1) {
      const t = ac.currentTime, z = weg(0, 0.4 * v, 0.7), g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5200, t); f.frequency.exponentialRampToValueAtTime(500, t + 1.3); huelle(g, t, 0.008, 0.16, 1.2, 0.55); f.connect(g); g.connect(z);
      for (const q of [233, 247, 349, 370, 523, 554, 932, 988]) { const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(q * 0.94, t); o.frequency.exponentialRampToValueAtTime(q * 1.03, t + 0.07); o.frequency.linearRampToValueAtTime(q * 0.985, t + 1.3); og.gain.value = 0.17; o.connect(og); og.connect(f); o.start(t); o.stop(t + 1.5); }
      ton(z, t, 'sine', 95, 32, 0.7, 1); stoss(z, t, 0.12, 'highpass', 2500, 0.7, 0.8);
    },
    atmen(pan, v) { const t = ac.currentTime, z = weg(pan, v, 0.12); for (const [d, l, a, b, q] of [[0, 0.7, 420, 760, 0.7], [0.95, 1.1, 620, 260, 1.2]]) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = rausch; f.type = 'bandpass'; f.Q.value = 1.7; f.frequency.setValueAtTime(a, t + d); f.frequency.linearRampToValueAtTime(b, t + d + l); huelle(g, t + d, l * 0.45, 0, l * 0.55, q); s.connect(f); f.connect(g); g.connect(z); s.start(t + d, Math.random()); s.stop(t + d + l + 0.1); } const r = ton(z, t + 0.95, 'sawtooth', 58, 41, 0.9, 0.16, 0.25); r.detune.value = 20; },
    schrei(pan, v) { const t = ac.currentTime, z = weg(pan, v, 1.4); for (const [q, k] of [[1, 0.5], [1.51, 0.22], [2.04, 0.16]]) { const o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(420 * q, t); o.frequency.exponentialRampToValueAtTime(980 * q, t + 0.35); o.frequency.setValueAtTime(980 * q, t + 0.8); o.frequency.exponentialRampToValueAtTime(330 * q, t + 1.7); l.frequency.value = 13; lg.gain.value = 45 * q; l.connect(lg); lg.connect(o.frequency); const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 0.8; huelle(g, t, 0.12, 0.6, 1, k); o.connect(f); f.connect(g); g.connect(z); o.start(t); l.start(t); o.stop(t + 2); l.stop(t + 2); } },
    husch(pan) { const f = stoss(weg(pan, 0.6, 0.4), ac.currentTime, 0.7, 'bandpass', 300, 1.2, 1.3); f.frequency.linearRampToValueAtTime(1300, ac.currentTime + 0.3); f.frequency.linearRampToValueAtTime(260, ac.currentTime + 0.7); },
    blubbern(pan, v) { const z = weg(pan, v, 0.3), t = ac.currentTime; for (let i = 0; i < 7; i++) { const s = t + i * 0.09 + Math.random() * 0.08, f = 130 + Math.random() * 190; ton(z, s, 'sine', f, f * 2.1, 0.09, 0.5); } },
    platsch(pan, v) { const z = weg(pan, v, 0.5), t = ac.currentTime; stoss(z, t, 0.5, 'bandpass', 900, 0.6, 1.5); stoss(z, t + 0.05, 0.9, 'lowpass', 420, 0.7, 1); ton(z, t, 'sine', 120, 45, 0.25, 0.8); },
    schnee(pan, v) { const z = weg(pan, v, 0.3), t = ac.currentTime; for (const d of [0, 0.06, 0.13]) stoss(z, t + d, 0.28, 'bandpass', 1700 - d * 6000, 0.8, 1.3); ton(z, t, 'sine', 85, 38, 0.3, 0.9); },
    /* Wetter: wie stark es regnet und stürmt (0 bis 1), und ob man unter einem Dach steht */
    wetter(regen, wind, drinnen) { const t = ac.currentTime; nass = regen; sturm = wind; regenG.gain.setTargetAtTime(regen * (drinnen ? 0.035 : 0.075), t, 0.6); regenF.frequency.setTargetAtTime(drinnen ? 700 : 9000, t, 0.3); dachG.gain.setTargetAtTime(drinnen ? regen * 0.11 : 0, t, 0.4); },
    /* Donner: erst ein Krachen (nur wenn der Blitz nah war), dann langes Grollen */
    donner(pan, v, nah) {
      const t = ac.currentTime, z = weg(pan, v, 0.6); if (nah) { stoss(z, t, 0.22, 'bandpass', 1400, 0.7, 1.6); stoss(z, t + 0.06, 0.3, 'bandpass', 700, 0.8, 1.2); }
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = rausch; f.type = 'lowpass'; f.frequency.setValueAtTime(nah ? 420 : 200, t); f.frequency.exponentialRampToValueAtTime(70, t + 3.4);
      g.gain.setValueAtTime(0.0001, t); for (const [d, w] of [[0.06, 1.5], [0.5, 0.6], [0.9, 1.1], [1.5, 0.45], [2.1, 0.7], [2.9, 0.25], [4.2, 0.0001]]) g.gain.linearRampToValueAtTime(w, t + d);
      s.connect(f); f.connect(g); g.connect(z); s.start(t, Math.random()); s.stop(t + 4.4); ton(z, t, 'sine', 55, 28, 1.6, 0.9, 0.05);
    },
    /* Tiefes Knurren aus der Kehle */
    knurren(pan, v, tief = 1) {
      const t = ac.currentTime, z = weg(pan, v, 0.25), d = 1.7, g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(520, t + d * 0.6); f.frequency.linearRampToValueAtTime(220, t + d); huelle(g, t, 0.25, d - 0.75, 0.5, 0.9);
      for (const [q, k] of [[1, 0.9], [1.5, 0.35], [2.02, 0.3]]) { const o = ac.createOscillator(), og = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(58 * q * tief, t); o.frequency.linearRampToValueAtTime(74 * q * tief, t + d * 0.6); o.frequency.linearRampToValueAtTime(52 * q * tief, t + d);
        og.gain.value = k * 0.5; l.frequency.value = 24 + q * 3; lg.gain.value = k * 0.5; l.connect(lg); lg.connect(og.gain); o.connect(og); og.connect(f); o.start(t); l.start(t); o.stop(t + d + 0.1); l.stop(t + d + 0.1); }
      f.connect(g); g.connect(z); const n = stoss(z, t + 0.1, d - 0.3, 'bandpass', 500, 1.2, 0.25); n.frequency.linearRampToValueAtTime(900, t + d * 0.6);
    },
    zischen(pan, v) { const t = ac.currentTime, f = stoss(weg(pan, v * 0.5, 0.05), t, 0.5, 'highpass', 3800, 0.7, 0.9); f.frequency.linearRampToValueAtTime(5200, t + 0.25); },
    lampe() { const z = weg(0.1, 0.12); for (const d of [0, 0.09, 0.3]) stoss(z, ac.currentTime + d, 0.03, 'bandpass', 3400, 6, 1.5); },
    /* Wind, Grillen, Eulen. Ist er in der Nähe, verstummt alles. */
    umwelt(zeit, art, angst = 0) {
      /* Im Sturm heult der Wind in Böen */
      windG.gain.setTargetAtTime(0.035 + 0.03 * Math.sin(zeit * 0.23) * Math.sin(zeit * 0.11 + 1) + (art === 'frostkamm' ? 0.06 : 0) + sturm * (0.14 + 0.1 * Math.sin(zeit * 0.9) * Math.sin(zeit * 0.37 + 2)), ac.currentTime, 0.5);
      if (zeit < naechstesTier) return;
      naechstesTier = zeit + 2.5 + Math.random() * 6; if (angst > 0.36 || nass > 0.3 || sturm > 0.4) return;
      const t = ac.currentTime, pan = Math.random() * 2 - 1;
      /* Im Geisterdorf ist es still. Ab und zu knarrt etwas. */
      if (art === 'frostkamm' || art === 'blutmond' || art === 'geisterdorf') { if (Math.random() < 0.3) S.ast(pan, 0.05); else if (art === 'geisterdorf' && Math.random() < 0.25) S.tuer(pan, 0.12); return; }
      if (art === 'nebelsee') { const z = weg(pan, 0.05, 0.6); for (let i = 0; i < 4; i++) ton(z, t + i * 0.13, 'sine', 2300 + Math.random() * 900, 2900, 0.09, 0.7, 0.01); return; }
      if (Math.random() < 0.3) { const z = weg(pan, 0.09, 1); for (const d of [0, 0.42, 0.62]) ton(z, t + d, 'sine', 390, 350, d ? 0.18 : 0.3, 1, 0.04); return; }
      const z = weg(pan, 0.018, 0.2); for (let i = 0; i < 14; i++) ton(z, t + i * 0.055 + (i > 6 ? 0.25 : 0), 'sine', 4300, 4200, 0.03, 1, 0.004);
    },
  };
  /* Solange der Ton aus oder gesperrt ist, passiert einfach nichts */
  for (const k in S) if (!['start', 'lautstaerke', 'pause'].includes(k)) { const f = S[k]; S[k] = (...a) => { if (an()) f(...a); }; }
  return S;
})();
