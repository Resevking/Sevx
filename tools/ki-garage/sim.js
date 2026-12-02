#!/usr/bin/env node
/* KI-Garage · Balancing-Simulation
   Lässt verschiedene Spielertypen ohne Grafik durchs Spiel laufen und misst, wie es ihnen geht.

   node tools/ki-garage/sim.js                 → alle Strategien, je 3 Durchläufe, Zusammenfassung
   node tools/ki-garage/sim.js balanced 6 42   → eine Strategie, 6 Spieljahre, Seed 42, mit Verlauf

   Strategien:
     balanced     vernünftig: Server rechtzeitig, faire Preise, Forschung nach Nutzen
     greedy       Wucherer: Preise beim Dreifachen der Zahlungsbereitschaft
     cheap        Geizhals: Mindestpreise, Free unbegrenzt
     servermuffel kauft nie Server
     idle         macht nach dem Start nichts mehr */
'use strict';
const path = require('path');
const JS = path.resolve(__dirname, '../../public/ki-garage/js');
['util.js', 'data.js', 'engine.js'].forEach((f) => require(path.join(JS, f)));
const { engine: E, util: U, data: D } = globalThis.KIT;

const SERVER_ORDER = ['gamingpc', 'rack', 'gpu', 'cluster', 'pod', 'quantum'];
const LOC_IDS = D.LOCATIONS.map((l) => l.id);

// ------------------------------------------------------------------ Bausteine
function talk(st) {
  // Ein Mensch chattet ab und zu und beurteilt Trainingskarten (meist richtig)
  if (st.day % 3 === 0) E.act.chatMessage(st, 'user', 'Hallo!');
  if (st.cards > 0 && st.day % 2 === 0) E.act.judgeCard(st, U.rand(st) < 0.8);
}

function buyCapacity(st, d, aggressive) {
  const target = aggressive ? 0.7 : 0.8;
  // Cloud an die Last anpassen (rauf und runter)
  if (st.cloud > 0 && d.util < 0.6) {
    const spare = d.capacityServe - d.load / 0.75;
    E.act.setCloud(st, Math.max(0, st.cloud - Math.floor(spare / D.CLOUD.capPerUnit)));
  }
  // Eigene Hardware lohnt sich langfristig: kaufen, wenn Cloud läuft und Geld da ist
  if (st.cloud > 5) {
    const own = SERVER_ORDER.map((id) => ({ id, a: E.serverAvailable(st, id), s: D.SERVERS.find((x) => x.id === id) }))
      .filter((o) => o.a.ok && o.a.price <= st.cash * 0.8 && o.s.cap >= D.CLOUD.capPerUnit * 2)
      .sort((a, b) => b.s.cap - a.s.cap)[0];
    if (own) {
      E.act.buyServer(st, own.id);
      E.act.setCloud(st, Math.max(0, st.cloud - Math.floor(own.s.cap / D.CLOUD.capPerUnit)));
    } else if (d.slotsUsed + 2 > d.slots) {
      const next = D.LOCATIONS[LOC_IDS.indexOf(st.location) + 1];
      if (next && st.cash > next.price * 1.5) E.act.moveTo(st, next.id);
    }
  }
  if (d.util <= target) return;
  // bestes Preis-Leistungs-Verhältnis, das passt und bezahlbar ist
  const opts = SERVER_ORDER.map((id) => ({ id, a: E.serverAvailable(st, id), s: D.SERVERS.find((x) => x.id === id) }))
    .filter((o) => o.a.ok && o.a.price <= st.cash * 0.8)
    .sort((a, b) => b.s.cap - a.s.cap);
  if (opts.length) return E.act.buyServer(st, opts[0].id);
  // kein Platz? Umziehen, wenn bezahlbar
  const li = LOC_IDS.indexOf(st.location);
  const next = D.LOCATIONS[li + 1];
  if (next && d.slotsUsed + 1 > d.slots && st.cash > next.price * 1.3) return E.act.moveTo(st, next.id);
  // sonst Cloud mieten, wenn der Gewinn es trägt
  if (d.util > 0.95 && (d.profitMonthly > D.CLOUD.pricePerUnit || st.cash > D.CLOUD.pricePerUnit * 6)) {
    const need = Math.ceil((d.load / 0.8 - d.capacityServe) / D.CLOUD.capPerUnit);
    E.act.setCloud(st, st.cloud + U.clamp(need, 1, 50));
  }
}

