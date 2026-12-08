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
 * Simpan draf atau kumpulkan kode ke tugas Moodle.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class save extends external_api {
    /**
     * Parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'cmid' => new external_value(PARAM_INT, 'Course module id'),
            'code' => new external_value(PARAM_RAW, 'Kode Python'),
            'testsummary' => new external_value(PARAM_TEXT, 'Ringkasan hasil tes', VALUE_DEFAULT, ''),
            'submit' => new external_value(PARAM_BOOL, 'Kumpulkan (bukan hanya draf)', VALUE_DEFAULT, false),
            'acceptstatement' => new external_value(PARAM_BOOL, 'Siswa menyetujui pernyataan', VALUE_DEFAULT, false),
        ]);
    }

    /**
     * Execute.
     *
     * @param int $cmid
     * @param string $code
     * @param string $testsummary
     * @param bool $submit
     * @param bool $acceptstatement
     * @return array
     */
    public static function execute(int $cmid, string $code, string $testsummary = '', bool $submit = false,
            bool $acceptstatement = false): array {
        global $CFG, $USER;
        require_once($CFG->dirroot . '/mod/assign/locallib.php');
        $params = self::validate_parameters(self::execute_parameters(), compact('cmid', 'code', 'testsummary',
            'submit', 'acceptstatement'));
        [$course, $cm] = get_course_and_cm_from_cmid($params['cmid'], 'assign');
        $context = \context_module::instance($cm->id);
        self::validate_context($context);
        require_capability('mod/assign:submit', $context);

        $settings = helper::get_settings((int)$cm->id);
        if (!$settings || !$settings->enabled) {
            return self::fail('err_notkka');
        }
        $code = str_replace("\r\n", "\n", $params['code']);
        if (trim($code) === '') {
            return self::fail('err_empty');
        }
        if (strlen($code) > helper::MAXCODE) {
            return self::fail('err_toolarge');
        }

        $assign = new \assign($context, $cm, $course);
        $userid = (int)$USER->id;
        $submission = helper::get_submission($assign, $userid, false);
        if ($submission && $submission->status === ASSIGN_SUBMISSION_STATUS_SUBMITTED) {
            return self::fail('err_submitted');
        }
        if (!$assign->submissions_open($userid)) {
            return self::fail('err_closed');
        }
        $submission = helper::get_submission($assign, $userid, true);
        $statement = helper::submission_statement($assign);
        if ($params['submit'] && $statement !== '' && !$params['acceptstatement']) {
            return self::fail('err_statement');
        }

        // File main.py lewat draft area, sama seperti form kiriman Moodle.
        $fs = get_file_storage();
        $draftid = file_get_unused_draft_itemid();
        $fs->create_file_from_string([
            'contextid' => \context_user::instance($userid)->id,
            'component' => 'user',
            'filearea' => 'draft',
            'itemid' => $draftid,
            'filepath' => '/',
            'filename' => helper::FILENAME,
        ], $code);

        $html = '';
        if ($params['testsummary'] !== '') {
            $html .= '<p><strong>Hasil tes di web KKA:</strong> ' . s($params['testsummary']) . '</p>';
        }
        $html .= '<pre>' . s($code) . '</pre>';

        $data = new \stdClass();
        $data->userid = $userid;
        $data->files_filemanager = $draftid;
        $data->onlinetext_editor = ['text' => $html, 'format' => FORMAT_HTML, 'itemid' => file_get_unused_draft_itemid()];
        $notices = [];
        if (!$assign->save_submission($data, $notices)) {
            return ['ok' => false, 'message' => strip_tags(implode(' ', $notices)), 'status' => $submission->status,
                'timemodified' => (int)$submission->timemodified];
        }

        if ($params['submit']) {
            $sdata = new \stdClass();
            $sdata->userid = $userid;
            $sdata->submissionstatement = $params['acceptstatement'] ? 1 : 0;
            $assign->submit_for_grading($sdata, []);
        }

        $submission = helper::get_submission($assign, $userid, false);
        return ['ok' => true, 'message' => '', 'status' => (string)$submission->status,
            'timemodified' => (int)$submission->timemodified];
    }

    /**
     * Hasil gagal dengan pesan.
     *
     * @param string $key
     * @return array
     */
    private static function fail(string $key): array {
        return ['ok' => false, 'message' => get_string($key, 'local_kka'), 'status' => '', 'timemodified' => 0];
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
