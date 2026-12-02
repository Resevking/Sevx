#!/usr/bin/env node
/* KI-Garage · Engine-Tests (ohne Browser)
   node tools/ki-garage/test-engine.js */
'use strict';
const path = require('path');
const { STRATEGIES, chooser } = require('./sim.js');
const { engine: E, util: U, data: D } = globalThis.KIT;

let failed = 0;
let passed = 0;
function check(name, cond, info) {
  if (cond) passed++;
  else {
    failed++;
    console.log('✗ ' + name + (info !== undefined ? ' → ' + JSON.stringify(info).slice(0, 300) : ''));
  }
}
function badNumbers(obj) {
  const bad = [];
  (function walk(o, p) {
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (typeof v === 'number' && !isFinite(v)) bad.push(p + '.' + k);
      else if (v && typeof v === 'object') walk(v, p + '.' + k);
    }
  })(obj, 'st');
  return bad;
}
function invariants(st, label) {
  const d = E.derive(st);
  check(label + ': keine NaN im Zustand', badNumbers(st).length === 0, badNumbers(st).slice(0, 5));
  check(label + ': keine NaN in derive', badNumbers({ d: { users: d.users, sat: d.sat, util: d.util, mrr: d.mrr, valuation: d.valuation, rating: d.rating, latency: d.latency } }).length === 0);
  E.SEG_IDS.forEach((s) => {
    const ss = st.seg[s];
    check(label + ': Bekanntheit 0–1 (' + s + ')', ss.aware >= 0 && ss.aware <= 1, ss.aware);
    E.TIER_IDS.forEach((t) => {
      check(label + ': Nutzer ≥ 0 (' + s + '/' + t + ')', ss.users[t] >= 0, ss.users[t]);
      check(label + ': Zufriedenheit 0–100 (' + s + '/' + t + ')', ss.sat[t] >= 0 && ss.sat[t] <= 100, ss.sat[t]);
    });
  });
  check(label + ': Ruf 0–100', st.reputation >= 0 && st.reputation <= 100, st.reputation);
  check(label + ': Anteil 0–1', st.equity > 0 && st.equity <= 1, st.equity);
  check(label + ': Sterne 1–5', d.rating >= 1 && d.rating <= 5, d.rating);
}

// 1) Strategien laufen ohne Fehler und halten die Invarianten
Object.keys(STRATEGIES).forEach((name) => {
  const st = E.newGame({ botName: 'Test', personality: 'nerd', seed: 7 });
  let err = null;
  try {
    for (let i = 0; i < 900 && !st.ended; i++) {
      STRATEGIES[name](st, E.derive(st));
      E.simulate(st, 1, chooser);
      if (i % 150 === 0) invariants(st, name + ' T' + st.day);
    }
  } catch (e) {
    err = e;
  }
  check(name + ': läuft ohne Exception', !err, err && String(err.stack).slice(0, 300));
  invariants(st, name + ' Ende');
});

// 2) Speichern & Laden
{
  const st = E.newGame({ seed: 3 });
  for (let i = 0; i < 400; i++) {
    STRATEGIES.balanced(st, E.derive(st));
    E.simulate(st, 1, chooser);
  }
  const json = E.serialize(st);
  check('Spielstand < 200 KB', json.length < 200 * 1024, json.length);
  const st2 = E.deserialize(json);
  check('Spielstand lädt', !!st2);
  const a = E.derive(st);
  const b = E.derive(st2);
  check('Laden erhält Nutzer', Math.abs(a.users - b.users) < 1e-6, [a.users, b.users]);
  check('Laden erhält Geld', Math.abs(st.cash - st2.cash) < 1e-6);
  check('Laden erhält Tag', st.day === st2.day);
  // gleiche Zukunft (deterministischer Zufall)
  E.simulate(st, 60, chooser);
  E.simulate(st2, 60, chooser);
  check('Gleiche Zukunft nach Laden (Seed im Spielstand)', Math.abs(E.derive(st).users - E.derive(st2).users) < 1e-3, [E.derive(st).users, E.derive(st2).users]);
  check('Müll ergibt null', E.deserialize('{kaputt') === null && E.deserialize('null') === null && E.deserialize('{"a":1}') === null);
  const partial = JSON.parse(json);
  delete partial.team;
  partial.cash = 'viel';
  partial.seg.schueler.users.free = -5;
  partial.tiers.plus.price = 99999;
  const st3 = E.deserialize(JSON.stringify(partial));
  check('Kaputte Felder werden repariert', st3 && typeof st3.cash === 'number' && st3.team && st3.seg.schueler.users.free === 0 && st3.tiers.plus.price <= D.TIERS[1].maxPrice, st3 && [st3.cash, st3.seg.schueler.users.free, st3.tiers.plus.price]);
  invariants(st3, 'repariert');
}

