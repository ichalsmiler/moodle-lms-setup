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
use core_external\external_multiple_structure;
use core_external\external_single_structure;
use core_external\external_value;
use local_kka\helper;

/**
 * Detail satu latihan (Python atau Arduino).
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class get_task extends external_api {
    /**
     * Parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'cmid' => new external_value(PARAM_INT, 'Course module id'),
            'kind' => new external_value(PARAM_ALPHA, 'Jenis latihan: python atau arduino', VALUE_DEFAULT, 'python'),
        ]);
    }

    /**
     * Execute.
     *
     * @param int $cmid
     * @param string $kind
     * @return array
     */
    public static function execute(int $cmid, string $kind = 'python'): array {
        global $CFG, $USER;
        require_once($CFG->dirroot . '/mod/assign/locallib.php');
        ['cmid' => $cmid, 'kind' => $kind] = self::validate_parameters(self::execute_parameters(),
            ['cmid' => $cmid, 'kind' => $kind]);
        [$course, $cm] = get_course_and_cm_from_cmid($cmid, 'assign');
        $context = \context_module::instance($cm->id);
        self::validate_context($context);
        require_capability('mod/assign:submit', $context);

        $settings = helper::get_active((int)$cm->id, $kind);
        if (!$settings) {
            throw new \moodle_exception('err_notkka', 'local_kka');
        }
        $assign = new \assign($context, $cm, $course);
        $instance = $assign->get_instance($USER->id);
        $submission = helper::get_submission($assign, (int)$USER->id, false);
        // Arduino: kode = isi proyek Lab Arduino (JSON rangkaian + kode).
        $code = $kind === 'arduino'
            ? helper::get_code_by_suffix($assign, $submission, '.arduino.json')
            : helper::get_code($assign, $submission, helper::FILENAME);

        return [
            'summary' => helper::summary($assign, $cm, $course, (int)$USER->id),
            'intro' => format_module_intro('assign', $instance, $cm->id),
            'tests' => helper::parse_tests($settings->tests),
            'starter' => (string)$settings->starter,
            'code' => $code ?? '',
            'hascode' => $code !== null,
            'submissionstatement' => helper::submission_statement($assign),
        ];
    }

    /**
     * Returns.
     *
     * @return external_single_structure
     */
    public static function execute_returns(): external_single_structure {
        return new external_single_structure([
            'summary' => structures::summary(),
            'intro' => new external_value(PARAM_RAW, 'Soal (HTML)'),
            'tests' => new external_multiple_structure(new external_single_structure([
                'input' => new external_value(PARAM_RAW, 'Masukan'),
                'output' => new external_value(PARAM_RAW, 'Keluaran yang diharapkan'),
            ])),
            'starter' => new external_value(PARAM_RAW, 'Kode awal'),
            'code' => new external_value(PARAM_RAW, 'Kode tersimpan (Arduino: proyek JSON)'),
            'hascode' => new external_value(PARAM_BOOL, 'Ada kode tersimpan'),
            'submissionstatement' => new external_value(PARAM_RAW, 'Pernyataan pengumpulan (HTML) atau kosong'),
        ]);
    }
}
