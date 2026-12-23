'use strict';
/* Bigfoot-Jagd – die acht spielbaren Figuren als 3D-Modelle. Was sie können, steht in regeln.js.
   Die Figuren schauen nach +z, ihre rechte Hand ist bei -x. */

const AUSSEHEN = {
  mia: { haut: '#d79a6c', haar: '#7a3b1e', jacke: '#7b5a38', hose: '#4a4030', schuh: '#3a2718', aermel: '#47713c', hand: '#8a5a34', breite: 0.94, groesse: 0.97 },
  anton: { haut: '#e0a884', haar: '#b9b4a8', jacke: '#58683a', hose: '#5b4a34', schuh: '#33241a', aermel: '#4f5e34', hand: '#7a5230', breite: 1.06, groesse: 1 },
  frieda: { haut: '#eab795', haar: '#e6e2dc', jacke: '#8d4a78', hose: '#5a2f55', schuh: '#4a3026', aermel: '#a75a8e', hand: '#eab795', breite: 1.02, groesse: 0.9 },
  jamal: { haut: '#6d432a', haar: '#17110f', jacke: '#1f9aa6', hose: '#20262e', schuh: '#f2f2ea', aermel: '#1f9aa6', hand: '#6d432a', breite: 0.95, groesse: 1.02 },
  selma: { haut: '#b97b50', haar: '#241a1c', jacke: '#e9ece6', hose: '#2f5f6a', schuh: '#2a2f33', aermel: '#e9ece6', hand: '#3f8f9a', breite: 0.95, groesse: 0.98 },
  bruno: { haut: '#dc9c78', haar: '#5a2f18', jacke: '#b8322a', hose: '#33496b', schuh: '#5a3a20', aermel: '#b8322a', hand: '#c79a52', breite: 1.3, groesse: 1.07 },
  nuri: { haut: '#a96c45', haar: '#1b1412', jacke: '#f0701c', hose: '#2b3850', schuh: '#1f2226', aermel: '#f0701c', hand: '#f4f4ee', breite: 1.02, groesse: 1.01 },
  lumi: { haut: '#f0c8a8', haar: '#e9b44c', jacke: '#4a3a78', hose: '#2f2850', schuh: '#2a2040', aermel: '#5d4a96', hand: '#ffcf4a', breite: 0.92, groesse: 0.94 },
};
const aussehen = i => AUSSEHEN[FIGUREN[i]?.id] || AUSSEHEN.mia;

/* Gewehr mit Lampe, wie es die anderen sehen; zeigt nach +z */
function baueTraggewehr() {
  const n = new Netz(), holz = F('#8a5430'), stahl = F('#59626a'), schwarz = F('#23262a');
  n.form(kasten(0.05, 0.08, 0.34), holz, matrix(0, -0.01, 0.12));
  n.form(kasten(0.045, 0.12, 0.26), holz, matrix(0, -0.05, -0.16, -0.2, 0, 0));
  n.form(walze(0.017, 0.017, 0.62, 6), stahl, matrix(0, 0.025, 0.5, Math.PI / 2, 0, 0));
  n.form(walze(0.026, 0.026, 0.22, 7), schwarz, matrix(0, 0.095, 0.08, Math.PI / 2, 0, 0));
  n.form(walze(0.034, 0.026, 0.13, 7), schwarz, matrix(0, -0.045, 0.46, Math.PI / 2, 0, 0));
  n.form(walze(0.03, 0.03, 0.01, 7), F('#fff2c8'), matrix(0, -0.045, 0.53, Math.PI / 2, 0, 0));
  return n.bau();
}

