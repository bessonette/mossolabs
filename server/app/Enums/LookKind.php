<?php

namespace App\Enums;

/** What a saved look styles. */
enum LookKind: string
{
    /** A countdown: lib/looks/countdown.ts `CountdownStyle`. */
    case Countdown = 'countdown';
}
