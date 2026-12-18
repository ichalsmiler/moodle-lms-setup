#!/bin/bash
# =============================================================================
# Instalasi Moodle LMS + lab virtual (Lab Arduino, web KKA Python) di Debian 13 (server baru, jalankan sebagai root).
#
#   curl -fsSL https://raw.githubusercontent.com/ichalsmiler/moodle-lms-setup/main/setup-lms.sh | bash -s -- --domain lms.sekolah.sch.id
#
# Yang dipasang:
#   - Nginx + PHP 8.4-FPM + MariaDB, Moodle (git, default MOODLE_503_STABLE)
#   - Akses lewat IP lokal DAN domain (Cloudflare Tunnel / HTTPS proxy) sekaligus
#   - Cron Moodle tiap menit
#   - Annotate PDF + LibreOffice: guru memeriksa gambar/PDF/Word/Excel/PowerPoint tanpa download
#   - Plugin: block_tugasbelum (daftar tugas belum dikumpulkan di atas isi mapel),
#             local_annotatepdf (Annotate PDF selalu aktif), local_kka (penanda Latihan KKA + web service
#             untuk web KKA), mod_attendance (presensi)
#   - Siswa tidak melihat tab Participants
#   - Lab virtual di server yang sama, login dengan akun Moodle, tugas terkumpul ke Assignment Moodle:
#       Lab Arduino (simulator Arduino Uno)  http://IP:8080
#       Web KKA (latihan Python di browser)   http://IP:8081
#
# Pilihan:
#   --domain NAMA      domain publik (HTTPS lewat Cloudflare Tunnel). Tanpa ini: hanya http://IP
#   --ip ALAMAT        IP lokal server (default: IP pertama dari `hostname -I`)
#   --site-name TEKS   nama situs (default: LMS)
#   --admin-email X    email admin (default: admin@<hostname>.local)
#   --branch B         branch Moodle (default: MOODLE_503_STABLE)
#   --sekolah TEKS     nama sekolah di halaman masuk lab virtual (default: sama dengan --site-name)
#   --lab-domain NAMA  domain Lab Arduino (opsional; tetap bisa lewat http://IP:8080)
#   --kka-domain NAMA  domain web KKA (opsional; tetap bisa lewat http://IP:8081)
#   --tanpa-lab        hanya Moodle, tanpa Lab Arduino dan web KKA
#
# Password database dan admin dibuat acak dan disimpan di /root/moodle-db.txt dan /root/moodle-admin.txt
# (admin Lab Arduino: /root/lab-admin.txt).
# =============================================================================
set -euo pipefail

REPO_URL="https://github.com/ichalsmiler/moodle-lms-setup.git"
MOODLE_BRANCH="MOODLE_503_STABLE"
DOMAIN=""
IP=""
SITE_NAME="LMS"
ADMIN_EMAIL=""
SEKOLAH=""
LAB=1
LAB_DOMAIN=""
KKA_DOMAIN=""

while [ $# -gt 0 ]; do
    case "$1" in
        --domain) DOMAIN="$2"; shift 2 ;;
        --ip) IP="$2"; shift 2 ;;
        --site-name) SITE_NAME="$2"; shift 2 ;;
        --admin-email) ADMIN_EMAIL="$2"; shift 2 ;;
        --branch) MOODLE_BRANCH="$2"; shift 2 ;;
        --sekolah) SEKOLAH="$2"; shift 2 ;;
        --lab-domain) LAB_DOMAIN="$2"; shift 2 ;;
        --kka-domain) KKA_DOMAIN="$2"; shift 2 ;;
        --tanpa-lab) LAB=0; shift ;;
        -h|--help) sed -n '2,34p' "$0" 2>/dev/null || true; exit 0 ;;
        *) echo "Pilihan tidak dikenal: $1" >&2; exit 1 ;;
    esac
done

