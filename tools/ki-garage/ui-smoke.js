#!/usr/bin/env node
/* KI-Garage · UI-Smoke-Test (Node + Playwright)

   node tools/ki-garage/ui-smoke.js [--out DIR] [--session SEKUNDEN] [--no-session]

   - startet `python3 -m http.server` für public/ki-garage auf einem freien Port (wird am Ende beendet)
   - baut mit der echten Engine Spielstände (Mitte des Spiels, wartendes Ereignis, Jahreszeugnis, Pleite)
   - macht Screenshots (390×844, hell + dunkel) von Titel, Start, jedem Tab und Unterbereich,
     Preis-Vorschau, Erklär-Sheets, Ereignis- und End-Sheet
   - prüft: 0 Konsolenfehler/Seitenfehler, kein waagrechtes Scrollen (auch bei 360 px)
   - spielt eine Sitzung bei 4× (Standard 180 s): forschen, Server kaufen, Plus starten,
     Preis ändern, Ereignisse beantworten, chatten, swipen
   Exit-Code 1, wenn etwas schiefgeht. */
'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../../public/ki-garage');
const args = process.argv.slice(2);
const argVal = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const OUT = path.resolve(argVal('--out', path.join(__dirname, 'out', 'shots')));
const SESSION_S = args.includes('--no-session') ? 0 : Number(argVal('--session', '180'));
fs.mkdirSync(OUT, { recursive: true });

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  console.error('Playwright fehlt (npm i -D playwright).');
  process.exit(1);
}

// ------------------------------------------------------------------ Spielstände mit der echten Engine bauen
['util.js', 'platform.js', 'data.js', 'engine.js'].forEach((f) => require(path.join(ROOT, 'js', f)));
let botOk = false;
try {
  require(path.join(ROOT, 'js', 'bot.js'));
  botOk = !!(globalThis.KIT.bot && typeof globalThis.KIT.bot.reply === 'function');
} catch (e) {
  console.warn('Hinweis: bot.js lässt sich in Node nicht laden:', e.message);
}
const { engine: E, data: D } = globalThis.KIT;

