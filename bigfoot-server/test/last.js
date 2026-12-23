'use strict';
/* Lasttest: viele Lobbys mit je vier künstlichen Jägern.   node test/last.js 100 25   = 100 Lobbys, 25 Sekunden lang
   Server und Jäger laufen in getrennten Prozessen, damit die Messung stimmt. */
const { fork, spawn } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const warte = ms => new Promise(r => setTimeout(r, ms)), teil = (l, p) => l[Math.min(l.length - 1, Math.floor(l.length * p))];

if (process.send) {
  const { Spieler, G } = require('./spieler'), [u, lobbys, sek] = process.argv.slice(2);
  (async () => {
    const welten = new Map(), opt = { jagt: true, geduld: 20000, welt: d => { const k = d.revier + '/' + d.seed; if (!welten.has(k)) welten.set(k, G.baueGelaende(G.REVIERE[d.revier], d.seed)); return welten.get(k); } }, alle = [];
    for (let i = 0; i < +lobbys; i++) { const l = []; for (let k = 0; k < 4; k++) { const s = new Spieler(u, opt); await s.rein(...(k ? ['rein', l[0].code] : ['neu', i % 5]), { name: [k, k], figur: (i + k) % 8, stufen: [] }); l.push(s); alle.push(s); } l[0].senden('los'); await warte(60); }
    process.send('da'); await new Promise(j => process.once('message', j)); for (const s of alle) { s.luecken = []; s.bytes = 0; } await warte(sek * 1000);
    const luecken = alle.flatMap(s => s.luecken).sort((a, b) => a - b); process.send({ n: alle.length, bilder: luecken.length, bytes: alle.reduce((a, s) => a + s.bytes, 0), median: teil(luecken, 0.5), p99: teil(luecken, 0.99), max: luecken.at(-1), weg: alle.filter(s => s.zuCode).length, treffer: alle.reduce((a, s) => a + s.treffer, 0), siege: alle.filter(s => s.grund === 'sieg').length, zurueck: alle.reduce((a, s) => a + (s.zurueck || 0), 0) }, () => process.exit());
  })().catch(e => { console.error(e); process.exit(1); });
} else (async () => {
  const lobbys = +(process.argv[2] || 100), sek = +(process.argv[3] || 25), helfer = Math.max(1, Math.min(os.cpus().length - 1, 3)), port = 20000 + Math.floor(Math.random() * 9000), u = 'http://127.0.0.1:' + port;
  const s = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT: port, PRO_ADRESSE: 5000, NEU_PRO_MINUTE: 5000, MAX_LEUTE: 5000, MAX_LOBBYS: 2000 }, stdio: ['ignore', 'ignore', 'inherit'] }); for (let i = 0; i < 60; i++) { await warte(250); try { await fetch(u + '/status'); break; } catch { /* startet noch */ } }
  const h = []; for (let i = 0; i < helfer; i++) h.push(fork(__filename, [u, Math.floor(lobbys / helfer) + (i < lobbys % helfer ? 1 : 0), sek])); const bekommen = k => new Promise((ja, nein) => { k.once('message', ja); k.once('exit', c => c && nein(new Error('Helfer kaputt'))); });
  await Promise.all(h.map(bekommen)); const cpu = () => { const f = fs.readFileSync(`/proc/${s.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+f[11] + +f[12]) / 100; }, c0 = cpu(), t0 = performance.now(); h.forEach(k => k.send('los'));
  const r = await Promise.all(h.map(bekommen)), st = await (await fetch(u + '/status')).json(), dt = (performance.now() - t0) / 1000, ram = /VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${s.pid}/status`, 'utf8'))[1] / 1024, sum = k => r.reduce((a, q) => a + q[k], 0);
  console.log(`${lobbys} Lobbys, ${sum('n')} Jäger, ${dt.toFixed(0)} s auf ${os.cpus().length} Kernen (${os.cpus()[0].model})`); console.log(`Server: ${(((cpu() - c0) / dt) * 100).toFixed(0)} % eines Kerns, ${ram.toFixed(0)} MB, ${st.rechenzeit} ms pro Schritt (erlaubt: 33), ${st.hinterher}-mal hinterher`);
  console.log(`Bilder: Abstand normal ${Math.max(...r.map(q => q.median)).toFixed(0)} ms, 99 % unter ${Math.max(...r.map(q => q.p99)).toFixed(0)} ms, längster ${Math.max(...r.map(q => q.max)).toFixed(0)} ms (Soll: 67)`); console.log(`Daten: ${(sum('bytes') / sum('n') / dt / 1024).toFixed(1)} KB/s pro Jäger, zusammen ${((sum('bytes') * 8) / dt / 1e6).toFixed(1)} Mbit/s`); console.log(`Treffer ${sum('treffer')}, Jäger mit Sieg ${sum('siege')}, getrennt ${sum('weg')}, zurückgesetzt ${sum('zurueck')}`); s.kill(); process.exit();
})();
