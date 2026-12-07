<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Switch Annotate PDF on for all existing assignments when the plugin is installed.
 *
 * @package    local_annotatepdf
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

/**
 * Install hook.
 *
 * @return bool
 */
function xmldb_local_annotatepdf_install() {
    \local_annotatepdf\observer::enable_all();
    return true;
}
