#!/usr/bin/env bash
# Bigfoot-Jagd auf einem eigenen Server einrichten oder erneuern. Gedacht für einen frischen VPS mit Ubuntu 24.04.
#
#   sudo bash einrichten.sh bigfoot.deine-domain.ch     mit eigener Adresse und https (so ist es gedacht)
#   sudo bash einrichten.sh ohne-domain                 nur zum Ausprobieren über die IP-Adresse, ohne https
#
# Man darf das Skript jederzeit nochmal starten: Dann holt es die neueste Fassung des Spiels.
set -Eeuo pipefail

QUELLE="${QUELLE:-https://github.com/Resevking/Sevx.git}"
ZWEIG="${ZWEIG:-claude/fervent-davinci-m8kepz}"
NODE_REIHE="v24"
ORT=/opt/bigfoot
DATEN=/etc/bigfoot
PORT=8080

sag()    { printf '\n\033[1;32m▸ %s\033[0m\n' "$*"; }
warnung(){ printf '\033[1;33m! %s\033[0m\n' "$*"; }
schluss(){ printf '\n\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
trap 'schluss "In Zeile $LINENO ist etwas schiefgegangen. Kopier die letzten Zeilen und schick sie mir im Chat."' ERR

[ "$(id -u)" = 0 ] || schluss "Bitte mit sudo starten: sudo bash $0 deine-domain.ch"
. /etc/os-release
[ "${ID:-}" = ubuntu ] || schluss "Das Skript ist für Ubuntu gemacht, hier läuft ${PRETTY_NAME:-etwas anderes}."
dpkg --compare-versions "$VERSION_ID" ge 24.04 || schluss "Bitte Ubuntu 24.04 oder neuer nehmen, hier läuft $VERSION_ID."

# ---------- Adresse ----------
DOMAIN="${1:-}"
[ -n "$DOMAIN" ] || DOMAIN="$(cat "$DATEN/domain" 2>/dev/null || true)"
if [ -z "$DOMAIN" ]; then read -rp "Unter welcher Adresse soll das Spiel laufen (zum Beispiel bigfoot.deine-domain.ch)? " DOMAIN < /dev/tty; fi
DOMAIN="$(printf '%s' "$DOMAIN" | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##; s/[[:space:]]//g')"
if [ "$DOMAIN" != ohne-domain ]; then
  printf '%s' "$DOMAIN" | grep -Eq '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$' || schluss "„$DOMAIN“ ist keine gültige Adresse. Beispiel: bigfoot.deine-domain.ch"
fi

# ---------- Läuft hier schon etwas anderes? ----------
fremd="$(ss -Hltnp '( sport = :80 or sport = :443 )' 2>/dev/null | grep -v '"caddy"' || true)"
[ -z "$fremd" ] || schluss "Auf diesem Server läuft schon ein anderer Webserver (Port 80 oder 443). Ich ändere daran nichts. Schreib mir, was das ist: $fremd"

# ---------- Programme ----------
sag "Programme installieren (dauert ein paar Minuten)"
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
apt-get update -qq
apt-get install -y -qq git curl ca-certificates xz-utils caddy ufw unattended-upgrades > /dev/null
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > /etc/apt/apt.conf.d/20auto-upgrades

# ---------- Node.js, direkt vom Hersteller und mit geprüfter Prüfsumme ----------
case "$(dpkg --print-architecture)" in amd64) ARCH=x64 ;; arm64) ARCH=arm64 ;; *) schluss "Dieser Prozessor wird nicht unterstützt." ;; esac
LISTE="$(curl -fsSL --retry 3 "https://nodejs.org/dist/latest-$NODE_REIHE.x/SHASUMS256.txt")"
ZEILE="$(printf '%s\n' "$LISTE" | grep -E " node-$NODE_REIHE\.[0-9.]+-linux-$ARCH\.tar\.xz$")"
DATEI="${ZEILE##* }"; NODE="$ORT/node/${DATEI%.tar.xz}"
if [ ! -x "$NODE/bin/node" ]; then
  sag "Node.js holen (${DATEI%.tar.xz})"
  TMP="$(mktemp -d)"
  curl -fsSL --retry 3 -o "$TMP/$DATEI" "https://nodejs.org/dist/latest-$NODE_REIHE.x/$DATEI"
  (cd "$TMP" && printf '%s\n' "$ZEILE" | sha256sum -c --quiet -) || schluss "Die Prüfsumme von Node.js stimmt nicht. Versuch es später nochmal."
  mkdir -p "$ORT/node" && tar -xJf "$TMP/$DATEI" -C "$ORT/node" --no-same-owner && rm -rf "$TMP"