function trainAndData(st, d, opts) {
  opts = opts || {};
  if (st.training) {
    const c = E.trainComputeCost(st, 1);
    if (c > 0 && st.cash > c * 5 && d.profitMonthly > 0) E.act.buyTrainCompute(st, 1);
    return;
  }
  const next = st.model.idx + 1;
  if (next >= D.MODELS.length) return;
  const p = E.trainingPreview(st, next, d.util > 0.6 ? 0.25 : 0.5);
  if (!p) return;
  if (p.dataF < 0.85) {
    // Daten besorgen: Datensätze, die man sich leisten kann
    const ds = D.DATASETS.filter((x) => !(x.once && st.dataBought[x.id]) && x.price < st.cash * 0.25 && !x.risk).pop();
    if (ds) E.act.buyDataset(st, ds.id);
    if (!st.dataSharing && opts.share) E.act.setDataSharing(st, true);
  }
  if (p.canStart && st.cash > p.fee * 1.15 && (p.dataF >= 0.7 || st.model.idx === 0)) E.act.startTraining(st, next, d.util > 0.6 ? 0.25 : 0.5);
}

function featureScore(st, d, f) {
  let v = 0;
  E.SEG_IDS.forEach((s) => (v += (f.w[s] || 0) * Math.max(10, d.seg[s].users + 0.02 * d.seg[s].pool * d.seg[s].aware)));
  if (f.computeMult) v += d.load * (1 - f.computeMult) * 0.05;
  if (f.safety) v += f.safety * Math.max(50, d.users) * 0.05;
  if (f.supportMult) v += d.users * 0.5;
  if (f.id === 'autoscale') v += d.users * 0.6;
  if (f.dataPerDay) v += 200;
  return v / Math.max(100, f.cost);
}
function reserve(st) {
  const next = D.MODELS[st.model.idx + 1];
  return next && !st.training ? next.fee * 1.2 : 0;
}
function research(st, d) {
  if (st.research) return;
  if (st.cash < reserve(st) * 0.3) return;
  const av = D.FEATURES.filter((f) => E.featureStatus(st, f.id).state === 'available' && (f.id === 'superhirn' ? st.cash > f.cost : st.cash > f.cost * 1.4) && !f.risk);
  if (!av.length) return;
  av.sort((a, b) => featureScore(st, d, b) - featureScore(st, d, a));
  if (av[0].id !== 'superhirn' && st.cash - av[0].cost < reserve(st) * 0.25) return;
  E.act.research(st, av[0].id);
}

function tiers(st, d, prices) {
  if (!st.tiers.plus.on && st.day >= 8) E.act.setTierOn(st, 'plus', true);
  if (!st.tiers.pro.on && E.tierUnlocked(st, 'pro')) E.act.setTierOn(st, 'pro', true);
  if (!st.tiers.business.on && E.tierUnlocked(st, 'business')) E.act.setTierOn(st, 'business', true);
  if (prices) Object.keys(prices).forEach((t) => st.tiers[t].on && Math.abs(st.tiers[t].price - prices[t]) > 0.01 && E.act.setPrice(st, t, prices[t]));
}

