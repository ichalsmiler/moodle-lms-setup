#!/bin/bash
# Pasang / perbarui Lab Arduino di server Debian/Ubuntu (dijalankan sebagai root).
# Pemakaian: bash setup-lab.sh /tmp/lab-arduino.tar.gz   (atau folder berisi app.py, templates, static)
# Pengaturan lewat variabel lingkungan (hanya dipakai saat /etc/lab-arduino.env belum ada):
#   LAB_MOODLE_URL, LAB_LMS_PUBLIC_URL, LAB_SEKOLAH
# Satu server bersama Moodle: LAB_HTTP_PORT=8080 (Nginx mendengar di port itu, bukan default_server port 80)
#   dan LAB_DOMAIN=lab.sekolah.sch.id (opsional, nama domain di port 80).
# Aman dijalankan ulang. Gunicorn mendengar di 127.0.0.1:8090, Nginx di port 80 meneruskan ke sana
# dan menyajikan file statis. Cloudflare Tunnel (di host Proxmox) diarahkan ke http://<IP kontainer>.
set -euo pipefail

TARBALL="${1:-/tmp/lab-arduino.tar.gz}"
APP=/opt/lab-arduino
DATA=/var/lib/lab-arduino
ARD=/opt/arduino
PORT="${LAB_PORT:-8090}"
CLI_VERSION=1.6.0
USER_APP=lab-arduino

[ "$(id -u)" = 0 ] || { echo "Jalankan sebagai root"; exit 1; }
[ -e "$TARBALL" ] || { echo "Tidak ada $TARBALL"; exit 1; }
HTTP_PORT="${LAB_HTTP_PORT:-}"
DOMAIN="${LAB_DOMAIN:-}"

echo "== Paket sistem"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q python3 python3-venv bubblewrap curl ca-certificates tar nginx >/dev/null

id "$USER_APP" >/dev/null 2>&1 || useradd --system --home "$DATA" --shell /usr/sbin/nologin "$USER_APP"
mkdir -p "$APP" "$DATA" "$ARD"
chown "$USER_APP:$USER_APP" "$DATA"

echo "== arduino-cli $CLI_VERSION + core AVR"
case "$(uname -m)" in
  x86_64) ARCH=Linux_64bit ;;
  aarch64) ARCH=Linux_ARM64 ;;
  armv7l) ARCH=Linux_ARMv7 ;;
  *) echo "Arsitektur $(uname -m) belum didukung"; exit 1 ;;
esac
if ! "$ARD/bin/arduino-cli" version 2>/dev/null | grep -q "$CLI_VERSION"; then
  mkdir -p "$ARD/bin"
  curl -fsSL "https://github.com/arduino/arduino-cli/releases/download/v${CLI_VERSION}/arduino-cli_${CLI_VERSION}_${ARCH}.tar.gz" | tar xz -C "$ARD/bin" arduino-cli
fi
cat > "$ARD/arduino-cli.yaml" <<EOF
directories:
  data: $ARD/data
  downloads: $ARD/data/staging
  user: $ARD/user
updater:
  enable_notification: false
EOF
CLI="$ARD/bin/arduino-cli --config-file $ARD/arduino-cli.yaml"
$CLI core update-index >/dev/null
$CLI core list | grep -q '^arduino:avr' || $CLI core install arduino:avr
$CLI lib update-index >/dev/null
# Servo, LCD I2C (LiquidCrystal_I2C.h), DHT (DHT.h, ikut memasang Adafruit Unified Sensor).
for lib in "Servo" "LiquidCrystal I2C" "DHT sensor library"; do
  $CLI lib install "$lib" >/dev/null
done
$CLI lib list
rm -rf "$ARD/data/staging" && mkdir -p "$ARD/data/staging"
chmod -R a+rX "$ARD"

echo "== Aplikasi"
rm -rf "$APP/new" && mkdir -p "$APP/new"
if [ -d "$TARBALL" ]; then
  (cd "$TARBALL" && tar cf - --exclude=__pycache__ --exclude=deploy .) | tar xf - --no-same-owner -C "$APP/new"
else
  tar xzf "$TARBALL" --no-same-owner -C "$APP/new"
fi
python3 -m venv "$APP/venv"
"$APP/venv/bin/pip" install -q --upgrade flask requests gunicorn
rm -rf "$APP/app.old"
[ -d "$APP/app" ] && mv "$APP/app" "$APP/app.old"
mv "$APP/new" "$APP/app"
chown -R root:root "$APP/app"
chmod -R u=rwX,go=rX "$APP/app"

BWRAP=1
if ! runuser -u "$USER_APP" -- bwrap --unshare-all --ro-bind / / true 2>/dev/null; then
  BWRAP=0
  echo "PERINGATAN: bwrap tidak bisa dipakai di mesin ini (user namespace diblokir?)."
  echo "            Kompilasi tetap jalan dengan pemeriksaan kode, tanpa sandbox."
fi

if [ ! -f /etc/lab-arduino.env ]; then
  cat > /etc/lab-arduino.env <<EOF
