<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Web service untuk web KKA dan Lab Arduino.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

$functions = [
    'local_kka_get_tasks' => [
        'classname' => 'local_kka\external\get_tasks',
        'description' => 'Daftar Latihan KKA milik siswa yang login.',
        'type' => 'read',
    ],
    'local_kka_get_task' => [
        'classname' => 'local_kka\external\get_task',
        'description' => 'Detail satu Latihan KKA: soal, tes, kode tersimpan, nilai.',
        'type' => 'read',
    ],
    'local_kka_save_arduino' => [
        'classname' => 'local_kka\external\save_arduino',
        'description' => 'Simpan draf atau kumpulkan proyek Lab Arduino ke tugas Moodle.',
        'type' => 'write',
    ],
    'local_kka_save' => [
        'classname' => 'local_kka\external\save',
        'description' => 'Simpan draf atau kumpulkan kode Latihan KKA ke tugas Moodle.',
        'type' => 'write',
    ],
];

$services = [
    'Web KKA' => [
        'functions' => ['local_kka_get_tasks', 'local_kka_get_task', 'local_kka_save', 'local_kka_save_arduino',
            'core_webservice_get_site_info'],
        'shortname' => 'kka',
        'restrictedusers' => 0,
        'enabled' => 1,
        'downloadfiles' => 0,
        'uploadfiles' => 0,
    ],
];