function wtpPricing(st, d) {
  // Wie ein kluger Mensch mit der Preisvorschau: ein paar Preise testen und den nehmen,
  // der in 3 Monaten den meisten Umsatz bringt, ohne die Laune zu ruinieren.
  if (st.day % 30 !== 15) return;
  // Staffelung wie ein Mensch: Plus < Pro < Business, jeweils mit Abstand
  const band = { plus: [2.99, 14.99], pro: [7.99, 39], business: [24, 199] };
  E.PAID.forEach((t) => {
    if (!st.tiers[t].on) return;
    const p = st.tiers[t].price;
    let best = null;
    [0.8, 0.9, 1, 1.1, 1.25].forEach((f) => {
      let price = Math.round(p * f * 2) / 2 - 0.01;
      price = Math.min(band[t][1], Math.max(band[t][0], price));
      if (t === 'pro' && st.tiers.plus.on) price = Math.max(price, st.tiers.plus.price * 1.6);
      if (t === 'business' && st.tiers.pro.on) price = Math.max(price, st.tiers.pro.price * 2);
      const pv = E.previewPrice(st, t, price);
      if (!pv) return;
      const score = pv.profitIn3After - (pv.satAfter < 58 ? 1e9 : 0) + (pv.satAfter - 60) * pv.subsNow * 0.02;
      if (!best || score > best.score) best = { price, score };
    });
    if (best && Math.abs(best.price - p) > 0.01) E.act.setPrice(st, t, best.price);
  });
}
function adaptivePricing(st, d) {
  // alle 30 Tage: Zufriedenheit hoch → etwas teurer, niedrig wegen Preis → billiger
  if (st.day % 30 !== 15) return;
  E.PAID.forEach((t) => {
    if (!st.tiers[t].on || d.tierUsers[t] < 20) return;
    let w = 0;
    let x = 0;
    let pc = 0;
    E.SEG_IDS.forEach((s) => {
      const n = st.seg[s].users[t];
      const o = d.seg[s].tiers[t];
      if (!o || n <= 0) return;
      w += n;
      x += n * st.seg[s].sat[t];
      pc += n * o.comps.price;
    });
    if (!w) return;
    const sat = x / w;
    const priceComp = pc / w;
    const p = st.tiers[t].price;
    if (sat > 74 && priceComp > 5) E.act.setPrice(st, t, Math.round(p * 1.1 * 2) / 2 - 0.01);
    else if (sat < 58 && priceComp < 0) E.act.setPrice(st, t, Math.max(0.99, Math.round(p * 0.88 * 2) / 2 - 0.01));
  });
}

function fillTiers(st, d) {
  // Fehlende Funktionen dorthin packen, wo Kunden sie vermissen (alle 15 Tage)
  if (st.day % 15 !== 7) return;
  E.TIER_IDS.forEach((t) => {
    if (!st.tiers[t].on) return;
    const big = E.SEG_IDS.slice().sort((a, b) => st.seg[b].users[t] - st.seg[a].users[t])[0];
    const o = d.seg[big].tiers[t];
    if (!o || o.comps.features > -3 || !o.missingTop) return;
    const f = D.FEATURES.find((x) => x.id === o.missingTop);
    if (E.has(st, f.id) && (t !== 'free' || f.load < 0.3)) E.act.setTierFeature(st, t, f.id, true);
  });
}
function margin(d) {
  return d.revenueMonthly > 0 ? d.profitMonthly / d.revenueMonthly : -1;
}
function team(st, d) {
  if (d.supportRatio < 0.9 && st.cash > D.TEAM[1].salary * 3) E.act.hire(st, 'support');
  // Werbung im Free-Abo, wenn die Marge dünn ist (und wieder aus, wenn es gut läuft)
  if (st.day % 30 === 20 && d.free > 2000) {
    if (!st.tiers.free.ads && margin(d) < 0.15) E.act.setAds(st, true);
    else if (st.tiers.free.ads && margin(d) > 0.4) E.act.setAds(st, false);
  }
  if (st.day % 10 === 0 && st.team.support > 0 && d.supportCap - D.SUPPORT_PER_PERSON * (E.has(st, 'autosupport') ? 4 : 1) > d.users * 1.3) E.act.fire(st, 'support');
  if (st.day % 30 === 0 && d.profitMonthly > D.TEAM[0].salary * 3 && margin(d) > 0.25 && st.team.dev < Math.min(10, d.revenueMonthly / 60000)) E.act.hire(st, 'dev');
  if (st.day % 45 === 0 && d.profitMonthly > 40000 && margin(d) > 0.25 && st.team.safety < Math.min(5, d.revenueMonthly / 150000)) E.act.hire(st, 'safety');
  if (st.day % 60 === 0 && d.profitMonthly > 60000 && margin(d) > 0.3 && st.team.marketing < Math.min(4, d.revenueMonthly / 200000)) E.act.hire(st, 'marketing');
  // Notbremse: dauerhaft rote Zahlen → wieder abbauen
  if (st.day % 30 === 0 && d.profitMonthly < 0 && st.cash < -d.costMonthly * 0.2) {
    ['marketing', 'dev', 'safety'].forEach((r) => st.team[r] > 0 && E.act.fire(st, r));
  }
}

