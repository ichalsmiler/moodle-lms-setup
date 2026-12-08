<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Saat dipasang: nyalakan web service REST dan izinkan pengguna login membuat token
 * (hanya untuk layanan yang terbuka, yaitu layanan "kka").
 *
 * @package    local_kka
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

/**
 * Install hook.
 *
 * @return bool
 */
function xmldb_local_kka_install() {
    \local_kka\helper::enable_webservice();
    return true;
}