fi
ln -sfn "$NODE" "$ORT/node/jetzt"
export PATH="$ORT/node/jetzt/bin:$PATH"

# ---------- Das Spiel ----------
sag "Das Spiel holen"
git ls-remote --exit-code --heads "$QUELLE" "$ZWEIG" > /dev/null 2>&1 || ZWEIG=main
if [ -d "$ORT/spiel/.git" ]; then
  git -C "$ORT/spiel" fetch -q --depth 1 origin "$ZWEIG" && git -C "$ORT/spiel" reset -q --hard FETCH_HEAD
else
  git clone -q --depth 1 --filter=blob:none --sparse -b "$ZWEIG" "$QUELLE" "$ORT/spiel"
  git -C "$ORT/spiel" sparse-checkout set bigfoot-server public/bigfoot-jagd
fi
[ -f "$ORT/spiel/bigfoot-server/server.js" ] || schluss "Im Projekt fehlt der Ordner bigfoot-server."
# Kam gerade eine neuere Fassung dieses Skripts mit, macht die weiter
if [ -z "${ERNEUT:-}" ] && ! cmp -s "$0" "$ORT/spiel/bigfoot-server/einrichten.sh"; then
  T="$(mktemp)"; cp "$ORT/spiel/bigfoot-server/einrichten.sh" "$T"; ERNEUT=1 exec bash "$T" "$DOMAIN"
fi
(cd "$ORT/spiel/bigfoot-server" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --silent)
mkdir -p "$DATEN" && printf '%s\n' "$DOMAIN" > "$DATEN/domain"

# ---------- Dienst: startet von selbst, auch nach einem Neustart des Servers ----------
sag "Den Spielserver starten"
id bigfoot > /dev/null 2>&1 || useradd --system --home-dir "$ORT" --no-create-home --shell /usr/sbin/nologin bigfoot
cat > /etc/systemd/system/bigfoot.service <<DIENST
[Unit]
Description=Bigfoot-Jagd Spielserver
After=network-online.target
Wants=network-online.target

[Service]
User=bigfoot
WorkingDirectory=$ORT/spiel/bigfoot-server
Environment=NODE_ENV=production HOST=127.0.0.1 PORT=$PORT
EnvironmentFile=-$DATEN/einstellungen
ExecStart=$ORT/node/jetzt/bin/node server.js
Restart=always
RestartSec=2
LimitNOFILE=65536
MemoryMax=4G
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictSUIDSGID=yes
CapabilityBoundingSet=

[Install]
WantedBy=multi-user.target
DIENST
systemctl daemon-reload
systemctl enable -q bigfoot
systemctl restart bigfoot
for i in $(seq 1 30); do curl -fs "http://127.0.0.1:$PORT/status" > /dev/null && break; [ "$i" = 30 ] && { journalctl -u bigfoot -n 20 --no-pager || true; schluss "Der Spielserver startet nicht."; }; sleep 0.5; done

# ---------- Webserver: kümmert sich um https und reicht alles ans Spiel weiter ----------
sag "Den Webserver einstellen"
CF=/etc/caddy/Caddyfile
if [ -f "$CF" ] && ! grep -q 'Bigfoot-Jagd' "$CF"; then cp "$CF" "$CF.vorher-$(date +%Y%m%d%H%M%S)"; fi
if [ "$DOMAIN" = ohne-domain ]; then SEITE=":80"; else SEITE="$DOMAIN"; fi
cat > "$CF" <<CADDY
# Bigfoot-Jagd – von einrichten.sh angelegt
$SEITE {
	encode gzip
	reverse_proxy 127.0.0.1:$PORT
}
CADDY
caddy validate --adapter caddyfile --config "$CF" > /dev/null 2>&1 || schluss "Die Einstellung des Webservers stimmt nicht."
systemctl enable -q caddy
systemctl reload-or-restart caddy

