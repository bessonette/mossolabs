<?php

namespace App\Enums;

/** How a goal's numbers are written. */
enum GoalFormat: string
{
    /** 1,240 */
    case Number = 'number';

    /** $1,240 (the goal's `currency`) */
    case Currency = 'currency';
}
