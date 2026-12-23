# Bigfoot-Jagd als Android-App

Die App zeigt das Spiel von `https://bigfoot.r2games.tech` im Vollbild. Ändert sich das Spiel auf dem Server, ist die App sofort mit dabei. Eine neue APK braucht es nur, wenn sich an der App selbst etwas ändert.

- **Ohne Internet** springt die mitgelieferte Fassung ein: allein jagen geht überall, mit demselben Spielstand.
- **Einladen** öffnet das Teilen-Menü von Android. Einladungslinks öffnen die App, wenn sie installiert ist.
- **Zurück-Taste:** schließt Fenster, macht Pause und legt die App im Hauptmenü in den Hintergrund.
- Läuft ab Android 8. Sie darf nur ins Internet und vibrieren, sonst nichts.

## Bauen

Man braucht Java 17 und aus dem Android-SDK `platforms;android-35` und `build-tools;35.0.1`.

```
ANDROID_HOME=/pfad/zum/sdk SCHLUESSEL=/pfad/bigfoot.jks SCHLUESSEL_PASS=… NUMMER=2 VERSION=1.1 ./bauen.sh
cp bau/bigfoot-jagd.apk ../bigfoot-server/app/
```

`NUMMER` muss bei jeder neuen Fassung größer werden. Der Schlüssel ist immer derselbe und gehört **nie** ins Repository: Ohne ihn kann eine installierte App nicht erneuert werden, dann muss man sie löschen und neu installieren.

## Aufbau

| Datei | Wofür |
|---|---|
| `src/…/MainActivity.java` | die App: Vollbild, Laden, ohne Internet, Zurück-Taste, Teilen |
| `assets/app.js` | verbindet das Spiel mit dem Handy |
| `res/` | Symbol, Name, Farben |
| `../bigfoot-server/app/assetlinks.json` | Nachweis für Android, dass Einladungslinks zur App gehören |