function baueFigur(i) {
  const f = FIGUREN[i] || FIGUREN[0], a = aussehen(i), st = stoff({ side: T.DoubleSide }, true), teile = [], B = a.breite;
  const haut = F(a.haut), hautD = F(a.haut).multiplyScalar(0.78), haar = F(a.haar), haarD = F(a.haar).multiplyScalar(0.7), jacke = F(a.jacke), jackeD = F(a.jacke).multiplyScalar(0.7), hose = F(a.hose), hoseD = F(a.hose).multiplyScalar(0.74), schuh = F(a.schuh), aermel = F(a.aermel), aermelD = F(a.aermel).multiplyScalar(0.72), hand = F(a.hand);
  const teil = (n, vater, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); if (n) { const m = new T.Mesh(n.bau(), st); m.userData.stoff = st; teile.push(m); g.add(m); } vater.add(g); return g; };
  const wurzel = new T.Group(), k = { wurzel, teile, i }; k.koerper = new T.Group(); k.koerper.scale.setScalar(a.groesse); wurzel.add(k.koerper);
  const ist = id => f.id === id, zwei = (h, d) => (x, y) => (y > -0.1 ? h : d);

  /* ---------- Hüfte, Rock oder Mantelsaum ---------- */
  let n = new Netz();
  n.form(walze(0.17 * B, 0.19 * B, 0.2, 8), hose, matrix(0, 0, 0, 0, 0, 0, 1, 1, 0.74));
  n.form(walze(0.192 * B, 0.192 * B, 0.05, 8), F('#3a2718'), matrix(0, 0.1, 0, 0, 0, 0, 1, 1, 0.76)); n.form(kasten(0.06, 0.045, 0.02), F('#d9b25a'), matrix(0, 0.1, 0.147 * B));
  if (ist('frieda')) n.form(new T.CylinderGeometry(0.19, 0.36, 0.62, 10, 1, true), (x, y) => (y > -0.2 ? hose : F('#c98ab0')), matrix(0, -0.25, 0, 0, 0, 0, 1, 1, 0.86));
  if (ist('selma') || ist('anton')) n.form(new T.CylinderGeometry(0.2 * B, 0.27 * B, 0.36, 9, 1, true), zwei(jacke, jackeD), matrix(0, -0.12, 0, 0, 0, 0, 1, 1, 0.8));
  if (ist('mia')) n.form(new T.CylinderGeometry(0.19, 0.25, 0.24, 9, 1, true), jacke, matrix(0, -0.06, 0, 0, 0, 0, 1, 1, 0.82));
  k.huefte = teil(n, k.koerper, 0, 0.93, 0);

  /* ---------- Rumpf ---------- */
  n = new Netz();
  const brust = zwei(jacke, jackeD);
  n.form(new T.CylinderGeometry(0.225 * B, 0.175 * B, 0.46, 9, 4), brust, matrix(0, 0.26, 0, 0, 0, 0, 1, 1, 0.7));
  n.form(knolle(1), brust, matrix(0, 0.46, 0, 0, 0, 0, 0.23 * B, 0.1, 0.15 * B));
  n.form(walze(0.06, 0.075, 0.12, 7), hautD, matrix(0, 0.56, 0.01));
  const ruecken = -0.155 * B;
  if (ist('mia')) {
    /* Umhang mit Kapuze */
    n.form(new T.CylinderGeometry(0.2, 0.4, 0.86, 9, 1, true, Math.PI * 0.52, Math.PI * 0.96), (x, y) => (y > -0.3 ? F('#4c7a40') : F('#33552c')), matrix(0, 0.1, 0.02, 0.05, 0, 0, 1, 1, 0.8));
    n.form(knolle(1), F('#4c7a40'), matrix(0, 0.49, 0.0, 0, 0, 0, 0.23, 0.07, 0.17)); n.form(knolle(0), F('#ffcf4a'), matrix(0, 0.47, 0.155, 0, 0, 0, 0.028)); n.form(kasten(0.05, 0.42, 0.02), F('#3a2718'), matrix(0.02, 0.27, 0.152, 0, 0, -0.5));
  }
  if (ist('anton')) { n.form(knolle(1), F('#a8402c'), matrix(0, 0.53, 0.03, 0, 0, 0, 0.125, 0.055, 0.12)); n.form(kasten(0.07, 0.22, 0.03), F('#a8402c'), matrix(0.06, 0.42, 0.15, 0.1, 0, 0.12)); for (const y of [0.12, 0.24, 0.36]) n.form(knolle(0), F('#d9b25a'), matrix(0, y, 0.155, 0, 0, 0, 0.017)); n.form(kasten(0.26, 0.3, 0.13), F('#6a4a2a'), matrix(0, 0.3, ruecken - 0.05)); n.form(walze(0.05, 0.05, 0.36, 7), F('#8f7a4c'), matrix(0, 0.49, ruecken - 0.05, 0, 0, Math.PI / 2)); }
  if (ist('frieda')) {
    n.form(new T.CylinderGeometry(0.17, 0.33, 0.3, 9, 1, true), (x, y) => (Math.sin(x * 40 + y * 30) > 0.2 ? F('#e9b8d4') : F('#c477a5')), matrix(0, 0.4, 0, 0, 0, 0, 1, 1, 0.78)); n.form(knolle(0), F('#ffd86a'), matrix(0, 0.44, 0.19, 0, 0, 0, 0.03));
    n.form(walze(0.17, 0.13, 0.32, 8), (x, y) => (Math.sin(y * 60) > 0 ? F('#b98a4a') : F('#8f6632')), matrix(0, 0.26, ruecken - 0.13)); for (const [x, r] of [[-0.06, 0.3], [0.04, -0.2], [0.1, 0.5]]) { n.form(knolle(1), F('#8fb3bd'), matrix(x, 0.47, ruecken - 0.13, r, 0, r, 0.032, 0.09, 0.05)); n.form(kasten(0.02, 0.05, 0.08), F('#6d97a5'), matrix(x, 0.565, ruecken - 0.13, r, 0, r)); }
  }
  if (ist('jamal')) { for (const s of [-1, 1]) n.form(kasten(0.028, 0.42, 0.02), F('#f6f6ee'), matrix(s * 0.12, 0.27, 0.142, -0.06, s * 0.3, 0)); n.form(kasten(0.012, 0.42, 0.012), F('#0f5a62'), matrix(0, 0.27, 0.155, -0.06)); n.form(kasten(0.18, 0.13, 0.012), F('#f6f6ee'), matrix(0, 0.33, ruecken - 0.008)); n.form(kasten(0.05, 0.09, 0.014), F('#ff6a1f'), matrix(0, 0.33, ruecken - 0.012)); }
  if (ist('selma')) { n.form(kasten(0.13, 0.4, 0.02), F('#2f7f86'), matrix(0, 0.28, 0.146, -0.07)); n.form(kasten(0.03, 0.1, 0.025), F('#ff6a1f'), matrix(0.12, 0.33, 0.15, 0, 0.3)); n.form(kasten(0.28, 0.34, 0.14), F('#38505c'), matrix(0, 0.3, ruecken - 0.06)); n.form(kasten(0.2, 0.08, 0.02), F('#7de0c0'), matrix(0, 0.36, ruecken - 0.135)); n.form(walze(0.008, 0.008, 0.42, 4), F('#aab4ba'), matrix(0.11, 0.66, ruecken - 0.06)); n.form(knolle(0), F('#ff4a3a'), matrix(0.11, 0.88, ruecken - 0.06, 0, 0, 0, 0.026)); }
  if (ist('bruno')) {
    /* Karohemd: dunkle Ringe und Streifen */
    for (const y of [0.13, 0.23, 0.33, 0.43]) { const r = (0.175 + ((y - 0.03) / 0.46) * 0.05) * B + 0.003; n.form(new T.CylinderGeometry(r + 0.002, r, 0.028, 9, 1, true), F('#5c1512'), matrix(0, y, 0, 0, 0, 0, 1, 1, 0.71)); }
    for (const v of [-1, 1]) for (const x of [-0.045, 0.045]) n.form(kasten(0.02, 0.42, 0.012), F('#5c1512'), matrix(x, 0.27, v * 0.189, v * -0.1));
  }
  if (ist('bruno')) for (const s of [-1, 1]) { n.form(kasten(0.045, 0.46, 0.02), F('#2a2018'), matrix(s * 0.12, 0.27, 0.198, -0.08)); n.form(kasten(0.045, 0.46, 0.02), F('#2a2018'), matrix(s * 0.12, 0.27, ruecken - 0.005, 0.08)); }
  if (ist('nuri')) {
    for (const y of [0.14, 0.3]) n.form(new T.CylinderGeometry(y > 0.2 ? 0.216 : 0.196, y > 0.2 ? 0.21 : 0.19, 0.04, 9, 1, true), F('#f4f6d8'), matrix(0, y, 0, 0, 0, 0, B, 1, 0.73 * B));
    n.form(kasten(0.27, 0.36, 0.14), F('#f4f4ee'), matrix(0, 0.29, ruecken - 0.06)); for (const s of [-1, 1]) n.form(knolle(1), F('#e5332a'), matrix(s * 0.033, 0.33, ruecken - 0.132, 0, 0, 0, 0.042, 0.042, 0.012)); n.form(new T.ConeGeometry(0.066, 0.085, 4), F('#e5332a'), matrix(0, 0.275, ruecken - 0.132, Math.PI, 0, 0, 1, 1, 0.18));
  }
  if (ist('lumi')) {
    const fd = F('#33285a'), fh = F('#7a66b8'); for (let r = 0; r < 4; r++) for (let q = 0; q < 9; q++) { const w = Math.PI * (0.62 + (q + (r % 2) * 0.5) / 9 * 0.8), y = 0.44 - r * 0.17, rr = 0.2 + r * 0.045, x = Math.sin(w) * rr, z = Math.cos(w) * rr * 0.85; n.aussen([0, y, 0], [x * 0.9, y + 0.1, z * 0.9], [x - z * 0.3, y - 0.04, z + x * 0.3], [x + z * 0.3, y - 0.04, z - x * 0.3], fh, fd, fd); n.aussen([0, y, 0], [x - z * 0.3, y - 0.04, z + x * 0.3], [x + z * 0.3, y - 0.04, z - x * 0.3], [x * 1.12, y - 0.17, z * 1.12], fd, fd, r % 2 ? fh : F('#ffcf4a')); }
    n.form(knolle(1), F('#cfc3ef'), matrix(0, 0.28, 0.09, 0, 0, 0, 0.13, 0.17, 0.07)); for (let r = 0; r < 3; r++) for (let q = -1; q < 2; q++) n.form(new T.ConeGeometry(0.03, 0.05, 3), F('#8f7cc8'), matrix(q * 0.06 + (r % 2) * 0.025, 0.36 - r * 0.07, 0.155, Math.PI, 0, 0, 1, 1, 0.4));
  }
  k.rumpf = teil(n, k.huefte, 0, 0.08, 0);

  /* ---------- Kopf ---------- */
  n = new Netz();
  n.form(knolle(1), (x, y) => (y < -0.55 ? hautD : haut), matrix(0, 0.13, 0, 0, 0, 0, 0.148, 0.175, 0.155));
  n.form(knolle(0), hautD, matrix(0, 0.105, 0.155, 0, 0, 0, 0.026, 0.03, 0.03));
  for (const s of [-1, 1]) { n.form(knolle(0), hautD, matrix(s * 0.148, 0.12, 0, 0, 0, 0, 0.022, 0.04, 0.03)); n.form(knolle(1), F('#f8f4ea'), matrix(s * 0.056, 0.148, 0.128, 0, 0, 0, 0.03, 0.026, 0.02)); n.form(knolle(1), F('#1a1210'), matrix(s * 0.054, 0.147, 0.146, 0, 0, 0, 0.0135, 0.018, 0.008)); if (!ist('lumi')) n.form(kasten(0.06, 0.014, 0.02), haarD, matrix(s * 0.057, 0.192, 0.14, 0, 0, s * (ist('bruno') ? -0.12 : 0.1))); }
  if (!ist('anton') && !ist('bruno')) n.form(kasten(0.06, 0.012, 0.012), F('#7a3028'), matrix(0, 0.05, 0.14));
  const kappe = (r = 0.162, y = 0.185, tief = 0) => n.form(new T.SphereGeometry(r, 9, 5, 0, TAU, 0, Math.PI * 0.52), haar, matrix(0, y - tief, -0.012, -0.22, 0, 0, 1, 0.98, 1.04));
  if (ist('mia')) {
    kappe(); n.form(kasten(0.2, 0.05, 0.05), haar, matrix(0.01, 0.262, 0.115, 0.4, 0, 0.12)); for (let q = 0; q < 5; q++) n.form(knolle(0), q % 2 ? haar : haarD, matrix(0.12, -0.02 - q * 0.062, 0.07 + q * 0.012, 0, q, 0, 0.034 - q * 0.003)); n.form(knolle(0), F('#ffcf4a'), matrix(0.12, -0.32, 0.12, 0, 0, 0, 0.02));
    n.form(new T.SphereGeometry(0.205, 9, 6, Math.PI * 0.9, Math.PI * 1.2, 0, Math.PI * 0.78), (x, y) => (y > 0 ? F('#5b8c4b') : F('#3f6b36')), matrix(0, 0.13, -0.03, -0.12, 0, 0, 1, 1.1, 1)); n.form(new T.ConeGeometry(0.09, 0.17, 6), F('#4c7a40'), matrix(0, 0.31, -0.13, -1.05, 0, 0));
  } else if (ist('anton')) {
    const hut = F('#4a5a30'), hutD = F('#33401f'); kappe(0.16, 0.15); n.form(walze(0.25, 0.27, 0.022, 11), hutD, matrix(0, 0.232, 0.005, -0.05, 0, 0)); n.form(walze(0.115, 0.16, 0.15, 9), hut, matrix(0, 0.31, -0.005, -0.05, 0, 0)); n.form(walze(0.163, 0.166, 0.035, 9), F('#7a2f22'), matrix(0, 0.257, 0, -0.05, 0, 0));
    n.form(knolle(1), F('#e9e2d0'), matrix(0.165, 0.37, -0.03, -0.5, 0, -0.35, 0.014, 0.115, 0.035)); n.form(knolle(1), F('#d8702a'), matrix(0.155, 0.31, -0.01, -0.5, 0, -0.35, 0.012, 0.05, 0.03));
    n.form(knolle(1), haar, matrix(0, 0.01, 0.075, 0, 0, 0, 0.125, 0.095, 0.095)); for (const s of [-1, 1]) n.form(knolle(1), F('#d3cec2'), matrix(s * 0.045, 0.068, 0.145, 0, 0, s * 0.35, 0.058, 0.02, 0.025));
  } else if (ist('frieda')) {
    kappe(0.165, 0.18); for (const s of [-1, 1]) n.form(knolle(1), haar, matrix(s * 0.128, 0.16, 0.03, 0, 0, 0, 0.045, 0.085, 0.075)); n.form(knolle(1), haar, matrix(0, 0.36, -0.05, 0, 0, 0, 0.085, 0.08, 0.085)); n.form(walze(0.007, 0.007, 0.26, 4), F('#d8702a'), matrix(0, 0.375, -0.05, 0, 0.4, 1.35)); n.form(walze(0.007, 0.007, 0.26, 4), F('#d8702a'), matrix(0, 0.365, -0.05, 0, -0.5, 1.8));
    for (const s of [-1, 1]) n.form(new T.TorusGeometry(0.042, 0.0075, 4, 10), F('#c9a040'), matrix(s * 0.057, 0.142, 0.158)); n.form(kasten(0.03, 0.009, 0.009), F('#c9a040'), matrix(0, 0.15, 0.166)); for (const s of [-1, 1]) n.form(knolle(1), F('#e79a86'), matrix(s * 0.085, 0.088, 0.118, 0, 0, 0, 0.026, 0.02, 0.014));
  } else if (ist('jamal')) {
    n.form(knolle(1), (x, y, z) => (Math.sin(x * 30) * Math.sin(z * 30 + y * 20) > 0 ? haar : F('#2c211d')), matrix(0, 0.235, -0.02, 0, 0, 0, 0.168, 0.125, 0.168)); n.form(new T.CylinderGeometry(0.159, 0.159, 0.042, 10, 1, true), F('#ff6a1f'), matrix(0, 0.222, 0.0, -0.12, 0, 0, 1, 1, 1.04)); for (const s of [0.5, -0.3]) n.form(kasten(0.03, 0.12, 0.01), F('#ff6a1f'), matrix(0.02 + s * 0.05, 0.16, -0.17, 0.5, 0, s));
  } else if (ist('selma')) {
    kappe(0.168, 0.182); n.form(new T.CylinderGeometry(0.165, 0.175, 0.2, 9, 1, true, Math.PI * 0.4, Math.PI * 1.2), haar, matrix(0, 0.09, -0.01)); n.form(kasten(0.2, 0.05, 0.03), haar, matrix(-0.02, 0.245, 0.14, 0.25, 0, -0.14));
    for (const s of [-1, 1]) { n.form(new T.TorusGeometry(0.047, 0.011, 4, 4), F('#d8322a'), matrix(s * 0.06, 0.145, 0.16, 0, 0, Math.PI / 4)); n.form(kasten(0.012, 0.012, 0.14), F('#d8322a'), matrix(s * 0.128, 0.155, 0.095)); } n.form(kasten(0.03, 0.012, 0.01), F('#d8322a'), matrix(0, 0.155, 0.168));
  } else if (ist('bruno')) {
    n.form(new T.SphereGeometry(0.17, 9, 5, 0, TAU, 0, Math.PI * 0.5), (x, y) => (Math.sin(x * 50) > 0 ? F('#2f4a6b') : F('#243a56')), matrix(0, 0.2, -0.005, -0.1, 0, 0, 1, 1.05, 1)); n.form(walze(0.174, 0.174, 0.055, 10), F('#d8a23a'), matrix(0, 0.205, -0.003, -0.1, 0, 0)); n.form(knolle(1), F('#d8a23a'), matrix(0, 0.395, -0.03, 0, 0, 0, 0.045));
    n.form(knolle(1), (x, y) => (y > -0.2 ? haar : haarD), matrix(0, -0.005, 0.07, 0, 0, 0, 0.15, 0.15, 0.115)); for (const s of [-1, 1]) { n.form(knolle(1), haar, matrix(s * 0.12, 0.09, 0.05, 0, 0, 0, 0.045, 0.09, 0.075)); n.form(knolle(1), haarD, matrix(s * 0.045, 0.062, 0.152, 0, 0, s * 0.3, 0.06, 0.024, 0.026)); }
  } else if (ist('nuri')) {
    n.form(new T.SphereGeometry(0.185, 10, 6, 0, TAU, 0, Math.PI * 0.5), F('#f6f6f0'), matrix(0, 0.185, -0.01, -0.06, 0, 0, 1, 0.95, 1.08)); n.form(walze(0.192, 0.196, 0.025, 10), F('#d3d6d0'), matrix(0, 0.19, -0.008, -0.06, 0, 0, 1, 1, 1.08)); n.form(kasten(0.05, 0.035, 0.36), F('#e5332a'), matrix(0, 0.352, -0.015, -0.06)); n.form(kasten(0.075, 0.05, 0.04), F('#2a2f36'), matrix(0, 0.235, 0.19, -0.1)); n.form(walze(0.022, 0.022, 0.012, 7), F('#fff2c8'), matrix(0, 0.235, 0.215, Math.PI / 2));
    for (const s of [-1, 1]) n.form(kasten(0.014, 0.17, 0.02), F('#2a2f36'), matrix(s * 0.148, 0.085, 0.03, 0.2, 0, s * -0.12)); n.form(kasten(0.13, 0.035, 0.05), haarD, matrix(0, -0.018, 0.1));
  } else {
    /* Eulenkapuze mit Federohren, großen Augen und Schnabel */
    const eu = F('#5d4a96'), eD = F('#3d2f6a'); n.form(new T.SphereGeometry(0.21, 10, 7, Math.PI * 0.86, Math.PI * 1.28, 0, Math.PI * 0.8), (x, y) => (Math.sin(y * 45) > 0 ? eu : eD), matrix(0, 0.14, -0.025, -0.1, 0, 0, 1, 1.12, 1)); n.form(knolle(1), eu, matrix(0, 0.315, 0.05, 0, 0, 0, 0.165, 0.085, 0.12));
    for (const s of [-1, 1]) { n.form(new T.ConeGeometry(0.052, 0.17, 5), eD, matrix(s * 0.125, 0.43, 0.02, 0.1, 0, -s * 0.42)); n.form(new T.ConeGeometry(0.026, 0.1, 4), F('#ffcf4a'), matrix(s * 0.122, 0.415, 0.05, 0.1, 0, -s * 0.42)); n.form(walze(0.062, 0.062, 0.02, 10), F('#ffcf4a'), matrix(s * 0.066, 0.33, 0.158, Math.PI / 2 - 0.25, 0, 0)); n.form(walze(0.034, 0.034, 0.02, 8), F('#140f24'), matrix(s * 0.066, 0.332, 0.168, Math.PI / 2 - 0.25, 0, 0)); n.form(kasten(0.05, 0.14, 0.04), haar, matrix(s * 0.115, 0.115, 0.105, 0, 0, s * 0.12)); n.form(kasten(0.05, 0.012, 0.02), F('#b8842c'), matrix(s * 0.057, 0.19, 0.142, 0, 0, s * 0.08)); }
    n.form(new T.ConeGeometry(0.028, 0.07, 4), F('#ff9a2a'), matrix(0, 0.275, 0.19, Math.PI - 0.5, 0, 0)); n.form(kasten(0.17, 0.045, 0.05), haar, matrix(0, 0.23, 0.115));
  }
  k.kopf = teil(n, k.rumpf, 0, 0.58, 0.015); k.kopf.scale.setScalar(1.12);

  /* ---------- Arme und Beine ---------- */
  for (const s of [-1, 1]) {
    const q = s < 0 ? 'R' : 'L';
    n = new Netz(); n.form(knolle(1), aermel, matrix(0, 0, 0, 0, 0, 0, 0.075 * Math.sqrt(B), 0.07, 0.075)); n.form(walze(0.066 * Math.sqrt(B), 0.054 * Math.sqrt(B), 0.28, 7), zwei(aermel, aermelD), matrix(0, -0.14, 0)); if (ist('jamal')) n.form(kasten(0.012, 0.26, 0.03), F('#f6f6ee'), matrix(s * 0.062, -0.13, 0)); if (ist('nuri')) n.form(walze(0.066, 0.064, 0.035, 7), F('#f4f6d8'), matrix(0, -0.18, 0));
    k['arm' + q] = teil(n, k.rumpf, s * 0.235 * B, 0.44, 0);
    n = new Netz(); n.form(walze(0.054 * Math.sqrt(B), 0.047, 0.25, 7), ist('bruno') ? haut : zwei(aermel, aermelD), matrix(0, -0.12, 0)); n.form(knolle(1), hand, matrix(0, -0.275, 0.005, 0, 0, 0, 0.042, 0.055, 0.045)); n.form(kasten(0.022, 0.05, 0.022), hand, matrix(-s * 0.035, -0.26, 0.03, 0.3, 0, 0)); if (ist('bruno')) n.form(walze(0.066, 0.066, 0.05, 7), aermelD, matrix(0, -0.015, 0));
    k['elle' + q] = teil(n, k['arm' + q], 0, -0.28, 0);
    n = new Netz(); n.form(walze(0.092 * Math.sqrt(B), 0.07 * Math.sqrt(B), 0.44, 7), zwei(hose, hoseD), matrix(0, -0.2, 0)); if (ist('jamal')) n.form(walze(0.1, 0.1, 0.26, 7), F('#ff6a1f'), matrix(0, -0.1, 0));
    k['bein' + q] = teil(n, k.huefte, s * 0.095 * B, -0.06, 0);
    n = new Netz(); n.form(walze(0.068 * Math.sqrt(B), 0.056, 0.4, 7), hoseD, matrix(0, -0.18, 0)); n.form(walze(0.07, 0.066, ist('jamal') ? 0.08 : 0.2, 7), schuh, matrix(0, ist('jamal') ? -0.35 : -0.3, 0)); n.form(kasten(0.105, 0.08, 0.25), schuh, matrix(0, -0.4, 0.045)); n.form(kasten(0.11, 0.025, 0.26), ist('jamal') ? F('#ff6a1f') : F('#1a1512'), matrix(0, -0.432, 0.045));
    k['wade' + q] = teil(n, k['bein' + q], 0, -0.42, 0);
  }

  /* ---------- Gewehr, Lampe und Lichtkegel ---------- */
  k.gewehr = new T.Group(); k.gewehr.position.set(-0.13, 0.27, 0.2); k.rumpf.add(k.gewehr); const gm = new T.Mesh(baueTraggewehr(), st); gm.userData.stoff = st; teile.push(gm); k.gewehr.add(gm);
  const L = 11, kg = new T.CylinderGeometry(1.9, 0.03, L, 14, 5, true).rotateX(Math.PI / 2).translate(0, 0, L / 2), kf = [], kp = kg.attributes.position; for (let q = 0; q < kp.count; q++) { const h = Math.pow(1 - kp.getZ(q) / L, 1.6); kf.push(h, h * 0.9, h * 0.68); } kg.setAttribute('color', new T.Float32BufferAttribute(kf, 3));
  k.kegel = new T.Mesh(kg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); k.kegel.position.set(0, -0.045, 0.53); k.kegel.renderOrder = 4; k.gewehr.add(k.kegel);
  k.stand = { phase: 0, liegt: 0, duck: 0, rennt: 0, wink: 0, halt: 1 };
  return k;
}

