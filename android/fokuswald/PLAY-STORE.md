# Arbora in den Google Play Store bringen

Stand: 17. Dezember 2026. Diese Anleitung geht Schritt für Schritt durch die Play Console. Alles, was du hochladen musst, liegt in diesem Ordner.

## Was schon in der App erledigt ist

| Anforderung von Google Play | Stand in Arbora |
|---|---|
| Ziel-Android-Version: neue Apps müssen Android 16 (API 36) als Ziel haben | targetSdk 36, gebaut mit dem Android-16-SDK |
| Upload als Android App Bundle (.aab), nicht als .apk | `Arbora.aab`, signiert mit deinem Upload-Schlüssel |
| Randlose Darstellung (Pflicht ab Android 15/16) | Inhalt wird um Statusleiste, Navigationsleiste, Kamera-Aussparung und Tastatur herum eingerückt |
| Zurück-Geste mit Vorschau (Android 16) | eingebaut |
| Benachrichtigungen: Erlaubnis erst fragen, wenn sie gebraucht wird | Arbora fragt beim ersten Start eines Timers |
| Datenschutzerklärung in der App | Einstellungen → „Datenschutz“ |
| Anpassbares App-Symbol inkl. einfarbiger Variante | vorhanden |
| Sprachen | Deutsch, Englisch, Französisch; startet in der Sprache des Handys (sonst Englisch), umstellbar unter Einstellungen → Sprache |
| Keine Werbung, kein Tracking, keine Verbindungen nach außen | die App lädt alles aus sich selbst |

## Dateien

| Datei | Wofür |
|---|---|
| `Arbora.aab` | das, was du in der Play Console hochlädst (Version 1.9, versionCode 10) |
| `Arbora.apk` | nur zum direkten Testen auf deinem Handy (nicht hochladen) |
| `upload/arbora-upload.jks` + `upload/passwort.txt` | dein **Upload-Schlüssel**. Nicht im Repo, gut aufbewahren (z. B. Passwort-Manager + Cloud-Speicher). Ohne ihn kannst du keine Updates hochladen (Google kann ihn auf Anfrage zurücksetzen, das dauert aber Tage). |
| `store/icon-512.png` | App-Symbol für den Store (512 × 512) |
| `store/feature-grafik-de/en/fr-1024x500.png` | Feature-Grafik je Sprache |
| `store/screenshot-de-*.png`, `-en-*`, `-fr-*` | je 6 Handy-Screenshots (1080 × 1920) pro Sprache |
| `store/store-texte.md` | Name, Kurz- und Langbeschreibung auf Deutsch, Englisch und Französisch |

## 1. Entwicklerkonto

1. Auf play.google.com/console ein Entwicklerkonto anlegen (einmalig 25 US-Dollar, Ausweis wird geprüft; du musst mindestens 18 Jahre alt sein).
2. Kontotyp „Privatperson“ reicht.
3. **Wichtig bei neuen privaten Konten:** Bevor die App für alle veröffentlicht werden darf, musst du einen **geschlossenen Test mit mindestens 12 Testern, 14 Tage am Stück** machen. Plane das ein: Freunde/Familie mit Android-Handy und Google-Konto einladen.

## 2. App anlegen

Play Console → „App erstellen“:
- App-Name: **Arbora: Fokus-Timer & Wald**
- Standardsprache: Deutsch (Deutschland) – oder Deutsch (Schweiz)
- App oder Spiel: **App**
- Kostenlos oder kostenpflichtig: **Kostenlos**
- Erklärungen (Richtlinien, Exportgesetze) bestätigen

Beim ersten Hochladen fragt Google nach **Play App-Signatur**: „Google soll den App-Signaturschlüssel erstellen und verwalten“ wählen (Standard). Dein Upload-Schlüssel ist dann nur zum Hochladen da.

## 3. App-Inhalte („Richtlinien“ → „App-Inhalte“)

