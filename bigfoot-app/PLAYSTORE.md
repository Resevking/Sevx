# Bigfoot-Jagd in den Play Store bringen

Stand: Dezember 2026. Google ändert die Regeln und die Namen der Menüpunkte öfter. Stimmt etwas nicht mehr, gilt das, was in der Play Console steht.

## Was schon fertig ist

| Was | Wo |
|---|---|
| Die App für den Store (App-Bundle, Android 16) | `store/bigfoot-jagd.aab` |
| App-Symbol 512 × 512 | `store/symbol-512.png` |
| Titelbild 1024 × 500 | `store/titelbild-1024x500.jpg` |
| 6 Screenshots 1080 × 1920 | `store/1-menue.jpg` bis `store/6-alpha.jpg` |
| Datenschutzerklärung | `https://bigfoot.r2games.tech/datenschutz.html` (nach `sudo bigfoot-update`) |
| Texte für den Store-Eintrag | weiter unten |

## Was nur du machen kannst

Du brauchst:

- ein Google-Konto und einmalig 25 US-Dollar für das Entwicklerkonto
- einen Ausweis. Google prüft, wer du bist. Man muss dafür mindestens 18 sein, sonst muss ein Elternteil das Konto eröffnen.
- ein echtes Android-Handy. Google lässt dich damit bestätigen, dass du eines hast.
- 12 Leute mit Android-Handy, die das Spiel 14 Tage lang testen. Das verlangt Google von jedem neuen privaten Konto, bevor eine App öffentlich wird.

Gut zu wissen: Im Store steht dein richtiger Name und dein Land neben der App, dazu eine E-Mail-Adresse für Fragen. Nimm dafür am besten eine eigene Adresse.

### Schritt 1: Entwicklerkonto

1. Öffne `play.google.com/console/signup` und wähle das private Konto („Für mich selbst“).
2. Bezahle die 25 Dollar und lade den Ausweis hoch. Die Prüfung dauert meist ein paar Tage.

### Schritt 2: Server vorbereiten

Auf dem Server, einmal:

```
sudo bigfoot-update
sudo bigfoot-kontakt "Vorname Name, deine-adresse@beispiel.ch"
```

Der zweite Befehl trägt dich als Ansprechperson in die Datenschutzerklärung ein. Google verlangt, dass dort steht, an wen man sich wenden kann. Die Angabe steht nur auf deinem Server, nicht in diesem öffentlichen Projekt.

### Schritt 3: App anlegen

In der Play Console auf „App erstellen“:

- Name: `Bigfoot-Jagd`
- Standardsprache: Deutsch
- App oder Spiel: Spiel
- Kostenlos oder kostenpflichtig: Kostenlos. Das lässt sich später nicht mehr auf kostenpflichtig ändern.

### Schritt 4: Formulare unter „App-Inhalte“

| Formular | Antwort |
|---|---|
| Datenschutzerklärung | `https://bigfoot.r2games.tech/datenschutz.html` |
| App-Zugriff | Alle Funktionen sind ohne Anmeldung nutzbar |
| Werbung | Nein, die App enthält keine Werbung |
| Altersfreigabe | Fragebogen ehrlich ausfüllen, Angaben dazu stehen unten |
| Zielgruppe | 13 Jahre und älter. Mit jüngeren Kindern als Zielgruppe gelten viel strengere Regeln, und das Spiel ist gruselig. |
| Datensicherheit | Angaben dazu stehen unten |
| Werbe-ID | Nein, die App nutzt keine Werbe-ID |
| Behörden-App, Finanzfunktionen, Gesundheit, Nachrichten-App | Nein |

**Fragebogen zur Altersfreigabe.** Das sind die Tatsachen zum Spiel:

- Kategorie: Spiel
- Gewalt: Ja, leicht. Man schießt mit Betäubungspfeilen auf Fabelwesen. Es gibt kein Blut und keine Verletzungen, die Wesen schlafen ein. Ein Wesen kann den Spieler packen, der Spieler verliert dann ein Herz.
- Angst und Grusel: Ja. Dunkler Wald, Schreckmomente, unheimliche Geräusche.
- Sexuelle Inhalte, derbe Sprache, Drogen, Alkohol, Glücksspiel: Nein
- Austausch zwischen Spielern: Man kann online zusammen spielen. Es gibt keinen freien Chat, nur sechs feste Zurufe. Spieler können sich und ihrer Lobby einen eigenen Namen geben. Andere sehen diesen Namen.
- Standort teilen: Nein
- Käufe in der App: Nein

**Formular zur Datensicherheit.** Das Spiel schickt beim Zusammenspielen Spielername, Figur und Bewegungen an den Server. Der Server hält sie nur im Arbeitsspeicher, bis die Lobby zu ist. Seit man den Spielernamen selbst eintippen kann, zählt er bei Google als „Name“ (dazu gehören auch Spitznamen). Am sichersten gibst du das so an:

