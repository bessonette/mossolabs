<?php

namespace App\Enums;

/** When a published pop-up appears on a page. */
enum PopupTrigger: string
{
    /** As the page loads. */
    case Load = 'load';

    /** After `delay` seconds on the page. */
    case Delay = 'delay';

    /** Once the visitor has scrolled `scroll` percent of the page. */
    case Scroll = 'scroll';

    /** When the pointer leaves the top of the window (desktop; on touch screens, after 20 seconds). */
    case Exit = 'exit';
}
