#!/usr/bin/env bash
# Baut die Android-App:  ANDROID_HOME=/pfad/zum/sdk SCHLUESSEL=/pfad/bigfoot.jks SCHLUESSEL_PASS=… ./bauen.sh
# Braucht Java 17 oder neuer und aus dem Android-SDK: platforms;android-36 und build-tools;36.0.0. Ergebnis: bau/bigfoot-jagd.apk
# Mit BUNDLETOOL=/pfad/bundletool-all.jar entsteht zusätzlich bau/bigfoot-jagd.aab für den Play Store.
# TESTFASSUNG=1 baut eine Variante, in die man mit den Entwicklerwerkzeugen von Chrome hineinschauen kann.
# Der Schlüssel gehört nie ins Repository. Ohne ihn lässt sich eine installierte App nicht mehr erneuern.
set -Eeuo pipefail
cd "$(dirname "$0")"
VERSION="${VERSION:-1.0}"; NUMMER="${NUMMER:-1}"
: "${ANDROID_HOME:?Bitte ANDROID_HOME setzen}" "${SCHLUESSEL:?Bitte SCHLUESSEL setzen}" "${SCHLUESSEL_PASS:?Bitte SCHLUESSEL_PASS setzen}"
export SCHLUESSEL_PASS
W="$ANDROID_HOME/build-tools/36.0.0"; A="$ANDROID_HOME/platforms/android-36/android.jar"; SPIEL=../public/bigfoot-jagd; ZIEL=36

mkdir -p bau; rm -rf bau/assets bau/gen bau/klassen bau/dex bau/modul bau/*.apk bau/*.aab bau/*.zip; mkdir -p bau/{assets/spiel,gen,klassen,dex,modul}

# Das Spiel fährt mit, damit es auch ohne Internet läuft
cp assets/* bau/assets/
cp "$SPIEL"/* bau/assets/spiel/

"$W/aapt2" compile --dir res -o bau/res.zip
"$W/aapt2" link ${TESTFASSUNG:+--debug-mode} -o bau/roh.apk -I "$A" --manifest AndroidManifest.xml --java bau/gen -A bau/assets --min-sdk-version 26 --target-sdk-version "$ZIEL" --version-code "$NUMMER" --version-name "$VERSION" bau/res.zip
javac -nowarn -Xlint:-options --release 11 -encoding UTF-8 -classpath "$A" -d bau/klassen $(find src bau/gen -name '*.java')
"$W/d8" --release --min-api 26 --lib "$A" --output bau/dex $(find bau/klassen -name '*.class')
(cd bau/dex && zip -q ../roh.apk classes.dex)
"$W/zipalign" -f 4 bau/roh.apk bau/gerade.apk
"$W/apksigner" sign --ks "$SCHLUESSEL" --ks-pass env:SCHLUESSEL_PASS --v1-signing-enabled false --out bau/bigfoot-jagd.apk bau/gerade.apk
rm -f bau/roh.apk bau/gerade.apk bau/*.idsig
"$W/apksigner" verify --print-certs bau/bigfoot-jagd.apk | grep SHA-256
ls -lh bau/bigfoot-jagd.apk

# Für den Play Store: dieselben Teile als App-Bundle. Google baut daraus die APKs und signiert sie selbst,
# unser Schlüssel weist nur aus, dass das Bundle von uns kommt.
if [ -n "${BUNDLETOOL:-}" ]; then
  "$W/aapt2" link --proto-format -o bau/proto.apk -I "$A" --manifest AndroidManifest.xml -A bau/assets --min-sdk-version 26 --target-sdk-version "$ZIEL" --version-code "$NUMMER" --version-name "$VERSION" bau/res.zip
  (cd bau/modul && unzip -q ../proto.apk && mkdir manifest dex && mv AndroidManifest.xml manifest/ && cp ../dex/classes.dex dex/ && zip -qr ../base.zip .)
  java -jar "$BUNDLETOOL" build-bundle --modules=bau/base.zip --output=bau/bigfoot-jagd.aab
  jarsigner -keystore "$SCHLUESSEL" -storepass:env SCHLUESSEL_PASS -sigalg SHA256withRSA -digestalg SHA-256 bau/bigfoot-jagd.aab bigfoot > /dev/null
  rm -rf bau/proto.apk bau/base.zip bau/modul
  ls -lh bau/bigfoot-jagd.aab
fi
