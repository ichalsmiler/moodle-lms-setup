<?php
// Sembunyikan tab "Participants" dari siswa: hapus izin moodle/course:viewparticipants dari role Student
// (di definisi role dan di override per course). Aman dijalankan ulang.
// Jalankan: cd /tmp && runuser -u www-data -- php sembunyikan-participants.php
define('CLI_SCRIPT', true);
require(getenv('MOODLE_CONFIG') ?: '/var/www/moodle/config.php');

$cap = 'moodle/course:viewparticipants';
$student = $DB->get_record('role', ['shortname' => 'student'], '*', MUST_EXIST);
$sys = context_system::instance();

$before = $DB->get_records('role_capabilities', ['roleid' => $student->id, 'capability' => $cap], '', 'id, contextid, permission');
unassign_capability($cap, $student->id, $sys->id);
// Override per course/kategori yang mengizinkan lagi juga dihapus.
foreach ($before as $rc) {
    if ($rc->contextid != $sys->id && $rc->permission > 0) {
        unassign_capability($cap, $student->id, $rc->contextid);
    }
}
accesslib_clear_all_caches(true);

$left = $DB->count_records_select('role_capabilities', 'roleid = ? AND capability = ? AND permission > 0',
    [$student->id, $cap]);
echo "Izin '$cap' untuk Student: sebelum " . count($before) . " entri, sisa yang mengizinkan: $left\n";