langkah() { echo; echo "==> $*"; }
gagal() { echo "GAGAL: $*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || gagal "jalankan sebagai root (sudo -i dulu)"
. /etc/os-release
[ "${VERSION_ID:-}" = "13" ] || echo "PERINGATAN: skrip ini diuji di Debian 13, sistem ini $PRETTY_NAME"
[ -n "$IP" ] || IP=$(hostname -I | awk '{print $1}')
[ -n "$IP" ] || gagal "IP server tidak terdeteksi, isi dengan --ip"
[ -n "$ADMIN_EMAIL" ] || ADMIN_EMAIL="admin@$(hostname -s).local"
[ -n "$SEKOLAH" ] || SEKOLAH="$SITE_NAME"
if [ -d /var/www/moodle ]; then
    gagal "/var/www/moodle sudah ada. Skrip ini hanya untuk server baru."
fi

if [ -n "$DOMAIN" ]; then WWWROOT="https://$DOMAIN"; else WWWROOT="http://$IP"; fi
echo "Moodle akan dipasang di: $WWWROOT  (IP lokal: http://$IP)"

export DEBIAN_FRONTEND=noninteractive
# Template kontainer sering belum punya locale: cegah banjir peringatan perl/apt.
export LC_ALL=C.UTF-8 LANG=C.UTF-8 LANGUAGE=

# -----------------------------------------------------------------------------
langkah "1/10 Paket sistem (Nginx, PHP 8.4, MariaDB, LibreOffice)"
apt-get update -qq
apt-get install -y -qq git curl unzip cron python3 ghostscript nginx mariadb-server \
    php8.4-fpm php8.4-cli php8.4-mysql php8.4-xml php8.4-mbstring php8.4-curl \
    php8.4-zip php8.4-gd php8.4-intl php8.4-soap php8.4-opcache php8.4-readline \
    php8.4-bcmath php8.4-redis >/dev/null
apt-get install -y -qq --no-install-recommends \
    libreoffice-writer-nogui libreoffice-calc-nogui libreoffice-impress-nogui \
    fonts-dejavu fonts-liberation2 fonts-crosextra-carlito fonts-crosextra-caladea >/dev/null

for f in /etc/php/8.4/fpm/conf.d/99-moodle.ini /etc/php/8.4/cli/conf.d/99-moodle.ini; do
cat > "$f" <<'EOF'
max_input_vars = 5000
memory_limit = 256M
upload_max_filesize = 100M
post_max_size = 100M
max_execution_time = 300
opcache.enable = 1
opcache.memory_consumption = 128
opcache.max_accelerated_files = 10000
opcache.revalidate_freq = 60
EOF
done
systemctl enable --now php8.4-fpm nginx mariadb cron >/dev/null 2>&1
systemctl restart php8.4-fpm

# -----------------------------------------------------------------------------
langkah "2/10 Mengambil file setup dari GitHub"
if [ -n "${SETUP_DIR:-}" ] && [ -d "$SETUP_DIR" ]; then
    # Untuk uji: pakai salinan repo yang sudah ada di server, bukan dari GitHub.
    rm -rf /opt/moodle-lms-setup
    cp -r "$SETUP_DIR" /opt/moodle-lms-setup
else
    rm -rf /opt/moodle-lms-setup
    git clone -q --depth 1 "$REPO_URL" /opt/moodle-lms-setup
fi
SETUP=/opt/moodle-lms-setup

# -----------------------------------------------------------------------------
langkah "3/10 Database dan folder data"
umask 077
DBPW=$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)
ADMINPW="$(head -c 32 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)#Aa1"
mariadb -e "CREATE DATABASE moodle DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'moodle'@'localhost' IDENTIFIED BY '$DBPW';
GRANT ALL PRIVILEGES ON moodle.* TO 'moodle'@'localhost'; FLUSH PRIVILEGES;"
echo "$DBPW" > /root/moodle-db.txt
echo "$ADMINPW" > /root/moodle-admin.txt
umask 022
mkdir -p /var/moodledata/libreoffice
chown -R www-data:www-data /var/moodledata
chmod 770 /var/moodledata /var/moodledata/libreoffice

# -----------------------------------------------------------------------------
langkah "4/10 Nginx"
cat > /etc/nginx/sites-available/moodle <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    root /var/www/moodle/public;
    index index.php;
    client_max_body_size 100M;

    location / {
        try_files $uri $uri/ /r.php;
    }

    location ~ [^/]\.php(/|$) {
        fastcgi_split_path_info ^(.+\.php)(/.*)$;
        if (!-f $document_root$fastcgi_script_name) { return 404; }
        include fastcgi_params;
        fastcgi_param PATH_INFO $fastcgi_path_info;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_pass unix:/run/php/php8.4-fpm.sock;
        fastcgi_read_timeout 300;
    }

    location ~ /\.(?!well-known) { deny all; }

    location /dataroot/ {
        internal;
        alias /var/moodledata/;
    }
}
EOF
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/moodle /etc/nginx/sites-enabled/moodle
nginx -t 2>&1 | tail -1
systemctl reload nginx

