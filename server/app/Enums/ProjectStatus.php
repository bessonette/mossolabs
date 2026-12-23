<?php

namespace App\Enums;

/** Where a project stands. Set by people; nothing moves it automatically. */
enum ProjectStatus: string
{
    case Active = 'active';
    case OnHold = 'on_hold';
    case Completed = 'completed';
}
