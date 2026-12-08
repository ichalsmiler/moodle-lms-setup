<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Callbacks: kotak "Latihan KKA" di form Assignment.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

/**
 * Tambahkan bagian "Latihan KKA" ke form pengaturan Assignment.
 *
 * @param moodleform_mod $formwrapper
 * @param MoodleQuickForm $mform
 */
function local_kka_coursemodule_standard_elements($formwrapper, $mform) {
    global $DB;
    if (!($formwrapper instanceof mod_assign_mod_form)) {
        return;
    }
    $mform->addElement('header', 'local_kka_header', get_string('formheader', 'local_kka'));
    $mform->addElement('advcheckbox', 'local_kka_enabled', get_string('enabled', 'local_kka'),
        get_string('enabled_label', 'local_kka'));
    $mform->addElement('static', 'local_kka_info', '', get_string('enabled_desc', 'local_kka'));

    $mform->addElement('textarea', 'local_kka_tests', get_string('tests', 'local_kka'),
        ['rows' => 6, 'cols' => 60, 'style' => 'font-family: monospace']);
    $mform->setType('local_kka_tests', PARAM_RAW);
    $mform->addElement('static', 'local_kka_tests_info', '', get_string('tests_desc', 'local_kka'));

    $mform->addElement('textarea', 'local_kka_starter', get_string('starter', 'local_kka'),
        ['rows' => 6, 'cols' => 60, 'style' => 'font-family: monospace']);
    $mform->setType('local_kka_starter', PARAM_RAW);

    foreach (['local_kka_tests', 'local_kka_tests_info', 'local_kka_starter'] as $el) {
        $mform->hideIf($el, 'local_kka_enabled', 'notchecked');
    }

    $cm = $formwrapper->get_coursemodule();
    if ($cm && ($rec = $DB->get_record('local_kka', ['cmid' => $cm->id]))) {
        $mform->setDefault('local_kka_enabled', (int)$rec->enabled);
        $mform->setDefault('local_kka_tests', (string)$rec->tests);
        $mform->setDefault('local_kka_starter', (string)$rec->starter);
        if ($rec->enabled) {
            $mform->setExpanded('local_kka_header');
        }
    }
}

/**
 * Simpan pilihan "Latihan KKA" setelah form Assignment disimpan.
 *
 * @param stdClass $data
 * @param stdClass $course
 * @return stdClass
 */
function local_kka_coursemodule_edit_post_actions($data, $course) {
    if (($data->modulename ?? '') !== 'assign' || !isset($data->local_kka_enabled)) {
        return $data;
    }
    \local_kka\helper::save_settings((int)$data->coursemodule, !empty($data->local_kka_enabled),
        (string)($data->local_kka_tests ?? ''), (string)($data->local_kka_starter ?? ''));
    return $data;
}
