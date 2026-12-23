<?php

namespace App\Enums;

/**
 * What a deliverable is. The kind picks its default checklist (config/projects.php); only an
 * `email` links to a template of the workspace.
 */
enum DeliverableKind: string
{
    case Email = 'email';
    case LandingPage = 'landing_page';
    case Form = 'form';
    case Graphic = 'graphic';
    case Other = 'other';
}