LAB_MOODLE_URL=${LAB_MOODLE_URL:-http://172.16.32.156}
LAB_MOODLE_SERVICE=kka
LAB_LMS_PUBLIC_URL=${LAB_LMS_PUBLIC_URL:-https://newlms.sman2makassar.sch.id}
LAB_SEKOLAH="${LAB_SEKOLAH:-SMAN 2 Makassar}"
LAB_DB=$DATA/lab.db
LAB_ARDUINO_CLI=$ARD/bin/arduino-cli
LAB_ARDUINO_CONFIG=$ARD/arduino-cli.yaml
LAB_ARDUINO_DATA=$ARD
LAB_BWRAP=$BWRAP
LAB_COMPILE_PARALLEL=$(( $(nproc) > 1 ? $(nproc) / 2 : 1 ))
EOF
  chmod 640 /etc/lab-arduino.env
  chgrp "$USER_APP" /etc/lab-arduino.env
fi

# Akun admin lokal Lab (username admin, tidak lewat Moodle): dibuat sekali, password acak di /root/lab-admin.txt.
if ! grep -q '^LAB_ADMIN_HASH=' /etc/lab-arduino.env; then
  ADMIN_PW=$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 14)
  ADMIN_HASH=$(ADMIN_PW="$ADMIN_PW" "$APP/venv/bin/python" -c 'import os; from werkzeug.security import generate_password_hash as h; print(h(os.environ["ADMIN_PW"]))')
  printf 'LAB_ADMIN_USER=admin\nLAB_ADMIN_HASH="%s"\n' "$ADMIN_HASH" >> /etc/lab-arduino.env
  (umask 077; echo "$ADMIN_PW" > /root/lab-admin.txt)
  echo "Akun admin Lab dibuat: username admin, password di /root/lab-admin.txt"
fi

cat > /etc/systemd/system/lab-arduino.service <<EOF
[Unit]
Description=Lab Arduino (simulator Arduino, SMAN 2 Makassar)
After=network-online.target

[Service]
User=$USER_APP
Group=$USER_APP
WorkingDirectory=$APP/app
EnvironmentFile=/etc/lab-arduino.env
ExecStart=$APP/venv/bin/gunicorn --workers 1 --threads 16 --bind 127.0.0.1:$PORT --timeout 120 --access-logfile - app:app
Restart=on-failure
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$DATA
ProtectKernelTunables=true
ProtectControlGroups=true
MemoryMax=1500M
TasksMax=512

[Install]
WantedBy=multi-user.target
EOF
if [ -n "$HTTP_PORT" ]; then
  # Satu server bersama Moodle: Moodle tetap default_server port 80.
  LISTEN="listen $HTTP_PORT; listen [::]:$HTTP_PORT;"
  if [ -n "$DOMAIN" ]; then LISTEN="$LISTEN listen 80; listen [::]:80;"; NAME="$DOMAIN"; else NAME="_"; fi
else
  LISTEN="listen 80 default_server; listen [::]:80 default_server;"
  NAME="_"
fi
cat > /etc/nginx/sites-available/lab-arduino <<EOF
server {
    $LISTEN
    server_name $NAME;
    client_max_body_size 6m;  # kiriman tugas memuat gambar rangkaian
    server_tokens off;

    location /static/ {
        alias $APP/app/static/;
        expires 1h;
        add_header X-Content-Type-Options nosniff;
    }
    location / {
        proxy_pass http://127.0.0.1:$PORT;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$http_x_forwarded_proto;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_read_timeout 150s;
    }
}
EOF
ln -sf /etc/nginx/sites-available/lab-arduino /etc/nginx/sites-enabled/lab-arduino
rm -f /etc/nginx/sites-enabled/default
nginx -t -q
systemctl daemon-reload
systemctl enable --now lab-arduino nginx >/dev/null
systemctl restart lab-arduino
systemctl reload nginx
sleep 2

echo "== Uji"
curl -fsS -o /dev/null -w "Halaman masuk (lewat Nginx): HTTP %{http_code}\n" "http://127.0.0.1:${HTTP_PORT:-80}/"
curl -fsS -o /dev/null -w "File statis avr8js: HTTP %{http_code}\n" "http://127.0.0.1:${HTTP_PORT:-80}/static/vendor/avr8js.js"
systemctl is-active lab-arduino
echo "Uji kompilasi Blink (sebagai $USER_APP):"
runuser -u "$USER_APP" -- "$APP/venv/bin/python" -c "
import os, sys; sys.path.insert(0, '$APP/app')
# Baca /etc/lab-arduino.env seperti systemd (nilai boleh bertanda kutip dan berisi spasi).
for baris in open('/etc/lab-arduino.env'):
    baris = baris.strip()
    if baris and not baris.startswith('#') and '=' in baris:
        k, v = baris.split('=', 1)
        os.environ[k] = v.strip().strip('\"')
import compiler
r = compiler.compile_sketch('void setup(){pinMode(13,OUTPUT);}\nvoid loop(){digitalWrite(13,!digitalRead(13));delay(500);}')
print('  berhasil' if r['ok'] else '  GAGAL:\n' + r['output'])
"
echo "Selesai. Lab Arduino: http://$(hostname -I | awk '{print $1}'):${HTTP_PORT:-80}/"
