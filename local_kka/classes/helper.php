<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace local_kka;

defined('MOODLE_INTERNAL') || die();

require_once($CFG->dirroot . '/mod/assign/locallib.php');
require_once($CFG->libdir . '/gradelib.php');

/**
 * Fungsi bersama local_kka.
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class helper {

    /** Nama file kode yang dikirim ke Assignment. */
    const FILENAME = 'main.py';

    /** Batas ukuran kode (byte). */
    const MAXCODE = 102400;

    /**
     * Nyalakan web service REST dan izinkan pengguna login membuat token.
     * Token hanya bisa dibuat untuk layanan terbuka (restrictedusers = 0), di sini layanan "kka".
     */
    public static function enable_webservice(): void {
        global $CFG;
        set_config('enablewebservices', 1);
        $protocols = array_filter(explode(',', (string)get_config('core', 'webserviceprotocols')));
        if (!in_array('rest', $protocols)) {
            $protocols[] = 'rest';
            set_config('webserviceprotocols', implode(',', $protocols));
        }
        $syscontext = \context_system::instance();
        $roleid = (int)$CFG->defaultuserroleid;
        if ($roleid) {
            assign_capability('moodle/webservice:createtoken', CAP_ALLOW, $roleid, $syscontext->id, true);
            assign_capability('webservice/rest:use', CAP_ALLOW, $roleid, $syscontext->id, true);
            $syscontext->mark_dirty();
        }
    }

    /**
     * Ambil pengaturan KKA untuk satu course module.
     *
     * @param int $cmid
     * @return \stdClass|null
     */
    public static function get_settings(int $cmid): ?\stdClass {
        global $DB;
        $rec = $DB->get_record('local_kka', ['cmid' => $cmid]);
        return $rec ?: null;
    }

    /**
     * Simpan pengaturan dari form Assignment.
     *
     * @param int $cmid
     * @param bool $enabled
     * @param string $tests
     * @param string $starter
     */
    public static function save_settings(int $cmid, bool $enabled, string $tests, string $starter): void {
        global $DB;
        $rec = $DB->get_record('local_kka', ['cmid' => $cmid]);
        if (!$rec && !$enabled) {
            return;
        }
        $data = (object)[
            'cmid' => $cmid,
            'enabled' => $enabled ? 1 : 0,
            'tests' => trim(str_replace("\r", '', $tests)),
            'starter' => rtrim(str_replace("\r", '', $starter)),
            'timemodified' => time(),
        ];
        if ($rec) {
            $data->id = $rec->id;
            $DB->update_record('local_kka', $data);
        } else {
            $DB->insert_record('local_kka', $data);
        }
        if ($enabled) {
            self::enforce_submission_settings($cmid);
        }
    }

    /**
     * Pastikan tugas KKA bisa menerima kiriman dari web KKA:
     * teks online + file aktif, .py diizinkan, dan draf diaktifkan.
     *
     * @param int $cmid
     */
    public static function enforce_submission_settings(int $cmid): void {
        global $DB;
        $context = \context_module::instance($cmid);
        $assign = new \assign($context, null, null);

        foreach (['onlinetext', 'file'] as $type) {
            $plugin = $assign->get_submission_plugin_by_type($type);
            if ($plugin && !$plugin->is_enabled()) {
                $plugin->enable();
            }
        }
        $file = $assign->get_submission_plugin_by_type('file');
        if ($file) {
            if ((int)$file->get_config('maxfilesubmissions') < 1) {
                $file->set_config('maxfilesubmissions', 1);
            }
            $types = trim((string)$file->get_config('filetypeslist'));
            if ($types !== '' && !preg_match('/(^|[\s,;])\.py($|[\s,;])/', $types)) {
                $file->set_config('filetypeslist', $types . ',.py');
            }
        }
        $instance = $assign->get_instance();
        if (empty($instance->submissiondrafts)) {
            $DB->set_field('assign', 'submissiondrafts', 1, ['id' => $instance->id]);
        }
    }

    /**
     * Hapus pengaturan saat aktivitas dihapus.
     *
     * @param \core\event\course_module_deleted $event
     */
    public static function module_deleted(\core\event\course_module_deleted $event): void {
        global $DB;
        $DB->delete_records('local_kka', ['cmid' => $event->objectid]);
    }

    /**
     * Ubah teks tes guru menjadi daftar [input, output].
     *
     * @param string|null $text
     * @return array
     */
    public static function parse_tests(?string $text): array {
        $tests = [];
        foreach (preg_split('/\n/', (string)$text) as $line) {
            $line = trim($line);
            if ($line === '' || strpos($line, '=>') === false) {
                continue;
            }
            [$in, $out] = explode('=>', $line, 2);
            $tests[] = [
                'input' => str_replace('\n', "\n", trim($in)),
                'output' => str_replace('\n', "\n", trim($out)),
            ];
        }
        return $tests;
    }

    /**
     * Kiriman siswa (atau grup) untuk tugas ini.
     *
     * @param \assign $assign
     * @param int $userid
     * @param bool $create
     * @return \stdClass|false
     */
    public static function get_submission(\assign $assign, int $userid, bool $create) {
        if ($assign->get_instance()->teamsubmission) {
            return $assign->get_group_submission($userid, 0, $create);
        }
        return $assign->get_user_submission($userid, $create);
    }

    /**
     * Ringkasan satu tugas untuk satu siswa.
     *
     * @param \assign $assign
     * @param \cm_info|\stdClass $cm
     * @param \stdClass $course
     * @param int $userid
     * @return array
     */
    public static function summary(\assign $assign, $cm, \stdClass $course, int $userid): array {
        $instance = $assign->get_instance($userid);
        $flags = $assign->get_user_flags($userid, false);
        $submission = self::get_submission($assign, $userid, false);
        $settings = self::get_settings((int)$cm->id);

        $status = $submission ? $submission->status : 'new';
        $duedate = (int)$instance->duedate;
        if ($flags && !empty($flags->extensionduedate)) {
            $duedate = max($duedate, (int)$flags->extensionduedate);
        }

        $grade = '';
        $graded = false;
        $gradedate = 0;
        $feedback = '';
        $grades = grade_get_grades($course->id, 'mod', 'assign', $instance->id, $userid);
        if (!empty($grades->items[0]->grades[$userid])) {
            $g = $grades->items[0]->grades[$userid];
            $hidden = !empty($g->hidden) && ($g->hidden == 1 || $g->hidden > time());
            if (!$hidden && $g->grade !== null) {
                $graded = true;
                $grade = (string)$g->str_long_grade;
                $gradedate = (int)$g->dategraded;
            }
            if (!$hidden && !empty($g->feedback)) {
                $feedback = format_text($g->feedback, $g->feedbackformat ?? FORMAT_HTML,
                    ['context' => $assign->get_context()]);
            }
        }

        return [
            'cmid' => (int)$cm->id,
            'courseid' => (int)$course->id,
            'coursename' => format_string($course->fullname, true, ['context' => \context_course::instance($course->id)]),
            'name' => format_string($instance->name, true, ['context' => $assign->get_context()]),
            'duedate' => $duedate,
            'cutoffdate' => (int)$instance->cutoffdate,
            'allowsubmissionsfromdate' => (int)$instance->allowsubmissionsfromdate,
            'status' => (string)$status,
            'timemodified' => $submission ? (int)$submission->timemodified : 0,
            'canedit' => $assign->submissions_open($userid) && $status !== ASSIGN_SUBMISSION_STATUS_SUBMITTED,
            'locked' => !empty($flags->locked),
            'graded' => $graded,
            'grade' => $grade,
            'gradedate' => $gradedate,
            'feedback' => $feedback,
            'testcount' => count(self::parse_tests($settings->tests ?? '')),
        ];
    }

    /**
     * Isi main.py yang tersimpan di kiriman siswa, atau null.
     *
     * @param \assign $assign
     * @param \stdClass|false $submission
     * @return string|null
     */
    public static function get_code(\assign $assign, $submission): ?string {
        if (!$submission) {
            return null;
        }
        $fs = get_file_storage();
        $file = $fs->get_file($assign->get_context()->id, 'assignsubmission_file', 'submission_files',
            $submission->id, '/', self::FILENAME);
        return $file ? $file->get_content() : null;
    }

    /**
     * Teks pernyataan pengumpulan kalau tugas memintanya ('' kalau tidak).
     *
     * @param \assign $assign
     * @return string
     */
    public static function submission_statement(\assign $assign): string {
        $instance = $assign->get_instance();
        if (empty($instance->requiresubmissionstatement) || $instance->teamsubmission) {
            return '';
        }
        $config = $assign->get_admin_config();
        if (empty($config->submissionstatement)) {
            return '';
        }
        return format_text($config->submissionstatement, FORMAT_MOODLE,
            ['context' => $assign->get_context(), 'para' => false]);
    }
}
