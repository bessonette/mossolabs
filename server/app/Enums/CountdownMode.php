<?php

namespace App\Enums;

/** What a countdown counts down to. */
enum CountdownMode: string
{
    /** One moment, the same for every visitor (`ends_at`). */
    case Deadline = 'deadline';

    /**
     * A length of time (`duration`) from when each visitor first sees it, kept in their browser.
     * Pop-ups only: an email has no visitor to remember.
     */
    case Evergreen = 'evergreen';
}