function chat(st, text) {
  E.act.chatMessage(st, 'user', text);
  let r = { text: 'Bip.', intent: 'unknown' };
  if (botOk) {
    try {
      r = globalThis.KIT.bot.reply(text, { st, d: E.derive(st) }) || r;
    } catch (e) {
      /* egal */
    }
  }
  const ex = { mi: st.model.idx };
  ['intent', 'feature', 'missing', 'art', 'code', 'lang', 'melody', 'frames', 'action'].forEach((k) => {
    if (r[k] != null) ex[k] = r[k];
  });
  E.act.chatMessage(st, 'bot', r.text || '…', ex);
}
function strategy(st) {
  const d = E.derive(st);
  if (st.day === 0) E.act.buyDataset(st, 'wiki');
  if (!st.training && st.model.idx < 3) {
    const p = E.trainingPreview(st, st.model.idx + 1, 0.5);
    if (p && p.canStart && st.cash > p.fee * 1.6) E.act.startTraining(st, st.model.idx + 1, 0.5);
  }
  if (st.training && E.trainComputeCost(st, 1) > 0 && st.cash > E.trainComputeCost(st, 1) * 5) E.act.buyTrainCompute(st, 1);
  if (!st.research) {
    const av = D.FEATURES.filter((f) => f.id !== 'superhirn' && E.featureStatus(st, f.id).state === 'available' && st.cash > f.cost * 1.4).sort((a, b) => a.cost - b.cost);
    if (av[0]) E.act.research(st, av[0].id);
  }
  if (st.day % 13 === 0) E.act.campaign(st, 'post');
  if (st.day === 9 || st.day === 40) E.act.campaign(st, 'flyer');
  if (st.day === 14) E.act.setTierOn(st, 'plus', true);
  if (E.tierUnlocked(st, 'pro') && !st.tiers.pro.on) E.act.setTierOn(st, 'pro', true);
  if (d.util > 0.72) {
    for (const id of ['gpu', 'rack', 'gamingpc']) {
      const a = E.serverAvailable(st, id);
      if (a.ok && a.price < st.cash * 0.55) {
        E.act.buyServer(st, id);
        break;
      }
    }
    if (E.derive(st).slotsUsed >= E.derive(st).slots && st.location === 'garage' && st.cash > 9000) E.act.moveTo(st, 'buero');
  }
  if (d.supportRatio < 0.85 && st.cash > 15000) E.act.hire(st, 'support');
  if (st.day === 3 || st.day === 30 || st.day === 90 || st.day === 150) {
    chat(st, 'Hallo! Wie heißt du?');
    chat(st, 'Erzähl einen Witz');
    chat(st, 'Was ist 7 × 8?');
    chat(st, 'Mal mir eine Katze');
  }
}
function buildSave(seed, days, extra) {
  const st = E.newGame({ botName: 'Pixel', personality: 'frech', hue: 212, seed });
  for (let i = 0; i < days && !st.ended; i++) {
    strategy(st);
    E.simulate(st, 1, (s, ev) => (ev.id === 'uebernahme' ? 1 : 0));
  }
  if (extra) extra(st);
  return st;
}
function saveWithEvent(base) {
  const st = E.deserialize(E.serialize(base));
  const notes = [];
  for (let i = 0; i < 600 && !st.pending.length && !st.ended; i++) {
    strategy(st);
    E.tickDay(st, notes);
  }
  return st;
}
console.log('Baue Spielstände …' + (botOk ? ' (mit bot.js)' : ' (ohne bot.js)'));
const MID = buildSave(4242, 200);
const EVENT = saveWithEvent(MID);
const YEAR = buildSave(4242, 372);
const BANKRUPT = (() => {
  const st = E.deserialize(E.serialize(MID));
  st.flags.bailout = 1;
  st.cash = -1e7;
  st.overdraftDays = D.CONFIG.bankruptDays - 1;
  const notes = [];
  for (let i = 0; i < 3 && !st.ended; i++) E.tickDay(st, notes);
  return st;
})();
const sum = (st) => {
  const d = E.derive(st);
  return 'Tag ' + st.day + ', ' + Math.round(d.users) + ' Nutzer, ' + Math.round(d.subs) + ' Abos, ' + Math.round(st.cash) + ' €' + (st.pending.length ? ', Ereignis: ' + st.pending[0].id : '') + (st.ended ? ', Ende: ' + st.ended.kind : '');
};
console.log('  Mitte:   ' + sum(MID));
console.log('  Ereignis:' + sum(EVENT));
console.log('  Jahr:    ' + sum(YEAR) + ', Zeugnisse: ' + YEAR.zeugnisse.length);
console.log('  Pleite:  ' + sum(BANKRUPT));
if (!EVENT.pending.length) console.warn('  WARNUNG: kein Ereignis entstanden');

// ------------------------------------------------------------------ Server
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}
async function startServer() {
  const port = await freePort();
  const proc = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  const url = 'http://127.0.0.1:' + port + '/index.html';
  for (let i = 0; i < 50; i++) {
    const ok = await new Promise((res) => {
      const c = net.connect(port, '127.0.0.1', () => {
        c.end();
        res(true);
      });
      c.on('error', () => res(false));
    });
    if (ok) return { proc, url, port };
    await new Promise((r) => setTimeout(r, 100));
  }
  proc.kill();
  throw new Error('Server startet nicht');
}