function marketing(st, d) {
  if (E.campaignStatus(st, 'post').ok) E.act.campaign(st, 'post');
  if (E.campaignStatus(st, 'forum').ok) E.act.campaign(st, 'forum');
  if (st.day % 20 === 0) {
    for (const c of ['influencer', 'podcast', 'messe', 'tv', 'welt']) {
      const cc = D.CAMPAIGNS.find((x) => x.id === c);
      if (E.campaignStatus(st, c).ok && cc.cost < st.cash * 0.12 && d.util < 0.8) {
        E.act.campaign(st, c);
        break;
      }
    }
  }
  if (!st.world && st.cash > D.WORLD.cost * 2.5) E.act.expandWorld(st);
}

function chooser(st, ev) {
  // vernünftige Wahl: Investoren annehmen, nicht verkaufen, kein unnötiges Risiko
  if (ev.id === 'uebernahme') return 1;
  if (ev.id.startsWith('investor')) return 0;
  let best = 0;
  let bestScore = -Infinity;
  ev.choices.forEach((c, i) => {
    if (c.disabled) return;
    const e = c.effects || {};
    let sc = 0;
    if (e.cash) sc += e.cash / Math.max(2000, Math.abs(st.cash) + 2000) * 10;
    if (e.reputation) sc += e.reputation * 0.8;
    if (e.aware) sc += 3;
    if (e.mood) sc += e.mood.value * 0.3;
    if (e.capMult) sc -= 4;
    if (e.chance) sc -= 2;
    if (e.ending) sc -= 100;
    if (e.flag === 'ada') sc += st.cash > 300000 ? 6 : -6;
    if (sc > bestScore) {
      bestScore = sc;
      best = i;
    }
  });
  return best;
}

// ------------------------------------------------------------------ Strategien
const STRATEGIES = {
  balanced(st, d) {
    talk(st);
    buyCapacity(st, d);
    trainAndData(st, d);
    research(st, d);
    if (st.day === 8) E.act.setLimit(st, 20);
    tiers(st, d, st.day === 8 ? { plus: 4.99 } : null);
    if (st.tiers.pro.on && !st.flags.simPro) {
      st.flags.simPro = 1;
      E.act.setPrice(st, 'pro', 12.99);
    }
    if (st.tiers.business.on && !st.flags.simBiz) {
      st.flags.simBiz = 1;
      E.act.setPrice(st, 'business', 59);
    }
    wtpPricing(st, d);
    fillTiers(st, d);
    team(st, d);
    marketing(st, d);
    if (E.canBailout(st)) E.act.bailout(st);
  },
  greedy(st, d) {
    talk(st);
    buyCapacity(st, d);
    trainAndData(st, d);
    research(st, d);
    tiers(st, d, { plus: 19.99, pro: 49, business: 249 });
    team(st, d);
    marketing(st, d);
  },
  cheap(st, d) {
    talk(st);
    buyCapacity(st, d);
    trainAndData(st, d);
    research(st, d);
    if (st.day === 8) E.act.setLimit(st, 0);
    tiers(st, d, { plus: 0.99, pro: 1.99, business: 4.99 });
    team(st, d);
    marketing(st, d);
  },
  servermuffel(st, d) {
    talk(st);
    trainAndData(st, d);
    research(st, d);
    tiers(st, d, st.day === 8 ? { plus: 4.99 } : null);
    adaptivePricing(st, d);
    marketing(st, d);
  },
  idle(st, d) {
    if (st.day === 8) E.act.setTierOn(st, 'plus', true);
  },
};

