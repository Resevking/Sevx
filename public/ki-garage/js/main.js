/* KI-Garage · main.js
   Start, Spielschleife, Speichern, Fortschritt während der Abwesenheit, Live-Update im
   claude.ai-Viewer und eine Fehlerfalle, die statt eines leeren Bildschirms einen
   freundlichen Hinweis zeigt.

   Speichern
   - Lokal alle 5 s und beim Verlassen, aber nur, wenn sich wirklich etwas geändert hat.
   - Jede laufende Kopie (Fenster, Tab, installierte App, Gerät) hat eine eigene Kennung.
     Neben dem Spielstand liegt ein kleiner Meta-Eintrag {instance, savedAt, paused}.
     Vor jedem Schreiben wird nachgesehen, ob inzwischen eine andere Kopie gespeichert
     hat. Dann speichert diese Kopie nicht mehr, hält an und bietet „Hier weiterspielen“
     an (lädt den neuesten Stand und übernimmt). Das 'storage'-Ereignis meldet das sofort.
   - Cloud (claude.ai db): erst schreiben, wenn die Start-Prüfung fertig ist. Die prüft den
     Cloud-Stand gegen den lokalen Stand VOM START (nicht gegen den laufenden). Vor jedem
     Schreiben wird das Dokument einmal gelesen; hat eine fremde Kopie seitdem geschrieben,
     wird nichts überschrieben, sondern wieder gefragt. */