# ---------- Firewall: nur Anmeldung und Webseite sind offen ----------
sag "Die Firewall einschalten"
# Auf welchen Ports kann man sich anmelden? Die müssen offen bleiben, sonst sperrt man sich aus.
anmeldeports() {
  { sshd -T 2>/dev/null | awk '$1 == "port" { print $2 }'; } || true
  { systemctl show ssh.socket -p Listen --value 2>/dev/null | grep -oE ':[0-9]+ ' | tr -d ': '; } || true
  { ss -Hltnp 2>/dev/null | grep '"sshd"' | awk '{ n = split($4, a, ":"); print a[n] }'; } || true
  printf '%s\n' "${SSH_CONNECTION:-}" | awk '{ print $4 }'
  echo 22
}
SSHPORTS="$(anmeldeports | grep -E '^[0-9]+$' | sort -un)"
for p in $SSHPORTS 80 443; do ufw allow "$p/tcp" > /dev/null; done
ufw allow 443/udp > /dev/null
ufw --force enable > /dev/null

# ---------- Kurzer Befehl zum Erneuern ----------
cat > /usr/local/bin/bigfoot-update <<UPDATE
#!/usr/bin/env bash
# Holt die neueste Fassung von Bigfoot-Jagd. Laufende Jagden werden dabei beendet.
[ "\$(id -u)" = 0 ] || exec sudo "\$0" "\$@"
T="\$(mktemp)"; cp "$ORT/spiel/bigfoot-server/einrichten.sh" "\$T"; bash "\$T" "\$@"; E=\$?; rm -f "\$T"; exit \$E
UPDATE
chmod 755 /usr/local/bin/bigfoot-update

# ---------- Wer auf der Datenschutzseite als Ansprechperson steht ----------
cat > /usr/local/bin/bigfoot-kontakt <<KONTAKT
#!/usr/bin/env bash
# Trägt ein, wer hinter dem Spiel steht:  sudo bigfoot-kontakt "Vorname Name, mail@beispiel.ch"
[ "\$(id -u)" = 0 ] || exec sudo "\$0" "\$@"
[ -n "\${1:-}" ] || { echo 'So geht es:  sudo bigfoot-kontakt "Vorname Name, mail@beispiel.ch"'; exit 1; }
K="\$(printf '%s' "\$*" | tr -d '"\\\\\n\r')"
mkdir -p "$DATEN"; touch "$DATEN/einstellungen"; sed -i '/^KONTAKT=/d' "$DATEN/einstellungen"
printf 'KONTAKT="%s"\n' "\$K" >> "$DATEN/einstellungen"
systemctl restart bigfoot && echo "Eingetragen. So steht es jetzt auf der Seite /datenschutz.html: \$K"
KONTAKT
chmod 755 /usr/local/bin/bigfoot-kontakt

# ---------- Fertig? ----------
IP="$(ip -4 route get 1.1.1.1 2>/dev/null | sed -nE 's/.* src ([0-9.]+).*/\1/p' | head -1 || true)"
if [ "$DOMAIN" = ohne-domain ]; then
  sag "Fertig! Zum Ausprobieren: http://${IP:-deine-IP-Adresse}"
  warnung "Ohne eigene Adresse gibt es kein https. Für richtige Runden mit Freunden: sudo bigfoot-update bigfoot.deine-domain.ch"
  exit 0
fi
sag "Prüfen, ob https://$DOMAIN erreichbar ist"
for i in $(seq 1 30); do
  if curl -fs --max-time 5 "https://$DOMAIN/status" > /dev/null 2>&1; then sag "Fertig! Das Spiel läuft: https://$DOMAIN"; exit 0; fi; sleep 2
done
ZIEL="$(getent ahostsv4 "$DOMAIN" | awk '{ print $1 }' | sort -u | tr '\n' ' ' || true)"
warnung "Der Spielserver läuft, aber https://$DOMAIN antwortet noch nicht."
if [ -z "$ZIEL" ]; then warnung "Die Adresse $DOMAIN gibt es noch nicht. Trag beim Anbieter der Domain einen A-Eintrag auf ${IP:-die IP-Adresse des Servers} ein."
elif [ -n "$IP" ] && ! printf '%s' "$ZIEL" | grep -qF "$IP"; then warnung "$DOMAIN zeigt auf $ZIEL statt auf diesen Server ($IP). Ändere den A-Eintrag beim Anbieter der Domain."
else warnung "Die Adresse stimmt. Oft dauert das Zertifikat ein paar Minuten."; fi
warnung "Danach einfach nochmal: sudo bigfoot-update"
