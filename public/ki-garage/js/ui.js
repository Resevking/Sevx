/* KI-Garage · ui.js
   Die ganze Oberfläche: HUD, Ziel-Chip, Tabs, Chat, Swipe-Training, Preise mit Vorschau,
   Herz-Check, Sheets, Toasts, Avatar, Titelbild, Ereignisse und Spielende.
   Regeln:
   - Der Spielstand ändert sich nur über KIT.engine (E.act.*, E.choose, E.unlockAch).
   - Jeder Tab baut sein DOM nur neu, wenn sich seine Struktur ändert (Signatur).
     Zahlen laufen über Bindungen (data-t/-w/-s/-h/-x) und werden höchstens 5× pro
     Sekunde an Ort und Stelle aktualisiert.
   - Ein Eingabefeld/Regler, der gerade benutzt wird, wird nie ersetzt. */
(function (K) {
  'use strict';
  const U = K.util;
  const D = K.data;
  const P = K.platform;
  const E = K.engine;
  const C = D.CONFIG;
  const UI = {};

  const FEAT = U.byId(D.FEATURES);
  const SEGS = D.SEGMENTS;
  const SEG = U.byId(SEGS);
  const SERV = U.byId(D.SERVERS);
  const LOC = U.byId(D.LOCATIONS);
  const TIER = U.byId(D.TIERS);
  const PERS = U.byId(D.PERSONALITIES);
  const TEAM = U.byId(D.TEAM);
  const PAID = ['plus', 'pro', 'business'];
  const TAB_IDS = ['bot', 'funktionen', 'server', 'abos', 'firma'];
  const TAB_LABEL = { bot: 'Bot', funktionen: 'Funktionen', server: 'Server', abos: 'Abos', firma: 'Firma' };
  const TAB_TIP = {
    funktionen: 'Hier bekommt dein Bot neue Fähigkeiten.',
    server: 'Mehr Server = schnellere Antworten.',
    firma: 'Werbung, Team, Markt und Zahlen.',
    abos: 'Leg deine Preise fest. Aber fair, sonst kündigen die Leute!',
  };
  const COMP_LABEL = { price: 'Preis', quality: 'Klugheit', features: 'Funktionen', speed: 'Tempo', trust: 'Vertrauen', support: 'Support', limits: 'Limits & Werbung', fun: 'Persönlichkeit', events: 'Ereignisse' };
  const GRADE_WORD = ['', 'sehr gut', 'gut', 'befriedigend', 'ausreichend', 'mangelhaft', 'ungenügend'];

  let st = null; // Spielstand
  let d = null; // E.derive(st) aus dem letzten Refresh
  let host = null; // Rückrufe aus main.js

  const ui = {
    tab: 'bot',
    sub: { bot: 'chat', firma: 'uebersicht' },
    paused: false,
    screen: null, // 'title' | 'setup' | null
    featFilter: 'alle',
    draft: {}, // Preisentwürfe je Abo
    step: {}, // gewählte Schrittweite je Abo (Index in D.PRICE_STEPS)
    pv: {}, // letzte Preisvorschau je Abo
    wtpTier: 'plus',
    trainShare: 0.5,
    highlightFeat: null,
    scroll: {},
    lastTabs: {},
    gen: 0, // wächst bei jedem neuen Spielstand (alte Timer verfallen)
    dragging: null,
    replies: 0, // Bot-Antworten, die noch tippen
    chatDraft: '',
    card: null,
    cardBusy: false,
    lastResult: null,
    thoughtAt: 0,
    unread: false,
    bailoutHintDay: null,
    exportCode: '',
    setup: null,
    perkDraft: null,
  };

  // ------------------------------------------------------------------ Einstellungen (pro Gerät)
  const SETTINGS_KEY = 'ki-garage.ui.v1';
  const settings = Object.assign({ sound: true, vibrate: true, theme: 'system', speak: false }, readSettings());
  function readSettings() {
    try {
      const o = JSON.parse(P.local.get(SETTINGS_KEY) || '{}');
      return o && typeof o === 'object' ? o : {};
    } catch (e) {
      return {};
    }
  }
  function saveSettings() {
    P.local.set(SETTINGS_KEY, JSON.stringify(settings));
  }
  function applySettings() {
    P.sfx.enabled = !!settings.sound;
    const root = document.documentElement;
    if (settings.theme === 'light' || settings.theme === 'dark') root.setAttribute('data-theme', settings.theme);
    else root.removeAttribute('data-theme');
  }

  // ------------------------------------------------------------------ Kleine Helfer
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  const esc = U.escapeHtml;
  const has = (id) => !!(st && E.has(st, id));
  const money = (v) => U.fmtMoney(v);
  /** "+1.234 €" bzw. "−56 €"; 0 ohne Vorzeichen. neg: Betrag ist eine Ausgabe */
  const signedMoney = (v, neg) => (Math.abs(v) < 0.5 ? money(0) : (neg ? '−' : '+') + money(Math.abs(v)));
  const pct = (x, dd) => U.fmtPct(x, dd);
  const num = (v) => U.fmtNum(v);
  /** Kompakt fürs HUD: 9.876 · 12,3k · 456k · 1,23 Mio · 4,5 Mrd */
  function compact(v, unit) {
    v = U.safe(v);
    const a = Math.abs(v);
    let s;
    if (a < 10 && unit && a % 1) s = U.fmtDec(a, 1);
    else if (a < 10000) s = U.fmtInt(a);
    else if (a < 1e6) s = U.fmtDec(a / 1e3, a < 1e5 ? 1 : 0) + 'k';
    else if (a < 1e9) s = U.fmtDec(a / 1e6, a < 1e7 ? 2 : 1) + ' Mio';
    else s = U.fmtDec(a / 1e9, 1) + ' Mrd';
    return (v < 0 ? '−' : '') + s + (unit ? ' ' + unit : '');
  }
  const hudMoney = (v) => compact(v, '€');
  /** Setzt Text und markiert lange Werte (CSS macht sie etwas kleiner). */
  function fitText(el, v, max) {
    if (el.textContent === v) return;
    el.textContent = v;
    el.classList.toggle('long', v.length > max);
  }
  function setHidden(el, v) {
    if (el && el.hidden !== !!v) el.hidden = !!v;
  }
  function setAttr(el, name, v) {
    if (el && el.getAttribute(name) !== v) el.setAttribute(name, v);
  }
  function setText(el, v) {
    if (el && el.textContent !== v) el.textContent = v;
  }
  function satBand(s) {
    return s >= 70 ? 'good' : s >= 50 ? 'ok' : s >= 35 ? 'warn' : 'bad';
  }
  function satEmoji(s) {
    return s >= 80 ? '😍' : s >= 65 ? '🙂' : s >= 50 ? '😐' : s >= 35 ? '🙁' : '😠';
  }
  function satWord(s) {
    return s >= 80 ? 'begeistert' : s >= 65 ? 'zufrieden' : s >= 50 ? 'geht so' : s >= 35 ? 'genervt' : 'sauer';
  }
  function starsTxt(n) {
    const k = U.clamp(Math.round(n), 0, 5);
    return '★★★★★'.slice(0, k) + '☆☆☆☆☆'.slice(0, 5 - k);
  }
  function ago(day) {
    const n = st ? st.day - day : 0;
    return n <= 0 ? 'heute' : n === 1 ? 'gestern' : 'vor ' + n + ' Tagen';
  }
  function days(x) {
    if (!isFinite(x)) return 'nie';
    if (x < 1) return 'unter 1 Tag';
    return U.fmtDays(x);
  }
  /** "morgen" · "in 3 Tagen" (Dativ) */
  function inDays(x) {
    const n = Math.max(1, Math.ceil(U.safe(x, 1)));
    return n === 1 ? 'morgen' : 'in ' + n + ' Tagen';
  }
  function kv(label, valueHtml, extra) {
    return '<div class="kv' + (extra ? ' ' + extra : '') + '"><span>' + label + '</span><b>' + valueHtml + '</b></div>';
  }
  function chatCtx() {
    return { st, d: d || E.derive(st) };
  }
  function uiFlags() {
    const f = st.flags.ui && typeof st.flags.ui === 'object' ? st.flags.ui : (st.flags.ui = {});
    if (!f.seen || typeof f.seen !== 'object') f.seen = { bot: 1 };
    return f;
  }

  // ------------------------------------------------------------------ Icons (inline SVG)
  const svgI = (p, cls) => '<svg class="i' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + p + '</svg>';
  const ICON = {
    bot: svgI('<rect x="4" y="8" width="16" height="12" rx="3.5"/><path d="M12 8V4.6"/><circle cx="12" cy="3.6" r="1.1"/><path d="M9.2 13v.8M14.8 13v.8M9.5 16.6h5M2 12.5v3.5M22 12.5v3.5"/>'),
    funktionen: svgI('<path d="M9.5 18.5h5M10.5 21.5h3"/><path d="M12 2.5a6.5 6.5 0 0 0-3.9 11.7c.8.6 1.4 1.4 1.4 2.4v.4h5v-.4c0-1 .6-1.8 1.4-2.4A6.5 6.5 0 0 0 12 2.5z"/>'),
    server: svgI('<rect x="3.5" y="3.5" width="17" height="7" rx="2"/><rect x="3.5" y="13.5" width="17" height="7" rx="2"/><path d="M7.5 7h.01M7.5 17h.01M11.5 7h5M11.5 17h5"/>'),
    abos: svgI('<path d="M3.5 12.2V5.5a2 2 0 0 1 2-2h6.7l8.3 8.3a2 2 0 0 1 0 2.8l-5.9 5.9a2 2 0 0 1-2.8 0z"/><circle cx="8.5" cy="8.5" r="1.6"/>'),
    firma: svgI('<path d="M3 21h18M5 21V5.5A1.5 1.5 0 0 1 6.5 4h7A1.5 1.5 0 0 1 15 5.5V21M15 10h3.5a1.5 1.5 0 0 1 1.5 1.5V21"/><path d="M8.5 8h3M8.5 12h3M8.5 16h3"/>'),
    lock: svgI('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    coin: svgI('<circle cx="12" cy="12" r="9"/><path d="M15.2 8.6a4 4 0 1 0 0 6.8M7.5 11h6M7.5 13.5h6"/>'),
    users: svgI('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20.5c.6-3.6 3.2-5.8 6.5-5.8s5.9 2.2 6.5 5.8M15.5 4.8a3.4 3.4 0 0 1 0 6.4M17.8 14.9c2 .8 3.3 2.7 3.7 5.6"/>'),
    heart: svgI('<path d="M12 20.3S3.5 15.3 3.5 9.2A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.4c0 6.1-8.5 11.1-8.5 11.1z"/>', 'fill'),
    star: svgI('<path d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>', 'fill'),
    pause: svgI('<path d="M9 5.5v13M15 5.5v13"/>'),
    play: svgI('<path d="M7.5 5v14l11-7z"/>', 'fill'),
    x: svgI('<path d="M6 6l12 12M18 6L6 18"/>'),
    chev: svgI('<path d="M9 5.5l6.5 6.5L9 18.5"/>'),
    send: svgI('<path d="M21 3L10.5 13.5"/><path d="M21 3l-6.5 18-4-7.5-7.5-4z"/>'),
    mic: svgI('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'),
    speaker: svgI('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    mute: svgI('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
    dice: svgI('<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" stroke-width="3.2"/>'),
    check: svgI('<path d="M4.5 12.5l5 5 10-11"/>'),
    plus: svgI('<path d="M12 5v14M5 12h14"/>'),
    minus: svgI('<path d="M5 12h14"/>'),
    copy: svgI('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>'),
    target: svgI('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9"/>'),
    spark: svgI('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>'),
    bolt: svgI('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'),
    cloud: svgI('<path d="M7 18.5h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.3 1.6A3.3 3.3 0 0 0 7 18.5z"/>'),
    trend: svgI('<path d="M3.5 17l6-6 4 4 7-7.5"/><path d="M15 7.5h5.5V13"/>'),
    clock: svgI('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    gear: svgI('<circle cx="12" cy="12" r="3"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4z"/>'),
  };

  // ------------------------------------------------------------------ Bindungen
  // data-t="key" → Text · data-w="key" → Breite in % · data-s="key" → data-state
  // data-h="key" → hidden (true = versteckt) · data-x="key" → fn(el) macht alles selbst
  function Binder() {
    this.items = [];
  }
  Binder.prototype.scan = function (root, map) {
    const sel = '[data-t],[data-w],[data-s],[data-h],[data-x]';
    const list = $$(sel, root);
    if (root.matches && root.matches(sel)) list.unshift(root);
    list.forEach((el) => {
      const ds = el.dataset;
      if (ds.t && map[ds.t]) this.items.push({ el, f: map[ds.t], k: 't', v: undefined, key: ds.t });
      if (ds.w && map[ds.w]) this.items.push({ el, f: map[ds.w], k: 'w', v: undefined, key: ds.w });
      if (ds.s && map[ds.s]) this.items.push({ el, f: map[ds.s], k: 's', v: undefined, key: ds.s });
      if (ds.h && map[ds.h]) this.items.push({ el, f: map[ds.h], k: 'h', v: undefined, key: ds.h });
      if (ds.x && map[ds.x]) this.items.push({ el, f: map[ds.x], k: 'x', v: undefined, key: ds.x });
    });
    return this;
  };
  Binder.prototype.run = function () {
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      let v;
      try {
        v = it.f(it.el);
      } catch (e) {
        if (!it.err) {
          it.err = true;
          console.error('[ui] Bindung "' + it.key + '" fehlgeschlagen', e);
        }
        continue;
      }
      if (it.k === 'x' || v === it.v) continue;
      it.v = v;
      if (it.k === 't') it.el.textContent = v == null ? '' : String(v);
      else if (it.k === 'w') it.el.style.width = U.clamp(U.safe(+v, 0), 0, 100).toFixed(1) + '%';
      else if (it.k === 's') it.el.setAttribute('data-state', String(v));
      else if (it.k === 'h') it.el.hidden = !!v;
    }
  };

  // ------------------------------------------------------------------ Sound, Vibration, Konfetti
  function sfx(name) {
    try {
      P.sfx.play(name);
    } catch (e) {
      /* kein Ton */
    }
  }
  function buzz(pattern) {
    if (settings.vibrate) P.vibrate(pattern);
  }
  let confettiRaf = 0;
  function confetti(power) {
    const cv = document.getElementById('confetti');
    if (!cv || P.reducedMotion()) return;
    const ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth;
    const H = window.innerHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cs = getComputedStyle(document.documentElement);
    const cols = ['--brand', '--money', '--good', '--ai', '--bad'].map((v) => cs.getPropertyValue(v).trim() || '#2F54FF');
    const n = Math.round(70 * (power || 1));
    const parts = [];
    for (let i = 0; i < n; i++) {
      parts.push({
        x: W / 2 + (Math.random() - 0.5) * Math.min(W, 480) * 0.5,
        y: H * 0.3,
        vx: (Math.random() - 0.5) * 10,
        vy: -Math.random() * 10 - 3,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.35,
        w: 6 + Math.random() * 6,
        h: 3 + Math.random() * 4,
        c: cols[i % cols.length],
      });
    }
    const t0 = performance.now();
    cancelAnimationFrame(confettiRaf);
    const step = (t) => {
      const el = t - t0;
      ctx.clearRect(0, 0, W, H);
      if (el > 1450) {
        confettiRaf = 0;
        return;
      }
      ctx.globalAlpha = el > 1050 ? Math.max(0, 1 - (el - 1050) / 400) : 1;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.vy += 0.33;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      confettiRaf = requestAnimationFrame(step);
    };
    confettiRaf = requestAnimationFrame(step);
  }
  function celebrate(kind) {
    if (kind === 'big') {
      sfx('level');
      buzz([30, 50, 30]);
      confetti(1.2);
    } else if (kind === 'medium') {
      sfx('level');
      buzz([20, 40, 20]);
      confetti(0.7);
    } else {
      sfx('coin');
      buzz(20);
    }
  }

  // ------------------------------------------------------------------ Toasts
  const toastQ = [];
  let toastLive = [];
  let toastBox = null;
  function toast(o, kind) {
    if (typeof o === 'string') o = { title: o, kind: kind || 'info' };
    if (!o || !o.title) return;
    const same = (x) => x.title === o.title && (x.text || '') === (o.text || '');
    if (toastQ.some(same) || toastLive.some((r) => same(r.o))) return;
    toastQ.push(o);
    if (toastQ.length > 6) {
      const i = toastQ.findIndex((x) => !x.action && x.kind !== 'quest' && x.kind !== 'level');
      toastQ.splice(i >= 0 ? i : 0, 1);
    }
    pumpToasts();
  }
  function pumpToasts() {
    if (!toastBox) return;
    while (toastLive.length < 2 && toastQ.length) showToast(toastQ.shift());
  }
  function showToast(o) {
    const t = document.createElement('div');
    t.className = 'toast toast-' + (o.kind || 'info');
    t.setAttribute('role', o.kind === 'bad' || o.kind === 'warn' ? 'alert' : 'status');
    t.innerHTML =
      (o.icon ? '<span class="toast-ico" aria-hidden="true">' + esc(o.icon) + '</span>' : '') +
      '<div class="toast-body"><b>' + esc(o.title) + '</b>' + (o.text ? '<span>' + esc(o.text) + '</span>' : '') + '</div>' +
      (o.action ? '<button class="btn btn-sm toast-act" type="button">' + esc(o.action.label) + '</button>' : '');
    const rec = { el: t, o, closed: false, timer: 0 };
    const close = () => {
      if (rec.closed) return;
      rec.closed = true;
      clearTimeout(rec.timer);
      t.classList.add('out');
      setTimeout(() => {
        t.remove();
        toastLive = toastLive.filter((x) => x !== rec);
        pumpToasts();
      }, 170);
    };
    t.addEventListener('click', (ev) => {
      if (o.action && ev.target.closest('.toast-act')) {
        try {
          o.action.fn();
        } catch (e) {
          console.error(e);
        }
      }
      close();
    });
    rec.timer = setTimeout(close, o.ms || (o.action ? 6500 : o.text ? 3600 : 2600));
    toastLive.push(rec);
    toastBox.appendChild(t);
  }
  function clearToasts() {
    toastQ.length = 0;
    toastLive.forEach((r) => {
      clearTimeout(r.timer);
      r.el.remove();
    });
    toastLive = [];
  }

  // ------------------------------------------------------------------ Sheets (Bottom-Sheets)
  // o: {key, kind, title, icon, body (html|Node), foot, decision, prio, pause, cls, binds, onOpen(rec), update(rec), onClose()}
  let sheetsEl = null;
  let sheetCur = null;
  const sheetQ = [];
  let sheetSeq = 0;
  function openSheet(o) {
    o.prio = o.prio || (o.decision ? 2 : 1);
    if (sheetCur) {
      if (o.key && sheetCur.o.key === o.key) return sheetCur;
      if (!sheetCur.o.decision && o.prio >= sheetCur.o.prio) closeSheet(true, true);
      else {
        if (!(o.key && sheetQ.some((q) => q.key === o.key))) sheetQ.push(o);
        sheetQ.sort((a, b) => b.prio - a.prio);
        return null;
      }
    }
    const n = ++sheetSeq;
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.innerHTML =
      '<div class="sheet-backdrop"></div>' +
      '<section class="sheet ' + (o.cls || '') + '" role="dialog" aria-modal="true" aria-labelledby="sheet-t' + n + '" tabindex="-1">' +
      '<div class="sheet-grab" aria-hidden="true"></div>' +
      '<header class="sheet-head">' +
      (o.icon ? '<span class="sheet-ico" aria-hidden="true">' + esc(o.icon) + '</span>' : '') +
      '<h2 class="sheet-title" id="sheet-t' + n + '">' + esc(o.title || '') + '</h2>' +
      (o.decision ? '' : '<button class="sheet-x" type="button" data-act="closeSheet" aria-label="Schließen">' + ICON.x + '</button>') +
      '</header><div class="sheet-body"></div>' +
      (o.foot ? '<footer class="sheet-foot"></footer>' : '') +
      '</section>';
    const rec = { o, wrap, sheet: wrap.querySelector('.sheet'), body: wrap.querySelector('.sheet-body'), opener: document.activeElement, binder: null };
    if (typeof o.body === 'string') rec.body.innerHTML = o.body;
    else if (o.body) rec.body.appendChild(o.body);
    if (o.foot) {
      const f = wrap.querySelector('.sheet-foot');
      if (typeof o.foot === 'string') f.innerHTML = o.foot;
      else f.appendChild(o.foot);
    }
    sheetCur = rec;
    sheetsEl.appendChild(wrap);
    if (!o.decision) {
      wrap.querySelector('.sheet-backdrop').addEventListener('click', () => {
        if (sheetCur === rec) closeSheet();
      });
      enableSwipeClose(rec);
    }
    if (o.onOpen) {
      try {
        o.onOpen(rec);
      } catch (e) {
        console.error(e);
      }
    }
    if (o.binds) rec.binder = new Binder().scan(wrap, o.binds);
    if (st && rec.binder) rec.binder.run();
    try {
      rec.sheet.focus({ preventScroll: true });
    } catch (e) {
      /* egal */
    }
    return rec;
  }
  function rebindSheet(rec) {
    if (!rec || !rec.o.binds) return;
    rec.binder = new Binder().scan(rec.wrap, rec.o.binds);
    if (st) rec.binder.run();
  }
  function closeSheet(instant, keepQueue) {
    const rec = sheetCur;
    if (!rec) return;
    sheetCur = null;
    const done = () => rec.wrap.remove();
    if (instant || P.reducedMotion()) done();
    else {
      rec.wrap.classList.add('out');
      setTimeout(done, 190);
    }
    if (rec.o.onClose) {
      try {
        rec.o.onClose();
      } catch (e) {
        console.error(e);
      }
    }
    try {
      if (!keepQueue && rec.opener && rec.opener.focus && document.contains(rec.opener)) rec.opener.focus({ preventScroll: true });
    } catch (e) {
      /* egal */
    }
    if (!keepQueue && !sheetCur && sheetQ.length) {
      const next = sheetQ.shift();
      setTimeout(() => {
        if (!sheetCur) openSheet(next);
        else sheetQ.unshift(next);
      }, instant ? 0 : 140);
    }
  }
  function closeAllSheets() {
    sheetQ.length = 0;
    while (sheetCur) closeSheet(true, true);
    if (sheetsEl) sheetsEl.textContent = '';
  }
  function enableSwipeClose(rec) {
    let y0 = null;
    let dy = 0;
    let pid = null;
    const down = (e) => {
      if (e.target.closest('button,a,input,textarea')) return;
      y0 = e.clientY;
      dy = 0;
      pid = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(pid);
      } catch (x) {
        /* egal */
      }
      rec.sheet.style.transition = 'none';
    };
    const move = (e) => {
      if (y0 == null || e.pointerId !== pid) return;
      dy = Math.max(0, e.clientY - y0);
      rec.sheet.style.transform = dy ? 'translateY(' + dy + 'px)' : '';
    };
    const up = () => {
      if (y0 == null) return;
      y0 = null;
      rec.sheet.style.transition = '';
      if (dy > 80 && sheetCur === rec) closeSheet();
      else rec.sheet.style.transform = '';
    };
    [rec.sheet.querySelector('.sheet-head'), rec.sheet.querySelector('.sheet-grab')].forEach((h) => {
      h.addEventListener('pointerdown', down);
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', up);
      h.addEventListener('pointercancel', up);
    });
  }

  // ------------------------------------------------------------------ Avatar (prozedural, inline SVG)
  let avSeq = 0;
  function moodOf(sat) {
    return sat >= 62 ? 'happy' : sat >= 45 ? 'neutral' : sat >= 30 ? 'sad' : 'angry';
  }
  const OUT = '#141826';
  function faceSVG(f, mood) {
    const c = f.col;
    const y = f.ey;
    const s = f.s;
    let eyes = '';
    let brows = '';
    let mouth = '';
    const mx = f.mx;
    const my = f.my;
    if (f.pixel) {
      const px = (x, yy, w, h) => '<rect x="' + x + '" y="' + yy + '" width="' + w + '" height="' + h + '" fill="' + c + '"/>';
      f.ex.forEach((x, i) => {
        if (mood === 'happy') eyes += px(x - 6, y, 4, 4) + px(x - 2, y - 4, 4, 4) + px(x + 2, y, 4, 4);
        else if (mood === 'sad') eyes += px(x - 4, y - 1, 8, 6);
        else eyes += px(x - 4, y - 4, 8, 8);
        if (mood === 'angry') brows += i === 0 ? px(x - 7, y - 10, 4, 3) + px(x - 3, y - 8, 4, 3) + px(x + 1, y - 6, 4, 3) : px(x + 3, y - 10, 4, 3) + px(x - 1, y - 8, 4, 3) + px(x - 5, y - 6, 4, 3);
        if (mood === 'sad') brows += i === 0 ? px(x - 6, y - 6, 4, 3) + px(x - 2, y - 8, 4, 3) : px(x + 2, y - 6, 4, 3) + px(x - 2, y - 8, 4, 3);
      });
      if (mood === 'happy') mouth = px(mx - 10, my - 2, 4, 4) + px(mx - 6, my + 2, 12, 4) + px(mx + 6, my - 2, 4, 4);
      else if (mood === 'sad') mouth = px(mx - 10, my + 3, 4, 4) + px(mx - 6, my - 1, 12, 4) + px(mx + 6, my + 3, 4, 4);
      else if (mood === 'angry') mouth = px(mx - 10, my, 4, 4) + px(mx - 6, my + 3, 4, 4) + px(mx - 2, my, 4, 4) + px(mx + 2, my + 3, 4, 4) + px(mx + 6, my, 4, 4);
      else mouth = px(mx - 8, my, 16, 4);
      return '<g class="av-eyes">' + eyes + '</g>' + brows + mouth;
    }
    const sw = 'stroke="' + c + '" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"';
    f.ex.forEach((x, i) => {
      if (mood === 'happy') eyes += '<path d="M' + (x - s) + ' ' + (y + 2) + ' Q ' + x + ' ' + (y - s - 2) + ' ' + (x + s) + ' ' + (y + 2) + '" ' + sw + '/>';
      else {
        const ry = mood === 'sad' ? s * 0.7 : s * 0.85;
        eyes += '<ellipse cx="' + x + '" cy="' + (y + (mood === 'sad' ? 1 : 0)) + '" rx="' + (s * 0.68).toFixed(1) + '" ry="' + ry.toFixed(1) + '" fill="' + c + '"/>';
        if (f.shine) eyes += '<circle cx="' + (x + s * 0.25).toFixed(1) + '" cy="' + (y - s * 0.3).toFixed(1) + '" r="' + (s * 0.22).toFixed(1) + '" fill="#fff"/>';
      }
      const bx = 'M' + (x - s) + ' ';
      if (mood === 'sad') brows += '<path d="' + (i === 0 ? bx + (y - s - 2) + ' L ' + (x + s) + ' ' + (y - s - 6) : bx + (y - s - 6) + ' L ' + (x + s) + ' ' + (y - s - 2)) + '" ' + sw + '/>';
      if (mood === 'angry') brows += '<path d="' + (i === 0 ? bx + (y - s - 6) + ' L ' + (x + s) + ' ' + (y - s - 1) : bx + (y - s - 1) + ' L ' + (x + s) + ' ' + (y - s - 6)) + '" ' + sw + '/>';
    });
    if (mood === 'happy') mouth = '<path d="M' + (mx - 9) + ' ' + my + ' Q ' + mx + ' ' + (my + 10) + ' ' + (mx + 9) + ' ' + my + '" ' + sw + '/>';
    else if (mood === 'sad') mouth = '<path d="M' + (mx - 8) + ' ' + (my + 5) + ' Q ' + mx + ' ' + (my - 3) + ' ' + (mx + 8) + ' ' + (my + 5) + '" ' + sw + '/>';
    else if (mood === 'angry') mouth = '<path d="M' + (mx - 9) + ' ' + (my + 4) + ' L ' + (mx - 4.5) + ' ' + my + ' L ' + mx + ' ' + (my + 4) + ' L ' + (mx + 4.5) + ' ' + my + ' L ' + (mx + 9) + ' ' + (my + 4) + '" ' + sw + '/>';
    else mouth = '<path d="M' + (mx - 7) + ' ' + (my + 2) + ' L ' + (mx + 7) + ' ' + (my + 2) + '" ' + sw + '/>';
    return '<g class="av-eyes">' + eyes + '</g>' + brows + mouth;
  }
  function starPoints(cx, cy, R, r, n) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n;
      const rr = i % 2 ? r : R;
      pts.push((cx + rr * Math.cos(a)).toFixed(1) + ',' + (cy + rr * Math.sin(a)).toFixed(1));
    }
    return pts.join(' ');
  }
  /** o: {hue, idx (0–6), mood, sweat, think, cls, label} → SVG-String */
  function avatarSVG(o) {
    const h = typeof o.hue === 'number' ? o.hue : 212;
    const idx = U.clamp(o.idx | 0, 0, 6);
    const mood = o.mood || 'neutral';
    const id = 'av' + ++avSeq;
    const col = {
      main: 'hsl(' + h + ' 72% 58%)',
      mid: 'hsl(' + h + ' 60% 44%)',
      dark: 'hsl(' + h + ' 55% 26%)',
      light: 'hsl(' + h + ' 88% 86%)',
      glow: 'hsl(' + h + ' 100% 74%)',
    };
    const st3 = 'stroke="' + OUT + '" stroke-width="3"';
    let defs = '';
    let back = '';
    let body = '';
    let front = '';
    let f;
    if (idx === 0) {
      body =
        '<rect x="47" y="86" width="26" height="12" fill="' + col.mid + '" ' + st3 + '/>' +
        '<rect x="32" y="96" width="56" height="9" rx="3" fill="' + col.main + '" ' + st3 + '/>' +
        '<rect x="16" y="20" width="88" height="70" rx="10" fill="' + col.main + '" ' + st3 + '/>' +
        '<rect x="26" y="29" width="68" height="50" rx="6" fill="#111827" stroke="' + OUT + '" stroke-width="2"/>' +
        '<path d="M30 34h18" stroke="#ffffff" stroke-opacity=".18" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="94" cy="84" r="2.6" fill="' + col.glow + '"/>';
      f = { pixel: true, ex: [47, 73], ey: 50, mx: 60, my: 64, s: 5, col: col.glow };
    } else if (idx === 1 || idx === 2) {
      if (idx === 2) back = '<path d="M20 60 C 20 22 100 22 100 60" fill="none" stroke="' + col.dark + '" stroke-width="7" stroke-linecap="round"/>';
      body =
        (idx === 1 ? '<path d="M60 27V14" ' + st3 + '/><circle cx="60" cy="11" r="6" fill="' + col.glow + '" ' + st3 + '/>' : '') +
        '<rect x="13" y="52" width="10" height="18" rx="4" fill="' + col.mid + '" ' + st3 + '/>' +
        '<rect x="97" y="52" width="10" height="18" rx="4" fill="' + col.mid + '" ' + st3 + '/>' +
        '<rect x="21" y="26" width="78" height="70" rx="28" fill="' + col.main + '" ' + st3 + '/>' +
        '<rect x="31" y="40" width="58" height="42" rx="19" fill="' + col.light + '"/>';
      if (idx === 2) {
        front =
          '<rect x="8" y="46" width="17" height="30" rx="7" fill="' + col.dark + '" ' + st3 + '/>' +
          '<rect x="95" y="46" width="17" height="30" rx="7" fill="' + col.dark + '" ' + st3 + '/>' +
          '<path d="M103 74 Q 100 92 80 90" fill="none" stroke="' + col.dark + '" stroke-width="3.5" stroke-linecap="round"/>' +
          '<circle cx="78" cy="90" r="4" fill="' + col.glow + '" stroke="' + OUT + '" stroke-width="2"/>';
      }
      f = { ex: [48, 72], ey: 58, mx: 60, my: 71, s: 6.5, col: OUT, shine: true };
    } else if (idx === 3) {
      body =
        '<path d="M14 58 L26 50 L26 70 Z" fill="' + col.mid + '" ' + st3 + '/><path d="M106 58 L94 50 L94 70 Z" fill="' + col.mid + '" ' + st3 + '/>' +
        '<path d="M24 64 C 24 34 40 20 60 20 C 80 20 96 34 96 64 C 96 86 82 98 60 98 C 38 98 24 86 24 64 Z" fill="' + col.main + '" ' + st3 + '/>' +
        '<path d="M44 26 C 50 23 70 23 76 26" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/>' +
        '<rect x="28" y="46" width="64" height="25" rx="12.5" fill="#0f1420" stroke="' + OUT + '" stroke-width="2.5"/>';
      f = { ex: [47, 73], ey: 58, mx: 60, my: 84, s: 6, col: col.glow, visor: true };
    } else if (idx === 4) {
      defs = '<radialGradient id="' + id + 'g" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="' + col.light + '"/><stop offset=".55" stop-color="' + col.main + '"/><stop offset="1" stop-color="' + col.dark + '"/></radialGradient>';
      back =
        '<ellipse cx="60" cy="110" rx="22" ry="4" fill="' + OUT + '" opacity=".18"/>' +
        '<g transform="rotate(-14 60 62)"><ellipse cx="60" cy="62" rx="54" ry="13" fill="none" stroke="' + col.glow + '" stroke-width="4"/></g>';
      body = '<circle cx="60" cy="60" r="33" fill="url(#' + id + 'g)" ' + st3 + '/>';
      front = '<g transform="rotate(-14 60 62)"><path d="M6 62 A 54 13 0 0 0 114 62" fill="none" stroke="' + col.glow + '" stroke-width="4" stroke-linecap="round"/><circle cx="114" cy="62" r="3.5" fill="' + col.light + '" stroke="' + OUT + '" stroke-width="2"/></g>';
      f = { ex: [49, 71], ey: 56, mx: 60, my: 69, s: 6, col: OUT, shine: true };
    } else if (idx === 5) {
      back = '<circle class="av-glow" cx="60" cy="58" r="52" fill="' + col.glow + '" opacity=".28"/>';
      body =
        '<path d="M60 22 C 48 14 30 18 28 32 C 16 36 13 52 21 60 C 15 72 23 87 37 87 C 41 97 55 99 60 91 C 65 99 79 97 83 87 C 97 87 105 72 99 60 C 107 52 104 36 92 32 C 90 18 72 14 60 22 Z" fill="' + col.main + '" ' + st3 + '/>' +
        '<path d="M60 24 C 56 36 64 44 59 52" fill="none" stroke="' + col.dark + '" stroke-width="2.6" stroke-linecap="round"/>' +
        '<path d="M34 40 C 40 36 44 42 50 38 M70 38 C 76 42 80 36 86 40 M28 56 C 32 52 36 56 40 53 M80 53 C 84 56 88 52 92 56" fill="none" stroke="' + col.dark + '" stroke-width="2.4" stroke-linecap="round" opacity=".75"/>';
      f = { ex: [48, 72], ey: 64, mx: 60, my: 77, s: 6, col: OUT, shine: true };
    } else {
      defs = '<radialGradient id="' + id + 'g" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="' + col.light + '"/><stop offset="1" stop-color="' + col.main + '"/></radialGradient>';
      back =
        '<circle class="av-glow" cx="60" cy="60" r="56" fill="' + col.glow + '" opacity=".2"/>' +
        '<circle cx="60" cy="60" r="40" fill="' + col.glow + '" opacity=".28"/>';
      body = '<polygon points="' + starPoints(60, 60, 47, 27, 8) + '" fill="url(#' + id + 'g)" ' + st3 + ' stroke-linejoin="round"/>';
      front =
        '<g class="av-spark"><path d="M14 18 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" fill="' + col.glow + '"/></g>' +
        '<g class="av-spark s2"><path d="M104 92 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" fill="' + col.glow + '"/></g>' +
        '<g class="av-spark s3"><path d="M100 14 l1.3 3.2 3.2 1.3 -3.2 1.3 -1.3 3.2 -1.3 -3.2 -3.2 -1.3 3.2 -1.3z" fill="#fff"/></g>';
      f = { ex: [50, 70], ey: 57, mx: 60, my: 69, s: 5.5, col: OUT };
    }
    const face = faceSVG(f, mood);
    const sweat = o.sweat
      ? '<g class="av-sweat"><path d="M101 26 C 105 33 107 37 103 41 C 99 43 95 39 98 34 Z" fill="#5BC8F5" stroke="' + OUT + '" stroke-width="2"/></g>' +
        '<g class="av-sweat s2"><path d="M18 36 C 21 41 22 44 19 46 C 16 47 14 44 16 41 Z" fill="#5BC8F5" stroke="' + OUT + '" stroke-width="1.8"/></g>'
      : '';
    const think = o.think
      ? '<g class="av-think"><rect x="80" y="1" width="36" height="17" rx="8.5" fill="#fff" stroke="' + OUT + '" stroke-width="2"/>' +
        '<circle class="d1" cx="90" cy="9.5" r="2.4" fill="' + OUT + '"/><circle class="d2" cx="98" cy="9.5" r="2.4" fill="' + OUT + '"/><circle class="d3" cx="106" cy="9.5" r="2.4" fill="' + OUT + '"/></g>'
      : '';
    return (
      '<svg class="avatar ' + (o.cls || '') + '" viewBox="0 0 120 120" role="img" aria-label="' + esc(o.label || 'Dein Bot') + '">' +
      (defs ? '<defs>' + defs + '</defs>' : '') +
      '<g class="av-bob">' + back + body + face + front + '</g>' + sweat + think +
      '</svg>'
    );
  }
  function botAvatar(cls) {
    const dd = d || E.derive(st);
    return avatarSVG({
      hue: st.bot.hue,
      idx: st.model.idx,
      mood: moodOf(dd.sat),
      sweat: dd.util > 1,
      think: !!st.training,
      cls,
      label: st.bot.name + ', Laune: ' + satWord(dd.sat),
    });
  }
  function avatarKey() {
    const dd = d || E.derive(st);
    return [st.bot.hue, st.model.idx, moodOf(dd.sat), dd.util > 1, !!st.training].join('|');
  }
  /** Bindung für einen Avatar-Container: rendert nur neu, wenn sich Form/Laune ändert. */
  function avatarBind(cls) {
    return (el) => {
      const k = avatarKey();
      if (el._k === k) return;
      el._k = k;
      el.innerHTML = botAvatar(cls);
    };
  }

  // ------------------------------------------------------------------ Aktionen & Ereignis-Delegation
  const ACT = {}; // data-act="name" → fn(button, event)
  const SUBMIT = {}; // <form data-submit="name">
  const INPUT = {}; // data-input="name" (input-Ereignis)

  /** Ruft E.act[name] auf, zeigt Fehler als Toast und aktualisiert alles. */
  function act(name) {
    const args = Array.prototype.slice.call(arguments, 1);
    const fn = E.act[name];
    if (!st || !fn) return { ok: false };
    let r;
    try {
      r = fn.apply(null, [st].concat(args)) || { ok: true };
    } catch (e) {
      console.error(e);
      r = { ok: false, msg: 'Das hat nicht geklappt.' };
    }
    if (!r.ok) {
      sfx('error');
      buzz(25);
      if (r.msg) toast({ title: r.msg, kind: 'bad' });
    }
    afterAction();
    return r;
  }
  function okFx(msg, sound) {
    sfx(sound || 'buy');
    buzz(12);
    if (msg) toast({ title: msg, kind: 'good' });
  }
  function afterAction(notes) {
    if (!st) return;
    notes = notes || [];
    try {
      E.checkQuests(st, notes);
    } catch (e) {
      console.error(e);
    }
    if (notes.length) UI.notes(notes);
    if (host && host.markDirty) host.markDirty();
    UI.refresh();
  }

  function onClick(ev) {
    const b = ev.target.closest && ev.target.closest('[data-act]');
    if (!b || b.disabled) return;
    if (b.dataset.confirm && !b.classList.contains('armed')) {
      ev.preventDefault();
      arm(b);
      return;
    }
    if (b.classList.contains('armed')) disarm(b);
    const fn = ACT[b.dataset.act];
    if (!fn) return;
    ev.preventDefault();
    try {
      fn(b, ev);
    } catch (e) {
      console.error(e);
      toast({ title: 'Ups, das hat nicht geklappt.', kind: 'bad' });
    }
  }
  function arm(b) {
    b.dataset.orig = b.innerHTML;
    b.classList.add('armed');
    b.textContent = b.dataset.confirm;
    sfx('tap');
    buzz(10);
    b._armT = setTimeout(() => disarm(b), 3500);
  }
  function disarm(b) {
    clearTimeout(b._armT);
    if (!b.classList.contains('armed')) return;
    b.classList.remove('armed');
    if (b.dataset.orig != null) b.innerHTML = b.dataset.orig;
  }
  function wireGlobal() {
    document.addEventListener('click', onClick);
    document.addEventListener('submit', (ev) => {
      const f = ev.target;
      ev.preventDefault();
      const fn = f && f.dataset && SUBMIT[f.dataset.submit];
      if (fn) {
        try {
          fn(f);
        } catch (e) {
          console.error(e);
        }
      }
    });
    document.addEventListener('input', (ev) => {
      const t = ev.target;
      const fn = t && t.dataset && INPUT[t.dataset.input];
      if (fn) {
        try {
          fn(t, ev);
        } catch (e) {
          console.error(e);
        }
      }
    });
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target && e.target.matches && e.target.matches('input[type="range"]')) ui.dragging = e.target;
      },
      true
    );
    const endDrag = () => {
      if (ui.dragging && ui.dragging.matches && ui.dragging.matches('input[type="range"]')) ui.dragging = null;
    };
    document.addEventListener('pointerup', endDrag, true);
    document.addEventListener('pointercancel', endDrag, true);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && sheetCur && !sheetCur.o.decision) closeSheet();
    });
    window.addEventListener('resize', placeToasts);
  }
  ACT.closeSheet = () => closeSheet();

  // ------------------------------------------------------------------ Grundgerüst
  let rootEl = null;
  let shellEl = null;
  let screenEl = null;
  let mainEl = null;
  let questEl = null;
  let daybarEl = null;
  let hudEl = null;
  let hudBinder = null;
  let questBinder = null;
  const panels = {};
  const navBtns = {};
  const speedBtns = [];

  function shellHTML() {
    const nav = TAB_IDS.map(
      (id) =>
        '<button class="nav-btn" type="button" data-act="tab" data-tab="' + id + '" id="nav-' + id + '">' +
        '<span class="nav-ico">' + ICON[id] + '</span><span class="nav-lbl">' + TAB_LABEL[id] + '</span>' +
        '<span class="nav-dot" hidden>NEU</span><span class="nav-lock" hidden>' + ICON.lock + '</span></button>'
    ).join('');
    const speeds = [0, 1, 2, 4]
      .map((v) => '<button class="speed-btn" type="button" data-act="speed" data-v="' + v + '" id="speed-' + v + '" aria-pressed="false" aria-label="' + (v ? 'Tempo ' + v + '×' : 'Pause') + '">' + (v ? v + '×' : ICON.pause) + '</button>')
      .join('');
    return (
      '<div class="shell" id="shell" hidden>' +
      '<header class="hud" id="hud">' +
      '<div class="hud-stats">' +
      '<button class="hstat hs-cash" type="button" data-act="explain" data-k="cash" id="hud-cash" data-s="cashS" aria-label="Kontostand – Erklärung öffnen">' +
      '<b class="hstat-val" data-x="cash"></b><small class="hstat-sub"><span class="hstat-ico">' + ICON.coin + '</span><span data-t="cashd" data-s="cashdS"></span></small></button>' +
      '<button class="hstat hs-users" type="button" data-act="explain" data-k="users" id="hud-users" aria-label="Nutzer – Erklärung öffnen">' +
      '<b class="hstat-val" data-x="users"></b><small class="hstat-sub"><span class="hstat-ico">' + ICON.users + '</span><span data-t="usersd"></span></small></button>' +
      '<button class="hstat hs-sat" type="button" data-act="explain" data-k="sat" id="hud-sat" data-s="satS" aria-label="Laune – Erklärung öffnen">' +
      '<b class="hstat-val" data-t="sat"></b><small class="hstat-sub"><span class="hstat-ico">' + ICON.heart + '</span><span>Laune</span></small></button>' +
      '<button class="hstat hs-stars" type="button" data-act="explain" data-k="stars" id="hud-stars" data-h="starsHide" aria-label="Bewertung – Erklärung öffnen">' +
      '<b class="hstat-val" data-t="stars"></b><small class="hstat-sub"><span class="hstat-ico">' + ICON.star + '</span><span>Sterne</span></small></button>' +
      '</div>' +
      '<div class="hud-time">' +
      '<button class="hud-date" type="button" data-act="explain" data-k="time" id="hud-date" data-s="timeS" aria-label="Spielzeit – Erklärung öffnen">' +
      '<span class="hud-day" data-t="day"></span><span class="hud-dt" data-t="date"></span>' +
      '<span class="daybar"><span class="daybar-fill" id="daybar"></span></span></button>' +
      '<div class="speed" role="group" aria-label="Spieltempo">' + speeds + '</div>' +
      '</div></header>' +
      '<button class="quest" type="button" id="quest" data-act="quest" aria-label="Aktuelles Ziel">' +
      '<span class="quest-ico">' + ICON.target + '</span>' +
      '<span class="quest-main"><span class="quest-kicker">Ziel</span><span class="quest-title" data-t="qtitle"></span>' +
      '<span class="quest-bar"><span class="quest-fill" data-w="qfrac"></span></span></span>' +
      '<span class="quest-prog" data-t="qprog"></span><span class="quest-chev">' + ICON.chev + '</span></button>' +
      '<div class="toasts" id="toasts" aria-live="polite"></div>' +
      '<main class="main" id="main">' +
      TAB_IDS.map((id) => '<section class="panel" id="tab-' + id + '" data-tab="' + id + '" aria-label="' + TAB_LABEL[id] + '" hidden></section>').join('') +
      '</main>' +
      '<nav class="nav" id="nav" aria-label="Hauptmenü">' + nav + '</nav>' +
      '</div>' +
      '<div class="screen" id="screen" hidden></div>' +
      '<div class="sheets" id="sheets"></div>' +
      '<canvas class="confetti" id="confetti" aria-hidden="true"></canvas>'
    );
  }

  function placeToasts() {
    if (!toastBox || !questEl || !shellEl || shellEl.hidden) return;
    const top = questEl.offsetTop + questEl.offsetHeight + 8;
    toastBox.style.top = top + 'px';
  }

  const hudBinds = {
    cash: (el) => fitText(el, hudMoney(st.cash), 8),
    cashS: () => (st.cash < 0 ? 'bad' : 'ok'),
    cashd: () => (d.profitMonthly >= 0 ? '+' : '') + hudMoney(d.profitMonthly / 30) + '/Tag',
    cashdS: () => (d.profitMonthly >= 0 ? 'good' : 'bad'),
    users: (el) => fitText(el, compact(d.users), 7),
    usersd: () => {
      const h = st.history;
      if (h.length < 2) return 'Nutzer';
      const dv = h[h.length - 1].u - h[h.length - 2].u;
      return (dv >= 0 ? '+' : '') + compact(dv) + '/Tag';
    },
    sat: () => Math.round(d.sat) + ' %',
    satS: () => satBand(d.sat),
    stars: () => U.fmtDec(d.rating, 1),
    starsHide: () => !d.ratingVisible,
    day: () => (ui.paused ? 'Pause · ' : '') + 'Tag ' + (st.day + 1),
    date: () => (st.pending.length ? 'Entscheidung wartet' : U.fmtDateShort(st.day)),
    timeS: () => (ui.paused || st.pending.length ? 'paused' : 'run'),
  };
  const questBinds = {
    qtitle: () => {
      const q = D.QUESTS[st.quest];
      return q ? q.title : 'Alle Ziele geschafft!';
    },
    qfrac: () => questInfo().frac * 100,
    qprog: () => questInfo().txt,
  };
  let qiCache = null;
  function questInfo() {
    if (qiCache && qiCache.day === st.day && qiCache.t === ui.refreshN) return qiCache;
    const q = D.QUESTS[st.quest];
    let frac = 1;
    let txt = '🏆';
    if (q) {
      const p = E.questProgress(st, d, q);
      frac = U.clamp(p.frac, 0, 1);
      const c = q.check || {};
      if (p.goal <= 1) txt = Math.round(frac * 100) + ' %';
      else if (c.mrr !== undefined || c.valuation !== undefined) txt = U.fmtNum(Math.min(p.cur, p.goal)) + '/' + U.fmtNum(p.goal);
      else if (c.rating !== undefined && p.goal === c.rating) txt = U.fmtDec(p.cur, 1) + '/' + U.fmtDec(p.goal, 1);
      else txt = U.fmtNum(Math.min(p.cur, p.goal)) + '/' + U.fmtNum(p.goal);
    }
    qiCache = { day: st.day, t: ui.refreshN, frac, txt };
    return qiCache;
  }

  function buildShell() {
    rootEl = document.getElementById('app') || document.body;
    rootEl.innerHTML = shellHTML();
    shellEl = $('#shell');
    screenEl = $('#screen');
    sheetsEl = $('#sheets');
    toastBox = $('#toasts');
    mainEl = $('#main');
    questEl = $('#quest');
    daybarEl = $('#daybar');
    hudEl = $('#hud');
    TAB_IDS.forEach((id) => {
      panels[id] = $('#tab-' + id);
      navBtns[id] = $('#nav-' + id);
    });
    $$('.speed-btn').forEach((b) => speedBtns.push(b));
    hudBinder = new Binder().scan(hudEl, hudBinds);
    questBinder = new Binder().scan(questEl, questBinds);
    if (window.ResizeObserver) {
      try {
        new ResizeObserver(placeToasts).observe(hudEl);
      } catch (e) {
        /* egal */
      }
    }
  }

  // ------------------------------------------------------------------ Tabs
  const TABS = {}; // id → {sig(), build(panel, binder), update(), built, lastSig, binder}
  function busy(el) {
    const a = document.activeElement;
    if (a && el.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
    if (ui.dragging && el.contains(ui.dragging)) return true;
    return false;
  }
  function ensureTab(id, force) {
    const T = TABS[id];
    if (!T || !st) return false;
    let sig;
    try {
      sig = T.sig();
    } catch (e) {
      console.error(e);
      sig = 'err' + Math.random();
    }
    if (!force && T.built && sig === T.lastSig) return false;
    if (T.built && !force && busy(panels[id])) return false;
    const keep = ui.tab === id ? mainEl.scrollTop : null;
    T.lastSig = sig;
    const b = new Binder();
    try {
      T.build(panels[id], b);
    } catch (e) {
      console.error(e);
      panels[id].innerHTML = '<div class="card"><p>Ups, dieser Bereich klemmt gerade. Das Spiel läuft weiter.</p></div>';
    }
    T.binder = b;
    T.built = true;
    if (keep != null) mainEl.scrollTop = keep;
    if (T.binder) T.binder.run();
    return true;
  }
  function rebuild(id) {
    if (TABS[id]) TABS[id].built = false;
    if (ui.tab === id) ensureTab(id, true);
  }
  function tabsOpen() {
    return E.tabs(st, d || E.derive(st));
  }
  function switchTab(id, opts) {
    opts = opts || {};
    if (!st || !TABS[id]) return;
    const open = tabsOpen();
    if (!open[id]) {
      lockedTabToast(id);
      return;
    }
    const same = ui.tab === id;
    if (!same) ui.scroll[ui.tab] = mainEl.scrollTop;
    ui.tab = id;
    uiFlags().seen[id] = 1;
    if (id === 'bot' && opts.sub) ui.sub.bot = opts.sub;
    if (id === 'firma' && opts.sub) ui.sub.firma = opts.sub;
    TAB_IDS.forEach((t) => setHidden(panels[t], t !== id));
    ensureTab(id, false);
    updateChatMode();
    if (id === 'bot' && ui.sub.bot === 'chat') ui.unread = false;
    if (!same) {
      if (id === 'bot' && ui.sub.bot === 'chat') scrollChat(true);
      else mainEl.scrollTop = opts.top ? 0 : ui.scroll[id] || 0;
      if (!opts.silent) sfx('tap');
    }
    updateNav();
    const T = TABS[id];
    if (T.binder) T.binder.run();
    if (T.update) T.update();
  }
  function updateChatMode() {
    if (mainEl) mainEl.classList.toggle('chat-mode', ui.tab === 'bot' && ui.sub.bot === 'chat');
  }
  function lockedTabToast(id) {
    const q = D.QUESTS[st.quest];
    sfx('error');
    toast({ icon: '🔒', title: TAB_LABEL[id] + ' ist noch zu', text: q ? 'Schaff erst dein Ziel: ' + q.title + '.' : 'Kommt bald!', kind: 'info' });
  }
  ACT.tab = (b) => switchTab(b.dataset.tab);

  function updateNav() {
    const open = tabsOpen();
    const seen = uiFlags().seen;
    TAB_IDS.forEach((id) => {
      const b = navBtns[id];
      const isOpen = !!open[id];
      if (b.classList.contains('locked') === isOpen) b.classList.toggle('locked', !isOpen);
      setHidden(b.querySelector('.nav-lock'), isOpen);
      const dot = b.querySelector('.nav-dot');
      const unread = id === 'bot' && ui.unread && !(ui.tab === 'bot' && ui.sub.bot === 'chat');
      const isNew = isOpen && !seen[id] && ui.tab !== id;
      setHidden(dot, !(isNew || unread));
      setText(dot, isNew ? 'NEU' : '1');
      setAttr(b, 'aria-current', ui.tab === id ? 'page' : 'false');
      if (isOpen && ui.lastTabs && ui.lastTabs[id] === false) {
        sfx('notify');
        b.classList.add('bounce');
        setTimeout(() => b.classList.remove('bounce'), 1400);
        toast({ icon: '✨', title: 'Neu: ' + TAB_LABEL[id], text: TAB_TIP[id] || '', kind: 'good', action: { label: 'Ansehen', fn: () => switchTab(id) } });
      }
    });
    ui.lastTabs = Object.assign({}, open);
  }

  function updateSpeed() {
    const cur = ui.paused ? 0 : st.speed;
    speedBtns.forEach((b) => setAttr(b, 'aria-pressed', String(+b.dataset.v === cur)));
  }
  ACT.speed = (b) => {
    const v = +b.dataset.v;
    if (v === 0) {
      ui.paused = !ui.paused;
      sfx('tap');
    } else {
      ui.paused = false;
      if (st.speed !== v) act('setSpeed', v);
      sfx('tap');
    }
    UI.refresh();
  };

  // ------------------------------------------------------------------ Refresh (max. 5×/s)
  UI.refresh = function () {
    if (!st || ui.screen) return;
    ui.refreshN = (ui.refreshN || 0) + 1;
    d = E.derive(st);
    hudBinder.run();
    questBinder.run();
    updateSpeed();
    updateNav();
    ensureTab(ui.tab, false);
    const T = TABS[ui.tab];
    if (T && T.binder) T.binder.run();
    if (T && T.update) {
      try {
        T.update();
      } catch (e) {
        console.error(e);
      }
    }
    if (sheetCur) {
      if (sheetCur.binder) sheetCur.binder.run();
      if (sheetCur.o.update) {
        try {
          sheetCur.o.update(sheetCur);
        } catch (e) {
          console.error(e);
        }
      }
    }
    checkPending();
    checkHints();
  };
  /** Jeder Frame: nur der Tagesbalken (billig). */
  UI.frame = function () {
    if (!st || !daybarEl || ui.screen) return;
    const f = U.clamp(st.dayFrac || 0, 0, 1);
    const v = 'scaleX(' + f.toFixed(3) + ')';
    if (daybarEl._v !== v) {
      daybarEl._v = v;
      daybarEl.style.transform = v;
    }
  };
  function checkHints() {
    if (E.canBailout(st) && (ui.bailoutHintDay == null || st.day - ui.bailoutHintDay > 25)) {
      ui.bailoutHintDay = st.day;
      toast({ icon: '👩‍🔧', title: 'Konto im Minus', text: 'Tante Tera könnte dir einmal aushelfen.', kind: 'warn', action: { label: 'Anpumpen', fn: doBailout }, ms: 9000 });
    }
  }
  function doBailout() {
    const r = act('bailout');
    if (r.ok) {
      okFx(r.msg, 'coin');
      if (sheetCur && sheetCur.o.key === 'x-cash') closeSheet();
    }
  }
  ACT.bailout = doBailout;

  // ------------------------------------------------------------------ Ziel-Chip
  ACT.quest = () => {
    const q = D.QUESTS[st.quest];
    if (!q) {
      openSheet({
        key: 'quest',
        title: 'Alle Ziele geschafft!',
        icon: '🏆',
        body: '<p class="lead">Wow. Du hast alle Ziele von Tante Tera erledigt. Jetzt bist du der Boss: Bau das Superhirn, werde Einhorn oder verkauf deine Firma.</p>',
      });
      return;
    }
    const r = q.reward || {};
    const rew = [r.cash ? '+' + money(r.cash) : '', r.data ? '+' + num(r.data) + ' Daten' : ''].filter(Boolean).join(' · ');
    const body =
      '<p class="q-goal">' + esc(q.goal) + '</p>' +
      '<div class="q-prog"><div class="bar bar-money"><span data-w="qfrac"></span></div><b class="num" data-t="qprog"></b></div>' +
      (q.tip ? '<div class="tera"><span class="tera-ico" aria-hidden="true">' + esc(D.MENTOR.icon) + '</span><p><b>' + esc(D.MENTOR.name) + ':</b> „' + esc(q.tip) + '"</p></div>' : '') +
      (rew ? '<p class="q-rew">Belohnung: <b>' + esc(rew) + '</b></p>' : '') +
      '<button class="btn btn-primary btn-block" type="button" data-act="questGo">Zeig mir wo ' + ICON.chev + '</button>';
    openSheet({ key: 'quest', title: q.title, icon: '🎯', body, binds: questBinds });
  };
  ACT.questGo = () => {
    const q = D.QUESTS[st.quest];
    closeSheet();
    if (!q) return;
    const c = q.check || {};
    const opts = { top: true };
    if (q.tab === 'bot') opts.sub = c.modelIdx !== undefined ? 'modell' : 'chat';
    if (q.tab === 'firma') opts.sub = c.users !== undefined ? 'werbung' : c.team !== undefined ? 'team' : c.world !== undefined ? 'werbung' : 'uebersicht';
    if (q.tab === 'bot' && opts.sub !== ui.sub.bot) {
      ui.sub.bot = opts.sub;
      if (TABS.bot) TABS.bot.built = false;
    }
    if (q.tab === 'firma' && opts.sub !== ui.sub.firma) {
      ui.sub.firma = opts.sub;
      if (TABS.firma) TABS.firma.built = false;
    }
    switchTab(q.tab, opts);
    if (q.tab === ui.tab) {
      const target = c.server ? '#srv-' + c.server : c.tierOn ? '#tier-' + c.tierOn : c.location ? '#loc-card' : null;
      const t = target && $(target);
      if (t) {
        t.scrollIntoView({ block: 'center', behavior: P.reducedMotion() ? 'auto' : 'smooth' });
        t.classList.add('flash');
        setTimeout(() => t.classList.remove('flash'), 1600);
      }
    }
  };

  // ------------------------------------------------------------------ Erklär-Sheets (HUD antippen)
  function aggComps() {
    const sum = {};
    let n = 0;
    SEGS.forEach((s) => {
      const o = d.seg[s.id];
      if (!o) return;
      Object.keys(o.tiers).forEach((t) => {
        const u = st.seg[s.id].users[t];
        if (!(u > 0)) return;
        const cp = o.tiers[t].comps;
        Object.keys(cp).forEach((k) => (sum[k] = (sum[k] || 0) + cp[k] * u));
        n += u;
      });
    });
    if (!n) return null;
    Object.keys(sum).forEach((k) => (sum[k] /= n));
    return sum;
  }
  const COMP_HINT = {
    price: ['Zu teuer für das, was dein Bot kann.', 'Der Preis wirkt fair.'],
    quality: ['Dein Bot ist dümmer, als die Leute erwarten. Trainiere ein größeres Modell!', 'Dein Bot ist schlauer als erwartet.'],
    features: ['Es fehlen Funktionen, die andere Bots schon haben.', 'Viele nützliche Funktionen.'],
    speed: ['Die Server sind überlastet, Antworten dauern ewig.', 'Antworten kommen schnell.'],
    trust: ['Die Leute trauen dir nicht ganz (Ruf, Datenschutz).', 'Guter Ruf, die Leute vertrauen dir.'],
    support: ['Zu wenig Support für so viele Nutzer.', 'Support ist gut erreichbar.'],
    limits: ['Das Free-Limit oder die Werbung nerven.', 'Free-Version ist großzügig.'],
    fun: ['Die Persönlichkeit kommt bei manchen nicht an.', 'Die Persönlichkeit kommt gut an.'],
    events: ['Ein Ereignis hängt dir noch nach.', 'Gute Stimmung durch ein Ereignis.'],
  };
  function compListHTML(sum, neg) {
    const keys = Object.keys(sum)
      .filter((k) => (neg ? sum[k] < -2 : sum[k] > 2))
      .sort((a, b) => (neg ? sum[a] - sum[b] : sum[b] - sum[a]))
      .slice(0, 3);
    if (!keys.length) return '<p class="muted small">' + (neg ? 'Gerade nervt nichts Großes. 🎉' : 'Noch nichts Besonderes.') + '</p>';
    return (
      '<ul class="comp-list">' +
      keys
        .map(
          (k) =>
            '<li class="' + (neg ? 'neg' : 'pos') + '"><span class="comp-pts num">' + (neg ? '−' : '+') + Math.round(Math.abs(sum[k])) + '</span>' +
            '<span><b>' + esc(COMP_LABEL[k] || k) + '</b><small>' + esc((COMP_HINT[k] || ['', ''])[neg ? 0 : 1]) + '</small></span></li>'
        )
        .join('') +
      '</ul>'
    );
  }
  ACT.explain = (b) => openExplain(b.dataset.k);
  function openExplain(k) {
    if (!st) return;
    d = E.derive(st);
    if (k === 'cash') {
      const row = (label, key, cls) => '<div class="kv ' + (cls || '') + '"><span>' + label + '</span><b class="num" data-t="' + key + '"></b></div>';
      const body =
        '<div class="xp-hero"><b class="xp-big num" data-t="xcash" data-s="xcashS"></b><span class="xp-sub" data-t="xcashd"></span></div>' +
        '<p>So viel Geld hat deine Firma. Rein kommt, was Abos und Werbung bringen. Raus geht, was Server, Miete und dein Team kosten.</p>' +
        '<h3 class="h-sm">Pro Monat</h3><div class="kv-list">' +
        row('Abos', 'xmrr', 'pos') + row('Werbung', 'xads', 'pos') +
        row('Server &amp; Cloud', 'xsrv', 'neg') + row('Miete', 'xrent', 'neg') + row('Gehälter', 'xsal', 'neg') + row('Strom', 'xen', 'neg') +
        '<div class="kv neg" data-h="xlawH"><span>KI-Gesetz-Strafe</span><b class="num" data-t="xlaw"></b></div>' +
        '<div class="kv total" data-s="xprofS"><span>Ergebnis</span><b class="num" data-t="xprof"></b></div></div>' +
        '<div class="note"><b>Dispo:</b> Du darfst bis <b data-t="xod"></b> ins Minus. Bleibst du ' + C.bankruptDays + ' Tage darunter, ist die Firma pleite.<span class="bad-ink" data-t="xodd"></span></div>' +
        '<button class="btn btn-money btn-block" type="button" data-act="bailout" data-h="xbailH">' + esc(D.MENTOR.icon) + ' Tante Tera anpumpen (+' + money(C.bailout) + ')</button>';
      openSheet({
        key: 'x-cash',
        title: 'Dein Geld',
        icon: '💰',
        body,
        binds: {
          xcash: () => money(st.cash),
          xcashS: () => (st.cash < 0 ? 'bad' : 'ok'),
          xcashd: () => U.fmtDelta(d.profitMonthly / 30, money) + ' pro Tag',
          xmrr: () => signedMoney(d.mrr),
          xads: () => signedMoney(d.adRevenue),
          xsrv: () => signedMoney(d.costServers + d.costCloud, true),
          xrent: () => signedMoney(d.costRent, true),
          xsal: () => signedMoney(d.costSalaries, true),
          xen: () => signedMoney(d.costEnergy, true),
          xlaw: () => signedMoney(d.costLaw, true),
          xlawH: () => !(d.costLaw > 0),
          xprof: () => U.fmtDelta(d.profitMonthly, money),
          xprofS: () => (d.profitMonthly >= 0 ? 'good' : 'bad'),
          xod: () => '−' + money(d.overdraftLimit),
          xodd: () => (st.overdraftDays > 0 ? ' Achtung: schon ' + st.overdraftDays + ' Tage überzogen!' : ''),
          xbailH: () => !E.canBailout(st),
        },
      });
    } else if (k === 'users') {
      const segRows = SEGS.map(
        (s) =>
          '<div class="seg-row"><span class="seg-ico" aria-hidden="true">' + s.icon + '</span><span class="seg-name">' + esc(s.name) + '</span>' +
          '<b class="num" data-t="xu-' + s.id + '"></b></div>'
      ).join('');
      const binds = {
        xu: () => num(d.users),
        xfree: () => num(d.free),
        xsubs: () => num(d.subs),
        xtiers: () =>
          PAID.filter((t) => st.tiers[t].on)
            .map((t) => TIER[t].name + ' ' + num(d.tierUsers[t]))
            .join(' · ') || 'noch kein Abo aktiv',
      };
      SEGS.forEach((s) => (binds['xu-' + s.id] = () => num(d.seg[s.id].users)));
      openSheet({
        key: 'x-users',
        title: 'Deine Nutzer',
        icon: '👥',
        body:
          '<div class="xp-hero"><b class="xp-big num" data-t="xu"></b><span class="xp-sub">Leute nutzen deinen Bot</span></div>' +
          '<div class="kv-list">' + kv('Gratis (Free)', '<span data-t="xfree"></span>') + kv('Zahlende Abos', '<span data-t="xsubs"></span>') + '</div>' +
          '<p class="small muted" data-t="xtiers"></p>' +
          '<h3 class="h-sm">Wer nutzt dich?</h3><div class="seg-list">' + segRows + '</div>' +
          '<p class="small muted">Neue Leute kommen, wenn sie dich kennen (Werbung, Mundpropaganda) und deine Bewertungen gut sind. Wer enttäuscht geht, kommt so schnell nicht wieder.</p>',
        binds,
      });
    } else if (k === 'sat') {
      const box = document.createElement('div');
      const render = () => {
        const sum = aggComps();
        box.innerHTML =
          '<div class="xp-hero"><b class="xp-big num" data-t="xsat" data-s="xsatS"></b><span class="xp-sub" data-t="xsatw"></span></div>' +
          '<p>So zufrieden sind deine Nutzer im Schnitt. <b>Ab 70 % kündigt kaum jemand.</b> Darunter steigt die Kündigungsrate steil an. Zufriedene erzählen es weiter, Sauere schreiben schlechte Bewertungen.</p>' +
          (sum
            ? '<h3 class="h-sm">Was gerade nervt</h3>' + compListHTML(sum, true) + '<h3 class="h-sm">Was gut ankommt</h3>' + compListHTML(sum, false)
            : '<p class="muted">Noch keine Nutzer, noch keine Meinung.</p>');
      };
      render();
      let last = st.day;
      openSheet({
        key: 'x-sat',
        title: 'Laune deiner Nutzer',
        icon: '❤️',
        body: box,
        binds: { xsat: () => Math.round(d.sat) + ' %', xsatS: () => satBand(d.sat), xsatw: () => satEmoji(d.sat) + ' ' + satWord(d.sat) },
        update: (rec) => {
          if (st.day !== last) {
            last = st.day;
            render();
            rebindSheet(rec);
          }
        },
      });
    } else if (k === 'stars') {
      const rv = st.reviews.slice(0, 3);
      openSheet({
        key: 'x-stars',
        title: 'Bewertungen',
        icon: '⭐',
        body:
          '<div class="xp-hero"><b class="xp-big num" data-t="xr"></b><span class="xp-sub stars-txt" data-t="xrs"></span></div>' +
          '<p>Die Sterne folgen der Laune, aber mit Verspätung: Die Laune von heute sind die Sterne von nächster Woche. Gute Sterne bringen mehr neue Nutzer.</p>' +
          '<div class="kv-list">' + kv('Wirkung auf Neukunden', '<span data-t="xrf"></span>') + '</div>' +
          (rv.length ? '<h3 class="h-sm">Neueste Bewertungen</h3><div class="reviews">' + rv.map(reviewHTML).join('') + '</div>' : ''),
        binds: { xr: () => U.fmtDec(d.rating, 1), xrs: () => starsTxt(d.rating), xrf: () => '×' + U.fmtDec(d.ratingFactor, 2) },
      });
    } else if (k === 'time') {
      openSheet({
        key: 'x-time',
        title: 'Zeit',
        icon: '📅',
        body:
          '<div class="xp-hero"><b class="xp-big" data-t="xday"></b><span class="xp-sub" data-t="xdate"></span></div>' +
          '<p>Ein Spieltag dauert ' + U.fmtDec(C.secondsPerDay, 0) + ' Sekunden (bei 1×). Mit 2× und 4× geht es schneller, mit ⏸ hältst du an.</p>' +
          '<ul class="dots"><li>Jeden Monat gibt es einen <b>Monatsbericht</b>.</li><li>Jedes Jahr gibt es ein <b>Jahreszeugnis</b>.</li><li>Bei wichtigen <b>Entscheidungen</b> hält das Spiel automatisch an.</li><li>Ist das Spiel zu, laufen höchstens ' + C.offlineMaxDays + ' Tage weiter (1 Tag pro ' + C.offlineMinutesPerDay + ' Minuten).</li></ul>',
        binds: { xday: () => 'Tag ' + (st.day + 1), xdate: () => U.fmtDate(st.day) },
      });
    }
  }

  // ================================================================== Bot-Gehirn (mit Notlösung, falls bot.js fehlt)
  const botWarned = {};
  function safeBot(fn, args, fallback) {
    const b = K.bot;
    if (b && typeof b[fn] === 'function') {
      try {
        const r = b[fn].apply(b, args);
        if (r != null && r !== '') return r;
      } catch (e) {
        if (!botWarned[fn]) {
          botWarned[fn] = 1;
          console.warn('[ui] KIT.bot.' + fn + ' ist fehlgeschlagen', e);
        }
      }
    }
    return typeof fallback === 'function' ? fallback() : fallback;
  }
  function safeReply(text) {
    const r = safeBot('reply', [text, chatCtx()], null);
    if (r && typeof r.text === 'string' && r.text.trim()) return r;
    return { text: '…', intent: 'unknown' };
  }
  function localThought() {
    const dd = d || E.derive(st);
    if (dd.util > 1) return 'Puh, so viele Nachrichten… ich schwitze!';
    if (st.training) return 'Ich lerne gerade. Gehirnjogging!';
    if (st.research) return 'Bald kann ich ' + FEAT[st.research.id].name + '!';
    if (st.cash < 0) return 'Ähm… unser Konto ist im Minus.';
    if (dd.users > 5 && dd.sat < 40) return 'Die Leute sind sauer auf mich.';
    if (dd.sat > 70) return 'Alle mögen mich! Glaub ich.';
    return 'Ich bin bereit. Schreib mir!';
  }
  function nextModel() {
    return D.MODELS[st.model.idx + 1] || null;
  }
  function bubbleStyle(mi) {
    return mi <= 0 ? 'pixel' : mi <= 2 ? 'mono' : 'smart';
  }

  // ================================================================== Tab: Bot
  const BOT_SUBS = [
    ['chat', 'Chat'],
    ['training', 'Training'],
    ['modell', 'Modell'],
  ];
  function micAvail() {
    return has('hoeren') && P.dictation.available();
  }
  function speakAvail() {
    return has('stimme') && P.speech.available();
  }
  function aiAvail() {
    return st.model.idx >= 4 && P.ai.available() && !!(K.bot && typeof K.bot.buildAiTurns === 'function');
  }
  const QUICK_FEATS = ['witze', 'mathe', 'uebersetzer', 'bild', 'berater', 'code', 'musik', 'video', 'websuche', 'tutor', 'gedaechtnis', 'agenten'];
  function quickKey() {
    return QUICK_FEATS.map((id) => (has(id) ? 1 : 0)).join('');
  }

  TABS.bot = {
    sig() {
      const s = ui.sub.bot;
      let extra = '';
      if (s === 'chat') extra = [micAvail(), speakAvail(), aiAvail(), quickKey()].join(',');
      else if (s === 'modell') extra = [st.training ? st.training.idx + ':' + st.training.share : '-', JSON.stringify(st.dataBought), st.dataSharing].join(',');
      return [s, st.model.idx, st.model.gen, st.bot.name, st.bot.personality, st.bot.hue, !!st.training, extra].join('|');
    },
    build(panel, b) {
      chatLogEl = null;
      panel.innerHTML =
        botHeadHTML() +
        '<div class="seg" role="tablist" aria-label="Bot-Bereiche">' +
        BOT_SUBS.map(
          ([id, label]) =>
            '<button class="seg-btn" type="button" role="tab" data-act="botSub" data-v="' + id + '" id="botsub-' + id + '" aria-selected="' + (ui.sub.bot === id) + '">' + label +
            (id === 'training' ? ' <span class="seg-badge num" data-t="cardsBadge" data-h="cardsBadgeH"></span>' : '') +
            '</button>'
        ).join('') +
        '</div><div class="bot-sub" id="bot-sub"></div>';
      const sub = panel.querySelector('#bot-sub');
      if (ui.sub.bot === 'chat') buildChat(sub);
      else if (ui.sub.bot === 'training') buildTraining(sub);
      else buildModel(sub);
      b.scan(panel, botBinds());
    },
    update() {
      if (ui.sub.bot === 'chat') {
        syncChat();
        animFrames();
        const mic = $('#chat-mic');
        if (mic) mic.classList.toggle('on', P.dictation.state() === 'listening');
      } else if (ui.sub.bot === 'training') updateTraining();
    },
  };
  ACT.botSub = (b) => {
    const v = b.dataset.v;
    if (v === ui.sub.bot) return;
    ui.sub.bot = v;
    sfx('tap');
    rebuild('bot');
    updateChatMode();
    if (v === 'chat') {
      ui.unread = false;
      scrollChat(true);
    } else if (v === 'training') scrollToEl($('#swipe'), 64);
    else mainEl.scrollTop = 0;
  };
  /** Scrollt den Inhaltsbereich so, dass el oben (mit Abstand) sichtbar ist. */
  function scrollToEl(el, gap) {
    if (!el || !mainEl) return;
    const top = el.getBoundingClientRect().top - mainEl.getBoundingClientRect().top + mainEl.scrollTop - (gap || 8);
    mainEl.scrollTop = Math.max(0, top);
  }
  /** Gewählten Chip in einer waagrechten Chip-Leiste sichtbar machen. */
  function revealChip(row) {
    if (!row) return;
    const sel = row.querySelector('[aria-pressed="true"]');
    if (!sel) return;
    const left = sel.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + sel.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = Math.max(0, left - (row.clientWidth - sel.offsetWidth) / 2);
  }

  function iqMax() {
    return Math.max(10, Math.max(d.quality, d.expect) * 1.25);
  }
  function botHeadHTML() {
    const m = D.MODELS[st.model.idx];
    const p = PERS[st.bot.personality] || D.PERSONALITIES[0];
    return (
      '<div class="card bot-head">' +
      '<div class="bh-row"><div class="bh-av" data-x="av"></div>' +
      '<div class="bh-info">' +
      '<div class="bh-top"><h2 class="bh-name">' + esc(st.bot.name) + '</h2><span class="ver">v' + st.model.gen + '.0</span></div>' +
      '<div class="bh-model">Modell „' + esc(m.name) + '" · ' + esc(m.params) + ' Parameter</div>' +
      '<div class="iq"><div class="iq-top"><span>IQ <b class="num" data-t="iq"></b></span><span class="muted">Markt: <b class="num" data-t="exp"></b></span></div>' +
      '<div class="iq-bar" data-s="iqS"><span class="iq-fill" data-w="iqW"></span><span class="iq-mark" data-x="iqM"></span></div></div>' +
      '<div class="bh-chips"><span class="chip">' + p.icon + ' ' + esc(p.name) + '</span>' +
      '<span class="chip chip-ai" data-h="trH">🧠 lernt gerade</span><span class="chip chip-bad" data-h="hotH">🥵 überlastet</span></div>' +
      '</div></div>' +
      '<p class="thought" data-x="thought"></p>' +
      '</div>'
    );
  }
  function botBinds() {
    const map = {
      av: avatarBind('av-lg'),
      iq: () => U.fmtDec(d.quality, 1),
      exp: () => U.fmtDec(d.expect, 0),
      iqS: () => (d.quality >= d.expect ? 'good' : d.quality >= d.expect * 0.8 ? 'warn' : 'bad'),
      iqW: () => (100 * d.quality) / iqMax(),
      iqM: (el) => {
        const v = ((100 * d.expect) / iqMax()).toFixed(1) + '%';
        if (el.style.left !== v) el.style.left = v;
      },
      trH: () => !st.training,
      hotH: () => !(d.util > 1),
      thought: (el) => {
        const now = Date.now();
        if (el.textContent && now - ui.thoughtAt < 8000) return;
        ui.thoughtAt = now;
        let t = safeBot('thought', [chatCtx()], localThought);
        if (typeof t !== 'string' || !t.trim()) t = localThought();
        if (el.textContent !== t) el.textContent = t;
      },
      cardsBadge: () => String(st.cards || 0),
      cardsBadgeH: () => !(st.cards > 0),
      cards: () => String(st.cards || 0),
      streak: () => String(st.cardStreak || 0),
      dataStock: () => num(st.data),
      mIq: () => U.fmtDec(d.quality, 1),
      tune: () => '+' + U.fmtDec(st.model.tune, 2) + ' IQ (max. ' + C.feedbackCap + ')',
      trainEta: () => {
        const ti = d.trainingInfo;
        return ti ? (isFinite(ti.daysLeft) ? 'noch ' + days(ti.daysLeft) : 'steht still') : '';
      },
      trainFrac: () => (d.trainingInfo ? (100 * d.trainingInfo.progress) / Math.max(1, d.trainingInfo.total) : 0),
      trainBuyLbl: () => 'Rechenzeit mieten · ' + money(E.trainComputeCost(st, 1)),
      trainBuyS: () => (st.cash >= E.trainComputeCost(st, 1) ? 'ok' : 'poor'),
      dataDay: () => '+' + U.fmtDec(d.dataPerDay, 1) + ' pro Tag',
      dataNeedW: () => {
        const n = nextModel();
        return n ? 100 * Math.min(1, st.data / Math.max(1, n.data)) : 100;
      },
      dataNeedS: () => {
        const n = nextModel();
        return !n || st.data >= n.data ? 'good' : st.data >= n.data * 0.5 ? 'warn' : 'bad';
      },
      dataNeedT: () => {
        const n = nextModel();
        return n ? num(st.data) + ' / ' + num(n.data) + ' für „' + n.name + '"' : 'Du hast das größte Modell.';
      },
      shareGain: () => '+' + U.fmtDec(d.msgsPerDay * D.DATA_PER_MSG, 1) + ' Daten pro Tag',
      persCost: () => money(E.personalityCost(st)),
      trainS: () => (st.cash >= (nextModel() || { fee: 0 }).fee ? 'ok' : 'poor'),
    };
    D.DATASETS.forEach((ds) => (map['ds-' + ds.id] = () => (ds.once && st.dataBought[ds.id] ? 'done' : st.cash >= ds.price ? 'ok' : 'poor')));
    return map;
  }

  // ------------------------------------------------------------------ Chat
  let chatLogEl = null;
  function buildChat(box) {
    const tools = [];
    if (speakAvail())
      tools.push('<button class="tool-btn" type="button" role="switch" id="chat-speak" data-act="speakToggle" aria-checked="' + !!settings.speak + '">' + (settings.speak ? ICON.speaker : ICON.mute) + '<span>Vorlesen</span></button>');
    if (aiAvail())
      tools.push('<button class="tool-btn turbo" type="button" role="switch" id="chat-turbo" data-act="turboToggle" aria-checked="' + !!st.chat.realAi + '">' + ICON.bolt + '<span>Turbo-Hirn</span></button>');
    box.innerHTML =
      '<div class="chat-log" id="chat-log"></div>' +
      '<div class="chat-foot">' +
      (tools.length ? '<div class="chat-tools">' + tools.join('') + (aiAvail() ? '<small class="muted">Turbo-Hirn an: Antworten kommen dann von Claude.</small>' : '') + '</div>' : '') +
      '<div class="quick" id="quick">' + quickHTML() + '</div>' +
      '<form class="chat-input" id="chat-form" data-submit="chat" autocomplete="off">' +
      (micAvail() ? '<button class="mic" type="button" id="chat-mic" data-act="mic" aria-label="Spracheingabe">' + ICON.mic + '</button>' : '') +
      '<input id="chat-text" name="chat" type="text" maxlength="300" enterkeyhint="send" autocomplete="off" placeholder="Schreib ' + esc(st.bot.name) + ' was…" aria-label="Nachricht an deinen Bot">' +
      '<button class="send" type="submit" id="chat-send" aria-label="Senden">' + ICON.send + '</button>' +
      '</form></div>';
    chatLogEl = box.querySelector('#chat-log');
    const inp = box.querySelector('#chat-text');
    inp.value = ui.chatDraft || '';
    inp.addEventListener('input', () => (ui.chatDraft = inp.value));
    syncChat(true);
    if (ui.replies > 0) showTyping();
  }
  function syncChat(full) {
    if (!chatLogEl || !chatLogEl.isConnected || !st) return;
    const log = st.chat.log;
    if (full) chatLogEl.textContent = '';
    let first = chatLogEl.firstElementChild;
    while (first && first._msg && log.indexOf(first._msg) < 0) {
      const n = first.nextElementSibling;
      first.remove();
      first = n;
    }
    let lastMsg = null;
    for (let i = chatLogEl.children.length - 1; i >= 0; i--) {
      if (chatLogEl.children[i]._msg) {
        lastMsg = chatLogEl.children[i]._msg;
        break;
      }
    }
    let start = 0;
    if (lastMsg) {
      start = log.indexOf(lastMsg) + 1;
      if (start === 0) {
        chatLogEl.textContent = '';
        start = 0;
      }
    }
    if (start >= log.length) return;
    const frag = document.createDocumentFragment();
    for (let i = start; i < log.length; i++) frag.appendChild(renderMsg(log[i]));
    chatLogEl.insertBefore(frag, chatLogEl.querySelector('.msg.typing, .msg.live'));
  }
  function rateBtns(m) {
    const r = m.rated;
    return (
      '<button class="rate-btn" type="button" data-act="rate" data-v="up" aria-label="Gute Antwort" aria-pressed="' + (r === 'up') + '"' + (r ? ' disabled' : '') + '>👍</button>' +
      '<button class="rate-btn" type="button" data-act="rate" data-v="down" aria-label="Schlechte Antwort" aria-pressed="' + (r === 'down') + '"' + (r ? ' disabled' : '') + '>👎</button>'
    );
  }
  function renderMsg(m) {
    const isBot = m.from === 'bot';
    const w = document.createElement('div');
    w.className = 'msg ' + (isBot ? 'bot' : 'user');
    w._msg = m;
    const mi = typeof m.mi === 'number' ? m.mi : st.model.idx;
    let html = '<div class="bubble' + (isBot ? ' ' + (m.ai ? 'smart ai' : bubbleStyle(mi)) : '') + '">' + esc(m.text);
    if (isBot) {
      if (m.art) html += '<pre class="art">' + esc(m.art) + '</pre>';
      if (Array.isArray(m.frames) && m.frames.length) html += '<pre class="art frames" data-frames="1">' + esc(m.frames[0]) + '</pre>';
      if (m.code)
        html +=
          '<div class="code"><div class="code-h"><span>' + esc(m.lang || 'Code') + '</span><button class="btn btn-xs" type="button" data-act="copyCode">' + ICON.copy + ' Kopieren</button></div>' +
          '<pre><code>' + esc(m.code) + '</code></pre></div>';
      if (Array.isArray(m.melody) && m.melody.length) html += '<button class="btn btn-sm melody" type="button" data-act="melody">' + ICON.play + ' Melodie abspielen</button>';
    }
    html += '</div>';
    if (isBot) {
      if (m.missing && FEAT[m.missing] && !has(m.missing))
        html += '<button class="lockchip" type="button" data-act="goFeat" data-id="' + esc(m.missing) + '">' + ICON.lock + ' ' + esc(FEAT[m.missing].icon + ' ' + FEAT[m.missing].name) + ' erforschen</button>';
      if (m.action && typeof m.action === 'object')
        html += m.actionDone
          ? '<div class="actionbox done">' + ICON.check + ' Erledigt</div>'
          : '<div class="actionbox"><span>' + esc(m.action.label || 'Soll ich das machen?') + '</span><button class="btn btn-sm btn-primary" type="button" data-act="botAction">Ja, mach!</button></div>';
      if (m.note) html += '<span class="msg-note">' + esc(m.note) + '</span>';
      else if (m.ai) html += '<span class="msg-note">⚡ Turbo-Hirn (Claude)</span>';
      html += '<div class="rate">' + rateBtns(m) + '</div>';
    }
    w.innerHTML = html;
    if (Array.isArray(m.frames) && m.frames.length) {
      const f = w.querySelector('[data-frames]');
      f._frames = m.frames;
      f._fi = 0;
    }
    return w;
  }
  let framesAt = 0;
  function animFrames() {
    const now = Date.now();
    if (!chatLogEl || now - framesAt < 450) return;
    framesAt = now;
    $$('[data-frames]', chatLogEl).forEach((el) => {
      const fr = el._frames;
      if (!fr || fr.length < 2) return;
      el._fi = ((el._fi || 0) + 1) % fr.length;
      el.textContent = fr[el._fi];
    });
  }
  function scrollChat(force) {
    if (!mainEl || ui.tab !== 'bot' || ui.sub.bot !== 'chat') return;
    const near = mainEl.scrollHeight - mainEl.scrollTop - mainEl.clientHeight < 180;
    if (force || near) requestAnimationFrame(() => (mainEl.scrollTop = mainEl.scrollHeight));
  }
  function showTyping() {
    if (!chatLogEl || chatLogEl.querySelector('.msg.typing')) return;
    const t = document.createElement('div');
    t.className = 'msg bot typing';
    t.innerHTML = '<div class="bubble"><span class="dots" role="img" aria-label="' + esc(st.bot.name) + ' tippt"><i></i><i></i><i></i></span></div>';
    chatLogEl.appendChild(t);
    scrollChat();
  }
  function hideTyping() {
    if (ui.replies > 0 || !chatLogEl) return;
    const t = chatLogEl.querySelector('.msg.typing');
    if (t) t.remove();
  }
  function quickList() {
    const L = [];
    const add = (q, fill) => {
      if (!L.some((x) => x.q === q)) L.push({ q, fill: !!fill });
    };
    if (st.totals.chats < 3) add('Hallo!');
    const known = [];
    if (has('witze')) known.push('Erzähl einen Witz');
    if (has('mathe')) known.push('Was ist 7 × 8?');
    if (has('uebersetzer')) known.push('Was heißt Hund auf Englisch?');
    if (has('bild')) known.push('Mal mir eine Katze');
    if (has('berater')) known.push('Gib mir einen Tipp');
    if (has('code')) known.push('Schreib Hallo Welt in Python');
    if (has('musik')) known.push('Spiel mir ein Lied');
    if (has('video')) known.push('Mach ein Video');
    if (has('websuche')) known.push('Was gibt es Neues?');
    if (has('tutor')) known.push('Erklär mir die Photosynthese');
    if (has('gedaechtnis')) known.push('Ich heiße ');
    if (has('agenten')) known.push('Kauf einen Server');
    known.push('Was kannst du?', 'Wie geht es dir?', 'Wer hat dich gebaut?');
    const off = (st.totals.chats || 0) % known.length;
    known
      .slice(off)
      .concat(known.slice(0, off))
      .slice(0, 3)
      .forEach((q) => add(q, q === 'Ich heiße '));
    [
      ['witze', 'Erzähl einen Witz'],
      ['bild', 'Mal mir eine Katze'],
      ['musik', 'Spiel mir ein Lied'],
      ['mathe', 'Was ist 7 × 8?'],
      ['video', 'Mach ein Video'],
    ]
      .filter((x) => !has(x[0]))
      .slice(0, 2)
      .forEach((x) => add(x[1]));
    return L.slice(0, 5);
  }
  function quickHTML() {
    return quickList()
      .map((x) => '<button class="chip quick-chip" type="button" data-act="quick" data-q="' + esc(x.q) + '"' + (x.fill ? ' data-fill="1"' : '') + '>' + esc(x.fill ? 'Ich heiße …' : x.q) + '</button>')
      .join('');
  }
  function replyDelay() {
    return U.clamp((d || E.derive(st)).latency * 0.8, 0.4, 4) * 1000;
  }
  function sendChat(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!text || !st) return;
    const gen = ui.gen;
    E.act.chatMessage(st, 'user', text);
    ui.chatDraft = '';
    const inp = $('#chat-text');
    if (inp) inp.value = '';
    sfx('tap');
    afterAction();
    syncChat();
    scrollChat(true);
    ui.replies++;
    showTyping();
    const q = $('#quick');
    if (q) q.innerHTML = quickHTML();
    if (st.chat.realAi && aiAvail()) aiReply(text, gen);
    else localReply(text, gen);
  }
  function localReply(text, gen, note) {
    const r = safeReply(text);
    setTimeout(() => {
      if (gen !== ui.gen || !st) return;
      ui.replies = Math.max(0, ui.replies - 1);
      hideTyping();
      deliverBot(r, note ? { note } : null);
    }, replyDelay());
  }
  function aiReply(text, gen) {
    const note = 'Turbo-Hirn hat gerade Pause – die Antwort kommt vom eigenen Hirn.';
    let turns = null;
    try {
      turns = K.bot.buildAiTurns(chatCtx(), st.chat.log.slice(0, -1), text);
    } catch (e) {
      console.warn('[ui] buildAiTurns fehlgeschlagen', e);
    }
    if (!Array.isArray(turns) || !turns.length) {
      localReply(text, gen, note);
      return;
    }
    let live = null;
    let acc = '';
    const onText = (t) => {
      if (gen !== ui.gen || typeof t !== 'string' || !chatLogEl) return;
      acc = t.indexOf(acc) === 0 ? t : acc + t;
      if (!live) {
        live = document.createElement('div');
        live.className = 'msg bot live';
        live.innerHTML = '<div class="bubble smart ai"></div>';
        const typing = chatLogEl.querySelector('.msg.typing');
        if (typing && ui.replies <= 1) typing.remove();
        chatLogEl.appendChild(live);
      }
      live.firstChild.textContent = acc;
      scrollChat();
    };
    P.ai
      .chat(turns, { onText })
      .then((res) => {
        if (gen !== ui.gen || !st) return;
        ui.replies = Math.max(0, ui.replies - 1);
        if (live) live.remove();
        hideTyping();
        if (res && res.ok && res.text && res.text.trim()) deliverBot({ text: res.text.trim(), intent: 'ai', speak: has('stimme') }, { ai: true });
        else deliverBot(safeReply(text), { note });
      })
      .catch((e) => {
        console.warn('[ui] Turbo-Hirn', e);
        if (gen !== ui.gen || !st) return;
        ui.replies = Math.max(0, ui.replies - 1);
        if (live) live.remove();
        hideTyping();
        deliverBot(safeReply(text), { note });
      });
  }
  function deliverBot(r, extra) {
    const notes = [];
    if (Array.isArray(r.memory) && has('gedaechtnis')) {
      r.memory.forEach((m) => {
        if (m && m.key != null && m.value != null) E.act.remember(st, String(m.key), String(m.value));
      });
    }
    const ex = { mi: st.model.idx };
    if (r.intent) ex.intent = r.intent;
    ['feature', 'missing', 'art', 'code', 'lang', 'melody', 'frames', 'action'].forEach((k) => {
      if (r[k] != null && r[k] !== '') ex[k] = r[k];
    });
    if (extra) Object.assign(ex, extra);
    E.act.chatMessage(st, 'bot', String(r.text || '…'), ex);
    if (r.art || (Array.isArray(r.frames) && r.frames.length)) E.unlockAch(st, 'kuenstler', notes);
    if (r.speak && settings.speak && speakAvail()) speak(r.text, notes);
    sfx('msg');
    if (!(ui.tab === 'bot' && ui.sub.bot === 'chat')) ui.unread = true;
    syncChat();
    scrollChat();
    afterAction(notes);
  }
  /** Bot sagt von sich aus etwas (Begrüßung, neues Modell, neue Funktion). */
  function botSay(ctxExtra) {
    if (!st) return;
    const ctx = Object.assign(chatCtx(), ctxExtra || {});
    let r = safeBot('greeting', [ctx], null);
    if (!r || typeof r.text !== 'string' || !r.text.trim()) r = { text: 'Hallo! Ich bin ' + st.bot.name + '.', intent: 'greet' };
    deliverBot(r);
  }
  function speak(text, notes) {
    let clean = String(text || '');
    try {
      clean = clean.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '');
    } catch (e) {
      /* alte Engine */
    }
    clean = clean.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const pitch = { frech: 1.15, nerd: 0.95, poet: 1.0, freundlich: 1.08 }[st.bot.personality] || 1;
    P.speech.speak(clean, { voice: Math.abs(st.bot.hue | 0) % 4, pitch });
    if (st.achievements.stimme === undefined) E.unlockAch(st, 'stimme', notes);
  }
  SUBMIT.chat = (f) => {
    const inp = f.querySelector('#chat-text');
    sendChat(inp ? inp.value : '');
  };
  ACT.quick = (b) => {
    const t = b.dataset.q || '';
    if (b.dataset.fill) {
      const inp = $('#chat-text');
      if (inp) {
        inp.value = t;
        ui.chatDraft = t;
        inp.focus();
      }
      return;
    }
    sendChat(t);
  };
  ACT.rate = (b) => {
    const w = b.closest('.msg');
    const m = w && w._msg;
    const i = m ? st.chat.log.indexOf(m) : -1;
    if (i < 0) return;
    const good = b.dataset.v === 'up';
    const r = E.act.feedback(st, i, good);
    if (r.ok) {
      sfx(good ? 'coin' : 'tap');
      buzz(10);
      toast({ title: (good ? '👍 ' : '👎 ') + (r.msg || 'Danke!'), kind: 'good' });
    } else if (r.msg) toast({ title: r.msg, kind: 'info' });
    const rate = w.querySelector('.rate');
    if (rate) rate.innerHTML = rateBtns(m);
    afterAction();
  };
  ACT.goFeat = (b) => {
    const id = b.dataset.id;
    if (!tabsOpen().funktionen) {
      lockedTabToast('funktionen');
      return;
    }
    ui.featFilter = 'alle';
    ui.highlightFeat = id;
    if (TABS.funktionen) TABS.funktionen.built = false;
    switchTab('funktionen', { top: true });
    highlightFeature();
  };
  function highlightFeature() {
    const id = ui.highlightFeat;
    if (!id) return;
    ui.highlightFeat = null;
    const el = $('#feat-' + id);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: P.reducedMotion() ? 'auto' : 'smooth' });
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1800);
  }
  function runBotAction(a) {
    switch (a.type) {
      case 'buyServer':
        return act('buyServer', a.server || a.id);
      case 'campaign':
        return act('campaign', a.campaign || a.id);
      case 'research':
        return act('research', a.feature || a.id);
      case 'setPrice':
        return act('setPrice', a.tier || a.tierId || 'plus', +a.price);
      case 'hire':
        return act('hire', a.role || 'support');
      case 'startTraining':
        return act('startTraining', a.idx != null ? +a.idx : st.model.idx + 1, a.share || 0.5);
      default:
        toast({ title: 'Das kann ich (noch) nicht.', kind: 'info' });
        return { ok: false };
    }
  }
  ACT.botAction = (b) => {
    const w = b.closest('.msg');
    const m = w && w._msg;
    if (!m || !m.action || m.actionDone) return;
    const r = runBotAction(m.action);
    if (r && r.ok) {
      m.actionDone = true; // nur Anzeige: Knopf verschwindet
      okFx(r.msg || 'Erledigt!');
      const box = w.querySelector('.actionbox');
      if (box) box.outerHTML = '<div class="actionbox done">' + ICON.check + ' Erledigt</div>';
    }
  };
  ACT.melody = (b) => {
    const m = b.closest('.msg') && b.closest('.msg')._msg;
    if (!m || !Array.isArray(m.melody)) return;
    P.sfx.unlock();
    P.sfx.melody(m.melody);
    buzz(10);
  };
  ACT.copyCode = (b) => {
    const m = b.closest('.msg') && b.closest('.msg')._msg;
    if (!m || !m.code) return;
    P.copy(String(m.code)).then((ok) => toast({ title: ok ? 'Code kopiert!' : 'Kopieren ging leider nicht.', kind: ok ? 'good' : 'bad' }));
  };
  ACT.mic = () => {
    if (P.dictation.state() === 'listening') {
      P.dictation.stop();
      return;
    }
    const inp = $('#chat-text');
    const mic = $('#chat-mic');
    if (mic) mic.classList.add('on');
    // Muss synchron im Klick passieren (Mikrofon-Erlaubnis)
    P.dictation.start({
      onPartial: (t) => {
        if (inp && t) inp.value = t;
      },
      onFinal: (t) => {
        if (mic) mic.classList.remove('on');
        if (inp) inp.value = '';
        if (t && t.trim()) sendChat(t);
      },
      onError: () => {
        if (mic) mic.classList.remove('on');
        toast({ title: 'Das Mikrofon geht gerade nicht.', kind: 'bad' });
      },
    });
  };
  ACT.speakToggle = (b) => {
    settings.speak = !settings.speak;
    saveSettings();
    if (!settings.speak) P.speech.stop();
    b.setAttribute('aria-checked', String(settings.speak));
    b.innerHTML = (settings.speak ? ICON.speaker : ICON.mute) + '<span>Vorlesen</span>';
    toast({ title: settings.speak ? st.bot.name + ' liest jetzt vor.' : 'Vorlesen aus.', kind: 'info' });
  };
  ACT.turboToggle = (b) => {
    st.chat.realAi = !st.chat.realAi; // reine Anzeige-Einstellung im Spielstand
    b.setAttribute('aria-checked', String(st.chat.realAi));
    toast({ title: st.chat.realAi ? '⚡ Turbo-Hirn an' : 'Turbo-Hirn aus', text: st.chat.realAi ? 'Antworten kommen jetzt von Claude.' : 'Dein Bot denkt wieder selbst.', kind: 'info' });
    if (host && host.markDirty) host.markDirty();
  };

  // ------------------------------------------------------------------ Swipe-Training
  function buildTraining(box) {
    box.innerHTML =
      '<div class="card train-intro"><p><b>Du bist das Feedback deiner KI.</b> Stimmt die Antwort deines Bots, wisch nach rechts. Ist sie Quatsch, nach links. Richtig einschätzen = Trainingsdaten.</p>' +
      '<div class="train-stats"><span>Karten <b class="num" data-t="cards"></b>/' + C.cardsMax + '</span><span>Serie <b class="num" data-t="streak"></b></span><span>Daten <b class="num" data-t="dataStock"></b></span></div></div>' +
      '<div class="swipe" id="swipe"><div class="stack" id="stack"></div>' +
      '<div class="swipe-res" id="swipe-res" aria-live="polite" hidden></div>' +
      '<div class="swipe-btns"><button class="btn btn-bad" type="button" data-act="judge" data-v="0" id="judge-no">' + ICON.x + ' Quatsch</button>' +
      '<button class="btn btn-good" type="button" data-act="judge" data-v="1" id="judge-yes">' + ICON.check + ' Passt</button></div>' +
      '<p class="small muted center">Jeden Spieltag kommt eine Karte dazu (max. ' + C.cardsMax + '). Ab 5 richtigen in Folge gibt es doppelt Daten.</p></div>';
    renderCard();
    renderResult();
  }
  function makeCard() {
    const c = safeBot('makeCard', [chatCtx()], null);
    if (c && typeof c.q === 'string' && typeof c.a === 'string' && typeof c.correct === 'boolean') return c;
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 2 + Math.floor(Math.random() * 8);
    const wrong = Math.random() < Math.max(0.1, 0.6 - st.model.idx * 0.1);
    const ans = wrong ? a * b + (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 5)) : a * b;
    return { q: 'Was ist ' + a + ' × ' + b + '?', a: ans + (wrong ? '. Ganz sicher!' : '.'), correct: !wrong, explain: 'Richtig wäre: ' + a * b };
  }
  function setJudgeBtns(on) {
    ['#judge-no', '#judge-yes'].forEach((s) => {
      const b = $(s);
      if (b) b.disabled = !on;
    });
  }
  function renderCard() {
    const stack = $('#stack');
    if (!stack) return;
    if ((st.cards || 0) < 1) {
      ui.card = null;
      stack.innerHTML = '<div class="scard empty"><span class="empty-ico" aria-hidden="true">🃏</span><b>Keine Karten mehr</b><p class="small muted">Morgen gibt es neue. Bis dahin kannst du im Chat Antworten mit 👍 oder 👎 bewerten.</p></div>';
      stack.dataset.empty = '1';
      setJudgeBtns(false);
      return;
    }
    stack.dataset.empty = '';
    if (!ui.card) ui.card = makeCard();
    const c = ui.card;
    stack.innerHTML =
      '<div class="scard ghost g2" aria-hidden="true"></div><div class="scard ghost g1" aria-hidden="true"></div>' +
      '<div class="scard top" id="scard" tabindex="0" role="group" aria-label="Trainingskarte: Pfeil rechts = passt, Pfeil links = Quatsch">' +
      '<span class="stamp stamp-yes" aria-hidden="true">PASST</span><span class="stamp stamp-no" aria-hidden="true">QUATSCH</span>' +
      '<span class="scard-tag">Frage</span><p class="scard-q">' + esc(c.q) + '</p>' +
      '<span class="scard-tag">Antwort von ' + esc(st.bot.name) + '</span><div class="bubble scard-a ' + bubbleStyle(st.model.idx) + '">' + esc(c.a) + '</div>' +
      '<span class="scard-hint" aria-hidden="true">← Quatsch · Passt →</span></div>';
    setJudgeBtns(true);
    wireSwipe($('#scard'));
  }
  function wireSwipe(card) {
    if (!card) return;
    let x0 = null;
    let dx = 0;
    let pid = null;
    const yes = card.querySelector('.stamp-yes');
    const no = card.querySelector('.stamp-no');
    const set = (x) => {
      card.style.transform = x ? 'translateX(' + x + 'px) rotate(' + (x / 18).toFixed(2) + 'deg)' : '';
      const k = U.clamp(Math.abs(x) / 90, 0, 1);
      yes.style.opacity = x > 0 ? k : 0;
      no.style.opacity = x < 0 ? k : 0;
    };
    card.addEventListener('pointerdown', (e) => {
      if (ui.cardBusy) return;
      x0 = e.clientX;
      dx = 0;
      pid = e.pointerId;
      try {
        card.setPointerCapture(pid);
      } catch (er) {
        /* egal */
      }
      card.style.transition = 'none';
      ui.dragging = card;
    });
    card.addEventListener('pointermove', (e) => {
      if (x0 == null || e.pointerId !== pid) return;
      dx = e.clientX - x0;
      set(dx);
    });
    card.addEventListener('pointerup', () => {
      if (x0 == null) return;
      x0 = null;
      ui.dragging = null;
      card.style.transition = '';
      if (Math.abs(dx) > 90) judge(dx > 0);
      else set(0);
    });
    card.addEventListener('pointercancel', () => {
      x0 = null;
      ui.dragging = null;
      card.style.transition = '';
      set(0);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') judge(true);
      else if (e.key === 'ArrowLeft') judge(false);
    });
  }
  ACT.judge = (b) => judge(b.dataset.v === '1');
  function judge(swipeRight) {
    if (ui.cardBusy || !ui.card) return;
    if ((st.cards || 0) < 1) {
      renderCard();
      return;
    }
    const c = ui.card;
    const right = (swipeRight && c.correct) || (!swipeRight && !c.correct);
    const r = E.act.judgeCard(st, right);
    ui.cardBusy = true;
    ui.lastResult = { right, msg: r.msg || '', explain: c.explain || '', correct: c.correct };
    sfx(right ? 'coin' : 'error');
    buzz(right ? 12 : [30, 40, 30]);
    const card = $('#scard');
    if (card) {
      card.style.transition = P.reducedMotion() ? 'none' : 'transform .28s ease-in, opacity .28s';
      card.style.transform = 'translateX(' + (swipeRight ? 420 : -420) + 'px) rotate(' + (swipeRight ? 24 : -24) + 'deg)';
      card.style.opacity = '0';
    }
    renderResult();
    ui.card = null;
    setTimeout(
      () => {
        ui.cardBusy = false;
        if (ui.tab === 'bot' && ui.sub.bot === 'training') renderCard();
      },
      P.reducedMotion() ? 40 : 300
    );
    afterAction();
  }
  function renderResult() {
    const box = $('#swipe-res');
    if (!box) return;
    const r = ui.lastResult;
    if (!r) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.className = 'swipe-res ' + (r.right ? 'good' : 'bad');
    box.innerHTML =
      '<b>' + (r.right ? '✓ Richtig eingeschätzt!' : '✗ Daneben!') + '</b> <span>' + esc(r.msg) + '</span>' +
      '<small>' + esc((r.correct ? 'Die Antwort stimmte. ' : 'Die Antwort war falsch. ') + (r.explain || '')) + '</small>';
  }
  function updateTraining() {
    const stack = $('#stack');
    if (stack && stack.dataset.empty === '1' && (st.cards || 0) > 0 && !ui.cardBusy) renderCard();
  }

  // ------------------------------------------------------------------ Modell, Daten, Persönlichkeit
  function buildModel(box) {
    const m = D.MODELS[st.model.idx];
    const next = nextModel();
    const tr = st.training;
    let html =
      '<div class="card"><div class="card-h"><h3 class="card-t">Modell „' + esc(m.name) + '"</h3><span class="chip chip-ai">v' + st.model.gen + '.0</span></div>' +
      '<div class="kv-list">' +
      kv('Größe', esc(m.params) + ' Parameter') +
      kv('IQ', '<span data-t="mIq"></span>') +
      kv('Feinschliff (👍/👎, Swipes)', '<span data-t="tune"></span>') +
      kv('Rechenaufwand', '×' + U.fmtDec(m.msgCost, 1) + ' pro Nachricht') +
      '</div>';
    if (tr) {
      const tm = D.MODELS[tr.idx];
      html +=
        '<div class="train-box"><div class="row-sb"><b>Training: „' + esc(tm.name) + '"</b><span class="small" data-t="trainEta"></span></div>' +
        '<div class="bar bar-ai"><span data-w="trainFrac"></span></div>' +
        '<p class="small">So viel Serverleistung geht ins Training:</p>' +
        '<div class="chips">' +
        C.trainShares.map((s) => '<button class="chip" type="button" data-act="trainShare" data-v="' + s + '" aria-pressed="' + (Math.abs(tr.share - s) < 0.001) + '">' + pct(s) + '</button>').join('') +
        '</div><p class="small muted">Mehr Anteil = schneller fertig, aber weniger Leistung für deine Nutzer.</p>' +
        '<div class="btn-row"><button class="btn btn-money" type="button" data-act="trainBuy" data-s="trainBuyS"><span data-t="trainBuyLbl"></span></button>' +
        '<button class="btn btn-ghost" type="button" data-act="trainCancel" data-confirm="Wirklich abbrechen?">Abbrechen</button></div></div>';
    } else if (next) {
      html +=
        '<button class="btn btn-primary btn-block" type="button" data-act="openTrain" id="open-train" data-s="trainS">' + ICON.spark + ' Neues Modell trainieren: „' + esc(next.name) + '"</button>';
    } else html += '<p class="muted">Größer geht es nicht. Du hast das Titan-Modell!</p>';
    html += '</div>';

    html +=
      '<div class="card"><div class="card-h"><h3 class="card-t">Trainingsdaten</h3><b class="big num" data-t="dataStock"></b></div>' +
      '<p class="small muted" data-t="dataDay"></p>' +
      '<div class="bar" data-s="dataNeedS"><span data-w="dataNeedW"></span></div><p class="small num" data-t="dataNeedT"></p>' +
      '<button class="switch-row" type="button" role="switch" id="data-sharing" data-act="dataSharing" aria-checked="' + !!st.dataSharing + '">' +
      '<span class="sw" aria-hidden="true"></span><span class="sw-txt"><b>Nutzer-Chats zum Training nutzen</b>' +
      '<small><span data-t="shareGain"></span>. Aber: Firmen und Alltags-Leute vertrauen dir dann weniger, und die Datenschutzbehörde schaut vielleicht mal vorbei.</small></span></button>' +
      '<h4 class="h-sm">Daten kaufen</h4><div class="rows">' +
      D.DATASETS.map((ds) => {
        const bought = ds.once && st.dataBought[ds.id];
        return (
          '<div class="row-item"><span class="ri-ico" aria-hidden="true">' + ds.icon + '</span>' +
          '<div class="ri-body"><b>' + esc(ds.name) + '</b><small>' + esc(ds.desc) + '</small>' +
          (ds.risk ? '<small class="warn-ink">⚠️ Rechtlich heikel: Das kann eine Klage geben.</small>' : '') + '</div>' +
          (bought
            ? '<span class="chip chip-good">' + ICON.check + ' gekauft</span>'
            : '<button class="btn btn-sm" type="button" data-act="buyData" data-id="' + ds.id + '" data-s="ds-' + ds.id + '"><span class="btn-2l"><b>+' + num(ds.data) + '</b><small>' + money(ds.price) + '</small></span></button>') +
          '</div>'
        );
      }).join('') +
      '</div></div>';

    html +=
      '<div class="card"><div class="card-h"><h3 class="card-t">Persönlichkeit</h3></div><div class="pers-grid">' +
      D.PERSONALITIES.map((p) => {
        const cur = st.bot.personality === p.id;
        const likes = Object.keys(p.appeal || {})
          .filter((k) => p.appeal[k] > 0 && SEG[k])
          .map((k) => SEG[k].icon)
          .join(' ');
        return (
          '<button class="pers' + (cur ? ' on' : '') + '" type="button" data-act="pers" data-id="' + p.id + '" aria-pressed="' + cur + '"' +
          (cur ? '' : ' data-confirm="Umerziehen für ' + esc(money(E.personalityCost(st))) + '?"') + '>' +
          '<span class="pers-ico" aria-hidden="true">' + p.icon + '</span><b>' + esc(p.name) + '</b><small>' + esc(p.desc) + '</small>' +
          (likes ? '<small class="pers-likes">Mögen das: ' + likes + '</small>' : '') + '</button>'
        );
      }).join('') +
      '</div><p class="small muted">Umerziehen kostet <b data-t="persCost"></b>. Jede Persönlichkeit kommt bei anderen Leuten gut an.</p></div>';

    html +=
      '<div class="card"><div class="card-h"><h3 class="card-t">Name</h3></div>' +
      '<form class="inline-form" data-submit="rename" autocomplete="off"><label class="sr" for="bot-rename">Neuer Name</label>' +
      '<input class="field" id="bot-rename" maxlength="20" value="' + esc(st.bot.name) + '">' +
      '<button class="btn" type="submit">Umbenennen</button></form></div>';
    box.innerHTML = html;
  }
  ACT.trainShare = (b) => {
    const r = act('setTrainShare', +b.dataset.v);
    if (r.ok) {
      sfx('tap');
      rebuild('bot');
    }
  };
  ACT.trainBuy = () => {
    const r = act('buyTrainCompute', 1);
    if (r.ok) okFx(r.msg, 'buy');
  };
  ACT.trainCancel = () => {
    const r = act('cancelTraining');
    if (r.ok) toast({ title: r.msg || 'Training abgebrochen.', kind: 'info' });
  };
  ACT.buyData = (b) => {
    const r = act('buyDataset', b.dataset.id);
    if (r.ok) okFx(r.msg, 'buy');
  };
  ACT.dataSharing = () => {
    const r = act('setDataSharing', !st.dataSharing);
    if (r.ok) okFx(r.msg, 'tap');
  };
  ACT.pers = (b) => {
    if (b.dataset.id === st.bot.personality) return;
    const r = act('setPersonality', b.dataset.id);
    if (r.ok) okFx(r.msg, 'buy');
  };
  SUBMIT.rename = (f) => {
    const inp = f.querySelector('#bot-rename');
    const r = act('renameBot', inp ? inp.value : '');
    if (r.ok) {
      okFx('Dein Bot heißt jetzt ' + st.bot.name + '.', 'tap');
      if (inp) inp.blur();
      UI.refresh();
    }
  };

  // ------------------------------------------------------------------ Trainings-Sheet
  function mtile(label, value, sub, state) {
    return '<div class="mtile"' + (state ? ' data-state="' + state + '"' : '') + '><small>' + label + '</small><b class="num">' + value + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  function trainSheetKey() {
    const n = nextModel();
    return [st.model.idx, st.model.quality, ui.trainShare, Math.floor(st.data), n ? st.cash >= n.fee : 0, !!st.training, Math.round(d ? d.capacityRaw : 0)].join('|');
  }
  function nextModelHTML(p) {
    const m = p.model;
    const qNow = st.model.quality + st.model.tune;
    const dataPct = Math.min(1, p.dataHave / Math.max(1, p.dataNeed));
    return (
      '<div class="lad next card soft">' +
      '<div class="row-sb"><h3>„' + esc(m.name) + '"</h3><span class="chip chip-ai">' + esc(m.params) + ' Parameter</span></div>' +
      '<div class="mini-tiles">' +
      mtile('IQ danach', U.fmtDec(qNow, 0) + ' → ' + U.fmtDec(p.quality, 0), (p.gain >= 0 ? '+' : '') + U.fmtDec(p.gain, 0), p.gain > 0 ? 'good' : 'bad') +
      mtile('Dauer', days(p.days), pct(p.share) + ' der Server') +
      mtile('Kosten', money(p.fee), 'Strom & Werkzeuge') +
      mtile('Last pro Nachricht', '×' + U.fmtDec(p.loadFactor, 1), 'danach', p.loadFactor > 1.05 ? 'warn' : '') +
      '</div>' +
      '<div class="tm-data"><div class="row-sb small"><span>Trainingsdaten</span><span class="num">' + num(p.dataHave) + ' / ' + num(p.dataNeed) + '</span></div>' +
      '<div class="bar ' + (dataPct >= 1 ? 'bar-good' : dataPct >= 0.5 ? 'bar-warn' : 'bar-bad') + '"><span style="width:' + (dataPct * 100).toFixed(0) + '%"></span></div>' +
      '<small class="muted">Datenqualität ' + pct(p.dataF) + '. ' + (dataPct < 1 ? 'Mehr Daten = klügeres Modell. Kauf Daten oder sammle welche im Swipe-Training.' : 'Genug Daten!') + '</small></div>' +
      (p.loadFactor > 1.05 ? '<p class="warn-box">⚠️ Danach kostet jede Nachricht ×' + U.fmtDec(p.loadFactor, 1) + ' Rechenleistung. Plane mehr Server ein!</p>' : '') +
      '<p class="small"><b>So viel Serverleistung geht ins Training:</b></p>' +
      '<div class="chips">' +
      C.trainShares.map((s) => '<button class="chip" type="button" data-act="trainPick" data-v="' + s + '" aria-pressed="' + (Math.abs(s - ui.trainShare) < 0.001) + '">' + pct(s) + '</button>').join('') +
      '</div><p class="small muted">Was ins Training geht, fehlt deinen Nutzern. Ist der Server voll, wird dein Bot langsam.</p>' +
      (p.reason ? '<p class="bad-ink small"><b>' + esc(p.reason) + '</b></p>' : '') +
      '<button class="btn btn-primary btn-block" type="button" data-act="trainStart" data-idx="' + p.idx + '"' + (p.canStart ? '' : ' aria-disabled="true"') + '>Training starten · ' + money(p.fee) + '</button>' +
      '</div>'
    );
  }
  function trainSheetHTML() {
    const cur = st.model.idx;
    let html = '<p class="lead">Größere Modelle sind klüger. Aber sie brauchen Trainingsdaten, Rechenzeit und danach mehr Serverleistung pro Nachricht.</p>';
    if (st.training) html += '<p class="note">Es läuft schon ein Training. Schau im Modell-Bereich nach dem Fortschritt.</p>';
    html += '<div class="ladder">';
    D.MODELS.forEach((m, i) => {
      if (i < cur) html += '<div class="lad done"><span class="lad-dot">' + ICON.check + '</span><b>' + esc(m.name) + '</b><small>' + esc(m.params) + '</small></div>';
      else if (i === cur) {
        html += '<div class="lad cur"><span class="lad-dot">●</span><b>' + esc(m.name) + '</b><small>jetzt · IQ ' + U.fmtDec(st.model.quality, 0) + '</small></div>';
        if (cur > 0 && !st.training) {
          const pr = E.trainingPreview(st, cur, ui.trainShare);
          if (pr && pr.gain > 0.5)
            html +=
              '<div class="lad retrain"><p class="small">Mit mehr Daten neu trainieren: IQ ' + U.fmtDec(st.model.quality, 0) + ' → ' + U.fmtDec(pr.quality, 0) + ' · ' + days(pr.days) + ' · ' + money(pr.fee) + '</p>' +
              '<button class="btn btn-sm" type="button" data-act="trainStart" data-idx="' + cur + '">Neu trainieren</button></div>';
        }
      } else if (i === cur + 1 && !st.training) html += nextModelHTML(E.trainingPreview(st, i, ui.trainShare));
      else html += '<div class="lad lock"><span class="lad-dot">' + ICON.lock + '</span><b>' + esc(m.name) + '</b><small>' + esc(m.params) + ' · IQ bis ' + m.q + '</small></div>';
    });
    return html + '</div>';
  }
  function openTrainSheet() {
    const box = document.createElement('div');
    let key = '';
    const render = () => {
      key = trainSheetKey();
      box.innerHTML = trainSheetHTML();
    };
    render();
    openSheet({
      key: 'train',
      title: 'Modell trainieren',
      icon: '🧠',
      body: box,
      update: () => {
        if (trainSheetKey() !== key) render();
      },
    });
  }
  ACT.openTrain = () => openTrainSheet();
  ACT.trainPick = (b) => {
    ui.trainShare = +b.dataset.v;
    sfx('tap');
    if (sheetCur && sheetCur.o.key === 'train') sheetCur.body.firstChild.innerHTML = trainSheetHTML();
  };
  ACT.trainStart = (b) => {
    const r = act('startTraining', +b.dataset.idx, ui.trainShare);
    if (r.ok) {
      okFx(r.msg, 'level');
      if (sheetCur && sheetCur.o.key === 'train') closeSheet();
      rebuild('bot');
    }
  };

  // ================================================================== Tab: Funktionen
  function tierFeatSig() {
    return E.TIER_IDS.map((t) => Object.keys(st.tiers[t].feats).join(',') + (st.tiers[t].on ? '+' : '-')).join(';');
  }
  TABS.funktionen = {
    sig() {
      const s = D.FEATURES.map((f) => E.featureStatus(st, f.id).state.charAt(0)).join('');
      return [ui.featFilter, st.research ? st.research.id : '-', s, Math.floor(st.model.quality + st.model.tune), tierFeatSig()].join('|');
    },
    build(panel, b) {
      const cats = [['alle', 'Alle']].concat(D.FEATURE_CATS.map((c) => [c.id, c.name]));
      const rank = { available: 0, researching: 1, locked: 2, done: 3 };
      const items = D.FEATURES.filter((f) => ui.featFilter === 'alle' || f.cat === ui.featFilter).map((f) => ({ f, s: E.featureStatus(st, f.id) }));
      items.sort((a, z) => rank[a.s.state] - rank[z.s.state] || (a.s.state === 'locked' ? a.f.reqQ - z.f.reqQ : 0) || a.f.cost - z.f.cost);
      const groups = { available: [], researching: [], locked: [], done: [] };
      items.forEach((it) => groups[it.s.state] && groups[it.s.state].push(it));
      const sec = (title, arr) =>
        arr.length ? '<h3 class="sec-h">' + title + ' <span class="muted num">' + arr.length + '</span></h3><div class="feat-list">' + arr.map(featHTML).join('') + '</div>' : '';
      panel.innerHTML =
        researchCardHTML() +
        '<div class="chips scroll-x filter" aria-label="Kategorien">' +
        cats.map(([id, n]) => '<button class="chip" type="button" data-act="featFilter" data-v="' + id + '" aria-pressed="' + (ui.featFilter === id) + '">' + esc(n) + '</button>').join('') +
        '</div>' +
        sec('Bereit zum Erforschen', groups.available) +
        sec('Im Labor', groups.researching) +
        sec('Noch gesperrt', groups.locked) +
        sec('Kann dein Bot schon', groups.done) +
        (items.length ? '' : '<p class="muted">Hier gibt es nichts.</p>');
      b.scan(panel, featBinds());
      revealChip(panel.querySelector('.filter'));
    },
  };
  function researchCardHTML() {
    if (st.research) {
      const f = FEAT[st.research.id];
      return (
        '<div class="card res-card" data-state="on"><div class="res-ico" aria-hidden="true">' + f.icon + '</div>' +
        '<div class="res-body"><small class="kicker">Im Labor</small><b>' + esc(f.name) + '</b>' +
        '<div class="bar bar-brand"><span data-w="resFrac"></span></div><small class="num" data-t="resEta"></small></div>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-act="resCancel" data-confirm="Wirklich stoppen?">Stopp</button></div>'
      );
    }
    return (
      '<div class="card res-card" data-state="idle"><div class="res-ico" aria-hidden="true">🔬</div>' +
      '<div class="res-body"><small class="kicker">Labor frei</small><b>Such dir eine Funktion aus!</b>' +
      '<small class="muted">Jede Funktion macht deinen Bot besser und lockt neue Leute an. <span data-t="resSpeed"></span></small></div></div>'
    );
  }
  function effectChips(f) {
    const out = [];
    Object.keys(f.w || {})
      .filter((k) => f.w[k] > 0 && SEG[k])
      .sort((a, z) => f.w[z] - f.w[a])
      .slice(0, 2)
      .forEach((k) => {
        const w = f.w[k];
        out.push('<span class="fx fx-seg">' + SEG[k].icon + ' ' + esc(SEG[k].short) + ' <span class="fx-h" aria-label="mögen das">' + (w >= 2 ? '♥♥♥' : w >= 1 ? '♥♥' : '♥') + '</span></span>');
      });
    if (f.load) out.push('<span class="fx fx-load">Last +' + Math.round(f.load * 100) + ' %</span>');
    if (f.computeMult) out.push('<span class="fx fx-good">Last −' + Math.round((1 - f.computeMult) * 100) + ' %</span>');
    if (f.safety) out.push('<span class="fx fx-good">Sicherheit +' + f.safety + '</span>');
    if (f.trust) out.push('<span class="fx fx-good">Vertrauen ↑</span>');
    if (f.supportMult) out.push('<span class="fx fx-good">Support ×' + f.supportMult + '</span>');
    if (f.dataPerDay) out.push('<span class="fx fx-good">+' + f.dataPerDay + ' Daten/Tag</span>');
    if (f.dataSynth) out.push('<span class="fx fx-good">Daten aus Rechenleistung</span>');
    if (f.risk) out.push('<span class="fx fx-warn">⚠️ rechtlich heikel</span>');
    if (f.endgame) out.push('<span class="fx fx-ai">✨ Endspiel</span>');
    if (!f.global && f.tiers && f.tiers.length && f.id !== 'smalltalk') out.push('<span class="fx">kommt in: ' + f.tiers.map((t) => TIER[t].name).join(', ') + '</span>');
    else if (f.global && !f.endgame) out.push('<span class="fx">wirkt überall</span>');
    return out.join('');
  }
  function doneWhere(f) {
    if (f.global) return 'Erforscht · wirkt überall';
    const t = E.TIER_IDS.filter((x) => st.tiers[x].feats[f.id]).map((x) => TIER[x].name + (st.tiers[x].on ? '' : ' (aus)'));
    return 'Erforscht · ' + (t.length ? 'In: ' + t.join(', ') : 'in keinem Abo');
  }
  function featHTML(it) {
    const f = it.f;
    const s = it.s;
    let foot;
    if (s.state === 'available')
      foot = '<button class="btn btn-primary btn-sm" type="button" data-act="research" data-id="' + f.id + '" data-s="aff-' + f.id + '">' + ICON.funktionen + ' Erforschen · ' + (f.cost ? money(f.cost) : 'gratis') + '</button>';
    else if (s.state === 'researching') foot = '<div class="bar bar-brand"><span data-w="resFrac"></span></div><small class="num" data-t="resEta"></small>';
    else if (s.state === 'locked') foot = '<span class="lock-note">' + ICON.lock + ' ' + esc(s.reason || 'Gesperrt') + '</span>';
    else foot = '<span class="done-note">' + ICON.check + ' ' + esc(doneWhere(f)) + '</span>';
    const meta = s.state === 'done' ? '' : '<span class="feat-meta num">' + (f.cost ? money(f.cost) : 'gratis') + ' · ' + days(f.days / Math.max(0.1, d.researchSpeed)) + '</span>';
    const fx = s.state === 'done' ? '' : effectChips(f);
    return (
      '<article class="feat" id="feat-' + f.id + '" data-state="' + s.state + '">' +
      '<div class="feat-ico" aria-hidden="true">' + f.icon + '</div>' +
      '<div class="feat-body"><div class="feat-top"><h4>' + esc(f.name) + '</h4>' + meta + '</div>' +
      '<p class="feat-desc">' + esc(f.desc) + '</p>' + (fx ? '<div class="fx-row">' + fx + '</div>' : '') +
      '<div class="feat-foot">' + foot + '</div></div></article>'
    );
  }
  function featBinds() {
    const map = {
      resFrac: () => (d.research ? (100 * d.research.progress) / Math.max(1, d.research.total) : 0),
      resEta: () => (d.research ? 'noch ' + days(d.research.daysLeft) : ''),
      resSpeed: () => (d.researchSpeed > 1.001 ? 'Forschungstempo ×' + U.fmtDec(d.researchSpeed, 2) + '.' : 'Entwickler:innen im Team forschen schneller.'),
    };
    D.FEATURES.forEach((f) => (map['aff-' + f.id] = () => (st.research ? 'busy' : st.cash >= f.cost ? 'ok' : 'poor')));
    return map;
  }
  ACT.featFilter = (b) => {
    ui.featFilter = b.dataset.v;
    sfx('tap');
    rebuild('funktionen');
  };
  ACT.research = (b) => {
    const r = act('research', b.dataset.id);
    if (r.ok) {
      okFx(r.msg, 'buy');
      mainEl.scrollTop = 0;
    }
  };
  ACT.resCancel = () => {
    const r = act('cancelResearch');
    if (r.ok) toast({ title: r.msg || 'Gestoppt.', kind: 'info' });
  };

  // ================================================================== Tab: Server
  const GA = { cx: 100, cy: 100, r: 78 };
  function gPt(f, rr) {
    const a = Math.PI + U.clamp(f, 0, 1) * Math.PI;
    const r = rr || GA.r;
    return [GA.cx + r * Math.cos(a), GA.cy + r * Math.sin(a)];
  }
  function gArc(f0, f1) {
    const p0 = gPt(f0);
    const p1 = gPt(Math.max(f0 + 0.0001, f1));
    return 'M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' A ' + GA.r + ' ' + GA.r + ' 0 0 1 ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1);
  }
  function utilZone(u) {
    return u > 1 ? 'bad' : u > 0.9 ? 'warn' : 'good';
  }
  function avgMsgMult() {
    return d.msgsPerDay > 0 ? d.load / (d.msgsPerDay * d.msgCost) : 1 + (d.gLoad || 0);
  }
  function msgsFor(cap) {
    return cap / Math.max(0.001, d.msgCost * avgMsgMult());
  }
  TABS.server = {
    sig() {
      return [st.location, JSON.stringify(st.servers), has('autoscale'), st.autoscale, !!st.training].join('|');
    },
    build(panel, b) {
      const loc = LOC[st.location];
      const li = D.LOCATIONS.indexOf(loc);
      const next = D.LOCATIONS[li + 1];
      const tick = (f, label) => {
        if (f <= 0 || f >= 1) {
          const p = gPt(f);
          return '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 22).toFixed(1) + '" text-anchor="middle">' + label + '</text>';
        }
        const p = gPt(f, GA.r + 15);
        return '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 3).toFixed(1) + '" text-anchor="middle">' + label + '</text>';
      };
      let html =
        '<div class="card gauge-card"><div class="gauge-av" data-x="srvAv"></div>' +
        '<h3 class="card-t">Server-Auslastung</h3>' +
        '<div class="gauge-wrap"><svg class="gauge" viewBox="0 0 200 126" aria-hidden="true">' +
        '<path class="g-track g-ok" d="' + gArc(0, 0.6) + '"/><path class="g-track g-strain" d="' + gArc(0.6, 2 / 3) + '"/><path class="g-track g-over" d="' + gArc(2 / 3, 1) + '"/>' +
        '<path class="g-val" data-x="gVal"/><circle class="g-knob" r="7" data-x="gKnob"/>' +
        tick(0, '0 %') + tick(2 / 3, '100 %') + tick(1, '150 %') +
        '</svg><div class="gauge-mid" role="img" data-x="gAria"><b class="gauge-val" data-t="utilPct" data-s="utilS"></b><small data-t="utilWord"></small></div></div>' +
        '<p class="gauge-line small muted" data-t="loadLine"></p></div>';
      html +=
        '<div class="tiles">' +
        '<div class="tile"><small>Verfügbar</small><b data-t="sUp" data-s="sUpS"></b><small>der Anfragen klappen</small></div>' +
        '<div class="tile"><small>Antwortzeit</small><b data-t="sLat" data-s="sLatS"></b><small>pro Antwort</small></div>' +
        '<div class="tile"><small>Nachrichten</small><b data-t="sMsgs"></b><small>pro Tag</small></div>' +
        '<div class="tile"><small>Rechenaufwand</small><b data-t="sCost"></b><small>pro Nachricht</small></div>' +
        '</div>';
      if (st.training)
        html += '<p class="note">🧠 Das Training nutzt gerade <b>' + pct(st.training.share) + '</b> deiner Serverleistung. Das fehlt deinen Nutzern. <button class="link" type="button" data-act="goModel">Training ansehen</button></p>';
      html +=
        '<div class="card" id="loc-card"><div class="card-h"><h3 class="card-t">' + loc.icon + ' ' + esc(loc.name) + '</h3></div>' +
        '<p class="small muted">' + esc(loc.desc) + '</p>' +
        '<div class="row-sb"><span>Platz für Server</span><b class="num" data-t="slots"></b></div><div class="bar" data-s="slotsS"><span data-w="slotsW"></span></div>' +
        '<div class="row-sb"><span>Miete</span><b class="num">' + money(loc.rent) + '/Monat</b></div>' +
        (next
          ? '<div class="move-box"><div><b>Nächster Schritt: ' + next.icon + ' ' + esc(next.name) + '</b><small>' + next.slots + ' Plätze · ' + money(next.rent) + ' Miete/Monat' + (next.req ? ' · braucht einen Quanten-Kern' : '') + '</small></div>' +
            '<button class="btn btn-money" type="button" data-act="move" data-id="' + next.id + '" data-s="moveS" data-confirm="Umzug für ' + esc(money(next.price)) + '?">Umziehen · ' + money(next.price) + '</button></div>'
          : '<p class="small">Weiter nach oben geht es nicht. Du bist im Orbit! 🛰️</p>') +
        '</div>';
      html +=
        '<div class="card"><div class="card-h"><h3 class="card-t">Server kaufen</h3></div><p class="small muted">Mehr Server = mehr Nachrichten pro Tag. Jeder Server braucht Platz und kostet Strom &amp; Wartung.</p><div class="srv-list">' +
        D.SERVERS.map(
          (s) =>
            '<div class="srv" id="srv-' + s.id + '"><span class="srv-ico" aria-hidden="true">' + s.icon + '</span>' +
            '<div class="srv-body"><div class="srv-top"><b>' + esc(s.name) + '</b><span class="chip chip-good num" data-h="ownH-' + s.id + '">×<span data-t="own-' + s.id + '"></span></span></div>' +
            '<small>≈ <span class="num" data-t="cap-' + s.id + '"></span> Nachrichten/Tag · ' + money(s.upkeep) + '/Monat · ' + s.slots + ' ' + U.plural(s.slots, 'Platz', 'Plätze') + '</small>' +
            '<small class="muted">' + esc(s.desc) + '</small><small class="bad-ink" data-t="why-' + s.id + '" data-h="whyH-' + s.id + '"></small></div>' +
            '<div class="srv-btns">' +
            (s.price > 0 ? '<button class="btn btn-sm btn-primary" type="button" data-act="buyServer" data-id="' + s.id + '" data-s="buyS-' + s.id + '"><span data-t="price-' + s.id + '"></span></button>' : '') +
            '<button class="btn btn-sm btn-ghost" type="button" data-act="sellServer" data-id="' + s.id + '" data-h="sellH-' + s.id + '" data-confirm="Für ' + esc(money(Math.round(s.price * 0.4))) + ' verkaufen?">Verkaufen</button>' +
            '</div></div>'
        ).join('') +
        '</div></div>';
      html +=
        '<div class="card"><div class="card-h"><h3 class="card-t">' + ICON.cloud + ' Cloud-Miete</h3><span class="chip num" data-t="cloudCost"></span></div>' +
        '<p class="small muted">Sofort mehr Leistung, ohne Platz zu brauchen. Dafür teuer: ' + money(D.CLOUD.pricePerUnit) + ' pro Einheit und Monat (je ≈ <span data-t="cloudMsgs"></span> Nachrichten/Tag).</p>' +
        '<div class="stepper"><button class="btn btn-icon" type="button" data-act="cloud" data-v="-1" aria-label="Eine Einheit weniger">' + ICON.minus + '</button>' +
        '<b class="num" data-t="cloudUnits"></b><button class="btn btn-icon" type="button" data-act="cloud" data-v="1" aria-label="Eine Einheit mehr">' + ICON.plus + '</button></div>' +
        (has('autoscale')
          ? '<button class="switch-row" type="button" role="switch" id="autoscale" data-act="autoscale" aria-checked="' + (st.autoscale !== false) + '"><span class="sw" aria-hidden="true"></span><span class="sw-txt"><b>Auto-Skalierung</b><small>Mietet automatisch Cloud dazu, bevor es eng wird, und gibt sie wieder ab.</small></span></button>'
          : '<p class="small muted">Tipp: Mit der Funktion „Auto-Skalierung" passt sich die Cloud von selbst an.</p>') +
        '</div>';
      panel.innerHTML = html;
      b.scan(panel, serverBinds());
    },
  };
  function serverBinds() {
    const map = {
      srvAv: avatarBind('av-sm'),
      gVal: (el) => {
        const f = U.clamp(d.util / 1.5, 0, 1);
        const v = gArc(0, f);
        if (el._v !== v) {
          el._v = v;
          el.setAttribute('d', v);
          el.setAttribute('data-state', utilZone(d.util));
        }
      },
      gKnob: (el) => {
        const p = gPt(U.clamp(d.util / 1.5, 0, 1));
        const v = p[0].toFixed(1) + ',' + p[1].toFixed(1) + utilZone(d.util);
        if (el._v !== v) {
          el._v = v;
          el.setAttribute('cx', p[0].toFixed(1));
          el.setAttribute('cy', p[1].toFixed(1));
          el.setAttribute('data-state', utilZone(d.util));
        }
      },
      gAria: (el) => setAttr(el, 'aria-label', 'Auslastung ' + pct(d.util)),
      utilPct: () => pct(Math.min(d.util, 9.99)),
      utilS: () => utilZone(d.util),
      utilWord: () => (d.util > 1 ? 'Überlastet!' : d.util > 0.9 ? 'Wird eng' : d.util > 0.6 ? 'Gut zu tun' : 'Alles locker'),
      loadLine: () => num(d.load) + ' von ' + num(d.capacityServe) + ' Recheneinheiten pro Tag belegt' + (d.capacityTrain > 0 ? ' (' + num(d.capacityTrain) + ' fürs Training)' : ''),
      sUp: () => pct(d.uptimeAll, d.uptimeAll < 0.995 && d.uptimeAll > 0.9 ? 1 : 0),
      sUpS: () => (d.uptimeAll >= 0.98 ? 'good' : d.uptimeAll >= 0.9 ? 'warn' : 'bad'),
      sLat: () => U.fmtDec(d.latency, 1) + ' s',
      sLatS: () => (d.latency <= 1 ? 'good' : d.latency <= 2 ? 'warn' : 'bad'),
      sMsgs: () => num(d.msgsPerDay),
      sCost: () => '×' + U.fmtDec(d.msgCost * avgMsgMult(), 1),
      slots: () => d.slotsUsed + ' / ' + d.slots,
      slotsW: () => (100 * d.slotsUsed) / Math.max(1, d.slots),
      slotsS: () => (d.slotsUsed >= d.slots ? 'bad' : d.slotsUsed >= d.slots - 1 ? 'warn' : 'good'),
      moveS: () => {
        const nx = D.LOCATIONS[D.LOCATIONS.indexOf(LOC[st.location]) + 1];
        return nx && st.cash >= nx.price ? 'ok' : 'poor';
      },
      cloudUnits: () => st.cloud + ' ' + U.plural(st.cloud, 'Einheit', 'Einheiten'),
      cloudCost: () => money(d.costCloud) + '/Monat',
      cloudMsgs: () => num(msgsFor(D.CLOUD.capPerUnit)),
    };
    D.SERVERS.forEach((s) => {
      map['own-' + s.id] = () => String(st.servers[s.id] || 0);
      map['ownH-' + s.id] = () => !(st.servers[s.id] > 0);
      map['cap-' + s.id] = () => num(msgsFor(s.cap));
      map['price-' + s.id] = () => 'Kaufen · ' + money(E.serverPrice(st, s.id));
      map['buyS-' + s.id] = () => {
        const a = E.serverAvailable(st, s.id);
        return a.ok ? 'ok' : a.price != null ? 'poor' : 'no';
      };
      map['why-' + s.id] = () => {
        const a = E.serverAvailable(st, s.id);
        return a.ok || a.price != null ? '' : a.reason || '';
      };
      map['whyH-' + s.id] = () => {
        const a = E.serverAvailable(st, s.id);
        return a.ok || a.price != null || (s.max && st.servers[s.id] >= s.max);
      };
      map['sellH-' + s.id] = () => !(st.servers[s.id] > 0) || s.id === 'laptop';
    });
    return map;
  }
  ACT.buyServer = (b) => {
    const r = act('buyServer', b.dataset.id);
    if (r.ok) {
      okFx(r.msg, 'buy');
      const row = $('#srv-' + b.dataset.id);
      if (row) {
        row.classList.add('flash');
        setTimeout(() => row.classList.remove('flash'), 900);
      }
    }
  };
  ACT.sellServer = (b) => {
    const r = act('sellServer', b.dataset.id);
    if (r.ok) okFx(r.msg, 'coin');
  };
  ACT.move = (b) => {
    const r = act('moveTo', b.dataset.id);
    if (r.ok) {
      celebrate('medium');
      toast({ icon: '📦', title: r.msg, kind: 'good' });
    }
  };
  ACT.cloud = (b) => {
    const v = Math.max(0, st.cloud + +b.dataset.v);
    if (has('autoscale') && st.autoscale !== false) toast({ title: 'Auto-Skalierung ist an und passt die Cloud selbst an.', kind: 'info' });
    act('setCloud', v);
    sfx('tap');
  };
  ACT.autoscale = () => {
    const r = act('setAutoscale', st.autoscale === false);
    if (r.ok) okFx(r.msg, 'tap');
  };
  ACT.goModel = () => {
    ui.sub.bot = 'modell';
    if (TABS.bot) TABS.bot.built = false;
    switchTab('bot', { top: true });
  };

  // ================================================================== Tab: Abos
  function paidSat() {
    let n = 0;
    let s = 0;
    SEGS.forEach((sg) =>
      PAID.forEach((t) => {
        const u = st.seg[sg.id].users[t];
        if (u > 0) {
          n += u;
          s += u * st.seg[sg.id].sat[t];
        }
      })
    );
    return n >= 0.5 ? s / n : null;
  }
  function tierSat(t) {
    let n = 0;
    let s = 0;
    SEGS.forEach((sg) => {
      const u = st.seg[sg.id].users[t];
      if (u > 0) {
        n += u;
        s += u * st.seg[sg.id].sat[t];
      }
    });
    return n >= 0.5 ? s / n : null;
  }
  function reasonSentence() {
    const ch = st.month.churned || 0;
    if (ch < 0.5) return d.subs >= 1 ? 'Diesen Monat hat noch niemand gekündigt. 🎉' : 'Noch keine Abonnenten.';
    const rs = st.month.churnReasons || {};
    const parts = Object.keys(rs)
      .filter((k) => rs[k] >= 0.5)
      .sort((a, z) => rs[z] - rs[a])
      .slice(0, 3)
      .map((k) => U.fmtInt(Math.round(rs[k])) + '× ' + (E.REASON_LABEL[k] || k));
    const n = Math.round(ch);
    return 'Diesen Monat: ' + U.fmtInt(n) + ' ' + U.plural(n, 'Kündigung', 'Kündigungen') + (parts.length ? ' – ' + parts.join(', ') : '') + '.';
  }
  function tierIssue(t) {
    if (!st.tiers[t].on) return 'Dieses Abo ist gerade aus.';
    let best = null;
    let bu = 0;
    SEGS.forEach((sg) => {
      const u = st.seg[sg.id].users[t];
      if (u > bu && d.seg[sg.id].tiers[t]) {
        bu = u;
        best = sg;
      }
    });
    if (!best) return 'Noch niemand in diesem Abo.';
    const o = d.seg[best.id].tiers[t];
    const cp = o.comps;
    const k = Object.keys(cp).reduce((a, z) => (cp[a] < cp[z] ? a : z));
    if (cp[k] > -2) return '👍 ' + best.icon + ' ' + best.short + ': keine größeren Beschwerden.';
    let label = E.REASON_LABEL[k] || COMP_LABEL[k] || k;
    if (k === 'features' && o.missingTop && FEAT[o.missingTop]) label += ' (z. B. ' + FEAT[o.missingTop].name + ')';
    return '⚠️ Größtes Problem bei ' + best.icon + ' ' + best.short + ': ' + label;
  }
  const STEP_DEFAULT = { plus: 0, pro: 1, business: 2 }; // Index in D.PRICE_STEPS
  function stepIdx(t) {
    const i = ui.step[t];
    return typeof i === 'number' ? i : Math.min(D.PRICE_STEPS.length - 1, STEP_DEFAULT[t] || 0);
  }
  function draftOf(t) {
    const v = ui.draft[t];
    return typeof v === 'number' && isFinite(v) ? v : st.tiers[t].price;
  }
  function nicePrice(t, raw) {
    const T = TIER[t];
    let p;
    if (raw < 20) p = Math.round(raw * 2) / 2 - 0.01;
    else if (raw < 100) p = Math.round(raw) - 0.01;
    else p = Math.round(raw / 5) * 5 - 0.01;
    return U.clamp(U.round(p, 2), T.minPrice, T.maxPrice);
  }
  function sliderToPrice(t, v) {
    const T = TIER[t];
    return nicePrice(t, T.minPrice * Math.pow(T.maxPrice / T.minPrice, U.clamp(v, 0, 1000) / 1000));
  }
  function priceToSlider(t, p) {
    const T = TIER[t];
    return Math.round((1000 * Math.log(Math.max(T.minPrice, p) / T.minPrice)) / Math.log(T.maxPrice / T.minPrice));
  }
  function syncSlider(t) {
    const el = $('#price-' + t);
    if (el && ui.dragging !== el) el.value = String(priceToSlider(t, draftOf(t)));
  }
  function researchedTierFeats() {
    return D.FEATURES.filter((f) => !f.global && has(f.id))
      .map((f) => f.id)
      .join(',');
  }
  TABS.abos = {
    sig() {
      return [
        E.TIER_IDS.map((t) => (st.tiers[t].on ? 1 : 0) + '' + (E.tierUnlocked(st, t) ? 1 : 0) + (t !== 'free' && d.tierUsers[t] > 0 ? 1 : 0)).join(''),
        researchedTierFeats(),
        st.tiers.free.limit,
        st.tiers.free.ads,
        ui.wtpTier,
        tierFeatSig(),
      ].join('|');
    },
    build(panel, b) {
      if (!E.tierUnlocked(st, ui.wtpTier) || ui.wtpTier === 'free') ui.wtpTier = 'plus';
      panel.innerHTML =
        abosSummaryHTML() +
        heartsCardHTML() +
        E.TIER_IDS.map(tierCardHTML).join('') +
        wtpCardHTML() +
        '<div class="card"><div class="card-h"><h3 class="card-t">Bewertungen</h3><span class="chip num" data-t="revCount"></span></div><div class="reviews" id="reviews"></div></div>';
      b.scan(panel, abosBinds());
      PAID.forEach(syncSlider);
      updatePreviews(true);
      updateReviews(true);
    },
    update() {
      updatePreviews(false);
      updateReviews(false);
    },
  };
  function abosSummaryHTML() {
    return (
      '<div class="card"><div class="tiles tiles-4">' +
      '<div class="tile"><small>Abo-Umsatz</small><b data-t="aMrr"></b><small>pro Monat</small></div>' +
      '<div class="tile"><small>Abonnenten</small><b data-t="aSubs"></b><small data-t="aSubsSub"></small></div>' +
      '<div class="tile"><small>Laune (zahlend)</small><b data-t="aSat" data-s="aSatS"></b><small data-t="aSatW"></small></div>' +
      '<div class="tile"><small>Kündigungen</small><b data-t="aChurn"></b><small>diesen Monat</small></div>' +
      '</div><p class="small sum-line" data-t="aReasons"></p>' +
      '<p class="small muted">Das Abo läuft nur, wenn die Leute es gut finden: Unter 70 % Laune kündigen schnell mehr.</p></div>'
    );
  }
  function heartsCardHTML() {
    return (
      '<div class="card"><div class="card-h"><h3 class="card-t">Herz-Check</h3><span class="chip">1 Herz = 1 %</span></div>' +
      '<p class="small muted">Jedes Herz ist 1 % deiner zahlenden Kunden. Die Farbe zeigt ihre Laune, gebrochene Herzen haben diesen Monat gekündigt.</p>' +
      '<div class="hearts" data-x="hearts" role="img"></div>' +
      '<div class="legend">' +
      '<span><i class="lg h-good"></i>begeistert</span><span><i class="lg h-ok"></i>zufrieden</span><span><i class="lg h-warn"></i>genervt</span><span><i class="lg h-bad"></i>sauer</span><span><i class="lg h-broken"></i>gekündigt</span>' +
      '</div><p class="hearts-sum" data-t="heartsSum"></p></div>'
    );
  }
  const HEART_PATH = 'M11 19.6S1.6 14.2 1.6 7.6A4.9 4.9 0 0 1 11 5.2a4.9 4.9 0 0 1 9.4 2.4c0 6.6-9.4 12-9.4 12z';
  function heartsBind(el) {
    const bands = { good: 0, ok: 0, warn: 0, bad: 0 };
    let subs = 0;
    SEGS.forEach((s) =>
      PAID.forEach((t) => {
        const n = st.seg[s.id].users[t];
        if (n > 0) {
          subs += n;
          bands[satBand(st.seg[s.id].sat[t])] += n;
        }
      })
    );
    const churned = st.month.churned || 0;
    const total = subs + churned;
    let key = 'empty';
    let cnt = null;
    let broken = 0;
    if (total >= 0.5) {
      broken = U.clamp(Math.round((100 * churned) / total), 0, 100);
      const rest = 100 - broken;
      const order = ['good', 'ok', 'warn', 'bad'];
      const raw = order.map((k) => (subs > 0 ? (rest * bands[k]) / subs : 0));
      cnt = raw.map(Math.floor);
      let left = rest - cnt.reduce((a, z) => a + z, 0);
      raw
        .map((v, i) => [v - cnt[i], i])
        .sort((a, z) => z[0] - a[0])
        .forEach((x) => {
          if (left > 0) {
            cnt[x[1]]++;
            left--;
          }
        });
      key = cnt.join(',') + '|' + broken;
    }
    if (el._k === key) return;
    el._k = key;
    if (key === 'empty') {
      el.innerHTML = '<p class="empty-note">Noch keine Abonnenten. Schalte ein Abo ein und sorg dafür, dass die Leute es mögen!</p>';
      el.setAttribute('aria-label', 'Noch keine Abonnenten');
      return;
    }
    const cls = [];
    ['good', 'ok', 'warn', 'bad'].forEach((k, i) => {
      for (let j = 0; j < cnt[i]; j++) cls.push(k);
    });
    for (let j = 0; j < broken; j++) cls.push('broken');
    let s = '<svg class="hearts-svg" viewBox="0 0 250 230" aria-hidden="true"><defs><path id="kg-heart" d="' + HEART_PATH + '"/></defs>';
    cls.forEach((c, i) => {
      const x = (i % 10) * 25 + 1.5;
      const y = Math.floor(i / 10) * 23 + 1.5;
      s +=
        c === 'broken'
          ? '<g class="h-broken" transform="translate(' + x + ' ' + y + ')"><use href="#kg-heart"/><path class="crack" d="M11.5 5.6 L9 10 L12.6 12.4 L10.2 17.6"/></g>'
          : '<use class="h-' + c + '" href="#kg-heart" x="' + x + '" y="' + y + '"/>';
    });
    el.innerHTML = s + '</svg>';
    el.setAttribute('aria-label', 'Herz-Check: ' + cnt[0] + ' % begeistert, ' + cnt[1] + ' % zufrieden, ' + cnt[2] + ' % genervt, ' + cnt[3] + ' % sauer, ' + broken + ' % gekündigt');
  }
  function tierFeatsHTML(t) {
    const feats = D.FEATURES.filter((f) => !f.global && has(f.id));
    if (feats.length <= 1) return '<p class="small muted">Erforsche Funktionen, dann kannst du sie hier ins Abo packen.</p>';
    return (
      '<div class="tier-feats"><small>Funktionen in ' + TIER[t].name + ' (antippen zum An/Aus):</small><div class="chips">' +
      feats
        .map((f) => {
          const on = !!st.tiers[t].feats[f.id];
          return (
            '<button class="chip feat-chip" type="button" data-act="tierFeat" data-tier="' + t + '" data-id="' + f.id + '" aria-pressed="' + on + '"' + (f.id === 'smalltalk' ? ' aria-disabled="true"' : '') + '>' +
            f.icon + ' ' + esc(f.name) + (f.load >= 0.5 ? ' <span class="load-tag">Last +' + Math.round(f.load * 100) + ' %</span>' : '') + '</button>'
          );
        })
        .join('') +
      '</div></div>'
    );
  }
  function tierCardHTML(t) {
    const T = TIER[t];
    const tt = st.tiers[t];
    if (!E.tierUnlocked(st, t)) {
      const cond =
        T.unlock && T.unlock.subs
          ? 'Wird frei ab ' + T.unlock.subs + ' Abonnenten (du hast <b class="num" data-t="lockSubs"></b>).'
          : T.unlock && T.unlock.anyFeature
            ? 'Wird frei, sobald du eine dieser Funktionen erforscht hast: ' + T.unlock.anyFeature.map((f) => FEAT[f].icon + ' ' + esc(FEAT[f].name)).join(', ') + '.'
            : 'Noch gesperrt.';
      return '<article class="card tier locked" id="tier-' + t + '"><div class="tier-head"><h3 class="card-t">' + ICON.lock + ' ' + T.name + '</h3></div><p class="small">' + cond + '</p><p class="small muted">' + esc(T.desc) + '</p></article>';
    }
    const withSubs = t !== 'free' && tt.on && d.tierUsers[t] > 0;
    let html =
      '<article class="card tier" id="tier-' + t + '" data-on="' + (tt.on ? 1 : 0) + '">' +
      '<div class="tier-head"><div><h3 class="card-t">' + T.name + '</h3><p class="small muted">' + esc(T.desc) + '</p></div>' +
      '<button class="switch" type="button" role="switch" id="tier-on-' + t + '" data-act="tierOn" data-tier="' + t + '" aria-checked="' + !!tt.on + '" aria-label="' + T.name + ' anbieten"' +
      (withSubs ? ' data-confirm="Abschalten?"' : '') + '><span class="sw" aria-hidden="true"></span><span class="sw-lbl">' + (tt.on ? 'an' : 'aus') + '</span></button></div>';
    if (t === 'free') {
      html +=
        '<p class="small"><b>Nachrichten pro Tag</b> – weniger heißt: mehr Leute wollen ein Abo, aber Free-Nutzer ärgern sich.</p>' +
        '<div class="chips">' +
        T.limits.map((l) => '<button class="chip" type="button" data-act="limit" data-v="' + l + '" aria-pressed="' + (tt.limit === l) + '">' + (l ? l : '∞ unbegrenzt') + '</button>').join('') +
        '</div>' +
        '<button class="switch-row" type="button" role="switch" id="free-ads" data-act="ads" aria-checked="' + !!tt.ads + '"><span class="sw" aria-hidden="true"></span>' +
        '<span class="sw-txt"><b>Werbung im Free-Abo</b><small>Bringt <span data-t="adsGain"></span>. Aber Werbung nervt: Laune −' + D.ADS.satPenalty + ', und dein Free-Abo ist den Leuten weniger wert.</small></span></button>';
    } else {
      html +=
        '<div class="price-box"><div class="price-row">' +
        '<button class="btn btn-icon" type="button" data-act="priceStep" data-tier="' + t + '" data-dir="-1" aria-label="Billiger">' + ICON.minus + '</button>' +
        '<div class="price-val"><b class="num" data-t="draft-' + t + '"></b><small data-t="draftNote-' + t + '"></small></div>' +
        '<button class="btn btn-icon" type="button" data-act="priceStep" data-tier="' + t + '" data-dir="1" aria-label="Teurer">' + ICON.plus + '</button></div>' +
        '<div class="price-slide"><label class="sr" for="price-' + t + '">Preis für ' + T.name + '</label>' +
        '<input class="range" type="range" id="price-' + t + '" min="0" max="1000" step="1" data-input="price" data-tier="' + t + '">' +
        '<button class="chip step-chip" type="button" data-act="stepSize" data-tier="' + t + '" data-t="step-' + t + '" aria-label="Schrittweite ändern"></button></div>' +
        '<div class="preview" id="pv-' + t + '" aria-live="polite"></div>' +
        '<div class="btn-row" data-h="pvBtnsH-' + t + '"><button class="btn btn-primary" type="button" data-act="applyPrice" data-tier="' + t + '" id="apply-' + t + '">' + ICON.check + ' Übernehmen</button>' +
        '<button class="btn btn-ghost" type="button" data-act="resetPrice" data-tier="' + t + '">Zurück</button></div></div>';
    }
    html += tierFeatsHTML(t);
    html +=
      '<div class="tier-stats">' +
      '<div class="ts"><small>Nutzer</small><b class="num" data-t="tu-' + t + '"></b></div>' +
      '<div class="ts"><small>Laune</small><b data-t="ts-' + t + '" data-s="tsS-' + t + '"></b></div>' +
      '<div class="ts"><small>Kündigen/Monat</small><b class="num" data-t="tc-' + t + '"></b></div>' +
      '</div><p class="small tier-issue" data-t="ti-' + t + '"></p></article>';
    return html;
  }
  function wtpCardHTML() {
    const tiers = PAID.filter((t) => E.tierUnlocked(st, t));
    return (
      '<div class="card"><div class="card-h"><h3 class="card-t">Was ist dein Abo wert?</h3></div>' +
      '<p class="small muted">Balken = so viel ist das Abo der Gruppe wert. Strich = dein Preis. Liegt der Strich hinter dem Balken, ist es dieser Gruppe zu teuer.</p>' +
      (tiers.length > 1
        ? '<div class="chips">' + tiers.map((t) => '<button class="chip" type="button" data-act="wtpTier" data-v="' + t + '" aria-pressed="' + (ui.wtpTier === t) + '">' + TIER[t].name + '</button>').join('') + '</div>'
        : '') +
      '<div class="wtp-list" data-x="wtp"></div></div>'
    );
  }
  function wtpBind(el) {
    const t = ui.wtpTier;
    const pv = ui.pv[t];
    if (!pv || !pv.wtp) return;
    const price = pv.price;
    const key = t + price + '|' + pv.wtp.map((w) => U.round(w.value, 1)).join(',');
    if (el._k === key) return;
    el._k = key;
    el.innerHTML = pv.wtp
      .map((w) => {
        const s = SEG[w.seg];
        const scale = Math.max(w.value, price, 0.01) * 1.18;
        const ok = w.value >= price;
        return (
          '<div class="wtp-row" data-state="' + (ok ? 'good' : 'bad') + '"><span class="wtp-seg">' + s.icon + ' ' + esc(s.short) + '</span>' +
          '<span class="wtp-bar"><span class="wtp-val" style="width:' + ((100 * w.value) / scale).toFixed(1) + '%"></span><span class="wtp-price" style="left:' + ((100 * price) / scale).toFixed(1) + '%"></span></span>' +
          '<span class="wtp-num num">' + U.fmtPrice(w.value) + '<small>' + (ok ? 'fair' : 'zu teuer') + '</small></span></div>'
        );
      })
      .join('');
  }
  function abosBinds() {
    const map = {
      aMrr: () => money(d.mrr),
      aSubs: () => num(d.subs),
      aSubsSub: () =>
        PAID.filter((t) => st.tiers[t].on)
          .map((t) => TIER[t].name + ' ' + num(d.tierUsers[t]))
          .join(' · ') || 'kein Abo aktiv',
      aSat: () => {
        const s = paidSat();
        return s == null ? '–' : Math.round(s) + ' %';
      },
      aSatS: () => {
        const s = paidSat();
        return s == null ? 'none' : satBand(s);
      },
      aSatW: () => {
        const s = paidSat();
        return s == null ? 'noch niemand' : satEmoji(s) + ' ' + satWord(s);
      },
      aChurn: () => U.fmtInt(Math.round(st.month.churned || 0)),
      aReasons: reasonSentence,
      hearts: heartsBind,
      heartsSum: reasonSentence,
      lockSubs: () => num(d.subs),
      adsGain: () => 'ca. ' + money(d.free * D.ADS.revenuePerUserDay * 30) + ' im Monat',
      wtp: wtpBind,
      revCount: () => String(st.reviews.length),
    };
    E.TIER_IDS.forEach((t) => {
      const changed = () => Math.abs(draftOf(t) - st.tiers[t].price) >= 0.005;
      map['draft-' + t] = () => U.fmtPrice(draftOf(t));
      map['draftNote-' + t] = () => (changed() ? 'jetzt ' + U.fmtPrice(st.tiers[t].price) : 'pro Monat');
      map['pvBtnsH-' + t] = () => !changed();
      map['step-' + t] = () => '± ' + U.fmtPrice(D.PRICE_STEPS[stepIdx(t)]);
      map['tu-' + t] = () => num(d.tierUsers[t]);
      map['ts-' + t] = () => {
        const s = tierSat(t);
        return s == null ? '–' : satEmoji(s) + ' ' + Math.round(s) + ' %';
      };
      map['tsS-' + t] = () => {
        const s = tierSat(t);
        return s == null ? 'none' : satBand(s);
      };
      map['tc-' + t] = () => {
        const s = tierSat(t);
        return s == null ? '–' : pct(E.churnRate(s, t === 'free'), 1);
      };
      map['ti-' + t] = () => tierIssue(t);
    });
    return map;
  }
  function crowdFace(sat) {
    const s = U.clamp(sat, 0, 100);
    const c = ((s - 50) / 50) * 6;
    return (
      '<svg class="face" data-state="' + satBand(s) + '" viewBox="0 0 32 32" aria-hidden="true"><circle class="fc" cx="16" cy="16" r="14"/>' +
      '<circle class="fe" cx="11" cy="13.5" r="2"/><circle class="fe" cx="21" cy="13.5" r="2"/>' +
      '<path class="fm" d="M10 ' + (21.5 - c / 2).toFixed(1) + ' Q16 ' + (21.5 + c).toFixed(1) + ' 22 ' + (21.5 - c / 2).toFixed(1) + '"/>' +
      (s < 30 ? '<path class="fm" d="M7.5 9.5 L13 11.5 M24.5 9.5 L19 11.5"/>' : '') +
      '</svg>'
    );
  }
  function fmtFlow(v) {
    v = Math.max(0, U.safe(v, 0));
    return v < 10 ? U.fmtDec(v, 1) : U.fmtInt(Math.round(v));
  }
  function pvCell(label, value, sub, state) {
    return '<div class="pv-cell"' + (state ? ' data-state="' + state + '"' : '') + '><small>' + label + '</small><b class="num">' + value + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  function previewHTML(t, pv) {
    const tt = st.tiers[t];
    const changed = Math.abs(pv.price - tt.price) >= 0.005;
    const sat = Math.round(pv.satAfter);
    const p3b = pv.profitIn3Before != null ? pv.profitIn3Before : pv.mrrIn3Before;
    const p3a = pv.profitIn3After != null ? pv.profitIn3After : pv.mrrIn3After;
    let verdict;
    let vs;
    if (pv.satAfter < 45) {
      verdict = 'Achtung: Bei diesem Preis werden viele sauer und kündigen.';
      vs = 'bad';
    } else if (!changed) {
      verdict = tt.on ? 'Schieb den Regler oder tipp auf − / +, um zu sehen, was passiert.' : 'So würde es laufen, wenn du ' + TIER[t].name + ' startest.';
      vs = 'info';
    } else if (p3a > p3b * 1.05 + 1) {
      verdict = 'Lohnt sich vermutlich: mehr Gewinn in 3 Monaten.';
      vs = 'good';
    } else if (p3a < p3b * 0.95 - 1) {
      verdict = 'Bringt wahrscheinlich weniger ein.';
      vs = 'warn';
    } else {
      verdict = 'Macht kaum einen Unterschied.';
      vs = 'info';
    }
    const up = (a, b) => (a > b * 1.02 + 0.05 ? 'good' : a < b * 0.98 - 0.05 ? 'bad' : '');
    return (
      '<div class="pv-top"><div class="pv-crowd" role="img" aria-label="Laune danach: ' + sat + ' Prozent">' + [-14, -7, 0, 7, 14].map((o) => crowdFace(pv.satAfter + o)).join('') + '</div>' +
      '<div class="pv-sat"><b>Laune danach: ' + sat + ' %</b>' + (changed ? '<small class="muted">jetzt ' + Math.round(pv.satBefore) + ' %</small>' : '<small class="muted">' + satWord(pv.satAfter) + '</small>') + '</div></div>' +
      '<div class="pv-grid">' +
      pvCell('Neue Abos/Monat', changed ? fmtFlow(pv.newPerMonthBefore) + ' → ' + fmtFlow(pv.newPerMonthAfter) : fmtFlow(pv.newPerMonthAfter), '', changed ? up(pv.newPerMonthAfter, pv.newPerMonthBefore) : '') +
      pvCell('Kündigen sofort', pv.leaveNow >= 0.5 ? U.fmtInt(Math.round(pv.leaveNow)) : '0', pv.leaveNow >= 0.5 ? 'Preisschock!' : '', pv.leaveNow >= 0.5 ? 'bad' : '') +
      pvCell('Kündigungsrate', changed ? pct(pv.churnBefore) + ' → ' + pct(pv.churnAfter) : pct(pv.churnAfter), 'pro Monat', changed ? (pv.churnAfter > pv.churnBefore + 0.005 ? 'bad' : pv.churnAfter < pv.churnBefore - 0.005 ? 'good' : '') : '') +
      pvCell('Umsatz in 3 Monaten', money(pv.mrrIn3After), changed ? 'statt ' + money(pv.mrrIn3Before) : 'jetzt ' + money(pv.mrrBefore), changed ? up(pv.mrrIn3After, pv.mrrIn3Before) : '') +
      '</div><p class="pv-verdict" data-state="' + vs + '">' + verdict + '</p>' +
      (tt.on && pv.cooldown > 0 ? '<p class="small warn-ink">⏳ Preis erst ' + inDays(pv.cooldown) + ' wieder änderbar. Ständige Änderungen verärgern Kunden.</p>' : '')
    );
  }
  let pvRaf = 0;
  function schedulePreview() {
    if (pvRaf) return;
    pvRaf = requestAnimationFrame(() => {
      pvRaf = 0;
      updatePreviews(true);
      runTabBinds();
    });
  }
  function runTabBinds() {
    const T = TABS[ui.tab];
    if (T && T.binder) T.binder.run();
  }
  function updatePreviews(force) {
    if (ui.tab !== 'abos' || !st) return;
    const now = Date.now();
    if (!force && now - (ui.pvAt || 0) < 900) return;
    ui.pvAt = now;
    PAID.forEach((t) => {
      const box = $('#pv-' + t);
      if (!box) return;
      let pv = null;
      try {
        pv = E.previewPrice(st, t, draftOf(t));
      } catch (e) {
        console.error(e);
      }
      ui.pv[t] = pv;
      const html = pv ? previewHTML(t, pv) : '';
      if (box._h !== html) {
        box._h = html;
        box.innerHTML = html;
      }
    });
  }
  function reviewHTML(r) {
    const s = SEG[r.seg];
    return (
      '<div class="review" data-kind="' + esc(r.kind) + '"><div class="rv-top"><span class="rv-stars" aria-label="' + r.stars + ' von 5 Sternen">' + starsTxt(r.stars) + '</span>' +
      '<b>' + esc(r.name) + '</b><small class="muted">' + (s ? s.icon + ' ' : '') + esc(TIER[r.tier] ? TIER[r.tier].name : '') + ' · ' + ago(r.day) + '</small></div>' +
      '<p>' + esc(r.text) + '</p></div>'
    );
  }
  function updateReviews(force) {
    const box = $('#reviews');
    if (!box) return;
    const f = st.reviews[0];
    const key = st.reviews.length + ':' + (f ? f.day + f.name + f.text : '') + ':' + Math.floor(st.day / 3);
    if (!force && box._k === key) return;
    box._k = key;
    box.innerHTML = st.reviews.length
      ? st.reviews.slice(0, C.reviewsMax || 40).map(reviewHTML).join('')
      : '<p class="muted small">Noch keine Bewertungen. Die kommen, sobald ein paar Leute deinen Bot nutzen.</p>';
  }
  INPUT.price = (el) => {
    const t = el.dataset.tier;
    ui.draft[t] = sliderToPrice(t, +el.value);
    schedulePreview();
  };
  ACT.priceStep = (b) => {
    const t = b.dataset.tier;
    const T = TIER[t];
    const step = D.PRICE_STEPS[stepIdx(t)];
    ui.draft[t] = U.clamp(U.round(draftOf(t) + +b.dataset.dir * step, 2), T.minPrice, T.maxPrice);
    syncSlider(t);
    sfx('tap');
    schedulePreview();
  };
  ACT.stepSize = (b) => {
    const t = b.dataset.tier;
    ui.step[t] = (stepIdx(t) + 1) % D.PRICE_STEPS.length;
    sfx('tap');
    runTabBinds();
  };
  ACT.applyPrice = (b) => {
    const t = b.dataset.tier;
    const p = draftOf(t);
    if (Math.abs(p - st.tiers[t].price) < 0.005) {
      toast({ title: 'Das ist schon der aktuelle Preis.', kind: 'info' });
      return;
    }
    const r = act('setPrice', t, p);
    if (r.ok) {
      delete ui.draft[t];
      okFx(r.msg, 'coin');
      syncSlider(t);
      updatePreviews(true);
      runTabBinds();
    }
  };
  ACT.resetPrice = (b) => {
    const t = b.dataset.tier;
    delete ui.draft[t];
    syncSlider(t);
    sfx('tap');
    updatePreviews(true);
    runTabBinds();
  };
  ACT.tierOn = (b) => {
    const t = b.dataset.tier;
    const on = !st.tiers[t].on;
    if (on && t !== 'free' && typeof ui.draft[t] === 'number' && Math.abs(ui.draft[t] - st.tiers[t].price) >= 0.005) {
      const pr = act('setPrice', t, ui.draft[t]);
      if (pr.ok) delete ui.draft[t];
    }
    const r = act('setTierOn', t, on);
    if (r.ok) {
      if (on) {
        celebrate('medium');
        toast({ icon: '🎉', title: r.msg, text: 'Jetzt entscheiden die Leute, ob es ihnen das wert ist.', kind: 'good' });
      } else okFx(r.msg, 'tap');
    }
  };
  ACT.limit = (b) => {
    const r = act('setLimit', +b.dataset.v);
    if (r.ok) sfx('tap');
  };
  ACT.ads = () => {
    const r = act('setAds', !st.tiers.free.ads);
    if (r.ok) okFx(r.msg, 'tap');
  };
  ACT.tierFeat = (b) => {
    const r = act('setTierFeature', b.dataset.tier, b.dataset.id, !st.tiers[b.dataset.tier].feats[b.dataset.id]);
    if (r.ok) sfx('tap');
  };
  ACT.wtpTier = (b) => {
    ui.wtpTier = b.dataset.v;
    sfx('tap');
    rebuild('abos');
  };

  // ================================================================== Diagramme (inline SVG)
  function niceMax(v) {
    if (!(v > 0)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function axisFmt(v, isMoney) {
    const a = Math.abs(v);
    let s;
    if (a >= 1e9) s = U.fmtDec(v / 1e9, 1) + ' Mrd.';
    else if (a >= 1e6) s = U.fmtDec(v / 1e6, 1) + ' Mio.';
    else if (a >= 1e4) s = U.fmtDec(v / 1e3, 1) + ' Tsd.';
    else s = U.fmtInt(v);
    return isMoney ? s + ' €' : s;
  }
  const CH = { W: 320, H: 150, pl: 2, pr: 8, pt: 16, pb: 20 };
  function gridSVG(ticks, Y, isMoney) {
    return ticks
      .map((v) => {
        const y = Y(v).toFixed(1);
        return '<line class="grid' + (v === 0 ? ' zero' : '') + '" x1="' + CH.pl + '" x2="' + (CH.W - CH.pr) + '" y1="' + y + '" y2="' + y + '"/>' +
          '<text class="tick" x="' + CH.pl + '" y="' + (Y(v) - 4).toFixed(1) + '">' + axisFmt(v, isMoney) + '</text>';
      })
      .join('');
  }
  /** Linien-Diagramm. series: [{name, cls, vals}] (alle gleich lang), opts: {money, label, x0, x1, xLabel(i)} */
  function lineChart(el, series, opts) {
    const n = series[0].vals.length;
    if (n < 2) {
      el.innerHTML = '<p class="muted small chart-empty">Noch zu wenig Daten. Spiel ein paar Tage weiter.</p>';
      el._cd = null;
      return;
    }
    let mn = 0;
    let mx = 1;
    series.forEach((s) =>
      s.vals.forEach((v) => {
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      })
    );
    const top = niceMax(mx);
    const bot = mn < 0 ? -niceMax(-mn) : 0;
    const X = (i) => CH.pl + (i / (n - 1)) * (CH.W - CH.pl - CH.pr);
    const Y = (v) => CH.pt + (1 - (v - bot) / (top - bot)) * (CH.H - CH.pt - CH.pb);
    let g = gridSVG(bot < 0 ? [bot, 0, top] : [0, top / 2, top], Y, opts.money);
    g += '<text class="tick" x="' + CH.pl + '" y="' + (CH.H - 4) + '">' + esc(opts.x0) + '</text><text class="tick" x="' + (CH.W - CH.pr) + '" y="' + (CH.H - 4) + '" text-anchor="end">' + esc(opts.x1) + '</text>';
    series.forEach((s, si) => {
      const pts = s.vals.map((v, i) => X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
      if (si === 0) g += '<path class="area ' + s.cls + '" d="M' + X(0).toFixed(1) + ',' + Y(Math.max(bot, 0)).toFixed(1) + ' L' + pts.replace(/ /g, ' L') + ' L' + X(n - 1).toFixed(1) + ',' + Y(Math.max(bot, 0)).toFixed(1) + ' Z"/>';
      g += '<polyline class="ln ' + s.cls + '" points="' + pts + '"/>';
      g += '<circle class="dot ' + s.cls + '" cx="' + X(n - 1).toFixed(1) + '" cy="' + Y(s.vals[n - 1]).toFixed(1) + '" r="4"/>';
    });
    el.innerHTML = '<svg class="chart-svg" viewBox="0 0 ' + CH.W + ' ' + CH.H + '" role="img" aria-label="' + esc(opts.label) + '">' + g + '</svg><div class="tip" hidden></div>';
    el._cd = {
      n,
      X,
      series,
      fmt: opts.money ? money : num,
      xLabel: opts.xLabel,
      idx: (fx) => Math.round(((fx - CH.pl) / (CH.W - CH.pl - CH.pr)) * (n - 1)),
    };
  }
  /** Säulen: Umsatz (c2) und Kosten (c1) pro Monat. */
  function barChart(el, months) {
    const L = months.slice(-12);
    if (!L.length) {
      el.innerHTML = '<p class="muted small chart-empty">Der erste Monatsbericht kommt nach 30 Tagen.</p>';
      el._cd = null;
      return;
    }
    const top = niceMax(Math.max(1, ...L.map((m) => Math.max(m.revenue, m.costs))));
    const Y = (v) => CH.pt + (1 - v / top) * (CH.H - CH.pt - CH.pb);
    const slot = (CH.W - CH.pl - CH.pr) / L.length;
    const bw = Math.max(3, Math.min(14, (slot - 8) / 2));
    const col = (x, v, cls) => {
      const y = Y(v);
      const h = Math.max(0, CH.H - CH.pb - y);
      if (h < 0.5) return '';
      const r = Math.min(4, bw / 2, h);
      const yb = CH.H - CH.pb;
      return '<path class="col ' + cls + '" d="M' + x.toFixed(1) + ' ' + yb + ' V' + (y + r).toFixed(1) + ' Q' + x.toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + r).toFixed(1) + ' ' + y.toFixed(1) +
        ' H' + (x + bw - r).toFixed(1) + ' Q' + (x + bw).toFixed(1) + ' ' + y.toFixed(1) + ' ' + (x + bw).toFixed(1) + ' ' + (y + r).toFixed(1) + ' V' + yb + ' Z"/>';
    };
    let g = gridSVG([0, top / 2, top], Y, true);
    L.forEach((m, i) => {
      const x0 = CH.pl + i * slot + (slot - (2 * bw + 2)) / 2;
      g += col(x0, m.revenue, 'c2') + col(x0 + bw + 2, m.costs, 'c1');
      if (i === 0 || i === L.length - 1 || (L.length > 6 && i === Math.floor(L.length / 2)))
        g += '<text class="tick" x="' + (CH.pl + (i + 0.5) * slot).toFixed(1) + '" y="' + (CH.H - 4) + '" text-anchor="middle">' + U.MONTHS[m.m % 12].slice(0, 3) + '</text>';
    });
    el.innerHTML = '<svg class="chart-svg" viewBox="0 0 ' + CH.W + ' ' + CH.H + '" role="img" aria-label="Umsatz und Kosten der letzten ' + L.length + ' Monate">' + g + '</svg><div class="tip" hidden></div>';
    el._cd = {
      n: L.length,
      X: (i) => CH.pl + (i + 0.5) * slot,
      series: [
        { name: 'Umsatz', cls: 'c2', vals: L.map((m) => m.revenue) },
        { name: 'Kosten', cls: 'c1', vals: L.map((m) => m.costs) },
      ],
      fmt: money,
      xLabel: (i) => U.fmtMonth(L[i].m),
      idx: (fx) => Math.floor((fx - CH.pl) / slot),
    };
  }
  function chartPoint(ev) {
    const ch = ev.target && ev.target.closest && ev.target.closest('.chart');
    if (!ch || !ch._cd) return;
    const svg = ch.querySelector('svg');
    const tip = ch.querySelector('.tip');
    if (!svg || !tip) return;
    const cd = ch._cd;
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const fx = ((ev.clientX - r.left) / r.width) * CH.W;
    const i = U.clamp(cd.idx(fx), 0, cd.n - 1);
    let xh = svg.querySelector('.xh');
    if (!xh) {
      xh = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      xh.setAttribute('class', 'xh');
      svg.insertBefore(xh, svg.firstChild);
    }
    const x = cd.X(i).toFixed(1);
    xh.setAttribute('x1', x);
    xh.setAttribute('x2', x);
    xh.setAttribute('y1', CH.pt - 6);
    xh.setAttribute('y2', CH.H - CH.pb);
    xh.style.display = '';
    tip.textContent = '';
    const head = document.createElement('small');
    head.textContent = cd.xLabel(i);
    tip.appendChild(head);
    cd.series.forEach((s) => {
      const row = document.createElement('span');
      const key = document.createElement('i');
      key.className = 'key ' + s.cls;
      const val = document.createElement('b');
      val.textContent = cd.fmt(s.vals[i]);
      row.appendChild(key);
      row.appendChild(val);
      row.appendChild(document.createTextNode(' ' + s.name));
      tip.appendChild(row);
    });
    tip.hidden = false;
    const px = (cd.X(i) / CH.W) * r.width;
    tip.style.left = U.clamp(px, 64, r.width - 64).toFixed(0) + 'px';
  }
  function chartLeave(ev) {
    const ch = ev.target;
    if (!ch || !ch.classList || !ch.classList.contains('chart')) return;
    const tip = ch.querySelector('.tip');
    const xh = ch.querySelector('.xh');
    if (tip) tip.hidden = true;
    if (xh) xh.style.display = 'none';
  }

  // ================================================================== Tab: Firma
  const FIRMA_SUBS = [
    ['uebersicht', 'Übersicht'],
    ['werbung', 'Werbung'],
    ['team', 'Team'],
    ['markt', 'Markt'],
    ['berichte', 'Berichte'],
    ['erfolge', 'Erfolge'],
    ['einstellungen', ''],
  ];
  TABS.firma = {
    sig() {
      const s = ui.sub.firma;
      let x = '';
      if (s === 'uebersicht') x = st.months.length;
      else if (s === 'werbung') x = [st.campaigns.map((c) => c.id).join(','), st.world, has('uebersetzer'), D.CAMPAIGNS.map((c) => (c.req && c.req !== 'weltmarkt' ? (has(c.req) ? 1 : 0) : '')).join('')].join(';');
      else if (s === 'team') x = JSON.stringify(st.team) + (st.flags.ada !== undefined ? 'a' : '');
      else if (s === 'markt') x = st.world;
      else if (s === 'berichte') x = st.months.length + ':' + st.zeugnisse.length;
      else if (s === 'erfolge') x = Object.keys(st.achievements).length + ':' + st.quest;
      else x = [settings.sound, settings.vibrate, settings.theme, P.cloud.available(), ui.exportCode ? 1 : 0].join(',');
      return s + '|' + x;
    },
    build(panel, b) {
      panel.innerHTML =
        '<div class="chips scroll-x subnav" role="tablist" aria-label="Firma-Bereiche">' +
        FIRMA_SUBS.map(
          ([id, label]) =>
            '<button class="chip" type="button" role="tab" data-act="firmaSub" data-v="' + id + '" id="firmasub-' + id + '" aria-pressed="' + (ui.sub.firma === id) + '"' +
            (id === 'einstellungen' ? ' aria-label="Einstellungen">' + ICON.gear : '>' + label) + '</button>'
        ).join('') +
        '</div><div class="firma-sub" id="firma-sub">' + (FIRMA[ui.sub.firma] || FIRMA.uebersicht)() + '</div>';
      b.scan(panel, firmaBinds());
      revealChip(panel.querySelector('.subnav'));
    },
  };
  ACT.firmaSub = (b) => {
    if (ui.sub.firma === b.dataset.v) return;
    ui.sub.firma = b.dataset.v;
    sfx('tap');
    rebuild('firma');
    mainEl.scrollTop = 0;
  };
  const FIRMA = {};
  FIRMA.uebersicht = () =>
    '<div class="tiles tiles-4">' +
    '<div class="tile"><small>Firmenwert</small><b data-t="fVal"></b><small data-t="fValSub"></small></div>' +
    '<div class="tile"><small>Dein Anteil</small><b data-t="fEq"></b><small data-t="fWealth"></small></div>' +
    '<div class="tile"><small>Kontostand</small><b data-t="fCash" data-s="fCashS"></b><small>auf dem Konto</small></div>' +
    '<div class="tile"><small>Ergebnis</small><b data-t="fProf" data-s="fProfS"></b><small>pro Monat</small></div>' +
    '</div>' +
    '<div class="card"><div class="kv-list">' + kv('Umsatz pro Monat', '<span data-t="fRev"></span>') + kv('Kosten pro Monat', '<span data-t="fCost"></span>') + kv('Investiert (Gesamt)', '<span data-t="fInv"></span>') + '</div></div>' +
    '<div class="card chart-card"><div class="card-h"><h3 class="card-t">Nutzer &amp; Abos</h3></div>' +
    '<div class="legend"><span><i class="key c1"></i>Nutzer <b class="num" data-t="lgU"></b></span><span><i class="key c2"></i>Abos <b class="num" data-t="lgS"></b></span></div>' +
    '<div class="chart" data-x="chUsers"></div></div>' +
    '<div class="card chart-card"><div class="card-h"><h3 class="card-t">Kontostand</h3><b class="num" data-t="lgC"></b></div><div class="chart" data-x="chCash"></div></div>' +
    '<div class="card chart-card"><div class="card-h"><h3 class="card-t">Umsatz &amp; Kosten pro Monat</h3></div>' +
    '<div class="legend"><span><i class="key sq c2"></i>Umsatz</span><span><i class="key sq c1"></i>Kosten</span></div><div class="chart" data-x="chMonths"></div></div>' +
    '<div class="card"><div class="card-h"><h3 class="card-t">Neuigkeiten</h3></div><div class="news" data-x="news"></div></div>';
  FIRMA.werbung = () => {
    const camp = D.CAMPAIGNS.map((c) => {
      const segs = Object.keys(c.boost || {})
        .map((k) => (SEG[k] ? SEG[k].icon : ''))
        .join(' ');
      return (
        '<div class="row-item camp" id="camp-' + c.id + '"><span class="ri-ico" aria-hidden="true">' + c.icon + '</span>' +
        '<div class="ri-body"><b>' + esc(c.name) + '</b><small>' + esc(c.desc) + '</small>' +
        '<small class="muted">' + (c.cost ? money(c.cost) : 'gratis') + ' · ' + U.fmtDays(c.days) + ' · erreicht ' + segs + '</small>' +
        '<small class="camp-st" data-t="cst-' + c.id + '" data-s="cstS-' + c.id + '"></small></div>' +
        '<button class="btn btn-sm btn-primary" type="button" data-act="campaign" data-id="' + c.id + '" data-s="cb-' + c.id + '">Starten</button></div>'
      );
    }).join('');
    const W = D.WORLD;
    const aw = SEGS.map(
      (s) =>
        '<div class="aw-row"><span class="aw-seg">' + s.icon + ' ' + esc(s.short) + '</span><span class="bar bar-brand"><span data-w="awW-' + s.id + '"></span></span><b class="num" data-t="awT-' + s.id + '"></b></div>'
    ).join('');
    return (
      '<div class="card"><div class="card-h"><h3 class="card-t">Bekanntheit</h3></div><p class="small muted">So viele Leute aus jeder Zielgruppe kennen deinen Bot. Wer dich nicht kennt, kann dich nicht nutzen.</p><div class="aw-list">' + aw + '</div></div>' +
      '<div class="card"><div class="card-h"><h3 class="card-t">Werbung</h3></div><div class="rows">' + camp + '</div></div>' +
      '<div class="card world"><div class="card-h"><h3 class="card-t">🌍 Weltmarkt</h3></div>' +
      (st.world
        ? '<p>Du bist weltweit unterwegs! Alle Zielgruppen sind ×' + W.mult + ' so groß.</p>'
        : '<p class="small">Mit dem Übersetzer kannst du in die ganze Welt. Alle Zielgruppen werden ×' + W.mult + ' so groß.</p>' +
          '<ul class="dots small"><li data-s="wReqF">Braucht: ' + FEAT[W.reqFeature].icon + ' ' + esc(FEAT[W.reqFeature].name) + '</li><li data-s="wReqU">Mindestens ' + U.fmtInt(W.reqUsers) + ' Nutzer</li></ul>' +
          '<button class="btn btn-money btn-block" type="button" data-act="world" data-s="wS" data-confirm="Weltmarkt für ' + esc(money(W.cost)) + '?">Weltmarkt erschließen · ' + money(W.cost) + '</button>') +
      '</div>'
    );
  };
  FIRMA.team = () => {
    const roles = D.TEAM.map(
      (r) =>
        '<div class="row-item role"><span class="ri-ico" aria-hidden="true">' + r.icon + '</span>' +
        '<div class="ri-body"><b>' + esc(r.name) + '</b><small>' + esc(r.desc) + '</small><small class="muted">' + money(r.salary) + ' pro Monat und Person</small></div>' +
        '<div class="stepper sm"><button class="btn btn-icon" type="button" data-act="fire" data-id="' + r.id + '" aria-label="' + esc(r.name) + ' entlassen" data-confirm="Entlassen?">' + ICON.minus + '</button>' +
        '<b class="num" data-t="tm-' + r.id + '"></b>' +
        '<button class="btn btn-icon" type="button" data-act="hire" data-id="' + r.id + '" aria-label="' + esc(r.name) + ' einstellen">' + ICON.plus + '</button></div></div>'
    ).join('');
    return (
      '<div class="card"><div class="card-h"><h3 class="card-t">Support</h3><b class="num" data-t="supPct" data-s="supS"></b></div>' +
      '<div class="bar" data-s="supS"><span data-w="supW"></span></div><p class="small" data-t="supTxt"></p></div>' +
      '<div class="card"><div class="card-h"><h3 class="card-t">Dein Team</h3><span class="chip num" data-t="salTot"></span></div><div class="rows">' + roles + '</div>' +
      (st.flags.ada !== undefined ? '<p class="note">👩‍🔬 <b>Dr. Ada Neumann</b> forscht für dich: Forschung +40 %, 15.000 € im Monat.</p>' : '') +
      '<p class="small muted">Einstellen kostet nichts extra, aber du brauchst ein Monatsgehalt auf dem Konto. Entlassen kostet ein halbes Gehalt Abfindung.</p></div>'
    );
  };
  FIRMA.markt = () => {
    const segs = SEGS.map(
      (s) =>
        '<div class="mk-seg"><div class="row-sb"><b>' + s.icon + ' ' + esc(s.name) + '</b><span class="num" data-t="mkU-' + s.id + '"></span></div>' +
        '<div class="mk-grid"><span><small>Markt</small><b class="num" data-t="mkP-' + s.id + '"></b></span><span><small>kennen dich</small><b class="num" data-t="mkA-' + s.id + '"></b></span>' +
        '<span><small>wählen dich</small><b class="num" data-t="mkS-' + s.id + '"></b></span><span><small>Laune</small><b class="num" data-t="mkL-' + s.id + '"></b></span></div>' +
        '<small class="muted">Zahlen bis ca. ' + money(s.wtp) + ' im Monat für ein gutes Abo.</small></div>'
    ).join('');
    const comps = D.COMPETITORS.map(
      (c) =>
        '<div class="rival"><div class="row-sb"><b>' + c.icon + ' ' + esc(c.name) + '</b><small class="muted">' + esc(c.style) + '</small></div>' +
        '<div class="cmp-bars"><span class="cmp-l">Die</span><span class="bar"><span data-w="cmT-' + c.id + '"></span></span><b class="num" data-t="cmTq-' + c.id + '"></b>' +
        '<span class="cmp-l">Du</span><span class="bar bar-brand"><span data-w="cmY-' + c.id + '"></span></span><b class="num" data-t="cmYq-' + c.id + '"></b></div></div>'
    ).join('');
    return (
      '<div class="card"><div class="card-h"><h3 class="card-t">Zielgruppen</h3></div><div class="mk-list">' + segs + '</div></div>' +
      '<div class="card"><div class="card-h"><h3 class="card-t">Konkurrenz</h3></div>' +
      '<p class="small">Marktstandard: IQ <b class="num" data-t="mkExp"></b>. Der steigt ständig, die Konkurrenz schläft nicht.</p><div class="rival-list">' + comps + '</div></div>'
    );
  };
  function reportHTML(m) {
    const rs = m.churnReasons || {};
    const reasons = Object.keys(rs)
      .filter((k) => rs[k] > 0)
      .sort((a, z) => rs[z] - rs[a])
      .slice(0, 3)
      .map((k) => rs[k] + '× ' + (E.REASON_LABEL[k] || k))
      .join(', ');
    return (
      '<div class="report"><div class="rp-head"><b>' + U.fmtMonth(m.m) + '</b><b class="num" data-state="' + (m.profit >= 0 ? 'good' : 'bad') + '">' + U.fmtDelta(m.profit, money) + '</b></div>' +
      '<div class="rp-grid">' +
      '<span><small>Umsatz</small><b class="num">' + money(m.revenue) + '</b></span><span><small>Kosten</small><b class="num">' + money(m.costs) + '</b></span>' +
      '<span><small>Neue Nutzer</small><b class="num">' + U.fmtInt(m.newUsers) + '</b></span><span><small>Neue Abos</small><b class="num">' + U.fmtInt(m.newSubs) + '</b></span>' +
      '<span><small>Kündigungen</small><b class="num">' + U.fmtInt(m.churned) + '</b></span><span><small>Laune</small><b class="num">' + Math.round(m.sat) + ' %</b></span>' +
      '</div>' + (reasons ? '<small class="muted">Gründe: ' + esc(reasons) + '</small>' : '') + '</div>'
    );
  }
  function zeugnisHTML(z) {
    const subj = D.ZEUGNIS.subjects
      .map((s) => {
        const g = z.grades[s.id];
        return (
          '<div class="zg-row"><span><b>' + esc(s.name) + '</b><small>' + esc(s.hint) + '</small></span>' +
          '<span class="grade" data-state="' + (g <= 2 ? 'good' : g <= 4 ? 'warn' : 'bad') + '">' + g + '</span><small class="zg-word">' + GRADE_WORD[g] + '</small></div>'
        );
      })
      .join('');
    return (
      '<div class="zeugnis"><div class="zg-head"><div><small>Jahreszeugnis</small><b>' + esc(st.bot.name) + ' · Jahr ' + z.year + '</b></div>' +
      '<div class="zg-avg"><small>Schnitt</small><b class="num">' + U.fmtDec(z.avg, 1) + '</b></div></div>' +
      subj + '<p class="zg-remark">„' + esc(z.remark) + '"</p></div>'
    );
  }
  FIRMA.berichte = () => {
    const ms = st.months.slice(-24).reverse();
    const zs = st.zeugnisse.slice().reverse();
    return (
      (zs.length ? '<h3 class="sec-h">Jahreszeugnisse</h3>' + zs.map(zeugnisHTML).join('') : '') +
      '<h3 class="sec-h">Monatsberichte</h3>' +
      (ms.length ? ms.map(reportHTML).join('') : '<p class="muted card">Der erste Monatsbericht kommt am Ende des ersten Monats (Tag 30).</p>')
    );
  };
  FIRMA.erfolge = () => {
    const ach = D.ACHIEVEMENTS.map((a) => {
      const got = st.achievements[a.id] !== undefined;
      return (
        '<div class="ach' + (got ? ' got' : '') + '"><span class="ach-ico" aria-hidden="true">' + (got ? a.icon : '❔') + '</span><b>' + esc(a.name) + '</b><small>' + esc(a.desc) + '</small>' +
        (got ? '<small class="muted">Tag ' + (st.achievements[a.id] + 1) + '</small>' : '') + '</div>'
      );
    }).join('');
    const qs = D.QUESTS.map((q, i) => {
      const state = i < st.quest ? 'done' : i === st.quest ? 'cur' : 'todo';
      return '<li data-state="' + state + '"><span class="q-dot">' + (state === 'done' ? ICON.check : i + 1) + '</span><span><b>' + esc(q.title) + '</b><small>' + esc(q.goal) + '</small></span></li>';
    }).join('');
    const got = Object.keys(st.achievements).length;
    return (
      '<div class="card"><div class="card-h"><h3 class="card-t">Erfolge</h3><span class="chip num">' + got + ' / ' + D.ACHIEVEMENTS.length + '</span></div><div class="ach-grid">' + ach + '</div></div>' +
      '<div class="card"><div class="card-h"><h3 class="card-t">Ziele von Tante Tera</h3><span class="chip num">' + Math.min(st.quest, D.QUESTS.length) + ' / ' + D.QUESTS.length + '</span></div><ol class="quest-list">' + qs + '</ol></div>'
    );
  };
  FIRMA.einstellungen = () => {
    const sw = (id, act, on, title, sub) =>
      '<button class="switch-row" type="button" role="switch" id="' + id + '" data-act="' + act + '" aria-checked="' + !!on + '"><span class="sw" aria-hidden="true"></span><span class="sw-txt"><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span></button>';
    const themes = [
      ['system', 'Wie Gerät'],
      ['light', 'Hell'],
      ['dark', 'Dunkel'],
    ];
    return (
      '<div class="card"><div class="card-h"><h3 class="card-t">Einstellungen</h3></div>' +
      sw('set-sound', 'setSound', settings.sound, 'Sound', 'Kleine Pieps-Geräusche bei Aktionen.') +
      sw('set-vibrate', 'setVibrate', settings.vibrate, 'Vibration', 'Kurzes Brummen bei wichtigen Momenten (wenn dein Gerät das kann).') +
      '<p class="small"><b>Aussehen</b></p><div class="seg" role="radiogroup" aria-label="Farbschema">' +
      themes.map(([v, l]) => '<button class="seg-btn" type="button" role="radio" data-act="theme" data-v="' + v + '" id="theme-' + v + '" aria-checked="' + (settings.theme === v) + '" aria-selected="' + (settings.theme === v) + '">' + l + '</button>').join('') +
      '</div></div>' +
      '<div class="card"><div class="card-h"><h3 class="card-t">Spielstand</h3></div>' +
      '<p class="small muted">Dein Spiel wird automatisch auf diesem Gerät gespeichert. Mit dem Spielstand-Code nimmst du es auf ein anderes Gerät mit.</p>' +
      (ui.exportCode
        ? '<label class="small" for="export-code"><b>Dein Code</b></label><textarea class="field code-field" id="export-code" readonly rows="3">' + esc(ui.exportCode) + '</textarea>' +
          '<button class="btn btn-block" type="button" data-act="copySave">' + ICON.copy + ' Code kopieren</button>'
        : '<button class="btn btn-block" type="button" data-act="exportSave">Spielstand-Code erstellen</button>') +
      '<label class="small" for="import-code"><b>Code einfügen</b></label><textarea class="field code-field" id="import-code" rows="3" placeholder="Code hier einfügen…"></textarea>' +
      '<button class="btn btn-block" type="button" data-act="importSave" data-confirm="Aktuelles Spiel ersetzen?">Spielstand laden</button></div>' +
      '<div class="card"><div class="card-h"><h3 class="card-t">' + ICON.cloud + ' Cloud</h3><span class="chip" data-t="cloudSt"></span></div>' +
      '<p class="small" data-t="cloudTxt"></p>' +
      (P.cloud.available() ? '<button class="btn btn-block" type="button" data-act="cloudSave">Jetzt in die Cloud speichern</button>' : '') + '</div>' +
      '<div class="card"><div class="card-h"><h3 class="card-t">Neues Spiel</h3></div><p class="small muted">Fängt ganz von vorne an, in Tante Teras Garage. Dein jetziger Spielstand ist dann weg.</p>' +
      '<button class="btn btn-bad btn-block" type="button" data-act="newGame" data-confirm="Wirklich alles löschen? Nochmal tippen!">Neues Spiel starten</button></div>' +
      '<div class="card about"><div class="card-h"><h3 class="card-t">Über KI-Garage</h3></div>' +
      '<p class="small">Ein Spiel über Chatbots, Server und faire Preise: Dein Abo läuft nur, wenn die Leute es wirklich gut finden.</p>' +
      '<p class="small muted">Alle Firmen, Personen und Zahlen sind ausgedacht. Läuft komplett im Browser, ohne Werbung und ohne Tracking. Schriften: Bricolage Grotesque, Figtree, JetBrains Mono, VT323 (Google Fonts).</p></div>'
    );
  };
  function newsHTML() {
    return st.news.length
      ? '<ul class="news-list">' + st.news.slice(0, 30).map((n) => '<li><span class="news-ico" aria-hidden="true">' + esc(n.icon || '•') + '</span><span>' + esc(n.text) + '<small class="muted"> · ' + ago(n.day) + '</small></span></li>').join('') + '</ul>'
      : '<p class="muted small">Noch nichts passiert.</p>';
  }
  function firmaBinds() {
    const histKey = () => st.history.length + ':' + st.day;
    const map = {
      fVal: () => money(d.valuation),
      fValSub: () => '×' + U.fmtDec(d.multiple || 0, 1) + ' Jahresumsatz',
      fEq: () => pct(st.equity),
      fWealth: () => '= ' + money(d.wealth),
      fCash: () => money(st.cash),
      fCashS: () => (st.cash < 0 ? 'bad' : 'ok'),
      fProf: () => U.fmtDelta(d.profitMonthly, money),
      fProfS: () => (d.profitMonthly >= 0 ? 'good' : 'bad'),
      fRev: () => money(d.revenueMonthly),
      fCost: () => money(d.costMonthly),
      fInv: () => money(st.invested || 0),
      lgU: () => num(d.users),
      lgS: () => num(d.subs),
      lgC: () => money(st.cash),
      chUsers: (el) => {
        const k = histKey();
        if (el._k === k) return;
        el._k = k;
        const h = st.history;
        lineChart(
          el,
          [
            { name: 'Nutzer', cls: 'c1', vals: h.map((x) => x.u) },
            { name: 'Abos', cls: 'c2', vals: h.map((x) => x.s) },
          ],
          { label: 'Nutzer und Abos der letzten ' + h.length + ' Tage', x0: h.length ? 'Tag ' + h[0].d : '', x1: h.length ? 'Tag ' + h[h.length - 1].d : '', xLabel: (i) => 'Tag ' + h[i].d }
        );
      },
      chCash: (el) => {
        const k = histKey();
        if (el._k === k) return;
        el._k = k;
        const h = st.history;
        lineChart(el, [{ name: 'Kontostand', cls: 'c2', vals: h.map((x) => x.c) }], {
          money: true,
          label: 'Kontostand der letzten ' + h.length + ' Tage',
          x0: h.length ? 'Tag ' + h[0].d : '',
          x1: h.length ? 'Tag ' + h[h.length - 1].d : '',
          xLabel: (i) => 'Tag ' + h[i].d,
        });
      },
      chMonths: (el) => {
        const k = String(st.months.length);
        if (el._k === k) return;
        el._k = k;
        barChart(el, st.months);
      },
      news: (el) => {
        const f = st.news[0];
        const k = st.news.length + ':' + (f ? f.day + f.text : '') + ':' + Math.floor(st.day / 3);
        if (el._k === k) return;
        el._k = k;
        el.innerHTML = newsHTML();
      },
      supPct: () => pct(d.supportRatio),
      supS: () => (d.supportRatio >= 0.95 ? 'good' : d.supportRatio >= 0.7 ? 'warn' : 'bad'),
      supW: () => d.supportRatio * 100,
      supTxt: () => 'Dein Support schafft ' + num(d.supportCap) + ' Nutzer, du hast ' + num(d.users) + '.' + (d.supportRatio < 0.95 ? ' Stell mehr Support ein, sonst werden die Leute sauer.' : ' Alles im Griff.'),
      salTot: () => money(d.costSalaries) + '/Monat',
      mkExp: () => U.fmtDec(d.expect, 0) + ' (du: ' + U.fmtDec(d.quality, 0) + ')',
      wS: () => (st.world ? 'done' : has(D.WORLD.reqFeature) && d.users >= D.WORLD.reqUsers && st.cash >= D.WORLD.cost ? 'ok' : 'poor'),
      wReqF: () => (has(D.WORLD.reqFeature) ? 'good' : 'bad'),
      wReqU: () => (d.users >= D.WORLD.reqUsers ? 'good' : 'bad'),
      cloudSt: () => (P.cloud.available() ? P.cloud.status : 'aus'),
      cloudTxt: () =>
        P.cloud.available()
          ? 'Dein Spielstand wird jede Minute in deinem claude.ai-Konto gesichert.' + (P.cloud.lastSavedAt ? ' Zuletzt: ' + new Date(P.cloud.lastSavedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.' : '')
          : 'Cloud-Speichern gibt es hier nicht. Dein Spiel wird auf diesem Gerät gespeichert.',
    };
    D.CAMPAIGNS.forEach((c) => {
      const status = () => E.campaignStatus(st, c.id);
      map['cst-' + c.id] = () => {
        const s = status();
        if (s.running) {
          const run = st.campaigns.find((x) => x.id === c.id);
          return '▶ Läuft noch ' + U.fmtDays(run ? run.left : 0);
        }
        return s.ok ? 'Bereit' : s.reason || '';
      };
      map['cstS-' + c.id] = () => {
        const s = status();
        return s.running ? 'run' : s.ok ? 'ok' : 'no';
      };
      map['cb-' + c.id] = () => {
        const s = status();
        return s.running ? 'busy' : s.ok ? 'ok' : 'poor';
      };
    });
    D.TEAM.forEach((r) => (map['tm-' + r.id] = () => String(st.team[r.id] || 0)));
    SEGS.forEach((s) => {
      map['awW-' + s.id] = () => Math.min(100, st.seg[s.id].aware * 100 * 4);
      map['awT-' + s.id] = () => pct(st.seg[s.id].aware, st.seg[s.id].aware < 0.1 ? 1 : 0);
      map['mkU-' + s.id] = () => num(d.seg[s.id].users) + ' Nutzer';
      map['mkP-' + s.id] = () => num(d.seg[s.id].pool);
      map['mkA-' + s.id] = () => pct(st.seg[s.id].aware, st.seg[s.id].aware < 0.1 ? 1 : 0);
      map['mkS-' + s.id] = () => pct(d.seg[s.id].shareYou);
      map['mkL-' + s.id] = () => (d.seg[s.id].users >= 1 ? Math.round(d.seg[s.id].sat) + ' %' : '–');
    });
    D.COMPETITORS.forEach((c) => {
      const mx = () => Math.max(d.quality, d.compQuality[c.id], 1) * 1.15;
      map['cmT-' + c.id] = () => (100 * d.compQuality[c.id]) / mx();
      map['cmY-' + c.id] = () => (100 * d.quality) / mx();
      map['cmTq-' + c.id] = () => 'IQ ' + U.fmtDec(d.compQuality[c.id], 0);
      map['cmYq-' + c.id] = () => 'IQ ' + U.fmtDec(d.quality, 0);
    });
    return map;
  }
  ACT.campaign = (b) => {
    const r = act('campaign', b.dataset.id);
    if (r.ok) okFx(r.msg, 'buy');
  };
  ACT.world = () => {
    const r = act('expandWorld');
    if (r.ok) {
      celebrate('big');
      toast({ icon: '🌍', title: r.msg, kind: 'good' });
    }
  };
  ACT.hire = (b) => {
    const r = act('hire', b.dataset.id);
    if (r.ok) okFx(r.msg, 'buy');
  };
  ACT.fire = (b) => {
    const r = act('fire', b.dataset.id);
    if (r.ok) toast({ title: r.msg, kind: 'info' });
  };
  ACT.setSound = () => {
    settings.sound = !settings.sound;
    saveSettings();
    applySettings();
    if (settings.sound) {
      P.sfx.unlock();
      sfx('tap');
    }
    rebuild('firma');
  };
  ACT.setVibrate = () => {
    settings.vibrate = !settings.vibrate;
    saveSettings();
    buzz(20);
    rebuild('firma');
  };
  ACT.theme = (b) => {
    settings.theme = b.dataset.v;
    saveSettings();
    applySettings();
    sfx('tap');
    rebuild('firma');
  };
  function encodeSave(json) {
    try {
      const bytes = new TextEncoder().encode(json);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return 'KIG1.' + btoa(bin);
    } catch (e) {
      return json;
    }
  }
  function decodeSave(code) {
    const s = String(code || '').trim();
    if (!s) return null;
    if (s.charAt(0) === '{') return s;
    const compact = s.replace(/\s+/g, '');
    const b64 = compact.indexOf('KIG1.') === 0 ? compact.slice(5) : compact;
    try {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    } catch (e) {
      return null;
    }
  }
  ACT.exportSave = () => {
    if (!host || !host.exportSave) return;
    ui.exportCode = encodeSave(host.exportSave());
    sfx('tap');
    rebuild('firma');
  };
  ACT.copySave = () => {
    P.copy(ui.exportCode).then((ok) => toast({ title: ok ? 'Code kopiert! Gut aufheben.' : 'Kopieren ging nicht. Markier den Code und kopier ihn selbst.', kind: ok ? 'good' : 'bad' }));
  };
  ACT.importSave = () => {
    const ta = $('#import-code');
    const json = decodeSave(ta ? ta.value : '');
    const r = json && host && host.importSave ? host.importSave(json) : { ok: false };
    if (!r.ok) {
      sfx('error');
      toast({ title: 'Der Code passt nicht. Hast du ihn ganz kopiert?', kind: 'bad' });
    }
  };
  ACT.cloudSave = () => {
    if (host && host.cloudSave) host.cloudSave(true);
    toast({ title: 'Wird in die Cloud gespeichert…', kind: 'info' });
  };
  ACT.newGame = () => {
    if (host && host.saveNow) host.saveNow();
    UI.showSetup({ fromGame: true });
  };

  // ================================================================== Meldungen der Engine
  function pulse(el) {
    if (!el || P.reducedMotion()) return;
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
    setTimeout(() => el.classList.remove('pulse'), 900);
  }
  function slowDown() {
    if (st.speed > 1) {
      E.act.setSpeed(st, 1);
      toast({ title: 'Tempo auf 1× gedrosselt', text: 'Damit du in Ruhe reagieren kannst.', kind: 'info' });
    }
  }
  function handleNote(n) {
    switch (n.type) {
      case 'research':
        toast({ icon: n.icon, title: n.title, text: n.text, kind: 'good' });
        celebrate('medium');
        botSay({ reason: 'research', feature: n.feature });
        break;
      case 'level':
        toast({ icon: n.icon || '🧠', title: n.title, text: n.text, kind: 'ai' });
        celebrate('big');
        botSay({ reason: 'level', newModel: true });
        break;
      case 'quest':
        toast({ icon: n.icon || '🎯', title: n.title, text: n.text, kind: 'quest' });
        celebrate('small');
        pulse(questEl);
        break;
      case 'achievement':
        toast({ icon: n.icon, title: n.title, text: n.text, kind: 'achievement' });
        sfx('notify');
        buzz(15);
        break;
      case 'month':
        toast({ icon: n.icon || '📅', title: n.title, text: n.text, kind: 'info', ms: 4200 });
        sfx('notify');
        break;
      case 'zeugnis':
        openZeugnisSheet(n.zeugnis);
        break;
      case 'event':
        sfx('notify');
        buzz(40);
        openEventSheet();
        break;
      case 'warn':
        toast({ icon: n.icon, title: n.title, text: n.text, kind: 'warn', action: n.tab ? { label: 'Ansehen', fn: () => switchTab(n.tab) } : null });
        sfx('error');
        buzz(60);
        slowDown();
        break;
      case 'bad':
        toast({ icon: n.icon, title: n.title, text: n.text, kind: 'bad' });
        sfx('error');
        buzz(40);
        if (/dispo|pleite/i.test(n.title || '')) slowDown();
        break;
      case 'good':
        toast({ icon: n.icon, title: n.title, text: n.text, kind: 'good' });
        sfx('coin');
        break;
      case 'ending':
        openEndingSheet();
        break;
      default:
        if (n.title) toast({ icon: n.icon, title: n.title, text: n.text, kind: 'info' });
    }
  }
  UI.notes = function (notes) {
    if (!notes || !notes.length || !st) return;
    notes.forEach((n) => {
      try {
        handleNote(n);
      } catch (e) {
        console.error(e);
      }
    });
  };

  // ================================================================== Ereignisse, Zeugnis, Ende
  function checkPending() {
    if (st.ended) {
      if (!sheetCur || sheetCur.o.kind !== 'ending') openEndingSheet();
      return;
    }
    if (st.pending.length) openEventSheet();
  }
  function openEventSheet() {
    const p = st.pending[0];
    if (!p) return;
    const key = 'event:' + p.id + ':' + p.day;
    if ((sheetCur && sheetCur.o.key === key) || sheetQ.some((q) => q.key === key)) return;
    const body =
      '<p class="ev-text">' + esc(p.text) + '</p><div class="ev-choices">' +
      p.choices
        .map(
          (c, i) =>
            '<button class="btn ev-choice" type="button" data-act="choose" data-i="' + i + '" id="ev-choice-' + i + '"' + (c.disabled ? ' aria-disabled="true"' : '') + '>' +
            '<b>' + esc(c.label) + '</b>' + (c.hint ? '<small>' + esc(c.hint) + '</small>' : '') + (c.disabled ? '<small class="bad-ink">Nicht genug Geld</small>' : '') + '</button>'
        )
        .join('') +
      '</div><p class="small muted center">Das Spiel wartet, bis du dich entschieden hast.</p>';
    openSheet({ key, kind: 'event', title: p.title, icon: p.icon, body, decision: true, prio: 3, pause: true, cls: 'sheet-event' });
  }
  ACT.choose = (b) => {
    if (!st.pending.length) {
      closeSheet();
      return;
    }
    if (b.getAttribute('aria-disabled') === 'true') {
      sfx('error');
      toast({ title: 'Das kannst du dir gerade nicht leisten.', kind: 'bad' });
      return;
    }
    const notes = [];
    const r = E.choose(st, +b.dataset.i, notes);
    closeSheet();
    sfx('tap');
    buzz(15);
    if (r && r.ok && !notes.length) toast({ title: '✓ ' + r.label, kind: 'info' });
    afterAction(notes);
  };
  function openZeugnisSheet(z) {
    if (!z) return;
    openSheet({
      key: 'zeugnis:' + z.year,
      title: 'Jahreszeugnis',
      icon: '📜',
      prio: 2,
      pause: true,
      cls: 'sheet-zeugnis',
      body: zeugnisHTML(z) + '<button class="btn btn-primary btn-block" type="button" data-act="closeSheet">Weiter</button>',
      onOpen: () => {
        if (z.avg <= 2.5) celebrate('big');
        else sfx('notify');
      },
    });
  }
  function perkShopHTML(pts) {
    const pd = ui.perkDraft;
    return (
      '<div class="card soft perk-shop"><div class="card-h"><h3 class="card-t">Gründer-Erfahrung</h3><span class="chip chip-ai num">' + pd.points + ' Punkte</span></div>' +
      '<p class="small">Diese Runde: +' + pts + ' ' + U.plural(pts, 'Punkt', 'Punkte') + '. Gib sie für Vorteile im nächsten Spiel aus:</p><div class="rows">' +
      D.PERKS.map((pk) => {
        const lv = pd.perks[pk.id] || 0;
        const cost = lv + 1;
        const max = lv >= pk.max;
        return (
          '<div class="row-item perk"><span class="ri-ico" aria-hidden="true">' + pk.icon + '</span><div class="ri-body"><b>' + esc(pk.name) + '</b><small>' + esc(pk.desc) + '</small>' +
          '<span class="lv" aria-label="Stufe ' + lv + ' von ' + pk.max + '">' + '●'.repeat(lv) + '○'.repeat(Math.max(0, pk.max - lv)) + '</span></div>' +
          '<button class="btn btn-sm" type="button" data-act="perk" data-id="' + pk.id + '"' + (max || pd.points < cost ? ' aria-disabled="true"' : '') + '>' + (max ? 'max.' : '+1 · ' + cost + ' P') + '</button></div>'
        );
      }).join('') +
      '</div></div>'
    );
  }
  function endingHTML(e, pts) {
    const en = st.ended;
    const tileS = (l, v) => '<div class="tile"><small>' + l + '</small><b>' + v + '</b></div>';
    return (
      '<div class="end-hero" aria-hidden="true">' + avatarSVG({ hue: st.bot.hue, idx: en.kind === 'good' || en.kind === 'chaos' ? 6 : st.model.idx, mood: en.kind === 'bankrupt' ? 'sad' : 'happy', cls: 'av-lg' }) + '</div>' +
      '<p class="lead">' + esc(String(e.text).replace(/\{bot\}/g, st.bot.name)) + '</p>' +
      '<div class="tiles tiles-4">' +
      tileS('Gespielt', U.fmtDays(en.day)) + tileS('Nutzer (Rekord)', num(st.totals.peakUsers)) + tileS('Abos (Rekord)', num(st.totals.peakSubs)) + tileS('Dein Vermögen', money(en.wealth)) +
      '</div>' + perkShopHTML(pts) +
      '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="ngPlus">Neues Spiel+ starten</button>' +
      '<p class="small muted center">' + esc(st.bot.name) + ' kommt mit – und alles, was du gelernt hast.</p>'
    );
  }
  function openEndingSheet() {
    if (!st || !st.ended) return;
    const key = 'ending:' + st.ended.kind + ':' + st.ended.day;
    if (sheetCur && sheetCur.o.key === key) return;
    const e = D.ENDINGS[st.ended.kind] || D.ENDINGS.bankrupt;
    const pts = E.prestigePoints(st);
    if (!ui.perkDraft || ui.perkDraft.key !== key) ui.perkDraft = { key, pts, points: (st.prestige.points || 0) + pts, perks: Object.assign({}, st.prestige.perks || {}) };
    if (sheetCur && sheetCur.o.decision && sheetCur.o.kind !== 'ending') closeSheet(true, true);
    openSheet({
      key,
      kind: 'ending',
      title: e.title,
      icon: e.icon,
      body: '<div class="end-box">' + endingHTML(e, pts) + '</div>',
      decision: true,
      prio: 4,
      pause: true,
      cls: 'sheet-ending',
      onOpen: () => {
        if (st.ended.kind === 'good' || st.ended.kind === 'exit') celebrate('big');
        else sfx('error');
      },
    });
  }
  ACT.perk = (b) => {
    const pd = ui.perkDraft;
    const pk = D.PERKS.find((x) => x.id === b.dataset.id);
    if (!pd || !pk) return;
    const lv = pd.perks[pk.id] || 0;
    if (lv >= pk.max || pd.points < lv + 1) {
      sfx('error');
      toast({ title: lv >= pk.max ? 'Schon auf höchster Stufe.' : 'Nicht genug Punkte.', kind: 'info' });
      return;
    }
    pd.points -= lv + 1;
    pd.perks[pk.id] = lv + 1;
    sfx('buy');
    const box = sheetCur && sheetCur.body.querySelector('.end-box');
    if (box) box.innerHTML = endingHTML(D.ENDINGS[st.ended.kind] || D.ENDINGS.bankrupt, pd.pts);
  };
  ACT.ngPlus = () => {
    const pd = ui.perkDraft || { points: 0, perks: {} };
    const prestige = { runs: (st.prestige.runs || 0) + 1, points: pd.points, perks: Object.assign({}, pd.perks) };
    const bot = st.bot;
    ui.perkDraft = null;
    if (host && host.newGame) host.newGame({ botName: bot.name, personality: bot.personality, hue: bot.hue, prestige });
  };

  // ================================================================== Offline, Cloud
  UI.showOffline = function (r) {
    if (!r || !st) return;
    const list = (r.notes || []).slice(0, 8);
    openSheet({
      key: 'offline',
      title: 'Während du weg warst',
      icon: '🌙',
      prio: 2,
      pause: true,
      body:
        '<p class="lead">' + r.days + ' ' + U.plural(r.days, 'Tag ist', 'Tage sind') + ' vergangen. ' + esc(st.bot.name) + ' hat die Stellung gehalten.</p>' +
        '<div class="kv-list">' +
        kv('Geld', U.fmtDelta(r.cash, money), r.cash >= 0 ? 'pos' : 'neg') + kv('Nutzer', U.fmtDelta(r.users, num)) + kv('Abos', U.fmtDelta(r.subs, num)) +
        kv('Neue Nutzer', num(r.newUsers)) + kv('Kündigungen', num(r.churned)) +
        '</div>' +
        (list.length ? '<ul class="news-list">' + list.map((n) => '<li><span class="news-ico" aria-hidden="true">' + esc(n.icon || '•') + '</span><span>' + esc(n.title) + '</span></li>').join('') + '</ul>' : '') +
        '<button class="btn btn-primary btn-block" type="button" data-act="closeSheet">Weiter geht\'s</button>',
    });
  };
  UI.offerCloud = function (info, onLoad) {
    if (!info) return;
    ui.cloudLoad = onLoad;
    openSheet({
      key: 'cloud-offer',
      title: 'Neuerer Spielstand',
      icon: '☁️',
      decision: true,
      prio: 2,
      pause: true,
      body:
        '<p class="lead">In deiner Cloud liegt ein neuerer Spielstand: <b>Tag ' + ((info.day || 0) + 1) + '</b>, ' + num(info.users || 0) + ' Nutzer' + (info.bot ? ' (' + esc(info.bot) + ')' : '') + '. Laden?</p>' +
        '<div class="btn-col"><button class="btn btn-primary btn-block" type="button" data-act="cloudLoad">Cloud-Spielstand laden</button>' +
        '<button class="btn btn-block" type="button" data-act="closeSheet">Hier weiterspielen</button></div>',
    });
  };
  ACT.cloudLoad = () => {
    const fn = ui.cloudLoad;
    ui.cloudLoad = null;
    closeSheet(true, true);
    if (fn) fn();
  };

  // ================================================================== Titelbild & neues Spiel
  function logoMark() {
    return (
      '<svg class="logo-mark" viewBox="0 0 48 48" aria-hidden="true"><path class="lg-house" d="M4 21 L24 6 L44 21 V43 H4 Z"/>' +
      '<rect class="lg-door" x="11" y="22" width="26" height="21" rx="2"/><path class="lg-lines" d="M11 27.5h26M11 32.5h26M11 37.5h26"/>' +
      '<circle class="lg-dot" cx="24" cy="15" r="3"/></svg>'
    );
  }
  function showScreen(html) {
    ui.screen = ui.screen || 'title';
    closeAllSheets();
    clearToasts();
    shellEl.hidden = true;
    screenEl.hidden = false;
    screenEl.innerHTML = html;
    screenEl.scrollTop = 0;
  }
  /** info: null oder {summary:{day,bot,users,subs,ended}, hue, idx} */
  UI.showTitle = function (info) {
    ui.screen = 'title';
    ui.titleInfo = info || null;
    const sm = info && info.summary;
    const hue = info && typeof info.hue === 'number' ? info.hue : D.BOT_HUES[0];
    const evo = [0, 1, 2, 3, 4, 5, 6].map((i) => '<span class="evo-step">' + avatarSVG({ hue: D.BOT_HUES[i % D.BOT_HUES.length], idx: i, mood: 'happy', cls: 'av-evo' }) + '</span>').join('');
    showScreen(
      '<div class="screen-inner title-screen">' +
        '<div class="logo">' + logoMark() + '<h1>KI-Garage</h1></div>' +
        '<p class="tagline">Bau deine eigene KI – von der Garage bis zum Superhirn</p>' +
        '<div class="title-hero">' + avatarSVG({ hue, idx: info && info.idx ? info.idx : 0, mood: 'happy', cls: 'av-hero' }) + '</div>' +
        '<div class="evo" aria-hidden="true">' + evo + '</div>' +
        '<div class="btn-col">' +
        (sm
          ? '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="titleContinue" id="btn-continue"><span class="btn-2l"><b>Weiterspielen</b><small>' + esc(sm.bot || 'Dein Bot') + ' · Tag ' + ((sm.day || 0) + 1) + ' · ' + num(sm.users || 0) + ' Nutzer</small></span></button>' +
            '<button class="btn btn-lg btn-block" type="button" data-act="titleNew" id="btn-new" data-confirm="Alter Spielstand wird ersetzt. Sicher?">Neues Spiel</button>'
          : '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="titleNew" id="btn-new">Neues Spiel</button>') +
        '</div>' +
        '<p class="small muted center">Chatbot bauen · Funktionen erforschen · Server aufrüsten · faire Abo-Preise finden</p>' +
        '</div>'
    );
  };
  ACT.titleContinue = () => {
    sfx('tap');
    if (host && host.continueGame) host.continueGame();
  };
  ACT.titleNew = () => {
    sfx('tap');
    UI.showSetup({});
  };
  function pickName(not) {
    const names = D.BOT_NAMES.filter((n) => n !== not);
    return U.fx.pick(names.length ? names : D.BOT_NAMES);
  }
  UI.showSetup = function (opts) {
    opts = opts || {};
    ui.screen = 'setup';
    ui.setup = { name: pickName(), personality: 'freundlich', hue: U.fx.pick(D.BOT_HUES), fromGame: !!opts.fromGame };
    renderSetup();
  };
  function renderSetup() {
    const s = ui.setup;
    showScreen(
      '<div class="screen-inner setup">' +
        '<div class="setup-top">' +
        '<button class="btn btn-ghost btn-sm" type="button" data-act="setupBack">← Zurück</button>' +
        '<h1>Dein Bot</h1></div>' +
        '<div class="setup-av" id="setup-av">' + avatarSVG({ hue: s.hue, idx: 0, mood: 'happy', cls: 'av-hero' }) + '</div>' +
        '<label class="lbl" for="setup-name">Wie heißt dein Bot?</label>' +
        '<div class="name-row"><input class="field" id="setup-name" maxlength="20" autocomplete="off" value="' + esc(s.name) + '">' +
        '<button class="btn btn-icon" type="button" data-act="dice" id="setup-dice" aria-label="Zufälliger Name">' + ICON.dice + '</button></div>' +
        '<p class="lbl">Persönlichkeit</p><div class="pers-grid" id="setup-pers">' +
        D.PERSONALITIES.map(
          (p) =>
            '<button class="pers' + (s.personality === p.id ? ' on' : '') + '" type="button" data-act="setupPers" data-id="' + p.id + '" id="pers-' + p.id + '" aria-pressed="' + (s.personality === p.id) + '">' +
            '<span class="pers-ico" aria-hidden="true">' + p.icon + '</span><b>' + esc(p.name) + '</b><small>' + esc(p.desc) + '</small></button>'
        ).join('') +
        '</div><p class="lbl">Farbe</p><div class="hues" id="setup-hues">' +
        D.BOT_HUES.map((h, i) => '<button class="hue" type="button" data-act="setupHue" data-v="' + h + '" id="hue-' + i + '" style="--h:' + h + '" aria-pressed="' + (s.hue === h) + '" aria-label="Farbe ' + (i + 1) + '"></button>').join('') +
        '</div><button class="btn btn-primary btn-lg btn-block" type="button" data-act="setupGo" id="setup-go">Los geht\'s!</button>' +
        '<p class="small muted center">' + esc(D.MENTOR.icon + ' ' + D.MENTOR.name) + ' leiht dir ihre Garage und ein bisschen Startgeld.</p>' +
        '</div>'
    );
  }
  function setupAvatar() {
    const box = $('#setup-av');
    if (box) box.innerHTML = avatarSVG({ hue: ui.setup.hue, idx: 0, mood: 'happy', cls: 'av-hero' });
  }
  ACT.dice = () => {
    const inp = $('#setup-name');
    const n = pickName(inp ? inp.value : '');
    if (inp) inp.value = n;
    ui.setup.name = n;
    sfx('tap');
    buzz(8);
  };
  ACT.setupPers = (b) => {
    ui.setup.personality = b.dataset.id;
    $$('#setup-pers .pers').forEach((x) => {
      const on = x.dataset.id === b.dataset.id;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', String(on));
    });
    sfx('tap');
  };
  ACT.setupHue = (b) => {
    ui.setup.hue = +b.dataset.v;
    $$('#setup-hues .hue').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    setupAvatar();
    sfx('tap');
  };
  ACT.setupBack = () => {
    sfx('tap');
    if (ui.setup && ui.setup.fromGame && st) {
      ui.screen = null;
      screenEl.hidden = true;
      screenEl.innerHTML = '';
      shellEl.hidden = false;
      UI.refresh();
      return;
    }
    UI.showTitle(ui.titleInfo);
  };
  ACT.setupGo = () => {
    const inp = $('#setup-name');
    const name = ((inp && inp.value) || '').trim().slice(0, 20) || pickName();
    const s = ui.setup;
    sfx('level');
    buzz([20, 30, 20]);
    if (host && host.newGame) host.newGame({ botName: name, personality: s.personality, hue: s.hue, prestige: st && s.fromGame ? st.prestige : undefined });
  };
  function openIntro() {
    openSheet({
      key: 'intro',
      title: D.MENTOR.name,
      icon: D.MENTOR.icon,
      decision: true,
      prio: 2,
      pause: true,
      body:
        '<div class="intro"><div class="intro-av">' + botAvatar('av-md') + '</div>' +
        '<p class="lead">„Hier ist meine Garage, ein alter Laptop und ' + money(st.cash) + ' Startgeld. Bau daraus eine KI, die die Leute lieben! Fang klein an: Schreib ' + esc(st.bot.name) + ' mal Hallo."</p></div>' +
        '<button class="btn btn-primary btn-block" type="button" data-act="introGo" id="intro-go">Los!</button>',
    });
  }
  ACT.introGo = () => {
    closeSheet();
    ui.sub.bot = 'chat';
    switchTab('bot');
    scrollChat(true);
    const chip = $('#quick .quick-chip');
    if (chip) pulse(chip);
  };

  // ================================================================== Öffentliche Schnittstelle
  UI.init = function (h) {
    host = h || {};
    applySettings();
    buildShell();
    wireGlobal();
    document.addEventListener('pointermove', chartPoint);
    document.addEventListener('pointerdown', chartPoint);
    document.addEventListener('pointerleave', chartLeave, true);
  };
  UI.setState = function (s, opts) {
    opts = opts || {};
    st = s;
    d = E.derive(st);
    ui.gen++;
    Object.assign(ui, { replies: 0, card: null, cardBusy: false, lastResult: null, draft: {}, pv: {}, exportCode: '', unread: false, perkDraft: null, bailoutHintDay: null, chatDraft: '', dragging: null, screen: null, thoughtAt: 0 });
    chatLogEl = null;
    closeAllSheets();
    clearToasts();
    screenEl.hidden = true;
    screenEl.innerHTML = '';
    shellEl.hidden = false;
    uiFlags();
    TAB_IDS.forEach((id) => {
      TABS[id].built = false;
      TABS[id].lastSig = null;
      panels[id].innerHTML = '';
    });
    ui.lastTabs = Object.assign({}, E.tabs(st, d));
    const want = opts.fresh ? 'bot' : opts.tab;
    const tab = want && ui.lastTabs[want] ? want : 'bot';
    if (opts.fresh) ui.sub.bot = 'chat';
    ui.tab = null;
    switchTab(tab, { silent: true });
    placeToasts();
    if (!st.chat.log.length) botSay({ reason: 'start' });
    ui.unread = false;
    UI.refresh();
    if (opts.fresh) openIntro();
  };
  UI.isPaused = function () {
    return !st || ui.paused || !!ui.screen || !!(sheetCur && sheetCur.o.pause) || sheetQ.some((q) => q.pause);
  };
  UI.getTab = () => ui.tab || 'bot';
  UI.screenOpen = () => !!ui.screen;
  UI.toast = toast;
  UI.error = function () {
    toast({ icon: '🔧', title: 'Ups, da hat was geklemmt.', text: 'Das Spiel läuft weiter.', kind: 'bad' });
  };
  UI.state = () => st;
  UI.avatarSVG = avatarSVG;

  K.ui = UI;
})((globalThis.KIT = globalThis.KIT || {}));
