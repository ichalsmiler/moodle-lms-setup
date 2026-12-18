#!/bin/bash
# Pasang / perbarui web KKA di kontainer Debian 13 (jalankan sebagai root).
# Kode aplikasi diambil dari /tmp/kka-app (dikirim oleh buat-ct-kka.sh atau scp), atau dari KKA_SRC.
# Pengaturan: MOODLE_URL, LMS_PUBLIC_URL, KKA_SEKOLAH, KKA_PORT (default 8081),
#   KKA_DOMAIN (nama domain di port 80; kosongkan untuk hanya port KKA_PORT).
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive LC_ALL=C.UTF-8
SRC=${KKA_SRC:-/tmp/kka-app}
KKA_PORT=${KKA_PORT:-8081}
KKA_DOMAIN=${KKA_DOMAIN-kka.sman2makassar.sch.id}
APP=/opt/kka
MOODLE_URL=${MOODLE_URL:-http://172.16.32.156}
LMS_PUBLIC_URL=${LMS_PUBLIC_URL:-https://newlms.sman2makassar.sch.id}
CM_VER=${CM_VER:-5.65.21}

echo "== 1/5 Paket"
apt-get update -q
apt-get install -y -q python3-flask python3-requests gunicorn nginx curl ca-certificates tzdata >/dev/null
ln -sf /usr/share/zoneinfo/Asia/Makassar /etc/localtime

echo "== 2/5 Aplikasi"
id kka >/dev/null 2>&1 || useradd --system --home-dir $APP --shell /usr/sbin/nologin kka
mkdir -p $APP/static/vendor /var/lib/kka
cp $SRC/*.py $APP/
rm -rf $APP/templates && cp -r $SRC/templates $APP/templates
for f in $(cd $SRC/static && find . -type f); do install -D -m 644 "$SRC/static/$f" "$APP/static/$f"; done
chown -R kka:kka /var/lib/kka
cat > /etc/kka.env <<ENV
KKA_MOODLE_URL=$MOODLE_URL
KKA_LMS_PUBLIC_URL=$LMS_PUBLIC_URL
KKA_DB=/var/lib/kka/kka.db
KKA_SEKOLAH="${KKA_SEKOLAH:-SMAN 2 Makassar}"
ENV

echo "== 3/5 Pyodide dan CodeMirror (disimpan di server sendiri)"
PYO_VER=${PYO_VER:-$(curl -fsSL https://registry.npmjs.org/pyodide/latest | python3 -c 'import sys,json;print(json.load(sys.stdin)["version"])')}
PYO=$APP/static/vendor/pyodide
if [ ! -f "$PYO/.versi-$PYO_VER" ]; then
  T=$(mktemp -d)
  curl -fsSL "https://registry.npmjs.org/pyodide/-/pyodide-$PYO_VER.tgz" | tar xz -C "$T"
  rm -rf "$PYO" && mkdir -p "$PYO"
  for f in "$T"/package/*; do
    case "$f" in *.map|*.html|*.d.ts|*/README.md|*/package.json) ;; *) cp "$f" "$PYO/" ;; esac
  done
  [ -f "$PYO/pyodide.mjs" ] && [ -f "$PYO/pyodide.asm.wasm" ] || { echo "Pyodide tidak lengkap"; exit 1; }
  touch "$PYO/.versi-$PYO_VER"
  rm -rf "$T"
fi
CM=$APP/static/vendor/codemirror
if [ ! -f "$CM/.versi-$CM_VER" ]; then
  T=$(mktemp -d)
  curl -fsSL "https://registry.npmjs.org/codemirror/-/codemirror-$CM_VER.tgz" | tar xz -C "$T"
  rm -rf "$CM" && mkdir -p "$CM"
  cp "$T/package/lib/codemirror.js" "$T/package/lib/codemirror.css" "$T/package/mode/python/python.js" \
     "$T/package/addon/edit/matchbrackets.js" "$CM/"
  touch "$CM/.versi-$CM_VER"
  rm -rf "$T"
fi
echo "Pyodide $PYO_VER, CodeMirror $CM_VER"

echo "== 4/5 Layanan"
cat > /etc/systemd/system/kka.service <<'UNIT'
[Unit]
Description=Web KKA (Flask + Gunicorn)
After=network-online.target
Wants=network-online.target

[Service]
User=kka
Group=kka
WorkingDirectory=/opt/kka
EnvironmentFile=/etc/kka.env
ExecStart=/usr/bin/gunicorn --workers 3 --bind 127.0.0.1:8000 --timeout 60 --access-logfile - app:app
Restart=always
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
ReadWritePaths=/var/lib/kka

[Install]
WantedBy=multi-user.target
UNIT
if [ -n "$KKA_DOMAIN" ]; then
  LISTEN80="listen 80; listen [::]:80;"; NAME="$KKA_DOMAIN"
else
  LISTEN80=""; NAME="_"
fi
cat > /etc/nginx/sites-available/kka <<NGX
map \$http_x_forwarded_proto \$kka_proto { default \$http_x_forwarded_proto; '' \$scheme; }
# Port 80 hanya untuk nama domain KKA (port 80 bisa dipakai bersama web lain di server ini, mis. Lab Arduino);
# port KKA_PORT (8081) selalu KKA, untuk akses lewat IP selama domain belum ada.
server {
    $LISTEN80
    listen $KKA_PORT;
    listen [::]:$KKA_PORT;
    server_name $NAME;
    client_max_body_size 1m;
    location /static/ {
        alias /opt/kka/static/;
        expires 7d;
        add_header Cache-Control "public";
        types { text/html html; application/wasm wasm; application/javascript js mjs; text/css css; application/zip zip; application/json json; }
    }
    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$kka_proto;
        proxy_read_timeout 60s;
    }
}
NGX
ln -sf /etc/nginx/sites-available/kka /etc/nginx/sites-enabled/kka
# Situs bawaan Nginx hanya dibuang kalau tidak ada web lain (Lab Arduino) di server ini.
[ -e /etc/nginx/sites-enabled/lab-arduino ] || [ -e /etc/nginx/sites-enabled/moodle ] || rm -f /etc/nginx/sites-enabled/default
nginx -t -q
systemctl daemon-reload
systemctl enable -q kka nginx
systemctl restart kka nginx

echo "== 5/5 Cek"
sleep 2
curl -s -o /dev/null -w "Halaman masuk (port $KKA_PORT): %{http_code}\n" http://127.0.0.1:$KKA_PORT/
[ -z "$KKA_DOMAIN" ] || curl -s -o /dev/null -w "Halaman masuk (domain $KKA_DOMAIN): %{http_code}\n" -H "Host: $KKA_DOMAIN" http://127.0.0.1/
curl -s -o /dev/null -w "Pyodide wasm: %{http_code} %{content_type}\n" http://127.0.0.1:$KKA_PORT/static/vendor/pyodide/pyodide.asm.wasm
curl -s -o /dev/null -w "LMS dari kontainer: %{http_code}\n" "$MOODLE_URL/login/index.php"
echo "Selesai. Alamat: http://$(hostname -I | awk '{print $1}'):$KKA_PORT/${KKA_DOMAIN:+ (atau domain $KKA_DOMAIN lewat port 80)}"
