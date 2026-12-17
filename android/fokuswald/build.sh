#!/usr/bin/env bash
# Baut Fokuswald aus public/fokuswald/ – ohne Gradle, mit dem offiziellen Android-SDK (API 36).
#   ./build.sh            -> Fokuswald.apk  (zum direkten Installieren, Test-Schlüssel)
#   ./build.sh play       -> zusätzlich Fokuswald.aab (für Google Play, mit dem Upload-Schlüssel)
# Braucht: ANDROID_HOME mit platforms;android-36 und build-tools;36.1.0, bundletool.jar dort, JDK 17+.
# Upload-Schlüssel für Play: upload/fokuswald-upload.jks und upload/passwort.txt (nie ins Repo!).
set -euo pipefail
cd "$(dirname "$0")"
SDK=${ANDROID_HOME:-/opt/android-sdk}
JAR=$SDK/platforms/android-36/android.jar
BT=$SDK/build-tools/36.1.0
BUNDLETOOL=$SDK/bundletool.jar
B=build; rm -rf $B; mkdir -p $B/gen $B/classes $B/dex

# 1. Seiten übernehmen; Google-Fonts durch die eingebauten Schriften ersetzen
python3 - <<'PY'
import re
for name in ('index.html', 'datenschutz.html'):
    s = open('../../public/fokuswald/' + name, encoding='utf-8').read()
    s = re.sub(r'<link rel="preconnect"[^>]*>\n', '', s)
    s = re.sub(r'<link href="https://fonts.googleapis.com/[^>]*>', '<link rel="stylesheet" href="fonts.css">', s)
    s = re.sub(r'<link rel="manifest"[^>]*>\n', '', s)
    assert 'fonts.googleapis' not in s, name
    open('assets/www/' + name, 'w', encoding='utf-8').write(s)
PY
cp ../../public/fokuswald/icon.svg assets/www/icon.svg

# 2. Ressourcen
$BT/aapt2 compile --dir res -o $B/res.zip
# Version, minSdk und targetSdk stehen in AndroidManifest.xml
LINK=(-I "$JAR" --manifest AndroidManifest.xml -A assets --auto-add-overlay $B/res.zip)
$BT/aapt2 link "${LINK[@]}" --java $B/gen -o $B/basis.apk

# 3. Code
javac --release 17 -nowarn -Xlint:-options -classpath "$JAR" -d $B/classes $(find src $B/gen -name '*.java')
$BT/d8 --release --min-api 26 --lib "$JAR" --output $B/dex $(find $B/classes -name '*.class')

# 4. APK (Test, direkt installierbar)
cp $B/basis.apk $B/unsigned.apk
(cd $B/dex && zip -q ../unsigned.apk classes.dex)
$BT/zipalign -f -p 4 $B/unsigned.apk $B/aligned.apk
[ -f fokuswald.keystore ] || keytool -genkeypair -keystore fokuswald.keystore -storepass android -keypass android \
  -alias fokuswald -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=Fokuswald" >/dev/null 2>&1
$BT/apksigner sign --ks fokuswald.keystore --ks-pass pass:android --key-pass pass:android --out Fokuswald.apk $B/aligned.apk
$BT/apksigner verify Fokuswald.apk
echo "APK: $(ls -la Fokuswald.apk)"

# 5. App Bundle (.aab) für Google Play
if [ "${1:-}" = "play" ]; then
  if [ -z "${TEST:-}" ] && grep -q "KONTAKT_EMAIL" assets/www/datenschutz.html; then echo "Datenschutz: Kontakt-E-Mail fehlt noch (public/fokuswald/datenschutz.html)"; exit 1; fi
  $BT/aapt2 link "${LINK[@]}" --proto-format -o $B/proto.apk
  mkdir -p $B/base/manifest $B/base/dex
  (cd $B/base && unzip -q ../proto.apk)
  mv $B/base/AndroidManifest.xml $B/base/manifest/AndroidManifest.xml
  cp $B/dex/classes.dex $B/base/dex/
  (cd $B/base && zip -q -r ../base.zip .)
  rm -f Fokuswald.aab
  java -jar "$BUNDLETOOL" build-bundle --modules=$B/base.zip --output=Fokuswald.aab
  [ -f upload/fokuswald-upload.jks ] || { echo "Upload-Schlüssel fehlt: upload/fokuswald-upload.jks"; exit 1; }
  PW=$(cat upload/passwort.txt)
  jarsigner -sigalg SHA256withRSA -digestalg SHA-256 -keystore upload/fokuswald-upload.jks -storepass "$PW" -keypass "$PW" Fokuswald.aab upload >/dev/null
  jarsigner -verify Fokuswald.aab | tail -1
  java -jar "$BUNDLETOOL" validate --bundle=Fokuswald.aab | head -5
  echo "AAB: $(ls -la Fokuswald.aab)"
fi