// 3) Aktionen verkraften Unsinn
{
  const st = E.newGame({ seed: 5 });
  const tries = [
    () => E.act.research(st, 'gibtsnicht'),
    () => E.act.buyServer(st, 'toaster'),
    () => E.act.sellServer(st, 'pod'),
    () => E.act.moveTo(st, 'mond'),
    () => E.act.hire(st, 'pirat'),
    () => E.act.fire(st, 'dev'),
    () => E.act.setPrice(st, 'free', 5),
    () => E.act.setPrice(st, 'gold', 5),
    () => E.act.setTierOn(st, 'business', true),
    () => E.act.setTierOn(st, 'free', false),
    () => E.act.setTierFeature(st, 'plus', 'video', true),
    () => E.act.setTierFeature(st, 'plus', 'smalltalk', false),
    () => E.act.campaign(st, 'welt'),
    () => E.act.expandWorld(st),
    () => E.act.buyDataset(st, 'nix'),
    () => E.act.startTraining(st, 5, 0.5),
    () => E.act.cancelTraining(st),
    () => E.act.feedback(st, 999, true),
    () => E.act.judgeCard(st, true),
    () => E.act.bailout(st),
    () => E.act.setSpeed(st, 99),
    () => E.act.setLimit(st, 7),
  ];
  tries.forEach((fn, i) => {
    let r;
    let err = null;
    try {
      r = fn();
    } catch (e) {
      err = e;
    }
    check('Aktion #' + i + ' wirft nicht', !err && r && typeof r.ok === 'boolean', err && String(err));
  });
  check('Free kann nicht abgeschaltet werden, wenn es das einzige Abo ist', E.act.setTierOn(st, 'free', false).ok === false);
  check('Business ist am Anfang gesperrt', E.act.setTierOn(st, 'business', true).ok === false);
  check('Extrempreise werden begrenzt', (E.act.setPrice(st, 'plus', 1e9), st.tiers.plus.price === D.TIERS[1].maxPrice) && (E.act.setPrice(st, 'plus', -3), st.tiers.plus.price === D.TIERS[1].minPrice));
}

// 4) Abo-Logik: Kündigungen hängen an der Zufriedenheit, Preiserhöhungen schmerzen
{
  let mono = true;
  for (let s = 0; s < 100; s += 5) if (E.churnRate(s, false) < E.churnRate(s + 5, false) - 1e-12) mono = false;
  check('Kündigungsrate sinkt mit der Zufriedenheit', mono);
  check('Zufriedene kündigen selten (< 3 %/Monat)', E.churnRate(80, false) < 0.03, E.churnRate(80, false));
  check('Unzufriedene kündigen oft (> 25 %/Monat)', E.churnRate(25, false) > 0.25, E.churnRate(25, false));

  const st = E.newGame({ seed: 9 });
  for (let i = 0; i < 300; i++) {
    STRATEGIES.balanced(st, E.derive(st));
    E.simulate(st, 1, chooser);
  }
  const subsBefore = E.derive(st).tierUsers.plus;
  const satBefore = st.seg.schueler.sat.plus;
  st.tiers.plus.lastChange = -999;
  const pv = E.previewPrice(st, 'plus', st.tiers.plus.price * 2);
  check('Vorschau sagt Sofort-Kündigungen voraus', pv && pv.leaveNow > 0, pv && pv.leaveNow);
  check('Vorschau: höherer Preis → weniger neue Abos', pv && pv.newPerMonthAfter <= pv.newPerMonthBefore + 1e-9, pv && [pv.newPerMonthBefore, pv.newPerMonthAfter]);
  check('Vorschau kennt Kosten pro Abo', pv && pv.costPerSub > 0, pv && pv.costPerSub);
  const r = E.act.setPrice(st, 'plus', st.tiers.plus.price * 2);
  check('Preis verdoppeln klappt', r.ok, r);
  check('Preiserhöhung kostet sofort Abonnenten', E.derive(st).tierUsers.plus < subsBefore, [subsBefore, E.derive(st).tierUsers.plus]);
  check('Preiserhöhung senkt die Laune', st.seg.schueler.sat.plus < satBefore, [satBefore, st.seg.schueler.sat.plus]);
  check('Preis-Sperre nach Änderung', E.act.setPrice(st, 'plus', 1.99).ok === false);
}

// 5) Jedes Ereignis mit jeder Wahl
{
  const base = E.newGame({ seed: 11 });
  for (let i = 0; i < 500; i++) {
    STRATEGIES.balanced(base, E.derive(base));
    E.simulate(base, 1, chooser);
  }
  const snap = E.serialize(base);
  D.EVENTS.forEach((ev) => {
    ev.choices.forEach((c, idx) => {
      const st = E.deserialize(snap);
      st.pending = [];
      // Ereignis direkt einreihen (Bedingungen ignorieren)
      st.tiers.business.on = true;
      const notes = [];
      let err = null;
      try {
        // queueEvent ist intern: über eine Mini-Kopie der Ereignislogik auslösen
        const saved = D.EVENTS.slice();
        D.EVENTS.length = 0;
        D.EVENTS.push(Object.assign({}, ev, { minDay: 0, maxDay: undefined, maxCash: undefined, minUsers: 0, minSubs: 0, minQ: 0, minRating: 0, month: null, location: null, risk: null, dataSharing: false, maxSafety: undefined, weight: 1, once: false, cooldown: 0 }));
        const oldChance = D.CONFIG.eventChancePerDay;
        D.CONFIG.eventChancePerDay = 1;
        st.lastEventDay = -999;
        let guard = 0;
        while (!st.pending.length && guard++ < 50) E.tickDay(st, notes);
        D.CONFIG.eventChancePerDay = oldChance;
        D.EVENTS.length = 0;
        saved.forEach((x) => D.EVENTS.push(x));
        if (st.pending.length) {
          const p = st.pending[0];
          check('Ereignis ' + ev.id + ': Text ohne Platzhalter', !/\{\w+\}/.test(p.title + p.text), p.text);
          check('Ereignis ' + ev.id + ': Hinweise ohne NaN', p.choices.every((c2) => !/NaN|undefined/.test(c2.hint)), p.choices.map((c2) => c2.hint));
          p.choices[idx].disabled = false;
          E.choose(st, idx, notes);
          E.simulate(st, 5, chooser);
        } else check('Ereignis ' + ev.id + ' lässt sich auslösen', false);
      } catch (e) {
        err = e;
      }
      check('Ereignis ' + ev.id + ' Wahl ' + idx + ' ohne Fehler', !err, err && String(err.stack).slice(0, 300));
      invariants(st, 'nach ' + ev.id + '/' + idx);
    });
  });
}