// ------------------------------------------------------------------ Prüf-Helfer
const problems = [];
const shots = [];
const PWA_FILES = ['manifest.webmanifest', 'icon.svg', 'icon-192.png', 'sw.js'];
function watch(page, label) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = (m.location() && m.location().url) || '';
    const pwa = PWA_FILES.find((f) => url.endsWith('/' + f));
    if (pwa && !fs.existsSync(path.join(ROOT, pwa))) return; // kommt später vom Lead
    problems.push('[' + label + '] Konsole: ' + m.text() + (url ? ' @ ' + url : ''));
  });
  page.on('pageerror', (e) => problems.push('[' + label + '] Seitenfehler: ' + e.message));
}
async function overflow(page, label) {
  const r = await page.evaluate(() => {
    const w = window.innerWidth;
    const el = (id) => document.getElementById(id);
    const over = (e) => (e && e.offsetParent !== null ? e.scrollWidth - e.clientWidth : 0);
    const out = [];
    document.querySelectorAll('body *').forEach((n) => {
      const b = n.getBoundingClientRect();
      if (b.width && b.right > w + 1 && n.offsetParent !== null && !n.closest('.chips.scroll-x, .quick, .sheet-wrap.out')) out.push((n.id ? '#' + n.id : n.className && n.className.baseVal === undefined ? '.' + String(n.className).split(' ')[0] : n.tagName) + ':' + Math.round(b.right));
    });
    return { doc: document.documentElement.scrollWidth, w, main: over(el('main')), screen: over(el('screen')), sheet: over(document.querySelector('.sheet-body')), wide: out.slice(0, 6) };
  });
  if (r.doc > r.w || r.main > 0 || r.screen > 0 || r.sheet > 0) problems.push('[' + label + '] waagrechter Überlauf: ' + JSON.stringify(r));
  return r;
}
async function shot(page, theme, name) {
  await page.waitForTimeout(250);
  const file = path.join(OUT, theme + '-' + name + '.png');
  await page.screenshot({ path: file });
  shots.push(file);
  await overflow(page, theme + '/' + name);
}
async function dismissToasts(page) {
  for (let i = 0; i < 6; i++) {
    const t = page.locator('.toast:not(.out)').first();
    if (!(await t.count())) break;
    await t.click({ timeout: 500 }).catch(() => {});
    await page.waitForTimeout(220);
  }
}
async function closeSheet(page) {
  const x = page.locator('.sheet-x').first();
  if (await x.count()) await x.click().catch(() => {});
  await page.waitForTimeout(300);
}
async function loadSave(page, url, st) {
  await page.goto(url);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [D.CONFIG.saveKey, E.serialize(st)]);
  await page.reload();
  await page.click('#btn-continue');
  await page.waitForSelector('#shell:not([hidden])');
  await page.waitForTimeout(500);
}
async function pause(page) {
  const p = page.locator('#speed-0');
  if ((await p.getAttribute('aria-pressed')) !== 'true') await p.click();
}
async function tab(page, id) {
  await page.click('#nav-' + id);
  await page.waitForTimeout(250);
}
async function scrollMain(page, sel) {
  await page.evaluate((s) => {
    const m = document.getElementById('main');
    if (!s) m.scrollTop = 0;
    else if (s === 'bottom') m.scrollTop = m.scrollHeight;
    else {
      const e = document.querySelector(s);
      if (e) m.scrollTop += e.getBoundingClientRect().top - m.getBoundingClientRect().top - 8;
    }
  }, sel || null);
  await page.waitForTimeout(150);
}

