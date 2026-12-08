<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace local_kka\external;

use core_external\external_single_structure;
use core_external\external_value;

/**
 * Struktur ringkasan tugas yang dipakai bersama.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class structures {
    /**
     * Struktur ringkasan satu tugas.
     *
     * @return external_single_structure
     */
    public static function summary(): external_single_structure {
        return new external_single_structure([
            'cmid' => new external_value(PARAM_INT, 'Course module id'),
            'courseid' => new external_value(PARAM_INT, 'Course id'),
            'coursename' => new external_value(PARAM_TEXT, 'Nama mapel'),
            'name' => new external_value(PARAM_TEXT, 'Nama tugas'),
            'duedate' => new external_value(PARAM_INT, 'Deadline (termasuk perpanjangan), 0 = tidak ada'),
            'cutoffdate' => new external_value(PARAM_INT, 'Batas akhir'),
            'allowsubmissionsfromdate' => new external_value(PARAM_INT, 'Dibuka mulai'),
            'status' => new external_value(PARAM_ALPHA, 'new, draft, submitted, reopened'),
            'timemodified' => new external_value(PARAM_INT, 'Terakhir disimpan'),
            'canedit' => new external_value(PARAM_BOOL, 'Masih bisa disimpan/dikumpulkan'),
            'locked' => new external_value(PARAM_BOOL, 'Dikunci guru'),
            'graded' => new external_value(PARAM_BOOL, 'Sudah ada nilai yang terlihat'),
            'grade' => new external_value(PARAM_TEXT, 'Nilai'),
            'gradedate' => new external_value(PARAM_INT, 'Tanggal dinilai'),
            'feedback' => new external_value(PARAM_RAW, 'Komentar guru (HTML)'),
            'testcount' => new external_value(PARAM_INT, 'Jumlah tes otomatis'),
        ]);
    }
}
