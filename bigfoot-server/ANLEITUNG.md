# Bigfoot-Jagd auf deinem eigenen Server

Danach können du und deine Freunde zusammen jagen: Link öffnen, Code eingeben, los. Niemand braucht ein Konto.

Du brauchst etwa 30 Minuten und zwei Dinge:

- **Einen VPS mit Ubuntu 24.04.** Standort Schweiz oder Deutschland, damit es nicht ruckelt. Nimm einen, den du jeden Monat kündigen kannst.
- **Eine Domain**, zum Beispiel `deine-domain.ch`. Sie ist nötig, weil Handys nur mit https alles erlauben.

## 1. Server bestellen

Wähl beim Bestellen **Ubuntu 24.04** aus. Danach bekommst du vom Anbieter eine **IP-Adresse** (vier Zahlen mit Punkten) und ein **Passwort**. Behalt das Passwort für dich und schick es niemandem, auch nicht mir in den Chat.

## 2. Domain auf den Server zeigen lassen

Such beim Anbieter deiner Domain die Seite **DNS** und leg einen neuen Eintrag an:

| Feld | Wert |
|---|---|
| Typ | `A` |
| Name | `bigfoot` |
| Ziel | die IP-Adresse deines Servers |

Damit läuft das Spiel später unter `bigfoot.deine-domain.ch`. Bis der Eintrag überall ankommt, dauert es meist ein paar Minuten, selten ein paar Stunden.

## 3. Beim Server anmelden

- **Windows:** „Terminal“ öffnen. **Mac:** „Terminal“ öffnen.
- Eintippen und Enter drücken, mit deiner IP-Adresse:

  ```
  ssh root@DEINE-IP-ADRESSE
  ```

- Fragt er, ob du sicher bist: `yes` eintippen. Dann das Passwort. Beim Tippen siehst du nichts, das ist normal.

Ohne Computer geht es auch: Viele Anbieter haben auf ihrer Webseite eine **Konsole**, die den Server direkt im Browser zeigt.

## 4. Das Spiel einrichten

Diese zwei Zeilen kopieren. In der zweiten deine eigene Adresse einsetzen:

```
curl -fsSLO https://raw.githubusercontent.com/Resevking/Sevx/claude/fervent-davinci-m8kepz/bigfoot-server/einrichten.sh
sudo bash einrichten.sh bigfoot.deine-domain.ch
```

Das dauert ein paar Minuten. Am Ende steht dort **„Fertig! Das Spiel läuft: https://…“**.

Nur mal schnell ausprobieren, noch ohne Domain? Dann als zweite Zeile `sudo bash einrichten.sh ohne-domain`. Das Spiel läuft dann unter `http://DEINE-IP-ADRESSE`.

## 5. Zusammen spielen

1. Alle öffnen `https://bigfoot.deine-domain.ch`.
2. Einer tippt auf **Zusammen jagen** und **Lobby aufmachen**.
3. Er schickt den anderen über **Einladen** den Link oder sagt ihnen den Code, zum Beispiel `WALD-472`.
4. Sind alle da, startet er die Jagd.

**App für Android:** `https://bigfoot.deine-domain.ch/bigfoot-jagd.apk` auf dem Handy öffnen, herunterladen und installieren. Die App ist fest auf `bigfoot.r2games.tech` eingestellt.

Auf dem iPhone: in Safari **Teilen → Zum Home-Bildschirm**. Auf Android: im Browser-Menü **Zum Startbildschirm hinzufügen**. Dann sieht es aus wie eine App.

**Spielstand mitnehmen:** Im alten Spiel **Optionen → Spielstand mitnehmen → Kopieren**. Im neuen an derselben Stelle einsetzen.

## Später

| Was | Befehl auf dem Server |
|---|---|
| Neueste Fassung holen (beendet laufende Jagden) | `sudo bigfoot-update` |
| Andere Adresse einstellen | `sudo bigfoot-update neue-adresse.ch` |
| Ansprechperson auf der Datenschutzseite eintragen | `sudo bigfoot-kontakt "Vorname Name, mail@beispiel.ch"` |
| Läuft es? | `systemctl status bigfoot` |
| Was ist passiert? | `journalctl -u bigfoot -n 50` |
| Neu starten | `sudo systemctl restart bigfoot` |
| Ausschalten | `sudo systemctl disable --now bigfoot` |

Unter `https://bigfoot.deine-domain.ch/status` siehst du, wie viele Lobbys und Spieler gerade da sind.

## Am PC spielen

Das Spiel läuft am PC im Browser, mit Tastatur und Maus: einfach die Adresse des Servers öffnen.

- **Als Programm installieren:** In Chrome oder Edge erscheint rechts in der Adresszeile ein Symbol zum Installieren. Im Spiel steht dasselbe unter „Optionen“. Danach hat das Spiel ein eigenes Fenster und ein Symbol auf dem Desktop.
- **Ohne Internet:** Nach dem ersten Besuch läuft das Einzelspiel auch ohne Verbindung. Zusammen jagen braucht den Server.
- **Tasten:** W A S D laufen, Umschalt rennen, C schleichen, Maus umschauen, Klick oder Leertaste schießen, Rechtsklick oder Q zielen, 1 bis 5 Werkzeuge, E Aktion, F verrammeln, M Karte, Esc Pause.

## Wenn etwas nicht geht

- **„Die Adresse gibt es noch nicht“:** Der DNS-Eintrag aus Schritt 2 fehlt oder ist noch unterwegs. Später `sudo bigfoot-update` starten.
- **„… zeigt auf … statt auf diesen Server“:** Im DNS-Eintrag steht die falsche IP-Adresse.
- **„Auf diesem Server läuft schon ein anderer Webserver“:** Das Skript ändert dann nichts. Schick mir die Meldung.
- **Sonst etwas Rotes:** Kopier die letzten Zeilen in den Chat. Passwörter bitte vorher weglassen.

## Was das Skript macht

Es installiert Node.js (vom Hersteller, mit geprüfter Prüfsumme) und den Webserver Caddy, der sich um https kümmert. Das Spiel läuft als eigener Benutzer ohne besondere Rechte. Die Firewall lässt nur die Anmeldung und die Webseite durch, und Sicherheitsupdates von Ubuntu kommen automatisch. Gespeichert wird auf dem Server nichts über die Spieler: Lobbys stehen nur im Arbeitsspeicher, die Spielstände bleiben auf den Handys.

## Wie viele Spieler passen drauf?

Im Test liefen 100 Lobbys mit 400 künstlichen Jägern gleichzeitig. Der Server brauchte dafür weniger als die Hälfte eines Prozessorkerns und 260 MB Speicher. Ein Spieler verbraucht etwa 16 MB Daten pro Stunde. Eingestellt sind höchstens 250 Lobbys und 900 Spieler. Mehr geht mit einer Datei `/etc/bigfoot/einstellungen`:

```
MAX_LOBBYS=500
MAX_LEUTE=2000
```

Danach `sudo systemctl restart bigfoot`.