// ------------------------------------------------------------------ Rundgang pro Farbschema
async function tour(browser, url, theme) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: theme });
  const page = await ctx.newPage();
  watch(page, theme);

  // Titel → Start → Intro → erster Chat
  await page.goto(url);
  await page.waitForSelector('#btn-new');
  await shot(page, theme, '01-titel');
  await page.click('#btn-new');
  await shot(page, theme, '02-start');
  await page.click('#hue-1');
  await page.click('#pers-nerd');
  await page.click('#setup-go');
  await page.waitForSelector('#intro-go');
  await shot(page, theme, '03-intro');
  await page.click('#intro-go');
  await page.fill('#chat-text', 'Hallo! Wer bist du?');
  await page.press('#chat-text', 'Enter');
  await page.waitForFunction(() => document.querySelectorAll('#chat-log .msg.bot:not(.typing)').length >= 2, null, { timeout: 8000 });
  await dismissToasts(page);
  await shot(page, theme, '04-chat-start');

  // Mitte des Spiels
  await loadSave(page, url, MID);
  await pause(page);
  await dismissToasts(page);
  await shot(page, theme, '05-bot-chat');
  await page.click('#botsub-training');
  await shot(page, theme, '06-bot-training');
  await page.click('#botsub-modell');
  await scrollMain(page);
  await shot(page, theme, '07-bot-modell');
  const openTrain = page.locator('#open-train');
  if (await openTrain.count()) {
    await openTrain.click();
    await page.waitForSelector('.sheet');
    await shot(page, theme, '08-sheet-training');
    await closeSheet(page);
  }
  await tab(page, 'funktionen');
  await shot(page, theme, '09-funktionen');
  await tab(page, 'server');
  await shot(page, theme, '10-server');
  await scrollMain(page, '#loc-card');
  await shot(page, theme, '10b-server-liste');
  await tab(page, 'abos');
  await scrollMain(page);
  await shot(page, theme, '11-abos');
  await scrollMain(page, '#tier-plus');
  await page.click('#tier-plus [data-act="priceStep"][data-dir="1"]');
  await page.click('#tier-plus [data-act="priceStep"][data-dir="1"]');
  await page.click('#tier-plus [data-act="priceStep"][data-dir="1"]');
  await page.waitForTimeout(300);
  await shot(page, theme, '12-abos-preisvorschau');
  await scrollMain(page, '.wtp-list');
  await shot(page, theme, '13-abos-wert-bewertungen');
  await tab(page, 'firma');
  for (const [i, sub] of [['14', 'uebersicht'], ['15', 'werbung'], ['16', 'team'], ['17', 'markt'], ['19', 'erfolge'], ['20', 'einstellungen']]) {
    await page.click('#firmasub-' + sub);
    await scrollMain(page);
    await shot(page, theme, i + '-firma-' + sub);
  }
  await page.click('#firmasub-uebersicht');
  await scrollMain(page, '.chart-card');
  const ch = page.locator('.chart').first();
  const bb = await ch.boundingBox();
  if (bb) await page.mouse.move(bb.x + bb.width * 0.7, bb.y + bb.height * 0.5);
  await shot(page, theme, '14b-firma-diagramme');
  await page.click('#hud-sat');
  await page.waitForSelector('.sheet');
  await shot(page, theme, '21-sheet-laune');
  await closeSheet(page);
  await page.click('#hud-cash');
  await page.waitForSelector('.sheet');
  await shot(page, theme, '21b-sheet-geld');
  await closeSheet(page);
  await page.click('#quest');
  await page.waitForSelector('.sheet');
  await shot(page, theme, '22-sheet-ziel');
  await closeSheet(page);

  // Jahreszeugnis in den Berichten
  await loadSave(page, url, YEAR);
  await pause(page);
  await page.evaluate(() => document.querySelectorAll('.sheet-x').forEach((b) => b.click()));
  await page.waitForTimeout(300);
  await dismissToasts(page);
  await tab(page, 'firma');
  await page.click('#firmasub-berichte');
  await scrollMain(page);
  await shot(page, theme, '18-firma-berichte');

  // Ereignis
  if (EVENT.pending.length) {
    await loadSave(page, url, EVENT);
    await page.waitForSelector('.sheet-event');
    await shot(page, theme, '23-sheet-ereignis');
    await page.click('.sheet-event .ev-choice:not([aria-disabled="true"])');
    await page.waitForTimeout(400);
  }

  // Spielende
  if (BANKRUPT.ended) {
    await loadSave(page, url, BANKRUPT);
    await page.waitForSelector('.sheet-ending');
    await shot(page, theme, '24-sheet-ende');
  }
  await ctx.close();
}

// ------------------------------------------------------------------ 360 px: kein Überlauf
async function narrow(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, colorScheme: 'light' });
  const page = await ctx.newPage();
  watch(page, '360px');
  await loadSave(page, url, MID);
  await pause(page);
  const check = (l) => overflow(page, '360/' + l);
  await check('bot');
  for (const sub of ['training', 'modell']) {
    await page.click('#botsub-' + sub);
    await check('bot-' + sub);
  }
  for (const t of ['funktionen', 'server', 'abos']) {
    await tab(page, t);
    await check(t);
  }
  await tab(page, 'firma');
  for (const sub of ['uebersicht', 'werbung', 'team', 'markt', 'berichte', 'erfolge', 'einstellungen']) {
    await page.click('#firmasub-' + sub);
    await check('firma-' + sub);
  }
  await page.screenshot({ path: path.join(OUT, 'narrow-360-firma.png') });
  await tab(page, 'abos');
  await page.screenshot({ path: path.join(OUT, 'narrow-360-abos.png') });
  shots.push(path.join(OUT, 'narrow-360-firma.png'), path.join(OUT, 'narrow-360-abos.png'));
  await ctx.close();
}

