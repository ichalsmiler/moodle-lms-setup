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
use core_external\external_value;
use local_kka\helper;

/**
 * Daftar latihan (Python untuk web KKA, Arduino untuk Lab Arduino) milik siswa yang login.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class get_tasks extends external_api {
    /**
     * Parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([
            'kind' => new external_value(PARAM_ALPHA, 'Jenis latihan: python atau arduino', VALUE_DEFAULT, 'python'),
        ]);
    }

    /**
     * Execute.
     *
     * @param string $kind
     * @return array
     */
    public static function execute(string $kind = 'python'): array {
        global $CFG, $DB, $USER;
        require_once($CFG->dirroot . '/mod/assign/locallib.php');
        ['kind' => $kind] = self::validate_parameters(self::execute_parameters(), ['kind' => $kind]);
        self::validate_context(\context_system::instance());

        $kka = $DB->get_records_menu('local_kka', ['enabled' => 1, 'kind' => $kind], '', 'cmid, id');
        if (!$kka) {
            return [];
        }
        $result = [];
        foreach (enrol_get_users_courses($USER->id, true) as $course) {
            $modinfo = get_fast_modinfo($course, $USER->id);
            foreach ($modinfo->get_instances_of('assign') as $cm) {
                if (!isset($kka[$cm->id]) || !$cm->uservisible) {
                    continue;
                }
                $context = \context_module::instance($cm->id);
                if (!has_capability('mod/assign:submit', $context)) {
                    continue;
                }
                $assign = new \assign($context, $cm, $course);
                $result[] = helper::summary($assign, $cm, $course, (int)$USER->id);
            }
        }
        return $result;
    }

    /**
     * Returns.
     *
     * @return external_multiple_structure
     */
    public static function execute_returns(): external_multiple_structure {
        return new external_multiple_structure(structures::summary());
    }
}
