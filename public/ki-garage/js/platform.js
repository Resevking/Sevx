/* KI-Garage · platform.js
   Alles, was von der Umgebung abhängt: Speichern (lokal + Cloud), Sprachausgabe,
   Spracheingabe, echte KI-Antworten, Vibration, Zwischenablage, Soundeffekte.
   Funktioniert als normale Webseite mit Browser-Fallbacks und schaltet auf
   claude.ai (Artifact) zusätzliche Fähigkeiten frei, sobald sie verfügbar sind. */
(function (K) {
  'use strict';
  const P = {};
  const W = typeof window !== 'undefined' ? window : null;
  const claude = W && W.claude && typeof W.claude.use === 'function' ? W.claude : null;

  P.inViewer = !!claude;
  P.caps = { db: null, user: null, sample: null, tts: null, dictation: null };
  P.userId = null;

  const listeners = [];
  /** fn(what) wird aufgerufen, wenn sich Fähigkeiten ändern ('caps', 'speech', 'dictation', 'ai', 'cloud'). */
  P.onChange = function (fn) {
    listeners.push(fn);
    return () => {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  };
  function emit(what) {
    listeners.slice().forEach((fn) => {
      try {
        fn(what);
      } catch (e) {
        console.error(e);
      }
    });
  }

  // ---------------------------------------------------------------- Init
  let initPromise = null;
  let cloudReadyResolve;
  P.cloudReady = new Promise((r) => (cloudReadyResolve = r));

  P.init = function () {
    if (initPromise) return initPromise;
    if (!claude) {
      cloudReadyResolve(false);
      initPromise = Promise.resolve(P);
      return initPromise;
    }
    const use = (name) => {
      try {
        return Promise.resolve(claude.use(name)).catch(() => null);
      } catch (e) {
        return Promise.resolve(null);
      }
    };
    const dbUser = Promise.all([use('db'), use('user')]).then(async ([db, user]) => {
      P.caps.db = db || null;
      P.caps.user = user || null;
      if (user) {
        try {
          P.userId = (await user.id()) || null;
        } catch (e) {
          P.userId = null;
        }
      }
      if (P.cloud.available() && P.cloud.status === 'aus') P.cloud.status = 'bereit';
      cloudReadyResolve(P.cloud.available());
      emit('cloud');
    });
    const others = ['sample', 'tts', 'dictation'].map((n) =>
      use(n).then((ns) => {
        P.caps[n] = ns || null;
        if (n === 'tts' && ns) wireTts(ns);
        if (n === 'dictation' && ns) wireDictation(ns);
        emit(n === 'sample' ? 'ai' : n === 'tts' ? 'speech' : 'dictation');
      })
    );
    initPromise = Promise.all([dbUser].concat(others)).then(() => {
      emit('caps');
      return P;
    });
    return initPromise;
  };

  // ---------------------------------------------------------------- Lokaler Speicher
  P.local = {
    get(key) {
      try {
        return W && W.localStorage ? W.localStorage.getItem(key) : null;
      } catch (e) {
        return null;
      }
    },
    set(key, val) {
      try {
        if (!W || !W.localStorage) return false;
        W.localStorage.setItem(key, val);
        return true;
      } catch (e) {
        return false;
      }
    },
    remove(key) {
      try {
        if (W && W.localStorage) W.localStorage.removeItem(key);
      } catch (e) {
        /* egal */
      }
    },
  };

  // ---------------------------------------------------------------- Cloud-Speicher (claude.ai db)
  // Ein Dokument pro Spieler unter data/users/<id>/save (privat, auch vor dem Besitzer).
  // Schreibregel der Plattform: immer nur ein Schreibvorgang gleichzeitig, nur bei Änderungen.
  // Das Dokument: {v, savedAt, summary, data, instance}. `instance` ist die Kennung der
  // Spiel-Kopie (Fenster/Gerät), die zuletzt geschrieben hat.
  let cloudDisabled = false;
  let cloudInFlight = null;
  let cloudNext = null;
  const CLOUD_MAX = 240 * 1024;

  function cloudDoc(snap) {
    if (!snap || !snap.exists) return null;
    const d = snap.data();
    if (!d || typeof d.data !== 'string') return null;
    return {
      savedAt: +d.savedAt || 0,
      summary: d.summary && typeof d.summary === 'object' ? d.summary : null,
      data: d.data,
      instance: typeof d.instance === 'string' ? d.instance : null,
    };
  }

  P.cloud = {
    available() {
      return !cloudDisabled && !!(P.caps.db && P.userId);
    },
    status: 'aus', // 'aus' | 'bereit' | 'speichert' | 'gespeichert' | 'fehler'
    lastSavedAt: 0,
    ref() {
      return P.caps.db.doc('data/users/' + P.userId + '/save');
    },
    /** Liest das Dokument einmal: {ok:true, doc} (doc = {savedAt, summary, data, instance} oder null,
        wenn es keins gibt) bzw. {ok:false, code} bei einem Lesefehler. Wirft nie. */
    async read() {
      if (!P.cloud.available()) return { ok: false, code: 'unavailable' };
      try {
        const doc = cloudDoc(await P.cloud.ref().get());
        if (P.cloud.status === 'fehler') {
          P.cloud.status = P.cloud.lastSavedAt ? 'gespeichert' : 'bereit'; // erreichbar: alter Fehler ist vorbei
          emit('cloud');
        }
        return { ok: true, doc };
      } catch (e) {
        handleCloudError(e);
        return { ok: false, code: (e && e.code) || 'unavailable' };
      }
    },
    /** Liest den Cloud-Spielstand: {savedAt, summary, data, instance} oder null (auch bei Fehlern). */
    async load() {
      const r = await P.cloud.read();
      return r.ok ? r.doc : null;
    },
    /**
     * Speichert (zusammengefasst, max. ein Schreibvorgang gleichzeitig).
     * payload: {savedAt, summary, data, instance}
     * opts.check(remote): wird direkt vor dem Schreiben mit dem frisch gelesenen Dokument
     *   (oder null) aufgerufen – genau ein Lesevorgang pro Schreibvorgang. Gibt sie false
     *   zurück, wird nicht geschrieben.
     * Ergebnis: true (geschrieben) · false (Fehler) · 'conflict' (check sagte nein)
     */
    save(payload, opts) {
      if (!P.cloud.available()) return Promise.resolve(false);
      if (!payload || typeof payload.data !== 'string' || payload.data.length > CLOUD_MAX) return Promise.resolve(false);
      const job = { p: payload, check: opts && typeof opts.check === 'function' ? opts.check : null };
      if (cloudInFlight) {
        cloudNext = job;
        return cloudInFlight;
      }
      const run = (j) => {
        const p = j.p;
        const ref = P.cloud.ref();
        P.cloud.status = 'speichert';
        emit('cloud');
        const before = j.check ? ref.get().then((snap) => (j.check(cloudDoc(snap)) ? true : 'conflict')) : Promise.resolve(true);
        return before
          .then((go) => {
            if (go !== true) return go;
            const body = { v: 1, savedAt: p.savedAt, summary: p.summary || {}, data: p.data };
            if (p.instance) body.instance = String(p.instance);
            return ref.set(body).then(() => {
              P.cloud.lastSavedAt = p.savedAt;
              return true;
            });
          })
          .catch((e) => {
            handleCloudError(e);
            return false;
          })
          .then((res) => {
            if (res === true) P.cloud.status = 'gespeichert';
            else if (res === 'conflict' && P.cloud.status === 'speichert') P.cloud.status = P.cloud.lastSavedAt ? 'gespeichert' : 'bereit';
            emit('cloud');
            const n = cloudNext;
            cloudNext = null; // nie einen veralteten Stand später nachschreiben
            if (n && P.cloud.available()) {
              cloudInFlight = run(n);
              return cloudInFlight.then(() => res);
            }
            cloudInFlight = null;
            return res;
          });
      };
      cloudInFlight = run(job);
      return cloudInFlight;
    },
  };
  function handleCloudError(e) {
    const code = e && e.code;
    P.cloud.status = 'fehler';
    // Endgültige Fehler: Cloud für diesen Besuch abschalten, lokal weiterspeichern.
    if (['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'transform_error'].includes(code)) {
      cloudDisabled = true;
      P.cloud.status = 'aus';
    }
    emit('cloud');
  }

  // ---------------------------------------------------------------- Sprachausgabe
  let ttsDisabled = false;
  let speechState = 'idle';
  function setSpeechState(s) {
    if (speechState !== s) {
      speechState = s;
      emit('speech');
    }
  }
  function wireTts(tts) {
    try {
      tts.onState(({ state, reason }) => {
        setSpeechState(state === 'idle' ? 'idle' : 'speaking');
        if (state === 'idle' && (reason === 'not_granted' || reason === 'unavailable')) {
          ttsDisabled = true;
          emit('speech');
        }
      });
    } catch (e) {
      /* ältere Plattform */
    }
  }
  const TTS_VOICES = ['buttery', 'airy', 'glassy', 'rounded'];

  P.speech = {
    available() {
      if (ttsDisabled) return false;
      if (P.caps.tts) return true;
      return !!(W && W.speechSynthesis && W.SpeechSynthesisUtterance);
    },
    state() {
      return speechState;
    },
    /** opts: {voice: 0..3, pitch: 0.5..1.5 (nur Browserstimme), rate} */
    speak(text, opts) {
      opts = opts || {};
      text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 1900);
      if (!text || !P.speech.available()) return Promise.resolve(false);
      if (P.caps.tts) {
        setSpeechState('speaking');
        return P.caps.tts
          .speak(text, { language: 'de', voice: TTS_VOICES[(opts.voice || 0) % 4], rate: opts.rate || 1 })
          .then(() => true)
          .catch((e) => {
            const code = e && e.code;
            // Wenn der Mensch Vorlesen ausgeschaltet hat: nicht auf andere Weise vorlesen.
            if (code === 'not_granted' || code === 'unavailable') {
              ttsDisabled = true;
              emit('speech');
            }
            setSpeechState('idle');
            return false;
          });
      }
      return new Promise((resolve) => {
        try {
          const synth = W.speechSynthesis;
          synth.cancel();
          const u = new W.SpeechSynthesisUtterance(text);
          u.lang = 'de-DE';
          const voices = synth.getVoices ? synth.getVoices() : [];
          const de = voices.filter((v) => /^de/i.test(v.lang));
          if (de.length) u.voice = de[(opts.voice || 0) % de.length];
          u.pitch = opts.pitch || 1;
          u.rate = opts.rate || 1;
          u.onend = () => {
            setSpeechState('idle');
            resolve(true);
          };
          u.onerror = () => {
            setSpeechState('idle');
            resolve(false);
          };
          setSpeechState('speaking');
          synth.speak(u);
        } catch (e) {
          setSpeechState('idle');
          resolve(false);
        }
      });
    },
    stop() {
      try {
        if (P.caps.tts) P.caps.tts.stop().catch(() => {});
        else if (W && W.speechSynthesis) W.speechSynthesis.cancel();
      } catch (e) {
        /* egal */
      }
      setSpeechState('idle');
    },
  };

  // ---------------------------------------------------------------- Spracheingabe
  let dictDisabled = false;
  let dictHandlers = null;
  let dictState = 'idle';
  let browserRec = null;
  function setDictState(s) {
    if (dictState !== s) {
      dictState = s;
      emit('dictation');
    }
  }
  function wireDictation(d) {
    try {
      d.onPartial(({ text }) => dictHandlers && dictHandlers.onPartial && dictHandlers.onPartial(text));
      d.onFinal(({ text }) => dictHandlers && dictHandlers.onFinal && dictHandlers.onFinal(text));
      d.onState(({ state, reason }) => {
        setDictState(state === 'idle' ? 'idle' : 'listening');
        if (state === 'idle' && (reason === 'not_granted' || reason === 'unavailable')) {
          dictDisabled = true;
          emit('dictation');
        }
      });
    } catch (e) {
      /* ältere Plattform */
    }
  }
  const BrowserSR = W && (W.SpeechRecognition || W.webkitSpeechRecognition);

  P.dictation = {
    available() {
      if (dictDisabled) return false;
      if (P.caps.dictation) return true;
      // Im eingebetteten Viewer verweigert der Browser das Mikrofon.
      return !!BrowserSR && !P.inViewer;
    },
    state() {
      return dictState;
    },
    /** MUSS direkt im Klick-Handler aufgerufen werden (ohne await davor). */
    start(handlers) {
      dictHandlers = handlers || {};
      if (P.caps.dictation) {
        setDictState('listening');
        return P.caps.dictation.start().catch((e) => {
          const code = e && e.code;
          if (code === 'not_granted' || code === 'unavailable') dictDisabled = true;
          setDictState('idle');
          if (dictHandlers.onError) dictHandlers.onError(code || 'fehler');
          emit('dictation');
        });
      }
      if (!BrowserSR) return Promise.resolve();
      try {
        const rec = new BrowserSR();
        browserRec = rec;
        rec.lang = 'de-DE';
        rec.interimResults = true;
        rec.continuous = false;
        rec.onresult = (ev) => {
          let interim = '';
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            const r = ev.results[i];
            if (r.isFinal) dictHandlers.onFinal && dictHandlers.onFinal(r[0].transcript);
            else interim += r[0].transcript;
          }
          if (dictHandlers.onPartial) dictHandlers.onPartial(interim);
        };
        rec.onerror = (ev) => {
          if (ev && (ev.error === 'not-allowed' || ev.error === 'service-not-allowed')) {
            dictDisabled = true;
            emit('dictation');
          }
          if (dictHandlers.onError) dictHandlers.onError(ev && ev.error);
        };
        rec.onend = () => {
          browserRec = null;
          setDictState('idle');
        };
        setDictState('listening');
        rec.start();
      } catch (e) {
        setDictState('idle');
      }
      return Promise.resolve();
    },
    stop() {
      try {
        if (P.caps.dictation) return P.caps.dictation.stop().catch(() => {});
        if (browserRec) browserRec.stop();
      } catch (e) {
        /* egal */
      }
      setDictState('idle');
      return Promise.resolve();
    },
  };

  // ---------------------------------------------------------------- Echte KI (claude.ai sample)
  let aiDisabled = false;
  P.ai = {
    available() {
      return !!P.caps.sample && !aiDisabled;
    },
    /**
     * turns: [{role:'user'|'assistant', content}] beginnend und endend mit 'user'.
     * opts.onText(text): bekommt beim Streamen immer die GANZE Antwort bis jetzt (String).
     *   Die Laufzeit liefert {text, delta}; ältere Varianten lieferten Strings (ganz oder Stück).
     * Gibt {ok:true,text} oder {ok:false,code,text} zurück. Wirft nie.
     */
    async chat(turns, opts) {
      opts = opts || {};
      if (!P.ai.available()) return { ok: false, code: 'unavailable' };
      let whole = '';
      const onText =
        typeof opts.onText === 'function'
          ? (u) => {
              let t = null;
              if (u && typeof u === 'object' && typeof u.text === 'string') t = u.text;
              else if (u && typeof u === 'object' && typeof u.delta === 'string') t = whole + u.delta;
              else if (typeof u === 'string') t = u.indexOf(whole) === 0 ? u : whole + u;
              if (t == null || t === whole) return;
              whole = t;
              try {
                opts.onText(whole);
              } catch (e) {
                console.error(e);
              }
            }
          : undefined;
      try {
        const r = await P.caps.sample(turns, {
          cache: false,
          modelTier: 'quick',
          onText,
          signal: opts.signal,
        });
        return { ok: true, text: r.text, truncated: !!r.truncated };
      } catch (e) {
        const code = (e && e.code) || 'upstream_error';
        if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) {
          aiDisabled = true;
          emit('ai');
        }
        return { ok: false, code, text: e && e.text };
      }
    },
  };

  // ---------------------------------------------------------------- Kleinkram
  P.vibrate = function (pattern) {
    try {
      if (W && W.navigator && typeof W.navigator.vibrate === 'function') W.navigator.vibrate(pattern);
    } catch (e) {
      /* nicht erlaubt */
    }
  };
  /** Kopiert Text. Direkt im Klick-Handler aufrufen. Gibt Promise<boolean>. */
  P.copy = function (text) {
    try {
      if (W && W.navigator && W.navigator.clipboard && W.navigator.clipboard.writeText) {
        return W.navigator.clipboard.writeText(text).then(
          () => true,
          () => false
        );
      }
    } catch (e) {
      /* nicht erlaubt */
    }
    return Promise.resolve(false);
  };
  P.reducedMotion = function () {
    try {
      return !!(W && W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  };
  P.isInstalledApp = function () {
    try {
      return !!(W && W.matchMedia && W.matchMedia('(display-mode: standalone)').matches);
    } catch (e) {
      return false;
    }
  };

  // ---------------------------------------------------------------- Live-Update im Viewer
  // Beim Neuveröffentlichen übergibt der Viewer den Spielstand an die neue Version.
  P.hot = {
    snapshot(fn) {
      try {
        const hot = W && W.claude && W.claude.hot;
        if (hot && typeof hot.snapshot === 'function') hot.snapshot(fn);
      } catch (e) {
        /* nicht im Viewer */
      }
    },
    boot(start) {
      let hot = null;
      try {
        hot = W && W.claude && W.claude.hot;
      } catch (e) {
        hot = null;
      }
      if (hot && typeof hot.ready === 'function') {
        try {
          return hot.ready(start);
        } catch (e) {
          /* weiter unten normal starten */
        }
      }
      return start((hot && hot.data) || {});
    },
  };

  // ---------------------------------------------------------------- Soundeffekte (WebAudio, erst nach erster Berührung)
  let actx = null;
  P.sfx = {
    enabled: true,
    unlock() {
      if (actx || !W) return;
      try {
        const AC = W.AudioContext || W.webkitAudioContext;
        if (AC) actx = new AC();
      } catch (e) {
        actx = null;
      }
    },
    play(name) {
      if (!P.sfx.enabled || !actx) return;
      try {
        if (actx.state === 'suspended') actx.resume();
        const recipes = {
          tap: [[660, 0.04, 'square', 0.05]],
          buy: [[523, 0.07, 'triangle', 0.12], [784, 0.09, 'triangle', 0.12]],
          coin: [[988, 0.05, 'square', 0.06], [1319, 0.12, 'square', 0.06]],
          level: [[523, 0.08, 'triangle', 0.14], [659, 0.08, 'triangle', 0.14], [784, 0.08, 'triangle', 0.14], [1047, 0.2, 'triangle', 0.14]],
          error: [[220, 0.12, 'sawtooth', 0.08], [165, 0.18, 'sawtooth', 0.08]],
          notify: [[880, 0.06, 'sine', 0.12], [1175, 0.1, 'sine', 0.12]],
          msg: [[740, 0.03, 'sine', 0.08]],
        };
        const seq = recipes[name] || recipes.tap;
        let t = actx.currentTime;
        seq.forEach(([freq, dur, type, vol]) => {
          const o = actx.createOscillator();
          const g = actx.createGain();
          o.type = type;
          o.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(vol, t);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          o.connect(g).connect(actx.destination);
          o.start(t);
          o.stop(t + dur + 0.02);
          t += dur * 0.9;
        });
      } catch (e) {
        /* Audio nicht verfügbar */
      }
    },
    /** Spielt eine kleine Melodie (für die Funktion "Musik"). notes: [[freq, dauer], ...] */
    melody(notes) {
      if (!actx) return;
      try {
        let t = actx.currentTime + 0.02;
        notes.forEach(([freq, dur]) => {
          if (freq > 0) {
            const o = actx.createOscillator();
            const g = actx.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.12, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.95);
            o.connect(g).connect(actx.destination);
            o.start(t);
            o.stop(t + dur);
          }
          t += dur;
        });
      } catch (e) {
        /* Audio nicht verfügbar */
      }
    },
  };

  K.platform = P;
})((globalThis.KIT = globalThis.KIT || {}));
