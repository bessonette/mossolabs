<?php

namespace App\Enums;

/** Which screens a pop-up shows on. */
enum PopupDevices: string
{
    /** Phones and computers. */
    case All = 'all';

    /** Screens wider than 767 pixels. */
    case Desktop = 'desktop';

    /** Screens 767 pixels wide or less. */
    case Mobile = 'mobile';
}
