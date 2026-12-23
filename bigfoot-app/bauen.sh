#!/usr/bin/env bash
# Baut die Android-App:  ANDROID_HOME=/pfad/zum/sdk SCHLUESSEL=/pfad/bigfoot.jks SCHLUESSEL_PASS=… ./bauen.sh
# Braucht Java 17 oder neuer und aus dem Android-SDK: platforms;android-35 und build-tools;35.0.1. Ergebnis: bau/bigfoot-jagd.apk
# TESTFASSUNG=1 baut eine Variante, in die man mit den Entwicklerwerkzeugen von Chrome hineinschauen kann.
# Der Schlüssel gehört nie ins Repository. Ohne ihn lässt sich eine installierte App nicht mehr erneuern.
set -Eeuo pipefail
cd "$(dirname "$0")"
VERSION="${VERSION:-1.0}"; NUMMER="${NUMMER:-1}"
: "${ANDROID_HOME:?Bitte ANDROID_HOME setzen}" "${SCHLUESSEL:?Bitte SCHLUESSEL setzen}" "${SCHLUESSEL_PASS:?Bitte SCHLUESSEL_PASS setzen}"
export SCHLUESSEL_PASS
W="$ANDROID_HOME/build-tools/35.0.1"; A="$ANDROID_HOME/platforms/android-35/android.jar"; SPIEL=../public/bigfoot-jagd
DREI=https://registry.npmjs.org/three/-/three-0.149.0.tgz
DREI_SUMME=8a5f7249903b54d30f79f708699d2fed2d6a1d0741a4cd41377d1f01bb5a2271

mkdir -p bau; rm -rf bau/assets bau/gen bau/klassen bau/dex bau/*.apk bau/res.zip; mkdir -p bau/{assets/spiel,gen,klassen,dex}
[ -f bau/three.min.js ] || curl -fsSL --retry 3 "$DREI" | tar -xzO package/build/three.min.js > bau/three.min.js
echo "$DREI_SUMME  bau/three.min.js" | sha256sum -c --quiet -

# Das Spiel fährt mit, damit es auch ohne Internet läuft
cp assets/* bau/three.min.js bau/assets/
cp "$SPIEL"/index.html "$SPIEL"/*.js bau/assets/spiel/

"$W/aapt2" compile --dir res -o bau/res.zip
"$W/aapt2" link ${TESTFASSUNG:+--debug-mode} -o bau/roh.apk -I "$A" --manifest AndroidManifest.xml --java bau/gen -A bau/assets --min-sdk-version 26 --target-sdk-version 35 --version-code "$NUMMER" --version-name "$VERSION" bau/res.zip
javac -nowarn -Xlint:-options --release 11 -encoding UTF-8 -classpath "$A" -d bau/klassen $(find src bau/gen -name '*.java')
"$W/d8" --release --min-api 26 --lib "$A" --output bau/dex $(find bau/klassen -name '*.class')
(cd bau/dex && zip -q ../roh.apk classes.dex)
"$W/zipalign" -f 4 bau/roh.apk bau/gerade.apk
"$W/apksigner" sign --ks "$SCHLUESSEL" --ks-pass env:SCHLUESSEL_PASS --v1-signing-enabled false --out bau/bigfoot-jagd.apk bau/gerade.apk
rm -f bau/roh.apk bau/gerade.apk bau/*.idsig
"$W/apksigner" verify --print-certs bau/bigfoot-jagd.apk | grep SHA-256
ls -lh bau/bigfoot-jagd.apk
