# moodle-lms-setup

Instalasi Moodle LMS lengkap untuk sekolah di **Debian 13**, cukup dengan satu perintah.

## Pemakaian

Di server Debian 13 yang baru, login sebagai root (`sudo -i`), lalu jalankan:

```bash
curl -fsSL https://raw.githubusercontent.com/ichalsmiler/moodle-lms-setup/main/setup-lms.sh | bash -s -- --domain lms.sekolah.sch.id
```

Tanpa domain (hanya diakses lewat IP lokal):

```bash
curl -fsSL https://raw.githubusercontent.com/ichalsmiler/moodle-lms-setup/main/setup-lms.sh | bash
```

Pilihan lain: `--ip 192.168.1.10`, `--site-name "LMS Sekolah"`, `--admin-email admin@sekolah.sch.id`,
`--branch MOODLE_503_STABLE`.

Setelah selesai:
- login sebagai `admin`, password ada di `/root/moodle-admin.txt` (segera ganti),
- kalau memakai domain, arahkan Cloudflare Tunnel untuk domain itu ke `http://<IP server>:80`.

## Yang dipasang

| Bagian | Isi |
|---|---|
| Server | Nginx, PHP 8.4-FPM, MariaDB, cron Moodle tiap menit |
| Moodle | dari git (`MOODLE_503_STABLE`), document root `/var/www/moodle/public`, data `/var/moodledata` |
| Alamat | domain HTTPS (lewat Cloudflare Tunnel) **dan** IP lokal sama-sama bisa dipakai |
| Penilaian | Annotate PDF + LibreOffice: guru memeriksa dan mencoret jawaban gambar, PDF, Word, Excel, PowerPoint langsung di Moodle tanpa download |
| `block_tugasbelum` | kotak "Tugas belum dikumpulkan di mapel ini" di atas isi setiap mapel, hanya untuk siswa |
| `local_annotatepdf` | Annotate PDF selalu aktif di semua tugas (juga setelah restore course) |
| `local_kka` | pilihan "Kerjakan di" (Web KKA untuk latihan Python, atau Lab Arduino untuk simulator Arduino) di form Assignment (+ tes otomatis, kode awal) dan web service `kka` yang dipakai kedua web itu untuk mengambil tugas dan mengirim kiriman siswa. Saat dipasang: web service REST dinyalakan dan pengguna login boleh membuat token untuk layanan terbuka |
| Peran siswa | tab Participants disembunyikan dari siswa (`files/sembunyikan-participants.php`) |
| `mod_attendance` | presensi, dari [danmarsden/moodle-mod_attendance](https://github.com/danmarsden/moodle-mod_attendance) |

## Isi repo

- `setup-lms.sh`: skrip instalasi.
- `block_tugasbelum/`, `local_annotatepdf/`, `local_kka/`: plugin buatan sendiri.
- `files/unoconv`: pengganti `unoconv` (Debian 13 tidak menyediakannya) yang meneruskan konversi ke LibreOffice.

## Memperbarui plugin di server yang sudah jalan

```bash
cd /opt/moodle-lms-setup && git pull
cp -r block_tugasbelum/. /var/www/moodle/public/blocks/tugasbelum/
cp -r local_annotatepdf/. /var/www/moodle/public/local/annotatepdf/
mkdir -p /var/www/moodle/public/local/kka && cp -r local_kka/. /var/www/moodle/public/local/kka/
install -m 755 files/unoconv /usr/local/bin/unoconv
cd /tmp && runuser -u www-data -- php /var/www/moodle/admin/cli/upgrade.php --non-interactive
```

Jangan jalankan `git clean` di `/var/www/moodle`: plugin di atas bukan bagian dari git Moodle dan akan terhapus.
