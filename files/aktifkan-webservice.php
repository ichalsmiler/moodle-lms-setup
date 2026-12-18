<?php
// Nyalakan web service REST untuk Web KKA dan Lab Arduino, dan izinkan pengguna login membuat token
// untuk layanan "kka". Dijalankan setup-lms.sh setelah instalasi (sebagai www-data). Aman diulang.
define('CLI_SCRIPT', true);
require('/var/www/moodle/config.php');
\local_kka\helper::enable_webservice();
echo "Web service REST aktif, role Authenticated user boleh membuat token layanan kka\n";
