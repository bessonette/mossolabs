<?php

namespace App\Enums;

/** Which pages of the site a pop-up shows on. */
enum PopupPages: string
{
    /** Every page. */
    case All = 'all';

    /** Only pages whose path matches one of `paths`. */
    case Include = 'include';

    /** Every page but those whose path matches one of `paths`. */
    case Exclude = 'exclude';
}
