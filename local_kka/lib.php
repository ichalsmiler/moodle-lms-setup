<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Callbacks: pilihan "Latihan KKA / Arduino" di form Assignment.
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
    $mform->addElement('select', 'local_kka_kind', get_string('kind', 'local_kka'), [
        '' => get_string('kind_none', 'local_kka'),
        'python' => get_string('kind_python', 'local_kka'),
        'arduino' => get_string('kind_arduino', 'local_kka'),
    ]);
    $mform->addElement('static', 'local_kka_info', '', get_string('enabled_desc', 'local_kka'));
    $mform->addElement('static', 'local_kka_info_arduino', '', get_string('kind_desc_arduino', 'local_kka'));

    $mform->addElement('textarea', 'local_kka_tests', get_string('tests', 'local_kka'),
        ['rows' => 6, 'cols' => 60, 'style' => 'font-family: monospace']);
    $mform->setType('local_kka_tests', PARAM_RAW);
    $mform->addElement('static', 'local_kka_tests_info', '', get_string('tests_desc', 'local_kka'));

    $mform->addElement('textarea', 'local_kka_starter', get_string('starter', 'local_kka'),
        ['rows' => 6, 'cols' => 60, 'style' => 'font-family: monospace']);
    $mform->setType('local_kka_starter', PARAM_RAW);
    $mform->addElement('static', 'local_kka_starter_info', '', get_string('starter_desc', 'local_kka'));

    foreach (['local_kka_tests', 'local_kka_tests_info'] as $el) {
        $mform->hideIf($el, 'local_kka_kind', 'neq', 'python');
    }
    $mform->hideIf('local_kka_info_arduino', 'local_kka_kind', 'neq', 'arduino');
    foreach (['local_kka_starter', 'local_kka_starter_info'] as $el) {
        $mform->hideIf($el, 'local_kka_kind', 'eq', '');
    }

    $cm = $formwrapper->get_coursemodule();
    if ($cm && ($rec = $DB->get_record('local_kka', ['cmid' => $cm->id]))) {
        $mform->setDefault('local_kka_kind', $rec->enabled ? ($rec->kind ?: 'python') : '');
        $mform->setDefault('local_kka_tests', (string)$rec->tests);
        $mform->setDefault('local_kka_starter', (string)$rec->starter);
        if ($rec->enabled) {
            $mform->setExpanded('local_kka_header');
        }
    }
}

/**
 * Simpan pilihan "Latihan KKA / Arduino" setelah form Assignment disimpan.
 *
 * @param stdClass $data
 * @param stdClass $course
 * @return stdClass
 */
function local_kka_coursemodule_edit_post_actions($data, $course) {
    if (($data->modulename ?? '') !== 'assign' || !isset($data->local_kka_kind)) {
        return $data;
    }
    \local_kka\helper::save_settings((int)$data->coursemodule, (string)$data->local_kka_kind,
        (string)($data->local_kka_tests ?? ''), (string)($data->local_kka_starter ?? ''));
    return $data;
}