# -----------------------------------------------------------------------------
langkah "5/10 Kode Moodle ($MOODLE_BRANCH) - bisa makan waktu beberapa menit"
git clone -q --depth 1 -b "$MOODLE_BRANCH" https://github.com/moodle/moodle.git /var/www/moodle
git config --global --add safe.directory /var/www/moodle

# -----------------------------------------------------------------------------
langkah "6/10 Plugin (tugasbelum, annotatepdf, kka, attendance)"
cp -r "$SETUP/block_tugasbelum" /var/www/moodle/public/blocks/tugasbelum
cp -r "$SETUP/local_annotatepdf" /var/www/moodle/public/local/annotatepdf
cp -r "$SETUP/local_kka" /var/www/moodle/public/local/kka
git clone -q --depth 1 -b "$MOODLE_BRANCH" https://github.com/danmarsden/moodle-mod_attendance.git \
    /var/www/moodle/public/mod/attendance \
    || git clone -q --depth 1 https://github.com/danmarsden/moodle-mod_attendance.git /var/www/moodle/public/mod/attendance
git config --global --add safe.directory /var/www/moodle/public/mod/attendance
cat >> /var/www/moodle/.git/info/exclude <<'EOF'
/public/blocks/tugasbelum/
/public/local/annotatepdf/
/public/local/kka/
/public/mod/attendance/
EOF
chown -R root:root /var/www/moodle
chmod -R u=rwX,go=rX /var/www/moodle

# -----------------------------------------------------------------------------
langkah "7/10 Instalasi Moodle"
chown www-data /var/www/moodle
cd /tmp
sudo_www() { runuser -u www-data -- "$@"; }
sudo_www php /var/www/moodle/admin/cli/install.php --non-interactive --agree-license \
    --lang=en --wwwroot="$WWWROOT" --dataroot=/var/moodledata \
    --dbtype=mariadb --dbhost=localhost --dbname=moodle --dbuser=moodle --dbpass="$DBPW" \
    --prefix=mdl_ --fullname="$SITE_NAME" --shortname="$SITE_NAME" \
    --adminuser=admin --adminpass="$ADMINPW" --adminemail="$ADMIN_EMAIL" \
    --supportemail="$ADMIN_EMAIL" 2>&1 | tail -3
chown root:root /var/www/moodle
chown root:www-data /var/www/moodle/config.php
chmod 640 /var/www/moodle/config.php

if [ -n "$DOMAIN" ]; then
    # Domain lewat proxy HTTPS (Cloudflare), dan IP lokal tetap bisa dipakai.
    python3 - "/var/www/moodle/config.php" "$DOMAIN" "$IP" <<'PY'
import re, sys
path, domain, ip = sys.argv[1:4]
s = open(path).read()
block = f"""$CFG->wwwroot   = 'https://{domain}';
$CFG->sslproxy  = true;
// Akses lokal lewat IP tetap bisa: kalau dibuka lewat {ip}, pakai alamat IP (HTTP biasa).
// Hanya IP ini yang diterima, supaya header Host palsu tidak bisa mengubah alamat situs.
if (isset($_SERVER['HTTP_HOST']) && $_SERVER['HTTP_HOST'] === '{ip}') {{
    $CFG->wwwroot  = 'http://{ip}';
    $CFG->sslproxy = false;
}}
"""
s = re.sub(r"\$CFG->wwwroot\s*=.*\n", lambda m: block, s, count=1)
open(path, "w").write(s)
PY
    php -l /var/www/moodle/config.php >/dev/null
fi

# -----------------------------------------------------------------------------
langkah "8/10 Konversi dokumen (LibreOffice) untuk Annotate PDF"
install -m 755 -o root -g root "$SETUP/files/unoconv" /usr/local/bin/unoconv
sudo_www php /var/www/moodle/admin/cli/cfg.php --name=pathtounoconv --set=/usr/local/bin/unoconv
sudo_www php /var/www/moodle/admin/cli/cfg.php --name=converter_plugins_sortorder --set=unoconv
sudo_www php /var/www/moodle/admin/cli/cfg.php --name=pathtogs --set=/usr/bin/gs

