<?php

namespace App\Enums;

/**
 * Where a deliverable's tasks and its status disagree, or a date has passed. Worked out in
 * Deliverable::flags(), never stored.
 */
enum DeliverableFlag: string
{
    /** Every task is done and nobody has put it up for review. */
    case ReadyForReview = 'ready_for_review';
    /** Signed off with tasks still open. */
    case OpenTasks = 'open_tasks';
    /** Not signed off and no task says how it gets made. */
    case NoTasks = 'no_tasks';
    /** Due date passed, not signed off. */
    case Overdue = 'overdue';
}
