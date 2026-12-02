/* KI-Garage · main.js
   Start, Spielschleife, Speichern (lokal alle 5 s + Cloud jede Minute), Fortschritt
   während der Abwesenheit, Live-Update im claude.ai-Viewer und eine Fehlerfalle,
   die statt eines leeren Bildschirms einen freundlichen Hinweis zeigt. */
(function (K) {
  'use strict';
  const E = K.engine;
  const P = K.platform;
  const D = K.data;
  const UI = K.ui;
  const SAVE_KEY = D.CONFIG.saveKey;
  const OFFLINE_MIN_MS = 15 * 60 * 1000; // ab so langer Abwesenheit läuft die Zeit weiter
  const LOCAL_EVERY = 5000;
  const CLOUD_EVERY = 60000;
  const REFRESH_EVERY = 200; // höchstens 5× pro Sekunde Zahlen aktualisieren

  let st = null;
  let started = false;
  let dirty = false;
  let cloudDirty = false;
  let lastT = 0;
  let lastRefresh = 0;
  let lastSave = 0;
  let lastCloud = 0;
  let hiddenAt = 0;
  let lastErrAt = 0;
  let warnedStorage = false;

  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  // ------------------------------------------------------------------ Speichern
  function loadLocal() {
    const raw = P.local.get(SAVE_KEY);
    if (!raw) return null;
    try {
      return E.deserialize(raw);
    } catch (e) {
      console.warn('[KI-Garage] Spielstand nicht lesbar', e);
      return null;
    }
  }
  function saveLocal() {
    if (!st) return null;
    let s;
    try {
      s = E.serialize(st);
    } catch (e) {
      console.error('[KI-Garage] Speichern fehlgeschlagen', e);
      return null;
    }
    if (!P.local.set(SAVE_KEY, s) && !warnedStorage) {
      warnedStorage = true; // z. B. privater Modus: einmal freundlich Bescheid sagen
      UI.toast({ icon: '💾', title: 'Speichern klappt hier gerade nicht.', text: 'Nimm dir in den Einstellungen einen Spielstand-Code mit.', kind: 'warn' });
    }
    dirty = false;
    cloudDirty = true;
    lastSave = now();
    return s;
  }
  function saveCloud(force, str) {
    if (!st || !P.cloud.available()) return;
    if (!force && !cloudDirty) return;
    let data = str;
    try {
      data = data || E.serialize(st);
    } catch (e) {
      return;
    }
    cloudDirty = false;
    lastCloud = now();
    P.cloud.save({ savedAt: st.savedAt || Date.now(), summary: E.summary(st), data });
  }

  // ------------------------------------------------------------------ Spielstand an die Oberfläche hängen
  function attach(s, opts) {
    st = s;
    lastT = 0;
    UI.setState(st, opts || {});
    dirty = true;
  }
  function applyOffline(ms) {
    if (!st) return;
    let r = null;
    try {
      r = E.offline(st, ms);
    } catch (e) {
      console.error('[KI-Garage] Offline-Fortschritt', e);
    }
    if (r) {
      UI.showOffline(r);
      saveLocal();
      UI.refresh();
    }
  }
  const host = {
    newGame(opts) {
      attach(E.newGame(opts || {}), { fresh: true });
      const s = saveLocal();
      saveCloud(true, s);
    },
    continueGame() {
      const s = loadLocal();
      if (!s) {
        UI.showSetup({});
        return;
      }
      const away = s.savedAt ? Date.now() - s.savedAt : 0;
      attach(s, {});
      if (away >= OFFLINE_MIN_MS) applyOffline(away);
    },
    importSave(json) {
      const s = E.deserialize(json);
      if (!s) return { ok: false };
      attach(s, {});
      saveLocal();
      UI.toast({ icon: '💾', title: 'Spielstand geladen!', kind: 'good' });
      return { ok: true };
    },
    exportSave() {
      return st ? E.serialize(st) : '';
    },
    saveNow() {
      saveLocal();
    },
    cloudSave() {
      const s = saveLocal();
      saveCloud(true, s);
    },
    markDirty() {
      dirty = true;
    },
  };

  // ------------------------------------------------------------------ Cloud: neueren Stand anbieten
  function checkCloud(ok) {
    if (!ok) return;
    P.cloud.load().then((c) => {
      if (!c || typeof c.data !== 'string') return;
      const local = st || loadLocal();
      const localAt = local ? local.savedAt || 0 : 0;
      const localDay = local ? local.day : -1;
      const sum = c.summary || {};
      if (c.savedAt > localAt + 10000 && sum.day !== localDay) {
        UI.offerCloud(sum, () => {
          const s = E.deserialize(c.data);
          if (!s) {
            UI.toast({ title: 'Der Cloud-Spielstand ist leider kaputt.', kind: 'bad' });
            return;
          }
          attach(s, {});
          saveLocal();
          UI.toast({ icon: '☁️', title: 'Cloud-Spielstand geladen.', kind: 'good' });
        });
      }
    });
  }

  // ------------------------------------------------------------------ Spielschleife
  function loop(t) {
    requestAnimationFrame(loop);
    const n = typeof t === 'number' ? t : now();
    const dt = lastT ? Math.min(0.25, Math.max(0, (n - lastT) / 1000)) : 0;
    lastT = n;
    if (!st) return;
    try {
      if (!UI.isPaused()) {
        const r = E.advance(st, dt);
        if (r.days > 0) dirty = true;
        if (r.notes && r.notes.length) UI.notes(r.notes);
      }
      UI.frame();
      if (n - lastRefresh >= REFRESH_EVERY) {
        lastRefresh = n;
        UI.refresh();
      }
      if (dirty && n - lastSave >= LOCAL_EVERY) saveLocal();
      if (cloudDirty && n - lastCloud >= CLOUD_EVERY) saveCloud(false);
    } catch (e) {
      reportError(e);
    }
  }

  // ------------------------------------------------------------------ App weg / wieder da
  function onHide() {
    if (!st) return;
    hiddenAt = Date.now();
    const s = saveLocal();
    saveCloud(true, s);
  }
  function onShow() {
    lastT = 0; // Zeit im Hintergrund nicht als Frame-Zeit zählen
    if (!st || !hiddenAt) return;
    const away = Date.now() - hiddenAt;
    hiddenAt = 0;
    if (away >= OFFLINE_MIN_MS && !UI.screenOpen()) applyOffline(away);
  }

  // ------------------------------------------------------------------ Fehlerfalle
  function reportError(e) {
    try {
      console.error('[KI-Garage]', e);
    } catch (x) {
      /* egal */
    }
    const t = Date.now();
    if (t - lastErrAt > 4000) {
      lastErrAt = t;
      try {
        UI.error();
      } catch (x) {
        /* egal */
      }
    }
  }
  function installErrorTrap() {
    window.addEventListener('error', (ev) => {
      if (ev && ev.error) reportError(ev.error);
    });
    window.addEventListener('unhandledrejection', (ev) => reportError(ev && ev.reason));
  }

  // ------------------------------------------------------------------ Start
  function start(hotData) {
    if (started) return;
    started = true;
    hotData = hotData || {};
    try {
      P.init();
    } catch (e) {
      console.warn('[KI-Garage] Plattform-Start', e);
    }
    UI.init(host);
    installErrorTrap();
    P.hot.snapshot(() => (st ? { save: E.serialize(st), tab: UI.getTab(), ui: { tab: UI.getTab() } } : {}));
    window.addEventListener('pointerdown', () => P.sfx.unlock(), { capture: true, once: true });
    window.addEventListener('keydown', () => P.sfx.unlock(), { capture: true, once: true });
    document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? onHide() : onShow()));
    window.addEventListener('pagehide', onHide);

    let restored = null;
    if (hotData.save) {
      try {
        restored = E.deserialize(hotData.save);
      } catch (e) {
        restored = null;
      }
    }
    if (restored) attach(restored, { tab: hotData.tab || (hotData.ui && hotData.ui.tab) });
    else {
      const saved = loadLocal();
      UI.showTitle(saved ? { summary: E.summary(saved), hue: saved.bot.hue, idx: saved.model.idx } : null);
    }
    if (P.cloudReady && P.cloudReady.then) P.cloudReady.then(checkCloud).catch(() => {});
    requestAnimationFrame(loop);
  }

  K.main = { host };
  P.hot.boot(start);
})((globalThis.KIT = globalThis.KIT || {}));
