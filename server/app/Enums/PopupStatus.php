<?php

namespace App\Enums;

/** Whether a pop-up is on the client's site. Only publishing (a manager) moves it off `draft`. */
enum PopupStatus: string
{
    case Draft = 'draft';
    case Live = 'live';
    case Paused = 'paused';
}
