<?php

namespace App\Enums;

/** How a pop-up sits on the client's page. */
enum PopupKind: string
{
    /** Centred over the page, which is dimmed behind it. */
    case Modal = 'modal';
    /** A box in the bottom corner; the page stays usable. */
    case SlideIn = 'slide_in';
    /** A strip across the top of the page. */
    case BarTop = 'bar_top';
    /** A strip across the bottom of the page. */
    case BarBottom = 'bar_bottom';
    /** Covers the whole page. */
    case Fullscreen = 'fullscreen';
}
