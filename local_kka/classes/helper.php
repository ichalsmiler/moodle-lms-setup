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

    /** Nama gambar rangkaian di teks online. */
    const FILENAME_IMAGE = 'rangkaian.png';

    /** Batas ukuran proyek Lab Arduino (byte). */
    const MAXPROJECT = 524288;

    /** Batas ukuran gambar rangkaian (byte). */
    const MAXIMAGE = 3145728;

    /** Jenis latihan yang dikenal. */
    const KINDS = ['python', 'arduino'];

    /**
     * Nyalakan web service REST dan izinkan pengguna login membuat token.
     * Token hanya bisa dibuat untuk layanan terbuka (restrictedusers = 0), di sini layanan "kka".
     */
    public static function enable_webservice(): void {
        global $CFG, $DB;
        set_config('enablewebservices', 1);
        $protocols = array_filter(explode(',', (string)get_config('core', 'webserviceprotocols')));
        if (!in_array('rest', $protocols)) {
            $protocols[] = 'rest';
            set_config('webserviceprotocols', implode(',', $protocols));
        }
        $syscontext = \context_system::instance();
        $roleid = (int)($CFG->defaultuserroleid ?? 0);
        if (!$roleid) {
            // Saat instalasi Moodle baru, defaultuserroleid belum diset ketika plugin dipasang:
            // pakai role dengan archetype "user" (Authenticated user).
            $roles = $DB->get_records('role', ['archetype' => 'user'], 'id', 'id', 0, 1);
            $roleid = $roles ? (int)reset($roles)->id : 0;
        }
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
     * Ambil pengaturan kalau tugas ini latihan aktif dengan jenis tertentu.
     *
     * @param int $cmid
     * @param string $kind
     * @return \stdClass|null
     */
    public static function get_active(int $cmid, string $kind): ?\stdClass {
        $rec = self::get_settings($cmid);
        if (!$rec || !$rec->enabled || ($rec->kind ?: 'python') !== $kind) {
            return null;
        }
        return $rec;
    }

    /**
     * Simpan pengaturan dari form Assignment.
     *
     * @param int $cmid
     * @param string $kind '' (bukan latihan), 'python' atau 'arduino'
     * @param string $tests
     * @param string $starter
     */
    public static function save_settings(int $cmid, string $kind, string $tests, string $starter): void {
        global $DB;
        $enabled = in_array($kind, self::KINDS, true);
        $rec = $DB->get_record('local_kka', ['cmid' => $cmid]);
        if (!$rec && !$enabled) {
            return;
        }
        $data = (object)[
            'cmid' => $cmid,
            'enabled' => $enabled ? 1 : 0,
            'kind' => $enabled ? $kind : ($rec->kind ?? 'python'),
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
            self::enforce_submission_settings($cmid, $kind);
        }
    }

    /**
     * Pastikan tugas bisa menerima kiriman dari web KKA / Lab Arduino:
     * teks online + file aktif, jenis file diizinkan, jumlah file cukup, dan draf diaktifkan.
     *
     * @param int $cmid
     * @param string $kind
     */
    public static function enforce_submission_settings(int $cmid, string $kind = 'python'): void {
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
            $need = $kind === 'arduino' ? 2 : 1;
            if ((int)$file->get_config('maxfilesubmissions') < $need) {
                $file->set_config('maxfilesubmissions', $need);
            }
            $types = trim((string)$file->get_config('filetypeslist'));
            $exts = $kind === 'arduino' ? ['.ino', '.json'] : ['.py'];
            foreach ($exts as $ext) {
                if ($types !== '' && !preg_match('/(^|[\s,;])' . preg_quote($ext, '/') . '($|[\s,;])/', $types)) {
                    $types .= ',' . $ext;
                    $file->set_config('filetypeslist', $types);
                }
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
     * Nama dasar file kiriman Lab Arduino: "Nama Siswa - Nama Tugas" (tanpa karakter yang dilarang di nama file).
     *
     * @param \assign $assign
     * @param int $userid
     * @return string
     */
    public static function submission_basename(\assign $assign, int $userid): string {
        global $DB;
        $user = $DB->get_record('user', ['id' => $userid], '*', MUST_EXIST);
        $name = fullname($user) . ' - ' . format_string($assign->get_instance()->name, true,
            ['context' => $assign->get_context()]);
        $name = html_entity_decode($name, ENT_QUOTES, 'UTF-8');
        $name = clean_param(str_replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], ' ', $name), PARAM_FILE);
        $name = trim(preg_replace('/\s+/u', ' ', $name), " .");
        $name = \core_text::substr($name, 0, 120);
        return $name !== '' ? $name : 'sketch';
    }

    /**
     * Isi file kiriman pertama yang namanya berakhiran $suffix, atau null.
     *
     * @param \assign $assign
     * @param \stdClass|false $submission
     * @param string $suffix
     * @return string|null
     */
    public static function get_code_by_suffix(\assign $assign, $submission, string $suffix): ?string {
        if (!$submission) {
            return null;
        }
        $fs = get_file_storage();
        $files = $fs->get_area_files($assign->get_context()->id, 'assignsubmission_file', 'submission_files',
            $submission->id, 'filename', false);
        foreach ($files as $file) {
            if (\core_text::strtolower(substr($file->get_filename(), -strlen($suffix))) === $suffix) {
                return $file->get_content();
            }
        }
        return null;
    }

    /**
     * Isi file kiriman siswa (default main.py), atau null.
     *
     * @param \assign $assign
     * @param \stdClass|false $submission
     * @param string $filename
     * @return string|null
     */
    public static function get_code(\assign $assign, $submission, string $filename = self::FILENAME): ?string {
        if (!$submission) {
            return null;
        }
        $fs = get_file_storage();
        $file = $fs->get_file($assign->get_context()->id, 'assignsubmission_file', 'submission_files',
            $submission->id, '/', $filename);
        return $file ? $file->get_content() : null;
    }

    /**
     * Simpan kiriman (file + teks online) lalu, kalau diminta, kumpulkan untuk dinilai.
     *
     * @param \assign $assign
     * @param int $userid
     * @param array $files nama file => isi, untuk kiriman file
     * @param string $html isi teks online
     * @param array $editorfiles nama file => isi, file yang dipakai di teks online (rujuk dengan @@DRAFTFILE@@/nama)
     * @param bool $submit
     * @param bool $acceptstatement
     * @return array ['ok', 'message', 'status', 'timemodified']
     */
    public static function store_submission(\assign $assign, int $userid, array $files, string $html,
            array $editorfiles, bool $submit, bool $acceptstatement): array {
        $submission = self::get_submission($assign, $userid, false);
        if ($submission && $submission->status === ASSIGN_SUBMISSION_STATUS_SUBMITTED) {
            return self::fail('err_submitted');
        }
        if (!$assign->submissions_open($userid)) {
            return self::fail('err_closed');
        }
        $submission = self::get_submission($assign, $userid, true);
        if ($submit && self::submission_statement($assign) !== '' && !$acceptstatement) {
            return self::fail('err_statement');
        }

        // File lewat draft area, sama seperti form kiriman Moodle.
        $fs = get_file_storage();
        $usercontextid = \context_user::instance($userid)->id;
        $todraft = function(array $list) use ($fs, $usercontextid): int {
            $draftid = file_get_unused_draft_itemid();
            foreach ($list as $name => $content) {
                $fs->create_file_from_string([
                    'contextid' => $usercontextid,
                    'component' => 'user',
                    'filearea' => 'draft',
                    'itemid' => $draftid,
                    'filepath' => '/',
                    'filename' => $name,
                ], $content);
            }
            return $draftid;
        };

        $data = new \stdClass();
        $data->userid = $userid;
        $data->files_filemanager = $todraft($files);
        // Teks harus merujuk berkas lewat alamat draftfile.php; berkas yang tidak dirujuk dibuang Moodle.
        $editordraft = $todraft($editorfiles);
        $html = str_replace('@@DRAFTFILE@@/', \moodle_url::make_draftfile_url($editordraft, '/', '')->out(false), $html);
        $data->onlinetext_editor = ['text' => $html, 'format' => FORMAT_HTML, 'itemid' => $editordraft];
        $notices = [];
        if (!$assign->save_submission($data, $notices)) {
            return ['ok' => false, 'message' => strip_tags(implode(' ', $notices)), 'status' => (string)$submission->status,
                'timemodified' => (int)$submission->timemodified];
        }

        if ($submit) {
            $sdata = new \stdClass();
            $sdata->userid = $userid;
            $sdata->submissionstatement = $acceptstatement ? 1 : 0;
            $assign->submit_for_grading($sdata, []);
        }

        $submission = self::get_submission($assign, $userid, false);
        return ['ok' => true, 'message' => '', 'status' => (string)$submission->status,
            'timemodified' => (int)$submission->timemodified];
    }

    /**
     * Hasil gagal dengan pesan.
     *
     * @param string $key
     * @return array
     */
    public static function fail(string $key): array {
        return ['ok' => false, 'message' => get_string($key, 'local_kka'), 'status' => '', 'timemodified' => 0];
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
