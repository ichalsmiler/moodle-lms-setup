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

$string['pluginname'] = 'Latihan KKA';
$string['formheader'] = 'Latihan KKA';
$string['enabled'] = 'Latihan KKA';
$string['enabled_label'] = 'Tampilkan tugas ini di web KKA (latihan Python)';
$string['enabled_desc'] = 'Siswa mengerjakan Python di web KKA lalu menekan Kumpulkan. Kodenya masuk ke tugas ini sebagai file main.py (juga tampil sebagai teks), dan Anda menilai di sini seperti biasa. Saat dicentang, kiriman teks online dan file otomatis dinyalakan, serta "siswa harus menekan tombol kumpulkan" diaktifkan supaya draf bisa disimpan. Tugas tanpa centang ini tidak muncul di web KKA.';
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
