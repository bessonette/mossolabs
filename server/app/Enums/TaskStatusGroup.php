<?php

namespace App\Enums;

/** The fixed groups every task status belongs to (TaskStatus::group): not started, started, done. */
enum TaskStatusGroup: string
{
    case Unstarted = 'unstarted';
    case Started = 'started';
    case Done = 'done';
}