- Erhebt oder teilt die App Nutzerdaten: Ja
- Werden die Daten verschlüsselt übertragen: Ja
- Können Nutzer verlangen, dass Daten gelöscht werden: Ja. Auf dem Server bleibt ohnehin nichts liegen, und der Spielstand lässt sich im Spiel löschen.
- Datentyp: Personenbezogene Daten, Name
- Erhoben: Ja. Weitergegeben: Nein.
- Wird nur kurzzeitig verarbeitet: Ja
- Pflicht oder freiwillig: Freiwillig. Man kann beim gewürfelten Namen bleiben.
- Zweck: App-Funktionen

Das ist meine Lesart der Regeln. Die Erklärung gibst du ab, also lies die Hilfetexte im Formular einmal selbst. Baust du später ein Konto, eine Bestenliste oder Werbung ein, musst du das Formular ändern.

**Eigene Namen sind für Google „Inhalte von Nutzern“.** Dafür verlangt Google Regeln, eine Prüfung, eine Meldefunktion und eine Möglichkeit, Leute auszusperren. Das Spiel hat dafür:

- Regeln, die beim Eintippen des Namens stehen, und noch einmal in der Datenschutzerklärung
- einen Wortfilter auf dem Server, der Schimpfwörter auch in verdrehter Schreibweise ablehnt
- „Namen melden“ bei jedem Mitspieler und bei jeder Lobby. Ein gemeldeter Name ist sofort für alle weg.
- „Rauswerfen“ für den Leiter einer Lobby. Wer hinausgeworfen wurde, kommt zehn Minuten nicht zurück.

Fragt Google bei der Prüfung nach, kannst du genau diese vier Punkte nennen. Rutscht ein Wort durch den Filter, sag es mir, dann kommt es auf die Liste.

### Schritt 5: Store-Eintrag

Unter „Store-Eintrag“ die Texte von unten einfügen und die Bilder aus `store/` hochladen:

- App-Symbol: `symbol-512.png`
- Vorstellungsgrafik: `titelbild-1024x500.jpg`
- Smartphone-Screenshots: die sechs nummerierten Bilder
- Kategorie: Action
- Kontakt: deine E-Mail-Adresse, als Website `https://bigfoot.r2games.tech`

### Schritt 6: Geschlossener Test

1. Unter „Testen“ einen geschlossenen Test anlegen.
2. `bigfoot-jagd.aab` hochladen. Bei der App-Signatur den Vorschlag von Google annehmen („Play App-Signatur“).
3. Eine Liste mit den Google-Adressen von mindestens 12 Testern anlegen. Nimm lieber 15 bis 20, falls jemand abspringt.
4. Den Test zur Prüfung senden. Danach bekommst du einen Link. Jeder Tester muss ihn öffnen, dem Test beitreten und die App aus dem Play Store installieren.
5. Die 14 Tage laufen erst, wenn 12 Tester beigetreten sind. Tritt jemand wieder aus, zählt er nicht mehr.

Wer das Spiel schon als APK installiert hat, muss es vorher löschen, weil die App aus dem Store anders unterschrieben ist. Der Spielstand geht dabei verloren. Vorher im Spiel unter „Optionen“ auf „Spielstand mitnehmen“ tippen, den Text kopieren und danach wieder einfügen.

### Schritt 7: Veröffentlichen

Nach den 14 Tagen erscheint in der Play Console „Produktionszugriff beantragen“. Google fragt dort, wie der Test lief und was du geändert hast. Wird der Antrag angenommen, kannst du die App für alle freigeben. Die erste Prüfung dauert meist einige Tage.

### Schritt 8: Einladungslinks

Damit Einladungslinks direkt in der App aus dem Store aufgehen, braucht der Server den Fingerabdruck des Schlüssels von Google. Er steht in der Play Console unter „App-Signatur“ beim „Zertifikat für den App-Signaturschlüssel“ als SHA-256. Er ist nicht geheim. Er kommt als zweiter Eintrag in `bigfoot-server/app/assetlinks.json`.

## Texte für den Store-Eintrag

**Name der App** (höchstens 30 Zeichen)

<!--NAME-->
Bigfoot-Jagd
<!--/NAME-->

**Kurzbeschreibung** (höchstens 80 Zeichen)

<!--KURZ-->
Schleich durch den dunklen Wald und fang den Bigfoot. Allein oder zu viert.
<!--/KURZ-->

**Vollständige Beschreibung** (höchstens 4000 Zeichen)

<!--LANG-->
Irgendwo hinter dir knackt ein Ast. Deine Lampe flackert. Und die Fußabdrücke vor dir sind noch frisch.

