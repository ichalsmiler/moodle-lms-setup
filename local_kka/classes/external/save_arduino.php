<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace local_kka\external;

use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_single_structure;
use core_external\external_value;
use local_kka\helper;

/**
 * Simpan draf atau kumpulkan proyek Lab Arduino (kode + rangkaian + gambar) ke tugas Moodle.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class save_arduino extends external_api {
    /**
     * Parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'cmid' => new external_value(PARAM_INT, 'Course module id'),
            'code' => new external_value(PARAM_RAW, 'Kode Arduino (C++)'),
            'project' => new external_value(PARAM_RAW, 'Proyek Lab Arduino (JSON: rangkaian + kode)'),
            'image' => new external_value(PARAM_RAW, 'Gambar rangkaian PNG (base64), boleh kosong', VALUE_DEFAULT, ''),
            'submit' => new external_value(PARAM_BOOL, 'Kumpulkan (bukan hanya draf)', VALUE_DEFAULT, false),
            'acceptstatement' => new external_value(PARAM_BOOL, 'Siswa menyetujui pernyataan', VALUE_DEFAULT, false),
        ]);
    }

    /**
     * Execute.
     *
     * @param int $cmid
     * @param string $code
     * @param string $project
     * @param string $image
     * @param bool $submit
     * @param bool $acceptstatement
     * @return array
     */
    public static function execute(int $cmid, string $code, string $project, string $image = '', bool $submit = false,
            bool $acceptstatement = false): array {
        global $CFG, $USER;
        require_once($CFG->dirroot . '/mod/assign/locallib.php');
        $params = self::validate_parameters(self::execute_parameters(), compact('cmid', 'code', 'project', 'image',
            'submit', 'acceptstatement'));
        [$course, $cm] = get_course_and_cm_from_cmid($params['cmid'], 'assign');
        $context = \context_module::instance($cm->id);
        self::validate_context($context);
        require_capability('mod/assign:submit', $context);

        if (!helper::get_active((int)$cm->id, 'arduino')) {
            return helper::fail('err_notarduino');
        }
        $code = str_replace("\r\n", "\n", $params['code']);
        if (trim($code) === '') {
            return helper::fail('err_empty');
        }
        if (strlen($code) > helper::MAXCODE) {
            return helper::fail('err_toolarge');
        }
        $project = $params['project'];
        $decoded = json_decode($project, true);
        if (strlen($project) > helper::MAXPROJECT || !is_array($decoded) || !isset($decoded['circuit']['parts'])
                || !is_array($decoded['circuit']['parts'])) {
            return helper::fail('err_project');
        }

        $editorfiles = [];
        $html = '';
        if ($params['image'] !== '') {
            $png = base64_decode($params['image'], true);
            if ($png === false || strlen($png) > helper::MAXIMAGE || strncmp($png, "\x89PNG\r\n\x1a\n", 8) !== 0) {
                return helper::fail('err_image');
            }
            $editorfiles[helper::FILENAME_IMAGE] = $png;
            $html .= '<p><img src="@@DRAFTFILE@@/' . helper::FILENAME_IMAGE . '" alt="Gambar rangkaian" '
                . 'style="max-width:100%;height:auto;border:1px solid #ddd"></p>';
        }
        $html .= '<p>' . get_string('arduino_open', 'local_kka') . '</p>';
        $html .= '<pre>' . s($code) . '</pre>';

        $assign = new \assign($context, $cm, $course);
        // Nama file: "Nama Siswa - Nama Tugas.ino" dan ".arduino.json" (permintaan guru 2026-12-13).
        $base = helper::submission_basename($assign, (int)$USER->id);
        $files = [$base . '.ino' => $code, $base . '.arduino.json' => $project];
        return helper::store_submission($assign, (int)$USER->id, $files, $html, $editorfiles,
            $params['submit'], $params['acceptstatement']);
    }

    /**
     * Returns.
     *
     * @return external_single_structure
     */
    public static function execute_returns(): external_single_structure {
        return new external_single_structure([
            'ok' => new external_value(PARAM_BOOL, 'Berhasil'),
            'message' => new external_value(PARAM_TEXT, 'Pesan kalau gagal'),
            'status' => new external_value(PARAM_ALPHA, 'Status kiriman sekarang'),
            'timemodified' => new external_value(PARAM_INT, 'Waktu disimpan'),
        ]);
    }
}
