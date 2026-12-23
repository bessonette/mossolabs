<?php

namespace App\Enums;

/** How often one visitor sees a pop-up (kept in their browser, no cookie). */
enum PopupFrequency: string
{
    /** On every page view. */
    case Always = 'always';

    /** Once, ever. */
    case Once = 'once';

    /** At most once every `frequency_days` days. */
    case Days = 'days';
}
