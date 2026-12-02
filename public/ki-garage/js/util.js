/* KI-Garage · util.js
   Kleine Helfer: Mathe, deterministischer Zufall, deutsche Zahlenformate.
   Läuft im Browser (window.KIT) und in Node (globalThis.KIT) für Tests. */
(function (K) {
  'use strict';
  const U = {};

  // ---------- Mathe ----------
  U.clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.sigmoid = (x) => 1 / (1 + Math.exp(-x));
  U.sum = (arr) => arr.reduce((a, b) => a + b, 0);
  U.round = (v, d = 0) => {
    const f = Math.pow(10, d);
    return Math.round(v * f) / f;
  };
  /** Ersetzt NaN/Infinity durch einen Ersatzwert (Schutz gegen kaputte Spielstände). */
  U.safe = (v, fallback = 0) => (typeof v === 'number' && isFinite(v) ? v : fallback);
  /** Nähert sich exponentiell an ein Ziel an (pro Schritt um Anteil k). */
  U.approach = (cur, target, k) => cur + (target - cur) * k;

  // ---------- Deterministischer Zufall (mulberry32) ----------
  // Der Zustand liegt in obj.rng (uint32), damit Simulationen reproduzierbar
  // und speicherbar sind.
  U.rand = function (obj) {
    let t = (obj.rng = (obj.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  U.randInt = (obj, lo, hi) => lo + Math.floor(U.rand(obj) * (hi - lo + 1));
  U.chance = (obj, p) => U.rand(obj) < p;
  U.pick = (obj, arr) => arr[Math.floor(U.rand(obj) * arr.length)];
  /** Gewichtete Auswahl: weightFn(item) >= 0. Gibt null zurück, wenn alle Gewichte 0 sind. */
  U.weightedPick = function (obj, arr, weightFn) {
    let total = 0;
    const w = arr.map((x) => {
      const v = Math.max(0, U.safe(weightFn(x)));
      total += v;
      return v;
    });
    if (total <= 0) return null;
    let r = U.rand(obj) * total;
    for (let i = 0; i < arr.length; i++) {
      r -= w[i];
      if (r <= 0) return arr[i];
    }
    return arr[arr.length - 1];
  };
  /** Nicht-deterministischer Zufall für reine Optik (Animationen, Bot-Varianten). */
  U.fx = {
    rand: () => Math.random(),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  };
  U.newSeed = () => (Math.floor(Math.random() * 4294967295) >>> 0) || 12345;

  // ---------- Deutsche Formate ----------
  const nf = {};
  function fmt(v, min, max) {
    const key = min + ':' + max;
    if (!nf[key]) {
      try {
        nf[key] = new Intl.NumberFormat('de-DE', { minimumFractionDigits: min, maximumFractionDigits: max });
      } catch (e) {
        nf[key] = { format: (x) => x.toFixed(max).replace('.', ',') };
      }
    }
    return nf[key].format(v);
  }
  const MINUS = '−';
  const sign = (v) => (v < 0 ? MINUS : '');

  /** Ganze Zahl mit Tausenderpunkten: 1.234.567 */
  U.fmtInt = (v) => sign(v) + fmt(Math.floor(Math.abs(U.safe(v)) + 1e-9), 0, 0);

  /** Kompakte Zahl: 9.876 · 123,4 Tsd. · 1,23 Mio. · 4,5 Mrd. · 1,2 Bio. */
  U.fmtNum = function (v) {
    v = U.safe(v);
    const a = Math.abs(v);
    if (a < 10000) return sign(v) + fmt(Math.floor(a + 1e-9), 0, 0);
    if (a < 1e6) return sign(v) + fmt(a / 1e3, 0, a < 1e5 ? 1 : 0) + ' Tsd.';
    if (a < 1e9) return sign(v) + fmt(a / 1e6, 0, a < 1e7 ? 2 : 1) + ' Mio.';
    if (a < 1e12) return sign(v) + fmt(a / 1e9, 0, a < 1e10 ? 2 : 1) + ' Mrd.';
    return sign(v) + fmt(a / 1e12, 0, 1) + ' Bio.';
  };

  /** Geldbetrag kompakt: 1.234 € · 12,3 Tsd. € · 1,2 Mio. € */
  U.fmtMoney = function (v) {
    v = U.safe(v);
    const a = Math.abs(v);
    if (a < 100) return sign(v) + fmt(a, 0, a < 10 && a % 1 ? 2 : 0) + ' €';
    return U.fmtNum(v) + ' €';
  };
  /** Preis exakt mit Cent: 9,99 € */
  U.fmtPrice = (v) => sign(v) + fmt(Math.abs(U.safe(v)), 2, 2) + ' €';
  /** Prozent aus Anteil (0.125 → "12,5 %") */
  U.fmtPct = (x, d = 0) => sign(x) + fmt(Math.abs(U.safe(x)) * 100, 0, d) + ' %';
  /** Vorzeichen-Delta: +123 / −45 */
  U.fmtDelta = (v, f = U.fmtNum) => (U.safe(v) >= 0 ? '+' : MINUS) + f(Math.abs(U.safe(v)));
  U.fmtDec = (v, d = 1) => sign(v) + fmt(Math.abs(U.safe(v)), 0, d);

  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  U.MONTHS = MONTHS;
  /** Spieltag (0-basiert, 30 Tage/Monat, 12 Monate/Jahr) → Datumsteile */
  U.dateParts = function (day) {
    day = Math.max(0, Math.floor(U.safe(day)));
    return { d: (day % 30) + 1, m: Math.floor(day / 30) % 12, y: Math.floor(day / 360) + 1, month: Math.floor(day / 30) };
  };
  U.fmtDate = function (day) {
    const p = U.dateParts(day);
    return p.d + '. ' + MONTHS[p.m] + ', Jahr ' + p.y;
  };
  U.fmtDateShort = function (day) {
    const p = U.dateParts(day);
    return p.d + '. ' + MONTHS[p.m].slice(0, 3) + ' · J' + p.y;
  };
  U.fmtMonth = function (monthIndex) {
    return MONTHS[monthIndex % 12] + ' J' + (Math.floor(monthIndex / 12) + 1);
  };
  U.fmtDays = function (days) {
    days = Math.max(0, Math.ceil(U.safe(days)));
    if (days === 1) return '1 Tag';
    if (days < 60) return days + ' Tage';
    const m = Math.round(days / 30);
    return m + ' Monate';
  };
  /** Zeitraum nach "in": morgen · in 3 Tagen · in 2 Monaten */
  U.fmtInDays = function (days) {
    days = Math.max(0, Math.ceil(U.safe(days)));
    if (days <= 1) return 'morgen';
    if (days < 60) return 'in ' + days + ' Tagen';
    return 'in ' + Math.round(days / 30) + ' Monaten';
  };
  U.plural = (n, one, many) => (Math.abs(n) === 1 ? one : many);

  // ---------- Text ----------
  U.escapeHtml = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /** Für Schlüsselwortsuche: klein, Umlaute ausgeschrieben, ohne Satzzeichen. */
  U.norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9+\-*/=.,?!%() ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  // ---------- Objekte ----------
  U.clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
  U.byId = (arr) => {
    const m = {};
    arr.forEach((x) => (m[x.id] = x));
    return m;
  };

  K.util = U;
})((globalThis.KIT = globalThis.KIT || {}));