// 6) Quests, Tabs, Offline, Zeugnis, Enden
{
  const st = E.newGame({ seed: 13 });
  const d = E.derive(st);
  D.QUESTS.forEach((q) => {
    const p = E.questProgress(st, d, q);
    check('Quest ' + q.id + ' Fortschritt 0–1', p.frac >= 0 && p.frac <= 1, p);
  });
  const t = E.tabs(st);
  check('Am Anfang nur Bot-Tab', t.bot && !t.funktionen && !t.server && !t.abos && !t.firma, t);
  const off0 = E.offline(st, 5 * 60000);
  check('Offline < 15 min: nichts', off0 === null);
  const day0 = st.day;
  const off = E.offline(st, 10 * 3600000);
  check('Offline 10 h: höchstens 5 Tage', off && off.days === 5 && st.day === day0 + 5, off);
  check('Offline: keine Ereignisse', st.pending.length === 0);

  const st2 = E.newGame({ seed: 17 });
  const notes = E.simulate(st2, 361, chooser);
  check('Jahreszeugnis nach einem Jahr', st2.zeugnisse.length === 1 && notes.some((n) => n.type === 'zeugnis'), st2.zeugnisse);
  const z = st2.zeugnisse[0];
  check('Zeugnis-Noten 1–6', z && Object.values(z.grades).every((g) => g >= 1 && g <= 6), z);

  // Superhirn erzwingen
  ['good', 'chaos'].forEach((kind) => {
    const s3 = E.newGame({ seed: 19 });
    s3.feat.alignment = s3.feat.agenten = s3.feat.chips = true;
    s3.model.quality = 200;
    if (kind === 'good') {
      s3.safetyBonus = 80;
      s3.reputation = 80;
    } else {
      s3.safetyBonus = 0;
      s3.reputation = 30;
      delete s3.feat.alignment;
    }
    s3.cash = 1e9;
    s3.research = { id: 'superhirn', progress: 0, total: 1 };
    const n = [];
    E.tickDay(s3, n);
    check('Superhirn-Ende ' + kind, s3.ended && s3.ended.kind === kind, s3.ended);
    check('Prestige-Punkte ≥ 0 (' + kind + ')', E.prestigePoints(s3) >= 0);
  });
  // Pleite
  const s4 = E.newGame({ seed: 23 });
  s4.cash = -1e6;
  for (let i = 0; i < D.CONFIG.bankruptDays + 2 && !s4.ended; i++) E.tickDay(s4, []);
  check('Pleite nach überzogenem Dispo', s4.ended && s4.ended.kind === 'bankrupt', s4.ended);
  // Notkredit
  const s5 = E.newGame({ seed: 29 });
  s5.cash = -100;
  check('Tante Tera hilft einmal', E.act.bailout(s5).ok && s5.cash > 0 && !E.act.bailout((s5.cash = -1, s5)).ok);
}

// 7) Preisvorschau: ehrliches „vorher“ bei ausgeschaltetem Abo, echte Laune „jetzt“ (gameplay-copy F01, F17)
{
  const st = E.newGame({ seed: 2 });
  for (let i = 0; i < 35; i++) {
    E.act.chatMessage(st, 'user', 'Hallo');
    if (E.campaignStatus(st, 'post').ok) E.act.campaign(st, 'post');
    E.simulate(st, 1, chooser);
  }
  check('Vorschau-Test: Plus ist noch aus', !st.tiers.plus.on);
  const same = E.previewPrice(st, 'plus', st.tiers.plus.price);
  const up = E.previewPrice(st, 'plus', 7.49);
  check('Vorschau (aus): off und basePrice', same.off === true && same.basePrice === st.tiers.plus.price && up.basePrice === st.tiers.plus.price, [same.off, same.basePrice]);
  check('Vorschau (aus): ohne Abonnenten ist satNow null', same.satNow === null, same.satNow);
  check('Vorschau (aus): gleicher Preis → vorher = nachher', Math.abs(same.satBefore - same.satAfter) < 1e-9 && Math.abs(same.newPerMonthBefore - same.newPerMonthAfter) < 1e-9 && Math.abs(same.churnBefore - same.churnAfter) < 1e-12 && Math.abs(same.mrrIn3Before - same.mrrIn3After) < 1e-9, same);
  check('Vorschau (aus): „vorher“ ist kein Dummy (50 %, 0 neue Abos)', same.satBefore !== 50 && same.newPerMonthBefore > 0 && same.mrrIn3Before > 0, [same.satBefore, same.newPerMonthBefore]);
  check('Vorschau (aus): teurer → weniger Laune, mehr Kündigungen, weniger neue Abos', up.satAfter < up.satBefore && up.churnAfter > up.churnBefore && up.newPerMonthAfter < up.newPerMonthBefore, up);
  check('Vorschau (aus): kein Preisschock ohne Kunden', up.leaveNow === 0 && up.satDrop === 0, [up.leaveNow, up.satDrop]);
  // eingeschaltet, mit Abonnenten
  E.act.setTierOn(st, 'plus', true);
  E.simulate(st, 40, chooser);
  st.tiers.plus.lastChange = -999;
  const pv = E.previewPrice(st, 'plus', st.tiers.plus.price + 1);
  let n = 0;
  let s = 0;
  E.SEG_IDS.forEach((sg) => {
    const u = st.seg[sg].users.plus;
    if (u > 0) {
      n += u;
      s += u * st.seg[sg].sat.plus;
    }
  });
  check('Vorschau (an): off false, Abonnenten da', pv.off === false && pv.subsNow > 0.5, [pv.off, pv.subsNow]);
  check('Vorschau (an): satNow = echte gewichtete Laune', typeof pv.satNow === 'number' && Math.abs(pv.satNow - s / n) < 1e-9, [pv.satNow, s / n]);
  check('Vorschau (an): satBefore bleibt die Ziel-Laune', typeof pv.satBefore === 'number' && pv.satBefore >= 0 && pv.satBefore <= 100);
}

