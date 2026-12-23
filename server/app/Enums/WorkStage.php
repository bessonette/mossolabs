<?php

namespace App\Enums;

/**
 * The stage a task belongs to. A project sets one date per stage ("copy due", "design due")
 * and every deliverable's task of that stage takes it.
 */
enum WorkStage: string
{
    case Copy = 'copy';
    case Design = 'design';
    case Build = 'build';
    case Review = 'review';
}