// ------------------------------------------------------------------ Sitzung bei 4×
async function session(browser, url, seconds) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, colorScheme: 'light' });
  const page = await ctx.newPage();
  watch(page, 'sitzung');
  await page.goto(url);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('#btn-new');
  await page.click('#setup-go');
  await page.click('#intro-go');
  await page.click('#speed-4');
  const did = { chat: 0, research: 0, server: 0, plus: 0, price: 0, event: 0, swipe: 0, campaign: 0, train: 0, hire: 0, sheetsClosed: 0 };
  const tryClick = async (sel) => {
    const l = page.locator(sel).first();
    if (!(await l.count())) return false;
    if (!(await l.isVisible().catch(() => false))) return false;
    await l.click({ timeout: 1500 }).catch(() => {});
    return true;
  };
  const isOpen = async (id) => !(await page.locator('#nav-' + id + '.locked').count());
  // Tab wechseln. Bei 4× kann jederzeit ein Ereignis-Sheet aufgehen und den Klick blockieren:
  // dann Sheet beantworten und nochmal. Blockiert nichts sichtbar, ist es ein echter Fehler.
  const nav = async (id) => {
    for (let k = 0; k < 3; k++) {
      try {
        await page.click('#nav-' + id, { timeout: 2500 });
        await page.waitForTimeout(200);
        return;
      } catch (e) {
        if (!(await page.locator('.sheet-wrap').count())) throw e;
        await handleSheets();
      }
    }
    throw new Error('Tab ' + id + ' bleibt blockiert');
  };
  const handleSheets = async () => {
    for (let i = 0; i < 4; i++) {
      if (await page.locator('.sheet-event').count()) {
        if (await tryClick('.sheet-event .ev-choice:not([aria-disabled="true"])')) did.event++;
        await page.waitForTimeout(400);
        continue;
      }
      if (await page.locator('.sheet-ending').count()) return 'ende';
      if (await page.locator('.sheet .sheet-x').count()) {
        await tryClick('.sheet .sheet-x');
        did.sheetsClosed++;
      } else if (await page.locator('.sheet [data-act="closeSheet"]').count()) {
        await tryClick('.sheet [data-act="closeSheet"]');
        did.sheetsClosed++;
      } else if (await page.locator('.sheet').count()) {
        await tryClick('.sheet .btn-primary');
        did.sheetsClosed++;
      } else break;
      await page.waitForTimeout(300);
    }
    return null;
  };
  const steps = [
    async () => {
      await nav('bot');
      await tryClick('#botsub-chat');
      const msgs = ['Hallo!', 'Was kannst du?', 'Erzähl einen Witz', 'Was ist 12 / 4?', 'Mal mir eine Katze', 'Gib mir einen Tipp', 'Kauf einen Server'];
      await page.fill('#chat-text', msgs[did.chat % msgs.length]).catch(() => {});
      await page.press('#chat-text', 'Enter').catch(() => {});
      did.chat++;
      const yes = page.locator('#chat-log .actionbox .btn').last();
      if ((await yes.count()) && did.chat % 3 === 0) await yes.click().catch(() => {});
      const up = page.locator('#chat-log .rate-btn[data-v="up"]:not([disabled])').last();
      if (await up.count()) await up.click().catch(() => {});
    },
    async () => {
      if (!(await isOpen('funktionen'))) return;
      await nav('funktionen');
      if (await tryClick('[data-act="research"][data-state="ok"]')) did.research++;
    },
    async () => {
      if (!(await isOpen('server'))) return;
      await nav('server');
      if (await tryClick('[data-act="buyServer"][data-state="ok"]')) did.server++;
    },
    async () => {
      if (!(await isOpen('abos'))) return;
      await nav('abos');
      const sw = page.locator('#tier-on-plus');
      if ((await sw.count()) && (await sw.getAttribute('aria-checked')) === 'false') {
        await scrollMain(page, '#tier-plus');
        await sw.click();
        did.plus++;
        return;
      }
      if (await page.locator('#apply-plus').count()) {
        await scrollMain(page, '#tier-plus');
        const dir = did.price % 2 ? '-1' : '1';
        await tryClick('#tier-plus [data-act="priceStep"][data-dir="' + dir + '"]');
        await page.waitForTimeout(200);
        if (await tryClick('#apply-plus')) did.price++;
      }
    },
    async () => {
      await nav('bot');
      await tryClick('#botsub-training');
      if (await tryClick('#judge-yes:not([disabled])')) did.swipe++;
      await page.waitForTimeout(400);
      if (await tryClick('#judge-no:not([disabled])')) did.swipe++;
    },
    async () => {
      if (!(await isOpen('firma'))) return;
      await nav('firma');
      await tryClick('#firmasub-werbung');
      if (await tryClick('[data-act="campaign"][data-state="ok"]')) did.campaign++;
    },
    async () => {
      await nav('bot');
      await tryClick('#botsub-modell');
      if (await tryClick('#open-train[data-state="ok"]')) {
        await page.waitForSelector('.sheet', { timeout: 2000 }).catch(() => {});
        if (await tryClick('.sheet [data-act="trainStart"]:not([aria-disabled="true"])')) did.train++;
        await page.waitForTimeout(300);
      }
    },
    async () => {
      if (!(await isOpen('firma'))) return;
      await nav('firma');
      await tryClick('#firmasub-team');
      const pct = await page.locator('[data-t="supPct"]').textContent().catch(() => '100');
      if (parseInt(pct, 10) < 90) {
        await tryClick('[data-act="hire"][data-id="support"]');
        did.hire++;
      }
    },
  ];
  const t0 = Date.now();
  let i = 0;
  let ended = false;
  while (Date.now() - t0 < seconds * 1000) {
    if ((await handleSheets()) === 'ende') {
      ended = true;
      break;
    }
    await dismissToasts(page);
    await steps[i % steps.length]().catch((e) => problems.push('[sitzung] Schritt ' + (i % steps.length) + ': ' + e.message.split('\n')[0]));
    i++;
    await page.waitForTimeout(900);
    const speed = await page.locator('#speed-4').getAttribute('aria-pressed');
    if (speed !== 'true') await tryClick('#speed-4');
  }
  const state = await page.evaluate(() => {
    const s = window.KIT.ui.state();
    const d = window.KIT.engine.derive(s);
    return { day: s.day, users: Math.round(d.users), subs: Math.round(d.subs), cash: Math.round(s.cash), quest: s.quest, model: s.model.idx, features: Object.keys(s.feat).length, months: s.months.length, ended: s.ended && s.ended.kind, chat: s.chat.log.length };
  });
  await page.screenshot({ path: path.join(OUT, 'sitzung-ende.png') });
  shots.push(path.join(OUT, 'sitzung-ende.png'));
  const saved = await page.evaluate((k) => (localStorage.getItem(k) || '').length, D.CONFIG.saveKey);
  await ctx.close();
  return { seconds: Math.round((Date.now() - t0) / 1000), actions: did, state, ended, savedBytes: saved };
}

