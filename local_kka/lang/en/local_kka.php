<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Teks local_kka (bahasa Indonesia, disimpan di lang/en karena situs memakai English).
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

$string['pluginname'] = 'Latihan KKA dan Arduino';
$string['formheader'] = 'Latihan KKA / Arduino';
$string['kind'] = 'Kerjakan di';
$string['kind_none'] = 'Tidak (tugas biasa)';
$string['kind_python'] = 'Web KKA (latihan Python)';
$string['kind_arduino'] = 'Lab Arduino (rangkaian + kode Arduino)';
$string['kind_desc_arduino'] = 'Siswa merakit rangkaian dan menulis kode di Lab Arduino lalu menekan Kumpulkan. Yang masuk ke tugas ini: gambar rangkaian dan kode (di teks online), file "Nama Siswa - Nama Tugas.ino", dan file "Nama Siswa - Nama Tugas.arduino.json". Untuk menjalankan simulasi kiriman siswa, unduh berkas .arduino.json lalu buka di Lab Arduino (tombol Buka berkas). Nilai tetap Anda berikan di sini seperti biasa.';
$string['starter_desc'] = 'Python: kode awal. Arduino: kode awal C++, atau tempel isi berkas .arduino.json (tombol Unduh di Lab Arduino) supaya siswa mulai dari rangkaian yang Anda siapkan.';
$string['arduino_open'] = 'Simulasi: unduh berkas .arduino.json lalu buka di Lab Arduino (tombol Buka berkas).';
$string['err_notarduino'] = 'Tugas ini bukan Latihan Arduino.';
$string['err_project'] = 'Data rangkaian tidak valid atau terlalu besar.';
$string['err_image'] = 'Gambar rangkaian tidak valid atau terlalu besar.';
$string['enabled_desc'] = 'Web KKA: siswa mengerjakan Python di web KKA lalu menekan Kumpulkan. Kodenya masuk ke tugas ini sebagai file main.py (juga tampil sebagai teks). Untuk Web KKA dan Lab Arduino, kiriman teks online dan file otomatis dinyalakan, serta "siswa harus menekan tombol kumpulkan" diaktifkan supaya draf bisa disimpan. Tugas dengan pilihan "Tidak" tidak muncul di web KKA maupun Lab Arduino.';
$string['tests'] = 'Tes otomatis (opsional)';
$string['tests_desc'] = 'Satu tes per baris, format: masukan => keluaran. Tulis \n untuk baris baru, misalnya: Budi\n17 => Halo Budi, umur 17. Tanpa masukan: => Halo. Tes hanya membantu siswa mengecek; nilai tetap Anda berikan manual.';
$string['starter'] = 'Kode awal (opsional)';
$string['privacy:metadata'] = 'Plugin ini hanya menyimpan pengaturan tugas, bukan data pribadi. Kiriman siswa disimpan oleh Assignment.';
$string['err_closed'] = 'Pengumpulan untuk tugas ini sudah ditutup.';
$string['err_submitted'] = 'Tugas ini sudah dikumpulkan. Minta guru membukanya lagi kalau ingin mengubah.';
$string['err_empty'] = 'Kode masih kosong.';
$string['err_toolarge'] = 'Kode terlalu panjang (maksimal 100 KB).';
$string['err_notkka'] = 'Tugas ini bukan Latihan KKA.';
$string['err_statement'] = 'Tugas ini meminta pernyataan pengumpulan. Kumpulkan lewat LMS.';
