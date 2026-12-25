<?php

namespace App\Enums;

/**
 * Where a task stands: the columns of the task board. Each belongs to one of three fixed groups
 * (TaskStatusGroup), as in Jira or Linear, so filters and counts ("open", "done", overdue) read
 * the group and still hold when an agency's own columns ("In review", "With client") come later.
 * Done is also `tasks.done_at` (with `done_by`); Task::setStatus keeps the two in step.
 */
enum TaskStatus: string
{
    case Todo = 'todo';
    case InProgress = 'in_progress';
    case Done = 'done';

    public function group(): TaskStatusGroup
    {
        return match ($this) {
            self::Todo => TaskStatusGroup::Unstarted,
            self::InProgress => TaskStatusGroup::Started,
            self::Done => TaskStatusGroup::Done,
        };
    }
}