// ------------------------------------------------------------------ Lauf
function run(name, years, seed, verbose) {
  const st = E.newGame({ botName: 'Sim', personality: 'freundlich', seed });
  const strat = STRATEGIES[name];
  const m = { firstSub: null, firstProfit: null, users1k: null, users10k: null, users100k: null, users1m: null, mittel: null, gross: null, riesig: null, unicorn: null, superhirn: null, minSat: 100, maxUtil: 0, bankrupt: false };
  const days = Math.round(years * 360);
  for (let i = 0; i < days && !st.ended; i++) {
    const d = E.derive(st);
    strat(st, d);
    E.simulate(st, 1, chooser);
    const d2 = E.derive(st);
    if (m.firstSub === null && d2.subs >= 1) m.firstSub = st.day;
    if (m.firstProfit === null && st.totals.profitMonths > 0) m.firstProfit = st.day;
    if (m.users1k === null && d2.users >= 1000) m.users1k = st.day;
    if (m.users10k === null && d2.users >= 10000) m.users10k = st.day;
    if (m.users100k === null && d2.users >= 1e5) m.users100k = st.day;
    if (m.users1m === null && d2.users >= 1e6) m.users1m = st.day;
    if (m.mittel === null && st.model.idx >= 2) m.mittel = st.day;
    if (m.gross === null && st.model.idx >= 3) m.gross = st.day;
    if (m.riesig === null && st.model.idx >= 4) m.riesig = st.day;
    if (m.unicorn === null && d2.valuation >= 1e9) m.unicorn = st.day;
    if (st.day > 60 && d2.users > 50) m.minSat = Math.min(m.minSat, d2.sat);
    m.maxUtil = Math.max(m.maxUtil, d2.util);
    if (verbose && st.day % 90 === 0) {
      console.log(
        `T${String(st.day).padStart(4)} ${U.fmtMoney(st.cash).padStart(12)} Nutzer ${U.fmtNum(d2.users).padStart(11)} Abos ${U.fmtNum(d2.subs).padStart(10)} MRR ${U.fmtMoney(d2.mrr).padStart(12)} Gewinn/M ${U.fmtMoney(d2.profitMonthly).padStart(12)} Zuf ${d2.sat.toFixed(0).padStart(3)} ★${d2.rating.toFixed(1)} Last ${d2.util.toFixed(2)} IQ ${d2.quality.toFixed(0)}/${d2.expect.toFixed(0)} M${st.model.idx} F${Object.keys(st.feat).length} Ruf ${st.reputation.toFixed(0)} ${st.location} Wert ${U.fmtMoney(d2.valuation)}`
      );
    }
  }
  if (st.ended) {
    if (st.ended.kind === 'bankrupt') m.bankrupt = st.day;
    if (st.ended.kind === 'good' || st.ended.kind === 'chaos') m.superhirn = st.day + ' (' + st.ended.kind + ')';
  }
  const d = E.derive(st);
  m.final = { day: st.day, users: Math.round(d.users), subs: Math.round(d.subs), paidShare: d.users ? +(d.subs / d.users).toFixed(2) : 0, mrr: Math.round(d.mrr), cash: Math.round(st.cash), sat: +d.sat.toFixed(1), rating: d.rating, model: st.model.idx, feats: Object.keys(st.feat).length, rep: Math.round(st.reputation), valuation: Math.round(d.valuation), equity: +st.equity.toFixed(2), prices: E.PAID.map((t) => (st.tiers[t].on ? st.tiers[t].price : '-')).join('/') };
  if (verbose) {
    const last = st.months[st.months.length - 1];
    console.log('Letzter Monat:', JSON.stringify(last));
    console.log('Bewertungen:', st.reviews.slice(0, 4).map((r) => r.stars + '★ ' + r.text).join(' | '));
  }
  return m;
}

module.exports = { STRATEGIES, chooser, run };
const args = process.argv.slice(2);
if (require.main !== module) {
  // als Modul geladen (z. B. von test-engine.js): nichts ausführen
} else if (args[0] && STRATEGIES[args[0]]) {
  const m = run(args[0], +(args[1] || 6), +(args[2] || 42), true);
  console.log(JSON.stringify(m, null, 1));
} else {
  const years = +(args[0] || 6);
  Object.keys(STRATEGIES).forEach((name) => {
    [11, 22, 33].forEach((seed) => {
      const m = run(name, years, seed, false);
      const f = m.final;
      const t = (x) => (x === null ? '–' : x);
      console.log(
        `${name.padEnd(12)} s${seed} | Abo1 ${t(m.firstSub)} Gewinn ${t(m.firstProfit)} 1k ${t(m.users1k)} 10k ${t(m.users10k)} 100k ${t(m.users100k)} 1M ${t(m.users1m)} | Mittel ${t(m.mittel)} Groß ${t(m.gross)} Riesig ${t(m.riesig)} | Einhorn ${t(m.unicorn)} Superhirn ${t(m.superhirn)} Pleite ${m.bankrupt || '–'} | Ende T${f.day}: ${U.fmtNum(f.users)} Nutzer, ${U.fmtNum(f.subs)} Abos (${Math.round(f.paidShare * 100)} %), MRR ${U.fmtMoney(f.mrr)}, Zuf ${f.sat}, ★${f.rating}, Wert ${U.fmtMoney(f.valuation)}, Preise ${f.prices}`
      );
    });
  });
}
