<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Restore pengaturan Latihan KKA / Lab Arduino ke course module hasil restore/duplikat.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

/**
 * Restore tingkat aktivitas (module.xml).
 */
class restore_local_kka_plugin extends restore_local_plugin {

    /**
     * Jalur data yang dibaca dari module.xml.
     *
     * @return restore_path_element[]
     */
    protected function define_module_plugin_structure() {
        return [new restore_path_element('kka', $this->get_pathfor('/kka'))];
    }

    /**
     * Simpan pengaturan untuk course module yang baru.
     *
     * @param array $data
     */
    public function process_kka($data) {
        global $DB;
        $data = (object)$data;
        $cmid = (int)$this->task->get_moduleid();
        $rec = (object)[
            'cmid' => $cmid,
            'enabled' => (int)$data->enabled,
            'kind' => in_array($data->kind ?? '', \local_kka\helper::KINDS, true) ? $data->kind : 'python',
            'tests' => (string)($data->tests ?? ''),
            'starter' => (string)($data->starter ?? ''),
            'timemodified' => time(),
        ];
        if ($old = $DB->get_record('local_kka', ['cmid' => $cmid])) {
            $rec->id = $old->id;
            $DB->update_record('local_kka', $rec);
        } else {
            $DB->insert_record('local_kka', $rec);
        }
    }
}
