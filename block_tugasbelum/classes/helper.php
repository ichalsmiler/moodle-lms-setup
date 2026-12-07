<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.

namespace block_tugasbelum;

/**
 * Finds the assignments a student has not submitted yet.
 *
 * @package    block_tugasbelum
 * @license    https://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class helper {

    /** Assignments due within this many seconds are marked "soon". */
    const SOON = 3 * DAYSECS;

    /** Sort order of the statuses: most urgent first. */
    const ORDER = ['overdue' => 0, 'soon' => 1, 'open' => 2, 'nodue' => 3, 'closed' => 4];

    /**
     * Pending assignments for a user.
     *
     * An assignment counts as pending when the user can submit to it, it is visible to them,
     * it is open, and their latest submission (or their group's) is not "submitted".
     * Assignments without online submission (offline tasks) count as pending until their
     * activity completion is marked complete.
     *
     * @param int $userid
     * @param int $onlycourseid Limit to one course, 0 for all enrolled courses.
     * @return array List of stdClass with cm, course, status, duedate, cutoffdate, draft.
     */
    public static function get_pending(int $userid, int $onlycourseid = 0): array {
        global $DB;

        $courses = enrol_get_users_courses($userid, true, 'id, fullname, shortname');
        if ($onlycourseid) {
            $courses = array_intersect_key($courses, [$onlycourseid => true]);
        }

        // Visible assignments the user may submit to, keyed by assign id.
        $cms = [];
        foreach ($courses as $course) {
            $modinfo = get_fast_modinfo($course->id, $userid);
            foreach ($modinfo->get_instances_of('assign') as $instanceid => $cm) {
                if (!$cm->uservisible || $cm->deletioninprogress) {
                    continue;
                }
                // No admin override: site admins are not students.
                if (!has_capability('mod/assign:submit', $cm->context, $userid, false)) {
                    continue;
                }
                $cms[$instanceid] = $cm;
            }
        }
        if (!$cms) {
            return [];
        }

        [$insql, $params] = $DB->get_in_or_equal(array_keys($cms), SQL_PARAMS_NAMED, 'a');
        $assigns = $DB->get_records_select('assign', "id $insql", $params, '',
            'id, course, duedate, cutoffdate, allowsubmissionsfromdate, teamsubmission, nosubmissions');

        // Assignments that accept an online submission (file, online text, ...).
        $online = array_flip($DB->get_fieldset_select('assign_plugin_config', 'assignment',
            "assignment $insql AND subtype = 'assignsubmission' AND name = 'enabled' AND value = '1'
             AND plugin <> 'comments'", $params));

        // The user's groups per course, for team submissions and group overrides.
        $groups = [];
        foreach ($courses as $course) {
            $groups[$course->id] = groups_get_user_groups($course->id, $userid)[0] ?? [];
        }
        $allgroups = array_merge([0], ...array_values($groups));

        // Latest submissions: the user's own and their groups'.
        [$gsql, $gparams] = $DB->get_in_or_equal($allgroups, SQL_PARAMS_NAMED, 'g');
        $subs = $DB->get_recordset_select('assign_submission',
            "assignment $insql AND latest = 1 AND (userid = :uid OR (userid = 0 AND groupid $gsql))",
            $params + $gparams + ['uid' => $userid], '', 'id, assignment, userid, groupid, status');
        $own = [];
        $team = [];
        foreach ($subs as $sub) {
            if ($sub->userid) {
                $own[$sub->assignment] = $sub->status;
            } else {
                $team[$sub->assignment][$sub->groupid] = $sub->status;
            }
        }
        $subs->close();

        // Activity completion, used for assignments without online submission.
        $cmids = array_map(fn($cm) => $cm->id, $cms);
        [$csql, $cparams] = $DB->get_in_or_equal($cmids, SQL_PARAMS_NAMED, 'c');
        $completed = array_flip($DB->get_fieldset_select('course_modules_completion', 'coursemoduleid',
            "coursemoduleid $csql AND userid = :uid AND completionstate IN (1, 2)",
            $cparams + ['uid' => $userid]));

        // Personal date changes: extensions, then user overrides, then group overrides.
        $extensions = $DB->get_records_select_menu('assign_user_flags',
            "assignment $insql AND userid = :uid AND extensionduedate > 0",
            $params + ['uid' => $userid], '', 'assignment, extensionduedate');
        $overrides = [];
        $rs = $DB->get_recordset_select('assign_overrides',
            "assignid $insql AND (userid = :uid OR groupid $gsql)",
            $params + $gparams + ['uid' => $userid],
            'userid DESC, sortorder ASC', 'id, assignid, userid, groupid, duedate, cutoffdate, allowsubmissionsfromdate');
        foreach ($rs as $o) {
            // User overrides sort first and win; among groups the lowest sortorder wins.
            if (!isset($overrides[$o->assignid])) {
                $overrides[$o->assignid] = $o;
            }
        }
        $rs->close();

        $now = time();
        $pending = [];
        foreach ($cms as $assignid => $cm) {
            $a = $assigns[$assignid];
            $hasonline = isset($online[$assignid]) && empty($a->nosubmissions);

            if ($hasonline) {
                $status = $own[$assignid] ?? null;
                if ($a->teamsubmission) {
                    $mygroups = $groups[$a->course] ?: [0];
                    foreach ($mygroups as $gid) {
                        if (($team[$assignid][$gid] ?? null) === 'submitted') {
                            $status = 'submitted';
                        } else if ($status === null && isset($team[$assignid][$gid])) {
                            $status = $team[$assignid][$gid];
                        }
                    }
                }
                if ($status === 'submitted') {
                    continue;
                }
            } else {
                // Offline task: only listed when the teacher tracks it with completion.
                if ($cm->completion == COMPLETION_TRACKING_NONE || isset($completed[$cm->id])) {
                    continue;
                }
                $status = null;
            }

            $due = (int)$a->duedate;
            $cutoff = (int)$a->cutoffdate;
            $from = (int)$a->allowsubmissionsfromdate;
            if ($o = $overrides[$assignid] ?? null) {
                $due = $o->duedate ?? $due;
                $cutoff = $o->cutoffdate ?? $cutoff;
                $from = $o->allowsubmissionsfromdate ?? $from;
            }
            if (!empty($extensions[$assignid])) {
                $due = max($due, (int)$extensions[$assignid]);
                if ($cutoff) {
                    $cutoff = max($cutoff, (int)$extensions[$assignid]);
                }
            }

            if ($from && $from > $now) {
                continue; // Not open yet.
            }

            if ($hasonline && $cutoff && $cutoff < $now) {
                $state = 'closed';
            } else if (!$due) {
                $state = 'nodue';
            } else if ($due < $now) {
                $state = 'overdue';
            } else if ($due - $now <= self::SOON) {
                $state = 'soon';
            } else {
                $state = 'open';
            }

            $pending[] = (object)[
                'cm' => $cm,
                'course' => $courses[$a->course],
                'status' => $state,
                'duedate' => $due,
                'cutoffdate' => $cutoff,
                'draft' => $status === 'draft',
            ];
        }

        usort($pending, function($x, $y) {
            return [self::ORDER[$x->status], $x->duedate ?: PHP_INT_MAX, $x->cm->name]
                <=> [self::ORDER[$y->status], $y->duedate ?: PHP_INT_MAX, $y->cm->name];
        });
        return $pending;
    }

    /**
     * Turn pending items into template data.
     *
     * @param array $pending Result of get_pending().
     * @param bool $showcourse Include the course name on each item.
     * @return array
     */
    public static function export_items(array $pending, bool $showcourse): array {
        $fmt = get_string('strftimedatetimeshort', 'langconfig');
        $items = [];
        foreach ($pending as $p) {
            if ($p->status === 'closed') {
                $when = get_string('closedon', 'block_tugasbelum', userdate($p->cutoffdate, $fmt));
            } else if ($p->duedate) {
                $when = get_string('deadline', 'block_tugasbelum', userdate($p->duedate, $fmt));
            } else {
                $when = get_string('nodeadline', 'block_tugasbelum');
            }
            $items[] = [
                'name' => format_string($p->cm->name, true, ['context' => $p->cm->context]),
                'url' => $p->cm->url->out(false),
                'coursename' => $showcourse ? format_string($p->course->fullname, true,
                    ['context' => \context_course::instance($p->course->id)]) : '',
                'status' => $p->status,
                'statuslabel' => get_string('status_' . $p->status, 'block_tugasbelum'),
                'when' => $when,
                'draft' => $p->draft,
            ];
        }
        return $items;
    }

    /**
     * Whether the user is a student (can submit an assignment) in at least one of the courses.
     *
     * @param int $userid
     * @param int $onlycourseid
     * @return bool
     */
    public static function is_student(int $userid, int $onlycourseid = 0): bool {
        $courses = enrol_get_users_courses($userid, true, 'id');
        if ($onlycourseid) {
            $courses = array_intersect_key($courses, [$onlycourseid => true]);
        }
        foreach ($courses as $course) {
            if (has_capability('mod/assign:submit', \context_course::instance($course->id), $userid, false)) {
                return true;
            }
        }
        return false;
    }
}