# -----------------------------------------------------------------------------
langkah "9/10 Pengaturan sekolah, cron dan pembersihan"
# Siswa tidak melihat tab Participants di course.
sudo_www php "$SETUP/files/sembunyikan-participants.php"
# Web service untuk lab virtual (Lab Arduino, Web KKA): siswa harus bisa membuat token layanan kka.
sudo_www php "$SETUP/files/aktifkan-webservice.php"
# Halaman login: sembunyikan teks "Welcome back" dan "Log in to <nama situs>" (SCSS tema Boost).
sudo_www php /var/www/moodle/admin/cli/cfg.php --component=theme_boost --name=scss \
    --set='.loginform > h1.h2, .loginform > h1.h2 + p.text-muted { display: none; }'
echo '* * * * * www-data /usr/bin/php /var/www/moodle/admin/cli/cron.php >/dev/null 2>&1' > /etc/cron.d/moodle
chmod 644 /etc/cron.d/moodle
sudo_www php /var/www/moodle/admin/cli/purge_caches.php
sudo_www php /var/www/moodle/admin/cli/cron.php >/dev/null 2>&1 || true

# -----------------------------------------------------------------------------
if [ "$LAB" = 1 ]; then
    langkah "10/10 Lab virtual: Lab Arduino (port 8080) dan web KKA Python (port 8081)"
    # Kedua web memanggil Moodle lewat alamat IP lokal (config.php menerima Host = IP).
    # Pilihan disimpan di /etc/lab-virtual.env, dipakai lagi saat memperbarui lab (lihat README).
    {
        printf 'LAB_MOODLE_URL=%q\nLAB_LMS_PUBLIC_URL=%q\nLAB_SEKOLAH=%q\nLAB_HTTP_PORT=8080\nLAB_DOMAIN=%q\n' \
            "http://$IP" "$WWWROOT" "$SEKOLAH" "$LAB_DOMAIN"
        printf 'MOODLE_URL=%q\nLMS_PUBLIC_URL=%q\nKKA_SEKOLAH=%q\nKKA_PORT=8081\nKKA_DOMAIN=%q\n' \
            "http://$IP" "$WWWROOT" "$SEKOLAH" "$KKA_DOMAIN"
    } > /etc/lab-virtual.env
    (set -a; . /etc/lab-virtual.env; set +a
     bash "$SETUP/lab-arduino/deploy/setup-lab.sh" "$SETUP/lab-arduino"
     KKA_SRC="$SETUP/kka" bash "$SETUP/kka/deploy/setup-kka.sh")
else
    langkah "10/10 Lab virtual dilewati (--tanpa-lab)"
fi

CODE=$(curl -s -o /dev/null -w '%{http_code}' -H "Host: $IP" "http://127.0.0.1/login/index.php" || true)
RELEASE=$(grep -E "^\\\$release" /var/www/moodle/public/version.php | cut -d"'" -f2)

cat <<EOF

=============================================================
 Selesai. Moodle $RELEASE
 Alamat        : $WWWROOT
 Alamat lokal  : http://$IP   (cek halaman login: HTTP $CODE)
 Login admin   : admin
 Password admin: lihat dengan  cat /root/moodle-admin.txt  (ganti setelah login)
 Password DB   : /root/moodle-db.txt
EOF
if [ "$LAB" = 1 ]; then
    LABCODE=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:8080/" || true)
    KKACODE=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:8081/" || true)
    cat <<EOF
 Lab Arduino   : http://$IP:8080${LAB_DOMAIN:+  dan http://$LAB_DOMAIN}   (HTTP $LABCODE)
 Web KKA Python: http://$IP:8081${KKA_DOMAIN:+  dan http://$KKA_DOMAIN}   (HTTP $KKACODE)
 Siswa dan guru masuk ke lab dengan akun Moodle masing-masing.
 Admin Lab Arduino: username admin, password  cat /root/lab-admin.txt
 Guru membuat Assignment di Moodle lalu memilih "Kerjakan di: Web KKA / Lab Arduino".
EOF
fi
echo "============================================================="
if [ -n "$DOMAIN" ]; then
    echo " Arahkan Cloudflare Tunnel untuk $DOMAIN ke http://$IP:80"
fi
[ -z "$LAB_DOMAIN" ] || echo " Arahkan Cloudflare Tunnel untuk $LAB_DOMAIN ke http://$IP:80"
[ -z "$KKA_DOMAIN" ] || echo " Arahkan Cloudflare Tunnel untuk $KKA_DOMAIN ke http://$IP:80"
