<?php

namespace App\Enums;

/** What the embed script reports about a pop-up on a client's site (POST /e/{key}/events). */
enum PopupEvent: string
{
    /** It appeared (once per showing). */
    case View = 'view';

    /** A visitor clicked one of its buttons or links (`data-mp-click`). */
    case Click = 'click';

    /** A visitor closed it: the close button, Escape, or the page around a modal. */
    case Close = 'close';

    /** Its column in popup_stats. */
    public function column(): string
    {
        return match ($this) {
            self::View => 'views',
            self::Click => 'clicks',
            self::Close => 'closes',
        };
    }
}
