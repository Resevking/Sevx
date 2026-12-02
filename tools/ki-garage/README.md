# KI-Garage

Ein Handyspiel, in dem du deine eigene KI baust: zuerst einen ziemlich dummen Chatbot in Tante Teras Garage, dann bekommt er Funktionen, du rüstest Server auf, legst Abo-Preise fest und baust eine KI-Firma bis zum Superhirn.

Das Spiel liegt in [`public/ki-garage/`](../../public/ki-garage/). Es ist eine Web-App ohne Framework und ohne Server und läuft im Handy-Browser. Man kann sie auch als App auf den Startbildschirm legen.

## Spielen

- **Über deine Website:** Nach dem nächsten Deploy auf Netlify liegt das Spiel unter `https://<deine-seite>/ki-garage/index.html`. Am Handy im Browser öffnen und über „Zum Startbildschirm hinzufügen" installieren. Danach läuft es auch offline.
- **Lokal am Computer:** `public/ki-garage/index.html` direkt im Browser öffnen. Oder einen kleinen Server starten:
  ```bash
  cd public/ki-garage && python3 -m http.server 8000
  # dann http://localhost:8000 öffnen (am Handy im selben WLAN: http://<IP-des-Computers>:8000)
  ```
- **Als eine Datei:** `node tools/ki-garage/build.js standalone` erzeugt `tools/ki-garage/out/ki-garage-offline.html`. Diese eine Datei kann man verschicken und offline öffnen.

## So funktioniert das Spiel

1. **Chatbot:** Du startest mit einem Bot auf einem alten Laptop. Schreib ihm im Chat. Am Anfang versteht er fast nichts und macht Tippfehler. Seine Antworten werden mit jedem Training und jeder Funktion besser.
2. **Funktionen:** Du erforschst zum Beispiel Witze, Mathe, Übersetzer, Gedächtnis, Websuche, Bildgenerator, Sprachausgabe, Code-Assistent, Musik, Video und Agenten-Modus. Jede Funktion kann der Bot danach wirklich: Er rechnet, übersetzt, malt Emoji-Bilder, spielt Melodien, spricht laut (wenn dein Gerät das kann) und führt als Agent Aktionen in deiner Firma aus.
3. **Training:** Größere Modelle sind klüger, brauchen aber Trainingsdaten und Rechenleistung, und jede Nachricht kostet mehr Serverleistung. Im Swipe-Training bewertest du Antworten deines Bots („passt" oder „Quatsch"). Richtige Einschätzungen sind Trainingsdaten.
4. **Server:** Alles läuft auf deinen Servern. Ist die Auslastung über 100 %, wird der Bot langsam, Nutzer ärgern sich und kündigen. Zahlende Kunden werden zuerst bedient. Du kaufst Hardware, ziehst in größere Gebäude um oder mietest Cloud-Server.
5. **Abos:** Du legst für Free, Plus, Pro und Business Preise, Funktionen und Limits fest.

### Die Abo-Logik: Das Abo läuft nur, wenn die Leute es gut finden

- Es gibt fünf Zielgruppen: Schüler, Kreative, Entwickler, Firmen und Alltags-Leute. Jede hat eine eigene Zahlungsbereitschaft und mag andere Funktionen.
- Jede Zielgruppe bewertet jedes Abo: **Wert** (Funktionen × Qualität × Tempo × Vertrauen) gegen **Preis**. Danach entscheiden die Leute, ob sie dich, die Konkurrenz oder gar nichts wählen.
- Wer ein Abo hat, hat eine **Zufriedenheit** von 0 bis 100. Sie setzt sich aus diesen Teilen zusammen:
  - Preis: Zu teuer ärgert mehr, als ein Schnäppchen freut.
  - Qualität: Sie wird mit dem Marktstandard verglichen, und der steigt ständig.
  - Funktionen: Wer wenig zahlt, erwartet weniger.
  - Tempo: Server-Auslastung.
  - Vertrauen: Ruf, Datenschutz, Skandale.
  - Support.
  - Ereignisse.
