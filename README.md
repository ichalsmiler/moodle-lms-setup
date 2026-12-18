# moodle-lms-setup

Instalasi Moodle LMS lengkap untuk sekolah di **Debian 13**, cukup dengan satu perintah,
termasuk lab virtual yang terhubung ke Moodle: **Lab Arduino** (simulator Arduino Uno) dan **Web KKA** (latihan Python).

Syarat server: Debian 13 kosong, internet, minimal 2 core, RAM 4 GB, disk 20 GB.

## Pemakaian

Di server Debian 13 yang baru, login sebagai root (`sudo -i`), lalu jalankan:

```bash
curl -fsSL https://raw.githubusercontent.com/ichalsmiler/moodle-lms-setup/main/setup-lms.sh | bash -s -- --domain lms.sekolah.sch.id
```

Tanpa domain (hanya diakses lewat IP lokal):

```bash
curl -fsSL https://raw.githubusercontent.com/ichalsmiler/moodle-lms-setup/main/setup-lms.sh | bash
```

Pilihan lain: `--ip 192.168.1.10`, `--site-name "LMS Sekolah"`, `--sekolah "SMA Negeri 1"` (nama di halaman masuk lab),
`--admin-email admin@sekolah.sch.id`, `--branch MOODLE_503_STABLE`, `--lab-domain lab.sekolah.sch.id`,
`--kka-domain kka.sekolah.sch.id`, `--tanpa-lab` (hanya Moodle).

Setelah selesai:
- login sebagai `admin`, password ada di `/root/moodle-admin.txt` (segera ganti),
- Lab Arduino: `http://<IP server>:8080`, Web KKA: `http://<IP server>:8081`. Siswa dan guru masuk dengan akun Moodle,
- admin Lab Arduino: username `admin` di halaman masuk Lab, password di `/root/lab-admin.txt`
  (mengatur contoh proyek yang tampil ke siswa),
- kalau memakai domain, arahkan Cloudflare Tunnel untuk setiap domain (Moodle, lab, kka) ke `http://<IP server>:80`.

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
| Lab Arduino | port 8080 (`/opt/lab-arduino`, layanan `lab-arduino`). Merakit rangkaian dan menjalankan kode Arduino di browser (emulator avr8js); server hanya mengompilasi (arduino-cli, di dalam sandbox `bwrap` kalau tersedia). Tugas "Kerjakan di: Lab Arduino" terkumpul ke Moodle (gambar rangkaian, `.ino`, `.arduino.json`) |
| Web KKA | port 8081 (`/opt/kka`, layanan `kka`). Latihan Python yang dijalankan di browser (Pyodide, di-host sendiri), tes otomatis, halaman Coba Python. Tugas "Kerjakan di: Web KKA" terkumpul ke Moodle (`main.py` + teks) |

## Isi repo

- `setup-lms.sh`: skrip instalasi.
- `block_tugasbelum/`, `local_annotatepdf/`, `local_kka/`: plugin buatan sendiri.
- `files/unoconv`: pengganti `unoconv` (Debian 13 tidak menyediakannya) yang meneruskan konversi ke LibreOffice.
- `lab-arduino/`, `kka/`: kode Lab Arduino dan Web KKA (Flask), dengan skrip pasang `deploy/setup-lab.sh` dan `deploy/setup-kka.sh`.

## Memperbarui plugin di server yang sudah jalan

```bash
cd /opt/moodle-lms-setup && git pull
cp -r block_tugasbelum/. /var/www/moodle/public/blocks/tugasbelum/
cp -r local_annotatepdf/. /var/www/moodle/public/local/annotatepdf/
mkdir -p /var/www/moodle/public/local/kka && cp -r local_kka/. /var/www/moodle/public/local/kka/
install -m 755 files/unoconv /usr/local/bin/unoconv
cd /tmp && runuser -u www-data -- php /var/www/moodle/admin/cli/upgrade.php --non-interactive
```

Lab virtual (aman diulang; pilihan saat instalasi tersimpan di `/etc/lab-virtual.env`):

```bash
cd /opt/moodle-lms-setup && git pull
(set -a; . /etc/lab-virtual.env; set +a
 bash lab-arduino/deploy/setup-lab.sh lab-arduino
 KKA_SRC=kka bash kka/deploy/setup-kka.sh)
```

Jangan jalankan `git clean` di `/var/www/moodle`: plugin di atas bukan bagian dari git Moodle dan akan terhapus.