/* s: { v, schleicht, liegt, nick, winkt, lager } – bewegt eine Figur zu dieser Haltung hin */
function bewegeFigur(k, zeit, dt, s) {
  const q = k.stand, zu = (n, z, t) => { q[n] += klemm(z - q[n], -dt / t, dt / t); }, v = s.v || 0;
  zu('liegt', s.liegt ? 1 : 0, 0.5); zu('duck', s.schleicht ? 1 : 0, 0.25); zu('rennt', v > 5 ? 1 : 0, 0.3); zu('wink', s.winkt ? 1 : 0, 0.25); zu('halt', s.lager ? 0 : 1, 0.3);
  q.phase += (v * dt * Math.PI) / misch(0.72, 1.35, glatt(2.5, 6.5, v));
  const p = q.phase, geh = glatt(0, 1, v), renn = q.rennt, l = q.liegt, d = q.duck * (1 - l), amp = geh * misch(0.5, 0.95, renn), atem = Math.sin(zeit * 1.6 + k.i * 1.3) * 0.018;
  for (const [n, w] of [['L', p], ['R', p + Math.PI]]) {
    const vor = Math.sin(w), heb = Math.max(0, Math.cos(w));
    k['bein' + n].rotation.x = misch(-vor * amp - heb * 0.3 * geh - d * 0.75, -1.45, l); k['bein' + n].rotation.z = (n === 'R' ? -1 : 1) * misch(0.02, 0.2, l); k['wade' + n].rotation.x = misch(heb * misch(0.7, 1.5, renn) * geh + 0.04 + d * 1.15, 0.5, l);
  }
  const h = q.halt * (1 - l), sw = Math.sin(p) * amp * 0.7;
  /* rechte Hand am Abzug, linke am Lauf; im Lager hängen die Arme oder winken */
  k.armR.rotation.set(misch(sw * 0.6 + atem, -0.28 - renn * 0.1, h), 0, misch(-0.1, -0.12, h)); k.elleR.rotation.set(misch(-0.18, -1.45, h), 0, misch(0, 0.32, h));
  k.armL.rotation.set(misch(-sw * 0.6 - atem, -0.98 + renn * 0.35, h), 0, misch(0.1, -0.36, h)); k.elleL.rotation.set(misch(-0.18, -0.72 - renn * 0.4, h), 0, 0);
  if (q.wink > 0) { const w = q.wink; k.armL.rotation.set(misch(k.armL.rotation.x, -0.1, w), 0, misch(k.armL.rotation.z, 2.35, w)); k.elleL.rotation.set(misch(k.elleL.rotation.x, 0, w), 0, misch(0, 0.45 + Math.sin(zeit * 9) * 0.4, w)); }
  if (l > 0) for (const [n, s2] of [['R', -1], ['L', 1]]) { k['arm' + n].rotation.x = misch(k['arm' + n].rotation.x, -0.35, l); k['arm' + n].rotation.z = misch(k['arm' + n].rotation.z, s2 * 0.25, l); k['elle' + n].rotation.x = misch(k['elle' + n].rotation.x, -0.5, l); }
  k.koerper.position.y = misch(Math.abs(Math.cos(p)) * 0.05 * geh * (1 + renn) - 0.03 * geh - d * 0.24, -0.76, l) * k.koerper.scale.y;
  k.huefte.rotation.set(0, Math.sin(p) * 0.1 * geh, 0); k.rumpf.rotation.set(misch(0.04 + renn * 0.2 + d * 0.42 + atem * 0.5, 0.42 + atem, l), -Math.sin(p) * 0.14 * geh, 0);
  const nick = klemm(s.nick || 0, -0.8, 0.8); k.kopf.rotation.set(misch(-nick * 0.7 - renn * 0.15 - d * 0.35, 0.4, l), s.kopf || 0, 0);
  k.gewehr.visible = q.halt > 0.5 && l < 0.5; k.gewehr.rotation.set(-nick - k.rumpf.rotation.x + renn * 0.25, 0.04 + renn * 0.5, 0);
}

/* Schild über dem Kopf: Name in der Teamfarbe */
function baueNamensschild(text, farbe) {
  const c = document.createElement('canvas'); c.width = 768; c.height = 144; const x = c.getContext('2d'); x.scale(2, 2); x.font = '800 40px "National Park",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const b = Math.min(372, x.measureText(text).width + 40); x.fillStyle = 'rgba(14,30,26,.78)'; x.beginPath(); x.roundRect ? x.roundRect(192 - b / 2, 6, b, 60, 30) : x.rect(192 - b / 2, 6, b, 60); x.fill(); x.fillStyle = farbe; x.fillText(text, 192, 38, 340);
  const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, depthTest: false, fog: false })); s.scale.set(1.28, 0.24, 1); s.renderOrder = 8; return s;
}