// 8) Training: Last für die Nutzer je Anteil, Rechenzeit, Mindestdauer (gameplay-copy F03, mobile-ux UX-04)
{
  const st = E.newGame({ seed: 4 });
  for (let i = 0; i < 20; i++) {
    E.act.chatMessage(st, 'user', 'Hallo');
    E.simulate(st, 1, chooser);
  }
  const d = E.derive(st);
  const p = E.trainingPreview(st, 1, 0.5);
  check('Trainingsvorschau: eine Option je Anteil', Array.isArray(p.options) && p.options.length === D.CONFIG.trainShares.length && p.options.every((o, i) => o.share === D.CONFIG.trainShares[i]), p.options);
  check('Trainingsvorschau: userLoad = Bedarf ÷ Rest-Leistung', p.options.filter((o) => o.share < 1).every((o) => Math.abs(o.userLoad - d.load / (d.capacityRaw * (1 - o.share))) < 1e-9), p.options);
  check('Trainingsvorschau: mehr Anteil → mehr Last', p.options.every((o, i) => i === 0 || o.userLoad >= p.options[i - 1].userLoad));
  const full = p.options[p.options.length - 1];
  check('Trainingsvorschau: 100 % mit Nutzern → offline, Last unendlich', d.users > 0 && full.offline === true && full.userLoad === Infinity, full);
  check('Trainingsvorschau: 50 % nicht offline', p.offline === false && p.userLoad === p.options[1].userLoad, [p.offline, p.userLoad]);
  check('Trainingsvorschau: Mindestdauer bekannt', p.minDays === D.MODELS[1].minDays && p.days >= p.minDays, [p.minDays, p.days]);
  E.act.buyDataset(st, 'wiki');
  st.cash = 5000;
  check('Training startet', E.act.startTraining(st, 1, 0.5).ok);
  let ti = E.derive(st).trainingInfo;
  check('trainingInfo: Rechenarbeit offen', ti.computeDone === false && ti.minDaysLeft === D.MODELS[1].minDays && ti.daysLeft >= ti.minDaysLeft, ti);
  const r1 = E.act.buyTrainCompute(st, 1);
  ti = E.derive(st).trainingInfo;
  check('Rechenzeit mieten klappt und nennt die Mindestdauer', r1.ok && /Mindestdauer/.test(r1.msg), r1);
  check('trainingInfo: Rechenarbeit fertig, Mindestdauer bleibt', ti.computeDone === true && ti.computeDaysLeft === 0 && ti.minDaysLeft === D.MODELS[1].minDays && ti.daysLeft === ti.minDaysLeft, ti);
  check('Nichts mehr zu mieten → Kosten 0', E.trainComputeCost(st, 1) === 0);
  const cash = st.cash;
  const r2 = E.act.buyTrainCompute(st, 1);
  check('Zweites Mieten scheitert mit Begründung', !r2.ok && /schon komplett/.test(r2.msg) && st.cash === cash, r2);
  for (let i = 0; i < D.MODELS[1].minDays && st.training; i++) E.tickDay(st, []);
  check('Training endet nach der Mindestdauer', !st.training && st.model.idx === 1, st.training);
}

