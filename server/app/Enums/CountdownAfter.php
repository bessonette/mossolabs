<?php

namespace App\Enums;

/** What a countdown does once it reaches zero. */
enum CountdownAfter: string
{
    /** Stays at zero. */
    case Zero = 'zero';

    /** Shows `ended_text` in place of the numbers. */
    case Text = 'text';

    /** The countdown is hidden; the rest of the pop-up stays. */
    case Hide = 'hide';

    /** The whole pop-up goes, and does not show again while it is over. */
    case HidePopup = 'hide_popup';
}
