<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

/**
 * Block listing the assignments the current student has not submitted yet.
 *
 * @package    block_tugasbelum
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */

use block_tugasbelum\helper;

/**
 * Block class.
 */
class block_tugasbelum extends block_base {

    /**
     * Set the title.
     */
    public function init() {
        $this->title = get_string('pluginname', 'block_tugasbelum');
    }

    /**
     * Where the block can be added.
     *
     * @return array
     */
    public function applicable_formats() {
        return [
            'my' => true,
            'course-view' => true,
            'site-index' => true,
            'mod' => false,
        ];
    }

    /**
     * Only one per page.
     *
     * @return bool
     */
    public function instance_allow_multiple() {
        return false;
    }

    /**
     * Build the list.
     *
     * @return stdClass
     */
    public function get_content() {
        global $USER, $OUTPUT;

        if ($this->content !== null) {
            return $this->content;
        }
        $this->content = (object)['text' => '', 'footer' => ''];

        if (!isloggedin() || isguestuser()) {
            return $this->content;
        }

        $courseid = 0;
        if ($this->page->course && $this->page->course->id != SITEID) {
            $courseid = (int)$this->page->course->id;
        }

        if (!helper::is_student($USER->id, $courseid)) {
            // Teachers and admins: nothing to list. Explain only while editing, otherwise hide the block.
            if ($this->page->user_is_editing()) {
                $this->content->text = html_writer::div(get_string('teacherinfo', 'block_tugasbelum'), 'small text-muted');
            }
            return $this->content;
        }

        $items = helper::export_items(helper::get_pending($USER->id, $courseid), $courseid == 0);

        $counts = array_count_values(array_column($items, 'status'));
        $this->content->text = $OUTPUT->render_from_template('block_tugasbelum/content', [
            'items' => $items,
            'hasitems' => !empty($items),
            'count' => get_string('count', 'block_tugasbelum', count($items)),
            'overdue' => $counts['overdue'] ?? 0,
        ]);
        return $this->content;
    }
}