// 9) Ziele: außer der Reihe, höchstens 2 Meldungen pro Tag, Belohnung genau einmal (gameplay-copy F07, F15)
{
  const st = E.newGame({ seed: 4 });
  const f1 = D.QUESTS.find((q) => q.id === 'feature1');
  const p0 = E.questProgress(st, E.derive(st), f1);
  check('„Erste Funktion“ startet bei 0/1', p0.cur === 0 && p0.goal === 1 && p0.frac === 0, p0);
  st.cash = 1e6;
  E.act.buyServer(st, 'gamingpc');
  E.act.moveTo(st, 'buero');
  E.act.hire(st, 'support');
  const cash0 = st.cash;
  const notes = [];
  E.checkQuests(st, notes);
  const qn = notes.filter((n) => n.type === 'quest');
  const rewards = ['server', 'umzug', 'team'].reduce((a, id) => a + (D.QUESTS.find((q) => q.id === id).reward.cash || 0), 0);
  check('Spätere Ziele zählen sofort (außer der Reihe)', ['server', 'umzug', 'team'].every((id) => E.questIsDone(st, id)) && st.quest === 0, st.questDone);
  check('Belohnungen sofort gezahlt', Math.abs(st.cash - cash0 - rewards) < 1e-6, [st.cash - cash0, rewards]);
  check('Höchstens 2 Ziel-Meldungen pro Tag', qn.length === 2 && st.questQueue.length === 1, [qn.map((n) => n.title), st.questQueue]);
  const again = [];
  E.checkQuests(st, again);
  check('Am selben Tag keine weitere Meldung, kein zweites Geld', again.length === 0 && Math.abs(st.cash - cash0 - rewards) < 1e-6, again);
  E.act.chatMessage(st, 'user', 'Hallo');
  const n2 = [];
  E.tickDay(st, n2);
  check('Nächster Tag: Rest der Meldungen + neues Ziel', n2.filter((n) => n.type === 'quest').length === 2 && st.questQueue.length === 0 && st.quest === 1, [n2.filter((n) => n.type === 'quest').map((n) => n.title), st.quest]);
  check('Ziel-Meldung bringt den Tipp mit', n2.filter((n) => n.type === 'quest').some((n) => typeof n.tip === 'string' && n.tip.length > 0));
  check('questState / questsDone', E.questState(st, 0) === 'done' && E.questState(st, 1) === 'cur' && E.questState(st, 2) === 'todo' && E.questState(st, 6) === 'done' && E.questsDone(st) === 4, D.QUESTS.map((q, i) => E.questState(st, i)));
  const t = E.tabs(st);
  check('Tabs folgen den Zielen: Funktionen offen, Firma zu', t.funktionen && !t.firma && !t.abos, t);
  const st2 = E.deserialize(E.serialize(st));
  check('Ziele überleben Speichern/Laden', st2.quest === st.quest && JSON.stringify(st2.questDone) === JSON.stringify(st.questDone));
  const raw = JSON.parse(E.serialize(st));
  delete raw.questDone;
  delete raw.questQueue;
  delete raw.questToday;
  raw.quest = 5;
  const st3 = E.deserialize(JSON.stringify(raw));
  const c3 = st3.cash;
  E.checkQuests(st3, []);
  // Ein alter Spielstand kennt nur den Index: Ziele davor sind bezahlt, erfüllte spätere Ziele gibt es jetzt (einmal).
  const later = D.QUESTS.slice(5).filter((q) => E.questIsDone(st3, q.id)).reduce((a, q) => a + ((q.reward || {}).cash || 0), 0);
  check('Alter Spielstand: Ziele vor dem aktuellen gelten als geschafft, ohne neues Geld dafür', st3.quest >= 5 && D.QUESTS.slice(0, 5).every((q) => E.questIsDone(st3, q.id)) && Math.abs(st3.cash - c3 - later) < 1e-6, [st3.quest, st3.cash - c3, later]);
  // In einem langen Spiel: jede Belohnung genau einmal, höchstens 2 Meldungen pro Tag
  const g = E.newGame({ seed: 21 });
  const perDay = {};
  const seen = {};
  let dup = false;
  for (let i = 0; i < 700 && !g.ended; i++) {
    STRATEGIES.balanced(g, E.derive(g));
    const ns = E.simulate(g, 1, chooser);
    ns.filter((n) => n.type === 'quest').forEach((n) => {
      perDay[g.day] = (perDay[g.day] || 0) + 1;
      if (seen[n.quest]) dup = true;
      seen[n.quest] = true;
    });
  }
  check('Langes Spiel: jede Ziel-Meldung nur einmal', !dup);
  check('Langes Spiel: höchstens 2 Ziel-Meldungen pro Tag', Object.keys(perDay).every((k) => perDay[k] <= 2), perDay);
  check('Langes Spiel: aktuelles Ziel = erstes offenes', g.quest === D.QUESTS.findIndex((q) => !E.questIsDone(g, q.id)) || (g.quest === D.QUESTS.length && E.questsDone(g) === D.QUESTS.length), g.quest);
}

// 10) Gesperrte Tabs nennen die echte Bedingung (mobile-ux UX-14)
{
  const st = E.newGame({ seed: 4 });
  const ids = ['bot', 'funktionen', 'server', 'firma', 'abos'];
  const consistent = (s) => {
    const t = E.tabs(s);
    return ids.every((id) => (E.tabLockReason(s, id) === null) === !!t[id]);
  };
  check('Sperr-Grund passt zu E.tabs (Start)', consistent(st));
  check('Abos-Sperre nennt „Die ersten Fans“', /„Die ersten Fans“/.test(E.tabLockReason(st, 'abos')) && /in 29 Tagen/.test(E.tabLockReason(st, 'abos')), E.tabLockReason(st, 'abos'));
  check('Firma-Sperre nennt „Klüger werden“', /„Klüger werden“/.test(E.tabLockReason(st, 'firma')), E.tabLockReason(st, 'firma'));
  check('Bot ist nie gesperrt', E.tabLockReason(st, 'bot') === null && E.tabLockReason(st, 'gibtsnicht') === null);
  st.questDone.users50 = 0;
  check('Abos öffnet nach „Die ersten Fans“, auch außer der Reihe', E.tabs(st).abos && E.tabLockReason(st, 'abos') === null);
  st.day = 21;
  check('Firma öffnet spätestens an Tag 21', E.tabs(st).firma && consistent(st));
}

// 11) Pro/Business: Freischaltung mit einmaliger Meldung (gameplay-copy F14)
{
  const st = E.newGame({ seed: 8 });
  E.act.setTierOn(st, 'plus', true);
  st.seg.schueler.users.plus = 60;
  const n1 = [];
  E.tickDay(st, n1);
  const un = n1.filter((n) => n.unlock === 'pro');
  check('Pro-Freischaltung meldet sich', un.length === 1 && un[0].type === 'good' && un[0].tab === 'abos' && /Abos/.test(un[0].text) && /50 Abonnenten/.test(un[0].text), un);
  const n2 = [];
  E.tickDay(st, n2);
  check('…nur einmal', n2.filter((n) => n.unlock).length === 0);
  st.seg.schueler.users.plus = 10;
  check('Pro bleibt freigeschaltet, auch wenn Abonnenten gehen', E.tierUnlocked(st, 'pro'));
  st.feat.code = true;
  const n3 = [];
  E.tickDay(st, n3);
  const bn = n3.filter((n) => n.unlock === 'business');
  check('Business-Freischaltung nennt die Funktion', bn.length === 1 && /Code-Assistent/.test(bn[0].text), bn);
  const st2 = E.deserialize(E.serialize(st));
  const n4 = [];
  E.tickDay(st2, n4);
  check('Nach dem Laden keine zweite Meldung', n4.filter((n) => n.unlock).length === 0);
}

