'use strict';
/* Lädt die Spielteile, die Spiel und Server gemeinsam haben, aus dem Ordner des Spiels.
   Es sind normale Browser-Skripte ohne Export. Sie teilen sich hier wie dort einen Namensraum. */
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');

const ORDNER = process.env.SPIEL_ORDNER || path.join(__dirname, '..', 'public', 'bigfoot-jagd');
for (const f of ['rechnen.js', 'karten.js', 'gelaende.js', 'regeln.js', 'wesen.js']) vm.runInThisContext(fs.readFileSync(path.join(ORDNER, f), 'utf8'), { filename: path.join(ORDNER, f) });

module.exports = {
  ORDNER,
  ...vm.runInThisContext(`({ klemm, misch, winkelDiff, REVIERE, KARTEN, HAUSFORM, WASSER, LAGER, baueGelaende, AUSRUESTUNG, FIGUREN, STUFE_MAX, UMSTAENDE, jagdWesen, umstandWuerfeln, WETTER, wetterBei, blitzZeiten, FOTO_WEIT, FACKEL_DAUER, FACKEL_WEIT, BESTIE, JAGDZEIT, PFEILE, PFEIL_TEMPO, TEAM_MAX,
    NAME_A, NAME_B, NAME_LANG, LOBBY_LANG, eigenName, ZURUFE, LOBBY_WORTE, werteVon, neuesWesen, neueTiere, ZUSTAENDE, VERBORGEN, RUHIG, AUGE_H })`),
};
