'use strict';
/* Bigfoot-Jagd – Rechenhelfer. Läuft im Browser und auf dem Spielserver. */

const TAU = Math.PI * 2;
const klemm = (x, a, b) => (x < a ? a : x > b ? b : x);
const misch = (a, b, t) => a + (b - a) * t;
const glatt = (a, b, x) => { x = klemm((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const winkelDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

function wuerfel(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Weiches 2D-Rauschen, Werte von -1 bis 1 */
function rauschen(seed) {
  const r = wuerfel(seed), p = new Float32Array(16384);
  for (let i = 0; i < p.length; i++) p[i] = r() * 2 - 1;
  const w = (x, z) => p[((z & 127) << 7) | (x & 127)];
  return (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z);
    let u = x - xi, v = z - zi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    return misch(misch(w(xi, zi), w(xi + 1, zi), u), misch(w(xi, zi + 1), w(xi + 1, zi + 1), u), v);
  };
}