// 12) Texte: Ereignis-Hinweise, Monatsbericht, Server-Platz, Wortwahl (gameplay-copy F05, F06, F08, F10, F12, F16, F18, F19; mobile-ux UX-16)
{
  const st = E.newGame({ seed: 4 });
  const ev = (id) => D.EVENTS.find((e) => e.id === id);
  const hint = (id, i, s) => E.effectHint(ev(id).choices[i].effects, s);
  check('Hinweis nennt die Dauer', /Kapazität −95\s%\sfür 2 Tage/.test(hint('stromausfall', 1, st)) && /Laune −4 für 6 Tage/.test(hint('stromausfall', 1, st)), hint('stromausfall', 1, st));
  check('Hinweis nennt die Zielgruppe', /\(nur Alltags-Leute\)/.test(hint('kuchen', 1, st)), hint('kuchen', 1, st));
  check('Forschung: ohne laufende Forschung kein Hinweis', !/Forschung/.test(hint('auftrag_baeckerei', 0, st)), hint('auftrag_baeckerei', 0, st));
  st.research = { id: 'witze', progress: 0, total: 3 };
  check('Forschung: Verzögerung als „+2 Tage“', /Forschung \+2 Tage/.test(hint('auftrag_baeckerei', 0, st)), hint('auftrag_baeckerei', 0, st));
  check('Forschung: Beschleunigung als „−2 Tage“', /Forschung −2 Tage/.test(E.effectHint({ research: 2 }, st)));
  st.research = null;
  // Monatsbericht: Einzahl
  E.act.setTierOn(st, 'plus', true);
  st.day = 29;
  st.month.churned = 1;
  st.month.churnReasons = { price: 1, normal: 0 };
  const mn = [];
  E.tickDay(st, mn);
  const mt = (mn.find((n) => n.type === 'month') || {}).text || '';
  check('Monatsbericht: „1 Kündigung“ mit nur echtem Grund', /1 Kündigung \(Grund: zu teuer\)/.test(mt) && !/Kündigungen/.test(mt) && !/ohne besonderen Grund/.test(mt), mt);
  // Überlastung durch ein Ereignis nennt die Ursache
  const s2 = E.newGame({ seed: 4 });
  s2.seg.schueler.users.free = 260;
  s2.pending.push({ id: 'stromausfall', icon: '🔌', title: 'Sicherung raus!', text: '', day: s2.day, choices: [{ label: 'Warten', effects: { capMult: { mult: 0.05, days: 2 } }, hint: '', disabled: false }] });
  E.choose(s2, 0, []);
  const wn = [];
  E.tickDay(s2, wn);
  const w = wn.find((n) => n.type === 'warn' && n.tab === 'server');
  check('Überlastung durch Stromausfall nennt die Ursache', w && /„Sicherung raus!“/.test(w.text) && /noch 1 Tag/.test(w.text), w);
  // Server-Platz: kein „Zieh um!“, wenn Umziehen nicht geht
  const s3 = E.newGame({ seed: 8 });
  s3.cash = 1e9;
  s3.location = 'campus';
  s3.servers = { laptop: 1, pod: 49 };
  const why1 = E.serverAvailable(s3, 'pod').reason;
  check('Campus voll ohne Chips: Hinweis auf Quanten-Kern statt „Zieh um!“', !/Zieh um/.test(why1) && /Quanten-Kern/.test(why1), why1);
  s3.feat.chips = true;
  const why2 = E.serverAvailable(s3, 'quantum').reason;
  check('Quanten-Kern ohne Platz: verkauf alte Server', /Verkauf alte Server/.test(why2) && /20 freie Plätze/.test(why2), why2);
  check('moveStatus nennt fehlenden Quanten-Kern', !E.moveStatus(s3, 'orbit').ok && E.moveStatus(s3, 'orbit').need === 'quantum');
  s3.location = 'orbit';
  s3.servers = { laptop: 1, quantum: 1, pod: 248 };
  const why3 = E.serverAvailable(s3, 'pod').reason;
  check('Orbit voll: kein Umzug mehr, Cloud oder verkaufen', !/Zieh um/.test(why3) && /Cloud/.test(why3), why3);
  const s4 = E.newGame({ seed: 8 });
  s4.servers = { laptop: 1, gamingpc: 2 };
  check('Garage voll: „Zieh um!“ (geht ja)', /Zieh um!/.test(E.serverAvailable(s4, 'gamingpc').reason) && E.moveStatus(s4, 'buero').ok === true && !E.moveStatus(s4, 'buero').need);
  // Wortwahl in allen Daten-Texten
  const texts = [];
  (function walk(o) {
    if (typeof o === 'string') texts.push(o);
    else if (o && typeof o === 'object') Object.keys(o).forEach((k) => walk(o[k]));
  })(D);
  const all = texts.join('\n');
  check('Keine unpassenden Wörter mehr', !/Flüchtling|Shitstorm|Goldberg|not amused|Fair Use|Zufriedenheit|Kann nicht mal|Sauere/.test(all), all.match(/Flüchtling|Shitstorm|Goldberg|not amused|Fair Use|Zufriedenheit|Kann nicht mal|Sauere/));
  check('Keine geraden Anführungszeichen in Daten-Texten', texts.every((x) => x.indexOf('"') < 0), texts.filter((x) => x.indexOf('"') >= 0));
  check('Jedes „ wird mit “ geschlossen', texts.every((x) => (x.match(/„/g) || []).length === (x.match(/“/g) || []).length), texts.filter((x) => (x.match(/„/g) || []).length !== (x.match(/“/g) || []).length));
  check('„Hallo Welt“ nur noch als Erfolg', D.QUESTS.every((q) => q.title !== 'Hallo Welt') && D.ACHIEVEMENTS.some((a) => a.name === 'Hallo Welt'));
  check('👍/👎-Ziel nennt Chat und Swipe', /Chat/.test(D.QUESTS.find((q) => q.id === 'feedback').goal) && /Swipe/.test(D.QUESTS.find((q) => q.id === 'feedback').goal));
  check('Schwarze Zahlen: Werbung zählt zu den Kosten', /Werbung/.test(D.QUESTS.find((q) => q.id === 'profit').tip));
  // 👍/👎 im Chat: Daten, kein IQ; Swipe: IQ – beides zählt fürs Ziel
  const s5 = E.newGame({ seed: 4 });
  E.act.chatMessage(s5, 'bot', 'Bip.');
  const tune0 = s5.model.tune;
  const fb = E.act.feedback(s5, s5.chat.log.length - 1, true);
  check('Chat-👍: Daten fürs nächste Modell, kein IQ', fb.ok && /nächste Modell/.test(fb.msg) && s5.model.tune === tune0 && s5.totals.feedback === 1, [fb, s5.model.tune]);
  E.act.judgeCard(s5, true);
  check('Swipe richtig: Feinschliff + zählt fürs Ziel', s5.model.tune > tune0 && s5.totals.feedback === 2, [s5.model.tune, s5.totals.feedback]);
  // Bewertungen und Nachrichten aus einem langen Spiel: keine Platzhalter, keine geraden Anführungszeichen
  const g = E.newGame({ seed: 31 });
  const allNotes = [];
  for (let i = 0; i < 500 && !g.ended; i++) {
    STRATEGIES.balanced(g, E.derive(g));
    E.simulate(g, 1, chooser).forEach((n) => allNotes.push(n));
  }
  const out = g.reviews.map((r) => r.text).concat(g.news.map((n) => n.text), allNotes.map((n) => (n.title || '') + ' ' + (n.text || '')));
  check('Spieltexte ohne Platzhalter', out.every((x) => !/\{\w+\}|undefined|NaN/.test(x)), out.filter((x) => /\{\w+\}|undefined|NaN/.test(x)));
  check('Spieltexte ohne gerade Anführungszeichen', out.every((x) => x.indexOf('"') < 0), out.filter((x) => x.indexOf('"') >= 0));
  check('Kein „1 Kündigungen“', out.every((x) => !/(^|[^\d.])1 Kündigungen/.test(x)), out.filter((x) => /(^|[^\d.])1 Kündigungen/.test(x)));
}

