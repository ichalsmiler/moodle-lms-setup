<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Event observers for local_annotatepdf.
 *
 * @package    local_annotatepdf
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

defined('MOODLE_INTERNAL') || die();

$observers = [
    [
        'eventname' => '\core\event\course_module_created',
        'callback' => '\local_annotatepdf\observer::module_changed',
    ],
    [
        'eventname' => '\core\event\course_module_updated',
        'callback' => '\local_annotatepdf\observer::module_changed',
    ],
    [
        'eventname' => '\core\event\course_restored',
        'callback' => '\local_annotatepdf\observer::course_restored',
    ],
];