In Bigfoot-Jagd ziehst du nachts durch sechs wilde Reviere und suchst Wesen, die es eigentlich nicht geben dürfte. Du folgst ihrer Fährte, betäubst sie mit dem Pfeilgewehr und legst ihnen einen Peilsender an. Das klingt einfach. Aber sie jagen auch dich.

SECHS WESEN, JEDES DENKT ANDERS
• Der Lauerer versteckt sich hinter den Tannen und schaut hervor.
• Der Nebelschrat steht reglos im Nebel. Schau nicht weg, sonst steht er näher.
• Der Moorschlinger taucht im schwarzen Wasser. Bleib weg vom Ufer.
• Der Bleiche legt falsche Spuren und gräbt sich im Schnee ein.
• Der Alpha ist drei Meter groß. Er kreist um dich und kommt, wenn du wegschaust.
• Der Schattenläufer hasst Licht. Wo er hinkommt, gehen die Lampen aus.

Sie weichen aus, wenn du zielst. Sie greifen an, wenn du nachlädst. Die Schlauen klauen deinen Köder, zerreißen dein Netz und ahmen die Rufe deiner Freunde nach.

JEDE JAGD IST ANDERS
Jedes gefangene Wesen kommt eine Gefahrenstufe stärker zurück, bis Stufe 10. Dazu kommen Überraschungen: dichter Nebel, ein Riese, knappe Pfeile oder ein Glückstag mit doppelter Prämie. Aufträge bringen Extra-Geld und einen höheren Rang, vom Neuling bis zur Waldlegende.

SECHS GROSSE REVIERE
Tannental, Nebelsee, Schwarzmoor, Frostkamm, Blutmondschlucht und das Geisterdorf. Jede Karte ist anders gebaut, mit Sägewerk, Insel, Pfahlhaus, Flugzeugwrack, Höhlen und einem verlassenen Dorf. Regen, Sturm, Schnee und Gewitter ziehen durch. Im Blitz siehst du ihn kurz.

VERSCHANZ DICH
In jedem Revier stehen Hütten. Verrammle Tür und Fenster mit Brettern, mach das Licht aus oder versteck dich im Schrank, während er das Haus durchsucht.

ALLEIN ODER ZU VIERT
Eröffne eine Lobby, gib ihr einen Namen, schick deinen Freunden den Code und jagt zusammen. Es gibt keinen Chat, nur feste Zurufe wie „Hier ist er!“ oder „Hilfe!“.

EINER SPIELT DEN BIGFOOT
In der Lobby kann einer von euch den Bigfoot übernehmen. Er packt die Jäger, brüllt, wittert sie und schlägt Türen ein. Die anderen müssen ihn betäuben, bevor er alle erwischt.

ACHT JÄGER ZUR AUSWAHL
Waldläuferin, Förster, Fallenstellerin, Sprinter, Forscherin, Holzfäller, Sanitäter und Nachteule. Jede Figur kann eine Sache besser als die anderen.

DEINE AUSRÜSTUNG
Wärmebildkamera, Lockruf, Köder, Netzfallen, Fotofallen und Leuchtfackeln. Mit den Prämien kaufst du stärkere Pfeile, leisere Stiefel, einen schnelleren Lader und eine Schutzweste.

GRUSELIG, ABER OHNE BLUT
Es wird dunkel und unheimlich, und du wirst dich erschrecken. Blut und rohe Gewalt gibt es nicht. Die Wesen werden betäubt, nicht verletzt.

FAIR
• Keine Werbung
• Keine Käufe
• Kein Konto
• Allein auch ohne Internet spielbar

Das Spiel ist auf Deutsch.
<!--/LANG-->

## Später: eine neue Fassung hochladen

Jede neue Fassung braucht eine höhere Nummer und muss mit demselben Schlüssel unterschrieben sein wie die erste:

```
ANDROID_HOME=/pfad/zum/sdk BUNDLETOOL=/pfad/bundletool-all.jar SCHLUESSEL=/pfad/bigfoot.jks SCHLUESSEL_PASS=… NUMMER=15 VERSION=1.14 ./bauen.sh
```

Das Bundle liegt danach in `bau/bigfoot-jagd.aab`. Die Schlüsseldatei gehört nie in dieses Projekt. Geht sie verloren, kann man bei Google einen neuen Upload-Schlüssel beantragen.

Kleine Änderungen am Spiel brauchen keine neue Fassung im Store: Die App holt sich das Spiel vom Server. Eine neue Fassung ist nur nötig, wenn sich die App selbst ändert, die mitgelieferte Kopie für das Spielen ohne Internet neu sein soll, oder Google eine neuere Android-Stufe verlangt. Das passiert etwa einmal im Jahr.