(function (K) {
  'use strict';
  const E = K.engine;
  const P = K.platform;
  const D = K.data;
  const UI = K.ui;
  const SAVE_KEY = D.CONFIG.saveKey;
  const META_KEY = SAVE_KEY + '.meta';
  const OFFLINE_MIN_MS = 15 * 60 * 1000; // ab so langer Abwesenheit läuft die Zeit weiter
  const LOCAL_EVERY = 5000;
  const CLOUD_EVERY = 60000;
  const CLOUD_RETRY = 20000; // Start-Prüfung nach einem Lesefehler nochmal
  const REFRESH_EVERY = 200; // höchstens 5× pro Sekunde Zahlen aktualisieren
  const INSTANCE = newId(); // diese Kopie des Spiels

  let st = null;
  let started = false;
  let dirty = false; // lokal speichern, sobald LOCAL_EVERY um ist
  let cloudDirty = false; // seit dem letzten Cloud-Schreiben hat sich etwas geändert
  let blocked = false; // eine andere Kopie spielt weiter: hier nichts mehr speichern
  let lastT = 0;
  let lastRefresh = 0;
  let lastSave = 0;
  let lastCloud = 0;
  let hiddenAt = 0;
  let lastErrAt = 0;
  let attachN = 0; // zählt angehängte Spielstände (alte Schreibaufträge erkennen)

  const local = {
    ok: null, // null = noch nicht versucht · true · false (z. B. privater Modus)
    warned: false,
    body: null, // zuletzt gespeicherter/geladener Inhalt ohne Zeitstempel
    at: 0, // dessen savedAt
    paused: false, // Pause im zuletzt geschriebenen Meta-Eintrag
    seen: null, // {meta, at}: was im Speicher stand, als wir geladen oder geschrieben haben
  };
  const cloud = {
    ready: false, // Plattform hat gesagt, ob es die Cloud gibt
    phase: 'wait', // 'wait' (Prüfung läuft) · 'ok' (schreiben erlaubt) · 'offer' (Spieler entscheidet) · 'off'
    base: null, // lokaler Stand beim Start: {savedAt, sum}
    known: {}, // Kopie → savedAt: Cloud-Stände bis hierhin kennen wir (eigene, übernommene, abgelehnte)
    body: null, // Inhalt, der nach unserem Wissen in der Cloud liegt
    busy: null, // laufender Schreibvorgang
    again: false,
    checking: false,
    tries: 0,
    offer: null, // angebotenes Dokument
    offerWhy: 'boot',
  };

  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  function newId() {
    try {
      const c = globalThis.crypto;
      if (c && c.getRandomValues) {
        const a = new Uint32Array(2);
        c.getRandomValues(a);
        return a[0].toString(36) + a[1].toString(36);
      }
    } catch (e) {
      /* egal */
    }
    return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  }

  // ------------------------------------------------------------------ Spielstand-Text
  /** savedAt eines gespeicherten Textes (ohne alles zu parsen). */
  function savedAtOf(s) {
    if (typeof s !== 'string') return 0;
    const i = s.lastIndexOf('"savedAt":');
    return i < 0 ? 0 : parseInt(s.slice(i + 10, i + 30), 10) || 0;
  }
  /** Derselbe Text ohne Zeitstempel: so sieht man, ob sich wirklich etwas geändert hat. */
  function bodyOf(s) {
    if (typeof s !== 'string') return null;
    const i = s.lastIndexOf('"savedAt":');
    if (i < 0) return s;
    let j = i + 10;
    while (j < s.length && '0123456789.-+eE'.indexOf(s.charAt(j)) >= 0) j++;
    return s.slice(0, i) + '"savedAt":0' + s.slice(j);
  }
  function withAt(body, at) {
    const i = body.lastIndexOf('"savedAt":0');
    return i < 0 ? body : body.slice(0, i) + '"savedAt":' + at + body.slice(i + 11);
  }
  /** Aktueller Stand ohne Zeitstempel. Lässt st.savedAt unverändert. */
  function snapshot() {
    const prev = st.savedAt;
    try {
      return bodyOf(E.serialize(st));
    } finally {
      st.savedAt = prev;
    }
  }
  function parse(raw) {
    if (!raw) return null;
    try {
      return E.deserialize(raw);
    } catch (e) {
      console.warn('[KI-Garage] Spielstand nicht lesbar', e);
      return null;
    }
  }
  function loadLocal() {
    return parse(P.local.get(SAVE_KEY));
  }
  const manualPause = () => !!(UI.isManualPause && UI.isManualPause());

  // ------------------------------------------------------------------ Lokal speichern
  function readMeta() {
    const raw = P.local.get(META_KEY);
    if (!raw) return null;
    try {
      const m = JSON.parse(raw);
      return m && typeof m === 'object' && typeof m.instance === 'string' ? { instance: m.instance, savedAt: +m.savedAt || 0, paused: !!m.paused } : null;
    } catch (e) {
      return null;
    }
  }
  /** Hat eine andere Kopie gespeichert, seit diese geladen oder zuletzt geschrieben hat? */
  function foreignWrite() {
    const seen = local.seen || { meta: null, at: 0 };
    const m = readMeta();
    if (m && m.instance !== INSTANCE && !(seen.meta && m.instance === seen.meta.instance && m.savedAt === seen.meta.savedAt)) return m;
    const at = savedAtOf(P.local.get(SAVE_KEY)); // auch Schreiber ohne Meta-Eintrag erkennen
    if (at && at !== seen.at) return m || { instance: null, savedAt: at };
    return null;
  }
  /** Merkt sich, was gerade im Speicher steht (nach dem Laden). */
  function adopt(raw, meta) {
    const at = savedAtOf(raw);
    local.body = bodyOf(raw);
    local.at = at;
    local.paused = !!(meta && meta.savedAt === at && meta.paused);
    local.seen = { meta: meta || null, at };
  }
  function writeLocal(body, at, paused, metaOnly) {
    // Meta zuerst: andere Fenster sehen den Wechsel sofort.
    const prevMeta = P.local.get(META_KEY);
    let ok = P.local.set(META_KEY, JSON.stringify({ v: 1, instance: INSTANCE, savedAt: at, day: st.day, paused: !!paused }));
    if (ok && !metaOnly) {
      ok = P.local.set(SAVE_KEY, withAt(body, at));
      if (!ok) {
        if (prevMeta) P.local.set(META_KEY, prevMeta);
        else P.local.remove(META_KEY);
      }
    }
    return ok;
  }
  function noteStorage(ok) {
    local.ok = ok;
    if (!ok && !local.warned) {
      local.warned = true; // z. B. privater Modus: einmal freundlich Bescheid sagen
      if (UI.storageFailed) UI.storageFailed();
    }
  }
  /**
   * Speichert lokal, wenn sich etwas geändert hat (Inhalt oder Pause).
   * opts.claim: diese Kopie übernimmt – ohne Prüfung, Meta-Eintrag wird auf jeden Fall geschrieben.
   * Gibt den aktuellen Inhalt (ohne Zeitstempel) zurück oder null.
   */
  function saveLocal(opts) {
    opts = opts || {};
    if (!st || blocked) return null;
    if (!opts.claim) {
      const other = foreignWrite();
      if (other) {
        block();
        return null;
      }
    }
    let body;
    try {
      body = snapshot();
    } catch (e) {
      console.error('[KI-Garage] Speichern fehlgeschlagen', e);
      return null;
    }
    dirty = false;
    lastSave = now();
    const paused = manualPause();
    const same = body === local.body;
    if (same && paused === local.paused && !opts.claim) return body; // nichts Neues: nicht schreiben
    const at = same && local.at ? local.at : Date.now();
    const ok = writeLocal(body, at, paused, same && !!local.at);
    noteStorage(ok);
    if (ok) {
      if (!same) cloudDirty = true;
      local.body = body;
      local.at = at;
      local.paused = paused;
      local.seen = { meta: { instance: INSTANCE, savedAt: at }, at };
      st.savedAt = at;
    }
    return body;
  }

  // ------------------------------------------------------------------ Eine andere Kopie spielt weiter
  function block() {
    if (blocked || !st) return;
    blocked = true;
    dirty = false;
    cloudDirty = false;
    UI.showElsewhere(takeOver);
  }
  /** „Hier weiterspielen“: neuesten Stand laden und übernehmen. */
  function takeOver() {
    const raw = P.local.get(SAVE_KEY);
    const meta = readMeta();
    const s = parse(raw);
    blocked = false;
    if (meta) cloud.known[meta.instance] = Math.max(cloud.known[meta.instance] || 0, meta.savedAt);
    // Die Cloud gegen den übernommenen Stand neu prüfen (schreibt bis dahin nichts).
    if (cloud.phase !== 'off') {
      cloud.phase = 'wait';
      cloud.offer = null;
      cloud.tries = 0;
      cloud.base = s ? { savedAt: savedAtOf(raw), sum: E.summary(s) } : cloud.base;
    }
    if (s) {
      adopt(raw, meta);
      const wasPaused = local.paused;
      const away = local.at ? Date.now() - local.at : 0;
      attach(s, { tab: UI.getTab() });
      catchUp(away, wasPaused);
    } else {
      // Nichts Lesbares da: mit dem eigenen Stand weitermachen.
      local.seen = { meta, at: savedAtOf(raw) };
      attach(st, { tab: UI.getTab() });
    }
    if (cloud.ready) checkCloud();
  }

  // ------------------------------------------------------------------ Cloud
  function cloudAllowed() {
    return !!st && !blocked && cloud.phase === 'ok' && P.cloud.available();
  }
  function absorb(doc) {
    const k = doc.instance || '?';
    cloud.known[k] = Math.max(cloud.known[k] || 0, doc.savedAt || 0);
  }
  function knownDoc(doc) {
    if (doc.instance === INSTANCE) return true;
    const k = cloud.known[doc.instance || '?'];
    return k !== undefined && doc.savedAt <= k;
  }
  /** Ist der Cloud-Stand neuer als der lokale Stand vom Start (und wirklich ein anderer)? */
  function cloudNewer(doc) {
    if (knownDoc(doc)) return false;
    const b = cloud.base;
    if (!b) return true;
    if (doc.savedAt <= b.savedAt + 10000) return false;
    const s = doc.summary || {};
    return !(s.day === b.sum.day && s.bot === b.sum.bot && Math.round(+s.users || 0) === Math.round(+b.sum.users || 0));
  }
  /** Prüft direkt vor dem Schreiben das frisch gelesene Dokument. */
  function cloudRemoteOk(remote, n) {
    if (blocked || cloud.phase !== 'ok' || n !== attachN) return false; // inzwischen gesperrt oder anderer Stand
    if (!remote || knownDoc(remote)) return true;
    if (cloud.body !== null && bodyOf(remote.data) === cloud.body) {
      absorb(remote); // gleicher Inhalt, nur neu gestempelt
      return true;
    }
    cloud.phase = 'offer';
    showCloudOffer(remote, 'conflict');
    return false;
  }
  /** Schreibt in die Cloud, wenn sich der Inhalt seit dem letzten Cloud-Stand geändert hat.
      Speichert vorher lokal, damit der lokale Stand nie älter ist als der in der Cloud. */
  function saveCloud() {
    if (!cloudAllowed()) return Promise.resolve('off');
    if (cloud.busy) {
      cloud.again = true;
      return cloud.busy;
    }
    const body = saveLocal();
    if (!body || !cloudAllowed()) return Promise.resolve(blocked ? 'blocked' : 'off');
    cloudDirty = false;
    if (body === cloud.body) return Promise.resolve('same');
    const at = body === local.body && local.at ? local.at : Date.now();
    let payload;
    try {
      payload = { savedAt: at, summary: E.summary(st), data: withAt(body, at), instance: INSTANCE };
    } catch (e) {
      return Promise.resolve('error');
    }
    lastCloud = now();
    const n = attachN;
    const run = P.cloud
      .save(payload, { check: (remote) => cloudRemoteOk(remote, n) })
      .then(
        (res) => {
          if (res === true) {
            if (n === attachN) cloud.body = body;
          } else if (res !== 'conflict' || cloud.phase === 'ok') cloudDirty = true; // später nochmal
          return res;
        },
        () => {
          cloudDirty = true;
          return false;
        }
      )
      .then((res) => {
        cloud.busy = null;
        if (cloud.again) {
          cloud.again = false;
          if (cloudAllowed()) saveCloud();
        }
        return res;
      });
    cloud.busy = run;
    return run;
  }
  function showCloudOffer(doc, why) {
    cloud.offer = doc;
    cloud.offerWhy = why;
    const info = Object.assign({}, doc.summary || {}, { reason: why, hasLocal: !!st || !!cloud.base });
    UI.offerCloud(info, () => cloudLoad(doc), () => cloudKeep(doc));
  }
  function cloudLoad(doc) {
    const s = parse(doc.data);
    if (!s) {
      UI.toast({ title: 'Der Cloud-Spielstand ist leider kaputt.', kind: 'bad' });
      cloudKeep(doc);
      return;
    }
    absorb(doc);
    cloud.offer = null;
    cloud.phase = 'ok';
    attach(s, {});
    try {
      cloud.body = snapshot(); // genau dieser Stand liegt in der Cloud
    } catch (e) {
      cloud.body = bodyOf(doc.data);
    }
    UI.toast({ icon: '☁️', title: 'Cloud-Spielstand geladen.', kind: 'good' });
  }
  function cloudKeep(doc) {
    absorb(doc);
    cloud.offer = null;
    cloud.phase = 'ok';
    cloud.body = bodyOf(doc.data); // dort liegt der andere Stand – unserer wird gleich geschrieben
    if (st) saveCloud();
  }
  /** Start-Prüfung: Cloud gegen den lokalen Stand vom Start vergleichen. Bis sie fertig ist,
      wird nichts in die Cloud geschrieben. */
  function checkCloud() {
    if (cloud.phase !== 'wait' || cloud.checking) return;
    if (!P.cloud.available()) {
      cloud.phase = 'off';
      return;
    }
    cloud.checking = true;
    P.cloud.read().then((r) => {
      cloud.checking = false;
      if (cloud.phase !== 'wait') return;
      if (!r.ok) {
        if (!P.cloud.available()) cloud.phase = 'off';
        else if (++cloud.tries < 6) setTimeout(checkCloud, CLOUD_RETRY);
        return;
      }
      const doc = r.doc;
      if (doc && cloudNewer(doc)) {
        cloud.phase = 'offer';
        showCloudOffer(doc, 'boot');
        return;
      }
      if (doc) absorb(doc);
      cloud.body = doc ? bodyOf(doc.data) : null;
      cloud.phase = 'ok';
      if (st) saveCloud();
    });
  }

  // ------------------------------------------------------------------ Spielstand an die Oberfläche hängen
  /** Diese Kopie übernimmt den Stand s (schreibt ihn bzw. den Meta-Eintrag sofort). */
  function attach(s, opts) {
    st = s;
    attachN++;
    lastT = 0;
    blocked = false;
    UI.setState(st, opts || {});
    saveLocal({ claim: true });
    dirty = false;
    // Eine offene Cloud-Frage, die beim Umschalten verschwunden ist, wieder stellen.
    if (cloud.phase === 'offer' && cloud.offer) showCloudOffer(cloud.offer, cloud.offerWhy);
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
  /** Fortschritt nach langer Abwesenheit – aber nicht, wenn das Spiel pausiert war. */
  function catchUp(away, wasPaused) {
    if (!(away >= OFFLINE_MIN_MS)) return;
    if (wasPaused) {
      if (UI.pausedAway) UI.pausedAway(manualPause());
      return;
    }
    applyOffline(away);
  }
  function titleInfo(saved) {
    return saved ? { summary: E.summary(saved), hue: saved.bot.hue, idx: saved.model.idx } : null;
  }
  const host = {
    newGame(opts) {
      attach(E.newGame(opts || {}), { fresh: true });
      saveCloud();
    },
    continueGame() {
      const raw = P.local.get(SAVE_KEY);
      const s = parse(raw);
      if (!s) {
        UI.showSetup({});
        return;
      }
      adopt(raw, readMeta());
      const wasPaused = local.paused;
      const away = local.at ? Date.now() - local.at : 0;
      attach(s, {});
      catchUp(away, wasPaused);
    },
    importSave(json) {
      const s = parse(json);
      if (!s) return { ok: false };
      attach(s, {});
      UI.toast({ icon: '💾', title: 'Spielstand geladen!', kind: 'good' });
      return { ok: true };
    },
    exportSave() {
      if (!st) return '';
      const prev = st.savedAt;
      try {
        return E.serialize(st);
      } finally {
        st.savedAt = prev;
      }
    },
    saveNow() {
      saveLocal();
    },
    /** Manuell in die Cloud. Ergebnis (Promise): true · 'same' · 'wait' · 'offer' · 'off' · 'blocked' · false */
    cloudSave() {
      if (!P.cloud.available()) return Promise.resolve('off');
      if (blocked) return Promise.resolve('blocked');
      if (cloud.phase === 'wait') {
        if (cloud.ready) checkCloud();
        return Promise.resolve('wait');
      }
      if (cloud.phase === 'offer') return Promise.resolve('offer');
      return saveCloud();
    },
    markDirty() {
      dirty = true;
    },
    /** Für die Einstellungen: wie es ums Speichern steht. */
    saveStatus() {
      return {
        local: local.ok, // null (noch nicht versucht) · true · false
        blocked,
        cloud: P.cloud.available() ? cloud.phase : 'off', // 'wait' · 'ok' · 'offer' · 'off'
        cloudStatus: P.cloud.status,
        cloudSavedAt: P.cloud.lastSavedAt,
      };
    },
    /** Gründer-Erfahrung aus dem gespeicherten Spiel (für „Neues Spiel“ auf dem Titelbild).
        War das Spiel schon zu Ende, kommen die verdienten Punkte und die Runde dazu. */
    savedPrestige() {
      const s = loadLocal();
      if (!s || !s.prestige || typeof s.prestige !== 'object') return null;
      const p = s.prestige;
      if (!s.ended) return p;
      let pts = 0;
      try {
        pts = E.prestigePoints(s) || 0;
      } catch (e) {
        pts = 0;
      }
      return { runs: (+p.runs || 0) + 1, points: (+p.points || 0) + pts, perks: p.perks };
    },
  };

  // ------------------------------------------------------------------ Spielschleife
  function loop(t) {
    requestAnimationFrame(loop);
    const n = typeof t === 'number' ? t : now();
    const dt = lastT ? Math.min(0.25, Math.max(0, (n - lastT) / 1000)) : 0;
    lastT = n;
    if (!st) return;
    try {
      if (!blocked && !UI.isPaused()) {
        const r = E.advance(st, dt);
        if (r.days > 0) dirty = true;
        if (r.notes && r.notes.length) UI.notes(r.notes);
      }
      UI.frame();
      if (n - lastRefresh >= REFRESH_EVERY) {
        lastRefresh = n;
        UI.refresh();
      }
      if (blocked) return;
      if (manualPause() !== local.paused) dirty = true; // Pause merken (wichtig für die Rückkehr)
      if (dirty && n - lastSave >= LOCAL_EVERY) saveLocal();
      if (cloudDirty && n - lastCloud >= CLOUD_EVERY && cloudAllowed()) saveCloud();
    } catch (e) {
      reportError(e);
    }
  }

  // ------------------------------------------------------------------ App weg / wieder da
  function onHide() {
    if (!st) return;
    if (!hiddenAt) hiddenAt = Date.now();
    if (blocked) return;
    // visibilitychange und pagehide kommen beim Schließen beide: der zweite Aufruf findet
    // nichts Neues mehr und schreibt nichts.
    if (cloudAllowed()) saveCloud();
    else saveLocal();
  }
  function onShow() {
    lastT = 0; // Zeit im Hintergrund nicht als Frame-Zeit zählen
    if (cloud.ready && cloud.phase === 'wait' && !cloud.checking) {
      cloud.tries = 0;
      checkCloud();
    }
    if (!st || !hiddenAt) return;
    const away = Date.now() - hiddenAt;
    hiddenAt = 0;
    if (blocked) return;
    if (foreignWrite()) {
      block(); // jemand anderes hat inzwischen gespeichert (z. B. ohne storage-Ereignis)
      return;
    }
    if (away >= OFFLINE_MIN_MS && !UI.screenOpen()) catchUp(away, manualPause());
  }
  function onStorage(ev) {
    if (!ev || (ev.key !== null && ev.key !== SAVE_KEY && ev.key !== META_KEY)) return;
    if (st) {
      if (!blocked && foreignWrite()) block();
    } else if (UI.titleInfo) UI.titleInfo(titleInfo(loadLocal()));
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
    // Lokalen Stand merken, BEVOR irgendetwas geladen oder gespeichert wird (für die Cloud-Prüfung).
    const bootRaw = P.local.get(SAVE_KEY);
    const bootMeta = readMeta();
    const saved = parse(bootRaw);
    if (saved) {
      const at = savedAtOf(bootRaw);
      cloud.base = { savedAt: at, sum: E.summary(saved) };
      if (bootMeta && bootMeta.savedAt === at) cloud.known[bootMeta.instance] = at; // eigene frühere Cloud-Stände
    }
    try {
      P.init();
    } catch (e) {
      console.warn('[KI-Garage] Plattform-Start', e);
    }
    UI.init(host);
    installErrorTrap();
    // Gesperrte Kopie (anderes Fenster spielt) gibt keinen veralteten Stand an die neue Version weiter.
    P.hot.snapshot(() => (st && !blocked ? { save: host.exportSave(), tab: UI.getTab(), ui: { tab: UI.getTab(), paused: manualPause() } } : {}));
    window.addEventListener('pointerdown', () => P.sfx.unlock(), { capture: true, once: true });
    window.addEventListener('keydown', () => P.sfx.unlock(), { capture: true, once: true });
    document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? onHide() : onShow()));
    window.addEventListener('pagehide', onHide);
    window.addEventListener('storage', onStorage);
    // Fenster verliert den Fokus (z. B. Klick ins andere Fenster daneben): neuesten Stand sichern,
    // damit „Hier weiterspielen“ dort wirklich alles bekommt. Ohne Änderung wird nichts geschrieben.
    window.addEventListener('blur', () => {
      if (st && !blocked) saveLocal();
    });

    let restored = null;
    if (hotData.save) restored = parse(hotData.save);
    if (restored) {
      local.seen = { meta: bootMeta, at: savedAtOf(bootRaw) };
      attach(restored, { tab: hotData.tab || (hotData.ui && hotData.ui.tab), paused: !!(hotData.ui && hotData.ui.paused) });
    } else UI.showTitle(titleInfo(saved));
    if (P.cloudReady && P.cloudReady.then)
      P.cloudReady
        .then((ok) => {
          cloud.ready = true;
          if (ok) checkCloud();
          else cloud.phase = 'off';
        })
        .catch(() => {
          cloud.ready = true;
          cloud.phase = 'off';
        });
    else cloud.phase = 'off';
    requestAnimationFrame(loop);
  }

  K.main = { host };
  P.hot.boot(start);
})((globalThis.KIT = globalThis.KIT || {}));
