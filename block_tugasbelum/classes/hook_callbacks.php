<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace block_tugasbelum;

use core\hook\output\before_standard_top_of_body_html_generation;

/**
 * Shows the student's pending assignments at the top of a course's main page.
 *
 * Moodle has no hook for the top of the course content, so the list is printed at the top of the body
 * (hidden) and moved to the start of the main region once the page has loaded.
 *
 * @package    block_tugasbelum
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class hook_callbacks {

    /** Items shown before the "show more" toggle. */
    const VISIBLE = 4;

    /**
     * Add the list on course main pages, for students only.
     *
     * @param before_standard_top_of_body_html_generation $hook
     */
    public static function before_standard_top_of_body_html_generation(
        before_standard_top_of_body_html_generation $hook
    ): void {
        global $PAGE, $USER, $OUTPUT;

        if (during_initial_install() || !isloggedin() || isguestuser()) {
            return;
        }
        if (strpos((string)$PAGE->pagetype, 'course-view-') !== 0) {
            return;
        }
        $courseid = (int)$PAGE->course->id;
        if ($courseid == SITEID || !helper::is_student($USER->id, $courseid)) {
            return;
        }

        $items = helper::export_items(helper::get_pending($USER->id, $courseid), false);
        $counts = array_count_values(array_column($items, 'status'));

        $hook->add_html($OUTPUT->render_from_template('block_tugasbelum/coursebanner', [
            'hasitems' => !empty($items),
            'title' => get_string('bannertitle', 'block_tugasbelum', count($items)),
            'overdue' => !empty($counts['overdue'])
                ? get_string('banneroverdue', 'block_tugasbelum', $counts['overdue']) : '',
            'first' => array_slice($items, 0, self::VISIBLE),
            'rest' => array_slice($items, self::VISIBLE),
            'hasrest' => count($items) > self::VISIBLE,
            'more' => get_string('showmore', 'block_tugasbelum', max(0, count($items) - self::VISIBLE)),
        ]));

        // Move the list to the top of the course content once the page has loaded.
        $PAGE->requires->js_init_code("
            (function() {
                var b = document.getElementById('tugasbelum-banner');
                if (!b) { return; }
                var main = document.querySelector('#region-main [role=\"main\"]')
                    || document.querySelector('#region-main') || document.querySelector('#page-content');
                if (main) { main.insertBefore(b, main.firstChild); }
                b.hidden = false;
            })();
        ", true);
    }
}