// 13) Spielstand von außen: nur saubere Typen (code F3)
{
  const XSS = '<img src=x onerror=alert(1)>';
  const st = E.newGame({ seed: 5 });
  for (let i = 0; i < 400; i++) {
    STRATEGIES.balanced(st, E.derive(st));
    E.simulate(st, 1, chooser);
  }
  // a) Rundlauf eines echten Spielstands ist verlustfrei
  E.act.chatMessage(st, 'bot', 'Kunst!', { mi: 1, art: '🐱', frames: ['a', 'b'], melody: [[440, 0.2], [0, 0.1]], action: { type: 'setPrice', tier: 'plus', price: 5.99, args: ['plus', 5.99], label: 'Plus auf 5,99 €' }, intent: 'draw', note: 'Hinweis' });
  st.flags.ui = { seen: { bot: 1, abos: 1 } };
  const json = E.serialize(st);
  const sameData = (a, b) => {
    if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b)) return false;
    if (!a || typeof a !== 'object') return a === b;
    const ka = Object.keys(a);
    return ka.length === Object.keys(b).length && ka.every((k) => k in b && sameData(a[k], b[k]));
  };
  check('Rundlauf: Spielstand bleibt gleich', sameData(JSON.parse(JSON.stringify(E.deserialize(json))), JSON.parse(json)));
  // b) Vergifteter Spielstand
  const evil = JSON.parse(json);
  (function poison(o, depth) {
    if (depth > 8 || !o || typeof o !== 'object') return;
    Object.keys(o).forEach((k) => {
      const v = o[k];
      if (typeof v === 'number') o[k] = XSS;
      else if (typeof v === 'string') o[k] = { evil: XSS };
      else if (typeof v === 'boolean') o[k] = XSS;
      else poison(v, depth + 1);
    });
  })(evil, 0);
  evil.day = 400;
  evil.achievements = { hallo_welt: XSS, umzug: 12, gibtsnicht: 3 };
  evil.reviews = [{ day: 1, seg: 'schueler', tier: 'plus', stars: '5"><img src=x onerror=alert(2)>', text: 'ok', name: 'Mia', kind: 'praise', key: 'fun' }, null, 7, XSS, { seg: XSS, tier: 'plus' }];
  evil.zeugnisse = [{ year: XSS, grades: { technik: XSS, fairness: 2 }, avg: XSS, remark: { x: 1 }, day: 1 }];
  evil.prestige = { points: XSS, runs: { x: 1 }, perks: { kapital: XSS, forscher: 99, gibtsnicht: 2 } };
  evil.pending = [{ id: 'x', choices: [null] }, { id: 'kuchen', title: XSS, choices: [{ label: XSS, effects: { cash: XSS, flag: 'tabs', mood: { value: XSS, days: XSS, seg: XSS } } }] }];
  evil.chat = { log: [{ from: 'bot', text: XSS, mi: XSS, rated: XSS, melody: [[XSS, 1], [440, 0.2]], frames: [XSS, 5] }, { from: XSS, text: 'x' }, null], memory: { name: { x: 1 }, likes: [XSS, 5], facts: { a: 5 } } };
  evil.flags = { tabs: XSS, ada: XSS, lowRep: true, ui: { seen: { bot: 1 } } };
  evil.training = { idx: XSS };
  evil.research = { id: 'constructor', progress: 1, total: 2 };
  evil.ended = { kind: XSS };
  evil._offline = true;
  const evilJson = JSON.stringify(evil).replace('"achievements":{', '"achievements":{"__proto__":{"polluted":"' + XSS.replace(/"/g, '') + '"},');
  const s2 = E.deserialize(evilJson);
  check('Vergifteter Spielstand lädt', !!s2);
  const tpl = E.newGame({ seed: 1 });
  const wrong = [];
  (function walk(t, v, p) {
    if (typeof t === 'number') {
      if (typeof v !== 'number' || !isFinite(v)) wrong.push(p);
    } else if (typeof t === 'string') {
      if (typeof v !== 'string') wrong.push(p);
    } else if (typeof t === 'boolean') {
      if (typeof v !== 'boolean') wrong.push(p);
    } else if (t && typeof t === 'object' && !Array.isArray(t)) Object.keys(t).forEach((k) => walk(t[k], v && v[k], p + '.' + k));
  })(tpl, s2, 'st');
  check('Alle Zahl-/Text-/Schalter-Felder der Vorlage haben den richtigen Typ', wrong.length === 0, wrong.slice(0, 10));
  const odd = [];
  (function leaves(v, p) {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
    if (typeof v === 'number') {
      if (!isFinite(v)) odd.push(p);
    } else if (v && typeof v === 'object') Object.keys(v).forEach((k) => leaves(v[k], p + '.' + k));
    else odd.push(p + ' (' + typeof v + ')');
  })(s2, 'st');
  check('Überall nur Text, endliche Zahl, Schalter oder null', odd.length === 0, odd.slice(0, 10));
  check('Keine Prototyp-Verschmutzung', ({}).polluted === undefined && s2.achievements.polluted === undefined && Object.getPrototypeOf(s2.achievements) === Object.prototype);
  check('Erfolge: nur bekannte, nur Zahlen', Object.keys(s2.achievements).every((k) => D.ACHIEVEMENTS.some((a) => a.id === k) && typeof s2.achievements[k] === 'number') && s2.achievements.umzug === 12 && s2.achievements.hallo_welt === undefined, s2.achievements);
  check('Bewertungen: Sterne 1–5 als Zahl, Müll raus', s2.reviews.length === 1 && Number.isInteger(s2.reviews[0].stars) && s2.reviews[0].stars >= 1 && s2.reviews[0].stars <= 5, s2.reviews);
  check('Zeugnisse: Jahr und Noten als Zahlen', s2.zeugnisse.length === 1 && Number.isInteger(s2.zeugnisse[0].year) && Object.values(s2.zeugnisse[0].grades).every((g) => Number.isInteger(g) && g >= 1 && g <= 6) && typeof s2.zeugnisse[0].remark === 'string', s2.zeugnisse);
  check('Prestige: Punkte, Läufe, Perks als Zahlen', s2.prestige.points === 0 && s2.prestige.runs === 0 && s2.prestige.perks.forscher === 5 && s2.prestige.perks.kapital === undefined && s2.prestige.perks.gibtsnicht === undefined, s2.prestige);
  check('Ereignisse ohne gültige Wahl fliegen raus', s2.pending.length === 1 && s2.pending[0].choices.every((c) => c && typeof c.label === 'string' && c.effects.cash === undefined && c.effects.flag === undefined), s2.pending);
  check('Chat: nur saubere Nachrichten', s2.chat.log.length === 1 && s2.chat.log[0].mi === undefined && s2.chat.log[0].rated === undefined && s2.chat.log[0].melody.length === 1 && s2.chat.log[0].frames.length === 1 && s2.chat.memory.name === null, s2.chat);
  check('Flags: keine Texte, Tabs als Objekt', s2.flags.ada === undefined && s2.flags.lowRep === true && (s2.flags.tabs === undefined || typeof s2.flags.tabs === 'object'), s2.flags);
  check('null-Felder: training, research, ended', s2.training === null && s2.research === null && s2.ended === null);
  check('Interne Felder (_…) werden nicht geladen', !('_offline' in s2));
  const typesOk = (arr, spec) => arr.every((x) => Object.keys(spec).every((k) => typeof x[k] === spec[k]));
  check('Listen: news/history/months mit sauberen Typen', typesOk(s2.news, { day: 'number', text: 'string', icon: 'string' }) && typeof s2.history.length === 'number' && typesOk(s2.history, { d: 'number', u: 'number' }) && typesOk(s2.months, { m: 'number', revenue: 'number', churnReasons: 'object' }));
  let err = null;
  try {
    E.simulate(s2, 30, chooser);
  } catch (e) {
    err = e;
  }
  check('Vergifteter Spielstand spielt weiter', !err, err && String(err.stack).slice(0, 300));
  invariants(s2, 'nach vergiftetem Laden');
  check('Nur ein Objekt reicht nicht', E.deserialize('[]') === null && E.deserialize('{"day":"1","seg":{},"tiers":{}}') === null);
  // c) Absurd große Zahlen schaukeln sich nicht zu Unendlich/NaN auf
  const huge = JSON.parse(json);
  huge.cash = 1e300;
  huge.data = 1e300;
  huge.model.quality = 1e300;
  huge.team.support = 1e300;
  huge.seg.schueler.users.free = 1e300;
  huge.seg.firmen.users.plus = 1e300;
  huge.day = 1e300;
  const s3 = E.deserialize(JSON.stringify(huge));
  let err3 = null;
  try {
    E.simulate(s3, 30, chooser);
  } catch (e) {
    err3 = e;
  }
  check('Riesenzahlen: läuft ohne Fehler', !err3, err3 && String(err3.stack).slice(0, 300));
  invariants(s3, 'nach Riesenzahlen');
}

console.log('\n' + passed + ' bestanden, ' + failed + ' fehlgeschlagen');
process.exit(failed ? 1 : 0);