- **Kündigungen** hängen an der Zufriedenheit. Ab 70 kündigt kaum jemand (unter 3 % im Monat), darunter steigt die Rate steil an. Jede Kündigung hat einen Grund, den du im Monatsbericht und im Herz-Check siehst.
- **Preiserhöhungen** schocken die bestehenden Kunden: Ein Teil kündigt sofort, die anderen sind eine Weile sauer. Danach ist der Preis 7 Tage gesperrt. Die Preisvorschau zeigt dir das vorher.
- **Bewertungen:** Zufriedene Nutzer machen Mundpropaganda. Die Sterne folgen der Zufriedenheit mit etwas Verzögerung, und schlechte Sterne schrecken Neukunden ab. Wer den Bot ausprobiert hat und enttäuscht gegangen ist, kommt so schnell nicht wieder.
- **Zahlen kann nicht jeder:** Viele Schüler haben kein Konto. Spottpreise bringen also nicht automatisch alle ins Abo. Firmen misstrauen zu billigen Angeboten.

Außerdem gibt es Werbekampagnen, ein Team (Entwickler, Support, Marketing, Sicherheit), Investoren, Ereignisse mit Entscheidungen, eine erfundene Konkurrenz, den Weltmarkt, ein Jahreszeugnis mit Schulnoten, Erfolge und vier Enden. Nach einem Ende kannst du mit Gründer-Erfahrung neu starten (Neues Spiel+).

## Für Entwickler

| Datei | Inhalt |
|---|---|
| `public/ki-garage/index.html`, `style.css` | Oberfläche (mobil, hell/dunkel) |
| `public/ki-garage/js/util.js` | deutsche Zahlenformate, deterministischer Zufall |
| `public/ki-garage/js/platform.js` | Speichern (lokal + Cloud), Sprachausgabe, Spracheingabe, echte KI, Sound, Vibration |
| `public/ki-garage/js/data.js` | **alle Inhalte und Stellschrauben** (Preise, Kapazitäten, Zielgruppen, Ereignisse, Quests) |
| `public/ki-garage/js/engine.js` | die Simulation (ohne Grafik, testbar in Node) |
| `public/ki-garage/js/bot.js` | das Chatbot-Gehirn (regelbasiert, offline) |
| `public/ki-garage/js/ui.js`, `main.js` | Darstellung, Spielschleife, Speichern |
| `public/ki-garage/sw.js`, `manifest.webmanifest`, `icon*` | installierbare App (offline) |

```bash
node tools/ki-garage/test-engine.js      # Engine-Tests (Invarianten, Speichern, alle Ereignisse, Enden)
node tools/ki-garage/test-bot.js         # Chatbot-Tests
node tools/ki-garage/sim.js              # Balancing: 5 Spielertypen × 3 Durchläufe
node tools/ki-garage/sim.js balanced 6 42  # ein Durchlauf mit Verlauf
node tools/ki-garage/build.js standalone # eine einzige Offline-HTML-Datei
node tools/ki-garage/build.js artifact   # Fragment für ein claude.ai-Artifact
```

**Balancing-Stand** (`sim.js`, 7 Spieljahre; Ausgewogen und Wucherer je 15 Seeds, die anderen je 5; 1 Spieltag = 2 Sekunden bei 1×):

| Spielertyp | Ergebnis |
|---|---|
| Ausgewogen | gutes Superhirn-Ende in 11 von 15 Läufen, meist nach ~4,8 Jahren (Spanne 3,2–5,7 Jahre, ~40–70 Minuten bei 1×); die anderen schaffen es in 7 Jahren nicht ganz (1,6–15 Mio. Nutzer) |
| Wucherer (dreifacher Preis) | pleite in 15 von 15 Läufen, meist nach ~1,5 Jahren |
| Geizhals (0,99 €) | pleite in 5 von 5 Läufen nach ~2–4 Jahren (Rechenkosten > Einnahmen) |
| Server-Muffel | bleibt unter 1.500 Nutzern, Laune 0 |
| Nichtstuer | stagniert bei ~500 Nutzern |

Wenn du an den Zahlen drehst, lass danach `sim.js` laufen und schau, ob die Tabelle noch so aussieht.
