#!/usr/bin/env node
/* KI-Garage · Build
   Baut das Spiel aus public/ki-garage/ zu EINER HTML-Datei.

   node tools/ki-garage/build.js artifact   [ausgabe.html]  → Fragment für claude.ai-Artifacts
   node tools/ki-garage/build.js standalone [ausgabe.html]  → komplette Offline-Datei (zum Teilen/Herunterladen)

   Ohne Ausgabepfad landet die Datei in tools/ki-garage/out/ (von git ignoriert).
   Die Markierungen in index.html steuern, was wohin kommt:
     <!-- build:css --> … <!-- /build:css -->        Stylesheets werden eingebettet
     <!-- build:js --> … <!-- /build:js -->          Skripte werden in Reihenfolge eingebettet
     <!-- artifact:head-start/-end -->               Kopfteil fürs Artifact (Titel, Fonts, CSS)
     <!-- artifact:body-start/-end -->               Inhalt fürs Artifact
     <!-- pwa:start --> … <!-- pwa:end -->           nur für die gehostete Version (Manifest, Service Worker) */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../public/ki-garage');
const mode = process.argv[2] || 'artifact';
if (!['artifact', 'standalone'].includes(mode)) {
  console.error('Modus muss "artifact" oder "standalone" sein.');
  process.exit(1);
}
const out =
  process.argv[3] ||
  path.resolve(__dirname, 'out', mode === 'artifact' ? 'ki-garage-artifact.html' : 'ki-garage-offline.html');

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const safeScript = (code) => code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

let html = read('index.html');

html = html.replace(/<!-- build:css -->([\s\S]*?)<!-- \/build:css -->/, (m, inner) => {
  const hrefs = [...inner.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  return '<style>\n' + hrefs.map(read).join('\n') + '\n</style>';
});

html = html.replace(/<!-- build:js -->([\s\S]*?)<!-- \/build:js -->/, (m, inner) => {
  const srcs = [...inner.matchAll(/src="([^"]+)"/g)].map((x) => x[1]);
  const code = srcs.map((s) => '/* ---- ' + s + ' ---- */\n' + read(s)).join('\n');
  return '<script>\n' + safeScript(code) + '\n</script>';
});

let result;
if (mode === 'artifact') {
  const pick = (name) => {
    const m = html.match(new RegExp('<!-- artifact:' + name + '-start -->([\\s\\S]*?)<!-- artifact:' + name + '-end -->'));
    if (!m) throw new Error('Markierung artifact:' + name + ' fehlt in index.html');
    return m[1].trim();
  };
  result = pick('head') + '\n' + pick('body') + '\n';
} else {
  result = html.replace(/<!-- pwa:start -->[\s\S]*?<!-- pwa:end -->/g, '');
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, result);
console.log(mode + ': ' + out + ' (' + Math.round(result.length / 1024) + ' KB)');
