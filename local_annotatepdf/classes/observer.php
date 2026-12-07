<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace local_annotatepdf;

/**
 * Keeps the "Annotate PDF" feedback switched on for every assignment.
 *
 * Moodle only sets a default for new assignments; teachers can switch it off and restored courses keep
 * their old setting. These observers switch it back on whenever an assignment is created, saved,
 * duplicated or restored.
 *
 * @package    local_annotatepdf
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class observer {

    /**
     * An activity was created or updated.
     *
     * @param \core\event\base $event course_module_created or course_module_updated
     */
    public static function module_changed(\core\event\base $event): void {
        if (($event->other['modulename'] ?? '') !== 'assign') {
            return;
        }
        self::enable((int)$event->other['instanceid']);
    }

    /**
     * A course (or part of one) was restored into a course.
     *
     * @param \core\event\course_restored $event
     */
    public static function course_restored(\core\event\course_restored $event): void {
        global $DB;
        foreach ($DB->get_fieldset_select('assign', 'id', 'course = ?', [$event->courseid]) as $assignid) {
            self::enable((int)$assignid);
        }
    }

    /**
     * Switch Annotate PDF on for one assignment.
     *
     * @param int $assignid
     * @return bool True when the setting was changed.
     */
    public static function enable(int $assignid): bool {
        global $DB;
        $key = ['assignment' => $assignid, 'plugin' => 'editpdf', 'subtype' => 'assignfeedback', 'name' => 'enabled'];
        $rec = $DB->get_record('assign_plugin_config', $key);
        if ($rec && $rec->value === '1') {
            return false;
        }
        if ($rec) {
            $DB->set_field('assign_plugin_config', 'value', '1', ['id' => $rec->id]);
        } else {
            $DB->insert_record('assign_plugin_config', (object)($key + ['value' => '1']));
        }
        return true;
    }

    /**
     * Switch Annotate PDF on for every assignment on the site.
     *
     * @return int Number of assignments changed.
     */
    public static function enable_all(): int {
        global $DB;
        $changed = 0;
        foreach ($DB->get_fieldset_select('assign', 'id', '1 = 1') as $assignid) {
            $changed += self::enable((int)$assignid) ? 1 : 0;
        }
        return $changed;
    }
}
