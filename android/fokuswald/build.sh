#!/usr/bin/env bash
# Baut Fokuswald.apk aus public/fokuswald/index.html – ohne Gradle.
# Braucht (Ubuntu): android-sdk-platform-23 aapt apksigner zipalign dalvik-exchange, JDK.
set -euo pipefail
cd "$(dirname "$0")"
SDK=/usr/lib/android-sdk/platforms/android-23/android.jar
B=build; rm -rf $B; mkdir -p $B/gen $B/classes
# Seite übernehmen, Google-Fonts durch die eingebauten Schriften ersetzen
python3 - <<'PY'
import re
s = open('../../public/fokuswald/index.html', encoding='utf-8').read()
s = re.sub(r'<link rel="preconnect"[^>]*>\n', '', s)
s = re.sub(r'<link href="https://fonts.googleapis.com/[^>]*>', '<link rel="stylesheet" href="fonts.css">', s)
s = re.sub(r'<link rel="manifest"[^>]*>\n', '', s)
assert 'fonts.googleapis' not in s
open('assets/www/index.html', 'w', encoding='utf-8').write(s)
PY
cp ../../public/fokuswald/icon.svg assets/www/icon.svg
aapt package -f -M AndroidManifest.xml -S res -A assets -I $SDK -J $B/gen -F $B/unsigned.apk
javac --release 8 -nowarn -Xlint:-options -classpath $SDK -d $B/classes $(find src $B/gen -name '*.java')
dalvik-exchange --dex --output=$B/classes.dex $B/classes
(cd $B && aapt add unsigned.apk classes.dex >/dev/null)
zipalign -f -p 4 $B/unsigned.apk $B/aligned.apk
# Signatur-Schlüssel: dieselbe Datei für jedes Update, sonst lässt Android das Update nicht über die alte App installieren.
[ -f fokuswald.keystore ] || keytool -genkeypair -keystore fokuswald.keystore -storepass android -keypass android \
  -alias fokuswald -keyalg RSA -keysize 2048 -validity 20000 -dname "CN=Fokuswald" >/dev/null 2>&1
apksigner sign --ks fokuswald.keystore --ks-pass pass:android --key-pass pass:android --out Fokuswald.apk $B/aligned.apk
apksigner verify --print-certs Fokuswald.apk | head -2
ls -la Fokuswald.apk
