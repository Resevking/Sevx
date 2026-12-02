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

console.log('\n' + passed + ' bestanden, ' + failed + ' fehlgeschlagen');
process.exit(failed ? 1 : 0);
