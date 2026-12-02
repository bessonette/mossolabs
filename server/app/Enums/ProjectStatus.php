<?php

namespace App\Enums;

/** Lifecycle of a Project. Stored as a string (`projects.status`). */
enum ProjectStatus: string
{
    case Draft = 'draft';
    case Active = 'active';
    case Archived = 'archived';
}
