<?php

namespace App\Enums;

/** What a saved look styles. */
enum LookKind: string
{
    /** A countdown: lib/looks/countdown.ts `CountdownStyle`. */
    case Countdown = 'countdown';

    /** A goal: lib/looks/goal.ts `GoalLookSettings` (the pop-up element's look; the email image maps it). */
    case Goal = 'goal';
}
