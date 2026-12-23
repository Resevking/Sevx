'use strict';
/* Ein künstlicher Jäger: verbindet sich wie ein Handy und jagt mit. Für die Prüfungen und den Lasttest. */
const WebSocket = require('ws'), G = require('../spielteile');

class Spieler {
  constructor(adresse, opt = {}) { Object.assign(this, { adresse, opt, empfangen: 0, bytes: 0, ereignisse: [], wartet: [], zustand: 'lager', gegner: null, andere: new Map(), nr: 0, letzterSchuss: 0, fliegend: [], treffer: 0, luecken: [] }); }
  async rein(...n) { await this.auf(); const p = this.warteAuf('du', 'fehler'); this.senden(...n); return p; }
  async auf() { const f = this.opt.fassung ?? (await (await fetch(this.adresse + '/status')).json()).fassung; return new Promise((ja, nein) => { this.ws = new WebSocket(this.adresse.replace(/^http/, 'ws') + '/funk?f=' + f, { origin: this.adresse }); this.ws.on('open', ja); this.ws.on('error', nein); this.ws.on('close', c => { this.zuCode = c; this.warteFertig('zu', c); }); this.ws.on('message', d => { this.empfangen++; this.bytes += d.length; const n = JSON.parse(d); this[n[0]]?.(...n.slice(1)); this.warteFertig(...n); }); }); }
  senden(...n) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(n)); }
  warteAuf(...arten) { return new Promise((ja, nein) => { const w = { arten, ja, uhr: setTimeout(() => nein(new Error('Keine Antwort: ' + arten)), this.opt.geduld || 6000) }; this.wartet.push(w); }); }
  warteFertig(...n) { this.wartet = this.wartet.filter(w => { if (!w.arten.includes(n[0])) return true; clearTimeout(w.uhr); w.ja(n); return false; }); }
  /* Wartet, bis eine Bedingung stimmt */
  async bis(f, ms = 6000, was = '') { const e = Date.now() + ms; while (Date.now() < e) { if (f()) return true; await new Promise(r => setTimeout(r, 15)); } throw new Error('Zeit um: ' + (was || f)); }
  schluss() { clearInterval(this.takt); this.ws?.close(); }
  weg() { clearInterval(this.takt); this.ws?.terminate(); }

  du(id, marke, code) { Object.assign(this, { id, marke, code }); }
  lobby(d) { this.stand = d; }
  los(d) { this.welt = this.opt.welt?.(d) || G.baueGelaende(G.REVIERE[d.revier], d.seed); this.zustand = 'jagd'; this.anfang = d; Object.assign(this, { x: d.du.x, z: d.du.z, blick: d.du.blick, pfeile: d.du.pfeile, nr: d.du.nr, liegt: false, laerm: 0, quer: 1, fest: 0 }); this.tier = d.w; this.werte = G.werteVon({}, 0); this.senden('bereit'); if (this.opt.jagt) this.jagen(); }
  b(t, w, sl, uhr, tiere, e) { const jetzt = performance.now(); if (this.letztesBild) this.luecken.push(jetzt - this.letztesBild); this.letztesBild = jetzt; this.tier = w; this.uhr = uhr; for (const q of sl) if (q[0] === this.id) { this.herzen = q[8]; this.liegt = !!(q[7] & 2); this.ich = q; } else this.andere.set(q[0], q); if (e) for (const q of e) { this.ereignisse.push(q); if (q[0] === 'zurueck') { this.x = q[1]; this.z = q[2]; this.zurueck = (this.zurueck || 0) + 1; } if (q[0] === 'lager' && q[1] === this.id) { this.x = q[2]; this.z = q[3]; } if (q[0] === 'getroffen' && q[1] === this.id) this.treffer++; } }
  ende(grund, d) { this.zustand = 'ende'; this.grund = grund; this.ergebnis = d; clearInterval(this.takt); this.letztesBild = 0; }
  hat(art) { return this.ereignisse.some(q => q[0] === art); }

  melde(schnell) { this.senden('p', +this.x.toFixed(2), +this.z.toFixed(2), +this.blick.toFixed(3), 0, 1.68, schnell ? 5 : 0, this.laerm, 0, 0.4); }
  steh(x, z) { this.x = x; this.z = z; this.melde(0); }
  /* Spielt mit: läuft hin, schießt, hilft anderen auf, legt den Peilsender an */
  jagen() {
    clearInterval(this.takt); let letzte = performance.now();
    this.takt = setInterval(() => {
      if (this.zustand !== 'jagd' || !this.ich) return; const jetzt = performance.now(), dt = Math.min(0.2, (jetzt - letzte) / 1000); letzte = jetzt; this.laerm = Math.max(0, this.laerm - dt * 14); if (this.liegt) return this.melde(0);
      const t = this.tier, z = G.ZUSTAENDE[t[4]], liegt = [...this.andere.values()].find(q => q[7] & 2), ziel = liegt || { 1: t[0], 2: t[1] }, d = Math.hypot(ziel[1] - this.x, ziel[2] - this.z), dt2 = Math.hypot(t[0] - this.x, t[1] - this.z);
      if (liegt && d < 2.6) { this.senden('h', liegt[0]); return this.melde(0); }
      if (z === 'betaeubt' && dt2 < 2.6) { this.senden('x'); return this.melde(0); }
      const kx = this.x, kz = this.z, [ux, uz] = this.welt.umweg(kx, kz, ziel[1], ziel[2]), w = Math.atan2(ux - this.x, uz - this.z) + (this.fest > 0 ? this.quer : 0), v = 5.6; this.fest -= dt;
      if (liegt || z === 'betaeubt' || d > 24 || !this.sieht()) { const p = { x: this.x + Math.sin(w) * v * dt, z: this.z + Math.cos(w) * v * dt }; this.welt.stossen(p, 0.42); this.x = p.x; this.z = p.z; this.laerm = Math.max(this.laerm, 14); if (Math.hypot(this.x - kx, this.z - kz) < v * dt * 0.4 && this.fest <= 0) { this.fest = 0.9; this.quer = Math.random() < 0.5 ? -1.4 : 1.4; } }
      this.blick = Math.atan2(-(t[0] - this.x), -(t[1] - this.z)); this.melde(1);
      if (!liegt && z !== 'betaeubt' && this.pfeile > 0 && jetzt - this.letzterSchuss > 2700 && dt2 < 40 && this.sieht()) this.schuss(dt2);
      if (this.pfeile <= 0) { if (this.welt.kisten.some(k => Math.hypot(this.x - k[0], this.z - k[1]) < 3)) { this.senden('a'); this.pfeile = 8; } else this.pfeile = -1; }
    }, 66);
  }
  hoehe(x, z) { return Math.max(this.welt.hoehe(x, z), G.WASSER - 0.9); }
  sieht() { const t = this.tier; return t[6] < 0.8 && this.welt.freieSicht({ x: this.x, y: this.hoehe(this.x, this.z) + 1.68, z: this.z }, { x: t[0], y: this.hoehe(t[0], t[1]) + 1.45, z: t[1] }); }
  schuss(d, daneben = 0) {
    const t = this.tier, y = this.hoehe(t[0], t[1]) + 1.4 - this.hoehe(this.x, this.z) - 1.68 + d * d * 0.0004, w = Math.atan2(t[0] - this.x, t[1] - this.z) + daneben, l = Math.hypot(d, y); this.nr++; this.pfeile--; this.letzterSchuss = performance.now(); this.laerm = 26;
    this.senden('s', this.nr, Math.sin(w) * d / l, y / l, Math.cos(w) * d / l); const nr = this.nr; setTimeout(() => this.senden('t', nr), (d / G.PFEIL_TEMPO) * 1000);
  }
}
module.exports = { Spieler, G };