// ------------------------------------------------------------------ Los
(async () => {
  const srv = await startServer();
  let browser;
  let code = 0;
  try {
    browser = await chromium.launch();
    console.log('Server: ' + srv.url);
    for (const theme of ['light', 'dark']) {
      console.log('Rundgang ' + theme + ' …');
      await tour(browser, srv.url, theme);
    }
    console.log('Schmal (360 px) …');
    await narrow(browser, srv.url);
    if (SESSION_S > 0) {
      console.log('Sitzung bei 4× (' + SESSION_S + ' s) …');
      const r = await session(browser, srv.url, SESSION_S);
      console.log('  Dauer ' + r.seconds + ' s · Aktionen ' + JSON.stringify(r.actions));
      console.log('  Stand ' + JSON.stringify(r.state) + ' · Spielstand ' + Math.round(r.savedBytes / 1024) + ' KB');
      if (!r.actions.research) problems.push('[sitzung] keine Forschung gestartet');
      if (!r.actions.server) problems.push('[sitzung] kein Server gekauft');
      if (!r.actions.plus) problems.push('[sitzung] Plus nicht gestartet');
      if (!r.actions.price) problems.push('[sitzung] kein Preis geändert');
      if (!r.actions.event) problems.push('[sitzung] kein Ereignis beantwortet');
      if (!r.savedBytes) problems.push('[sitzung] nichts gespeichert');
    }
  } catch (e) {
    problems.push('Abbruch: ' + (e && e.stack ? e.stack : e));
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.proc.kill();
  }
  console.log('\n' + shots.length + ' Screenshots in ' + OUT);
  if (problems.length) {
    console.log('\nPROBLEME (' + problems.length + '):');
    problems.forEach((p) => console.log(' - ' + p));
    code = 1;
  } else console.log('OK: 0 Konsolenfehler, kein Überlauf, alle Schritte geklappt.');
  process.exit(code);
})();
