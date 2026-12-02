/* KI-Garage · engine.js
   Die Simulation. Kein DOM, nur Zahlen. Läuft im Browser und in Node.

   Kernidee der Abo-Logik:
   - Jede Zielgruppe bewertet jedes Abo: Wert (Funktionen × Qualität × Tempo × Vertrauen)
     minus Preis. Daraus entsteht per Logit-Wahl, wie viele Leute dich (statt der Konkurrenz
     oder gar nichts) wählen und welches Abo.
   - Wer ein Abo hat, sammelt Erfahrungen: Preis, Qualität, Funktionen, Tempo, Vertrauen,
     Support, Ereignisse. Daraus folgt die Zufriedenheit (0–100), die sich langsam bewegt.
   - Kündigungen hängen stark von der Zufriedenheit ab: Unter 70 steigt die Rate quadratisch.
     Zufriedene erzählen es weiter (Mundpropaganda), Unzufriedene schreiben schlechte Bewertungen.
   - Preiserhöhungen schocken Bestandskunden sofort (Zufriedenheit runter, Sofort-Kündigungen).
   Das Abo läuft also nur, wenn die Leute es gut finden. */
(function (K) {
  'use strict';
  const U = K.util;
  const D = K.data;
  const C = D.CONFIG;
  const E = {};

  const SEGS = D.SEGMENTS;
  const SEG_IDS = SEGS.map((s) => s.id);
  const SEG = U.byId(SEGS);
  const TIERS = D.TIERS;
  const TIER_IDS = TIERS.map((t) => t.id);
  const TIER = U.byId(TIERS);
  const PAID = ['plus', 'pro', 'business'];
  const FEAT = U.byId(D.FEATURES);
  const SERV = U.byId(D.SERVERS);
  const LOC = U.byId(D.LOCATIONS);
  const LOC_IDS = D.LOCATIONS.map((l) => l.id);
  const CAMP = U.byId(D.CAMPAIGNS);
  const DATASET = U.byId(D.DATASETS);
  const EVENT = U.byId(D.EVENTS);
  const PERS = U.byId(D.PERSONALITIES);
  const TEAM = U.byId(D.TEAM);
  const ACH = U.byId(D.ACHIEVEMENTS);

  E.SEG_IDS = SEG_IDS;
  E.TIER_IDS = TIER_IDS;
  E.PAID = PAID;

  // =================================================================== Neues Spiel
  /**
   * opts: { botName, personality, hue, companyName, seed, prestige: {runs, points, perks:{id:level}} }
   */
  E.newGame = function (opts) {
    opts = opts || {};
    const prestige = opts.prestige || { runs: 0, points: 0, perks: {} };
    const perk = (id) => (prestige.perks && prestige.perks[id]) || 0;
    const st = {
      v: C.saveVersion,
      rng: (opts.seed >>> 0) || U.newSeed(),
      day: 0,
      dayFrac: 0,
      speed: 1,
      company: opts.companyName || 'Garagen-KI',
      bot: {
        name: String(opts.botName || 'Bitty').slice(0, 20),
        personality: PERS[opts.personality] ? opts.personality : 'freundlich',
        hue: typeof opts.hue === 'number' ? opts.hue : 212,
      },
      model: { idx: 0, quality: C.startQuality, tune: 0, gen: 1, bornDay: 0 },
      training: null,
      research: null,
      feat: {},
      cash: C.startCash + 2000 * perk('kapital'),
      equity: 1,
      invested: 0,
      reputation: 50 + 4 * perk('ruf'),
      safetyBonus: 0,
      data: 30,
      dataSharing: false,
      dataBought: {},
      servers: { laptop: 1 },
      location: 'garage',
      cloud: 0,
      team: { dev: 0, support: 0, marketing: 0, safety: 0 },
      tiers: {},
      seg: {},
      world: false,
      campaigns: [],
      campaignReady: {},
      mods: [],
      moods: [],
      expectBoost: 0,
      comp: D.COMPETITORS.map((c) => ({ id: c.id, jump: 0 })),
      pending: [],
      eventLog: {},
      lastEventDay: 0,
      news: [],
      reviews: [],
      history: [],
      months: [],
      month: freshMonth(),
      totals: { revenue: 0, costs: 0, chats: 0, feedback: 0, priceChanges: 0, newUsers: 0, churned: 0, msgs: 0, profitMonths: 0, peakUsers: 0, peakSubs: 0, dataSharingDays: 0, minRep: 50 },
      quest: 0,
      achievements: {},
      flags: {},
      risk: {},
      pilot: null,
      overdraftDays: 0,
      chat: { log: [], memory: { name: null, likes: [], facts: {} }, feedbackDay: -1, feedbackToday: 0, realAi: false },
      cards: C.cardsStart,
      autoscale: true,
      cardStreak: 0,
      rating: 3.4,
      zeugnisse: [],
      prestige: prestige,
      perkResearch: 1 + 0.1 * perk('forscher'),
      ended: null,
      createdAt: Date.now(),
      savedAt: 0,
    };
    D.FEATURES.forEach((f) => {
      if (f.start) st.feat[f.id] = true;
    });
    TIERS.forEach((t) => {
      const feats = {};
      D.FEATURES.forEach((f) => {
        if (f.start && !f.global && (f.tiers || []).includes(t.id)) feats[f.id] = true;
      });
      st.tiers[t.id] = {
        on: t.id === 'free',
        price: t.price,
        limit: t.id === 'free' ? t.limit : 0,
        ads: false,
        feats,
        lastChange: -999,
        unlocked: !t.unlock,
      };
    });
    const awareMult = 1 + 0.3 * perk('netzwerk');
    SEGS.forEach((s) => {
      const sat = {};
      const users = {};
      TIER_IDS.forEach((t) => {
        sat[t] = 60;
        users[t] = 0;
      });
      st.seg[s.id] = { aware: s.startAware * awareMult, users, sat, ex: 0 };
    });
    // Ein paar Freunde testen den Bot von Anfang an
    st.seg.schueler.users.free = 3;
    st.seg.entwickler.users.free = 2;
    addNews(st, 'start', '👩‍🔧', 'Tante Tera leiht dir ihre Garage und 3.000 €. "Mach was Schlaues draus!"');
    return st;
  };

  function freshMonth() {
    return { revenue: 0, subRevenue: 0, adRevenue: 0, costs: 0, invest: 0, servers: 0, rent: 0, salaries: 0, energy: 0, marketing: 0, other: 0, newUsers: 0, newSubs: 0, churned: 0, churnReasons: {}, priceShock: 0 };
  }

  // =================================================================== Hilfsfunktionen
  const modelOf = (st) => D.MODELS[st.model.idx];
  const has = (st, id) => !!st.feat[id];
  E.has = has;

  function usersOf(st) {
    let free = 0;
    let subs = 0;
    SEG_IDS.forEach((s) => {
      const u = st.seg[s].users;
      free += u.free;
      PAID.forEach((t) => (subs += u[t]));
    });
    return { free, subs, total: free + subs };
  }
  E.usersOf = usersOf;

  function modMult(st, type, seg) {
    let m = 1;
    st.mods.forEach((x) => {
      if (x.type === type && x.until > st.day && (!x.seg || !seg || x.seg === seg)) m *= x.mult;
    });
    return m;
  }

  function adoption(seg, day) {
    const a = seg.adopt;
    return a.max / (1 + Math.exp(-a.k * (day - a.mid)));
  }

  E.expectation = function (st) {
    const x = D.EXPECT;
    return x.start + x.range * (1 - Math.exp(-st.day / x.tau)) + st.expectBoost;
  };

  /** Anteil der Konkurrenz, die Funktion f schon hat (0–1). */
  function marketAdoptionOfFeature(f, day) {
    if (!f.marketDay || f.marketDay >= 9999) return 0;
    return U.sigmoid((day - f.marketDay) / 60);
  }

  function slotsUsed(st) {
    let n = 0;
    Object.keys(st.servers).forEach((id) => (n += (st.servers[id] || 0) * SERV[id].slots));
    return n;
  }
  E.slotsUsed = slotsUsed;

  function safetyLevel(st) {
    let s = st.safetyBonus + st.team.safety * 5;
    D.FEATURES.forEach((f) => {
      if (f.safety && has(st, f.id)) s += f.safety;
    });
    return U.clamp(s, 0, 100);
  }

  function computeMult(st) {
    let m = 1;
    D.FEATURES.forEach((f) => {
      if (f.computeMult && has(st, f.id)) m *= f.computeMult;
    });
    return m;
  }

  function globalLoad(st) {
    let l = 0;
    D.FEATURES.forEach((f) => {
      if (f.global && f.load && has(st, f.id)) l += f.load;
    });
    return l;
  }

  function tierFeatures(st, tierId) {
    const t = st.tiers[tierId];
    return Object.keys(t.feats).filter((id) => t.feats[id] && has(st, id) && FEAT[id] && !FEAT[id].global);
  }
  E.tierFeatures = tierFeatures;

  function researchSpeed(st) {
    const devs = st.team.dev;
    return (1 + 0.15 * Math.pow(devs, 0.8)) * (st.flags.ada ? 1.4 : 1) * (st.perkResearch || 1);
  }

  function marketingMult(st) {
    return 1 + 0.12 * Math.pow(st.team.marketing, 0.8);
  }

  function supportCapacity(st) {
    let mult = 1;
    D.FEATURES.forEach((f) => {
      if (f.supportMult && has(st, f.id)) mult *= f.supportMult;
    });
    return (C.supportPerFounder + st.team.support * D.SUPPORT_PER_PERSON) * mult;
  }

  function salaries(st) {
    let s = 0;
    D.TEAM.forEach((r) => (s += st.team[r.id] * r.salary));
    if (st.flags.ada) s += 15000;
    return s;
  }

  function overdraftLimit(st, mrr) {
    return C.overdraftBase + C.overdraftRevenueMonths * (mrr || 0);
  }

  // Zufriedenheit → Kündigungsrate pro Monat
  E.churnRate = function (sat, free) {
    const h = C.satHappy;
    if (free) {
      const x = Math.max(0, (h - sat) / h);
      return 0.06 + 0.45 * x * x;
    }
    if (sat >= h) return C.churnBase * Math.max(0.35, 1 - (sat - h) / 45);
    const x = (h - sat) / h;
    return C.churnBase + C.churnMax * Math.pow(x, C.churnExp || 2);
  };

  // =================================================================== Ableitung (alles, was berechnet statt gespeichert wird)
  E.derive = function (st) {
    const d = {};
    const day = st.day;
    const model = modelOf(st);
    d.day = day;
    d.model = model;
    d.quality = st.model.quality + st.model.tune;
    d.expect = E.expectation(st);
    d.safety = safetyLevel(st);
    d.msgCost = model.msgCost * computeMult(st);
    d.computeMult = computeMult(st);
    d.gLoad = globalLoad(st);
    d.researchSpeed = researchSpeed(st);
    d.worldMult = st.world ? D.WORLD.mult : 1;

    // --- Kapazität
    let capRaw = 0;
    Object.keys(st.servers).forEach((id) => (capRaw += (st.servers[id] || 0) * SERV[id].cap));
    capRaw += st.cloud * D.CLOUD.capPerUnit;
    capRaw *= modMult(st, 'capMult');
    d.capacityRaw = capRaw;
    d.trainShare = st.training ? st.training.share : 0;
    d.capacityServe = capRaw * (1 - d.trainShare);
    d.capacityTrain = capRaw * d.trainShare;
    d.slots = LOC[st.location].slots;
    d.slotsUsed = slotsUsed(st);

    // --- Nutzer
    const uo = usersOf(st);
    d.free = uo.free;
    d.subs = uo.subs;
    d.users = uo.total;

    // --- Last je Abo (nach Priorität bedienen: Business > Pro > Plus > Free)
    const tierLoadMult = {};
    const tierMsgs = {};
    const tierLoad = {};
    TIER_IDS.forEach((t) => {
      let l = 1 + d.gLoad;
      tierFeatures(st, t).forEach((f) => (l += FEAT[f].load || 0));
      tierLoadMult[t] = l;
      let msgs = 0;
      SEGS.forEach((s) => {
        const n = st.seg[s.id].users[t];
        if (!n) return;
        let m = t === 'free' ? s.msgs.free : s.msgs.paid;
        if (t === 'free' && st.tiers.free.limit > 0) m = Math.min(m, st.tiers.free.limit);
        msgs += n * m * modMult(st, 'surge', s.id);
      });
      tierMsgs[t] = msgs;
      tierLoad[t] = msgs * d.msgCost * l;
    });
    d.tierLoadMult = tierLoadMult;
    d.tierMsgs = tierMsgs;
    d.tierLoad = tierLoad;
    d.msgsPerDay = U.sum(TIER_IDS.map((t) => tierMsgs[t]));
    d.load = U.sum(TIER_IDS.map((t) => tierLoad[t]));
    d.util = d.capacityServe > 0 ? d.load / d.capacityServe : d.load > 0 ? 99 : 0;
    // Zahlende Kunden werden zuerst bedient (Priorität). Reicht die Kapazität nicht,
    // trifft es zuerst Free-Nutzer.
    const uptime = {};
    let remaining = d.capacityServe;
    TIER_IDS.slice()
      .sort((a, b) => TIER[b].priority - TIER[a].priority)
      .forEach((t) => {
        const l = tierLoad[t];
        if (l <= 0) {
          uptime[t] = d.capacityServe > 0 ? 1 : 0;
          return;
        }
        const served = Math.min(l, Math.max(0, remaining));
        remaining -= served;
        uptime[t] = U.clamp(served / l, 0, 1);
      });
    // Über 90 % Gesamtauslastung wird es für alle zäh, für Free am stärksten.
    const strain = d.util > 0.9 ? Math.pow(0.9 / d.util, 0.6) : 1;
    const prioW = { free: 1, plus: 0.7, pro: 0.5, business: 0.35 };
    TIER_IDS.forEach((t) => (uptime[t] = U.clamp(uptime[t] * Math.pow(strain, prioW[t]), 0, 1)));
    d.uptime = uptime;
    d.uptimeAll = d.load > 0 ? U.sum(TIER_IDS.map((t) => uptime[t] * tierLoad[t])) / d.load : 1;
    d.latency = 0.6 * (1 + 3 * Math.pow(Math.max(0, d.util - 0.7), 2)) / Math.max(0.08, d.uptimeAll);
    d.servedLoad = Math.min(d.load, d.capacityServe);

    // --- Support
    d.supportCap = supportCapacity(st);
    d.supportRatio = d.users > 0 ? Math.min(1, d.supportCap / d.users) : 1;

    // --- Markt je Zielgruppe
    d.seg = {};
    const tau = C.logitTemp;
    const compPriceMult = modMult(st, 'compPrice');
    d.compQuality = {};
    D.COMPETITORS.forEach((c, i) => {
      const cj = st.comp[i] ? st.comp[i].jump : 0;
      d.compQuality[c.id] = Math.max(1, d.expect * c.q + cj);
    });
    const persAppeal = (PERS[st.bot.personality] || {}).appeal || {};
    let satW = 0;
    let satN = 0;

    SEGS.forEach((s) => {
      const ss = st.seg[s.id];
      const o = {};
      o.adoption = adoption(s, day);
      o.pool = s.size * o.adoption * d.worldMult;
      o.aware = ss.aware;
      o.expect = d.expect * s.qBar;
      // Marktnorm: so viele Funktionen erwartet man gerade
      let norm = 1;
      D.FEATURES.forEach((f) => {
        if (!f.global) norm += (f.w[s.id] || 0) * marketAdoptionOfFeature(f, day);
      });
      o.norm = norm;
      const qDiff = d.quality - o.expect;
      o.qf = U.clamp(1 + qDiff / 50, 0.25, 1.8);
      let trustBonus = 0;
      D.FEATURES.forEach((f) => {
        if (f.trust && has(st, f.id)) trustBonus += f.trust[s.id] || 0;
      });
      const privacyPenalty = st.dataSharing ? (s.id === 'firmen' ? 14 : s.id === 'alltag' ? 6 : 3) : 0;
      o.tf = U.clamp(0.75 + 0.5 * (st.reputation / 100) + trustBonus / 100 - privacyPenalty / 100, 0.4, 1.4);

      // Wert & Erlebnis je Abo
      o.tiers = {};
      const utils = [];
      TIER_IDS.forEach((t) => {
        const tt = st.tiers[t];
        if (!tt.on) return;
        let score = 1;
        let missingTop = null;
        let missingW = 0;
        const feats = tierFeatures(st, t);
        feats.forEach((f) => (score += FEAT[f].w[s.id] || 0));
        // wichtigste Funktion, die der Markt hat, dieses Abo aber nicht
        D.FEATURES.forEach((f) => {
          if (f.global || feats.includes(f.id)) return;
          const wgt = (f.w[s.id] || 0) * marketAdoptionOfFeature(f, day);
          if (wgt > missingW) {
            missingW = wgt;
            missingTop = f.id;
          }
        });
        const ff = Math.pow(score / norm, 0.6);
        const up = d.uptime[t];
        const rf = Math.pow(up, 1.5);
        let limitF = 1;
        let adsF = 1;
        if (t === 'free') {
          if (tt.limit > 0) limitF = Math.pow(Math.min(1, tt.limit / s.msgs.free), 0.6);
          if (tt.ads) adsF = D.ADS.valueMult;
        }
        const tierBonus = t === 'free' ? 1 : 1.08; // keine Limits, keine Werbung
        // Billig-Verdacht: Firmen und Devs trauen Spottpreisen nicht.
        const cheapF = t !== 'free' && tt.price < 0.25 * s.wtp && (s.id === 'firmen' || s.id === 'entwickler') ? 0.7 : 1;
        const value = s.wtp * ff * o.qf * rf * o.tf * limitF * adsF * tierBonus * cheapF;
        const price = t === 'free' ? 0 : tt.price;
        // Gratis-Bonus: Kostenloses ist psychologisch attraktiver, als es der reine Wert sagt.
        const freeBias = t === 'free' ? Math.min(C.freeBiasMax, C.freeBias * s.wtp * s.priceW) : 0;

        // Zufriedenheits-Bausteine (Punkte, 50 = neutral)
        const comps = {};
        // Zu teuer ärgert mehr, als ein Schnäppchen freut.
        const px = ((s.wtp * 1.05 - price) / (0.6 * s.wtp)) * s.priceW;
        comps.price = t === 'free' ? 4 : (px >= 0 ? 18 : 34) * Math.tanh(px);
        comps.quality = 24 * Math.tanh(qDiff / 15);
        // Wer wenig zahlt, erwartet weniger Funktionen (Free am wenigsten).
        const expectF = t === 'free' ? 0.55 : U.clamp(0.55 + (0.45 * tt.price) / s.wtp, 0.55, 1.3);
        comps.features = 22 * Math.tanh(2 * Math.log(Math.max(0.05, score / (norm * expectF))));
        const latPen = Math.max(0, d.util - 0.85) * 12;
        comps.speed = -55 * (1 - up) * s.relW - latPen * s.relW + (up >= 0.999 && d.util < 0.7 ? 4 : 0);
        comps.trust = ((st.reputation - 50) / 50) * 10 * s.trustW + trustBonus * 0.6 - privacyPenalty * s.trustW;
        comps.support = -18 * (1 - d.supportRatio);
        if (t === 'free') comps.limits = (limitF < 1 ? -14 * (1 - limitF) * 2 : 2) - (tt.ads ? D.ADS.satPenalty : 0);
        comps.fun = persAppeal[s.id] || 0;
        let moodV = 0;
        st.moods.forEach((m) => {
          if (m.until > day && (!m.seg || m.seg === s.id)) moodV += m.value;
        });
        comps.events = moodV;
        let X = 50;
        Object.keys(comps).forEach((k) => (X += comps[k]));
        X = U.clamp(X, 0, 100);
        o.tiers[t] = { value, price, util: value - price + freeBias, X, comps, ff, score, missingTop, uptime: up, limitF };
        utils.push({ k: 'you:' + t, t, u: value - price + freeBias });
      });

      // Konkurrenz-Angebote
      D.COMPETITORS.forEach((c) => {
        const qc = d.compQuality[c.id];
        const qfc = U.clamp(1 + (qc - o.expect) / 50, 0.25, 1.8);
        const focus = Math.pow(c.focus[s.id] || 1, 0.35);
        const vc = s.wtp * qfc * focus * 1.0 * 0.95;
        const pc = s.wtp * c.price * compPriceMult;
        utils.push({ k: 'comp:' + c.id, u: vc - pc });
        utils.push({ k: 'compfree:' + c.id, u: vc * 0.55 + Math.min(C.freeBiasMax, C.freeBias * s.wtp * s.priceW) });
      });
      utils.push({ k: 'none', u: 0 });

      const T = tau * s.wtp;
      const mx = Math.max.apply(null, utils.map((x) => x.u));
      let sum = 0;
      utils.forEach((x) => {
        x.e = Math.exp((x.u - mx) / T);
        sum += x.e;
      });
      o.share = {};
      let you = 0;
      utils.forEach((x) => {
        x.p = x.e / sum;
        if (x.t) {
          o.share[x.t] = x.p;
          you += x.p;
        }
      });
      o.shareYou = you;
      o.target = o.pool * o.aware * you; // Marktpotenzial (nur Anzeige)
      o.ex = ss.ex || 0;
      o.attract = Math.min(1, 2 * you);

      // Zufriedenheit (Bestand)
      let users = 0;
      let satSum = 0;
      TIER_IDS.forEach((t) => {
        const n = ss.users[t];
        users += n;
        satSum += n * ss.sat[t];
      });
      o.users = users;
      o.subs = users - ss.users.free;
      o.sat = users > 0 ? satSum / users : 60;
      satW += satSum;
      satN += users;
      d.seg[s.id] = o;
    });
    d.sat = satN > 0 ? satW / satN : 60;
    // Sterne hinken der Zufriedenheit hinterher: Die Laune von heute sind die Sterne von nächster Woche.
    d.ratingNow = 1 + (4 * d.sat) / 100;
    d.rating = U.round(U.clamp(U.safe(st.rating, 3.4), 1, 5), 1);
    d.ratingVisible = d.users >= 10 || st.reviews.length >= 3;
    // Bewertungen wirken auf Neukunden (erst ab ein paar Dutzend Nutzern sichtbar)
    const rw = U.clamp((d.users - 20) / 80, 0, 1);
    d.ratingFactor = U.lerp(1, U.clamp(Math.pow((d.rating - 1) / 4, 1.5) * 1.6, 0.04, 1.35), rw);

    // --- Geld (Monatsrate)
    let mrr = 0;
    const tierSubs = {};
    TIER_IDS.forEach((t) => {
      let n = 0;
      SEG_IDS.forEach((s) => (n += st.seg[s].users[t]));
      tierSubs[t] = n;
      if (t !== 'free') mrr += n * st.tiers[t].price;
    });
    d.tierUsers = tierSubs;
    d.mrr = mrr;
    d.adRevenue = st.tiers.free.ads && st.tiers.free.on ? d.free * D.ADS.revenuePerUserDay * 30 : 0;
    let upkeep = 0;
    Object.keys(st.servers).forEach((id) => (upkeep += (st.servers[id] || 0) * SERV[id].upkeep));
    d.costServers = upkeep;
    d.costRent = LOC[st.location].rent;
    d.costCloud = st.cloud * D.CLOUD.pricePerUnit;
    d.costSalaries = salaries(st);
    d.costEnergy = (d.servedLoad + d.capacityTrain) * C.energyPerRE * 30;
    d.costLaw = st.flags.law && d.safety < 40 ? Math.max(50, 0.05 * mrr) : 0;
    d.costMonthly = d.costServers + d.costRent + d.costCloud + d.costSalaries + d.costEnergy + d.costLaw;
    d.revenueMonthly = d.mrr + d.adRevenue;
    d.profitMonthly = d.revenueMonthly - d.costMonthly;
    d.overdraftLimit = overdraftLimit(st, d.mrr);

    // --- Firmenwert
    const last = st.months.length ? st.months[st.months.length - 1] : null;
    const prev = st.months.length > 3 ? st.months[st.months.length - 4] : null;
    const growth = last && prev && prev.users > 0 ? U.clamp(last.users / prev.users - 1, -0.5, 3) : 0;
    const multiple = U.clamp(5 + growth * 6 + (d.sat - 60) / 10, 2, 25);
    let hw = 0;
    Object.keys(st.servers).forEach((id) => (hw += (st.servers[id] || 0) * SERV[id].price * 0.4));
    d.valuation = Math.max(0, d.revenueMonthly * 12 * multiple + hw + Math.max(0, st.cash) + d.quality * d.quality * 40 + d.users * 2);
    d.multiple = multiple;
    d.wealth = d.valuation * st.equity;

    // --- Fortschritt
    d.research = st.research
      ? { id: st.research.id, progress: st.research.progress, total: st.research.total, daysLeft: Math.max(0, (st.research.total - st.research.progress) / d.researchSpeed) }
      : null;
    if (st.training) {
      const tr = st.training;
      const perDay = d.capacityTrain;
      const byCompute = perDay > 0 ? (tr.total - tr.progress) / perDay : tr.progress >= tr.total ? 0 : Infinity;
      d.trainingInfo = { idx: tr.idx, progress: tr.progress, total: tr.total, perDay, daysLeft: Math.max(byCompute, (tr.minEnd || 0) - day), share: tr.share, minEnd: tr.minEnd || 0 };
    } else d.trainingInfo = null;
    d.dataPerDay = dataPerDay(st, d);
    return d;
  };

  function dataPerDay(st, d) {
    let x = 0;
    if (st.dataSharing) x += d.msgsPerDay * D.DATA_PER_MSG;
    D.FEATURES.forEach((f) => {
      if (f.dataPerDay && has(st, f.id)) x += f.dataPerDay;
    });
    if (has(st, 'synth')) x += d.capacityRaw * 0.02 * 0.0005;
    return x;
  }

  // =================================================================== Zeit
  /**
   * Echtzeit → Spieltage. Gibt { days, notes } zurück. notes: kurze Meldungen für die UI.
   * Läuft nicht weiter, solange ein Ereignis auf eine Entscheidung wartet oder das Spiel vorbei ist.
   */
  E.advance = function (st, dtSeconds) {
    const notes = [];
    if (st.ended || st.pending.length) return { days: 0, notes };
    st.dayFrac += (Math.max(0, dtSeconds) * (st.speed || 1)) / C.secondsPerDay;
    let days = 0;
    while (st.dayFrac >= 1 && days < 8 && !st.pending.length && !st.ended) {
      st.dayFrac -= 1;
      E.tickDay(st, notes);
      days++;
    }
    if (st.dayFrac > 4) st.dayFrac = 1; // nicht aufstauen (z. B. nach Tab-Wechsel)
    return { days, notes };
  };

  /** Simuliert n Tage am Stück (für Tests). chooser(st, ev) → Index der Wahl. */
  E.simulate = function (st, days, chooser) {
    const notes = [];
    for (let i = 0; i < days && !st.ended; i++) {
      while (st.pending.length) E.choose(st, chooser ? chooser(st, st.pending[0]) : 0, notes);
      E.tickDay(st, notes);
    }
    while (st.pending.length) E.choose(st, chooser ? chooser(st, st.pending[0]) : 0, notes);
    return notes;
  };

  // =================================================================== Ein Spieltag
  E.tickDay = function (st, notes) {
    notes = notes || [];
    const d = E.derive(st);
    const day = st.day;
    const M = st.month;

    // ---------- Forschung
    if (st.research) {
      st.research.progress += d.researchSpeed;
      if (st.research.progress >= st.research.total) {
        const f = FEAT[st.research.id];
        st.research = null;
        st.feat[f.id] = true;
        (f.tiers || []).forEach((t) => {
          if (st.tiers[t]) st.tiers[t].feats[f.id] = true;
        });
        if (f.risk) st.risk[f.risk] = (st.risk[f.risk] || 0) + 1;
        addNews(st, 'research', f.icon, f.name + ' ist fertig erforscht!');
        notes.push({ type: 'research', icon: f.icon, title: f.name + ' erforscht', text: f.global ? f.desc : 'Steckt jetzt in: ' + (f.tiers || []).map((t) => TIER[t].name).join(', ') + '.', feature: f.id });
        if (f.endgame) return endGame(st, d, notes);
      }
    }

    // ---------- Training
    if (st.training) {
      const tr = st.training;
      tr.progress = Math.min(tr.total, tr.progress + d.capacityTrain);
      if (tr.progress >= tr.total && st.day + 1 >= (tr.minEnd || 0)) finishTraining(st, d, notes);
    }

    // ---------- Gewöhnung: Wer besser ist als der Markt, hebt die Erwartungen aller an.
    // Ein Vorsprung bringt viel, aber er schmilzt, wenn du nicht weiter entwickelst.
    const lead = d.quality - (d.expect - st.expectBoost);
    st.expectBoost = Math.max(0, st.expectBoost + (Math.max(0, lead) - st.expectBoost) * C.habituation);

    // ---------- Auto-Skalierung (Cloud passt sich der Last an)
    if (has(st, 'autoscale') && st.autoscale !== false) {
      const own = (d.capacityRaw / Math.max(0.01, modMult(st, 'capMult')) - st.cloud * D.CLOUD.capPerUnit) * modMult(st, 'capMult') * (1 - d.trainShare);
      const need = d.load / 0.82 - own;
      let units = need > 0 ? Math.ceil(need / (D.CLOUD.capPerUnit * (1 - d.trainShare))) : 0;
      // Budget: höchstens 40 % des Monatsumsatzes (mind. 3 Einheiten) für Cloud-Miete
      const budgetUnits = Math.max(3, Math.floor((0.4 * d.revenueMonthly) / D.CLOUD.pricePerUnit));
      if (units > budgetUnits) {
        units = budgetUnits;
        if (!st.flags.warnScale || st.day - st.flags.warnScale > 30) {
          st.flags.warnScale = st.day;
          notes.push({ type: 'warn', icon: '📈', title: 'Auto-Skalierung am Limit', text: 'Mehr Cloud wäre teurer als 40 % deines Umsatzes. Kauf eigene Server oder senk die Last.', tab: 'server' });
        }
      }
      if (units > st.cloud || d.util < 0.5) st.cloud = U.clamp(units, 0, D.CLOUD.maxUnits);
    }

    // ---------- Daten
    const dataGain = d.dataPerDay;
    st.data += dataGain;
    if (st.dataSharing) st.totals.dataSharingDays++;

    // ---------- Markt & Nutzerflüsse
    const upgradeBoost = modMult(st, 'upgradeBoost');
    SEGS.forEach((s) => {
      const ss = st.seg[s.id];
      const o = d.seg[s.id];
      const users = ss.users;
      const sat = ss.sat;

      // Zufriedenheit folgt dem Erlebnis
      TIER_IDS.forEach((t) => {
        const ot = o.tiers[t];
        if (!ot) return;
        sat[t] = U.clamp(U.approach(sat[t], ot.X, C.satSmoothing), 0, 100);
      });

      // Neue Nutzer (Trichter): Wer dich kennt, aber noch nie ausprobiert hat, probiert dich
      // mit einer gewissen Wahrscheinlichkeit aus – je attraktiver dein Angebot und je besser
      // deine Bewertungen, desto eher. Enttäuschte Ex-Nutzer kommen so schnell nicht wieder.
      const current = o.users;
      ss.ex = Math.max(0, (ss.ex || 0) * (1 - C.exReturn));
      const available = Math.max(0, o.pool * ss.aware - current - ss.ex);
      let newcomers = available * C.trialRate * o.attract * d.ratingFactor;
      // Nur ein Teil der Zielgruppe kann/will überhaupt zahlen.
      const paidNow = current - users.free;
      const payRoom = U.clamp(1 - paidNow / Math.max(1, s.payers * (current + newcomers)), 0, 1);
      if (newcomers > 0 && o.shareYou > 0) {
        let toFree = 0;
        TIER_IDS.forEach((t) => {
          if (!o.share[t] || t === 'free') return;
          const want = (newcomers * o.share[t]) / o.shareYou;
          const n = want * payRoom;
          toFree += want - n;
          users[t] += n;
          M.newUsers += n;
          st.totals.newUsers += n;
          M.newSubs += n;
        });
        TIER_IDS.forEach((t) => {
          if (t !== 'free' || (!o.share.free && !toFree)) return;
          const n = (newcomers * (o.share.free || 0)) / o.shareYou + (st.tiers.free.on ? toFree : 0);
          users[t] += n;
          M.newUsers += n;
          st.totals.newUsers += n;
        });
      }

      // Upgrades Free → Abo
      if (st.tiers.free.on && users.free > 0) {
        const pFree = o.share.free || 0;
        let pPaid = 0;
        PAID.forEach((t) => (pPaid += o.share[t] || 0));
        if (pPaid > 0) {
          const lim = st.tiers.free.limit;
          const pressure = lim > 0 ? Math.max(0, 1 - lim / s.msgs.free) : 0;
          const paidShare = (o.users - users.free) / Math.max(1, o.users);
          const room = U.clamp(1 - paidShare / s.payers, 0, 1);
          const consider = users.free * C.considerUpgrade * (1 + 2 * pressure) * upgradeBoost * room;
          PAID.forEach((t) => {
            if (!o.share[t]) return;
            // Nur wer sich mit dem Abo besser stellt als mit Free, zahlt.
            // …und wer mit Free schon unzufrieden ist, zahlt erst recht nicht.
            const gain = o.tiers[t].util - (o.tiers.free ? o.tiers.free.util : 0);
            const gate = U.sigmoid(gain / (C.upgradeGate * s.wtp)) * U.sigmoid((sat.free - 45) / 8);
            const n = Math.min(users.free, ((consider * o.share[t]) / (pFree + pPaid)) * gate);
            users.free -= n;
            users[t] += n;
            M.newSubs += n;
            // Wer wechselt, nimmt seine Laune mit
            sat[t] = users[t] > 0 ? (sat[t] * (users[t] - n) + Math.max(sat.free, 55) * n) / users[t] : sat[t];
          });
        }
      }

      // Kündigungen
      TIER_IDS.forEach((t) => {
        const n = users[t];
        if (n <= 0) return;
        const ot = o.tiers[t];
        if (!ot) {
          // Abo existiert nicht mehr: alle gehen (passiert eigentlich schon beim Abschalten)
          users[t] = 0;
          return;
        }
        const rate = E.churnRate(sat[t], t === 'free') / 30;
        const leaving = Math.min(n, n * rate);
        users[t] -= leaving;
        let gone = leaving;
        if (t !== 'free') {
          // Ein Teil steigt auf Free ab statt ganz zu gehen
          if (st.tiers.free.on && (o.tiers.free || {}).X > 35) {
            const down = leaving * 0.35;
            users.free += down;
            gone -= down;
          }
          M.churned += leaving;
          st.totals.churned += leaving;
          attributeChurn(M, ot.comps, leaving);
        }
        ss.ex += gone;
      });

      // Mundpropaganda (zufriedene Nutzer machen andere neugierig)
      let happy = 0;
      let angry = 0;
      TIER_IDS.forEach((t) => {
        happy += users[t] * Math.max(0, sat[t] - 55) / 45;
        angry += users[t] * Math.max(0, 40 - sat[t]) / 40;
      });
      const pool = Math.max(1, o.pool);
      const womPeople = happy * C.womK * s.wom;
      let aware = ss.aware + womPeople / pool;
      // Werbung
      st.campaigns.forEach((c) => {
        const b = CAMP[c.id].boost[s.id] || 0;
        if (b > 0) aware += b * (1 - aware) * marketingMult(st);
      });
      // Marketing-Team: ein bisschen Bekanntheit jeden Tag
      if (st.team.marketing > 0) aware += 0.00004 * Math.pow(st.team.marketing, 0.8) * (1 - aware);
      // Vergessen (nur wer dich kennt, aber nicht nutzt)
      const usingShare = Math.min(aware, o.users / pool);
      aware -= (aware - usingShare) * C.awareDecay;
      ss.aware = U.clamp(aware, 0, 1);
      // Wut färbt den Ruf
      if (o.users > 20) st.reputation -= (angry / Math.max(1, d.users)) * 0.25;
    });

    // ---------- Pilotkunde
    if (st.pilot) {
      st.pilot.upSum += d.uptime.business;
      st.pilot.upN++;
      if (day >= st.pilot.endDay) {
        const avg = st.pilot.upSum / Math.max(1, st.pilot.upN);
        if (avg >= 0.95 && st.tiers.business.on) {
          st.seg[st.pilot.seg].users.business += st.pilot.subs;
          st.seg[st.pilot.seg].sat.business = Math.max(st.seg[st.pilot.seg].sat.business, 70);
          addNews(st, 'pilot', '🏭', 'Pilot geschafft! ' + st.pilot.subs + ' neue Business-Abos.');
          notes.push({ type: 'good', icon: '🏭', title: 'Großkunde gewonnen', text: st.pilot.subs + ' Business-Abos auf einen Schlag.' });
        } else {
          st.reputation -= 5;
          addNews(st, 'pilot', '🏭', 'Pilot gescheitert: Die Server waren zu wackelig.');
          notes.push({ type: 'bad', icon: '🏭', title: 'Pilot gescheitert', text: 'Zu viele Ausfälle. Der Großkunde springt ab.' });
        }
        st.pilot = null;
      }
    }

    // ---------- Sterne & Ruf driften Richtung Zufriedenheit
    if (d.users >= 5) st.rating = U.clamp(U.approach(U.safe(st.rating, 3.4), d.ratingNow, 0.06), 1, 5);
    st.cards = Math.min(C.cardsMax, (st.cards || 0) + C.cardsPerDay);
    if (d.users > 30) st.reputation = U.approach(st.reputation, d.sat, 0.012);
    st.reputation = U.clamp(st.reputation, 0, 100);
    st.totals.minRep = Math.min(st.totals.minRep, st.reputation);

    // ---------- Geld (täglich anteilig)
    const d2 = E.derive(st); // nach den Flüssen neu rechnen
    const rev = d2.mrr / 30;
    const ads = d2.adRevenue / 30;
    const costs = d2.costMonthly / 30;
    let interest = 0;
    if (st.cash < 0) interest = -st.cash * 0.0006;
    st.cash += rev + ads - costs - interest;
    M.revenue += rev + ads;
    M.subRevenue += rev;
    M.adRevenue += ads;
    M.costs += costs + interest;
    M.servers += (d2.costServers + d2.costCloud) / 30;
    M.rent += d2.costRent / 30;
    M.salaries += d2.costSalaries / 30;
    M.energy += d2.costEnergy / 30;
    M.other += d2.costLaw / 30 + interest;
    st.totals.revenue += rev + ads;
    st.totals.costs += costs + interest;
    st.totals.msgs += d2.msgsPerDay;

    // Dispo & Pleite
    if (st.cash < -d2.overdraftLimit && !st._offline) {
      st.overdraftDays++;
      if (st.overdraftDays === 1) notes.push({ type: 'bad', icon: '🚨', title: 'Dispo überzogen!', text: 'Du hast ' + C.bankruptDays + ' Tage, um wieder ins Plus zu kommen. Sonst ist Schluss.' });
      if (st.overdraftDays === Math.floor(C.bankruptDays / 2)) notes.push({ type: 'bad', icon: '🚨', title: 'Noch ' + Math.ceil(C.bankruptDays / 2) + ' Tage bis zur Pleite', text: 'Kosten senken: Server verkaufen, Leute entlassen, Preise prüfen.' });
      if (st.overdraftDays >= C.bankruptDays) return endBankrupt(st, d2, notes);
    } else st.overdraftDays = 0;
    if (st.cash < 0) unlockAch(st, 'pleitegeier', notes);

    // ---------- Laufende Werbung & Effekte aufräumen
    st.campaigns.forEach((c) => c.left--);
    st.campaigns = st.campaigns.filter((c) => c.left > 0);
    st.mods = st.mods.filter((m) => m.until > day + 1);
    st.moods = st.moods.filter((m) => m.until > day + 1);
    st.comp.forEach((c) => (c.jump *= 0.998));

    // ---------- Warnungen
    if (d2.util > 1.05 && (!st.flags.warnUtil || day - st.flags.warnUtil > 20)) {
      st.flags.warnUtil = day;
      notes.push({ type: 'warn', icon: '🥵', title: 'Server überlastet', text: 'Auslastung ' + U.fmtPct(d2.util) + '. Dein Bot wird langsam, Leute werden sauer.', tab: 'server' });
    }
    if (d2.util > 1.5) unlockAch(st, 'schwitz', notes);
    if (d2.supportRatio < 0.7 && d2.users > 500 && (!st.flags.warnSupport || day - st.flags.warnSupport > 40)) {
      st.flags.warnSupport = day;
      notes.push({ type: 'warn', icon: '🎧', title: 'Support überlastet', text: 'Zu viele Nutzer für zu wenig Support. Stell Leute ein.', tab: 'firma' });
    }

    // ---------- Bewertungen schreiben
    maybeReview(st, d2);

    // ---------- Historie
    st.day++;
    const p = { d: st.day, u: Math.round(d2.users), s: Math.round(d2.subs), c: Math.round(st.cash), m: Math.round(d2.mrr), sat: U.round(d2.sat, 1), ut: U.round(d2.util, 3), q: U.round(d2.quality, 1) };
    st.history.push(p);
    if (st.history.length > C.historyDays) st.history.splice(0, st.history.length - C.historyDays);
    st.totals.peakUsers = Math.max(st.totals.peakUsers, d2.users);
    st.totals.peakSubs = Math.max(st.totals.peakSubs, d2.subs);

    // ---------- Monatsende & Jahreszeugnis
    if (st.day % C.daysPerMonth === 0) closeMonth(st, d2, notes);
    if (st.day % (C.daysPerMonth * 12) === 0) yearReport(st, E.derive(st), notes);

    // ---------- Zufallsereignisse
    maybeEvent(st, d2, notes);

    // ---------- Quests & Erfolge
    checkQuests(st, d2, notes);
    checkAchievements(st, d2, notes);
    if (st.reputation < 25) st.flags.lowRep = true;
    return notes;
  };

  function attributeChurn(M, comps, n) {
    const neg = [];
    let total = 0;
    Object.keys(comps).forEach((k) => {
      if (comps[k] < -2) {
        neg.push([k, -comps[k]]);
        total += -comps[k];
      }
    });
    if (!total) {
      M.churnReasons.normal = (M.churnReasons.normal || 0) + n;
      return;
    }
    neg.forEach(([k, v]) => (M.churnReasons[k] = (M.churnReasons[k] || 0) + (n * v) / total));
  }

  function finishTraining(st, d, notes) {
    const tr = st.training;
    const m = D.MODELS[tr.idx];
    const dataF = 0.55 + 0.45 * Math.min(1, st.data / Math.max(1, m.data));
    const featBonus = 1 + 0.004 * Object.keys(st.feat).length;
    const old = st.model.quality + st.model.tune;
    const q = U.round(m.q * dataF * featBonus, 1);
    st.model = { idx: tr.idx, quality: Math.max(q, tr.idx > st.model.idx ? q : st.model.quality), tune: 0, gen: st.model.gen + 1, bornDay: st.day };
    st.training = null;
    const gain = st.model.quality - old;
    addNews(st, 'model', '🧠', st.bot.name + ' ' + st.model.gen + '.0 ist live! IQ ' + U.fmtDec(st.model.quality, 0) + ' (' + U.fmtDelta(gain, (x) => U.fmtDec(x, 0)) + ').');
    notes.push({ type: 'level', icon: '🧠', title: st.bot.name + ' ' + st.model.gen + '.0 ist live!', text: 'Modell "' + m.name + '": IQ ' + U.fmtDec(st.model.quality, 0) + (dataF < 0.97 ? '. Mit mehr Trainingsdaten wäre mehr drin gewesen.' : '.'), model: true });
    // Neues Modell = Hype
    SEG_IDS.forEach((s) => (st.seg[s].aware = Math.min(1, st.seg[s].aware * 1.04 + 0.0006)));
  }

  function closeMonth(st, d, notes) {
    const M = st.month;
    const profit = M.revenue - M.costs;
    const rec = {
      m: st.day / C.daysPerMonth - 1,
      revenue: Math.round(M.revenue),
      subRevenue: Math.round(M.subRevenue),
      adRevenue: Math.round(M.adRevenue),
      costs: Math.round(M.costs),
      invest: Math.round(M.invest),
      profit: Math.round(profit),
      newUsers: Math.round(M.newUsers),
      newSubs: Math.round(M.newSubs),
      churned: Math.round(M.churned),
      churnReasons: {},
      users: Math.round(d.users),
      subs: Math.round(d.subs),
      sat: U.round(d.sat, 1),
      rating: d.rating,
      cash: Math.round(st.cash),
      valuation: Math.round(d.valuation),
      breakdown: { servers: Math.round(M.servers), rent: Math.round(M.rent), salaries: Math.round(M.salaries), energy: Math.round(M.energy), marketing: Math.round(M.marketing), other: Math.round(M.other) },
    };
    Object.keys(M.churnReasons).forEach((k) => (rec.churnReasons[k] = Math.round(M.churnReasons[k])));
    st.months.push(rec);
    if (st.months.length > C.historyMonths) st.months.splice(0, st.months.length - C.historyMonths);
    if (profit > 0 && M.revenue > 0) st.totals.profitMonths++;
    st.month = freshMonth();
    const reasons = Object.keys(rec.churnReasons)
      .sort((a, b) => rec.churnReasons[b] - rec.churnReasons[a])
      .slice(0, 2)
      .map((k) => REASON_LABEL[k] || k);
    notes.push({
      type: 'month',
      icon: '📅',
      title: 'Monatsbericht ' + U.fmtMonth(rec.m),
      text: 'Umsatz ' + U.fmtMoney(rec.revenue) + ' · Kosten ' + U.fmtMoney(rec.costs) + ' · ' + (profit >= 0 ? 'Gewinn ' : 'Verlust ') + U.fmtMoney(Math.abs(profit)) + (rec.churned > 0 ? ' · ' + U.fmtInt(rec.churned) + ' Kündigungen' + (reasons.length ? ' (vor allem: ' + reasons.join(', ') + ')' : '') : ''),
      month: rec,
    });
    // Gesetz: Strafe wird über costLaw laufend abgebucht
  }

  const REASON_LABEL = { price: 'zu teuer', quality: 'zu dumm', features: 'Funktionen fehlen', speed: 'zu langsam', trust: 'kein Vertrauen', support: 'kein Support', limits: 'Limits & Werbung', events: 'Skandale', fun: 'Persönlichkeit', normal: 'normale Fluktuation' };
  E.REASON_LABEL = REASON_LABEL;

  // =================================================================== Bewertungen
  function maybeReview(st, d) {
    if (d.users < 3) return;
    const p = Math.min(0.85, d.users / 150);
    if (!U.chance(st, p)) return;
    // Zielgruppe & Abo nach Nutzerzahl wählen
    const cands = [];
    SEGS.forEach((s) => TIER_IDS.forEach((t) => {
      const n = st.seg[s.id].users[t];
      if (n >= 1 && d.seg[s.id].tiers[t]) cands.push({ s, t, n });
    }));
    const pick = U.weightedPick(st, cands, (c) => c.n);
    if (!pick) return;
    const o = d.seg[pick.s.id].tiers[pick.t];
    const sat = st.seg[pick.s.id].sat[pick.t] + (U.rand(st) - 0.5) * 22;
    const stars = U.clamp(Math.round(1 + (4 * sat) / 100), 1, 5);
    const comps = o.comps;
    let kind;
    let key;
    if (stars <= 3) {
      kind = 'complaint';
      key = Object.keys(comps).reduce((a, b) => (comps[a] < comps[b] ? a : b));
      if (key === 'fun' || key === 'events') key = comps.events < -3 ? 'trust' : 'quality';
    } else {
      kind = 'praise';
      key = Object.keys(comps).reduce((a, b) => (comps[a] > comps[b] ? a : b));
      if (key === 'limits' || key === 'support' || key === 'events') key = 'fun';
      if (U.chance(st, 0.2)) key = 'fun';
    }
    const pool = (D.REVIEW_TEXT[kind][key] || D.REVIEW_TEXT[kind].quality || []).slice();
    if (!pool.length) return;
    let text = U.pick(st, pool);
    const comp = U.pick(st, D.COMPETITORS).name;
    const missing = o.missingTop ? FEAT[o.missingTop].name : 'Bilder malen';
    const owned = E.tierFeatures(st, pick.t).filter((f) => f !== 'smalltalk');
    const ownedName = owned.length ? FEAT[U.pick(st, owned)].name : st.bot.name;
    text = text
      .replace('{price}', U.fmtPrice(st.tiers[pick.t].price))
      .replace('{comp}', comp)
      .replace('{bot}', st.bot.name)
      .replace('{limit}', String(st.tiers.free.limit || 'ein paar'))
      .replace('{feature}', kind === 'complaint' ? missing : ownedName);
    const name = U.pick(st, D.REVIEW_NAMES) + U.pick(st, D.REVIEW_SUFFIX[pick.s.id]);
    st.reviews.unshift({ day: st.day, seg: pick.s.id, tier: pick.t, stars, text, name, kind, key });
    if (st.reviews.length > C.reviewsMax) st.reviews.length = C.reviewsMax;
  }

  // =================================================================== Ereignisse
  function eventEligible(st, d, ev) {
    if (ev.once && st.eventLog[ev.id]) return false;
    if (ev.cooldown && st.eventLog[ev.id] && st.day - st.eventLog[ev.id] < ev.cooldown) return false;
    if (ev.minDay && st.day < ev.minDay) return false;
    if (ev.maxDay && st.day > ev.maxDay) return false;
    if (ev.minUsers && d.users < ev.minUsers) return false;
    if (ev.minSubs && d.subs < ev.minSubs) return false;
    if (ev.minQ && d.quality < ev.minQ) return false;
    if (ev.maxCash !== undefined && st.cash > ev.maxCash) return false;
    if (ev.minRating && (d.rating < ev.minRating || d.users < 50)) return false;
    if (ev.maxSafety !== undefined && d.safety > ev.maxSafety) return false;
    if (ev.dataSharing && !st.dataSharing) return false;
    if (ev.location && st.location !== ev.location) return false;
    if (ev.risk && !st.risk[ev.risk]) return false;
    if (ev.tier && !st.tiers[ev.tier].on) return false;
    if (ev.month && !ev.month.includes(U.dateParts(st.day).m)) return false;
    if (ev.id === 'uebernahme' && st.ended) return false;
    return true;
  }

  function maybeEvent(st, d, notes) {
    if (st.pending.length || st.ended || st._offline) return;
    // Investoren kommen zuverlässig, sobald die Bedingung erfüllt ist
    const invest = D.EVENTS.filter((ev) => ev.invest && eventEligible(st, d, ev));
    if (invest.length) return queueEvent(st, d, invest[0], notes);
    if (st.day - st.lastEventDay < C.eventMinGap) return;
    if (!U.chance(st, C.eventChancePerDay)) return;
    const pool = D.EVENTS.filter((ev) => !ev.invest && eventEligible(st, d, ev));
    const ev = U.weightedPick(st, pool, (e) => e.weight || 1);
    if (ev) queueEvent(st, d, ev, notes);
  }

  function fill(text, vars) {
    return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  }

  function queueEvent(st, d, ev, notes) {
    st.eventLog[ev.id] = st.day;
    st.lastEventDay = st.day;
    const vars = { bot: st.bot.name };
    const extra = {};
    if (ev.invest) {
      const offer = Math.max(ev.invest.min, d.valuation * ev.invest.valuationMult * ev.invest.pct);
      extra.offer = Math.round(offer / 1000) * 1000;
      extra.pct = ev.invest.pct;
      vars.offer = U.fmtMoney(extra.offer);
      vars.pct = U.fmtPct(ev.invest.pct);
    }
    if (ev.id === 'uebernahme') {
      extra.buyout = Math.round(d.valuation * 1.3);
      vars.buyout = U.fmtMoney(extra.buyout) + ' (dein Anteil: ' + U.fmtMoney(extra.buyout * st.equity) + ')';
    }
    const choices = ev.choices.map((c) => {
      const eff = resolveEffects(st, c.effects || {}, extra);
      const cost = eff.cash < 0 ? -eff.cash : 0;
      return { label: c.label, effects: eff, hint: E.effectHint(eff, st), disabled: cost > 0 && st.cash < cost };
    });
    // Mindestens eine Wahl muss gehen
    if (choices.every((c) => c.disabled)) choices.forEach((c) => (c.disabled = false));
    const p = { id: ev.id, icon: ev.icon, title: fill(ev.title, vars), text: fill(ev.text, vars), choices, day: st.day };
    st.pending.push(p);
    notes.push({ type: 'event', icon: ev.icon, title: p.title });
  }

  /** Macht aus relativen Effekten (cashPct) feste Zahlen, damit Hinweise exakt sind. */
  function resolveEffects(st, eff, extra) {
    const out = Object.assign({}, eff);
    if (out.cashPct !== undefined) {
      let v = Math.round(Math.max(0, st.cash) * out.cashPct);
      if (out.cashMin !== undefined) v = Math.min(v, out.cashMin); // beide negativ: mindestens so viel
      out.cash = (out.cash || 0) + v;
      delete out.cashPct;
      delete out.cashMin;
    }
    if (out.invest && extra) {
      out.cash = (out.cash || 0) + extra.offer;
      out.equity = -extra.pct;
      delete out.invest;
    }
    if (out.data === 'pct10') out.data = Math.max(100, Math.round(st.data * 0.1));
    if (out.ending === 'exit' && extra) out.exitValue = extra.buyout;
    if (out.chance) {
      const c = Object.assign({}, out.chance);
      c.win = resolveEffects(st, c.win || {}, extra);
      c.lose = resolveEffects(st, c.lose || {}, extra);
      out.chance = c;
    }
    return out;
  }

  /** Kurzer Hinweistext zu Effekten: "−5.000 € · Ruf −6 · Bekanntheit ↑" */
  E.effectHint = function (eff, st) {
    const parts = [];
    if (eff.cash) parts.push(U.fmtDelta(eff.cash, U.fmtMoney));
    if (eff.equity) parts.push('Anteile ' + U.fmtDelta(eff.equity * 100, (x) => U.fmtDec(x, 0)) + ' %');
    if (eff.reputation) parts.push('Ruf ' + U.fmtDelta(eff.reputation, (x) => U.fmtDec(x, 0)));
    if (eff.safety) parts.push('Sicherheit ' + U.fmtDelta(eff.safety, (x) => U.fmtDec(x, 0)));
    if (eff.aware) parts.push('Bekanntheit ↑');
    if (eff.surge) parts.push('Ansturm ×' + U.fmtDec(eff.surge.mult, 1));
    if (eff.mood) parts.push('Laune ' + U.fmtDelta(eff.mood.value, (x) => U.fmtDec(x, 0)));
    if (eff.capMult) parts.push('Kapazität −' + U.fmtPct(1 - eff.capMult.mult));
    if (eff.costMult) parts.push('Serverpreise +' + U.fmtPct(eff.costMult.mult - 1));
    if (eff.compPrice) parts.push('Konkurrenz billiger');
    if (eff.data) parts.push('Daten +' + U.fmtNum(eff.data));
    if (eff.quality) parts.push('IQ ' + U.fmtDelta(eff.quality, (x) => U.fmtDec(x, 1)));
    if (eff.research) parts.push('Forschung ' + eff.research + ' Tage');
    if (eff.expect) parts.push('Ansprüche steigen');
    if (eff.trainBoost) parts.push('Training +' + U.fmtPct(eff.trainBoost));
    if (eff.upgradeBoost) parts.push('Mehr Abo-Abschlüsse');
    if (eff.dataSharingOff) parts.push('Keine Chat-Daten mehr');
    if (eff.pilot) parts.push('30 Tage Stabilität nötig');
    if (eff.chance) parts.push('Risiko!');
    if (eff.ending) parts.push('Spielende');
    if (eff.flag === 'ada') parts.push('15.000 €/Monat · Forschung +40 %');
    return parts.join(' · ');
  };

  function applyEffects(st, eff, notes) {
    if (!eff) return;
    if (eff.cash) {
      st.cash += eff.cash;
      if (eff.cash < 0) {
        st.month.costs += -eff.cash;
        st.month.other += -eff.cash;
      }
    }
    if (eff.equity) {
      st.equity = U.clamp(st.equity + eff.equity * st.equity, 0.01, 1);
      st.invested += Math.max(0, eff.cash || 0);
    }
    if (eff.reputation) st.reputation = U.clamp(st.reputation + eff.reputation, 0, 100);
    if (eff.safety) st.safetyBonus += eff.safety;
    if (eff.data) st.data += eff.data;
    if (eff.quality) st.model.quality = Math.max(1, st.model.quality + eff.quality);
    if (eff.aware) {
      Object.keys(eff.aware).forEach((k) => {
        const segs = k === 'all' ? SEG_IDS : [k];
        segs.forEach((s) => (st.seg[s].aware = U.clamp(st.seg[s].aware + eff.aware[k], 0, 1)));
      });
    }
    if (eff.users) {
      Object.keys(eff.users).forEach((k) => {
        const segs = k === 'all' ? SEG_IDS : [k];
        segs.forEach((s) => {
          const t = st.tiers.free.on ? 'free' : 'plus';
          st.seg[s].users[t] += eff.users[k] / segs.length;
        });
      });
    }
    if (eff.mood) st.moods.push({ value: eff.mood.value, until: st.day + eff.mood.days, reason: eff.mood.reason || '', seg: eff.mood.seg || null });
    const mod = (type, x) => x && st.mods.push({ type, mult: x.mult, until: st.day + x.days, seg: x.seg || null });
    mod('surge', eff.surge);
    mod('capMult', eff.capMult);
    mod('costMult', eff.costMult);
    mod('compPrice', eff.compPrice);
    mod('upgradeBoost', eff.upgradeBoost);
    if (eff.compQ) {
      const c = st.comp.find((x) => x.id === eff.compQ.id);
      if (c) c.jump += eff.compQ.delta;
    }
    if (eff.expect) st.expectBoost += eff.expect;
    if (eff.trainBoost && st.training) st.training.progress = Math.min(st.training.total, st.training.progress + st.training.total * eff.trainBoost);
    if (eff.dataSharingOff) st.dataSharing = false;
    if (eff.research && st.research) st.research.progress = Math.max(0, st.research.progress + eff.research * researchSpeed(st));
    if (eff.flag) st.flags[eff.flag] = st.day;
    if (eff.pilot) st.pilot = { seg: eff.pilot.seg, subs: eff.pilot.subs, endDay: st.day + eff.pilot.days, upSum: 0, upN: 0 };
    if (eff.news) addNews(st, 'event', '📰', eff.news);
    if (eff.review) magazineReview(st, notes);
    if (eff.award) awardResult(st, notes);
    if (eff.chance) {
      let p = eff.chance.p;
      if (p === 'safety') p = U.clamp(0.25 + safetyLevel(st) / 100, 0.25, 0.95);
      const win = U.chance(st, p);
      applyEffects(st, win ? eff.chance.win : eff.chance.lose, notes);
      if (notes) notes.push({ type: win ? 'good' : 'bad', icon: win ? '🍀' : '💥', title: win ? 'Glück gehabt!' : 'Pech gehabt!', text: (win ? eff.chance.win.news : eff.chance.lose.news) || '' });
    }
    if (eff.ending === 'exit') {
      st.ended = { kind: 'exit', day: st.day, wealth: (eff.exitValue || 0) * st.equity, valuation: eff.exitValue || 0 };
      addNews(st, 'end', '🛥️', 'Firma verkauft!');
      if (notes) notes.push({ type: 'ending', icon: '🛥️', title: 'Exit!', ending: 'exit' });
    }
  }

  function magazineReview(st, notes) {
    const d = E.derive(st);
    const r = d.quality / Math.max(1, d.expect);
    let title;
    let text;
    if (r >= 1.15) {
      title = 'Testsieger!';
      text = '"' + st.bot.name + ' ist der klügste Bot im Test." Bekanntheit und Ruf steigen.';
      SEG_IDS.forEach((s) => (st.seg[s].aware = Math.min(1, st.seg[s].aware + 0.012)));
      st.reputation = Math.min(100, st.reputation + 6);
    } else if (r >= 0.95) {
      title = 'Note: Gut';
      text = 'Solide, aber nicht besonders. Ein paar neue Leute werden neugierig.';
      SEG_IDS.forEach((s) => (st.seg[s].aware = Math.min(1, st.seg[s].aware + 0.004)));
    } else {
      title = 'Note: Mangelhaft';
      text = '"' + st.bot.name + ' hinkt der Konkurrenz hinterher." Trainiere ein größeres Modell!';
      st.reputation = Math.max(0, st.reputation - 6);
      st.moods.push({ value: -4, until: st.day + 20, reason: 'Schlechter Test', seg: null });
    }
    addNews(st, 'event', '📰', 'Magazin-Test: ' + title);
    if (notes) notes.push({ type: r >= 0.95 ? 'good' : 'bad', icon: '📰', title, text });
  }

  function awardResult(st, notes) {
    const d = E.derive(st);
    const win = d.quality >= d.expect * 1.1 && st.reputation >= 55;
    if (win) {
      st.reputation = Math.min(100, st.reputation + 8);
      SEG_IDS.forEach((s) => (st.seg[s].aware = Math.min(1, st.seg[s].aware + 0.01)));
    } else SEG_IDS.forEach((s) => (st.seg[s].aware = Math.min(1, st.seg[s].aware + 0.003)));
    addNews(st, 'event', '🏆', win ? st.bot.name + ' gewinnt den Goldenen Prozessor!' : 'Knapp verloren beim KI-Award. Dabei sein ist alles.');
    if (notes) notes.push({ type: win ? 'good' : 'info', icon: '🏆', title: win ? 'Gewonnen!' : 'Nur nominiert', text: win ? 'Ruf +8, alle reden über dich.' : 'Ein bisschen Aufmerksamkeit gab es trotzdem.' });
  }

  /** Spieler wählt eine Option für das oberste wartende Ereignis. */
  E.choose = function (st, idx, notes) {
    const p = st.pending[0];
    if (!p) return { ok: false };
    let c = p.choices[idx];
    if (!c || c.disabled) c = p.choices.find((x) => !x.disabled) || p.choices[0];
    st.pending.shift();
    const eff = c.effects || {};
    if (eff.cash < 0 && st.cash < -eff.cash && !eff.chance) {
      // Kann sich die Wahl nicht leisten → trotzdem (Dispo), aber Ruf leidet nicht
    }
    applyEffects(st, eff, notes || []);
    return { ok: true, label: c.label };
  };

  // =================================================================== Quests & Erfolge
  E.questProgress = function (st, d, q) {
    const c = q.check;
    d = d || E.derive(st);
    const parts = [];
    if (c.chats !== undefined) parts.push([st.totals.chats, c.chats]);
    if (c.features !== undefined) parts.push([Object.keys(st.feat).length, c.features]);
    if (c.modelIdx !== undefined) parts.push([st.model.idx >= c.modelIdx ? 1 : 0, 1]);
    if (c.users !== undefined) parts.push([d.users, c.users]);
    if (c.subs !== undefined) parts.push([d.subs, c.subs]);
    if (c.tierOn !== undefined) parts.push([st.tiers[c.tierOn].on ? 1 : 0, 1]);
    if (c.server !== undefined) parts.push([st.servers[c.server] ? 1 : 0, 1]);
    if (c.feedback !== undefined) parts.push([st.totals.feedback, c.feedback]);
    if (c.profitMonth !== undefined) parts.push([st.totals.profitMonths, c.profitMonth]);
    if (c.location !== undefined) parts.push([LOC_IDS.indexOf(st.location) >= LOC_IDS.indexOf(c.location) ? 1 : 0, 1]);
    if (c.team !== undefined) parts.push([st.team.dev + st.team.support + st.team.marketing + st.team.safety, c.team]);
    if (c.rating !== undefined) parts.push([d.users >= (c.users || 0) ? d.rating : 0, c.rating]);
    if (c.mrr !== undefined) parts.push([d.mrr, c.mrr]);
    if (c.world !== undefined) parts.push([st.world ? 1 : 0, 1]);
    if (c.valuation !== undefined) parts.push([d.valuation, c.valuation]);
    if (c.feature !== undefined) parts.push([has(st, c.feature) ? 1 : 0, 1]);
    // Fortschritt = schwächster Teil
    let frac = 1;
    let cur = 0;
    let goal = 0;
    parts.forEach(([a, b]) => {
      const f = b > 0 ? Math.min(1, a / b) : 1;
      if (f <= frac) {
        frac = f;
        cur = a;
        goal = b;
      }
    });
    return { frac, cur, goal, done: frac >= 1 };
  };

  function checkQuests(st, d, notes) {
    let guard = 0;
    while (st.quest < D.QUESTS.length && guard++ < 5) {
      const q = D.QUESTS[st.quest];
      if (!E.questProgress(st, d, q).done) break;
      st.quest++;
      const r = q.reward || {};
      if (r.cash) st.cash += r.cash;
      if (r.data) st.data += r.data;
      const rew = [r.cash ? '+' + U.fmtMoney(r.cash) : '', r.data ? '+' + U.fmtNum(r.data) + ' Daten' : ''].filter(Boolean).join(' · ');
      notes.push({ type: 'quest', icon: '🎯', title: 'Ziel geschafft: ' + q.title, text: rew || 'Weiter so!', quest: q.id });
      addNews(st, 'quest', '🎯', 'Ziel geschafft: ' + q.title);
    }
  }
  E.checkQuests = function (st, notes) {
    checkQuests(st, E.derive(st), notes || []);
  };

  function unlockAch(st, id, notes) {
    if (st.achievements[id] !== undefined || !ACH[id]) return false;
    st.achievements[id] = st.day;
    if (notes) notes.push({ type: 'achievement', icon: ACH[id].icon, title: 'Erfolg: ' + ACH[id].name, text: ACH[id].desc });
    return true;
  }
  E.unlockAch = unlockAch;

  function checkAchievements(st, d, notes) {
    if (st.totals.chats >= 1) unlockAch(st, 'hallo_welt', notes);
    if (st.totals.chats >= 100) unlockAch(st, 'plaudertasche', notes);
    if (d.subs >= 1) unlockAch(st, 'erster_euro', notes);
    PAID.forEach((t) => {
      if (st.tiers[t].on && d.tierUsers[t] > 0) {
        SEGS.forEach((s) => {
          if (st.seg[s.id].users[t] > 1 && st.tiers[t].price > 3 * s.wtp && s.id !== 'firmen') unlockAch(st, 'gierig', notes);
        });
      }
    });
    if (st.tiers.free.on && tierFeatures(st, 'free').length >= 6) unlockAch(st, 'robin', notes);
    if (st.flags.lowRep && st.reputation > 50) unlockAch(st, 'shitstorm', notes);
    if (st.totals.dataSharingDays >= 100) unlockAch(st, 'datenkrake', notes);
    if (d.safety >= 80) unlockAch(st, 'engel', notes);
    if (st.location !== 'garage') unlockAch(st, 'umzug', notes);
    if (st.cash >= 1e6) unlockAch(st, 'millionaer', notes);
    if (st.cash >= 1e9) unlockAch(st, 'milliardaer', notes);
    if (d.valuation >= 1e9) unlockAch(st, 'einhorn', notes);
    if (st.world) unlockAch(st, 'weltmarkt', notes);
    if (d.rating >= 4.7 && d.users >= 10000) unlockAch(st, 'fuenf_sterne', notes);
    if (Object.keys(st.feat).length >= 21) unlockAch(st, 'vollausbau', notes);
  }

  // =================================================================== Spielende
  function endGame(st, d, notes) {
    const good = d.safety >= 60 && st.reputation >= 55;
    const kind = good ? 'good' : 'chaos';
    st.ended = { kind, day: st.day, wealth: d.valuation * st.equity * (good ? 1.5 : 1), valuation: d.valuation };
    unlockAch(st, 'superhirn', notes);
    addNews(st, 'end', D.ENDINGS[kind].icon, D.ENDINGS[kind].title);
    notes.push({ type: 'ending', icon: D.ENDINGS[kind].icon, title: D.ENDINGS[kind].title, ending: kind });
    return notes;
  }
  function endBankrupt(st, d, notes) {
    st.ended = { kind: 'bankrupt', day: st.day, wealth: 0, valuation: d.valuation };
    addNews(st, 'end', '📉', 'Pleite.');
    notes.push({ type: 'ending', icon: '📉', title: 'Pleite', ending: 'bankrupt' });
    return notes;
  }
  /** Gründer-Erfahrung für das nächste Spiel. */
  E.prestigePoints = function (st) {
    if (!st.ended) return 0;
    const w = Math.max(1, st.ended.wealth || 0);
    const base = Math.max(0, Math.floor(Math.log10(w) - 3)); // 10.000 € = 1 Punkt, 10 Mio. = 4
    const bonus = st.ended.kind === 'good' ? 3 : st.ended.kind === 'exit' ? 1 : 0;
    return base + bonus + Math.min(3, Math.floor(Object.keys(st.achievements).length / 6));
  };
  E.ENDINGS = D.ENDINGS;

  // =================================================================== News
  function addNews(st, kind, icon, text) {
    st.news.unshift({ day: st.day, kind, icon, text });
    if (st.news.length > C.newsMax) st.news.length = C.newsMax;
  }
  E.addNews = addNews;

  // =================================================================== Aktionen des Spielers
  // Jede Aktion gibt { ok: boolean, msg?: string } zurück und verändert den Zustand direkt.
  const ok = (msg) => ({ ok: true, msg });
  const no = (msg) => ({ ok: false, msg });
  const A = {};
  E.act = A;

  E.featureStatus = function (st, id) {
    const f = FEAT[id];
    if (!f) return { state: 'unknown' };
    if (has(st, id)) return { state: 'done' };
    if (st.research && st.research.id === id) return { state: 'researching' };
    const q = st.model.quality + st.model.tune;
    const missing = f.req.filter((r) => !has(st, r));
    if (missing.length) return { state: 'locked', reason: 'Braucht: ' + missing.map((r) => FEAT[r].name).join(', '), missing };
    if (q < f.reqQ) return { state: 'locked', reason: 'Braucht IQ ' + f.reqQ + ' (aktuell ' + Math.floor(q) + ')', needQ: f.reqQ };
    return { state: 'available', affordable: st.cash >= f.cost };
  };

  A.research = function (st, id) {
    const f = FEAT[id];
    if (!f) return no('Unbekannte Funktion.');
    if (st.research) return no('Es wird schon etwas erforscht.');
    const s = E.featureStatus(st, id);
    if (s.state !== 'available') return no(s.reason || 'Nicht verfügbar.');
    if (st.cash < f.cost) return no('Nicht genug Geld.');
    st.cash -= f.cost;
    st.month.invest += f.cost;
    st.research = { id, progress: 0, total: Math.max(1, f.days) };
    return ok(f.name + ' wird erforscht.');
  };
  A.cancelResearch = function (st) {
    if (!st.research) return no('Keine Forschung aktiv.');
    const f = FEAT[st.research.id];
    const refund = Math.round(f.cost * 0.5 * (1 - st.research.progress / st.research.total));
    st.cash += refund;
    st.research = null;
    return ok('Abgebrochen. ' + U.fmtMoney(refund) + ' zurück.');
  };

  E.trainingPreview = function (st, idx, share) {
    const m = D.MODELS[idx];
    if (!m) return null;
    const d = E.derive(st);
    share = share || 0.5;
    const perDay = d.capacityRaw * share;
    const dataF = 0.55 + 0.45 * Math.min(1, st.data / Math.max(1, m.data));
    const featBonus = 1 + 0.004 * Object.keys(st.feat).length;
    const q = m.q * dataF * featBonus;
    const can = idx > st.model.idx || (idx === st.model.idx && q > st.model.quality + 0.5);
    let reason = null;
    if (st.training) reason = 'Es läuft schon ein Training.';
    else if (idx > st.model.idx + 1) reason = 'Erst "' + D.MODELS[st.model.idx + 1].name + '" trainieren.';
    else if (!can) reason = 'Bringt keine Verbesserung.';
    else if (st.cash < m.fee) reason = 'Nicht genug Geld (' + U.fmtMoney(m.fee) + ').';
    const newCost = m.msgCost * d.computeMult;
    return {
      idx,
      model: m,
      share,
      perDay,
      days: perDay > 0 ? Math.max(m.minDays || 1, m.trainRE / perDay) : Infinity,
      minDays: m.minDays || 1,
      quality: U.round(q, 1),
      gain: U.round(q - (st.model.quality + st.model.tune), 1),
      dataF,
      dataHave: st.data,
      dataNeed: m.data,
      fee: m.fee,
      loadFactor: newCost / d.msgCost,
      cloudCost: Math.round(m.trainRE * C.cloudTrainPricePerRE),
      reason,
      canStart: !reason,
    };
  };

  A.startTraining = function (st, idx, share) {
    const p = E.trainingPreview(st, idx, share);
    if (!p) return no('Unbekanntes Modell.');
    if (!p.canStart) return no(p.reason);
    st.cash -= p.fee;
    st.month.invest += p.fee;
    st.training = { idx, share: C.trainShares.includes(share) ? share : 0.5, progress: 0, total: p.model.trainRE, startDay: st.day, minEnd: st.day + (p.model.minDays || 1) };
    return ok('Training gestartet: Modell "' + p.model.name + '".');
  };
  A.setTrainShare = function (st, share) {
    if (!st.training) return no('Kein Training aktiv.');
    if (!C.trainShares.includes(share)) return no('Ungültiger Anteil.');
    st.training.share = share;
    return ok();
  };
  A.cancelTraining = function (st) {
    if (!st.training) return no('Kein Training aktiv.');
    st.training = null;
    return ok('Training abgebrochen.');
  };
  /** Mietet Rechenzeit fürs laufende Training. frac = Anteil des Rests (0–1). */
  A.buyTrainCompute = function (st, frac) {
    if (!st.training) return no('Kein Training aktiv.');
    const rest = st.training.total - st.training.progress;
    const amount = rest * U.clamp(frac || 1, 0, 1);
    const cost = Math.ceil(amount * C.cloudTrainPricePerRE);
    if (st.cash < cost) return no('Nicht genug Geld (' + U.fmtMoney(cost) + ').');
    st.cash -= cost;
    st.month.invest += cost;
    st.training.progress += amount;
    if (st.training.progress >= st.training.total - 1e-6) {
      st.training.progress = st.training.total;
    }
    return ok('Rechenzeit gemietet: ' + U.fmtMoney(cost) + '.');
  };
  E.trainComputeCost = function (st, frac) {
    if (!st.training) return 0;
    return Math.ceil((st.training.total - st.training.progress) * U.clamp(frac || 1, 0, 1) * C.cloudTrainPricePerRE);
  };

  // --- Server
  E.serverPrice = function (st, id) {
    return Math.round(SERV[id].price * modMult(st, 'costMult'));
  };
  E.serverAvailable = function (st, id) {
    const s = SERV[id];
    if (!s) return { ok: false, reason: 'Unbekannt.' };
    if (s.req && !has(st, s.req)) return { ok: false, reason: 'Braucht ' + FEAT[s.req].name + '.' };
    if (s.max && (st.servers[id] || 0) >= s.max) return { ok: false, reason: 'Nur einer möglich.' };
    if (slotsUsed(st) + s.slots > LOC[st.location].slots) return { ok: false, reason: 'Kein Platz mehr. Zieh um!' };
    const price = E.serverPrice(st, id);
    if (st.cash < price) return { ok: false, reason: 'Nicht genug Geld.', price };
    return { ok: true, price };
  };
  A.buyServer = function (st, id) {
    const a = E.serverAvailable(st, id);
    if (!a.ok) return no(a.reason);
    st.cash -= a.price;
    st.month.invest += a.price;
    st.servers[id] = (st.servers[id] || 0) + 1;
    return ok(SERV[id].name + ' gekauft.');
  };
  A.sellServer = function (st, id) {
    if (!st.servers[id]) return no('Keiner da.');
    st.servers[id]--;
    if (!st.servers[id]) delete st.servers[id];
    const back = Math.round(SERV[id].price * 0.4);
    st.cash += back;
    return ok('Verkauft für ' + U.fmtMoney(back) + '.');
  };
  A.setCloud = function (st, units) {
    units = Math.max(0, Math.min(D.CLOUD.maxUnits, Math.round(units)));
    st.cloud = units;
    return ok();
  };
  A.setAutoscale = function (st, on) {
    st.autoscale = !!on;
    if (!on) st.cloud = Math.min(st.cloud, st.cloud); // Einheiten bleiben, bis du sie selbst änderst
    return ok(on ? 'Auto-Skalierung an.' : 'Auto-Skalierung aus.');
  };
  A.moveTo = function (st, id) {
    const l = LOC[id];
    if (!l) return no('Unbekannt.');
    const cur = LOC_IDS.indexOf(st.location);
    const idx = LOC_IDS.indexOf(id);
    if (idx <= cur) return no('Zurück willst du nicht.');
    if (l.req && !has(st, l.req) && !st.servers[l.req]) return no('Braucht erst einen Quanten-Kern.');
    if (st.cash < l.price) return no('Nicht genug Geld.');
    st.cash -= l.price;
    st.month.invest += l.price;
    st.location = id;
    addNews(st, 'move', l.icon, 'Umzug: ' + l.name + '!');
    return ok('Willkommen im neuen Zuhause: ' + l.name + '.');
  };

  // --- Team
  A.hire = function (st, role) {
    if (!TEAM[role]) return no('Unbekannt.');
    const salary = TEAM[role].salary;
    if (st.cash < salary) return no('Du brauchst mindestens ein Monatsgehalt auf dem Konto.');
    st.team[role]++;
    return ok(TEAM[role].name + ' eingestellt.');
  };
  A.fire = function (st, role) {
    if (!TEAM[role] || st.team[role] <= 0) return no('Niemand da.');
    st.team[role]--;
    st.cash -= TEAM[role].salary * 0.5; // Abfindung
    st.month.costs += TEAM[role].salary * 0.5;
    st.month.salaries += TEAM[role].salary * 0.5;
    st.reputation = Math.max(0, st.reputation - 0.5);
    return ok('Entlassen (halbes Monatsgehalt Abfindung).');
  };

  // --- Abos
  E.tierUnlocked = function (st, id) {
    const t = TIER[id];
    if (!t.unlock) return true;
    if (st.tiers[id].unlocked) return true;
    if (t.unlock.subs !== undefined && usersOf(st).subs >= t.unlock.subs) return true;
    if (t.unlock.anyFeature && t.unlock.anyFeature.some((f) => has(st, f))) return true;
    return false;
  };
  A.setTierOn = function (st, id, on) {
    const t = st.tiers[id];
    if (!t) return no('Unbekannt.');
    if (on && !E.tierUnlocked(st, id)) return no('Noch nicht freigeschaltet.');
    if (on) {
      t.on = true;
      t.unlocked = true;
      SEG_IDS.forEach((s) => (st.seg[s].sat[id] = 62));
      return ok(TIER[id].name + ' ist live!');
    }
    // Abschalten: Nutzer wandern ab
    const enabled = TIER_IDS.filter((x) => x !== id && st.tiers[x].on);
    if (!enabled.length) return no('Mindestens ein Abo muss aktiv bleiben.');
    t.on = false;
    SEG_IDS.forEach((s) => {
      const u = st.seg[s].users;
      const n = u[id];
      if (!n) return;
      u[id] = 0;
      // zur nächstniedrigeren aktiven Stufe, Rest geht
      const lower = TIER_IDS.slice(0, TIER_IDS.indexOf(id)).reverse().find((x) => st.tiers[x].on);
      const target = lower || enabled[0];
      u[target] += n * 0.6;
      st.seg[s].sat[target] = Math.max(0, st.seg[s].sat[target] - 6);
      if (id !== 'free') {
        st.month.churned += n * 0.4;
        st.month.churnReasons.normal = (st.month.churnReasons.normal || 0) + n * 0.4;
      }
    });
    return ok(TIER[id].name + ' abgeschaltet.');
  };

  /** Vorschau einer Preisänderung: was passiert mit Abschlüssen, Laune, Umsatz? */
  E.previewPrice = function (st, id, price) {
    const t = st.tiers[id];
    if (!t || id === 'free') return null;
    price = U.clamp(U.round(price, 2), TIER[id].minPrice, TIER[id].maxPrice);
    const old = t.price;
    const d0 = E.derive(st);
    const st2 = Object.assign({}, st, { tiers: Object.assign({}, st.tiers, { [id]: Object.assign({}, t, { price, on: true }) }) });
    const d1 = E.derive(st2);
    const sum = (d, f) => U.sum(SEG_IDS.map((s) => f(d.seg[s], s)));
    // Erwartete neue Abos pro Monat (Neukunden + Upgrades) für dieses Abo
    const flow = (d, stt) =>
      30 *
      sum(d, (o, s) => {
        const sh = o.share[id] || 0;
        const available = Math.max(0, o.pool * o.aware - o.users - o.ex);
        const newc = available * C.trialRate * o.attract * d.ratingFactor * (o.shareYou > 0 ? sh / o.shareYou : 0);
        let pPaid = 0;
        PAID.forEach((x) => (pPaid += o.share[x] || 0));
        const pFree = o.share.free || 0;
        const ot = o.tiers[id];
        const gain = ot ? ot.util - (o.tiers.free ? o.tiers.free.util : 0) : 0;
        const gate = U.sigmoid(gain / (C.upgradeGate * SEG[s].wtp));
        const up = stt.tiers.free.on && pPaid > 0 ? ((stt.seg[s].users.free * C.considerUpgrade * sh) / (pFree + pPaid)) * gate : 0;
        return newc + up;
      });
    const subsNow = d0.tierUsers[id];
    const xAvg = (d) => {
      let w = 0;
      let x = 0;
      SEG_IDS.forEach((s) => {
        const n = Math.max(0.5, st.seg[s].users[id]);
        const o = d.seg[s].tiers[id];
        if (!o) return;
        w += n;
        x += n * o.X;
      });
      return w > 0 ? x / w : 50;
    };
    const shock = priceShock(st, id, old, price, d1);
    const xBefore = xAvg(d0);
    const xAfter = xAvg(d1);
    const churnBefore = E.churnRate(xBefore, false);
    const churnAfter = E.churnRate(Math.max(0, xAfter - shock.satDrop * 0.3), false);
    const flowBefore = t.on ? flow(d0, st) : 0;
    const flowAfter = flow(d1, st2);
    const subsAfter = Math.max(0, subsNow - shock.leave);
    // Laufende Kosten pro Abonnent und Monat (Rechenleistung + Strom), grob geschätzt
    let msgsW = 0;
    let wsum = 0;
    SEGS.forEach((s) => {
      const n = Math.max(0.5, st.seg[s.id].users[id]);
      msgsW += n * s.msgs.paid;
      wsum += n;
    });
    const reDay = (msgsW / wsum) * d1.msgCost * (d1.tierLoadMult[id] || 1);
    const costPerSub = reDay * (30 * C.energyPerRE + D.CLOUD.pricePerUnit / D.CLOUD.capPerUnit);
    const subsIn3Before = Math.max(0, subsNow + 3 * (flowBefore - churnBefore * subsNow));
    const subsIn3After = Math.max(0, subsAfter + 3 * (flowAfter - churnAfter * subsAfter));
    return {
      tier: id,
      oldPrice: old,
      price,
      subsNow,
      leaveNow: shock.leave,
      satDrop: shock.satDrop,
      satBoost: shock.satBoost,
      satBefore: xBefore,
      satAfter: xAfter,
      newPerMonthBefore: flowBefore,
      newPerMonthAfter: flowAfter,
      churnBefore,
      churnAfter,
      mrrBefore: subsNow * old,
      mrrAfter: subsAfter * price,
      mrrIn3Before: subsIn3Before * old,
      mrrIn3After: subsIn3After * price,
      costPerSub,
      profitIn3Before: subsIn3Before * (old - costPerSub),
      profitIn3After: subsIn3After * (price - costPerSub),
      cooldown: Math.max(0, C.priceChangeCooldown - (st.day - t.lastChange)),
      wtp: SEGS.map((s) => ({ seg: s.id, wtp: s.wtp, value: d1.seg[s.id].tiers[id] ? d1.seg[s.id].tiers[id].value : 0 })),
    };
  };

  function priceShock(st, id, old, price, d1) {
    // Erhöhung: Zufriedenheit sinkt sofort, ein Teil kündigt sofort
    let leave = 0;
    let satDrop = 0;
    let satBoost = 0;
    if (old > 0 && price > old) {
      const r = (price - old) / old;
      satDrop = Math.min(45, C.priceShockK * 100 * r);
      SEG_IDS.forEach((s) => {
        const n = st.seg[s].users[id];
        if (!n) return;
        const o = d1.seg[s].tiers[id];
        const overValue = o ? Math.max(0, (price - o.value) / Math.max(1, SEG[s].wtp)) : 1;
        const f = U.clamp(r * 0.18 + overValue * 0.12, 0, 0.6);
        leave += n * f;
      });
    } else if (price < old) {
      const r = (old - price) / old;
      satBoost = Math.min(12, 25 * r);
    }
    return { leave, satDrop, satBoost };
  }

  A.setPrice = function (st, id, price) {
    const t = st.tiers[id];
    if (!t || id === 'free') return no('Free ist immer kostenlos.');
    price = U.clamp(U.round(price, 2), TIER[id].minPrice, TIER[id].maxPrice);
    if (Math.abs(price - t.price) < 0.005) return ok();
    const cd = C.priceChangeCooldown - (st.day - t.lastChange);
    if (t.on && cd > 0) return no('Preise erst in ' + U.fmtDays(cd) + ' wieder ändern. Ständige Änderungen verärgern Kunden.');
    const old = t.price;
    if (t.on) {
      const st2 = Object.assign({}, st, { tiers: Object.assign({}, st.tiers, { [id]: Object.assign({}, t, { price }) }) });
      const d1 = E.derive(st2);
      const sh = priceShock(st, id, old, price, d1);
      SEG_IDS.forEach((s) => {
        const u = st.seg[s].users;
        const n = u[id];
        if (!n) return;
        const o = d1.seg[s].tiers[id];
        const overValue = o ? Math.max(0, (price - o.value) / Math.max(1, SEG[s].wtp)) : 1;
        if (price > old) {
          const r = (price - old) / old;
          const f = U.clamp(r * 0.18 + overValue * 0.12, 0, 0.6);
          const leaving = n * f;
          u[id] -= leaving;
          if (st.tiers.free.on) u.free += leaving * 0.35;
          st.month.churned += leaving;
          st.month.priceShock += leaving;
          st.month.churnReasons.price = (st.month.churnReasons.price || 0) + leaving;
          st.totals.churned += leaving;
          st.seg[s].sat[id] = Math.max(0, st.seg[s].sat[id] - sh.satDrop);
        } else {
          st.seg[s].sat[id] = Math.min(100, st.seg[s].sat[id] + sh.satBoost);
        }
      });
      if (price > old * 1.5 && usersOf(st).subs > 50) {
        st.reputation = Math.max(0, st.reputation - 3);
        addNews(st, 'price', '💸', 'Preiserhöhung bei ' + TIER[id].name + ': ' + U.fmtPrice(old) + ' → ' + U.fmtPrice(price) + '. Das Netz tobt.');
      } else addNews(st, 'price', '🏷️', TIER[id].name + ' kostet jetzt ' + U.fmtPrice(price) + '.');
      t.lastChange = st.day;
    }
    t.price = price;
    st.totals.priceChanges++;
    return ok(TIER[id].name + ': ' + U.fmtPrice(price));
  };
  A.setLimit = function (st, limit) {
    if (!TIER.free.limits.includes(limit)) return no('Ungültig.');
    st.tiers.free.limit = limit;
    return ok();
  };
  A.setAds = function (st, on) {
    st.tiers.free.ads = !!on;
    return ok(on ? 'Werbung im Free-Abo an.' : 'Werbung aus.');
  };
  A.setTierFeature = function (st, tierId, featId, on) {
    const t = st.tiers[tierId];
    const f = FEAT[featId];
    if (!t || !f || f.global) return no('Geht nicht.');
    if (!has(st, featId)) return no('Noch nicht erforscht.');
    if (featId === 'smalltalk' && !on) return no('Plaudern gehört immer dazu.');
    if (on) t.feats[featId] = true;
    else if (t.feats[featId]) {
      delete t.feats[featId];
      // Verschlechterung für Bestandskunden: Wer zahlt und etwas weggenommen bekommt, ist sofort sauer.
      let hit = 0;
      SEG_IDS.forEach((s) => {
        const n = st.seg[s].users[tierId];
        if (n <= 0) return;
        const drop = Math.min(15, 6 * (f.w[s] || 0));
        st.seg[s].sat[tierId] = Math.max(0, st.seg[s].sat[tierId] - drop);
        if (drop > 0) hit += n;
      });
      if (hit > 0 && tierId !== 'free') addNews(st, 'tier', '😤', f.name + ' aus ' + TIER[tierId].name + ' gestrichen. Die Abonnenten sind not amused.');
    }
    return ok();
  };

  // --- Werbung
  E.campaignStatus = function (st, id) {
    const c = CAMP[id];
    if (!c) return { ok: false, reason: 'Unbekannt.' };
    if (c.req === 'weltmarkt' && !st.world) return { ok: false, reason: 'Erst Weltmarkt erschließen.' };
    if (c.req && c.req !== 'weltmarkt' && !has(st, c.req)) return { ok: false, reason: 'Braucht ' + FEAT[c.req].name + '.' };
    if (st.campaigns.some((x) => x.id === id)) return { ok: false, reason: 'Läuft gerade.', running: true };
    const ready = st.campaignReady[id] || 0;
    if (st.day < ready) return { ok: false, reason: 'Wieder möglich in ' + U.fmtDays(ready - st.day) + '.' };
    if (st.cash < c.cost) return { ok: false, reason: 'Nicht genug Geld.' };
    return { ok: true };
  };
  A.campaign = function (st, id) {
    const s = E.campaignStatus(st, id);
    if (!s.ok) return no(s.reason);
    const c = CAMP[id];
    st.cash -= c.cost;
    st.month.marketing += c.cost;
    st.month.costs += c.cost;
    st.totals.costs += c.cost;
    st.campaigns.push({ id, left: c.days });
    st.campaignReady[id] = st.day + c.days + (c.cooldown || 0);
    return ok(c.name + ' läuft!');
  };
  A.expandWorld = function (st) {
    if (st.world) return no('Schon erledigt.');
    if (!has(st, D.WORLD.reqFeature)) return no('Braucht den Übersetzer.');
    if (usersOf(st).total < D.WORLD.reqUsers) return no('Erst ' + U.fmtInt(D.WORLD.reqUsers) + ' Nutzer.');
    if (st.cash < D.WORLD.cost) return no('Nicht genug Geld.');
    st.cash -= D.WORLD.cost;
    st.month.invest += D.WORLD.cost;
    st.world = true;
    // Gleich viele Menschen kennen dich – aber der Markt ist jetzt viel größer.
    SEG_IDS.forEach((s) => (st.seg[s].aware = st.seg[s].aware / D.WORLD.mult));
    addNews(st, 'world', '🌍', 'Hello World! ' + st.bot.name + ' ist jetzt weltweit verfügbar.');
    return ok('Weltmarkt erschlossen!');
  };

  // --- Daten
  A.buyDataset = function (st, id) {
    const ds = DATASET[id];
    if (!ds) return no('Unbekannt.');
    if (ds.once && st.dataBought[id]) return no('Schon gekauft.');
    if (st.cash < ds.price) return no('Nicht genug Geld.');
    st.cash -= ds.price;
    st.month.invest += ds.price;
    st.data += ds.data;
    st.dataBought[id] = (st.dataBought[id] || 0) + 1;
    if (ds.risk) st.risk[ds.risk] = (st.risk[ds.risk] || 0) + 1;
    return ok('+' + U.fmtNum(ds.data) + ' Trainingsdaten.');
  };
  A.setDataSharing = function (st, on) {
    st.dataSharing = !!on;
    return ok(on ? 'Nutzer-Chats fließen ins Training.' : 'Nutzer-Chats bleiben privat.');
  };

  // --- Bot & Chat
  A.chatMessage = function (st, from, text, extra) {
    const msg = Object.assign({ from, text: String(text).slice(0, 2000), day: st.day }, extra || {});
    st.chat.log.push(msg);
    if (st.chat.log.length > C.chatMax) st.chat.log.splice(0, st.chat.log.length - C.chatMax);
    if (from === 'user') st.totals.chats++;
    return ok();
  };
  /** 👍/👎 auf eine Bot-Antwort: Daten + Feinschliff, begrenzt pro Tag. */
  A.feedback = function (st, msgIndex, good) {
    const m = st.chat.log[msgIndex];
    if (!m || m.from !== 'bot' || m.rated) return no('Schon bewertet.');
    m.rated = good ? 'up' : 'down';
    if (st.chat.feedbackDay !== st.day) {
      st.chat.feedbackDay = st.day;
      st.chat.feedbackToday = 0;
    }
    st.totals.feedback++;
    if (st.chat.feedbackToday >= C.feedbackPerDay) return ok('Danke! (Heute bringt Feedback nichts mehr.)');
    st.chat.feedbackToday++;
    st.data += C.feedbackData;
    if (C.feedbackQuality > 0 && st.model.tune < C.feedbackCap) st.model.tune = Math.min(C.feedbackCap, st.model.tune + C.feedbackQuality);
    return ok('+' + C.feedbackData + ' ' + U.plural(C.feedbackData, 'Datenpunkt', 'Datenpunkte') + (C.feedbackQuality > 0 ? ' · Feinschliff +' + U.fmtDec(C.feedbackQuality, 2) + ' IQ' : ''));
  };
  A.remember = function (st, key, value) {
    const mem = st.chat.memory;
    if (key === 'name') mem.name = String(value).slice(0, 30);
    else if (key === 'like') {
      if (!mem.likes.includes(value)) mem.likes.push(String(value).slice(0, 40));
      if (mem.likes.length > 10) mem.likes.shift();
    } else {
      mem.facts[String(key).slice(0, 30)] = String(value).slice(0, 80);
      const keys = Object.keys(mem.facts);
      if (keys.length > 20) delete mem.facts[keys[0]];
    }
    return ok();
  };
  A.setPersonality = function (st, id) {
    if (!PERS[id]) return no('Unbekannt.');
    const cost = 500 + Math.round(st.model.quality * 50);
    if (st.cash < cost) return no('Umerziehung kostet ' + U.fmtMoney(cost) + '.');
    st.cash -= cost;
    st.month.invest += cost;
    st.bot.personality = id;
    return ok('Neue Persönlichkeit: ' + PERS[id].name + '.');
  };
  E.personalityCost = (st) => 500 + Math.round(st.model.quality * 50);
  A.renameBot = function (st, name) {
    name = String(name || '').trim().slice(0, 20);
    if (!name) return no('Name fehlt.');
    st.bot.name = name;
    return ok();
  };
  A.setSpeed = function (st, speed) {
    if (!C.speeds.includes(speed)) return no('Ungültig.');
    st.speed = speed;
    return ok();
  };

  // =================================================================== Swipe-Training, Notkredit, Tabs, Offline
  /** Spieler hat eine Trainingskarte beurteilt. right = Einschätzung war richtig. */
  A.judgeCard = function (st, right) {
    if ((st.cards || 0) < 1) return no('Keine Karten mehr. Morgen gibt es neue.');
    st.cards--;
    st.totals.feedback++;
    if (right) {
      st.cardStreak = (st.cardStreak || 0) + 1;
      const bonus = st.cardStreak >= 5 ? 2 : 1;
      st.data += C.cardData * bonus;
      if (st.model.tune < C.feedbackCap) st.model.tune = Math.min(C.feedbackCap, st.model.tune + C.cardTune);
      return ok('+' + C.cardData * bonus + ' Daten' + (bonus > 1 ? ' (Serie ×2!)' : ''));
    }
    st.cardStreak = 0;
    st.data = Math.max(0, st.data - C.cardData);
    return { ok: false, msg: '−' + C.cardData + ' Daten. Da lag dein Bauchgefühl daneben.' };
  };
  A.bailout = function (st) {
    if (st.flags.bailout !== undefined) return no('Tante Tera hat dir schon einmal geholfen.');
    if (st.cash >= 0) return no('Du bist doch gar nicht im Minus.');
    st.flags.bailout = st.day;
    st.cash += C.bailout;
    addNews(st, 'bailout', '👩‍🔧', 'Tante Tera hilft aus: +' + U.fmtMoney(C.bailout) + '. "Aber das war das letzte Mal!"');
    return ok('Tante Tera überweist ' + U.fmtMoney(C.bailout) + '.');
  };
  E.canBailout = (st) => st.flags.bailout === undefined && st.cash < 0;

  /** Welche Tabs schon sichtbar sind (schrittweise Einführung). Einmal offen, bleibt offen. */
  E.tabs = function (st, d) {
    d = d || E.derive(st);
    const open = st.flags.tabs || (st.flags.tabs = { bot: true });
    if (st.quest >= 1 || st.day > 6) open.funktionen = true;
    if (st.quest >= 2 || d.util > 0.6 || st.day > 14) open.server = true;
    if (st.quest >= 3 || st.day > 20) open.firma = true;
    if (st.quest >= 4 || st.day > 28) open.abos = true;
    return { bot: true, funktionen: !!open.funktionen, server: !!open.server, abos: !!open.abos, firma: !!open.firma };
  };

  /** Fortschritt, während das Spiel zu war: 1 Spieltag pro 15 Minuten, max. 5 Tage, ohne Ereignisse. */
  E.offline = function (st, ms) {
    if (!st || st.ended || st.pending.length || !(ms > 0)) return null;
    const days = Math.min(C.offlineMaxDays, Math.floor(ms / 60000 / C.offlineMinutesPerDay));
    if (days < 1) return null;
    const u0 = usersOf(st);
    const before = { cash: st.cash, users: u0.total, subs: u0.subs, churned: st.totals.churned, newUsers: st.totals.newUsers };
    const notes = [];
    st._offline = true;
    try {
      for (let i = 0; i < days && !st.ended; i++) E.tickDay(st, notes);
    } finally {
      delete st._offline;
    }
    const u1 = usersOf(st);
    return {
      days,
      cash: st.cash - before.cash,
      users: u1.total - before.users,
      subs: u1.subs - before.subs,
      churned: st.totals.churned - before.churned,
      newUsers: st.totals.newUsers - before.newUsers,
      notes: notes.filter((n) => ['research', 'level', 'quest', 'achievement', 'month', 'zeugnis', 'good', 'bad'].includes(n.type)),
    };
  };

  // =================================================================== Jahreszeugnis
  function grade(v, steps) {
    // steps: Schwellen für Note 1..5 (absteigend), sonst 6
    for (let i = 0; i < steps.length; i++) if (v >= steps[i]) return i + 1;
    return 6;
  }
  function yearReport(st, d, notes) {
    const year = st.day / (C.daysPerMonth * 12);
    const last3 = st.months.slice(-3);
    const rev = U.sum(last3.map((m) => m.revenue));
    const prof = U.sum(last3.map((m) => m.profit));
    let priceComp = 0;
    let pw = 0;
    SEG_IDS.forEach((s) =>
      PAID.forEach((t) => {
        const n = st.seg[s].users[t];
        const o = d.seg[s].tiers[t];
        if (n > 0 && o) {
          priceComp += n * o.comps.price;
          pw += n;
        }
      })
    );
    const fair = pw > 0 ? priceComp / pw : 0;
    const grades = {
      technik: grade(d.quality / Math.max(1, d.expect), [1.2, 1.05, 0.95, 0.8, 0.6]),
      beliebtheit: d.users < 10 ? 5 : grade(d.rating, [4.5, 4.0, 3.5, 3.0, 2.0]),
      fairness: pw < 1 ? 3 : grade(fair - (st.tiers.free.ads ? 4 : 0), [15, 8, 0, -8, -16]),
      finanzen: rev <= 0 ? 5 : grade(prof / rev, [0.3, 0.15, 0, -0.15, -0.4]),
      sicherheit: grade(d.safety, [70, 50, 30, 15, 5]),
    };
    const vals = Object.keys(grades).map((k) => grades[k]);
    const avg = U.sum(vals) / vals.length;
    const worst = Object.keys(grades).reduce((a, b) => (grades[a] >= grades[b] ? a : b));
    const best = Object.keys(grades).reduce((a, b) => (grades[a] <= grades[b] ? a : b));
    const R = D.ZEUGNIS.remarks;
    const remark =
      avg <= 1.8
        ? U.pick(st, R.top)
        : avg >= 4.5
          ? U.pick(st, R.flop)
          : U.pick(st, R[best].good) + ' ' + U.pick(st, R[worst].bad);
    const z = { year, grades, avg: U.round(avg, 1), remark: remark.replace(/\{bot\}/g, st.bot.name), day: st.day };
    st.zeugnisse.push(z);
    if (st.zeugnisse.length > 20) st.zeugnisse.shift();
    addNews(st, 'zeugnis', '📜', 'Jahreszeugnis ' + year + ': Durchschnitt ' + U.fmtDec(z.avg, 1));
    notes.push({ type: 'zeugnis', icon: '📜', title: 'Jahreszeugnis Jahr ' + year, text: 'Notendurchschnitt ' + U.fmtDec(z.avg, 1) + '. ' + z.remark, zeugnis: z });
  }

  // =================================================================== Speichern & Laden
  E.serialize = function (st) {
    const copy = Object.assign({}, st);
    delete copy._d;
    delete copy._offline;
    copy.savedAt = Date.now();
    st.savedAt = copy.savedAt;
    return JSON.stringify(copy);
  };
  E.summary = function (st) {
    const u = usersOf(st);
    return { day: st.day, bot: st.bot.name, users: Math.round(u.total), subs: Math.round(u.subs), cash: Math.round(st.cash), ended: st.ended ? st.ended.kind : null };
  };
  /** Liest einen Spielstand. Repariert fehlende Felder, gibt null bei Müll zurück. */
  E.deserialize = function (str) {
    let raw;
    try {
      raw = typeof str === 'string' ? JSON.parse(str) : str;
    } catch (e) {
      return null;
    }
    if (!raw || typeof raw !== 'object' || typeof raw.day !== 'number' || !raw.seg || !raw.tiers) return null;
    const base = E.newGame({ botName: raw.bot && raw.bot.name, personality: raw.bot && raw.bot.personality, hue: raw.bot && raw.bot.hue, seed: raw.rng, prestige: raw.prestige });
    const st = deepMerge(base, raw);
    // Zahlen säubern
    st.cash = U.safe(st.cash, 0);
    st.day = Math.max(0, Math.floor(U.safe(st.day, 0)));
    st.dayFrac = U.clamp(U.safe(st.dayFrac, 0), 0, 1);
    st.reputation = U.clamp(U.safe(st.reputation, 50), 0, 100);
    st.equity = U.clamp(U.safe(st.equity, 1), 0.01, 1);
    st.data = Math.max(0, U.safe(st.data, 0));
    if (!C.speeds.includes(st.speed)) st.speed = 1;
    if (!D.MODELS[st.model.idx]) st.model.idx = 0;
    st.model.quality = Math.max(1, U.safe(st.model.quality, C.startQuality));
    st.model.tune = U.clamp(U.safe(st.model.tune, 0), 0, C.feedbackCap);
    if (!LOC[st.location]) st.location = 'garage';
    Object.keys(st.servers).forEach((id) => {
      if (!SERV[id]) delete st.servers[id];
      else st.servers[id] = Math.max(0, Math.floor(U.safe(st.servers[id], 0)));
    });
    Object.keys(st.feat).forEach((id) => {
      if (!FEAT[id]) delete st.feat[id];
    });
    SEG_IDS.forEach((s) => {
      const ss = st.seg[s];
      ss.aware = U.clamp(U.safe(ss.aware, 0), 0, 1);
      ss.ex = Math.max(0, U.safe(ss.ex, 0));
      TIER_IDS.forEach((t) => {
        ss.users[t] = Math.max(0, U.safe(ss.users[t], 0));
        ss.sat[t] = U.clamp(U.safe(ss.sat[t], 60), 0, 100);
      });
    });
    TIER_IDS.forEach((t) => {
      const tt = st.tiers[t];
      tt.price = t === 'free' ? 0 : U.clamp(U.safe(tt.price, TIER[t].price), TIER[t].minPrice, TIER[t].maxPrice);
      Object.keys(tt.feats || {}).forEach((f) => {
        if (!FEAT[f]) delete tt.feats[f];
      });
    });
    if (st.research && !FEAT[st.research.id]) st.research = null;
    if (st.training && !D.MODELS[st.training.idx]) st.training = null;
    st.pending = Array.isArray(st.pending) ? st.pending.filter((p) => p && Array.isArray(p.choices) && p.choices.length) : [];
    st.v = C.saveVersion;
    return st;
  };
  function deepMerge(base, raw) {
    if (Array.isArray(base)) return Array.isArray(raw) ? raw : base;
    if (base && typeof base === 'object') {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
      const out = Object.assign({}, base);
      Object.keys(raw).forEach((k) => {
        out[k] = k in base ? deepMerge(base[k], raw[k]) : raw[k];
      });
      return out;
    }
    if (raw === undefined || raw === null) return base;
    if (typeof base === 'number' && typeof raw !== 'number') return base;
    return raw;
  }

  K.engine = E;
})((globalThis.KIT = globalThis.KIT || {}));