| Abschnitt | Antwort |
|---|---|
| Datenschutzerklärung | **https://claude.ai/artifact/MhHGuUQweHjYMfKtjdhSKm** eintragen. Vorher in Claude öffnen → „Teilen“ → Zugriff auf **„Jeder mit dem Link“ (öffentlich)** stellen und im privaten Browserfenster prüfen, dass die Seite ohne Anmeldung aufgeht. |
| App-Zugriff | „Alle Funktionen sind ohne besondere Zugriffsrechte verfügbar“ |
| Anzeigen | „Nein, meine App enthält keine Anzeigen“ |
| Einstufung des Inhalts | Fragebogen: Kategorie „Alle anderen App-Typen“ (Produktivität). Gewalt, Sexualität, Sprache, Drogen, Glücksspiel: überall **Nein**. Nutzer können nicht miteinander interagieren oder Inhalte teilen: **Nein**. Standort teilen: **Nein**. Digitale Käufe: **Nein**. Ergebnis: USK 0 / PEGI 3 / „Jeder“. |
| Zielgruppe | **13 Jahre und älter** (13–15, 16–17, 18+). „Spricht die App versehentlich Kinder an?“ → Nein. (Wer unter 13 auswählt, muss zusätzlich die Familienrichtlinien erfüllen.) |
| Datensicherheit | „Erfasst oder teilt deine App Nutzerdaten?“ → **Nein**. Begründung: Alle Daten bleiben auf dem Gerät, die App sendet nichts. Zur Android-Sicherung: Android kann den App-Speicher in der persönlichen Sicherung des Nutzers (sein Google-Konto) ablegen. Darauf hast du keinen Zugriff, und der Nutzer steuert sie selbst; deshalb zählt das nach unserer Einschätzung nicht als Erfassung durch dich. Google prüft die Angaben nicht vorab, verantwortlich bist du. Wenn dir das zu unsicher ist, sag Bescheid, dann schalte ich die Sicherung in der App ab (Nachteil: Beim Handywechsel ist der Wald weg). |
| Regierungs-, Finanz-, Gesundheits-, News-App | jeweils **Nein** |
| Berechtigung „Genaue Wecker“ (USE_EXACT_ALARM) | Kernfunktion: **Timer**. Text zum Einfügen: „Arbora ist eine Fokus-Timer-App. Die Kernfunktion ist ein vom Nutzer gestellter Countdown (5 bis 180 Minuten). Wenn der Countdown endet, muss der Nutzer pünktlich benachrichtigt werden, auch wenn die App geschlossen ist oder das Gerät im Ruhemodus ist. Ungenaue Wecker können sich um mehrere Minuten verschieben, dann wäre die Timer-Funktion unbrauchbar.“ |

## 4. Store-Eintrag („Wachsen“ → „Store-Präsenz“ → „Haupt-Store-Eintrag“)

- Texte aus `store/store-texte.md` (Abschnitt Deutsch) einfügen.
- App-Symbol: `store/icon-512.png`
- Feature-Grafik: `store/feature-grafik-de-1024x500.png`
- Handy-Screenshots: die 6 Bilder `store/screenshot-de-*.png`
- Danach „Übersetzungen verwalten“ → „Eigene Übersetzungen hinzufügen“ → Englisch (USA) und Französisch (Frankreich): dort die englischen bzw. französischen Texte, Feature-Grafiken und Screenshots hochladen. (Optional zusätzlich Englisch (UK) und Französisch (Kanada) mit denselben Dateien.)
- Kategorie: Produktivität
- Kontaktdaten: support@truecloud.online (Pflicht, öffentlich sichtbar)

## 5. Geschlossener Test (Pflicht für neue private Konten)

1. „Testen“ → „Geschlossener Test“ → Track erstellen → Länder auswählen.
2. Tester: eine E-Mail-Liste mit mindestens 12 Google-Konten anlegen (oder eine Google Group).
3. „Neuen Release erstellen“ → `Arbora.aab` hochladen → Versionshinweise, z. B. „Erste Testversion von Arbora“ → überprüfen → veröffentlichen.
4. Den Teilnahme-Link an alle Tester schicken. Jeder muss beitreten und die App installieren.
5. **14 Tage** warten, ohne dass Tester austreten. Danach unter „Dashboard“ den **Produktionszugriff beantragen** (Google stellt ein paar Fragen zum Test).

## 6. Veröffentlichen

Nach der Freigabe: „Produktion“ → neuen Release mit derselben (oder neuerer) `Arbora.aab` → Länder wählen → zur Überprüfung senden. Die Prüfung durch Google dauert meist 1 bis 7 Tage.

## Updates später

1. In `AndroidManifest.xml` `versionCode` um 1 erhöhen und `versionName` anpassen.
2. `ANDROID_HOME=/opt/android-sdk ./build.sh play` baut eine neue `Arbora.aab` (braucht den Upload-Schlüssel in `upload/`).
3. In der Play Console einen neuen Release mit der neuen Datei erstellen.

## Hinweise

- Die Test-App, die du bisher direkt installiert hast (Paket `app.fokuswald`), ist eine andere App als die Play-Version (`app.arbora`). Die Bäume aus der Test-App wandern nicht mit.
- Im Play Store gibt es bereits eine Pflanzen-Erkennungs-App „Arbora AI“. Gleiche Namen sind erlaubt; der Zusatz „Fokus-Timer & Wald“ macht den Unterschied klar.
