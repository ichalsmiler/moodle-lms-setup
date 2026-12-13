<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Backup pengaturan Latihan KKA / Lab Arduino bersama aktivitasnya.
 *
 * Dipakai Moodle saat tugas diduplikat, di-import ke course lain, atau course di-backup/restore,
 * supaya salinan tugas tetap muncul di web KKA / Lab Arduino.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

/**
 * Backup tingkat aktivitas (module.xml).
 */
class backup_local_kka_plugin extends backup_local_plugin {

    /**
     * Struktur data local_kka untuk satu course module.
     *
     * @return backup_plugin_element
     */
    protected function define_module_plugin_structure() {
        $plugin = $this->get_plugin_element();
        $wrapper = new backup_nested_element($this->get_recommended_name());
        $kka = new backup_nested_element('kka', ['id'], ['enabled', 'kind', 'tests', 'starter', 'timemodified']);
        $plugin->add_child($wrapper);
        $wrapper->add_child($kka);
        $kka->set_source_table('local_kka', ['cmid' => backup::VAR_MODID]);
        return $plugin;
    }
}
